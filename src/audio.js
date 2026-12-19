import { BufferedNarration, isAppleTouchDevice, loadNarration } from './narration.js';

// Documentary 3-bus audio engine for "When Stars Grow Dark":
//  1. Voice bus: ElevenLabs eleven_v4 cue-synced narration on <audio>, with next-cue preloading,
//     playbackRate sync, and smooth voice-aware film timeline dilation. On same-origin http(s)
//     the element is routed through the master (per-clip BS.1770 trim, true-peak-safe
//     limiter, click-free fades); standalone file:// keeps the direct element path so it never
//     hits CORS silence, with the music/SFX trim compensated so the balance stays identical.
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
//     scrubbing or active speech) + true-peak-safe limiter on master.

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

// Narration loudness (ITU-R BS.1770-4: K-weighted, 400 ms blocks, -70 LUFS absolute and -10 LU
// relative gates), measured offline on every shipped narration MP3 decoded by Chrome at 48 kHz.
// 86 mono clips: mean -27.6 LUFS, sd 0.49 LU, range -28.7..-26.3 LUFS, max true peak -3.5 dBTP.
// When the voice is routed through the master bus, each mono clip is trimmed to -23 LUFS. Played as
// dual-mono on a stereo output (+3.0 LU) through master x0.94 and the limiter makeup, the delivered
// dialog renders offline at -17.5 LUFS integrated (sd 0.04 LU) with true peak <= -1.3 dBTP: the
// AES streaming range (TD1004: -16..-20 LKFS) instead of the former -24.6 LUFS (sd 0.49 LU).
const VOICE_TARGET_LUFS = -23.0;
const VOICE_REF_LUFS = -27.6; // fallback for clips missing from the table
const VOICE_LUFS = {
  'c01_01': -28.7, 'c01_02': -28.4, 'c01_03': -28.1, 'c02_01': -27.9, 'c02_02': -28.3, 'c02_03': -27.6,
  'c02_04_pk1895': -26.7, 'c03_01': -28.5, 'c03_02_pk1895': -27.0, 'c03_03': -27.5,
  'c03_04_pk1895': -26.9, 'c04_01': -26.3, 'c04_02': -28.1, 'c04_03': -28.0, 'c04_04': -28.3,
  'c04_05': -27.6, 'c05_01_pk1895': -27.2, 'c05_02_pk1895': -26.8, 'c05_03_pk1895': -26.8,
  'c05_04': -27.3, 'c06_01_pk1895': -27.4, 'c06_02_pk1895': -27.5, 'c06_03_pk1895': -27.0,
  'c06_04_pk1895': -27.6, 'c07_01_pk1895': -26.5, 'c07_02': -28.0, 'c07_03': -28.3,
  'case_1303827280792590336': -27.5, 'case_1441142126890054272': -27.9,
  'case_1825045506605748608': -27.0, 'case_1961716867821018624': -27.6,
  'case_1990958723158994176': -27.8, 'case_1997098877126219648': -27.6,
  'case_2011515845389333760': -28.3, 'case_2036041311249996160': -27.8,
  'case_2055081210519927552': -27.8, 'case_2198108637988867072': -27.1,
  'case_2202637663822785792': -28.1, 'case_2923620629650476160': -27.8,
  'case_2946383750160742400': -27.7, 'case_2990849649654146688': -27.9,
  'case_374971196360866816': -26.8, 'case_394778550441424256': -27.9,
  'case_4056455877983713280': -27.9, 'case_4063864696477806848': -28.0,
  'case_415663434513194496': -27.8, 'case_419404144874927104': -27.1,
  'case_4207869727236263936': -28.3, 'case_4262901074490907776': -27.8,
  'case_429787589093133824': -26.9, 'case_4468485284733308032': -27.8,
  'case_4656699616450650240': -28.2, 'case_4659535360061544448': -27.7,
  'case_4660246400484964352': -27.7, 'case_4660733312316976512': -27.6,
  'case_5236194299339482624': -27.9, 'case_5238818180723081600': -27.7,
  'case_5241090218456161792': -28.0, 'case_5254339127429052672': -27.7,
  'case_5300890113229345280': -27.5, 'case_5530139524577020032': -27.7,
  'case_5655718492786070912': -28.3, 'case_5826382969704340352': -28.0,
  'case_5866699071767988864': -27.6, 'case_5869912531996629504': -27.6,
  'case_5870406212707686144': -27.6, 'case_5889475352109299840': -27.8,
  'case_5897226531076853120': -28.1, 'case_5901702883442562432': -27.8,
  'case_5905982354485061248': -27.5, 'case_5924145599401009664': -27.5,
  'case_6019852967002069760': -27.4, 'case_6056825656062924800': -26.5,
  'case_6069294328383249408': -28.2, 'case_6239951825929022720': -27.6,
  'case_6427641282587712128': -28.0, 'case_6436057941023190784': -27.1,
  's01_01_story': -28.3, 's02_02_story': -27.6, 's02_03_story': -27.6, 's02_04_story': -27.3,
  's03_01_story': -27.3, 's03_02_story': -27.4, 's03_03_story': -27.3, 's04_01_story': -27.5,
  's05_01_story': -28.3, 's05_02_story': -26.9, 's06_01_story': -27.8, 's06_02_story': -28.2,
  's06_03_story': -27.1, 's07_01_story': -27.1
};

