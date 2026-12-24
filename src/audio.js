import { BufferedNarration, isAppleTouchDevice, loadNarration } from './narration.js';
import { musicChapter } from './story-score.js';
import { OUTWARD_LINE, OUTWARD_START, OUTWARD_RATE, OUTWARD_SECONDS, outwardProgress,
  SOLAR_LINE, SOLAR_RATE } from './solar-clock.js';
import { createFlightSound } from './flight-sound.js';
import { createArrivalSound } from './arrival-sound.js';

// Each planetary pass has a fixed duration independent of the length of the take.
const journeyRate = id => id === OUTWARD_LINE ? OUTWARD_RATE : id === SOLAR_LINE ? SOLAR_RATE : 0;

// The voice has a direct route to the master. Music and effects share a trim
// that compensates for narration played outside Web Audio. At normal speed
// on Apple touch devices the narration and score share the same audio clock.
// The film and Explore use the same three original piano and string recordings.
// Stellar ambience is separate from the optional sonification of observations.

// Stem gains calibrated against measured active mid-region RMS (target ~-20.0 dBFS):
//   wonder -18.0, precision -19.7, cosmosPulse -18.2, mystery -18.1, stellarAwe -17.4 dBFS.
const STEM_DEFS = {
  wonder:      { file: 'score-wonder.mp3',       gain: 0.79, fadeSec: 5.5, minStart: 0.8, pulsed: false, warmSat: 0.00 },
  precision:   { file: 'score-precision.mp3',    gain: 0.91, fadeSec: 5.5, minStart: 3.5, pulsed: true,  warmSat: 0.00 },
  cosmosPulse: { file: 'score-cosmos-pulse.mp3', gain: 0.76, fadeSec: 5.5, minStart: 0.8, pulsed: true,  warmSat: 0.00 },
  mystery:     { file: 'score-mystery.mp3',      gain: 0.77, fadeSec: 5.0, minStart: 0.8, pulsed: true,  warmSat: 0.00 },
  stellarAwe:  { file: 'score-stellar-awe.mp3',  gain: 0.74, fadeSec: 5.0, minStart: 0.8, pulsed: true,  warmSat: 0.14 }
};
const ARRIVAL_KINDS = new Set(['star', 'planet', 'galaxy', 'horizon', 'blackhole']);

// These recordings belong only to flights to specific destinations. Keep
// them out of the Story preload and take just one for the current approach.
const ARRIVAL_TEXTURES = {
  galaxy:    { file: 'sfx-parallax-a.mp3', gain: 0.70, rate: 1,   hp: 100, lp: 5000, attack: 0.16, release: 1.00, length: 3.5 },
  horizon:   { file: 'sfx-umbra-a.mp3',    gain: 0.68, rate: 1,   hp: 0,   lp: 4400, attack: 0.20, release: 1.55, length: 4.3 },
  blackhole: { file: 'sfx-veil-b.mp3',     gain: 0.07, rate: 1.5, hp: 58,  lp: 0,    attack: 0.25, release: 0.70, length: 3.1 }
};

// The standard routed effects path adds about 3.6 dB including master gain.
// Keep a single arrival below the foreground even before the narration fade.
const SFX_DEFS = {
  warpIn:       { file: 'sfx-warp-in.mp3',       gain: 0.205, cooldown: 0.50, jitter: true  },
  warpOut:      { file: 'sfx-warp-out.mp3',      gain: 0.040, cooldown: 0.50, jitter: true  },
  act:          { file: 'sfx-act-breath.mp3',    gain: 0.20, cooldown: 4.00, jitter: false },
  focus:        { file: 'sfx-star-focus.mp3',    gain: 0.57, cooldown: 0.60, jitter: false },
  filter:       { file: 'sfx-filter-soft.mp3',   gain: 2.60, cooldown: 0.10, jitter: true  },
  flareSurge:   { file: 'sfx-flare-surge.mp3',   gain: 0.31, cooldown: 10.0, jitter: true  },
  eclipseHush:  { file: 'sfx-eclipse-hush.mp3',  gain: 1.40, cooldown: 10.0, jitter: true  },
  pulseWave:    { file: 'sfx-pulse-wave.mp3',    gain: 1.15, cooldown: 10.0, jitter: true  },
  starRumble:   { file: 'sfx-star-rumble.mp3',   gain: 0.042, cooldown: 0.00, jitter: false },
  blackholeHum: { file: 'sfx-blackhole-hum.mp3', gain: 0.042, cooldown: 0.00, jitter: false }
};

// The 75 Hz filter passes more energy as a loop is pitched up. Compensate
// each musical interval for a similar level across the six sound colours.
const TONES = {
  ordinary:  { rate: 1,     cutoff: 820,  trim: 1 },
  red:       { rate: 8 / 9, cutoff: 700,  trim: 1.24 },
  giant:     { rate: 3 / 4, cutoff: 600,  trim: 1.72 },
  blue:      { rate: 4 / 3, cutoff: 1250, trim: 0.70 },
  compact:   { rate: 3 / 2, cutoff: 1650, trim: 0.65 },
  blackHole: { rate: 5 / 6, cutoff: 620,  trim: 1 }
};

function stellarTone(star) {
  const colour = Number.isFinite(star.bp_rp) ? star.bp_rp : 1;
  const magnitude = Number.isFinite(star.abs_g) ? star.abs_g : 3.5;
  if (star.stageType === 'black-hole') return TONES.blackHole;
  if (magnitude > 8.2 || star.stageType === 'white-dwarf-debris') return TONES.compact;
  if (colour < 0.35) return TONES.blue;
  if (magnitude < 1.2 && colour >= 1) return TONES.giant;
  return colour >= 1.65 ? TONES.red : TONES.ordinary;
}

// Narration loudness (ITU-R BS.1770-4: K-weighted, 400 ms blocks, -70 LUFS absolute and -10 LU
// relative gates), measured offline on every shipped narration MP3 decoded by Chrome at 48 kHz.
// The seven guided Story takes have been measured separately at 44.1 kHz.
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
  's01_01_story': -28.8, 's02_01_story': -28.7, 's02_02_story': -27.6, 's02_03_story': -27.6, 's02_04_story': -27.3, 's02_05_story': -27.8,
  's03_01_story': -27.5, 's03_02_story': -28, 's03_03_story': -27.3, 's04_01_story': -27.5,
  's05_01_story': -28.3, 's05_02_story': -26.9, 's06_01_story': -28.5, 's06_02_story': -28.5,
  's06_03_story': -28.2, 's07_01_story': -27.1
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
  'ringed-companion', 'exoplanet-transit', 'white-dwarf-debris', 'be-star-envelope',
  'triple-system', 'quadruple-system', 'tilting-orbit', 'hot-companion', 'dust-ring', 'worlds-collide', 'breaking-planet', 'comet-swarm'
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

