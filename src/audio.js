// Documentary 3-bus audio engine for "When Stars Grow Dark":
//  1. Voice bus: ElevenLabs eleven_v4 cue-synced narration on <audio> (intentionally kept outside
//     WebAudio so standalone file:// playback never hits CORS silence), with next-cue preloading,
//     playbackRate sync, and smooth voice-aware film timeline dilation.
//  2. Music bus: 3 cohesive acoustic piano+string ambient stems (wonder / precision / stellarAwe),
//     normalized to measured mid-region RMS (~-20 dBFS), pre-rendered once into equal-power trimmed
//     native-loop AudioBuffers (zero seam dip, zero setTimeout drift), handed off via long
//     dip-crossfades (only 2 switches across the full documentary: wonder -> precision -> stellarAwe,
//     then continuing smoothly into Map & Case), with Act 3 intimate trim, map-mode breathing rests,
//     case-mode low-end handoff (HP -> 105 Hz), and voice ducking with hold-before-release & a
//     2.3 kHz vocal-pocket EQ dip.
//  3. SFX bus: 10 RMS-calibrated documentary MP3 transitions/chimes + pre-rendered seamless
//     helioseismic star/black-hole ambience loops snapped to consonant just-intonation ratios
//     (with laptop-friendly >=600 Hz LP, 75 Hz HP & subtle parallel tanh warmth saturation) +
//     speed-mapped free-flight air wash + normalized hysteresis phenomenon triggers (never during
//     scrubbing or active speech) + safety limiter on master.

// Stem gains calibrated against measured active mid-region RMS (target ~-20.0 dBFS):
//   wonder -18.0, precision -19.7, cosmosPulse -18.2, mystery -18.1, stellarAwe -17.4 dBFS.
const STEM_DEFS = {
  wonder:      { file: 'score-wonder.mp3',       gain: 0.79, fadeSec: 5.5, minStart: 0.8, pulsed: false, warmSat: 0.00 },
  precision:   { file: 'score-precision.mp3',    gain: 0.91, fadeSec: 5.5, minStart: 3.5, pulsed: true,  warmSat: 0.00 },
  cosmosPulse: { file: 'score-cosmos-pulse.mp3', gain: 0.76, fadeSec: 5.5, minStart: 0.8, pulsed: true,  warmSat: 0.00 },
  mystery:     { file: 'score-mystery.mp3',      gain: 0.77, fadeSec: 5.0, minStart: 0.8, pulsed: true,  warmSat: 0.00 },
  stellarAwe:  { file: 'score-stellar-awe.mp3',  gain: 0.74, fadeSec: 5.0, minStart: 0.8, pulsed: true,  warmSat: 0.14 }
};
// Only preload the 3 cohesive piano+string stems used in the documentary & exploration
// (score-mystery.mp3 and score-cosmos-pulse.mp3 remain on disk unused to avoid jarring style breaks).
const ACTIVE_STEMS = ['wonder', 'precision', 'stellarAwe'];

// SFX gains calibrated against measured file RMS (with sfxGain default 0.65):
//   warp-in -22.5, warp-out -8.2 (pk 0.0!), act-breath -20.1, star-focus -34.4,
//   filter-soft -50.6 (pk -38.8), flare-surge -26.8, eclipse-hush -41.2, pulse-wave -38.8 dBFS.
const SFX_DEFS = {
  warpIn:       { file: 'sfx-warp-in.mp3',       gain: 0.26, cooldown: 0.35, jitter: true  },
  warpOut:      { file: 'sfx-warp-out.mp3',      gain: 0.05, cooldown: 0.35, jitter: true  },
  act:          { file: 'sfx-act-breath.mp3',    gain: 0.20, cooldown: 4.00, jitter: false },
  focus:        { file: 'sfx-star-focus.mp3',    gain: 0.78, cooldown: 0.25, jitter: false },
  filter:       { file: 'sfx-filter-soft.mp3',   gain: 2.60, cooldown: 0.10, jitter: true  },
  flareSurge:   { file: 'sfx-flare-surge.mp3',   gain: 0.40, cooldown: 10.0, jitter: true  },
  eclipseHush:  { file: 'sfx-eclipse-hush.mp3',  gain: 1.40, cooldown: 10.0, jitter: true  },
  pulseWave:    { file: 'sfx-pulse-wave.mp3',    gain: 1.15, cooldown: 10.0, jitter: true  },
  starRumble:   { file: 'sfx-star-rumble.mp3',   gain: 0.28, cooldown: 0.00, jitter: false },
  blackholeHum: { file: 'sfx-blackhole-hum.mp3', gain: 0.26, cooldown: 0.00, jitter: false }
};

const DIP_STAGES = new Set([
  'eclipsing-binary', 'plateau-eclipse', 'dust-disk', 'dust-cloud',
  'ringed-companion', 'exoplanet-transit', 'white-dwarf-debris', 'be-star-envelope'
]);

const FILM_NOMINAL_END = 270;
const ACT7_NOMINAL_START = 242;
const ACT7_REAL_EST_SEC = 62.5;

function makeSoftSatCurve(amount = 2.2, samples = 2048) {
  const curve = new Float32Array(samples);
  const k = Math.max(0.5, amount);
  const norm = Math.tanh(k) || 1;
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  return curve;
}

/**
 * Trim faded head/tail silence (optional) and pre-render a mathematically seamless
 * equal-power loop AudioBuffer so native BufferSource.loop=true wraps with zero click,
 * zero -3 dB dip, and zero setTimeout drift.
 */
function buildSeamlessLoop(ctx, buf, { fadeSec = 5.0, minStart = 0.4, endTrim = 0.4, autoTrim = true } = {}) {
  if (!ctx || !buf || buf.duration < 2.5) return buf;
  const sr = buf.sampleRate;
  const nch = buf.numberOfChannels;
  const total = buf.length;
  let startIdx = Math.min(total - 1, Math.floor(minStart * sr));
  let endIdx = Math.max(startIdx + 1, total - Math.floor(endTrim * sr));

  if (autoTrim && buf.duration > 16) {
    const c0 = buf.getChannelData(0);
    const c1 = nch > 1 ? buf.getChannelData(1) : c0;
    const win = Math.max(256, Math.floor(sr * 0.25));
    const midA = Math.floor(total * 0.28);
    const midB = Math.floor(total * 0.72);
    let midSum = 0;
    for (let i = midA; i < midB; i += 32) {
      const m = 0.5 * (c0[i] + c1[i]);
      midSum += m * m;
    }
    const midRms = Math.sqrt(midSum / Math.max(1, (midB - midA) / 32));
    const thresh = midRms * 0.22; // ~-13 dB below mid RMS
    const winRms = (a) => {
      const b = Math.min(total, a + win);
      let s = 0;
      for (let i = a; i < b; i += 32) {
        const m = 0.5 * (c0[i] + c1[i]);
        s += m * m;
      }
      return Math.sqrt(s / Math.max(1, (b - a) / 32));
    };
    const maxHead = Math.min(total - win, Math.floor(14 * sr));
    while (startIdx < maxHead && winRms(startIdx) < thresh) startIdx += win;
    const minTail = Math.max(startIdx + win, total - Math.floor(24 * sr));
    while (endIdx > minTail && winRms(endIdx - win) < thresh) endIdx -= win;
  }

  const fadeN = Math.floor(fadeSec * sr);
  const span = endIdx - startIdx;
  if (span < fadeN * 2 + Math.floor(sr * 1.5)) return buf;
  const outLen = span - fadeN;
  const out = ctx.createBuffer(nch, outLen, sr);
  const halfPi = Math.PI * 0.5;

  const gInArr = new Float32Array(fadeN);
  const gOutArr = new Float32Array(fadeN);
  const invFade = halfPi / Math.max(1, fadeN);
  for (let i = 0; i < fadeN; i++) {
    const a = i * invFade;
    gInArr[i] = Math.sin(a);
    gOutArr[i] = Math.cos(a);
  }
  for (let ch = 0; ch < nch; ch++) {
    const src = buf.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < fadeN; i++) {
      dst[i] = src[startIdx + i] * gInArr[i] + src[startIdx + outLen + i] * gOutArr[i];
    }
    if (outLen > fadeN) {
      dst.set(src.subarray(startIdx + fadeN, startIdx + outLen), fadeN);
    }
  }
  return out;
}

