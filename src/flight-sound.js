// An illustrative sound for camera travel in Explore. All material is
// synthesised locally. It carries no astronomical measurements.

const RATE = 8000;
const HOLD_SECONDS = 0.55;
const unit = x => Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;

function* blocks(start, length, size, render) {
  for (let i = start; i < length; i += size) {
    render(i, Math.min(i + size, length));
    yield;
  }
}

// Excite two broad resonances a fifth apart. The bandwidths leave the
// harmony to the score. Filtering the end of the noise first gives the
// resonators the same history on both sides of the loop boundary.
function* texture(ctx, channels, frames, frequency, seed) {
  const buffer = ctx.createBuffer(channels, frames, RATE);
  const w = 2 * Math.PI * frequency / RATE;
  const smooth = 1 - Math.exp(-1.6 * w);
  const r = Math.exp(-w / 4);
  const s = Math.exp(-w / 5);
  const a = 2 * r * Math.cos(w), b = r * r;
  const c = 2 * s * Math.cos(1.5 * w), d = s * s;
  for (let channel = 0; channel < channels; channel++) {
    const data = buffer.getChannelData(channel);
    yield* blocks(0, frames, 2048, (start, end) => {
      for (let i = start; i < end; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        data[i] = seed / 2147483648;
      }
    });
    let low = 0, u = 0, v = 0, x = 0, y = 0, power = 0;
    yield* blocks(-640, frames, 1024, (start, end) => {
      for (let i = start; i < end; i++) {
        const input = data[i < 0 ? frames + i : i];
        const delta = (input - low) * smooth;
        low += delta;
        const body = delta + a * u - b * v;
        const overtone = delta + c * x - d * y;
        v = u;
        u = body;
        y = x;
        x = overtone;
        if (i < 0) continue;
        const value = body + 0.52 * overtone;
        data[i] = value;
        power += value * value;
      }
    });
    // Match the channels by energy and round off rare peaks before mixing.
    const norm = Math.sqrt(frames / power);
    yield* blocks(0, frames, 2048, (start, end) => {
      for (let i = start; i < end; i++) {
        const value = data[i] * norm;
        data[i] = 0.2 * value / Math.sqrt(1 + value * value / 9);
      }
    });
  }
  return buffer;
}

/**
 * Feed the existing stereo effects bus. Pass active only for audible Explore
 * flight and refresh at least four times a second during movement. Motion is
 * local speed from 0 to 1. Scale runs from nearby stars through the Solar
 * System, Milky Way and Local Group to the largest view at equal intervals.
 * Turn ranges from -1 on the left to 1 on the right. Speaking includes the
 * mixer's advance warning and hold time for narration.
 *
 * Zero motion lets the sound settle. Use stop on leaving Explore or muting
 * and dispose when retiring the context. Neither operation affects other
 * sounds or resumes the context.
 *
 * To check levels, render stereo at 44.1 and 48 kHz before the effects bus.
 * Hold full motion for three seconds each at scales 0, 0.5 and 1. Measure
 * the last second of each hold. Aim for -41 dBFS RMS with peaks below
 * -25 dBFS. The speech control should reduce the level by another 12 dB.
 */