// Master stage. The Web Audio DynamicsCompressorNode applies an automatic makeup gain derived
// from its curve, so its static gain is part of the mix. Both values were measured offline
// (OfflineAudioContext @192 kHz, quiet speech, negligible gain reduction):
//   baseline curve (thr -3 dB, knee 6, ratio 20) -> +0.76 dB makeup, let +0.28 dBTP through
//   current curve  (thr -6 dB, knee 2, ratio 20) -> +3.06 dB makeup, <= -1.3 dBTP on all 86 clips
const LIMITER = { threshold: -6, knee: 2, ratio: 20, attack: 0.001, release: 0.15 };
const LIMITER_MAKEUP_DB = 3.06;
const BASELINE_MAKEUP_DB = 0.76;
const MASTER_LEVEL = 0.94;

const dbToGain = (db) => Math.pow(10, db / 20);

const DIP_STAGES = new Set([
  'eclipsing-binary', 'plateau-eclipse', 'dust-disk', 'dust-cloud',
  'ringed-companion', 'exoplanet-transit', 'white-dwarf-debris', 'be-star-envelope'
]);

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
 * Trim faded head/tail silence (optional) and plan a mathematically seamless equal-power loop:
 * returns the loop start sample, output length and crossfade length, or null when the buffer is
 * too short to loop this way.
 */
function planSeamlessLoop(buf, { fadeSec = 5.0, minStart = 0.4, endTrim = 0.4, autoTrim = true } = {}) {
  if (!buf || buf.duration < 2.5) return null;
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
  if (span < fadeN * 2 + Math.floor(sr * 1.5)) return null;
  return { startIdx, outLen: span - fadeN, fadeN };
}

/**
 * Pre-render the planned equal-power loop so native BufferSource.loop=true wraps with zero click,
 * zero -3 dB dip, and zero setTimeout drift. Synchronous version for short buffers.
 */
function buildSeamlessLoop(ctx, buf, opts = {}) {
  const plan = ctx ? planSeamlessLoop(buf, opts) : null;
  if (!plan) return buf;
  const { startIdx, outLen, fadeN } = plan;
  const nch = buf.numberOfChannels;
  const out = ctx.createBuffer(nch, outLen, buf.sampleRate);
  const invFade = (Math.PI * 0.5) / Math.max(1, fadeN);
  for (let ch = 0; ch < nch; ch++) {
    const src = buf.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < fadeN; i++) {
      const a = i * invFade;
      dst[i] = src[startIdx + i] * Math.sin(a) + src[startIdx + outLen + i] * Math.cos(a);
    }
    if (outLen > fadeN) dst.set(src.subarray(startIdx + fadeN, startIdx + outLen), fadeN);
  }
  return out;
}