function rampDiscrete(param, target, now, tau) {
  if (!param) return;
  try {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
  } catch {}
  param.setTargetAtTime(target, now, Math.max(0.015, tau));
}

export class DocAudio {
  constructor({ audioRoot = './audio/' } = {}) {
    this.audioRoot = audioRoot;
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.bedGain = null;      // Music bus gain (ducked under voice)
    this.fallbackGain = null; // Bridges the ~0.3 s decode window of the first real stem
    this.sfxGain = null;
    this._musicHp = null;
    this._musicLp = null;
    this._voiceDip = null;
    this._satCurve = null;

    this.enabled = false;
    this.voiceEnabled = true;
    this.musicEnabled = true;
    this.sfxEnabled = true;
    this.voiceVolume = 1.0;
    this.musicVolume = 0.78;
    this.sfxVolume = 0.65;
    this.rate = 1.0;

    this.nodes = [];
    this.activeCueId = null;
    this.voiceKind = null; // 'film' | 'case' | null
    this.voiceEl = null;
    this._activeCueObj = null;
    this.pendingCaseCue = null;
    this.preloaded = null; // { file, el }
    this.missing = new Set();
    this.available = null; // Set<string> from ./audio/manifest.json
    this.availableStems = new Set();
    this.availableSfx = new Set();
    this.durations = {};   // { [filename]: seconds }
    this.manifestMeta = null;
    this._manifestPromise = null;

    // Stem buffers (raw + pre-rendered seamless loop) & native-loop decks
    this._stemRaw = new Map();
    this._stemLoop = new Map();
    this._stemLoading = new Map();
    this._stemDecks = new Map(); // key -> { bus, src, extras }
    this._finale = null;         // { bus, src, trim } non-looping Act 7 wonder pass
    this._finaleEnded = false;
    this.activeStemKey = null;

    // SFX buffers & pre-rendered seamless ambience loops
    this._sfxBuffers = new Map();
    this._ambLoopBuffers = new Map();
    this._sfxLoading = false;
    this._sfxLastMs = new Map();
    this._ambience = null; // { kind: 'star'|'bh', src, hp, lp, dry, sat, wet, gain }

    // Normalized flux-threshold hysteresis state (re-armed per case & cycle)
    this._lastCaseId = null;
    this._fluxArmedHigh = false;
    this._fluxArmedLow = false;

    // Ducking hold-before-release (prevents pumping in 0.5-1.5 s pauses between sentences)
    this._lastSpokeMs = 0;

    // Map-mode gentle breathing rests (prevents loop fatigue during 5-15 min browsing)
    this._mapRest = { inMap: false, resting: false, phaseEndsMs: 0 };

    // Cached discrete param targets so per-frame updates avoid spamming Chrome's scheduler
    this._t = {};

    // Tab-visibility suspend/resume state
    this._hidden = false;
    this._suspendTimer = null;
    this._voicePausedByHide = false;

    this._loadStartMs = 0;
    this._startedOnce = false;
    this._playBlocked = false;
    this._lastAudioTime = 0;
    this._stallSec = 0;

    this.lastAct = -1;
    this.lastMode = null;
    this._lastSeekMs = 0;

    // Fallback pad kept strictly inside A minor / C major (no F# / C# clash during fade-out)
    this._padFreqs = [55.00, 82.41, 110.00, 164.81, 220.00];
    this._actChords = [
      [55.00, 82.41, 110.00, 164.81, 220.00], // A minor open fifth
      [65.41, 98.00, 130.81, 196.00, 261.63], // C major open fifth
      [55.00, 82.41, 110.00, 164.81, 196.00], // Am7 intimate
      [73.42, 110.00, 146.83, 220.00, 261.63], // Dm7
      [55.00, 82.41, 130.81, 164.81, 220.00], // Am
      [82.41, 123.47, 164.81, 220.00, 246.94], // Em open (matches score-stellar-awe)
      [65.41, 98.00, 130.81, 164.81, 261.63]  // C major warm close
    ];
    this._oscs = [];
    this._filter = null;
    this._shimmerGain = null;
    this._windFilter = null;
    this._onVisChange = null;
  }

  _setSmooth(tag, param, target, now, tau) {
    if (!param) return;
    const prev = this._t[tag];
    if (prev !== undefined && Math.abs(prev - target) <= Math.max(0.0005, Math.abs(target) * 0.008)) return;
    this._t[tag] = target;
    param.setTargetAtTime(target, now, tau);
  }

  _pickStem(mode, actIndex) {
    if (mode === 'case' || mode === 'map') return 'stellarAwe';
    if (mode === 'free') return 'wonder';
    if (actIndex >= 5) return 'stellarAwe'; // Acts 6-7 -> flows seamlessly into Map & Case
    if (actIndex >= 2) return 'precision';  // Acts 3-5 (Machine, Sieve, Going Deeper)
    return 'wonder';                        // Acts 1-2 (Observable Universe, Solar System, Europe & Gaia)
  }

