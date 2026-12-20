// A short musical phrase for a completed Explore flight. The sounds are
// illustrative. The separate Gaia sonification is reserved for measurements.

// E falls to D and settles on an open A. These pitches belong to the three
// existing scores. Leaving out the third lets the harmony change underneath.
// Each destination changes the register, timing, attack and stereo width.
const PHRASES = {
  star:      { notes: [76, 74, 69], length: 2.12, width: 0.34, light: 0.39, attack: 0.88, gain: 0.045 },
  planet:    { notes: [64, 62, 57], length: 1.92, width: 0.22, light: 0.26, attack: 0.95, gain: 0.048 },
  galaxy:    { notes: [64, 62, 57], length: 2.87, width: 0.53, light: 0.46, attack: 1.12, gain: 0.048 },
  horizon:   { notes: [64, 62, 69], length: 3.18, width: 0.62, light: 0.36, attack: 1.27, gain: 0.048 },
  blackhole: { notes: [64, 50, 45], length: 2.56, width: 0.26, light: 0.21, attack: 1.19, gain: 0.048 }
};

// The two colours meet a little after the first attack. The brighter
// partials fade sooner than the core, as in a bowed string coming to rest.
function makeWaves(ctx) {
  function wave(cosine, sine) {
    return ctx.createPeriodicWave(new Float32Array(cosine), new Float32Array(sine),
      { disableNormalization: true });
  }
  return [
    wave([0, 0, 0.084, -0.052, 0.019, 0, 0.009],
         [0, 0.82, 0.234, 0.115, 0.044, 0.021, 0.01]),
    wave([0, 0, 0.105, 0.018, -0.085, 0.025, 0, -0.008],
         [0, 0.29, 0.39, 0.32, 0.139, 0.068, 0.044, 0.018])
  ];
}

function swell(peak, attack) {
  const values = new Float32Array(65);
  for (let i = 1; i < 64; i++) {
    const t = i / 64;
    const rise = Math.min(1, t / attack);
    const fall = Math.max(0, (t - attack) / (1 - attack));
    values[i] = peak * rise * rise * (3 - 2 * rise) * (1 - fall) ** 3 * (1 + 3 * fall);
  }
  return values;
}

/**
 * Play one arrival through the stereo effects bus. The caller decides when
 * a flight qualifies, spaces the phrases and calls stop when speech starts
 * or Explore becomes inaudible. Intensity is a linear gain from 0 to 1.
 * Play returns true only for a new phrase. Dispose retires the controller.
 *
 * Check at full intensity before the effects bus. Measure stereo RMS over
 * the full phrase including the tail. The target is around -38 dBFS with
 * sample peaks below -22 dBFS. The release on interruption lasts 72 ms.
 */
export function createArrivalSound(ctx, output) {
  let waves, current;
  let disposed = false;
  const available = () => ctx.state === 'running'
    || (ctx.state === 'suspended' && typeof ctx.startRendering === 'function');

  function release(phrase) {
    if (current === phrase) current = null;
    for (const { source, level } of phrase.voices) {
      source.onended = null;
      source.disconnect();
      level.disconnect();
    }
    for (const side of phrase.sides) side.disconnect();
    phrase.gate.disconnect();
  }

  function stop() {
    const phrase = current;
    if (!phrase) return;
    if (!available() || ctx.currentTime >= phrase.end) {
      for (const { source } of phrase.voices) source.stop();
      release(phrase);
      return;
    }
    if (phrase.stopping) return;
    phrase.stopping = true;
    const now = ctx.currentTime;
    phrase.gate.gain.setTargetAtTime(0, now, 0.009);
    phrase.end = Math.min(phrase.end, now + 0.072);
    for (const { source, end } of phrase.voices) {
      if (end > phrase.end) source.stop(phrase.end);
    }
  }

  function play(kind, intensity = 1) {
    if (disposed || !available() || typeof kind !== 'string' || !Object.hasOwn(PHRASES, kind)
      || !Number.isFinite(intensity) || intensity <= 0) return false;
    if (current && ctx.currentTime >= current.end) release(current);
    if (current) return false;
    const score = PHRASES[kind];
    waves ??= makeWaves(ctx);
    const gate = ctx.createGain();
    gate.gain.value = Math.min(1, intensity) * score.gain;
    gate.connect(output);
    const sides = [];
    if (!ctx.createStereoPanner) gate.gain.value *= Math.SQRT1_2;
    else {
      for (const pan of [-score.width, score.width]) {
        const side = ctx.createStereoPanner();
        side.pan.value = pan;
        side.connect(gate);
        sides.push(side);
      }
    }

    const start = ctx.currentTime + 0.012;
    const phrase = { gate, sides, voices: [], end: start + score.length };
    current = phrase;
    function tone(index, colour, at, duration, attack, strength) {
      const source = ctx.createOscillator();
      const level = ctx.createGain();
      const when = start + at;
      const end = when + duration;
      source.setPeriodicWave(waves[colour]);
      source.frequency.value = 440 * 2 ** ((score.notes[index] - 69) / 12);
      const drift = colour ? [3.7, 2.2, 3.2, 2.5, 1.3, 1.8] : [-2.4, -0.5, 0.3, -0.6, 0.2, 0];
      source.detune.setValueCurveAtTime(new Float32Array(drift), when, duration);
      level.gain.value = 0;
      level.gain.setValueCurveAtTime(swell(strength, attack), when, duration);
      source.connect(level);
      level.connect(sides[(index + colour) % 2] || gate);
      phrase.voices.push({ source, level, end });
      source.start(when);
      source.stop(end);
      return source;
    }

    function note(index, onset, span, strength) {
      const at = onset * score.length;
      const duration = span * score.length;
      const attack = score.attack * (0.17 + 0.018 * index);
      tone(index, 1, at + 0.019 + 0.004 * index, duration * 0.68, attack * 0.83, strength * score.light);
      return tone(index, 0, at, duration, attack, strength);
    }
    note(0, 0, 0.46, 0.69);
    note(1, 0.145, 0.53, 1);
    const last = note(2, 0.36, 0.64, 0.82);
    last.onended = () => release(phrase);
    return true;
  }

  function dispose() {
    disposed = true;
    stop();
    waves = null;
  }

  return { play, stop, dispose };
}