// Same loop, rendered in small slices across macrotasks. A 67 s stereo music stem is ~26 MB of
// float samples: crossfading and copying it in one go blocked the main thread for 10..45 ms right
// at the start of Act 1 (decodeAudioData continuations). Each slice now stays well under 2 ms.
const LOOP_FADE_SLICE = 32768;
const LOOP_COPY_SLICE = 1 << 19;
const loopYield = () => new Promise(r => setTimeout(r, 0));
async function buildSeamlessLoopAsync(ctx, buf, opts = {}) {
  const plan = ctx ? planSeamlessLoop(buf, opts) : null;
  if (!plan) return buf;
  const { startIdx, outLen, fadeN } = plan;
  const nch = buf.numberOfChannels;
  await loopYield();
  const out = ctx.createBuffer(nch, outLen, buf.sampleRate);
  const invFade = (Math.PI * 0.5) / Math.max(1, fadeN);
  for (let ch = 0; ch < nch; ch++) {
    for (let a0 = 0; a0 < fadeN; a0 += LOOP_FADE_SLICE) {
      await loopYield();
      const src = buf.getChannelData(ch);
      const dst = out.getChannelData(ch);
      const a1 = Math.min(fadeN, a0 + LOOP_FADE_SLICE);
      for (let i = a0; i < a1; i++) {
        const a = i * invFade;
        dst[i] = src[startIdx + i] * Math.sin(a) + src[startIdx + outLen + i] * Math.cos(a);
      }
    }
    for (let c0 = fadeN; c0 < outLen; c0 += LOOP_COPY_SLICE) {
      await loopYield();
      const c1 = Math.min(outLen, c0 + LOOP_COPY_SLICE);
      out.getChannelData(ch).set(buf.getChannelData(ch).subarray(startIdx + c0, startIdx + c1), c0);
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
    this.preloaded = null; // one look-ahead, either a media element or a decode job
    this._appleTouch = isAppleTouchDevice();
    this._voiceGeneration = 0;
    this._voiceLoad = null;
    this._voiceEvents = null;
    this._directVoice = null;
    this._filmPaused = false;
    this._voicePausedByCtx = false;
    this.onNarrationBlocked = null;
    this.missing = new Set();
    this.available = null; // Set<string> from ./audio/manifest.json
    this.availableStems = new Set();
    this.availableSfx = new Set();
    this.durations = {};   // { [filename]: seconds }
    this.manifestMeta = null;
    this._manifestPromise = null;

    // Keep one seamless loop per track. Playback decks share these buffers.
    this._stemLoop = new Map();
    this._stemLoading = new Map();
    this._stemDecks = new Map(); // key -> { bus, src, extras }
    this.activeStemKey = null;

    // SFX buffers & pre-rendered seamless ambience loops
    this._sfxBuffers = new Map();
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
    this._idleSuspendTimer = null;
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
    this._padLfo = null;
    this._padRetired = false;
    this._padRetireTimer = null;
    this._filter = null;
    this._shimmerGain = null;
    this._windFilter = null;
    this._onVisChange = null;

    // Voice routing through the master (same-origin http(s) only) & mastering helpers
    this._voiceRouted = false;
    this.voiceBus = null;     // user voice volume, feeds master
    this._mixTrim = null;     // music + SFX trim, keeps the voice/music balance per routing mode
    this._voiceNode = null;   // { el, src, trim } for the current routed element
    this._deferredStart = null;
    this._meter = null;
    this._ambRetireTimer = null;
  }

  /** Same-origin http(s) media can feed a MediaElementAudioSourceNode without CORS silence. */
  _detectVoiceRouting() {
    if (!this.ctx || typeof this.ctx.createMediaElementSource !== 'function') return false;
    if (typeof location === 'undefined') return false;
    // On Apple touch devices the direct media path preserves pitch at faster
    // speeds and serves as a fallback if a clip cannot be decoded in Web Audio.
    if (this._appleTouch) return false;
    try {
      const u = new URL(this._resolveUrl('manifest.json'), location.href);
      return (u.protocol === 'http:' || u.protocol === 'https:') && u.origin === location.origin;
    } catch {
      return false;
    }
  }

  _syncMixTrim(routed, immediate = false) {
    if (!this._mixTrim || !this.ctx) return;
    const db = routed
      ? (VOICE_TARGET_LUFS - VOICE_REF_LUFS) + 20 * Math.log10(MASTER_LEVEL) + BASELINE_MAKEUP_DB
      : BASELINE_MAKEUP_DB - LIMITER_MAKEUP_DB;
    const val = dbToGain(db);
    if (immediate) this._mixTrim.gain.value = val;
    else rampDiscrete(this._mixTrim.gain, val, this.ctx.currentTime, 0.08);
  }

  /** Linear trim that brings one narration clip to VOICE_TARGET_LUFS (clamped to +/-8 dB). */
  _voiceClipTrim(rel) {
    const key = String(rel || '').split('/').pop().replace(/\.mp3$/i, '');
    const lufs = Number.isFinite(VOICE_LUFS[key]) ? VOICE_LUFS[key] : VOICE_REF_LUFS;
    return dbToGain(Math.max(-8, Math.min(8, VOICE_TARGET_LUFS - lufs)));
  }

  /** Route a narration element into the voice bus; returns false (direct element output) on failure. */
  _attachVoice(el, rel) {
    if (!this._voiceRouted || !this.ctx || !this.voiceBus || this.ctx.state !== 'running') return false;
    try {
      const src = this.ctx.createMediaElementSource(el);
      const trim = this.ctx.createGain();
      trim.gain.value = this._voiceClipTrim(rel);
      src.connect(trim).connect(this.voiceBus);
      this._voiceNode = { el, src, trim };
      return true;
    } catch {
      return false;
    }
  }

  /** Release a narration element; routed voices get a ~60 ms fade first so cuts never click. */
  _releaseVoice(el, node) {
    const finish = () => {
      try {
        el.pause();
        if (!(el instanceof BufferedNarration) && el !== this._directVoice) {
          el.removeAttribute('src');
          el.load();
        }
      } catch {}
      if (node) { try { node.src?.disconnect(); node.trim.disconnect(); } catch {} }
    };
    if (node && this.ctx && this.ctx.state === 'running' && !el.paused && !el.ended) {
      rampDiscrete(node.trim.gain, 0.0001, this.ctx.currentTime, 0.012);
      setTimeout(finish, 90);
    } else {
      finish();
    }
  }

  /** Stop the synth bridge pad for good once the first real stem has taken over. */
  _retireFallbackPad() {
    if (this._padRetired) return;
    this._padRetired = true;
    if (this._padRetireTimer) { clearTimeout(this._padRetireTimer); this._padRetireTimer = null; }
    for (const o of this._oscs) {
      try { o.o1.stop(); o.o2.stop(); o.o1.disconnect(); o.o2.disconnect(); o.g.disconnect(); } catch {}
    }
    this._oscs = [];
    if (this._padLfo) {
      try { this._padLfo.osc.stop(); this._padLfo.osc.disconnect(); this._padLfo.gain.disconnect(); } catch {}
      this.nodes = this.nodes.filter(n => n !== this._padLfo.osc && n !== this._padLfo.gain);
      this._padLfo = null;
    }
    try { this._filter?.disconnect(); this.fallbackGain?.disconnect(); } catch {}
  }

  /** Stop a faded-out stem deck after it has been inaudible for a while (restarts on demand). */
  _scheduleDeckRetire(key, deck, active) {
    deck.retireToken = (deck.retireToken || 0) + 1;
    if (deck.retireTimer) { clearTimeout(deck.retireTimer); deck.retireTimer = null; }
    if (active) return;
    const token = deck.retireToken;
    deck.retireTimer = setTimeout(() => {
      deck.retireTimer = null;
      if (deck.retireToken !== token || this.activeStemKey === key || this._stemDecks.get(key) !== deck) return;
      this._stemDecks.delete(key);
      try { deck.src.stop(); deck.src.disconnect(); } catch {}
      for (const n of deck.extras || []) { try { n.disconnect(); } catch {} }
      try { deck.bus.disconnect(); } catch {}
    }, 14000);
  }

  /** Live output meter (post-limiter) for QA: sample peak & RMS of the last ~85 ms in dBFS. */
  getMeter() {
    if (!this.ctx || !this.limiter) return null;
    if (!this._meter) {
      this._meter = this.ctx.createAnalyser();
      this._meter.fftSize = 4096;
      this.limiter.connect(this._meter);
    }
    const buf = new Float32Array(this._meter.fftSize);
    this._meter.getFloatTimeDomainData(buf);
    let pk = 0, ss = 0;
    for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > pk) pk = v; ss += buf[i] * buf[i]; }
    const db = (x) => (x > 1e-9 ? 20 * Math.log10(x) : -180);
    return { peakDb: db(pk), rmsDb: db(Math.sqrt(ss / buf.length)) };
  }

  /** Compact state snapshot for automated lifecycle checks. */
  getDebugState() {
    const v = this.voiceEl;
    return {
      ctxState: this.ctx ? this.ctx.state : 'none',
      enabled: this.enabled,
      voiceRouted: !!this._voiceNode || this._voiceRouted,
      master: this.master ? this.master.gain.value : null,
      bed: this.bedGain ? this.bedGain.gain.value : null,
      voiceDipDb: this._voiceDip ? this._voiceDip.gain.value : null,
      mixTrim: this._mixTrim ? this._mixTrim.gain.value : null,
      voiceTrim: this._voiceNode ? this._voiceNode.trim.gain.value : null,
      decks: [...this._stemDecks.keys()],
      activeStem: this.activeStemKey,
      padRunning: this._oscs.length > 0,
      ambience: this._ambience ? this._ambience.kind : null,
      voice: v ? { kind: this.voiceKind, cue: this.activeCueId, paused: v.paused, ended: v.ended, t: v.currentTime } : null
    };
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

  // Builds the AudioContext and the mixing graph. `new AudioContext()` queries the output device
  // synchronously (about 60 ms on Windows, about 0.55 s when the device has been idle), so prepare() runs
  // it under the loader on every start path, ahead of the first click; the first pointerdown/keydown
  // only retries if that failed. The master stays muted until enable(true).
  _createContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this._satCurve = makeSoftSatCurve(2.2);

    // Master gain -> true-peak-safe limiter (-6 dB, knee 2, 20:1, 1 ms) -> destination
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = LIMITER.threshold;
    this.limiter.knee.value = LIMITER.knee;
    this.limiter.ratio.value = LIMITER.ratio;
    this.limiter.attack.value = LIMITER.attack;
    this.limiter.release.value = LIMITER.release;
    this.master.connect(this.limiter).connect(this.ctx.destination);


    // Voice bus (user voice volume) feeds the master directly; music & SFX share a trim that
    // keeps the measured baseline voice/music balance for both routing modes:
    //   routed:  voice gets +4.6 dB clip trim, x0.94 master and the limiter makeup, so music
    //            needs (target - ref) + 20log10(0.94) + baseline makeup = +4.82 dB
    //   direct:  voice is untouched, music only has to cancel the makeup difference = -2.30 dB
    this._voiceRouted = this._detectVoiceRouting();
    this.voiceBus = this.ctx.createGain();
    this.voiceBus.gain.value = this.voiceEnabled ? this.voiceVolume : 0;
    this.voiceBus.connect(this.master);
    const mixTrimDb = (this._voiceRouted || this._appleTouch)
      ? (VOICE_TARGET_LUFS - VOICE_REF_LUFS) + 20 * Math.log10(MASTER_LEVEL) + BASELINE_MAKEUP_DB
      : BASELINE_MAKEUP_DB - LIMITER_MAKEUP_DB;
    this._mixTrim = this.ctx.createGain();
    this._mixTrim.gain.value = dbToGain(mixTrimDb);
    this._mixTrim.connect(this.master);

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
    this.bedGain.gain.value = 0.0001;

    this._musicHp
      .connect(this._musicLowShelf)
      .connect(this._voiceDip)
      .connect(this._musicAirShelf)
      .connect(this._musicLp)
      .connect(this.bedGain)
      .connect(this._mixTrim);

    // Keep startup completely silent until the real piano stem (score-wonder.mp3) blooms in;
    // the legacy 55/82 Hz detuned fallback synth pad caused an audible low hum right on click.
    this.fallbackGain = this.ctx.createGain();
    this.fallbackGain.gain.value = 0.0001;
    this._padRetired = true;

    // Dedicated SFX bus
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
    this.sfxGain.connect(this._mixTrim);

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
    if (!this._onCtxStateChange && typeof this.ctx.addEventListener === 'function') {
      this._onCtxStateChange = () => {
        if (!this.ctx) return;
        const st = this.ctx.state;
        if (st !== 'running') {
          if (this._voiceNode && this.voiceEl && !this.voiceEl.paused && !this.voiceEl.ended) {
            this._voicePausedByCtx = true;
            try { this.voiceEl.pause(); } catch {}
          }
        } else if (this._voicePausedByCtx && this.enabled && !this._hidden && this.voiceEl && this.voiceEnabled && !this.voiceEl.ended) {
          this._voicePausedByCtx = false;
          this._playVoice();
        }
      };
      this.ctx.addEventListener('statechange', this._onCtxStateChange);
    }
    if (typeof window !== 'undefined' && !this._onGestureResume) {
      this._onGestureResume = () => {
        if (!this.ctx || !this.enabled || this._hidden) return;
        if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
          this.ctx.resume().catch(() => {});
        }
      };
      window.addEventListener('pointerdown', this._onGestureResume, { passive: true });
      window.addEventListener('keydown', this._onGestureResume);
      window.addEventListener('pageshow', this._onGestureResume);
    }
    return true;
  }

  prepare() {
    if (!this.ctx && this._createContext() && !this.enabled) this._suspendWhileOff(1500);
    return !!this.ctx;
  }

  // While sound is off the graph (with its looping wind noise) has nothing to play: suspend the context
  // so the audio thread sleeps. enable(true) resumes it.
  _suspendWhileOff(delayMs = 0) {
    if (this._idleSuspendTimer) clearTimeout(this._idleSuspendTimer);
    this._idleSuspendTimer = setTimeout(() => {
      this._idleSuspendTimer = null;
      if (!this.enabled && this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    }, delayMs);
  }

  async enable(flag = true) {
    if (!flag) {
      const keepCase = this.voiceKind === 'case' ? this._activeCueObj : this.pendingCaseCue;
      this.enabled = false;
      this._voicePausedByHide = false;
      this.stopVoice();
      this._dropPreload();
      this.pendingCaseCue = keepCase || null;
      if (this.master && this.ctx) {
        rampDiscrete(this.master.gain, 0.0001, this.ctx.currentTime, 0.25);
        this._suspendWhileOff(400);
      }
      return false;
    }
    if (!this.ctx && !this._createContext()) return false;
    // iOS 17+: a 'playback' audio session keeps narration audible with the ringer switch on (Web Audio
    // defaults to 'ambient', which the silent switch mutes). Set only when sound is turned on: the graph
    // is now built at boot, and a 'playback' session would stop other apps' audio for visitors who never
    // turn sound on.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}

    if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; }
    if (this._idleSuspendTimer) { clearTimeout(this._idleSuspendTimer); this._idleSuspendTimer = null; }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      // Bounded: a context built before the first gesture starts suspended, and the film start waits on
      // this; an output device that never answers must not hold the film back.
      await Promise.race([this.ctx.resume().catch(() => {}), new Promise(r => setTimeout(r, 500))]);
    }
    this.enabled = true;
    this._playBlocked = false;
    this._t = {};
    rampDiscrete(this.master.gain, this._hidden ? 0.0001 : MASTER_LEVEL, this.ctx.currentTime, 0.45);
    await this._ensureManifest();
    void this._loadAllSfx();

    // Start the current track immediately and stagger the other two decodes
    // to minimise interruptions during the opening scenes.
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

  /**
   * Suspend audio & pause narration (film and case) while the tab is hidden so the voice never
   * drifts ahead of rAF or keeps talking unseen. Routed voices pause after the master fade
   * (~-26 dB), direct elements pause at once; both resume exactly where they stopped.
   */
  setHidden(hidden) {
    this._hidden = !!hidden;
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (this._hidden) {
      rampDiscrete(this.master.gain, 0.0001, now, 0.06);
      const el = this.voiceEl;
      const pauseVoice = () => {
        if (this._hidden && el && this.voiceEl === el && !el.paused && !el.ended) {
          try { el.pause(); this._voicePausedByHide = true; } catch {}
        }
      };
      if (el && this._voiceNode?.el === el) setTimeout(pauseVoice, 180);
      else pauseVoice();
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
        rampDiscrete(this.master.gain, MASTER_LEVEL, this.ctx.currentTime, 0.25);
        // The system can restore the audio clock before the page is visible.
        // In that order the statechange handler deliberately stays silent.
        if ((this._voicePausedByHide || this._voicePausedByCtx) && this.voiceEl && this.voiceEnabled && !this.voiceEl.ended) {
          this._voicePausedByHide = false;
          this._voicePausedByCtx = false;
          this._playVoice();
        }
        // A cue that became playable while hidden was held back; start it now.
        const deferred = this._deferredStart;
        this._deferredStart = null;
        if (deferred) deferred();
      };
      if (this.enabled && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        this.ctx.resume().then(restore).catch(() => {});
      } else {
        restore();
      }
    }
  }

  notifySeek() {
    this._lastSeekMs = performance.now();
  }

  setMix({ voice, music, sfx, voiceEnabled, musicEnabled, sfxEnabled } = {}) {
    if (typeof voice === 'number') this.voiceVolume = Math.max(0, Math.min(1, voice));
    if (typeof music === 'number') this.musicVolume = Math.max(0, Math.min(1, music));
    if (typeof sfx === 'number') this.sfxVolume = Math.max(0, Math.min(1, sfx));
    if (typeof voiceEnabled === 'boolean') this.voiceEnabled = voiceEnabled;
    if (typeof musicEnabled === 'boolean') this.musicEnabled = musicEnabled;
    if (typeof sfxEnabled === 'boolean') this.sfxEnabled = sfxEnabled;
    if (this.voiceEl) {
      if (this._voiceNode?.el !== this.voiceEl) {
        try { this.voiceEl.volume = this.voiceVolume; } catch { /* Hardware volume only. */ }
      }
      if (!this.voiceEnabled && !this.voiceEl.paused) this.voiceEl.pause();
    }
    if (!this.voiceEnabled) {
      this._dropPreload();
      this.onNarrationBlocked?.(false);
    } else if (voiceEnabled) {
      if (this._playBlocked) this.retryNarration();
      else if (this.voiceKind === 'case' && this.voiceEl?.paused) this._playVoice();
    }
    if (this.voiceBus && this.ctx) {
      // Smooth slider moves on the routed voice (no zipper noise from abrupt element volume jumps)
      rampDiscrete(this.voiceBus.gain, this.voiceEnabled ? this.voiceVolume : 0, this.ctx.currentTime, 0.05);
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
      .then(async raw => {
        if (raw && this.ctx) {
          // Retain only the seamless loop. No cue plays the untrimmed recording.
          const loopBuf = await buildSeamlessLoopAsync(this.ctx, raw, {
            fadeSec: def.fadeSec,
            minStart: def.minStart,
            endTrim: 0.5,
            autoTrim: true
          });
          if (!this.ctx) { this._stemLoading.delete(key); return null; }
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

  async _activateStem(key, { randomOffset = false } = {}) {
    if (!this.ctx || !STEM_DEFS[key]) return;
    const prevKey = this.activeStemKey;
    this.activeStemKey = key;
    const loopBuf = await this._ensureStemBuffer(key);
    if (!this.ctx || !loopBuf || this.activeStemKey !== key) return;

    const now = this.ctx.currentTime;
    // Fade out fallback synth bridge promptly (0.4 s tau) to avoid harmonic overlap
    if (this.fallbackGain) {
      rampDiscrete(this.fallbackGain.gain, 0.0001, now, 0.40);
      // ~10 tau later the pad sits ~-87 dB down: stop its 11 oscillators instead of idling forever
      if (!this._padRetired && !this._padRetireTimer) {
        this._padRetireTimer = setTimeout(() => this._retireFallbackPad(), 4000);
      }
    }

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
    const inTau = isSwitch ? (isSeek ? 1.40 : 3.20) : 2.80;
    for (const [k, deck] of this._stemDecks.entries()) {
      const active = k === this.activeStemKey;
      const g = deck.bus.gain;
      this._scheduleDeckRetire(k, deck, active);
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
        if (!this.ctx) return;
        this._sfxBuffers.set(name, buf);
        if (name === 'starRumble' || name === 'blackholeHum') {
          const loopBuf = await buildSeamlessLoopAsync(this.ctx, buf, {
            fadeSec: 1.6, minStart: 0.4, endTrim: 0.4, autoTrim: false
          });
          // Use the raw ambience only while the seamless loop is being prepared.
          if (this.ctx) this._sfxBuffers.set(name, loopBuf);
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
    if (this.voiceEl && this.activeCueId === cue.id) return;
    const buffered = this._appleTouch && (this.lastMode !== 'film' || this.rate === 1);
    if (this.preloaded?.file === baseName && !!this.preloaded.load === buffered) return;
    this._dropPreload();
    if (buffered) {
      this.preloaded = { file: baseName, load: loadNarration(this.ctx, this._resolveUrl(cue.audio)) };
      return;
    }
    if (this._appleTouch) return;
    try {
      const el = new Audio();
      el.preload = 'auto';
      el.src = this._resolveUrl(cue.audio);
      el.load();
      this.preloaded = { file: baseName, el };
    } catch {}
  }

  _dropPreload() {
    const prev = this.preloaded;
    this.preloaded = null;
    if (prev?.load) prev.load.cancel();
    if (prev?.el) this._releaseVoice(prev.el, null);
  }

  // Use native pitch preservation at 1.5x and 2x. Switch transports in the
  // speed button's activation, preserving the spoken position across the change.
  setFilmRate(rate) {
    const previous = this.rate;
    this.rate = Math.max(0.5, Math.min(3, rate || 1));
    if (!this._appleTouch || (previous === 1) === (this.rate === 1)) return;
    this._dropPreload();
    if (this.voiceKind !== 'film' || !this._activeCueObj || this.voiceEl?.ended) return;
    // A native element reports zero until loadedmetadata applies the pending seek.
    const offset = this.voiceEl?.readyState >= 1 ? this.voiceEl.currentTime : (this._voiceOffset ?? 0);
    if (this.voiceEnabled) this.playCueVoice(this._activeCueObj, offset, 'film');
    else this.stopVoice();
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
      if (this._voiceLoad && performance.now() - this._loadStartMs < 2500) return 0;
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

  // Frame-smoothed voice position for camera sync. HTMLMediaElement.currentTime advances in irregular
  // audio-callback quanta (measured 20/18/11 ms in Chrome, coarser on some Firefox backends); feeding it
  // straight into the camera turns that quantization into speed jitter. Predict with the frame clock and
  // bleed in the measured error (~0.25 s time constant); hard-resync on seeks, stalls or a new element.
  // Call at most once per rendered frame.
  voiceClock(dtSec) {
    const el = this.voiceEl;
    if (!el) { this._vc = null; return null; }
    const raw = el.currentTime;
    const vc = this._vc;
    if (!vc || vc.el !== el || !Number.isFinite(raw) || Math.abs(raw - vc.t) > 0.25) {
      this._vc = { el, t: raw };
      return raw;
    }
    const dt = Math.max(0, Math.min(0.1, dtSec || 0));
    if (!el.paused && !el.ended) vc.t += dt * (el.playbackRate || 1);
    vc.t += (raw - vc.t) * Math.min(1, dt * 4);
    return vc.t;
  }

  _updateStarAmbience(active, caseObj, speaking, now, levelScale = 1.0) {
    if (!this.ctx || !this.sfxGain) return false;
    if (!active || !caseObj) {
      if (this._ambience) {
        this._setSmooth('ambGain', this._ambience.gain.gain, 0.0001, now, 0.55);
        // ~11 tau after the fade the loop is inaudible: stop it instead of idling forever
        if (!this._ambRetireTimer) {
          const amb = this._ambience;
          this._ambRetireTimer = setTimeout(() => {
            this._ambRetireTimer = null;
            if (this._ambience !== amb) return;
            this._ambience = null;
            try {
              amb.src.stop(); amb.src.disconnect(); amb.hp.disconnect(); amb.lp.disconnect();
              amb.dry.disconnect(); amb.sat.disconnect(); amb.wet.disconnect(); amb.gain.disconnect();
            } catch {}
          }, 6000);
        }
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
    const buf = this._sfxBuffers.get(sfxKey);
    if (!buf) return false;
    if (this._ambRetireTimer) { clearTimeout(this._ambRetireTimer); this._ambRetireTimer = null; }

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
    this._filmPaused = paused && mode === 'film';
    if (!this.enabled || !this.ctx || this._hidden) {
      this.lastAct = actIndex;
      return;
    }
    if (rate !== this.rate) this.setFilmRate(rate);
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
    // Acts 6 and 7 share a continuous track with the map.
    if (desiredStem !== this.activeStemKey) {
      void this._activateStem(desiredStem, { randomOffset: mode === 'map' && prevMode !== 'map' });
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
        if (cue.id !== this.activeCueId || this.voiceKind !== 'film') {
          const slot = Math.max(0.5, (cue.end ?? 0) - (cue.start ?? 0));
          const rawOff = Math.max(0, time - (cue.start ?? 0));
          const dur = this.getCueDuration(cue);
          // A frame crossing the cue boundary must not trim the first syllable.
          const offsetSec = rawOff <= 0.25 ? 0 : (rawOff > 0.65 && dur > 0) ? (rawOff / slot) * dur : rawOff;
          const tailLimit = dur > 0 ? dur - 0.35 : slot - 0.35;
          if (offsetSec < tailLimit) {
            this.playCueVoice(cue, offsetSec, 'film');
          }
        } else if (this.voiceEl) {
          if (Math.abs(this.voiceEl.playbackRate - this.rate) > 0.01) {
            try { this.voiceEl.playbackRate = this.rate; } catch {}
          }
          if (this.voiceEl.paused && !this.voiceEl.ended && (this.voiceEl.readyState >= 2 || this._appleTouch)
              && this._startedOnce && !this._playBlocked && !this.missing.has(cue.audio)) {
            this._playVoice();
          }
        }
        // Consume this cue's look-ahead before replacing it with the next one.
        if (nextCue) this.preloadCue(nextCue);
      } else {
        if (nextCue) this.preloadCue(nextCue);
        if (this.voiceKind === 'film' && (this._playBlocked || this._voiceLoad)) this.stopVoice();
        if (this.voiceKind === 'film' && (!this.voiceEl || this.voiceEl.ended)) {
          this.activeCueId = null;
        }
      }
    } else {
      if (this.voiceKind === 'film') this.stopVoice();
    }

    // Smooth auto-ducking with 1.4 s hold-before-release (eliminates pumping between sentences).
    // Pre-duck while a cue is loading (typically 50-300 ms) so the first syllable already lands
    // on the settled bed instead of riding a half-finished duck.
    const speaking = this.isVoiceSpeaking();
    if (speaking) this._lastSpokeMs = nowMs;
    const voiceImminent = !!(this.voiceEl || this._voiceLoad) && this.voiceEnabled && !this._startedOnce
      && !this._playBlocked && (nowMs - this._loadStartMs) < 1500;
    const duckActive = speaking || voiceImminent || (nowMs - this._lastSpokeMs) < 1400;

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
    // Gentler music bed (-3.2 dB overall, -4.3 dB quieter under voice) plus a -5.4/-6.2 dB 2.3 kHz pocket;
    // attack tau 120 ms, release tau 1.25 s after the hold.
    const baseLevel = (paused ? 0.072 : duckActive ? 0.044 : 0.145) * arcGain;
    this._setSmooth('bed', this.bedGain.gain, Math.max(0.0001, baseLevel * musicScale), now, mapResting ? 2.8 : (duckActive ? 0.12 : 1.25));

    const dipDb = duckActive ? (isIntimateAct3 ? -6.2 : -5.4) : -0.6;
    this._setSmooth('dip', this._voiceDip.gain, dipDb, now, duckActive ? 0.12 : 1.0);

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
    if (!this._padRetired) this._setSmooth('fbCut', this._filter.frequency, cutoff, now, 0.5);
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

  _playVoice() {
    const el = this.voiceEl;
    if (!el || el.ended || !this.enabled || !this.voiceEnabled || this._hidden) return;
    if (this.voiceKind === 'film' && this._filmPaused) return;
    if (this._voiceNode && this.ctx.state !== 'running') {
      this._voicePausedByCtx = true;
      return;
    }
    const generation = this._voiceGeneration;
    const failed = error => {
      if (this.voiceEl !== el || generation !== this._voiceGeneration || error?.name === 'AbortError') return;
      this._playBlocked = true;
      if (this.enabled && this.voiceEnabled && !this._hidden) this.onNarrationBlocked?.(true);
    };
    try {
      const result = el.play();
      if (result?.catch) result.catch(failed);
    } catch (error) { failed(error); }
  }

  retryNarration() {
    if (!this.enabled || !this.voiceEnabled || !this._activeCueObj || this._hidden) return;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume().catch(() => {});
    this._playBlocked = false;
    this.onNarrationBlocked?.(false);
    if (this.voiceEl && !this.voiceEl.error) {
      this._playVoice();
    } else {
      this.playCueVoice(this._activeCueObj, this._voiceOffset, this.voiceKind);
    }
  }

  playCueVoice(cue, offsetSec = 0, kind = 'film') {
    if (!cue?.audio) return;
    if (!this.enabled) {
      if (kind === 'case') this.pendingCaseCue = cue;
      return;
    }
    if (!this.voiceEnabled || this.missing.has(cue.audio)) return;

    this.stopVoice();
    const generation = this._voiceGeneration;
    this.activeCueId = cue.id;
    this.voiceKind = kind;
    this._activeCueObj = cue;
    this._loadStartMs = performance.now();
    this._voiceOffset = offsetSec;
    this._lastAudioTime = 0;

    const file = cue.audio.split('/').pop();
    if (!this.available) {
      this._ensureManifest().then(() => {
        if (generation === this._voiceGeneration) this.playCueVoice(cue, offsetSec, kind);
      });
      return;
    }
    if (!this.available.has(file)) {
      // Only a populated catalogue can confirm an omission. A network or
      // permission error must never blacklist a clip for the whole visit.
      if (this.available.size) this.missing.add(cue.audio);
      return;
    }

    const prepared = this.preloaded?.file === file ? this.preloaded : null;
    if (prepared) this.preloaded = null;
    if (this._appleTouch && (kind === 'case' || this.rate === 1)) {
      const load = prepared?.load || loadNarration(this.ctx, this._resolveUrl(cue.audio));
      this._voiceLoad = load;
      load.result.then(async buffer => {
        if (generation !== this._voiceGeneration) return;
        // A speculative request may have failed well before the cue was due.
        // Give the active cue its own attempt before switching to native media.
        if (!buffer && prepared?.load) {
          this._voiceLoad = loadNarration(this.ctx, this._resolveUrl(cue.audio));
          buffer = await this._voiceLoad.result;
        }
        if (generation !== this._voiceGeneration) return;
        this._voiceLoad = null;
        if (!buffer) {
          this._startMediaVoice(cue, offsetSec);
          return;
        }
        const trim = this.ctx.createGain();
        trim.gain.value = this._voiceClipTrim(cue.audio);
        trim.connect(this.voiceBus);
        const el = new BufferedNarration(this.ctx, buffer, trim, offsetSec);
        this._voiceNode = { el, trim };
        this.voiceEl = el;
        this._syncMixTrim(true);
        this._startVoice();
      });
      return;
    }

    prepared?.load?.cancel();
    this._startMediaVoice(cue, offsetSec, prepared?.el);
  }

  _startVoice() {
    this._startedOnce = true;
    this._lastAudioTime = this.voiceEl.currentTime || 0;
    if (this._hidden) {
      this._deferredStart = () => this._playVoice();
      return;
    }
    this._playVoice();
  }

  _startMediaVoice(cue, offsetSec, prepared = null) {
    // Reuse a single direct element on Apple devices. A new play permission
    // must not be required for every change of chapter or narration clip.
    const el = this._appleTouch ? (this._directVoice ??= new Audio()) : (prepared || new Audio());
    const generation = this._voiceGeneration;
    const current = () => this.voiceEl === el && generation === this._voiceGeneration;
    this.voiceEl = el;
    const events = this._voiceEvents = new AbortController();
    const once = { once: true, signal: events.signal };
    const routed = this._attachVoice(el, cue.audio);
    try { el.volume = routed ? 1 : this.voiceVolume; } catch { /* Hardware volume only. */ }
    this._syncMixTrim(routed);
    el.addEventListener('error', () => {
      if (!current()) return;
      this._playBlocked = true;
      if (this.enabled && this.voiceEnabled && !this._hidden) this.onNarrationBlocked?.(true);
    }, once);
    if (!prepared) {
      el.preload = 'auto';
      el.src = this._resolveUrl(cue.audio);
    }
    try {
      el.playbackRate = this.voiceKind === 'film' ? this.rate : 1;
      if ('preservesPitch' in el) el.preservesPitch = true;
    } catch {}
    const seek = () => {
      if (!current()) return;
      try {
        if (offsetSec > 0.25 && Number.isFinite(el.duration) && offsetSec < el.duration - 0.12) el.currentTime = offsetSec;
      } catch {}
    };
    if (el.readyState >= 1) seek();
    else el.addEventListener('loadedmetadata', seek, once);

    // Calling play on the gesture also starts the network request on browsers
    // which do not honour preload until playback has actually been requested.
    if (this._appleTouch || el.readyState >= 2) this._startVoice();
    else el.addEventListener('canplay', () => { if (current()) this._startVoice(); }, once);
  }

  stopVoice() {
    this._voiceGeneration++;
    this._voiceLoad?.cancel();
    this._voiceLoad = null;
    this._voiceEvents?.abort();
    this._voiceEvents = null;
    this._vc = null;
    this._voicePausedByCtx = false;
    if (this._playBlocked) this.onNarrationBlocked?.(false);
    this._playBlocked = false;
    this._voicePausedByHide = false;
    this._deferredStart = null;
    if (this.voiceEl) {
      const el = this.voiceEl;
      const node = this._voiceNode?.el === el ? this._voiceNode : null;
      this.voiceEl = null;
      this._releaseVoice(el, node);
    }
    this._voiceNode = null;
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
    if (this._onCtxStateChange && this.ctx && typeof this.ctx.removeEventListener === 'function') {
      this.ctx.removeEventListener('statechange', this._onCtxStateChange);
      this._onCtxStateChange = null;
    }
    if (this._onGestureResume && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this._onGestureResume);
      window.removeEventListener('keydown', this._onGestureResume);
      window.removeEventListener('pageshow', this._onGestureResume);
      this._onGestureResume = null;
    }
    if (this._idleSuspendTimer) { clearTimeout(this._idleSuspendTimer); this._idleSuspendTimer = null; }
    if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; }
    if (this._ambRetireTimer) { clearTimeout(this._ambRetireTimer); this._ambRetireTimer = null; }
    this.stopVoice();
    this._dropPreload();
    if (this._directVoice) {
      try { this._directVoice.removeAttribute('src'); this._directVoice.load(); } catch {}
      this._directVoice = null;
    }
    for (const deck of this._stemDecks.values()) {
      if (deck.retireTimer) { clearTimeout(deck.retireTimer); deck.retireTimer = null; }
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
    this._stemLoop.clear();
    this._sfxBuffers.clear();
    for (const o of this._oscs) {
      try { o.o1.stop(); o.o2.stop(); o.o1.disconnect(); o.o2.disconnect(); o.g.disconnect(); } catch {}
    }
    this._oscs = [];
    if (this._padRetireTimer) { clearTimeout(this._padRetireTimer); this._padRetireTimer = null; }
    for (const n of this.nodes) {
      try { n.stop?.(); n.disconnect?.(); } catch {}
    }
    this.nodes = [];
    for (const n of [this.voiceBus, this._mixTrim, this._meter]) {
      try { n?.disconnect(); } catch {}
    }
    this.voiceBus = null;
    this._mixTrim = null;
    this._meter = null;
    if (this.ctx) {
      try { this.ctx.close(); } catch {}
      this.ctx = null;
    }
  }
}