  async enable(flag = true) {
    if (!flag) {
      const keepCase = this.voiceKind === 'case' ? this._activeCueObj : this.pendingCaseCue;
      this.enabled = false;
      this._voicePausedByHide = false;
      this.stopVoice();
      this.pendingCaseCue = keepCase || null;
      if (this.master && this.ctx) {
        rampDiscrete(this.master.gain, 0.0001, this.ctx.currentTime, 0.25);
      }
      return false;
    }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this._satCurve = makeSoftSatCurve(2.2);

      // Master gain -> transparent safety limiter (-3 dB, 20:1) -> destination
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -3;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.25;
      this.master.connect(this.limiter).connect(this.ctx.destination);

      // Music bus EQ chain: 32/105 Hz HP -> warm low-shelf -> 2.3 kHz vocal-pocket dip -> air-shelf -> LP -> bedGain
      this._musicHp = this.ctx.createBiquadFilter();
      this._musicHp.type = 'highpass';
      this._musicHp.frequency.value = 32;
      this._musicHp.Q.value = 0.7;

      this._musicLowShelf = this.ctx.createBiquadFilter();
      this._musicLowShelf.type = 'lowshelf';
      this._musicLowShelf.frequency.value = 135;
      this._musicLowShelf.gain.value = 2.2;

      this._voiceDip = this.ctx.createBiquadFilter();
      this._voiceDip.type = 'peaking';
      this._voiceDip.frequency.value = 2300;
      this._voiceDip.Q.value = 0.85;
      this._voiceDip.gain.value = -0.6;

      this._musicAirShelf = this.ctx.createBiquadFilter();
      this._musicAirShelf.type = 'highshelf';
      this._musicAirShelf.frequency.value = 7500;
      this._musicAirShelf.gain.value = 1.8;

      this._musicLp = this.ctx.createBiquadFilter();
      this._musicLp.type = 'lowpass';
      this._musicLp.frequency.value = 16500;
      this._musicLp.Q.value = 0.55;

      this.bedGain = this.ctx.createGain();
      this.bedGain.gain.value = 0.24 * this.musicVolume;

      this._musicHp
        .connect(this._musicLowShelf)
        .connect(this._voiceDip)
        .connect(this._musicAirShelf)
        .connect(this._musicLp)
        .connect(this.bedGain)
        .connect(this.master);

      // Subtle warm fallback synth pad (fades out rapidly once the first real stem loads)
      this.fallbackGain = this.ctx.createGain();
      this.fallbackGain.gain.value = 0.65;
      this._filter = this.ctx.createBiquadFilter();
      this._filter.type = 'lowpass';
      this._filter.frequency.value = 340;
      this._filter.Q.value = 0.65;
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.048;
      lfoGain.gain.value = 80;
      lfo.connect(lfoGain).connect(this._filter.frequency);
      lfo.start();
      this.nodes.push(lfo, lfoGain);

      const gains = [0.24, 0.16, 0.12, 0.07, 0.04];
      for (let i = 0; i < 5; i++) {
        const o1 = this.ctx.createOscillator();
        const o2 = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o1.type = i < 2 ? 'sine' : 'triangle';
        o2.type = 'sine';
        o1.frequency.value = this._padFreqs[i];
        o2.frequency.value = this._padFreqs[i] * (1 + (i % 2 ? 0.0021 : -0.0018));
        g.gain.value = gains[i];
        o1.connect(g);
        o2.connect(g);
        g.connect(this._filter);
        o1.start();
        o2.start();
        this._oscs.push({ o1, o2, g });
      }
      this._filter.connect(this.fallbackGain).connect(this._musicHp);

      // Dedicated SFX bus
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
      this.sfxGain.connect(this.master);

      // Soft airy pink-noise wash for high-speed Free Flight (bandpass mapped 200..700 Hz by speed)
      const len = this.ctx.sampleRate * 4;
      const rawNoise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = rawNoise.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2) * 0.35;
      }
      const noiseBuf = buildSeamlessLoop(this.ctx, rawNoise, { fadeSec: 0.8, minStart: 0.1, endTrim: 0.1, autoTrim: false });
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      this._windFilter = this.ctx.createBiquadFilter();
      this._windFilter.type = 'bandpass';
      this._windFilter.frequency.value = 220;
      this._windFilter.Q.value = 0.65;
      this._shimmerGain = this.ctx.createGain();
      this._shimmerGain.gain.value = 0.0001;
      noise.connect(this._windFilter).connect(this._shimmerGain).connect(this.sfxGain);
      noise.start();
      this.nodes.push(noise, this._windFilter, this._shimmerGain);

      if (typeof document !== 'undefined' && !this._onVisChange) {
        this._onVisChange = () => this.setHidden(document.hidden);
        document.addEventListener('visibilitychange', this._onVisChange);
      }
    }

    if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    this.enabled = true;
    this._playBlocked = false;
    this._t = {};
    rampDiscrete(this.master.gain, this._hidden ? 0.0001 : 0.94, this.ctx.currentTime, 0.45);
    await this._ensureManifest();
    void this._loadAllSfx();

    // Pre-start the appropriate stem immediately; stagger remaining stems one at a time
    // so 4 large stereo MP3 decodes never pile up on the same frame during Act 1/2 playback.
    const initStem = this._pickStem(this.lastMode || 'film', Math.max(0, this.lastAct));
    void this._activateStem(initStem);
    const otherStems = ACTIVE_STEMS.filter(k => k !== initStem);
    otherStems.forEach((k, idx) => {
      setTimeout(() => {
        if (!this.enabled) return;
        const run = () => { if (this.enabled) void this._ensureStemBuffer(k); };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2000 });
        else run();
      }, 3000 + idx * 4500);
    });

    if (this.pendingCaseCue && this.voiceEnabled && !this._hidden) {
      const cc = this.pendingCaseCue;
      this.pendingCaseCue = null;
      this.playCueVoice(cc, 0, 'case');
    }
    return true;
  }

  /** Suspend audio & pause film voice while tab is hidden so voice never drifts ahead of rAF. */
  setHidden(hidden) {
    this._hidden = !!hidden;
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (this._hidden) {
      if (this.voiceEl && this.voiceKind === 'film' && !this.voiceEl.paused && !this.voiceEl.ended) {
        try { this.voiceEl.pause(); this._voicePausedByHide = true; } catch {}
      }
      rampDiscrete(this.master.gain, 0.0001, now, 0.06);
      if (this._suspendTimer) clearTimeout(this._suspendTimer);
      this._suspendTimer = setTimeout(() => {
        this._suspendTimer = null;
        if (this._hidden && this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }, 220);
    } else {
      if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; }
      const restore = () => {
        if (!this.ctx || !this.enabled || this._hidden) return;
        rampDiscrete(this.master.gain, 0.94, this.ctx.currentTime, 0.25);
        if (this._voicePausedByHide && this.voiceEl && this.voiceKind === 'film' && this.voiceEnabled && !this.voiceEl.ended) {
          this._voicePausedByHide = false;
          this.voiceEl.play().catch(() => { this._playBlocked = true; });
        }
      };
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(restore).catch(() => {});
      } else {
        restore();
      }
    }
  }

  notifySeek() {
    this._lastSeekMs = performance.now();
    this._finaleEnded = false;
    this._stopFinale(0.25);
  }

  setMix({ voice, music, sfx, voiceEnabled, musicEnabled, sfxEnabled } = {}) {
    if (typeof voice === 'number') this.voiceVolume = Math.max(0, Math.min(1, voice));
    if (typeof music === 'number') this.musicVolume = Math.max(0, Math.min(1, music));
    if (typeof sfx === 'number') this.sfxVolume = Math.max(0, Math.min(1, sfx));
    if (typeof voiceEnabled === 'boolean') this.voiceEnabled = voiceEnabled;
    if (typeof musicEnabled === 'boolean') this.musicEnabled = musicEnabled;
    if (typeof sfxEnabled === 'boolean') this.sfxEnabled = sfxEnabled;
    if (this.voiceEl) {
      this.voiceEl.volume = this.voiceVolume;
      if (!this.voiceEnabled && !this.voiceEl.paused) this.voiceEl.pause();
    }
    if (this.sfxGain && this.ctx) {
      rampDiscrete(this.sfxGain.gain, this.sfxEnabled ? this.sfxVolume : 0, this.ctx.currentTime, 0.08);
    }
    if (this.bedGain && this.ctx && !this.musicEnabled) {
      this._t.bed = 0.0001;
      rampDiscrete(this.bedGain.gain, 0.0001, this.ctx.currentTime, 0.18);
    }
  }

  getMix() {
    return {
      enabled: this.enabled,
      voice: this.voiceVolume,
      music: this.musicVolume,
      sfx: this.sfxVolume,
      voiceEnabled: this.voiceEnabled,
      musicEnabled: this.musicEnabled,
      sfxEnabled: this.sfxEnabled,
      activeStem: this.activeStemKey
    };
  }

  async _ensureStemBuffer(key) {
    if (!this.ctx || !STEM_DEFS[key]) return null;
    const def = STEM_DEFS[key];
    if (this.availableStems.size > 0 && !this.availableStems.has(def.file)) return null;
    if (this._stemLoop.has(key)) return this._stemLoop.get(key);
    if (this._stemLoading.has(key)) return this._stemLoading.get(key);
    const p = fetch(this._resolveUrl(def.file))
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then(ab => this.ctx ? this.ctx.decodeAudioData(ab) : null)
      .then(raw => {
        if (raw && this.ctx) {
          this._stemRaw.set(key, raw);
          const loopBuf = buildSeamlessLoop(this.ctx, raw, {
            fadeSec: def.fadeSec,
            minStart: def.minStart,
            endTrim: 0.5,
            autoTrim: true
          });
          this._stemLoop.set(key, loopBuf);
          this._stemLoading.delete(key);
          return loopBuf;
        }
        this._stemLoading.delete(key);
        return null;
      })
      .catch(() => {
        this._stemLoading.delete(key);
        return null;
      });
    this._stemLoading.set(key, p);
    return p;
  }

  _startStemDeck(key, buf, { startOffset = 0 } = {}) {
    if (!this.ctx || !buf || this._stemDecks.has(key)) return;
    const def = STEM_DEFS[key];
    const bus = this.ctx.createGain();
    bus.gain.value = 0.0001;
    const extras = [];
    if (def.warmSat > 0 && this._satCurve) {
      // Gentle parallel saturation so contrabass warmth translates on tiny laptop speakers
      const dry = this.ctx.createGain();
      dry.gain.value = 1 - def.warmSat;
      const sat = this.ctx.createWaveShaper();
      sat.curve = this._satCurve;
      sat.oversample = 'none';
      const wet = this.ctx.createGain();
      wet.gain.value = def.warmSat;
      bus.connect(dry).connect(this._musicHp);
      bus.connect(sat).connect(wet).connect(this._musicHp);
      extras.push(dry, sat, wet);
    } else {
      bus.connect(this._musicHp);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const trim = this.ctx.createGain();
    trim.gain.value = def.gain;
    src.connect(trim).connect(bus);
    extras.push(trim);
    const off = Math.max(0, Math.min(Math.max(0, buf.duration - 1), startOffset));
    src.start(this.ctx.currentTime, off);
    this._stemDecks.set(key, { bus, src, extras });
  }

  _stopFinale(tau = 1.2) {
    if (!this._finale || !this.ctx) return;
    const fin = this._finale;
    this._finale = null;
    try {
      rampDiscrete(fin.bus.gain, 0.0001, this.ctx.currentTime, tau);
      setTimeout(() => {
        try { fin.src.stop(); fin.src.disconnect(); fin.trim?.disconnect(); fin.bus.disconnect(); } catch {}
      }, Math.ceil(tau * 4200) + 150);
    } catch {}
  }

  /** Restart a stem deck at a fresh offset (e.g. after a map-mode rest) while silent. */
  _restartDeckRandom(key) {
    const deck = this._stemDecks.get(key);
    const buf = this._stemLoop.get(key);
    if (!deck || !buf || !this.ctx) return;
    try { deck.src.stop(); deck.src.disconnect(); } catch {}
    const trim = deck.extras[deck.extras.length - 1];
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(trim || deck.bus);
    const off = Math.random() * Math.max(1, buf.duration - 8);
    src.start(this.ctx.currentTime, off);
    deck.src = src;
  }

  async _activateStem(key, { finale = false, time = 0, randomOffset = false } = {}) {
    if (!this.ctx || !STEM_DEFS[key]) return;
    const prevKey = this.activeStemKey;
    this.activeStemKey = key;
    const loopBuf = await this._ensureStemBuffer(key);
    if (!this.ctx || !loopBuf || this.activeStemKey !== key) return;

    const now = this.ctx.currentTime;
    // Fade out fallback synth bridge promptly (0.4 s tau) to avoid harmonic overlap
    if (this.fallbackGain) {
      rampDiscrete(this.fallbackGain.gain, 0.0001, now, 0.40);
    }

    if (finale && key === 'wonder' && this._stemRaw.has('wonder')) {
      if (!this._finale) {
        const raw = this._stemRaw.get('wonder');
        const fracRem = Math.max(0.15, Math.min(1.0, (FILM_NOMINAL_END - time) / (FILM_NOMINAL_END - ACT7_NOMINAL_START)));
        const remEst = Math.max(8, Math.min(raw.duration - 2, fracRem * ACT7_REAL_EST_SEC));
        const offset = Math.max(0, raw.duration - remEst);
        const bus = this.ctx.createGain();
        bus.gain.setValueAtTime(0.0001, now);
        bus.connect(this._musicHp);
        const src = this.ctx.createBufferSource();
        src.buffer = raw;
        src.loop = false;
        const trim = this.ctx.createGain();
        trim.gain.value = STEM_DEFS.wonder.gain;
        src.connect(trim).connect(bus);
        src.onended = () => {
          try { src.disconnect(); trim.disconnect(); bus.disconnect(); } catch {}
          if (this._finale?.src === src) {
            this._finale = null;
            this._finaleEnded = true;
          }
        };
        src.start(now, offset);
        rampDiscrete(bus.gain, 1.0, now, 2.8);
        this._finale = { bus, src, trim };
      }
      // Fade down all looping decks gently while the back-timed finale blooms in
      for (const [k, deck] of this._stemDecks.entries()) {
        rampDiscrete(deck.bus.gain, 0.0001, now, 2.1);
      }
      return;
    }

    this._stopFinale(2.0);
    const startOffset = randomOffset ? Math.random() * Math.max(1, loopBuf.duration - 8) : 0;
    this._startStemDeck(key, loopBuf, { startOffset });

    // True dip-crossfade between distinct stems: recede the outgoing track first, hold the
    // incoming deck near silence briefly so two keys never clash on top of each other, then
    // bloom the new stem in smoothly. On initial boot (no prevKey) or rapid scrub-back into
    // an already-audible deck, bloom straight in without stalling.
    const isSwitch = !!(prevKey && prevKey !== key);
    const isSeek = (performance.now() - this._lastSeekMs) < 1000;
    const outTau = isSeek ? 0.90 : 1.65;
    const holdSec = isSeek ? 0.65 : 2.10;
    const inTau = isSwitch ? (isSeek ? 1.40 : 3.20) : 2.20;
    for (const [k, deck] of this._stemDecks.entries()) {
      const active = k === this.activeStemKey;
      const g = deck.bus.gain;
      if (active) {
        const cur = Math.max(0.0001, g.value);
        if (isSwitch && cur < 0.15) {
          try {
            if (typeof g.cancelAndHoldAtTime === 'function') {
              g.cancelAndHoldAtTime(now);
            } else {
              g.cancelScheduledValues(now);
              g.setValueAtTime(cur, now);
            }
            g.setValueAtTime(cur, now + holdSec);
            g.setTargetAtTime(1.0, now + holdSec, inTau);
          } catch {
            rampDiscrete(g, 1.0, now, inTau);
          }
        } else {
          rampDiscrete(g, 1.0, now, isSwitch ? 1.8 : inTau);
        }
      } else {
        rampDiscrete(g, 0.0001, now, outTau);
      }
    }
  }

  async _loadAllSfx() {
    if (this._sfxLoading || !this.ctx) return;
    this._sfxLoading = true;
    await Promise.all(Object.entries(SFX_DEFS).map(async ([name, def]) => {
      if (this.availableSfx.size > 0 && !this.availableSfx.has(def.file)) return;
      if (this._sfxBuffers.has(name)) return;
      try {
        const r = await fetch(this._resolveUrl(def.file));
        if (!r.ok) return;
        const ab = await r.arrayBuffer();
        if (!this.ctx) return;
        const buf = await this.ctx.decodeAudioData(ab);
        this._sfxBuffers.set(name, buf);
        if (name === 'starRumble' || name === 'blackholeHum') {
          this._ambLoopBuffers.set(name, buildSeamlessLoop(this.ctx, buf, {
            fadeSec: 1.6, minStart: 0.4, endTrim: 0.4, autoTrim: false
          }));
        }
      } catch {}
    }));
  }

  playSfx(name, mult = 1.0, { duckUnderVoice = true } = {}) {
    if (!this.enabled || !this.sfxEnabled || !this.ctx || !this.sfxGain || this._hidden) return;
    const def = SFX_DEFS[name];
    if (!def) return;
    const nowMs = performance.now();
    const last = this._sfxLastMs.get(name) || 0;
    if (nowMs - last < def.cooldown * 1000) return;
    const buf = this._sfxBuffers.get(name);
    if (!buf) return;
    this._sfxLastMs.set(name, nowMs);
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (def.jitter) {
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
    }
    const g = this.ctx.createGain();
    const duck = (duckUnderVoice && this.isVoiceSpeaking()) ? 0.55 : 1.0;
    g.gain.setValueAtTime(Math.max(0.0001, def.gain * mult * duck), now);
    src.connect(g).connect(this.sfxGain);
    src.start(now);
    src.onended = () => { try { src.disconnect(); g.disconnect(); } catch {} };
  }

  /** Subtle warm chime when warping to a star (uses real glass-harmonic SFX once decoded). */
  pulse(freq = 440, level = 0.032) {
    if (!this.enabled || !this.sfxEnabled || !this.ctx || !this.sfxGain || this._hidden) return;
    if (this._sfxBuffers.has('focus')) {
      this.playSfx('focus', Math.min(1.15, level / 0.04));
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const peak = this.isVoiceSpeaking() ? level * 0.5 : level;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.9);
  }

  async _ensureManifest() {
    if (this.available) return this.available;
    if (!this._manifestPromise) {
      this._manifestPromise = fetch(this.audioRoot + 'manifest.json')
        .then(r => r.ok ? r.json() : { files: [], durations: {}, stems: [], sfx: [] })
        .then(j => {
          this.available = new Set(Array.isArray(j?.files) ? j.files : []);
          this.availableStems = new Set(Array.isArray(j?.stems) ? j.stems : Object.values(STEM_DEFS).map(d => d.file));
          this.availableSfx = new Set(Array.isArray(j?.sfx) ? j.sfx : Object.values(SFX_DEFS).map(d => d.file));
          this.durations = (j && typeof j.durations === 'object' && j.durations) ? j.durations : {};
          this.manifestMeta = { voice: j?.voice || null, model: j?.model || null, count: this.available.size };
          return this.available;
        })
        .catch(() => {
          this.available = new Set();
          this.durations = {};
          return this.available;
        });
    }
    return this._manifestPromise;
  }

  _resolveUrl(rel) {
    return rel.startsWith('http') || rel.startsWith('./') || rel.startsWith('/') ? rel : this.audioRoot + rel;
  }

  getCueDuration(cue) {
    if (!cue || !cue.audio) return 0;
    const baseName = cue.audio.split('/').pop();
    if (this.activeCueId === cue.id && this.voiceEl && Number.isFinite(this.voiceEl.duration) && this.voiceEl.duration > 0.1) {
      return this.voiceEl.duration;
    }
    const d = this.durations[baseName];
    return Number.isFinite(d) && d > 0.1 ? d : 0;
  }

  isVoiceSpeaking(kind = null) {
    if (!this.enabled || !this.voiceEnabled || !this.voiceEl) return false;
    if (kind && this.voiceKind !== kind) return false;
    return !this.voiceEl.paused && !this.voiceEl.ended && this.voiceEl.readyState >= 2;
  }

  getVoiceProgress(kind = null, cueId = null) {
    if (!this.enabled || !this.voiceEnabled || this._playBlocked || !this.voiceEl) return null;
    if (kind && this.voiceKind !== kind) return null;
    if (cueId && this.activeCueId !== cueId) return null;
    const dur = this.getCueDuration(this._activeCueObj || { id: this.activeCueId, audio: this.voiceEl.src });
    if (!(dur > 0.1)) return null;
    if (this.voiceEl.ended) return { p: 1, ended: true };
    if (this.voiceEl.readyState < 1) return { p: 0, ended: false };
    return { p: Math.max(0, Math.min(1, this.voiceEl.currentTime / dur)), ended: false };
  }

  preloadCue(cue) {
    if (!this.enabled || !this.voiceEnabled || !cue || !cue.audio || !this.available) return;
    if (this.missing.has(cue.audio)) return;
    const baseName = cue.audio.split('/').pop();
    if (!this.available.has(baseName)) return;
    if (this.preloaded?.file === baseName) return;
    if (this.voiceEl && this.activeCueId === cue.id) return;
    try {
      const el = new Audio();
      el.preload = 'auto';
      el.src = this._resolveUrl(cue.audio);
      el.load();
      this.preloaded = { file: baseName, el };
    } catch {}
  }

  getFilmTimeScale(cue, time, dtSec = 0.016) {
    if (!this.enabled || !this.voiceEnabled || !cue || !cue.audio || this.missing.has(cue.audio)) {
      return 1.0;
    }
    const baseName = cue.audio.split('/').pop();
    const slot = Math.max(0.5, (cue.end ?? 0) - (cue.start ?? 0));
    const remSlot = Math.max(0, (cue.end ?? 0) - time);

    if (this.voiceKind !== 'film' || this.activeCueId !== cue.id) {
      if (this.available?.has(baseName) && !this._playBlocked && time - (cue.start ?? 0) < 0.25) {
        const dur = this.getCueDuration(cue);
        if (dur > slot) return Math.max(0.12, Math.min(1.0, slot / (dur + 0.30)));
      }
      return 1.0;
    }

    if (!this.voiceEl) {
      if (remSlot <= 0.18 && (performance.now() - this._loadStartMs) < 1800) return 0.0;
      return 1.0;
    }
    if (this.voiceEl.ended || this._playBlocked) return 1.0;

    if (this.voiceEl.paused || this.voiceEl.readyState < 2) {
      if (!this._startedOnce && remSlot <= 0.18 && (performance.now() - this._loadStartMs) < 1800) return 0.0;
      return 1.0;
    }

    if (Math.abs(this.voiceEl.currentTime - this._lastAudioTime) < 0.002) {
      this._stallSec += dtSec;
      if (this._stallSec > 2.5) return 1.0;
    } else {
      this._lastAudioTime = this.voiceEl.currentTime;
      this._stallSec = 0;
    }

    const dur = this.getCueDuration(cue);
    if (!dur) return 1.0;
    const remAudio = Math.max(0, dur - this.voiceEl.currentTime) + 0.28;
    if (remSlot <= 0.08 && remAudio > 0.20) return 0.0;
    if (remAudio > remSlot && remAudio > 0.05) {
      return Math.max(0.08, Math.min(1.0, remSlot / remAudio));
    }
    if (cue.fillSlot && remSlot > remAudio && remAudio > 0.05) {
      return Math.max(1.0, Math.min(2.05, remSlot / remAudio));
    }
    return 1.0;
  }

  _updateStarAmbience(active, caseObj, speaking, now, levelScale = 1.0) {
    if (!this.ctx || !this.sfxGain) return false;
    if (!active || !caseObj) {
      if (this._ambience) {
        this._setSmooth('ambGain', this._ambience.gain.gain, 0.0001, now, 0.55);
      }
      this._lastCaseId = null;
      this._fluxArmedHigh = false;
      this._fluxArmedLow = false;
      return false;
    }
    const st = caseObj.stageType || '';
    const isBh = st === 'black-hole';
    const wantKind = isBh ? 'bh' : 'star';
    const sfxKey = isBh ? 'blackholeHum' : 'starRumble';
    const buf = this._ambLoopBuffers.get(sfxKey) || this._sfxBuffers.get(sfxKey);
    if (!buf) return false;

    if (!this._ambience || this._ambience.kind !== wantKind) {
      if (this._ambience) {
        const old = this._ambience;
        try {
          rampDiscrete(old.gain.gain, 0.0001, now, 0.35);
          setTimeout(() => {
            try {
              old.src.stop(); old.src.disconnect();
              old.hp.disconnect(); old.lp.disconnect();
              old.dry.disconnect(); old.sat.disconnect(); old.wet.disconnect();
              old.gain.disconnect();
            } catch {}
          }, 1500);
        } catch {}
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true; // Seam-free pre-rendered equal-power buffer

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 75;
      hp.Q.value = 0.7;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 800;
      lp.Q.value = 0.65;

      // Parallel warmth saturation (18%) so tiny laptop speakers infer the fundamental
      const dry = this.ctx.createGain();
      dry.gain.value = 0.82;
      const sat = this.ctx.createWaveShaper();
      sat.curve = this._satCurve || makeSoftSatCurve(2.2);
      sat.oversample = 'none';
      const wet = this.ctx.createGain();
      wet.gain.value = 0.18;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      src.connect(hp).connect(lp);
      lp.connect(dry).connect(gain);
      lp.connect(sat).connect(wet).connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);

      this._ambience = { kind: wantKind, src, hp, lp, dry, sat, wet, gain };
      delete this._t.ambGain;
      delete this._t.ambRate;
      delete this._t.ambLp;
    }

    // Consonant just-intonation ratios against score-stellar-awe (measured tonic A):
    //   blackhole-hum measured tonic C -> 0.8333 (5/6) locks C down to A unison!
    //   star-rumble measured broadband/G -> 0.75 (D), 0.8889 (F), 1.0 (G), 1.3333 (C), 1.5 (D).
    const bp = Number.isFinite(caseObj.bp_rp) ? caseObj.bp_rp : 1.0;
    const mg = Number.isFinite(caseObj.abs_g) ? caseObj.abs_g : 3.5;
    let rate = 1.0;
    let lp = 820;
    if (isBh) {
      rate = 0.8333; // C -> A unison
      lp = 620;
    } else if (mg > 8.2 || st === 'white-dwarf-debris') {
      rate = 1.5;
      lp = 1650;
    } else if (bp < 0.35) {
      rate = 1.3333;
      lp = 1250;
    } else if (mg < 1.2 && bp >= 1.0) {
      rate = 0.75;
      lp = 600;
    } else if (bp >= 1.65) {
      rate = 0.8889;
      lp = 700;
    }
    this._setSmooth('ambRate', this._ambience.src.playbackRate, rate, now, 0.55);
    this._setSmooth('ambLp', this._ambience.lp.frequency, speaking ? Math.min(lp, 620) : lp, now, 0.45);
    const base = SFX_DEFS[sfxKey].gain * levelScale;
    this._setSmooth('ambGain', this._ambience.gain.gain, speaking ? base * 0.44 : base, now, 1.15);
    return true;
  }

  _updateMapRest(inMap, nowMs) {
    const mr = this._mapRest;
    if (!inMap) {
      mr.inMap = false;
      mr.resting = false;
      return false;
    }
    if (!mr.inMap) {
      mr.inMap = true;
      mr.resting = false;
      // Play ~3.2-4.2 min before taking a gentle 35-50 s documentary rest
      mr.phaseEndsMs = nowMs + (195 + Math.random() * 55) * 1000;
      return false;
    }
    if (nowMs >= mr.phaseEndsMs) {
      mr.resting = !mr.resting;
      if (mr.resting) {
        mr.phaseEndsMs = nowMs + (35 + Math.random() * 15) * 1000;
      } else {
        mr.phaseEndsMs = nowMs + (195 + Math.random() * 55) * 1000;
        this._restartDeckRandom(this._pickStem('map', 0));
      }
    }
    return mr.resting;
  }

  update({
    actIndex = 0, speedNorm = 0, paused = false, cue = null, nextCue = null,
    time = 0, rate = 1, mode = 'film', caseObj = null, caseFlux = null,
    caseFluxRange = null, caseScrubbing = false, caseFromFilm = false
  } = {}) {
    const prevMode = this.lastMode;
    this.lastMode = mode;
    if (!this.enabled || !this.ctx || this._hidden) {
      this.lastAct = actIndex;
      return;
    }
    this.rate = Math.max(0.5, Math.min(3.0, rate || 1));
    const now = this.ctx.currentTime;
    const nowMs = performance.now();
    const chord = this._actChords[Math.max(0, Math.min(this._actChords.length - 1, actIndex))];
    if (actIndex !== this.lastAct) {
      this.lastAct = actIndex;
      for (let i = 0; i < this._oscs.length; i++) {
        this._oscs[i].o1.frequency.setTargetAtTime(chord[i], now, 2.0);
        this._oscs[i].o2.frequency.setTargetAtTime(chord[i] * (1 + (i % 2 ? 0.0021 : -0.0018)), now, 2.0);
      }
    }

    // Cinema J-cut lookahead in film mode: begin dip-crossfade ~4.5 s BEFORE the two score
    // handoffs (Acts 3 & 6) so the outgoing track settles and the incoming track blooms across
    // the visual boundary without clashing or snapping.
    let musicAct = actIndex;
    if (mode === 'film' && !paused) {
      const lookT = time + 4.5;
      if (lookT >= 242) musicAct = 6;
      else if (lookT >= 194) musicAct = 5;
      else if (lookT >= 158) musicAct = 4;
      else if (lookT >= 108) musicAct = 3;
      else if (lookT >= 70) musicAct = 2;
      else if (lookT >= 28) musicAct = 1;
    }
    const desiredStem = this._pickStem(mode, musicAct);
    const wantFinale = false; // Keep Act 6 -> Act 7 -> Map on one continuous stellarAwe arc
    if (!wantFinale) this._finaleEnded = false;
    const enteringMap = mode === 'map' && prevMode !== 'map';
    if (desiredStem !== this.activeStemKey || (wantFinale && !this._finale && !this._finaleEnded && time < FILM_NOMINAL_END - 1.5)) {
      void this._activateStem(desiredStem, { finale: wantFinale && !this._finaleEnded, time, randomOffset: enteringMap });
    } else if (!wantFinale && this._finale) {
      void this._activateStem(desiredStem, { finale: false, randomOffset: enteringMap });
    }

    // Mode-aware cue synchronization
    if (mode === 'case') {
      if (this.voiceKind === 'film') this.stopVoice();
      if (!this.voiceEnabled && this.voiceEl && !this.voiceEl.paused) this.voiceEl.pause();
    } else if (mode === 'film') {
      if (this.voiceKind === 'case') this.stopVoice();
      if (paused || !this.voiceEnabled) {
        if (this.voiceEl && !this.voiceEl.paused) this.voiceEl.pause();
      } else if (cue && cue.audio) {
        if (nextCue) this.preloadCue(nextCue);
        if (cue.id !== this.activeCueId || this.voiceKind !== 'film') {
          const slot = Math.max(0.5, (cue.end ?? 0) - (cue.start ?? 0));
          const rawOff = Math.max(0, time - (cue.start ?? 0));
          const dur = this.getCueDuration(cue);
          const offsetSec = (rawOff > 0.65 && dur > 0) ? (rawOff / slot) * dur : rawOff;
          const tailLimit = dur > 0 ? dur - 0.35 : slot - 0.35;
          if (offsetSec < tailLimit) {
            this.playCueVoice(cue, offsetSec, 'film');
          }
        } else if (this.voiceEl) {
          if (Math.abs(this.voiceEl.playbackRate - this.rate) > 0.01) {
            try { this.voiceEl.playbackRate = this.rate; } catch {}
          }
          if (this.voiceEl.paused && !this.voiceEl.ended && this.voiceEl.readyState >= 2
              && this._startedOnce && !this._playBlocked && !this.missing.has(cue.audio)) {
            this.voiceEl.play().catch(() => { this._playBlocked = true; });
          }
        }
      } else {
        if (nextCue) this.preloadCue(nextCue);
        if (this.voiceKind === 'film' && (!this.voiceEl || this.voiceEl.ended)) {
          this.activeCueId = null;
        }
      }
    } else {
      if (this.voiceKind === 'film') this.stopVoice();
    }

    // Smooth auto-ducking with 1.4 s hold-before-release (eliminates pumping between sentences)
    const speaking = this.isVoiceSpeaking();
    if (speaking) this._lastSpokeMs = nowMs;
    const duckActive = speaking || (nowMs - this._lastSpokeMs) < 1400;

    // Helioseismic star / black-hole ambience (full in case mode, subtle 0.40x in Act 6 film preview)
    const wantAmb = (mode === 'case' || (mode === 'film' && caseFromFilm)) && !!caseObj;
    const ambScale = (mode === 'film' && caseFromFilm) ? 0.40 : 1.0;
    const ambActive = this._updateStarAmbience(wantAmb, caseObj, speaking, now, ambScale);

    // Narrative arc shaping: Act 3 ("The Machine") more intimate/private; Act 7 ("Your Turn") more open
    const isIntimateAct3 = mode === 'film' && actIndex === 2;
    const isFinaleAct7 = mode === 'film' && actIndex === 6;
    const arcGain = isIntimateAct3 ? 0.79 : (isFinaleAct7 ? 1.19 : 1.0);
    const mapResting = this._updateMapRest(mode === 'map', nowMs);

    const musicScale = (this.musicEnabled && !mapResting) ? this.musicVolume : 0;
    const baseLevel = (paused ? 0.105 : duckActive ? 0.092 : 0.210) * arcGain;
    this._setSmooth('bed', this.bedGain.gain, Math.max(0.0001, baseLevel * musicScale), now, mapResting ? 2.8 : (duckActive ? 0.24 : 1.25));

    const dipDb = duckActive ? (isIntimateAct3 ? -5.0 : -4.2) : -0.6;
    this._setSmooth('dip', this._voiceDip.gain, dipDb, now, duckActive ? 0.22 : 1.0);

    if (this._musicLowShelf) {
      this._setSmooth('lowShelf', this._musicLowShelf.gain, ambActive ? 0.5 : (isIntimateAct3 ? 1.2 : 2.2), now, 0.8);
    }
    if (this._musicAirShelf) {
      this._setSmooth('airShelf', this._musicAirShelf.gain, duckActive ? 0.2 : (isIntimateAct3 ? 0.6 : 1.8), now, 0.8);
    }

    let lpTarget = paused ? 7200 : duckActive ? 9800 : 16500;
    if (isIntimateAct3) lpTarget = Math.min(lpTarget, 7600);
    if (isFinaleAct7 && !duckActive) lpTarget = 16500;
    this._setSmooth('lp', this._musicLp.frequency, lpTarget, now, duckActive ? 0.30 : 1.0);

    // Give the sub-105 Hz band to the star/black hole when ambience is playing (zero bass mud)
    this._setSmooth('hp', this._musicHp.frequency, ambActive ? 105 : 32, now, 0.9);

    // Fallback synth filter breathing & speed-mapped Free-Flight airy wash (200..700 Hz)
    const cutoff = paused ? 220 : (duckActive ? 280 : 340) + Math.min(1, speedNorm) * (duckActive ? 140 : 300);
    this._setSmooth('fbCut', this._filter.frequency, cutoff, now, 0.5);
    const freeT = (mode === 'free' && speedNorm > 0.22) ? Math.min(1, (speedNorm - 0.22) / 0.62) : 0;
    this._setSmooth('windGain', this._shimmerGain.gain, Math.max(0.0001, freeT * 0.072), now, 0.35);
    if (this._windFilter) {
      this._setSmooth('windFreq', this._windFilter.frequency, 200 + freeT * 500, now, 0.35);
    }

    // Normalized per-star flux threshold SFX with 70%/30% hysteresis:
    //   - never during Act 6 film previews, manual scrubber drags, or active narration
    //   - at most once per cycle (10 s cooldown), single clean gain stage (no double-ducking)
    if (mode === 'case' && !caseFromFilm && caseObj && Number.isFinite(caseFlux) && !paused) {
      const cid = caseObj.id ?? caseObj.source_id ?? caseObj.publicId ?? '';
      if (cid !== this._lastCaseId) {
        this._lastCaseId = cid;
        this._fluxArmedHigh = false;
        this._fluxArmedLow = false;
      }
      if (!caseScrubbing) {
        const st = caseObj.stageType || '';
        const upSpan = (caseFluxRange && Number.isFinite(caseFluxRange.max)) ? (caseFluxRange.max - 1.0) : 0;
        const downSpan = (caseFluxRange && Number.isFinite(caseFluxRange.min)) ? (1.0 - caseFluxRange.min) : 0;

        if (upSpan >= 0.025) {
          const normUp = (caseFlux - 1.0) / upSpan;
          if (normUp <= 0.30) this._fluxArmedHigh = true;
          else if (this._fluxArmedHigh && normUp >= 0.70) {
            this._fluxArmedHigh = false;
            if (!speaking) {
              if (st === 'brightening-outburst' || st === 'flare-star') {
                this.playSfx('flareSurge', 0.85, { duckUnderVoice: false });
              } else if (st === 'pulsating-star') {
                this.playSfx('pulseWave', 0.80, { duckUnderVoice: false });
              }
            }
          }
        }

        if (downSpan >= 0.025 && DIP_STAGES.has(st)) {
          const normDown = (1.0 - caseFlux) / downSpan;
          if (normDown <= 0.30) this._fluxArmedLow = true;
          else if (this._fluxArmedLow && normDown >= 0.70) {
            this._fluxArmedLow = false;
            if (!speaking) {
              this.playSfx('eclipseHush', 0.80, { duckUnderVoice: false });
            }
          }
        }
      }
    }
  }

  playCueVoice(cue, offsetSec = 0, kind = 'film') {
    if (!cue || !cue.audio) return;
    if (!this.enabled) {
      if (kind === 'case') this.pendingCaseCue = cue;
      return;
    }
    if (!this.voiceEnabled || this.missing.has(cue.audio)) return;

    this.stopVoice();
    this.activeCueId = cue.id;
    this.voiceKind = kind;
    this._activeCueObj = cue;
    this._loadStartMs = performance.now();
    this._startedOnce = false;
    this._playBlocked = false;
    this._lastAudioTime = 0;
    this._stallSec = 0;

    const rel = cue.audio;
    const baseName = rel.split('/').pop();
    if (!this.available) {
      this._ensureManifest().then(set => {
        if (this.activeCueId === cue.id && this.voiceKind === kind && this.enabled && this.voiceEnabled && set.has(baseName)) {
          this.playCueVoice(cue, offsetSec, kind);
        }
      });
      return;
    }
    if (!this.available.has(baseName)) return;

    let el = null;
    if (this.preloaded && this.preloaded.file === baseName) {
      el = this.preloaded.el;
      this.preloaded = null;
    } else {
      el = new Audio();
      el.preload = 'auto';
      el.src = this._resolveUrl(rel);
    }
    el.volume = this.voiceVolume;
    try {
      el.playbackRate = kind === 'film' ? this.rate : 1.0;
      if ('preservesPitch' in el) el.preservesPitch = true;
    } catch {}

    el.addEventListener('error', () => {
      this.missing.add(rel);
      if (this.voiceEl === el) {
        this.voiceEl = null;
        this.activeCueId = null;
      }
    }, { once: true });

    const startPlayback = () => {
      if (this.voiceEl !== el || !this.enabled || !this.voiceEnabled || this._startedOnce || this._hidden) return;
      this._startedOnce = true;
      try {
        if (offsetSec > 0.25 && Number.isFinite(el.duration) && offsetSec < el.duration - 0.12) {
          el.currentTime = offsetSec;
        }
      } catch {}
      this._lastAudioTime = el.currentTime || 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => { this._playBlocked = true; });
      }
    };

    this.voiceEl = el;
    if (el.readyState >= 2) {
      startPlayback();
    } else {
      el.addEventListener('canplay', startPlayback, { once: true });
    }
  }

  stopVoice() {
    this._voicePausedByHide = false;
    if (this.voiceEl) {
      try { this.voiceEl.pause(); this.voiceEl.removeAttribute('src'); this.voiceEl.load(); } catch {}
      this.voiceEl = null;
    }
    this.activeCueId = null;
    this.voiceKind = null;
    this._activeCueObj = null;
    this.pendingCaseCue = null;
    this._startedOnce = false;
    this._stallSec = 0;
  }

  dispose() {
    if (this._onVisChange && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisChange);
      this._onVisChange = null;
    }
    if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; }
    this.stopVoice();
    if (this.preloaded?.el) {
      try { this.preloaded.el.removeAttribute('src'); this.preloaded.el.load(); } catch {}
      this.preloaded = null;
    }
    if (this._finale) {
      try { this._finale.src.stop(); this._finale.src.disconnect(); this._finale.trim?.disconnect(); this._finale.bus.disconnect(); } catch {}
      this._finale = null;
    }
    for (const deck of this._stemDecks.values()) {
      try { deck.src.stop(); deck.src.disconnect(); } catch {}
      for (const n of deck.extras || []) { try { n.disconnect(); } catch {} }
      try { deck.bus.disconnect(); } catch {}
    }
    if (this._ambience) {
      try {
        this._ambience.src.stop(); this._ambience.src.disconnect();
        this._ambience.hp.disconnect(); this._ambience.lp.disconnect();
        this._ambience.dry.disconnect(); this._ambience.sat.disconnect(); this._ambience.wet.disconnect();
        this._ambience.gain.disconnect();
      } catch {}
      this._ambience = null;
    }
    this._stemDecks.clear();
    this._stemRaw.clear();
    this._stemLoop.clear();
    this._sfxBuffers.clear();
    this._ambLoopBuffers.clear();
    for (const o of this._oscs) {
      try { o.o1.stop(); o.o2.stop(); o.o1.disconnect(); o.o2.disconnect(); o.g.disconnect(); } catch {}
    }
    this._oscs = [];
    for (const n of this.nodes) {
      try { n.stop?.(); n.disconnect?.(); } catch {}
    }
    this.nodes = [];
    if (this.ctx) {
      try { this.ctx.close(); } catch {}
      this.ctx = null;
    }
  }
}