export function createFlightSound(ctx, output) {
  let centre, space, flight;
  let preparation, pending, timer = null;
  let disposed = false;
  const offline = typeof ctx.startRendering === 'function';
  const available = () => ctx.state === 'running' || (offline && ctx.state === 'suspended');

  function* prepare() {
    // Different periods keep the two textures from repeating together.
    // Cache only the small sample buffers between flights.
    centre = yield* texture(ctx, 1, 40643, 165, 7919);
    space = yield* texture(ctx, 2, 31627, 440, 3359);
  }

  // Share the first calculation across short tasks so it does not occupy
  // an entire frame. Offline rendering needs the graph before its clock runs.
  function advance() {
    timer = null;
    if (!pending || !available() || ctx.currentTime - pending.time > HOLD_SECONDS) return stop();
    const until = performance.now() + 1.25;
    do {
      if (preparation.next().done) {
        const frame = pending;
        pending = preparation = null;
        update(frame);
        return;
      }
    } while (offline || performance.now() < until);
    timer = setTimeout(advance, 0);
  }

  function layer(buffer, bus, rate, now) {
    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    level.gain.value = 0;
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(level).connect(bus);
    source.start(now, now % buffer.duration);
    return { source, level };
  }

  function detach(f) {
    if (flight === f) flight = null;
    f.body.source.onended = null;
    f.body.source.disconnect();
    f.body.level.disconnect();
    f.detail.source.disconnect();
    f.detail.level.disconnect();
    f.pan?.disconnect();
    f.gate.disconnect();
  }

  function start(bodyRate, detailRate, spoken) {
    const now = ctx.currentTime;
    const gate = ctx.createGain();
    gate.gain.value = spoken ? 0.25 : 1;
    gate.connect(output);
    const pan = ctx.createStereoPanner?.();
    pan?.connect(gate);
    const body = layer(centre, gate, bodyRate, now);
    const detail = layer(space, pan || gate, detailRate, now);
    const f = { body, detail, pan, gate, speed: -1, scale: -1, turn: 0, next: 0, refresh: 0 };
    body.source.onended = () => detach(f);
    return f;
  }

  // Every flight has an end on the audio clock, even if camera updates
  // cease completely. A later stop time replaces the previous one while
  // travelling. No interval or background animation has to run.
  function envelope(f, now, wait, tau, spoken) {
    const gain = f.gate.gain;
    gain.cancelScheduledValues(now);
    if (wait) gain.setTargetAtTime(spoken ? 0.25 : 1, now, spoken ? 0.04 : 0.17);
    gain.setTargetAtTime(0, now + wait, tau);
    f.end = now + wait + 8 * tau;
    f.body.source.stop(f.end);
    f.detail.source.stop(f.end);
    f.refresh = now + 0.24;
    f.spoken = spoken;
  }

  function stop(immediate = true) {
    if (timer !== null) clearTimeout(timer);
    pending = timer = null;
    const f = flight;
    if (!f) return;
    if (!available()) {
      f.body.source.stop();
      f.detail.source.stop();
      detach(f);
      return;
    }
    if (f.stopped || (f.settling && !immediate)) return;
    f.settling = true;
    f.stopped = immediate;
    envelope(f, ctx.currentTime, 0, immediate ? 0.018 : 0.21, false);
  }

  function update({ active, motion, scale, turn, speaking } = {}) {
    if (disposed) return;
    if (!active || !available()) return stop();
    const speed = unit(motion);
    if (speed < (flight && !flight.settling ? 0.04 : 0.07)) return stop(false);
    if (!space) {
      pending = { active, motion, scale, turn, speaking, time: ctx.currentTime };
      preparation ??= prepare();
      if (timer === null) advance();
      return;
    }
    const distance = unit(scale);
    const steer = Number.isFinite(turn) ? Math.max(-1, Math.min(1, turn)) : 0;
    const spoken = !!speaking;
    const bodyRate = 0.96 + 0.09 * speed - 0.19 * distance;
    const detailRate = 0.78 + 0.23 * speed + 0.12 * distance;
    if (!flight || ctx.currentTime >= flight.end - 0.025) {
      flight = start(bodyRate, detailRate, spoken);
    }
    const f = flight;
    const now = ctx.currentTime;
    if (f.settling || f.spoken !== spoken || now >= f.refresh) {
      envelope(f, now, HOLD_SECONDS, 0.17, spoken);
      f.settling = f.stopped = false;
    }
    if (now < f.next) return;
    f.next = now + 0.03;

    // Keep the low register centred. The stereo texture spreads as the
    // view opens and leans gently into a turn without moving the bass.
    if (f.pan && Math.abs(steer - f.turn) > 0.01) {
      f.pan.pan.setTargetAtTime(0.18 * steer, now, 0.14);
      f.turn = steer;
    }
    if (Math.abs(speed - f.speed) < 0.004 && Math.abs(distance - f.scale) < 0.004) return;
    const travel = (speed - 0.03) / 0.97;
    const level = 0.05 * travel * (0.72 + 0.28 * travel);
    const blend = 0.23 + 0.44 * distance + 0.23 * speed;
    const tau = speed > f.speed ? 0.17 : 0.21;
    f.body.level.gain.setTargetAtTime(level * Math.cos(blend), now, tau);
    f.detail.level.gain.setTargetAtTime(level * Math.sin(blend), now, tau);
    f.body.source.playbackRate.setTargetAtTime(bodyRate, now, 0.32);
    f.detail.source.playbackRate.setTargetAtTime(detailRate, now, 0.29);
    f.speed = speed;
    f.scale = distance;
  }

  function dispose() {
    disposed = true;
    stop();
    centre = space = preparation = null;
  }

  return { update, stop, dispose };
}