// Render the loop in slices so a long stereo recording need not be copied
// in one task on the main thread during the opening scene.
const LOOP_FADE_SLICE = 32768;
const LOOP_COPY_SLICE = 1 << 19;
const loopYield = () => new Promise(r => setTimeout(r, 0));
async function buildSeamlessLoopAsync(ctx, buf, opts = {}) {
  const plan = ctx ? planSeamlessLoop(buf, opts) : null;
  if (!plan) return buf;
  const { startIdx, outLen, fadeN } = plan;
  const nch = buf.numberOfChannels;
  await loopYield();
  const offset = opts.limits ? startIdx : 0;
  if (opts.limits) {
    opts.limits.start = startIdx / buf.sampleRate;
    opts.limits.end = (startIdx + outLen) / buf.sampleRate;
  }
  const out = opts.limits ? buf : ctx.createBuffer(nch, outLen, buf.sampleRate);
  const invFade = (Math.PI * 0.5) / Math.max(1, fadeN);
  for (let ch = 0; ch < nch; ch++) {
    for (let a0 = 0; a0 < fadeN; a0 += LOOP_FADE_SLICE) {
      await loopYield();
      if (opts.signal?.aborted) return null;
      const src = buf.getChannelData(ch);
      const dst = out.getChannelData(ch);
      const a1 = Math.min(fadeN, a0 + LOOP_FADE_SLICE);
      for (let i = a0; i < a1; i++) {
        const a = i * invFade;
        dst[offset + i] = src[startIdx + i] * Math.sin(a) + src[startIdx + outLen + i] * Math.cos(a);
      }
    }
    if (out === buf) continue;
    for (let c0 = fadeN; c0 < outLen; c0 += LOOP_COPY_SLICE) {
      await loopYield();
      const c1 = Math.min(outLen, c0 + LOOP_COPY_SLICE);
      out.getChannelData(ch).set(buf.getChannelData(ch).subarray(startIdx + c0, startIdx + c1), c0);
    }
  }
  return out;
}

// The two shipped bass loops carry over 98% of their energy in the stereo
// difference. Check for opposing polarity before reversing the right channel.
// A common trim also leaves room for decoded peaks above full scale. Work in
// place on the final loop so no extra recording or playback nodes are needed.
async function centreAmbience(buffer) {
  if (buffer.numberOfChannels !== 2) return;
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  let mid = 0, side = 0;
  for (let i = 0; i < left.length; i += 32) {
    mid += (left[i] + right[i]) ** 2;
    side += (left[i] - right[i]) ** 2;
  }
  const rightTrim = side > 9 * mid ? -0.625 : 0.625;
  for (let start = 0; start < left.length; start += LOOP_FADE_SLICE) {
    await loopYield();
    const end = Math.min(left.length, start + LOOP_FADE_SLICE);
    for (let i = start; i < end; i++) {
      left[i] *= 0.625;
      right[i] *= rightTrim;
    }
  }
}

// The focus chime has 9.48 dB more energy on the right. Move a measured
// share across once on decode. The two channels still sum to the original
// mono signal and retain a little movement during the decay.
function centreFocus(buffer) {
  if (buffer.numberOfChannels !== 2) return;
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  for (let i = 0; i < right.length; i++) {
    const share = right[i] * 0.434;
    left[i] += share;
    right[i] -= share;
  }
}

function rampDiscrete(param, target, now, tau) {
  if (!param) return;
  try {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      const current = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
    }
  } catch {}
  param.setTargetAtTime(target, now, Math.max(0.015, tau));
}

function releaseAmbience(amb, now, tau = 0, onEnd = null) {
  const disconnect = () => {
    amb.src.onended = null;
    for (const node of amb.nodes) node.disconnect();
    onEnd?.();
  };
  if (tau > 0) {
    rampDiscrete(amb.gain.gain, 0, now, tau);
    amb.src.onended = disconnect;
    amb.src.stop(now + 8 * tau);
  } else {
    amb.src.stop();
    disconnect();
  }
}

const ease = t => t * t * (3 - 2 * t);

// Complementary fades keep a shallow dip between different harmonies.
// Start from the level on the audio clock so even a reversed seek is smooth.
function fadeDeck(param, target, now, duration) {
  const from = param.value;
  try {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else param.cancelScheduledValues(now);
    param.setValueAtTime(from, now);
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      param.linearRampToValueAtTime(from + (target - from) * ease(t), now + duration * t);
    }
  } catch {
    rampDiscrete(param, target, now, duration * 0.3);
  }
}

export class DocAudio {
  constructor({ audioRoot = './audio/' } = {}) {
    this.audioRoot = audioRoot;
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.bedGain = null;      // Music bus gain (ducked under voice)
    this.sfxGain = null;
    this._cueGain = null;
    this._sideGain = null;
    this._musicFade = null;
    this._musicHp = null;
    this._musicLp = null;
    this._voiceDip = null;
    this._satCurve = null;

    this.enabled = false;
    this._soundRevision = 0;
    this.voiceEnabled = true;
    this.musicEnabled = true;
    this.sfxEnabled = true;
    this.voiceVolume = 0.84;
    this.musicVolume = 0.90;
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
    this._voicePool = new Set();        // elements that a click has opened for playback
    this._freeVoices = [];              // those not in use
    this._voiceSources = new WeakMap(); // an element feeds the same Web Audio source for life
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

    // A prepared loop is shared with its playback source, never copied.
    this._stemBounds = new WeakMap();
    this._primedStem = null;
    this._stemTimer = null;
    this._waitingStem = null;
    this._retryStemAt = Infinity;
    this._stemLoop = new Map();
    this._stemLoading = new Map();
    this._stemDecks = new Map(); // key -> { bus, src, extras }
    this.activeStemKey = null;

    // SFX buffers & pre-rendered seamless ambience loops
    this._sfxBuffers = new Map();
    this._sfxLoading = false;
    this._sfxLastMs = new Map();
    this._ambience = null;
    this._fadingAmbience = null;
    this._overtoneCurve = null;

    // Normalized flux-threshold hysteresis state (re-armed per case & cycle)
    this._lastCaseId = null;
    this._fluxArmedHigh = false;
    this._fluxArmedLow = false;

    // Keep the music steady through short gaps between narration clips.
    this._lastSpeech = -Infinity;

    this._mapSince = null;
    this._pendingStem = null;
    this._flightScale = 0;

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
    this._lastSeekMs = -Infinity;
    this._flight = null;
    this._arrival = null;
    this._lastArrival = -Infinity;
    this._preparedArrival = null;
    this._transition = null;
    this._accent = null;
    this._dipVisit = null;
    this._sonifying = false;
    this._rehearsal = false;
    this._sonificationRoute = null;
    this._onVisChange = null;

    // Voice routing through the master (same-origin http(s) only) & mastering helpers
    this._voiceRouted = false;
    this.voiceBus = null;     // user voice volume, feeds master
    this._mixTrim = null;     // music + SFX trim, keeps the voice/music balance per routing mode
    this._voiceNode = null;   // { el, src, trim } for the current routed element
    this._deferredStart = null;
    this._meter = null;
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
    const lufs = this.voiceLevels?.[key] ?? VOICE_LUFS[key] ?? VOICE_REF_LUFS;
    return dbToGain(Math.max(-8, Math.min(8, VOICE_TARGET_LUFS - lufs)));
  }

  /** Route a narration element into the voice bus; returns false (direct element output) on failure. */
  _attachVoice(el, rel) {
    let src = this._voiceSources.get(el);
    if (!this._voiceRouted || !this.ctx || !this.voiceBus || (!src && this.ctx.state !== 'running')) return false;
    try {
      if (!src) this._voiceSources.set(el, src = this.ctx.createMediaElementSource(el));
      const trim = this.ctx.createGain();
      trim.gain.value = this._voiceClipTrim(rel);
      src.connect(trim).connect(this.voiceBus);
      this._voiceNode = { el, src, trim };
      return true;
    } catch {
      return false;
    }
  }

