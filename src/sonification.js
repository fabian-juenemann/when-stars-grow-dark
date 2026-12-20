// Only the normalised Gaia G samples returned by getRealLc belong here.
// The same brightness bins apply to every star and every chart window.
const CUTS = [0.003, 0.01, 0.03, 0.1, 0.3];
const PITCHES = [-12, -9, -7, -5, -2, 0, 3, 5, 7, 10, 12].map(n => 440 * 2 ** (n / 12));
const SWEEP = 7.2;
const RING = 0.4;
const RATE = 24000;
const GROUP_FRAMES = Math.round(0.04 * RATE);

function pitch(flux) {
  let step = 0;
  for (const cut of CUTS) {
    if (flux > 1 - cut && flux < 1 + cut) break;
    step++;
  }
  return PITCHES[CUTS.length + (flux < 1 ? -step : step)];
}

/** Build a score on the Gaia time axis, independent of the model and any ground overlay. */
export function planSonification(real, windowDays) {
  const days = real?.t_day;
  const values = real?.flux_g;
  if (real?.markedOnly || real?.isContext || !Array.isArray(days) || !Array.isArray(values)
    || days.length !== values.length || !days.length) return null;

  let fromDay = 1660, toDay = 3675;
  if (windowDays === undefined) {
    for (const day of days) {
      if (!Number.isFinite(day)) continue;
      fromDay = Math.min(fromDay, day);
      toDay = Math.max(toDay, day);
    }
  } else {
    if (!Array.isArray(windowDays) || windowDays.length !== 2) return null;
    [fromDay, toDay] = windowDays;
  }
  if (!Number.isFinite(fromDay) || !Number.isFinite(toDay)) return null;
  const span = toDay - fromDay;
  if (!Number.isFinite(span) || span <= 0) return null;

  const indices = [];
  for (let i = 0; i < days.length; i++) {
    if (Number.isFinite(days[i]) && days[i] >= fromDay && days[i] <= toDay
      && Number.isFinite(values[i])) indices.push(i);
  }
  if (!indices.length) return null;
  // Give marked observations first choice, then take the largest departures
  // from the baseline. Each selected observation keeps its own date and flux.
  const marked = i => real.marked?.[i] ? 1 : 0;
  indices.sort((a, b) => marked(b) - marked(a)
    || Math.abs(values[b] - 1) - Math.abs(values[a] - 1)
    || days[a] - days[b] || a - b);
  const notes = [];
  const seconds = i => (days[i] - fromDay) / span * SWEEP;
  for (const index of indices) {
    const at = seconds(index);
    const frame = Math.round(at * RATE);
    if (notes.some(n => Math.abs(Math.round(n.at * RATE) - frame) < GROUP_FRAMES)) continue;
    notes.push({ index, day: days[index], flux: values[index], at, hz: pitch(values[index]), count: 0 });
  }
  // Count each measurement against its nearest retained note. A chain of
  // closely spaced observations cannot collapse into one long group.
  notes.sort((a, b) => a.at - b.at);
  for (const i of indices) {
    const t = seconds(i);
    const nearest = notes.reduce((a, b) => Math.abs(a.at - t) <= Math.abs(b.at - t) ? a : b);
    nearest.count++;
  }
  return {
    fromDay, toDay, spanSec: SWEEP, durationSec: SWEEP + RING,
    pointCount: indices.length, notes, condensed: notes.length < indices.length
  };
}

// A softly struck tine. The upper partials die away first, leaving a warm pair
// of near unison modes. Each distinct pitch needs just one short waveform.
function makeTone(hz) {
  const wave = new Float32Array(RING * RATE);
  const omega = 2 * Math.PI * hz / RATE;
  const decay = Math.exp(-1 / (0.117 * RATE));
  const onset = Math.exp(-1 / (0.0045 * RATE));
  function mode(ratio, level, damping) {
    // Generate a damped sine from its previous two samples. Trigonometry
    // runs once per mode, even on a phone preparing the first playback.
    const delta = ratio * omega;
    const c = 2 * Math.cos(delta) * damping;
    const d = damping * damping;
    let last = 0, current = level * Math.sin(delta) * damping;
    for (let i = 1; i < wave.length; i++) {
      wave[i] += current;
      const next = c * current - d * last;
      last = current;
      current = next;
    }
  }
  mode(1, 0.86, decay);
  mode(1.004, 0.14, decay);
  mode(2.001, 0.26, decay ** 2);
  mode(3.008, 0.13, decay ** 3);
  mode(4.21, 0.055, decay ** 4);
  let attack = 1;
  for (let i = 0; i < wave.length; i++) {
    const release = Math.min(1, (wave.length - 1 - i) / (0.035 * RATE));
    wave[i] *= (1 - attack) * release;
    attack *= onset;
  }
  return wave;
}

function render(plan, samples) {
  const tones = new Map();
  let lastEnd = 0, active = 0;
  for (const { hz, at } of plan.notes) {
    if (!tones.has(hz)) tones.set(hz, makeTone(hz));
    const wave = tones.get(hz);
    const start = Math.round(at * RATE);
    for (let i = 0; i < wave.length; i++) samples[start + i] += wave[i];
    active += wave.length - Math.max(0, lastEnd - start);
    lastEnd = start + wave.length;
  }
  // One trim for the entire phrase. Silence between observations must never boost a sparse curve.
  let peak = 0, energy = 0;
  for (let i = 0; i < samples.length; i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
    energy += samples[i] ** 2;
  }
  if (!peak || !energy) return;
  const trim = Math.min(0.125 / peak, 0.024 * Math.sqrt(active / energy));
  for (let i = 0; i < samples.length; i++) samples[i] *= trim;
}

/** Play once through the existing effects route. Only a natural end calls onEnd. */
export function playSonification(plan, route, onEnd) {
  const context = route?.context, output = route?.output;
  if (!plan?.notes?.length || context?.state !== 'running' || !output
    || (output.context && output.context !== context)) return null;

  let source, level, started, stoppedAt;
  function release() {
    if (source) source.onended = null;
    try { source?.disconnect(); } catch {}
    try { level?.disconnect(); } catch {}
    source = level = null;
  }
  try {
    const buffer = context.createBuffer(1, Math.ceil(plan.durationSec * RATE), RATE);
    render(plan, buffer.getChannelData(0));
    source = context.createBufferSource();
    source.buffer = buffer;
    level = context.createGain();
    source.connect(level);
    level.connect(output);
    source.onended = () => {
      if (!source) return;
      release();
      if (stoppedAt === undefined) onEnd?.();
    };
    started = context.currentTime;
    source.start(started);
  } catch {
    release();
    return null;
  }

  function phase() {
    if (stoppedAt !== undefined) return stoppedAt;
    if (!source) return 1;
    return Math.max(0, Math.min(1, (context.currentTime - started) / plan.spanSec));
  }
  function stop() {
    if (!source || stoppedAt !== undefined) return;
    stoppedAt = phase();
    try {
      if (context.state === 'running') {
        const now = context.currentTime;
        level.gain.setValueAtTime(1, now);
        level.gain.linearRampToValueAtTime(0, now + 0.03);
        source.stop(now + 0.03);
        return;
      }
      source.stop();
    } catch {}
    release();
  }
  return { phase, stop };
}