  // Safari and browsers with a strict playback rule only let an element play that a click has opened, and the
  // first line may be due long after that click. Open three here (the clip playing, the next one and the one
  // fading out) and use them for the whole visit. load() during the click is enough. WebKit lifts the rule for the
  // element there (HTMLMediaElement::prepareForLoad), Chrome already when the click creates it.
  _openVoices() {
    if (this._appleTouch || this._voicePool.size || typeof Audio !== 'function') return;
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.isActive) return;
    for (let i = 0; i < 3; i++) {
      const el = new Audio();
      try { el.load(); } catch {}
      this._voicePool.add(el);
      this._freeVoices.push(el);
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
      if (this._voicePool.has(el) && !this._freeVoices.includes(el)) this._freeVoices.push(el);
    };
    if (node && this.ctx && this.ctx.state === 'running' && !el.paused && !el.ended) {
      rampDiscrete(node.trim.gain, 0.0001, this.ctx.currentTime, 0.012);
      setTimeout(finish, 90);
    } else {
      finish();
    }
  }

  _releaseDeck(key, deck) {
    this._stemDecks.delete(key);
    this._forgetStem(key);
    try { deck.src.stop(); deck.src.disconnect(); } catch {}
    for (const n of deck.extras) { try { n.disconnect(); } catch {} }
    try { deck.bus.disconnect(); } catch {}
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
      musicBuffers: this._stemLoop.size,
      padRunning: false,
      ambience: this._ambience ? this._ambience.kind : null,
      voice: v ? { kind: this.voiceKind, cue: this.activeCueId, paused: v.paused, ended: v.ended, t: v.currentTime } : null
    };
  }

  _setSmooth(tag, param, target, now, tau) {
    if (!param) return;
    const prev = this._t[tag];
    if (prev === target || (prev !== undefined && target !== 0 &&
        Math.abs(prev - target) <= Math.max(0.0005, Math.abs(target) * 0.008))) return;
    this._t[tag] = target;
    param.setTargetAtTime(target, now, tau);
  }

  _pickStem(mode, actIndex) {
    if (mode === 'case' || mode === 'map') return 'stellarAwe';
    if (mode === 'free') {
      // Hold the current harmony when hovering near the edge of the Galaxy.
      const threshold = this.activeStemKey === 'stellarAwe' ? 0.36 : 0.46;
      return this._flightScale >= threshold ? 'stellarAwe' : 'wonder';
    }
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
    // Keep brief musical fades independent of speech and the listener's mix.
    this._musicFade = this.ctx.createGain();
    this.nodes.push(this._musicFade);

    this._musicHp
      .connect(this._musicLowShelf)
      .connect(this._voiceDip)
      .connect(this._musicAirShelf)
      .connect(this._musicLp)
      .connect(this._musicFade)
      .connect(this.bedGain)
      .connect(this._mixTrim);

    // Add a small amount of the score's existing stereo difference above
    // the bass. The left and right additions are opposite, so a mono speaker
    // retains the original mix. No delay or processing touches the voice.
    const centre = this.ctx.createGain();
    centre.channelCount = 1;
    centre.channelCountMode = 'explicit';
    centre.gain.value = -1;
    const side = this.ctx.createBiquadFilter();
    side.type = 'highpass';
    side.frequency.value = 330;
    side.Q.value = -3;
    this._sideGain = this.ctx.createGain();
    this._sideGain.gain.value = 0;
    this.bedGain.connect(centre).connect(side);
    this.bedGain.connect(side).connect(this._sideGain).connect(this._mixTrim);
    this.nodes.push(centre, side, this._sideGain);

    // Dedicated SFX bus
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
    this.sfxGain.connect(this._mixTrim);
    // Keep a separate fader for transitions that can ring into a spoken line.
    this._cueGain = this.ctx.createGain();
    this._cueGain.connect(this.sfxGain);
    this.nodes.push(this._cueGain);

    // The flight controller allocates its textures only on the first flight.
    this._flight = createFlightSound(this.ctx, this.sfxGain);
    this._arrival = createArrivalSound(this.ctx, this._cueGain);

    if (typeof document !== 'undefined' && !this._onVisChange) {
      this._onVisChange = () => this.setHidden(document.hidden);
      document.addEventListener('visibilitychange', this._onVisChange);
    }
    if (!this._onCtxStateChange && typeof this.ctx.addEventListener === 'function') {
      this._onCtxStateChange = () => {
        if (!this.ctx) return;
        const st = this.ctx.state;
        if (st !== 'running') {
          this._stopTravel();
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

  // A sound gesture can unlock this output before Story is enabled. The
  // title chord and the menu overlap briefly. Only the last release can
  // put the shared device back to sleep.
  openScoreChannel() {
    if (this.enabled || !this.prepare()) return null;
    const context = this.ctx;
    if (navigator.userActivation?.isActive || context.state === 'running' || context.currentTime > 0 ||
        !navigator.userActivation) {
      try {
        const session = navigator.audioSession;
        if (session && session.type !== 'playback') session.type = 'playback';
      } catch {}
    }
    clearTimeout(this._idleSuspendTimer);
    this._idleSuspendTimer = null;
    const resume = context.state === 'running' ? Promise.resolve() : context.resume();
    this._openingUsers = (this._openingUsers || 0) + 1;
    let active = true;
    return {
      context, resume,
      menuLoop: buffer => {
        if (!active || context !== this.ctx || this.enabled) return null;
        return this._loopSource(buffer);
      },
      release: () => {
        if (!active) return;
        active = false;
        if (--this._openingUsers === 0 && context === this.ctx && !this.enabled) {
          this._suspendWhileOff(160);
        }
      }
    };
  }

  _loopSource(buf) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const limits = this._stemBounds.get(buf);
    if (limits) {
      src.loopStart = limits.start;
      src.loopEnd = limits.end;
    }
    return src;
  }

  prepareScore() {
    if (!this.ctx) this.prepare();
    if (!this.ctx || !this.musicEnabled || !this.musicVolume || this.enabled) return Promise.resolve(false);
    // A previous fetch may have failed while the device was preparing.
    return this._primeStem('wonder') ?? this._ensureStemBuffer('wonder') ?? Promise.resolve(false);
  }

  prepare() {
    if (!this.ctx && this._createContext() && !this.enabled) {
      this._suspendWhileOff(1500);
      if (this.musicEnabled && this.musicVolume > 0) this._primeStem('wonder');
    }
    return !!this.ctx;
  }

  // Suspend the audio thread while sound is off. enable(true) resumes it.
  _suspendWhileOff(delayMs = 0) {
    if (this._idleSuspendTimer) clearTimeout(this._idleSuspendTimer);
    this._idleSuspendTimer = setTimeout(() => {
      this._idleSuspendTimer = null;
      if (this.enabled || !this.ctx) return;
      // Switching all sound off can stop the clock just before the last
      // fade deadline. The unused opening preload has no playing source.
      if (this._stemDecks.size) {
        clearTimeout(this._stemTimer);
        this._stemTimer = null;
        for (const [key, deck] of this._stemDecks) this._releaseDeck(key, deck);
      }
      if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    }, delayMs);
  }

  async enable(flag = true) {
    // Mute and disposal supersede both possible waits, including the first
    // activation on a suspended mobile audio context.
    const request = ++this._soundRevision;
    if (!flag) {
      const keepCase = this.voiceKind === 'case' ? this._activeCueObj : this.pendingCaseCue;
      this.enabled = false;
      this._quietStems();
      this._stopTravel();
      this._lastSpeech = -Infinity;
      this._pendingStem = null;
      this._mapSince = null;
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
    this._openVoices();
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
      const ctx = this.ctx;
      const resumed = ctx.resume().then(() => {
        // The device may wake after both the activation timeout and mute.
        // Leave room for a newer activation before checking the idle state.
        if (ctx === this.ctx && request !== this._soundRevision && !this.enabled && ctx.state === 'running') {
          this._suspendWhileOff(550);
        }
      }).catch(() => {});
      await Promise.race([resumed, new Promise(r => setTimeout(r, 500))]);
    }
    if (!this.ctx || request !== this._soundRevision) return false;
    this.enabled = true;
    this._playBlocked = false;
    this._t = {};
    rampDiscrete(this.master.gain, this._rehearsal || this._hidden ? 0 : MASTER_LEVEL, this.ctx.currentTime, 0.45);
    await this._ensureManifest();
    if (!this.ctx || !this.enabled || request !== this._soundRevision) return false;
    void this._loadAllSfx();

    if (this.musicEnabled && this.musicVolume > 0) {
      const first = this._pickStem(this.lastMode || 'film', Math.max(0, this.lastAct));
      void this._activateStem(first);
    }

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
    this._tabHidden = !!hidden;
    this._hidden = this._tabHidden || !!this._rendererLost;
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (this._hidden) {
      this._stopTravel();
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
        // The retiring deck may have stopped while this tab was fading
        // out. A resting scene need not produce a frame on return.
        if (this._waitingStem || this._stemDecks.size) this._retireStems();
        rampDiscrete(this.master.gain, this._rehearsal ? 0 : MASTER_LEVEL, this.ctx.currentTime, 0.25);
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
    if (this._retryStemAt !== Infinity) this._retryStemAt = 0;
  }

  setMix({ voice, music, sfx, voiceEnabled, musicEnabled, sfxEnabled } = {}) {
    if (Number.isFinite(voice)) this.voiceVolume = Math.max(0, Math.min(1, voice));
    if (Number.isFinite(music)) this.musicVolume = Math.max(0, Math.min(1, music));
    if (Number.isFinite(sfx)) this.sfxVolume = Math.max(0, Math.min(1, sfx));
    if (typeof voiceEnabled === 'boolean') this.voiceEnabled = voiceEnabled;
    if (typeof musicEnabled === 'boolean') this.musicEnabled = musicEnabled;
    if (typeof sfxEnabled === 'boolean') this.sfxEnabled = sfxEnabled;
    if (!this.sfxEnabled || this.sfxVolume === 0) this._stopTravel();
    if (!this.musicEnabled || this.musicVolume === 0) this._quietStems();
    if (this.voiceEl) {
      if (this._voiceNode?.el !== this.voiceEl) {
        try { this.voiceEl.volume = this.voiceVolume; } catch { /* Hardware volume only. */ }
      }
      if (!this.voiceEnabled && !this.voiceEl.paused) this.voiceEl.pause();
    }
    if (!this.voiceEnabled) {
      // The film keeps moving while the narrator is off. Re-enter at the
      // current shot, even if the same long clip is still on the timeline.
      if(this.voiceKind==='film')this.stopVoice();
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
    if (this.bedGain && this.ctx && (!this.musicEnabled || this.musicVolume === 0)) {
      this._t.bed = 0;
      rampDiscrete(this.bedGain.gain, 0, this.ctx.currentTime, 0.08);
    }
  }

  setRendererLost(lost) {
    this._rendererLost=!!lost;
    this.setHidden(this._tabHidden ?? (typeof document!=='undefined'&&document.hidden));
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

  _effectsAudible() {
    return this.enabled && this.sfxEnabled && this.sfxVolume > 0 && !this._hidden && !this._rehearsal
      && this.ctx?.state === 'running' && !!this.sfxGain;
  }

  _voicePending() {
    const voice = this.voiceEl;
    return this.voiceEnabled && !this._playBlocked && (!!this._voiceLoad ||
      (!!voice && !voice.ended && (!this._startedOnce || (!voice.paused && voice.readyState < 2))));
  }

  _voiceBusy() {
    return this.isVoiceSpeaking() || this._voicePending();
  }

  // The caller can check the same route during playback to stop a sonification
  // if the tab hides, narration starts or the listener mutes the effects.
  getSonificationOutput() {
    if (!this._effectsAudible() || this._voiceBusy()) return null;
    return this._sonificationRoute ??= { context: this.ctx, output: this.sfxGain };
  }

  // A single advance request is enough for the next transition. The
  // current and outgoing sources hold their buffers until the fade ends.
  _primeStem(key) {
    const previous = this._primedStem;
    if (previous !== key) {
      this._primedStem = key;
      if (previous) this._forgetStem(previous);
      if (key) return this._ensureStemBuffer(key);
    }
    return this._stemLoading.get(key) || this._stemLoop.get(key) || null;
  }

  _forgetStem(key) {
    if (key === this._primedStem || key === this.activeStemKey || this._stemDecks.has(key)) return;
    this._stemLoop.delete(key);
    const task = this._stemLoading.get(key);
    if (task) {
      this._stemLoading.delete(key);
      task.controller.abort();
    }
  }

  _ensureStemBuffer(key) {
    const ctx = this.ctx, def = STEM_DEFS[key];
    if (!ctx || !def || (this.availableStems.size && !this.availableStems.has(def.file))) return null;
    const ready = this._stemLoop.get(key) || this._stemLoading.get(key);
    if (ready) return ready;
    const controller = new AbortController();
    const current = () => ctx === this.ctx && !controller.signal.aborted;
    const promise = (async () => {
      const response = await fetch(this._resolveUrl(def.file), { signal: controller.signal });
      if (!current() || !response.ok) return null;
      const bytes = await response.arrayBuffer();
      if (!current()) return null;
      const raw = await ctx.decodeAudioData(bytes);
      if (!current() || !raw || raw.duration < 15) return null;
      // Only the overlap changes. Play the remaining samples straight from
      // the decoded track to avoid a second full stereo allocation.
      const limits = {};
      const loop = await buildSeamlessLoopAsync(ctx, raw, {
        fadeSec: def.fadeSec, minStart: def.minStart, endTrim: 0.5,
        autoTrim: true, limits, signal: controller.signal
      });
      if (!current() || !loop || !limits.end) return null;
      this._stemBounds.set(loop, limits);
      this._stemLoop.set(key, loop);
      return loop;
    })().catch(() => null).finally(() => {
      if (this._stemLoading.get(key) === promise) this._stemLoading.delete(key);
    });
    promise.controller = controller;
    this._stemLoading.set(key, promise);
    return promise;
  }

  _quietStems() {
    this._waitingStem = null;
    this._pendingStem = null;
    this._primeStem(null);
    const key = this.activeStemKey;
    this.activeStemKey = null;
    if (key) this._forgetStem(key);
    if (!this.ctx || !this._stemDecks.size) return;
    const now = this.ctx.currentTime;
    for (const deck of this._stemDecks.values()) {
      if (deck.retireAt <= now + .4) continue;
      deck.retireAt = now + .4;
      rampDiscrete(deck.bus.gain, .0001, now, .05);
    }
    this._retireStems();
  }

  // A parked scene does not run update(). Use one timer for the next
  // retirement, always verifying the audio clock after a suspended tab.
  _retireStems() {
    clearTimeout(this._stemTimer);
    this._stemTimer = null;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    let next = Infinity;
    for (const [key, deck] of this._stemDecks) {
      if (deck.retireAt <= now) this._releaseDeck(key, deck);
      else next = Math.min(next, deck.retireAt);
    }
    if (this._waitingStem && this._stemDecks.size < 2 && !this._hidden) {
      const key = this._waitingStem;
      this._waitingStem = null;
      if (key === this.activeStemKey) void this._activateStem(key);
    }
    if (next < Infinity && !this._hidden && this.ctx.state === 'running') {
      this._stemTimer = setTimeout(() => this._retireStems(), Math.max(50, (next - now) * 1000 + 20));
    }
  }

  _startStemDeck(key, buf) {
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

    const src = this._loopSource(buf);
    const trim = this.ctx.createGain();
    trim.gain.value = def.gain;
    src.connect(trim).connect(bus);
    extras.push(trim);
    src.start(this.ctx.currentTime, src.loopStart);
    this._stemDecks.set(key, { bus, src, extras });
  }

  async _activateStem(key, retry = false) {
    if (!this.ctx || !STEM_DEFS[key]) return;
    if (key === this.activeStemKey && this._stemDecks.has(key)) return;
    this._waitingStem = null;
    const previous = this.activeStemKey;
    this.activeStemKey = key;
    this._retryStemAt = Infinity;
    if (previous && previous !== key) this._forgetStem(previous);
    this._primeStem(null);
    if (!this._stemDecks.has(key) && this._stemDecks.size >= 2) {
      // A third chapter can be requested while two others are still fading.
      // Settle the quieter side before decoding another long stereo track.
      const now = this.ctx.currentTime;
      let keep = null;
      for (const deck of this._stemDecks.values()) {
        if (!keep || deck.bus.gain.value > keep.bus.gain.value) keep = deck;
      }
      for (const deck of this._stemDecks.values()) {
        deck.retireAt = deck === keep ? Infinity : now + .15;
        fadeDeck(deck.bus.gain, deck === keep ? 1 : 0, now, .14);
      }
      this._waitingStem = key;
      this._retireStems();
      return;
    }
    const work = this._ensureStemBuffer(key);
    const loopBuf = await work;
    // Leaving and returning to the same piece can outlive a decoder job.
    if (work?.controller?.signal.aborted || !this.ctx || this.activeStemKey !== key) return;
    const now = this.ctx.currentTime;
    if (!loopBuf) {
      // Retry a transient network failure once. A seek may request it again.
      this._retryStemAt = retry ? Number.MAX_VALUE : now + 8;
      return;
    }
    const first = this._stemDecks.size === 0;
    this._startStemDeck(key, loopBuf);
    const duration = performance.now() - this._lastSeekMs < 1000 ? 2.8 : 9;
    for (const [k, deck] of this._stemDecks) {
      const active = k === key;
      deck.retireAt = active ? Infinity : now + duration + 0.1;
      if (first) rampDiscrete(deck.bus.gain, 1, now, 2.1);
      else fadeDeck(deck.bus.gain, active ? 1 : 0, now, duration);
    }
    this._retireStems();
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
        // Do not let a visit during decoding start a permanent untrimmed loop.
        if (name === 'starRumble' || name === 'blackholeHum') {
          const loopBuf = await buildSeamlessLoopAsync(this.ctx, buf, {
            fadeSec: 1.6, minStart: 0.4, endTrim: 0.4, autoTrim: false
          });
          await centreAmbience(loopBuf);
          if (this.ctx) this._sfxBuffers.set(name, loopBuf);
        } else {
          if (name === 'focus') centreFocus(buf);
          this._sfxBuffers.set(name, buf);
        }
      } catch {}
    }));
    this._sfxLoading = false;
  }

  _fadeTransition(immediate = false) {
    const current = this._transition;
    if (!current) return;
    this._transition = null;
    if (immediate || this.ctx.state !== 'running') {
      current.src.stop();
      current.release();
      return;
    }
    const now = this.ctx.currentTime;
    rampDiscrete(current.gain.gain, 0, now, 0.025);
    current.src.stop(now + 0.16);
  }

  _endAccent() {
    if (!this._accent) return;
    if (this._accent.arrival) {
      this._arrival?.stop();
      this._fadeTransition();
    }
    this._accent = null;
    rampDiscrete(this._musicFade?.gain, 1, this.ctx.currentTime, 0.16);
  }

  _stopTravel() {
    this._flight?.stop();
    this._dropArrival();
    this._endAccent();
    this._fadeTransition();
    if (this._dipVisit) this._dipVisit.armed = false;
  }

  _easeScore(arrival, level, hold) {
    const now = this.ctx.currentTime;
    this._accent = { arrival, end: now + hold + 4 };
    if (!this.musicEnabled || !this.musicVolume || !this._musicFade) return;
    const gain = this._musicFade.gain;
    rampDiscrete(gain, level, now, arrival ? 0.12 : 0.16);
    gain.setTargetAtTime(1, now + hold, 0.72);
  }

  _dropArrival() {
    const slot = this._preparedArrival;
    if (!slot) return;
    this._preparedArrival = null;
    clearTimeout(slot.expiry);
    slot.load?.cancel();
    slot.buffer = null;
  }

  cancelArrival() {
    this._dropArrival();
    if (this._accent?.arrival) this._endAccent();
  }

  // Start without awaiting the result. Reuse the abortable audio loader but
  // keep its request, buffer and lifetime independent of narration.
  prepareArrival(kind) {
    if (!ARRIVAL_KINDS.has(kind)) return Promise.resolve(false);
    if (this._preparedArrival?.kind === kind) return this._preparedArrival.ready;
    this.cancelArrival();
    const texture = ARRIVAL_TEXTURES[kind];
    if (!texture || !this._effectsAudible() || this._sonifying || this._voiceBusy() ||
        this.lastMode === 'film') return Promise.resolve(false);
    const load = loadNarration(this.ctx, this._resolveUrl(texture.file));
    const slot = { kind, load, buffer: null };
    this._preparedArrival = slot;
    // The longest planned camera flight takes just over four seconds.
    slot.expiry = setTimeout(() => {
      if (this._preparedArrival === slot) this._dropArrival();
    }, 9000);
    slot.ready = load.result.then(buffer => {
      if (this._preparedArrival !== slot) return false;
      slot.load = null;
      if (!buffer || !this._effectsAudible() || this._sonifying || this._voiceBusy()) {
        this._dropArrival();
        return false;
      }
      slot.buffer = buffer;
      return true;
    });
    return slot.ready;
  }

  // Call once when the camera actually reaches an Explore destination.
  // Never start a late texture after the musical phrase has begun.
  arrive(kind, intensity = 1) {
    const prepared = this._preparedArrival;
    const texture = prepared && prepared.kind === kind ? prepared.buffer : null;
    this._dropArrival();
    if (!ARRIVAL_KINDS.has(kind) || !Number.isFinite(intensity) || intensity <= 0 ||
        !this._effectsAudible() || this._sonifying ||
        (this.lastMode !== 'free' && this.lastMode !== 'map' && this.lastMode !== 'case') ||
        this._voiceBusy()) return false;
    const now = this.ctx.currentTime;
    if (now - this._lastArrival < 5 || (this.voiceEnabled && now - this._lastSpeech < 1.6)) return false;
    const strength = Math.min(1, intensity);
    if (!this._arrival?.play(kind, strength)) return false;
    this._lastArrival = now;
    const recent = this._transition && now - this._transition.start < 0.95;
    this._fadeTransition();
    this._easeScore(true, 1 - 0.18 * strength, 0.85);
    if (!recent && texture) this._playEffect(kind, ARRIVAL_TEXTURES[kind].gain * strength, true, texture);
    return true;
  }

  // A single, brief reduction in the score at a substantial observed dip.
  // No note is generated and the model curve cannot arm this transition.
  _observeDip(star, flux, blocked) {
    const depth = Number.isFinite(star?.markedDepth) ? star.markedDepth : star?.g_depth;
    const eligible = Number.isFinite(depth) && depth >= 0.09 && !star.isContext && !star.is_artefact &&
      star.event_sign !== 'brightening' && star.stageType !== 'brightening' &&
      star.stageType !== 'instrument-artefact' && star.stageType !== 'artefact-epsl';
    const id = eligible ? (star.id ?? star.source_id ?? star) : null;
    if ((this._dipVisit?.id ?? null) !== id) {
      if (this._accent && !this._accent.arrival) this._endAccent();
      this._dipVisit = eligible ? { id, armed: false, played: false } : null;
    }
    const visit = this._dipVisit;
    if (!visit || visit.played) return;
    if (blocked || !this.musicEnabled || !this.musicVolume || !Number.isFinite(flux) || flux <= 0 || this._accent) {
      visit.armed = false;
      return;
    }
    const threshold = Math.min(0.45, Math.max(0.09, depth * 0.65));
    if (1 - flux < threshold * 0.3) visit.armed = true;
    if (visit.armed && 1 - flux >= threshold) {
      visit.played = true;
      this._easeScore(false, 0.68, 0.72);
    }
  }

  _playEffect(name, level, transition, texture = null) {
    const buf = texture || this._sfxBuffers.get(name);
    if (!buf) return;
    if (transition) this._fadeTransition();
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    const nodes = [src, gain];
    src.buffer = buf;
    let out = src;
    let duration = 0;
    if (texture) {
      const def = ARRIVAL_TEXTURES[name];
      src.playbackRate.value = def.rate;
      for (const [type, frequency] of [['highpass', def.hp], ['lowpass', def.lp]]) {
        if (!frequency) continue;
        const filter = this.ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        filter.Q.value = -3;
        out = out.connect(filter);
        nodes.push(filter);
      }
      duration = Math.min(buf.duration / def.rate, def.length);
      const rise = Math.min(duration * 0.25, def.attack);
      const fall = Math.min(duration * 0.5, def.release);
      gain.gain.setValueAtTime(0, now);
      for (let i = 1; i <= 4; i++) gain.gain.linearRampToValueAtTime(level * ease(i / 4), now + rise * i / 4);
      gain.gain.setValueAtTime(level, now + duration - fall);
      for (let i = 1; i <= 4; i++) gain.gain.linearRampToValueAtTime(level * ease(1 - i / 4), now + duration - fall + fall * i / 4);
    } else {
      if (SFX_DEFS[name].jitter) src.playbackRate.value = 0.97 + Math.random() * 0.06;
      gain.gain.value = level;
    }
    out.connect(gain).connect(this._cueGain);
    const release = () => {
      src.onended = null;
      if (this._transition?.src === src) this._transition = null;
      for (const node of nodes) node.disconnect();
    };
    if (transition) this._transition = { src, gain, release, start: now };
    src.onended = release;
    src.start(now);
    if (duration) src.stop(now + duration);
  }

  playSfx(name, mult = 1.0) {
    const def = SFX_DEFS[name];
    if (!def || !this._effectsAudible() || this._sonifying || !this._sfxBuffers.has(name)) return;
    // A delayed focus chime may fall inside the first spoken sentence.
    if (name === 'focus' && this._voiceBusy()) return;
    const nowMs = performance.now();
    const last = this._sfxLastMs.get(name) ?? -Infinity;
    if (nowMs - last < def.cooldown * 1000) return;
    const transition = name === 'warpIn' || name === 'warpOut' || name === 'focus';
    if (transition) {
      const elapsed = this.ctx.currentTime - this._lastArrival;
      if (elapsed < 1.6) {
        if (name !== 'focus' && elapsed > 0.2) this._endAccent();
        return;
      }
      this._endAccent();
    }
    this._sfxLastMs.set(name, nowMs);
    this._playEffect(name, Math.max(0, def.gain * mult), transition);
  }

  /** Subtle warm chime when warping to a star (uses real glass-harmonic SFX once decoded). */
  pulse(freq = 440, level = 0.032) {
    if (!this._effectsAudible() || this._sonifying || this._accent?.arrival || this._voiceBusy()) return;
    if (this._sfxBuffers.has('focus')) {
      this.playSfx('focus', Math.min(1.15, level / 0.04));
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
    osc.connect(g).connect(this._cueGain);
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
      const el = this._freeVoices.pop() || new Audio();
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

  // slack: how many seconds a line may still sound after its slot, for a film with a pause behind every line. The film then
  // runs in real time, and slows down only for a voice that is later than that. Without it the film waits for every line.
  getFilmTimeScale(cue, time, dtSec = 0.016, slack = 0) {
    if (!this.enabled || !this.voiceEnabled || !cue || !cue.audio || this.missing.has(cue.audio)) {
      return 1.0;
    }
    const baseName = cue.audio.split('/').pop();
    const slot = Math.max(0.5, (cue.end ?? 0) - (cue.start ?? 0));
    const remSlot = Math.max(0, (cue.end ?? 0) - time);

    // The solar clock applies the full step once. Only hold for a bounded
    // interruption. The usual 80 ms end guard would cost six seconds here.
    if (journeyRate(cue.id)) {
      if (this.voiceKind !== 'film' || this.activeCueId !== cue.id || this._playBlocked || this.voiceEl?.ended) return 1;
      const live = this.isVoiceSpeaking('film');
      if (!live || Math.abs(this.voiceEl.currentTime - this._lastAudioTime) < .002) {
        this._stallSec += dtSec;
        return this._stallSec <= 2.5 && (!live || this._stallSec > .22 / this.rate) ? 0 : 1;
      }
      if (this._stallSec > 2.5) this._alignJourneyVoice();
      this._lastAudioTime = this.voiceEl.currentTime;
      this._stallSec = 0;
      return 1;
    }

    if (this.voiceKind !== 'film' || this.activeCueId !== cue.id) {
      if (this.available?.has(baseName) && !this._playBlocked && time - (cue.start ?? 0) < 0.25) {
        const dur = this.getCueDuration(cue);
        if (dur > slot + slack) return Math.max(0.12, Math.min(1.0, slot / (dur + 0.30)));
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
    if (slack) {
      const left = Math.max(0, dur - this.voiceEl.currentTime);
      return left <= remSlot + slack ? 1 : Math.max(0, Math.min(1, remSlot / (left - slack * .5)));
    }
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

  _updateStarAmbience(active, caseObj, speaking, now, levelScale = 1) {
    if (!this.ctx || !this.sfxGain) return false;
    const tone = active && caseObj ? stellarTone(caseObj) : null;
    const isBh = tone === TONES.blackHole;
    const key = isBh ? 'blackholeHum' : 'starRumble';
    const buf = tone && this._sfxBuffers.get(key);
    const previous = this._ambience;
    if (previous && (!buf || previous.tone !== tone)) {
      // Only the most recent note needs its full release. Shorten an older
      // tail on rapid star changes so dozens of filter chains cannot pile up.
      const running = this.ctx.state === 'running';
      if (this._fadingAmbience) releaseAmbience(this._fadingAmbience, now, running ? 0.015 : 0);
      this._fadingAmbience = previous;
      releaseAmbience(previous, now, !running ? 0 : this._sonifying ? 0.025 : 0.42, () => {
        if (this._fadingAmbience === previous) this._fadingAmbience = null;
      });
      this._ambience = null;
    }
    if (!buf) {
      this._lastCaseId = null;
      this._fluxArmedHigh = false;
      this._fluxArmedLow = false;
      return false;
    }

    const cutoff = speaking ? Math.min(tone.cutoff, 620) : tone.cutoff;
    if (!this._ambience) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = tone.rate;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 75;
      hp.Q.value = 0.7;
      const dry = this.ctx.createGain();
      dry.gain.value = 0.76;

      // A quiet upper register derived from the same recording gives small
      // speakers some of the texture without doubling the bass.
      const sat = this.ctx.createWaveShaper();
      this._overtoneCurve ??= makeSoftSatCurve(6);
      sat.curve = this._overtoneCurve;
      sat.oversample = 'none';
      const upper = this.ctx.createBiquadFilter();
      upper.type = 'highpass';
      upper.frequency.value = 155;
      upper.Q.value = -3;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.24;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cutoff;
      lp.Q.value = 0.65;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(hp).connect(dry).connect(lp);
      src.connect(sat).connect(upper).connect(wet).connect(lp);
      lp.connect(gain).connect(this.sfxGain);
      src.start(now, (now * tone.rate) % buf.duration);

      this._ambience = { kind: isBh ? 'bh' : 'star', tone, src, lp, gain,
        nodes: [src, hp, dry, sat, upper, wet, lp, gain] };
      delete this._t.ambGain;
      this._t.ambLp = cutoff;
    }

    const level = SFX_DEFS[key].gain * tone.trim * levelScale * (speaking ? 0.44 : 1);
    const tau = this._t.ambGain > level ? 0.085 : previous && previous !== this._ambience ? 0.42 : 1.15;
    this._setSmooth('ambLp', this._ambience.lp.frequency, cutoff, now, speaking ? 0.12 : 0.6);
    this._setSmooth('ambGain', this._ambience.gain.gain, level, now, tau);
    return true;
  }

  _mapRest(inMap, now) {
    if (!inMap) {
      this._mapSince = null;
      return 0;
    }
    // A quieter phrase every few minutes. The piano keeps playing through
    // it and a suspended tab cannot skip to another point in the phrase.
    this._mapSince ??= now;
    const phase = (now - this._mapSince) % 250;
    return phase < 190 ? 0 : ease(1 - Math.abs(phase - 220) / 30);
  }

  update({
    actIndex = 0, speedNorm = 0, paused = false, cue = null, nextCue = null,
    time = 0, rate = 1, mode = 'film', caseObj = null, caseFlux = null,
    edition = 'story',
    caseFluxRange = null, caseScrubbing = false, caseFromFilm = false,
    flightMotion = speedNorm, flightScale = 0, flightTurn = 0,
    observedFlux = null, sonifying = false, rehearsal = false
  } = {}) {
    if (rehearsal !== this._rehearsal) {
      this._rehearsal = rehearsal;
      if (rehearsal) this._stopTravel();
      if (this.enabled && this.ctx && !this._hidden) {
        rampDiscrete(this.master.gain, rehearsal ? 0 : MASTER_LEVEL, this.ctx.currentTime, rehearsal ? 0.02 : 0.25);
      }
    }
    if (rehearsal) return;
    if (sonifying && !this._sonifying) this._stopTravel();
    this._sonifying = sonifying;
    const prevMode = this.lastMode;
    this.lastMode = mode;
    this._filmPaused = paused && mode === 'film';
    this._flightScale = Number.isFinite(flightScale) ? Math.min(1, Math.max(0, flightScale)) : 0;
    if (!this.enabled || !this.ctx || this._hidden) {
      this.lastAct = actIndex;
      return;
    }
    if (rate !== this.rate) this.setFilmRate(rate);
    const now = this.ctx.currentTime;
    const nowMs = performance.now();
    this.lastAct = actIndex;

    // Centre each crossfade on the chapter boundary in playback seconds.
    // In particular, the last 0.4 units before Act 3 take 30 seconds.
    if (!this._stemTimer && (this._waitingStem || this._stemDecks.size > 1 || (!this.activeStemKey && this._stemDecks.size)) &&
        this.ctx.state === 'running') this._retireStems();
    if (this.musicEnabled && this.musicVolume > 0) {
      const film = mode === 'film';
      const musicAct = film ? musicChapter(time, actIndex, edition, rate, 4.5, this.storyMusic) : actIndex;
      const desired = this._pickStem(mode, musicAct);
      if (desired === this.activeStemKey) {
        this._pendingStem = null;
        if (now >= this._retryStemAt) void this._activateStem(desired, true);
      } else if (film || !this._stemDecks.size ||
          (this._pendingStem?.key === desired && now >= this._pendingStem.after)) {
        this._pendingStem = null;
        void this._activateStem(desired);
      } else if (this._pendingStem?.key !== desired) {
        // Brief changes of scale in Explore keep the existing harmony.
        this._pendingStem = { key: desired, after: now + 2.5 };
      }
      // After a seek the sole deck can still belong to the old chapter.
      const next = film && !paused && this._stemDecks.size === 1 && this._stemDecks.has(desired)
        ? this._pickStem(mode, musicChapter(time, actIndex, edition, rate, 13, this.storyMusic)) : null;
      const warm = next === desired ? null : next;
      if (warm !== this._primedStem) this._primeStem(warm);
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
        const pace = journeyRate(cue.id);
        const elapsed = pace ? Math.max(0, time - cue.start) / pace : 0;
        if (pace && cue.id === this.activeCueId && (this._playBlocked || this._stallSec > 2.5)) {
          // A delayed decode or retry must join the current scene.
          this._voiceOffset = elapsed;
        }
        if (cue.id !== this.activeCueId || this.voiceKind !== 'film') {
          const slot = Math.max(0.5, (cue.end ?? 0) - (cue.start ?? 0));
          const rawOff = Math.max(0, time - (cue.start ?? 0));
          const dur = this.getCueDuration(cue);
          // A frame crossing the cue boundary must not trim the first syllable.
          const offsetSec = pace ? (elapsed < .075 * this.rate ? 0 : elapsed) :
            cue.id === 's01_01' && dur > 0 ? (rawOff < .075 ? 0 : rawOff * dur / slot) :
            rawOff <= 0.25 ? 0 : (rawOff > 0.65 && dur > 0) ? (rawOff / slot) * dur : rawOff;
          const tailLimit = (dur || (pace ? (cue.end - cue.start) / pace : slot)) - 0.35;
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
        if (this.voiceKind === 'film' && (journeyRate(this.activeCueId) || this._playBlocked || this._voiceLoad)) this.stopVoice();
        if (this.voiceKind === 'film' && (!this.voiceEl || this.voiceEl.ended)) {
          this.activeCueId = null;
        }
      }
    } else {
      if (this.voiceKind === 'film') this.stopVoice();
    }

    // Make space before a line starts. Bridge short gaps between clips
    // instead of letting the music rise briefly between two sentences.
    const speaking = this.isVoiceSpeaking();
    if (speaking) this._lastSpeech = now;
    const sinceSpeech = now - this._lastSpeech;
    const lead = mode === 'film' && !paused && nextCue?.audio && this.voiceEnabled &&
      !this._playBlocked && !this.missing.has(nextCue.audio) ? (nextCue.start - time + (nextCue.id === 's03_01' && time < 70 ?
          (1 - outwardProgress(time)) * (OUTWARD_SECONDS - (70 - OUTWARD_START)) : 0)) / this.rate : Infinity;
    const approaching = lead >= 0 && (lead < 0.45 || (sinceSpeech < 4 && lead < 2.2));
    const pending = this._voicePending();
    const loading = pending && nowMs - this._loadStartMs < 2500;
    const duckActive = speaking || approaching || loading || (this.voiceEnabled && sinceSpeech < 1.6);
    const effects = this._effectsAudible() && !sonifying;
    if (this._preparedArrival && (!effects || speaking || pending || mode === 'film')) this._dropArrival();
    const quiet = duckActive || pending || !effects || paused;
    this._setSmooth('cues', this._cueGain.gain, sonifying ? 0 : duckActive ? 0.36 : 1, now, sonifying ? 0.025 : duckActive ? 0.055 : 1.1);
    if (this._accent && (quiet || mode === 'film' || now >= this._accent.end ||
        (caseScrubbing && !this._accent.arrival) ||
        (mode === 'free' && flightMotion > 0.5 && now - this._lastArrival > 0.5))) this._endAccent();
    this._observeDip(mode === 'case' && !caseFromFilm ? caseObj : null, observedFlux, quiet || caseScrubbing);

    const wantAmb = effects && !!caseObj && (mode === 'case' || (mode === 'film' && caseFromFilm));
    const ambScale = mode === 'film' ? 0.40 : 1;
    const ambActive = this._updateStarAmbience(wantAmb, caseObj, duckActive, now, ambScale);

    // Keep the intimate third act and the broader finale. In Explore, widen
    // the upper strings as the view opens and leave space around a close star.
    const intimate = mode === 'film' && actIndex === 2;
    const finale = mode === 'film' && actIndex === 6;
    const rest = this._mapRest(mode === 'map', now);
    const space = mode === 'free' ? ease(this._flightScale) : mode === 'case' ? 0.12 :
      mode === 'map' ? 0.74 - 0.35 * rest : intimate ? 0.07 : finale ? 0.86 : 0.52;
    const openLevel = mode === 'case' ? 0.116 : mode === 'map' ? 0.129 :
      mode === 'free' ? 0.128 + 0.017 * space : 0.145;
    const arcGain = intimate ? 0.79 : finale ? 1.19 : 1 - 0.32 * rest;
    // Retain orchestral detail between phrases in a long narration file.
    // The vocal band EQ still leaves room for quiet consonants.
    const dialogueLevel = mode==='film' ? .065 : .056;
    const baseLevel = (paused ? 0.072 : duckActive ? dialogueLevel : sonifying ? 0.068 : openLevel) * arcGain;
    const bed = this.musicEnabled ? baseLevel * this.musicVolume : 0;
    this._setSmooth('bed', this.bedGain.gain, bed, now, paused ? 0.65 : duckActive || sonifying ? 0.08 : 1.65);
    this._setSmooth('width', this._sideGain.gain, (0.03 + 0.2 * space) * (duckActive ? 0.35 : 1), now, 1.6);

    const dipDb = duckActive ? (intimate ? -6.2 : -5.4) : -0.6;
    this._setSmooth('dip', this._voiceDip.gain, dipDb, now, duckActive ? 0.09 : 1.1);
    const bass = ambActive ? 0.5 : intimate ? 1.2 : 2.2;
    const air = duckActive ? 0.2 : intimate ? 0.6 : 1 + 1.25 * space;
    this._setSmooth('lowShelf', this._musicLowShelf.gain, bass, now, 0.8);
    this._setSmooth('airShelf', this._musicAirShelf.gain, air, now, 1.4);
    const cutoff = paused ? 7200 : intimate ? 7600 : duckActive ? 9800 :
      mode === 'film' ? 16500 : 12600 + 3900 * space;
    this._setSmooth('lp', this._musicLp.frequency, cutoff, now, duckActive ? 0.3 : 1.4);
    this._setSmooth('hp', this._musicHp.frequency, ambActive ? 105 : 32, now, 0.9);

    if (mode === 'free' && !paused && effects) {
      this._flight?.update({ active: true, motion: flightMotion, scale: flightScale, turn: flightTurn, speaking: duckActive });
    } else if (prevMode === 'free') this._flight?.stop();

    // Only trigger a phenomenon after a full crossing outside narration or
    // manual scrubbing. A second crossing must return through the inner band.
    if (mode === 'case' && !caseFromFilm && caseObj && Number.isFinite(caseFlux) && !paused) {
      const cid = caseObj.id ?? caseObj.source_id ?? caseObj.publicId ?? '';
      if (cid !== this._lastCaseId) {
        this._lastCaseId = cid;
        this._fluxArmedHigh = false;
        this._fluxArmedLow = false;
      }
      if (caseScrubbing || quiet || this._accent) {
        this._fluxArmedHigh = false;
        this._fluxArmedLow = false;
      } else {
        const st = caseObj.stageType || '';
        const upSpan = (caseFluxRange && Number.isFinite(caseFluxRange.max)) ? (caseFluxRange.max - 1.0) : 0;
        const downSpan = (caseFluxRange && Number.isFinite(caseFluxRange.min)) ? (1.0 - caseFluxRange.min) : 0;

        if (upSpan >= 0.025) {
          const normUp = (caseFlux - 1.0) / upSpan;
          if (normUp <= 0.30) this._fluxArmedHigh = true;
          else if (this._fluxArmedHigh && normUp >= 0.70) {
            this._fluxArmedHigh = false;
            if (st === 'brightening-outburst' || st === 'flare-star') {
              this.playSfx('flareSurge', 0.85);
            } else if (st === 'pulsating-star') {
              this.playSfx('pulseWave', 0.80);
            }
          }
        }

        if (downSpan >= 0.025 && DIP_STAGES.has(st)) {
          const normDown = (1.0 - caseFlux) / downSpan;
          if (normDown <= 0.30) this._fluxArmedLow = true;
          else if (this._fluxArmedLow && normDown >= 0.70) {
            this._fluxArmedLow = false;
            this.playSfx('eclipseHush', 0.80);
          }
        }
      }
    }
  }

  _alignJourneyVoice() {
    const el = this.voiceEl;
    if (!journeyRate(this.activeCueId) || !el || el.readyState < 1 || !Number.isFinite(el.duration) ||
        !(this._voiceOffset > el.currentTime + .25)) return;
    const offset = Math.min(this._voiceOffset, el.duration);
    if (el instanceof BufferedNarration) {
      // A paused one-shot source resumes on a fresh node at its saved offset.
      if (!el.paused) el.pause();
      el.offset = offset;
    } else {
      try { el.currentTime = offset; } catch {}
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
    this._alignJourneyVoice();
    if (el.ended) return;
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
        if (generation === this._voiceGeneration) this.playCueVoice(cue, this._voiceOffset, kind);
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
        const el = new BufferedNarration(this.ctx, buffer, trim, this._voiceOffset);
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
    const el = this._appleTouch ? (this._directVoice ??= new Audio())
      : prepared || this._freeVoices.pop() || new Audio();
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
        if (journeyRate(cue.id)) {
          if (this._voiceOffset > 0 && Number.isFinite(el.duration)) el.currentTime = Math.min(this._voiceOffset, el.duration);
        } else if (offsetSec > 0.25 && Number.isFinite(el.duration) && offsetSec < el.duration - 0.12) el.currentTime = offsetSec;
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
    this._soundRevision++;
    this.enabled = false;
    this._primedStem = this.activeStemKey = this._waitingStem = null;
    clearTimeout(this._stemTimer);
    this._stemTimer = null;
    for (const task of this._stemLoading.values()) task.controller.abort();
    this._stemLoading.clear();
    this._fadeTransition(true);
    this._stopTravel();
    this._arrival?.dispose();
    this._arrival = null;
    this._flight?.dispose();
    this._flight = null;
    this._sonificationRoute = null;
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
    this.stopVoice();
    this._dropPreload();
    if (this._directVoice) {
      try { this._directVoice.removeAttribute('src'); this._directVoice.load(); } catch {}
      this._directVoice = null;
    }
    this._voicePool.clear();
    this._freeVoices.length = 0;
    for (const [key, deck] of this._stemDecks) this._releaseDeck(key, deck);
    if (this._ambience) {
      releaseAmbience(this._ambience, 0);
      this._ambience = null;
    }
    if (this._fadingAmbience) {
      releaseAmbience(this._fadingAmbience, 0);
      this._fadingAmbience = null;
    }
    this._overtoneCurve = null;
    this._stemLoop.clear();
    this._sfxBuffers.clear();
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
