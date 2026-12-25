// Eight procedural GPU 3D hypothesis stages for the Gaia DR4 interactive documentary.
// Aesthetic: ESA/Hubble science visualization - calm, majestic, physically grounded,
// zero cheap neon, deep obsidian space sharing the engine's external Panorama sky.

import * as T from 'three';
import { fitVerticalFov } from '/saltkit/engine/viewport.js';
import { createSurfaceApproach, fadeNearCamera } from '/saltkit/engine/surface-approach.js';
import { bpRpToRgb, PALETTE } from './config.js';
import { buildBlackHoleStage, prebakeBlackHoleTransfer } from './black-hole-stage.js';
import { buildAlphaCentauriStage, prebakeAlphaCentauriStage } from './stage-alpha-cen.js';
import { buildScaleGiantsStage, prebakeScaleGiantsStage } from './stage-scale-giants.js';
import { STAR_SYSTEM_STAGES } from './stage-star-systems.js';
import { DUST_EVENT_STAGES } from './stage-dust-events.js';
import {
  makeStarAsset,
  applyCanonicalSun,
  getGlobalStarFilter,
  makeMassTransferStream,
  makeShockShell,
  makeRingedCompanion,
  estimateStarPhysics,
  hashString,
  SHINE
} from './star-assets.js';
import { sunTurnTowards, SUN_SPIN } from './sun-maps.js';
import { proveSun } from './sun-corona.js';
import { proveCauses } from './proof-causes.js';
import { gasAddsLight, passesInFront } from './star-facts.js';
import { OWN, drawn } from './proof-sources.js';
import { followShift } from './pixel-shift.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const WORLD_UP = new T.Vector3(0, 1, 0);
const TMP_QUAT = new T.Quaternion();

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
const smootherstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const damp = (cur, tgt, lambda, dt) => lerp(cur, tgt, 1 - Math.exp(-lambda * dt));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Convert sRGB-ish [r, g, b] from bpRpToRgb() into a linear-space Three.js Color. */
function bpRpToLinear(bpRp, out = new T.Color()) {
  const [r, g, b] = bpRpToRgb(bpRp);
  return out.setRGB(r, g, b, T.SRGBColorSpace);
}

/** Derive physically cohesive hot/mid/cool/rim linear HDR palette from Gaia BP-RP (and optional audited hex). */
function starPaletteFromBpRp(bpRp, { tintHex = null, blueBias = 0 } = {}) {
  const c = Number.isFinite(bpRp) ? bpRp : 0.85;
  const mid = tintHex ? new T.Color(tintHex) : bpRpToLinear(c);
  if (blueBias > 0) {
    mid.lerp(new T.Color(0.68, 0.86, 1.12), blueBias);
  }
  const hot = mid.clone().lerp(new T.Color(1.06, 1.05, 1.03), c > 1.8 ? 0.56 : 0.42);
  const coolShift = c > 1.8 ? new T.Color(0.24, 0.048, 0.014)
    : c > 1.0 ? new T.Color(0.36, 0.14, 0.038)
    : c > 0.58 ? new T.Color(0.46, 0.30, 0.16)
    : new T.Color(0.34, 0.44, 0.62);
  const cool = mid.clone().multiplyScalar(0.36).lerp(coolShift, 0.52);
  const rimShift = c > 1.8 ? new T.Color(1.0, 0.34, 0.10)
    : c > 1.0 ? new T.Color(1.0, 0.52, 0.18)
    : c > 0.58 ? new T.Color(1.0, 0.72, 0.38)
    : new T.Color(0.62, 0.82, 1.12);
  const rim = mid.clone().lerp(rimShift, 0.58);
  const corona = mid.clone().lerp(rim, 0.30);
  return { hot, mid, cool, rim, corona };
}

/** Exact inverse of Paczynski amplification A(u) = (u^2 + 2) / (u * sqrt(u^2 + 4)). */
function paczynskiU0ForPeak(peakAmp) {
  const A = Math.max(1.005, peakAmp);
  const x = (2 * A) / Math.sqrt(A * A - 1);
  return Math.sqrt(Math.max(1e-6, x - 2));
}

function paczynskiAmp(u) {
  const u2 = u * u;
  return (u2 + 2) / (u * Math.sqrt(u2 + 4));
}

// Generic illustrative stage defaults (no real star IDs; used solely as synthetic fallback geometry).
const STAGE_DEFAULTS = {
  disk:      { stageType: 'dust-disk',          bp_rp: 1.85,  g: 0.25, bp: 0.30, rp: 0.20, tint: '#FF9852' },
  plateau:   { stageType: 'plateau-eclipse',    bp_rp: 0.93,  g: 0.16, bp: 0.19, rp: 0.13, tint: '#FFD28A', compTint: '#BFD8FF' },
  wd:        { stageType: 'white-dwarf-debris', bp_rp: 0.20,  g: 0.04, bp: 0.04, rp: 0.04, abs_g: 12.2, tint: '#E8F2FF' },
  be:        { stageType: 'be-star-envelope',   bp_rp: 0.15,  g: 0.14, bp: 0.16, rp: 0.11, tint: '#DCE8FF' },
  micro:     { stageType: 'microlensing',       bp_rp: 1.35,  peak: 1.85, tint: '#FFC278' },
  binary:    { stageType: 'eclipsing-binary',   bp_rp: 0.85,  g: 0.12, bp: 0.12, rp: 0.12, tint: '#FFF0D4' },
  exoplanet: { stageType: 'exoplanet-transit',  bp_rp: 0.68,  g: 0.02, bp: 0.02, rp: 0.02, tint: '#FFF6E8' },
  artefact:  { stageType: 'artefact-epsl',      bp_rp: 0.78,  g: 0.04, bp: 0.03, rp: 0.00, tint: '#FFF2D9' }
};

/** Systems of several stars and events in the dust. Each brings its own picture, dip and words. */
const MORE_STAGES = { ...STAR_SYSTEM_STAGES, ...DUST_EVENT_STAGES };

const STAGE_FALLBACK = {
  ...Object.fromEntries(Object.entries(MORE_STAGES).map(([key, more]) => [key, { ...more.fallback, stageType: key }])),
  'dust-disk':            STAGE_DEFAULTS.disk,
  'dust-cloud':           { stageType: 'dust-cloud', bp_rp: 1.15, g: 0.10, bp: 0.13, rp: 0.07, tint: '#FFD096' },
  'plateau-eclipse':      STAGE_DEFAULTS.plateau,
  'white-dwarf-debris':   STAGE_DEFAULTS.wd,
  'be-star-envelope':     STAGE_DEFAULTS.be,
  'brightening-outburst': { stageType: 'brightening-outburst', bp_rp: 0.25, g: -0.37, bp: -0.28, rp: -0.45, peak: 1.37, tint: '#DCE8FF' },
  'microlensing':         STAGE_DEFAULTS.micro,
  'eclipsing-binary':     STAGE_DEFAULTS.binary,
  'exoplanet-transit':    STAGE_DEFAULTS.exoplanet,
  'artefact-epsl':        STAGE_DEFAULTS.artefact,
  'starspot-rotation':    { stageType: 'starspot-rotation', bp_rp: 1.38, g: 0.18, bp: 0.21, rp: 0.14, tint: '#FFA85C' },
  'pulsating-star':       { stageType: 'pulsating-star', bp_rp: 0.95, g: 0.32, bp: 0.40, rp: 0.24, tint: '#FFD08A' },
  'flare-star':           { stageType: 'flare-star', bp_rp: 1.95, g: -0.65, bp: -0.95, rp: -0.35, peak: 1.85, tint: '#FF7048' },
  'ringed-companion':     { stageType: 'ringed-companion', bp_rp: 1.05, g: 0.45, bp: 0.46, rp: 0.44, tint: '#FFD294' },
  'solar-home':             { stageType: 'solar-home', bp_rp: 0.82, g: 0.0, tint: '#FFF2CC' },
  'triple-star':            { stageType: 'triple-star', bp_rp: 0.80, g: 0.0, tint: '#FFF2CC' },
  'scale-giants':           { stageType: 'scale-giants', bp_rp: 1.00, g: 0.0, tint: '#FFE2B8' },
  'black-hole':             { stageType: 'black-hole', bp_rp: 0.7, g: 0.0, tint: '#FFE2B8' },
  'single-dip':             { stageType: 'single-dip', bp_rp: 1.0, g: 0.14, bp: 0.16, rp: 0.12, tint: '#FFE0B0' },
  'repeated-dips':          { stageType: 'repeated-dips', bp_rp: 1.0, g: 0.18, bp: 0.19, rp: 0.17, tint: '#FFE0B0' },
  'box-dip':                { stageType: 'box-dip', bp_rp: 0.9, g: 0.16, bp: 0.24, rp: 0.10, tint: '#FFE6BE' },
  'complex-dips':           { stageType: 'complex-dips', bp_rp: 1.15, g: 0.22, bp: 0.26, rp: 0.18, tint: '#FFD49B' },
  'long-fade':              { stageType: 'long-fade', bp_rp: 1.1, g: 0.14, bp: 0.18, rp: 0.11, tint: '#FFD9A4' },
  'brightening':            { stageType: 'brightening', bp_rp: 0.65, g: -0.25, bp: -0.28, rp: -0.22, peak: 1.25, tint: '#E8F0FF' },
  'instrument-artefact':    STAGE_DEFAULTS.artefact,
  'known-eclipsing-binary': STAGE_DEFAULTS.binary,
  'known-planet-candidate': STAGE_DEFAULTS.exoplanet,
  'known-emission-star':    STAGE_DEFAULTS.be
};

const STAGE_TYPES = Object.keys(STAGE_FALLBACK);

function resolveCase(caseObj) {
  const id = caseObj?.id || '';
  const rawType = caseObj?.stageType || 'dust-disk';
  const stageType = STAGE_FALLBACK[rawType] ? rawType : 'dust-disk';
  const ref = STAGE_FALLBACK[stageType];

  const bp_rp = Number.isFinite(caseObj?.bp_rp) ? caseObj.bp_rp : ref.bp_rp;
  const pickDepth = (val, fallback) =>
    Number.isFinite(val) ? clamp(Math.abs(val), 0, 0.995) : (fallback ?? 0.1);

  let peak = ref.peak ?? 1.85;
  if (stageType === 'microlensing' || stageType === 'brightening-outburst' || stageType === 'flare-star' || stageType === 'brightening' || gasAddsLight({ stageType, event_sign: caseObj?.event_sign })) {
    if (Number.isFinite(caseObj?.markedPeak) && caseObj.markedPeak > 0.01) {
      peak = 1 + caseObj.markedPeak;
    } else if (Number.isFinite(caseObj?.peakFactor) && caseObj.peakFactor > 1.01) {
      peak = caseObj.peakFactor;
    } else if (Number.isFinite(caseObj?.peak_amp) && caseObj.peak_amp > 1.01) {
      peak = caseObj.peak_amp;
    } else if (Number.isFinite(caseObj?.peak_flux) && caseObj.peak_flux > 1.01) {
      peak = caseObj.peak_flux;
    } else if (Number.isFinite(caseObj?.g_depth) && Math.abs(caseObj.g_depth) > 0.01) {
      peak = 1 + Math.abs(caseObj.g_depth);
    }
  }

  // Derive bpDepth / rpDepth proportionally from gDepth + colour_badge when explicit columns are absent
  // (avoids falling back to a synthetic deep dip on a 3% candidate!).
  const gDepth = pickDepth(
    (Number.isFinite(caseObj?.markedDepth) && caseObj.markedDepth > 0) ? caseObj.markedDepth : caseObj?.g_depth,
    ref.g
  );
  const cb = String(caseObj?.colour_badge || '').toLowerCase();
  const [bpMul, rpMul] = cb === 'strongly-reddened' ? [1.45, 0.58]
    : cb === 'reddened' ? [1.22, 0.80]
    : cb === 'bluer-when-fainter' ? [0.78, 1.24]
    : [1.0, 1.0];
  const bpDepth = Number.isFinite(caseObj?.bp_depth) ? pickDepth(caseObj.bp_depth, ref.bp) : clamp(gDepth * bpMul, 0, 0.995);
  const rpDepth = Number.isFinite(caseObj?.rp_depth) ? pickDepth(caseObj.rp_depth, ref.rp) : clamp(gDepth * rpMul, 0, 0.995);

  return {
    id,
    stageType,
    bp_rp,
    tint: caseObj?.starHex || (Number.isFinite(caseObj?.bp_rp) ? null : ref.tint),
    compTint: caseObj?.companionHex || ref.compTint || null,
    gDepth,
    bpDepth,
    rpDepth,
    peak,
    u0: paczynskiU0ForPeak(peak),
    abs_g: (caseObj?.distUncertain || (caseObj && 'abs_g' in caseObj && caseObj.abs_g == null))
      ? null
      : (Number.isFinite(caseObj?.abs_g) ? caseObj.abs_g : (!id ? (ref.abs_g ?? null) : null)),
    event_sign: caseObj?.event_sign ?? ((stageType === 'microlensing' || stageType === 'brightening-outburst' || stageType === 'flare-star' || stageType === 'brightening') ? '+' : '-'),
    raw: caseObj || null
  };
}

// ---------------------------------------------------------------------------
// Shared normalized phase envelopes -> exact flux sync between 3D & light curve
// ---------------------------------------------------------------------------

function dustDiskEnvelope(p) {
  const d = p - 0.5;
  const core = Math.exp(-(d * d) / (2 * 0.125 * 0.125));
  const shoulderL = 0.24 * Math.exp(-((p - 0.34) ** 2) / (2 * 0.055 * 0.055));
  const shoulderR = 0.19 * Math.exp(-((p - 0.65) ** 2) / (2 * 0.062 * 0.062));
  const clump = 0.065 * Math.sin((p - 0.5) * 34) * Math.exp(-(d * d) / (2 * 0.095 * 0.095));
  const win = smootherstep(0.06, 0.22, p) * smootherstep(0.94, 0.78, p);
  // Normalize against exact peak at p = 0.5 so flux_min == 1 - depth cleanly.
  const peakRef = 1.0 + 0.24 * Math.exp(-(0.16 ** 2) / (2 * 0.055 ** 2))
    + 0.19 * Math.exp(-(0.15 ** 2) / (2 * 0.062 ** 2));
  return clamp(((core + shoulderL + shoulderR + clump) / peakRef) * win, 0, 1);
}

function plateauEnvelope(p) {
  if (p <= 0.25) return 0;
  if (p < 0.55) {
    const u = (p - 0.25) / 0.30;
    return u * u * u * (u * (u * 6 - 15) + 10);
  }
  // Flat long plateau hovering around 0.992..1.000 (example ~84.4%..84.6%).
  const v = (p - 0.55) / 0.45;
  return 0.994 + 0.006 * Math.cos(v * Math.PI * 2.6);
}

function whiteDwarfEnvelope(p) {
  // Asymmetric disintegrating-planetesimal transit: sharp ingress, wispy trailing tail.
  let e = 0;
  if (p < 0.49) {
    const u = (0.49 - p) / 0.058;
    e = Math.exp(-u * u * 1.15);
  } else {
    const u = (p - 0.49) / 0.125;
    e = Math.exp(-Math.pow(u, 1.32));
  }
  // Subtle trailing dust fragment sub-dip.
  const sub = 0.17 * Math.exp(-((p - 0.635) ** 2) / (2 * 0.024 * 0.024));
  const win = smoothstep(0.28, 0.38, p) * smoothstep(0.88, 0.76, p);
  return clamp((e + sub) * win, 0, 1);
}

function beStarEnvelope(p) {
  if (p <= 0.22) return 0;
  if (p <= 0.32) return smootherstep(0.22, 0.32, p);
  // Slow >700-day recovery as the erupted equatorial dust ring expands and clears.
  const u = (p - 0.32) / 0.68;
  const k = 3.25;
  const decay = (Math.exp(-k * u) - Math.exp(-k)) / (1 - Math.exp(-k));
  return clamp(decay * (1 - 0.04 * u) + 0.04 * decay * (1 - u), 0, 1);
}

function eclipsingBinaryEnvelope(p) {
  // Sharp limb-darkened flat-bottomed primary eclipse centered at 0.50.
  const dp = Math.abs(p - 0.50);
  let prim = 0;
  if (dp < 0.085) {
    const edge = 1 - smootherstep(0.036, 0.085, dp);
    const ld = 0.955 + 0.045 * clamp(1 - (dp / 0.042) ** 2, 0, 1);
    prim = edge * ld;
  }
  // Faint secondary eclipse grazes at 0.15 and 0.85.
  const ds1 = Math.abs(p - 0.15);
  const ds2 = Math.abs(p - 0.85);
  const sec = 0.22 * (1 - smootherstep(0.014, 0.056, Math.min(ds1, ds2)));
  return clamp(Math.max(prim, sec), 0, 1);
}

function exoplanetEnvelope(p) {
  // Mandel-Agol style U-bottomed transit across 0.25..0.75.
  const dp = Math.abs(p - 0.50);
  if (dp >= 0.25) return 0;
  const ingress = 1 - smootherstep(0.19, 0.25, dp);
  const b = clamp(dp / 0.215, 0, 1);
  const mu = Math.sqrt(Math.max(0, 1 - b * b));
  // Subtle solar quadratic limb darkening bottom.
  const ld = 0.86 + 0.14 * (mu * (1.28 - 0.28 * mu));
  return clamp(ingress * ld, 0, 1);
}

function artefactEnvelope(p) {
  if (p <= 0.38 || p >= 0.62) return 0;
  const u = (p - 0.38) / 0.24;
  const d = (p - 0.50) / 0.042;
  const main = Math.exp(-d * d);
  const twin = 0.28 * Math.exp(-((p - 0.548) ** 2) / (2 * 0.018 * 0.018));
  const win = smoothstep(0, 0.18, u) * smoothstep(1, 0.82, u);
  return clamp((main + twin) * win, 0, 1);
}

// Single-slot memo: the HUD light curve calls computeFluxAt ~333x per frame for the same case
// (3 bands x 111 samples), and resolveCase allocated a fresh object + closure each time (~3.8 MB/s
// of garbage in the aCen / Giants stages). Keyed on object identity plus every field resolveCase
// reads, so a mutated or overridden case can never return a stale result.
const RC_KEYS = ['id', 'stageType', 'bp_rp', 'markedPeak', 'peakFactor', 'peak_amp', 'peak_flux', 'g_depth', 'markedDepth',
  'colour_badge', 'bp_depth', 'rp_depth', 'starHex', 'companionHex', 'distUncertain', 'abs_g', 'event_sign'];
const _rcMemo = { obj: null, vals: new Array(RC_KEYS.length), hasAbsG: false, rc: null };
function resolveCaseMemo(caseObj) {
  if (!caseObj || typeof caseObj !== 'object') return resolveCase(caseObj);
  const m = _rcMemo;
  let hit = m.obj === caseObj && m.hasAbsG === ('abs_g' in caseObj);
  for (let i = 0; i < RC_KEYS.length && hit; i++) {
    if (!Object.is(caseObj[RC_KEYS[i]], m.vals[i])) hit = false;
  }
  if (hit) return m.rc;
  m.obj = caseObj;
  m.hasAbsG = 'abs_g' in caseObj;
  for (let i = 0; i < RC_KEYS.length; i++) m.vals[i] = caseObj[RC_KEYS[i]];
  m.rc = resolveCase(caseObj);
  return m.rc;
}

function computeFluxAt(phase, caseObj) {
  const p = Number.isFinite(phase) ? clamp(phase, 0, 1) : 0.5;
  const rc = resolveCaseMemo(caseObj);

  if (rc.stageType === 'microlensing') {
    const tau = (p - 0.5) * 5.8;
    const u = Math.hypot(tau, rc.u0);
    const amp = paczynskiAmp(u);
    const edge = smoothstep(0.0, 0.07, p) * smoothstep(1.0, 0.93, p);
    const f = 1 + (amp - 1) * edge;
    return { g: f, bp: f, rp: f };
  }

  const gas = gasAddsLight(rc);
  if (gas || rc.stageType === 'brightening-outburst' || rc.stageType === 'flare-star' || rc.stageType === 'brightening') {
    const isTriple = (rc.raw?.n_episodes ?? 0) >= 3;
    let env = 0;
    if (gas) {
      env = beStarEnvelope(p);
    } else if (isTriple) {
      env = Math.max(
        0.65 * Math.exp(-((p - 0.22) ** 2) / (2 * 0.045 * 0.045)),
        0.35 * Math.exp(-((p - 0.50) ** 2) / (2 * 0.042 * 0.042)),
        1.00 * Math.exp(-((p - 0.78) ** 2) / (2 * 0.052 * 0.052))
      );
    } else if (rc.stageType === 'flare-star') {
      // Classic FRED (Fast Rise, Exponential Decay) stellar magnetic superflare!
      env = p < 0.42
        ? smoothstep(0.37, 0.42, p)
        : Math.exp(-((p - 0.42) / 0.16));
    } else {
      env = p < 0.30
        ? smoothstep(0.18, 0.30, p)
        : Math.exp(-((p - 0.30) / 0.22));
    }
    const edge = smoothstep(0.0, 0.05, p) * smoothstep(1.0, 0.95, p);
    const amp = Math.max(0.015, rc.peak - 1);
    const e = clamp(env * edge, 0, 1);
    const cb = String(rc.raw?.colour_badge || '').toLowerCase();
    const isBluer = rc.stageType === 'flare-star' || cb === 'bluer-when-brighter';
    const bpW = isBluer ? 1.28 : (cb === 'achromatic' ? 1.0 : 0.78);
    const rpW = isBluer ? 0.72 : (cb === 'achromatic' ? 1.0 : 1.18);
    return { g: 1 + amp * e, bp: 1 + amp * bpW * e, rp: 1 + amp * rpW * e };
  }

  if (rc.stageType === 'pulsating-star') {
    // Classic asymmetric sawtooth-like Cepheid / Mira pulsation curve (steep rise, gentler fall).
    const cyc = ((p - 0.18) % 1 + 1) % 1;
    const wave = cyc < 0.32 ? Math.sin((cyc / 0.32) * Math.PI * 0.5) : Math.cos(((cyc - 0.32) / 0.68) * Math.PI * 0.5);
    const amp = clamp(rc.gDepth || 0.32, 0.08, 0.85);
    const f = 1 + (wave - 0.45) * amp;
    return { g: f, bp: 1 + (wave - 0.45) * amp * 1.28, rp: 1 + (wave - 0.45) * amp * 0.76 };
  }

  let env = 0;
  switch (rc.stageType) {
    case 'dust-disk':          env = dustDiskEnvelope(p); break;
    case 'ringed-companion':   env = dustDiskEnvelope(p); break;
    case 'dust-cloud':         env = dustDiskEnvelope(p); break;
    case 'starspot-rotation':  env = 0.5 + 0.5 * Math.cos((p - 0.5) * Math.PI * 2); break;
    case 'plateau-eclipse':    env = plateauEnvelope(p); break;
    case 'white-dwarf-debris': env = whiteDwarfEnvelope(p); break;
    case 'be-star-envelope':   env = beStarEnvelope(p); break;
    case 'eclipsing-binary':   env = eclipsingBinaryEnvelope(p); break;
    case 'exoplanet-transit':  env = exoplanetEnvelope(p); break;
    case 'artefact-epsl':
    case 'instrument-artefact':    env = artefactEnvelope(p); break;
    case 'known-eclipsing-binary': env = eclipsingBinaryEnvelope(p); break;
    case 'known-planet-candidate': env = exoplanetEnvelope(p); break;
    case 'known-emission-star':    env = beStarEnvelope(p); break;
    case 'single-dip':
    case 'repeated-dips':          env = eclipsingBinaryEnvelope(p); break;
    case 'box-dip':
    case 'long-fade':              env = plateauEnvelope(p); break;
    case 'complex-dips':           env = dustDiskEnvelope(p); break;
    default:                       env = MORE_STAGES[rc.stageType]?.envelope(p) ?? 0;
  }

  return {
    g: 1 - rc.gDepth * env,
    bp: 1 - rc.bpDepth * env,
    rp: 1 - rc.rpDepth * env
  };
}

// ---------------------------------------------------------------------------
// Shared GLSL procedural noise (3D Simplex + fBM) - WebGL2 / Three.js r187 safe
// ---------------------------------------------------------------------------

// Signed distances are valid on both sides of every glow or shadow.
// Multiplication keeps their square defined even for negative inputs.
const GLSL_GAUSSIAN = 'float gaussian(float x) { return exp(-x * x); }';
const GLSL_NOISE = /* glsl */ `
${GLSL_GAUSSIAN}
vec4 _mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 _mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 _perm(vec4 x) { return _mod289(((x * 34.0) + 1.0) * x); }
vec4 _tInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = _mod289(i);
  vec4 p = _perm(_perm(_perm(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = _tInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm3(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  s += a * snoise(p); p = p * 2.04 + vec3(13.1, -7.4, 5.7); a *= 0.5;
  s += a * snoise(p); p = p * 2.03 + vec3(-9.2, 11.3, -4.8); a *= 0.5;
  s += a * snoise(p);
  return s;
}

float fbm4(vec3 p) {
  float s = fbm3(p);
  s += 0.0625 * snoise(p * 8.17 + vec3(21.4, 3.9, -17.2));
  return s;
}

float fbm5(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  s += a * snoise(p); p = p * 2.05 + vec3(13.1, -7.4, 5.7); a *= 0.5;
  s += a * snoise(p); p = p * 2.03 + vec3(-9.2, 11.3, -4.8); a *= 0.5;
  s += a * snoise(p); p = p * 2.02 + vec3(6.8, -14.1, 12.3); a *= 0.5;
  s += a * snoise(p); p = p * 2.01 + vec3(-16.5, 4.2, -9.9); a *= 0.5;
  s += a * snoise(p);
  return s;
}
`;

// ---------------------------------------------------------------------------
// Shared Resource Tracker & Visual Helpers
// ---------------------------------------------------------------------------

// Align a crossing with the original sightline, including the offset for the
// reading panel. Dragging the camera must leave the orbit fixed in space.
const localSightline = new T.Vector3();
function orientCrossing(frame, orbit, roll = 0, inclination = 0) {
  if (!orbit?.canonDir) return;
  frame.parent.getWorldQuaternion(TMP_QUAT).invert();
  const d = localSightline.copy(orbit.canonDir).applyQuaternion(TMP_QUAT);
  frame.rotation.set(-Math.asin(clamp(d.y, -1, 1)), Math.atan2(d.x, d.z), roll, 'YXZ');
  if (inclination) frame.rotateX(inclination);
}

// Project two spherical bounds from the current eye. Depth testing resolves
// the solid surfaces. Angular contacts give a smooth weight for diffuse light
// and guides only. These display quantities never enter the photometry.
/** How wide the second star is against the first, from the words of a report. 0 without two real sizes. */
function toldRatio(scene) {
  const [first, second] = scene?.radii || [];
  return [first, second].every(size => Number.isFinite(size) && size > 0) ? second / first : 0;
}

function makeDiscPair() {
  const a = new T.Vector3(), b = new T.Vector3(), eye = new T.Vector3();
  const rayA = new T.Vector3(), rayB = new T.Vector3();
  return {
    a, b, eye, da: 0, db: 0, front: true, overlap: 0,
    sample(camera, host, companion, radiusA, radiusB) {
      host.getWorldPosition(a);
      companion.getWorldPosition(b);
      if (camera) eye.setFromMatrixPosition(camera.matrixWorld);
      else eye.set(0, 0, 10);
      this.da = Math.max(1e-6, rayA.subVectors(a, eye).length());
      this.db = Math.max(1e-6, rayB.subVectors(b, eye).length());
      this.front = this.db < this.da;
      const ra = Math.asin(Math.min(1, radiusA / this.da));
      const rb = Math.asin(Math.min(1, radiusB / this.db));
      const gap = rayA.angleTo(rayB);
      this.overlap = 1 - smoothstep(Math.abs(ra - rb), ra + rb, gap);
    }
  };
}

// Dust can redden the star only along a sightline through the cloud. Use
// neutral attenuation if either colour channel was missing at this epoch.
// redden: 0 to 1, for a hot star behind dust that a report names. Dust takes the blue first, so the star turns white and not a deeper blue.
// It only ever takes light: no channel may rise above the star without dust.
function transmitDust(star, flux, coverage, mode, redden = 0) {
  const be = mode === 'be-star-envelope';
  const cloud = mode === 'dust-cloud';
  const colour = Number.isFinite(flux.rp) && Number.isFinite(flux.bp);
  const g = Math.pow(clamp(flux.g, be ? 0.60 : cloud ? 0.42 : 0.30, 1), be ? 0.26 : 0.28);
  const r = colour ? Math.pow(clamp(flux.rp, be ? 0.65 : cloud ? 0.45 : 0.35, 1), be ? 0.22 : 0.24) : g;
  const b = colour ? Math.pow(clamp(flux.bp, be ? 0.50 : cloud ? 0.38 : 0.28, 1), be ? 0.34 : 0.38) : g;
  star.bodyMat.uniforms.uTransmitTint.value.setRGB(
    lerp(1, r, coverage), lerp(1, g * (1 - 0.18 * redden), coverage), lerp(1, b * (1 - 0.45 * redden), coverage));
  if (!be) star.coronaMat.uniforms.uTransmitTint.value.setRGB(
    lerp(1, r, coverage), lerp(1, colour ? g * 0.94 : g, coverage), lerp(1, colour ? b * 0.88 : b, coverage));
}

function makeSpotArray(seed, count = 6, custom = null) {
  const arr = [];
  const rnd = mulberry32(seed);
  for (let i = 0; i < 6; i++) {
    if (custom && custom[i]) {
      const [latDeg, lonDeg, rad] = custom[i];
      const lat = latDeg * DEG;
      const lon = lonDeg * DEG;
      const cl = Math.cos(lat);
      arr.push(new T.Vector4(cl * Math.sin(lon), Math.sin(lat), cl * Math.cos(lon), rad));
    } else if (i < count) {
      const lat = (rnd() * 0.72 - 0.36);
      const lon = rnd() * TAU;
      const cl = Math.cos(lat);
      arr.push(new T.Vector4(cl * Math.sin(lon), Math.sin(lat), cl * Math.cos(lon), 0.11 + rnd() * 0.13));
    } else {
      arr.push(new T.Vector4(0, 1, 0, 0.0));
    }
  }
  return arr;
}

/** Build a crisp hairline circular/elliptical orbit or reticle ring (solid or dashed). */
function makeOrbitRing(rx, rz, {
  segments = 192,
  color = PALETTE.ivory,
  opacity = 0.14,
  dashed = false,
  dashCount = 48,
  dashDuty = 0.45,
  renderOrder = 2,
  isReticle = false,
  allowArc = false,
  name = 'Orbit Ring',
  track
} = {}) {
  const count = allowArc ? segments + 1 : segments;
  const pos = new Float32Array(count * 3);
  const arc = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const f = i / segments;
    const a = f * TAU;
    pos[i * 3] = Math.cos(a) * rx;
    pos[i * 3 + 1] = 0;
    pos[i * 3 + 2] = Math.sin(a) * rz;
    arc[i] = f;
  }
  const geo = track(new T.BufferGeometry());
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('aArc', new T.BufferAttribute(arc, 1));

  const mat = track(new T.ShaderMaterial({
    name,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new T.Color(color) },
      uOpacity: { value: opacity },
      uDashed: { value: dashed ? 1.0 : 0.0 },
      uDashCount: { value: dashCount },
      uDashDuty: { value: dashDuty }
    },
    vertexShader: /* glsl */ `
      attribute float aArc;
      varying float vArc;
      void main() {
        vArc = aArc;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uDashed;
      uniform float uDashCount;
      uniform float uDashDuty;
      varying float vArc;
      void main() {
        float m = 1.0;
        if (uDashed > 0.5) {
          float phase = fract(vArc * uDashCount);
          m = smoothstep(0.0, 0.06, phase) * (1.0 - smoothstep(uDashDuty - 0.06, uDashDuty, phase));
          if (m < 0.02) discard;
        }
        gl_FragColor = vec4(uColor, clamp(uOpacity * m, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const line = allowArc ? new T.Line(geo, mat) : new T.LineLoop(geo, mat);
  line.name = name;
  line.renderOrder = renderOrder;
  if (!isReticle) {
    line.userData.isOrbitGuide = true;
    line.userData.baseOpacity = opacity;
    line.visible = false;
    mat.uniforms.uOpacity.value = 0;
  }
  return line;
}

/** Sculpt a jagged, cratered silicate planetesimal fragment for white-dwarf debris. */
function makeRockGeometry(detail, seed, craters, track) {
  const rnd = mulberry32(seed);
  const geo = track(new T.IcosahedronGeometry(1, detail));
  const pits = [];
  for (let k = 0; k < craters; k++) {
    const a = rnd() * TAU;
    const u = rnd() * 2 - 1;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    pits.push([s * Math.cos(a), u, s * Math.sin(a), 0.22 + rnd() * 0.28, 0.06 + rnd() * 0.11]);
  }
  const p = geo.getAttribute('position');
  const ph1 = rnd() * TAU, ph2 = rnd() * TAU, ph3 = rnd() * TAU;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    const nx = x / l, ny = y / l, nz = z / l;
    let r = 0.92
      + 0.19 * Math.sin(2.5 * nx + 1.8 * ny - 2.3 * nz + ph1)
      + 0.12 * Math.cos(5.1 * nz - 3.9 * ny + 2.7 * nx + ph2)
      + 0.075 * (1 - Math.abs(Math.sin(8.9 * nx + 7.4 * ny - 7.8 * nz + ph3)))
      + 0.032 * Math.cos(17.0 * nx - 13.5 * nz + 10.2 * ny);
    for (let k = 0; k < pits.length; k++) {
      const [cx, cy, cz, cr, cd] = pits[k];
      const d = Math.acos(clamp(nx * cx + ny * cy + nz * cz, -1, 1));
      if (d < cr * 1.35) {
        const q = d / cr;
        if (q < 1) r -= cd * (1 - q * q);
        else r += cd * 0.30 * Math.sin(((q - 1) / 0.35) * Math.PI);
      }
    }
    p.setXYZ(i, nx * r * 1.32, ny * r * 0.86, nz * r * 0.96);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Crisp tiny transparent label texture for the Gaia EPSL reticle (G / BP / RP). */
function makeLabelTexture(text, colorHex, track) {
  if (typeof document === 'undefined') {
    const dt = track(new T.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1));
    dt.needsUpdate = true;
    return dt;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 224;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 224, 64);
  ctx.font = '600 28px "Inter", "Segoe UI", system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  const rx = Math.max(4, 214 - tw - 14), rw = 224 - rx - 2;
  ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(rx, 10, rw, 44, 12) : ctx.rect(rx, 10, rw, 44);
  ctx.fill();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colorHex;
  ctx.fillText(text, 212, 33);
  const tex = track(new T.CanvasTexture(canvas));
  tex.colorSpace = T.SRGBColorSpace;
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Photorealistic custom GLSL star helper:
 * - Domain-warped 3D simplex fBM convection granulation + intergranular lanes
 * - Active dark starspots with feathered penumbrae & bright facular haloes
 * - Optional von Zeipel gravity darkening for rapidly rotating oblate stars
 * - Wavelength-dependent quadratic limb darkening & turbulent chromospheric rim
 * - Inner volumetric chromosphere BackSide shell + silky radial corona billboard
 * - Optional restrained 4-point Hubble/JWST diffraction glint
 */
function makeStarMesh(opts = {}) {
  return makeStarAsset({
    radius: opts.radius ?? 1.0,
    bpRp: opts.bpRp ?? 0.85,
    absG: opts.absG ?? null,
    archetype: opts.archetype ?? null,
    lean: !!opts.lean,
    name: opts.name || 'Star',
    customSpots: opts.customSpots ?? null,
    seed: opts.seed ?? 17,
    oblateXZ: opts.forceOblate ? opts.oblateXZ : null,
    oblateY: opts.forceOblate ? opts.oblateY : null,
    gravityDark: opts.forceOblate ? opts.gravityDark : null,
    diffraction: opts.diffraction ?? null,
    starOrder: opts.starOrder ?? 2,
    coronaOrder: opts.coronaOrder ?? 3,
    track: opts.track
  });
}

/** What the stages in files of their own share with the ones here. */
const STAGE_KIT = { T, makeStarMesh, makeOrbitRing, makeDiscPair, makeRockGeometry, makeAnnulusXZ, GLSL_NOISE, GLSL_GAUSSIAN, PALETTE, clamp, lerp, smoothstep, mulberry32, hashString };

/** Build a sparse, delicate 3D parallax starfield complementing the engine's Panorama sky. */
function makeParallaxStars(lean, track) {
  const count = lean ? 160 : 340;
  const rnd = mulberry32(40491);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const sz = new Float32Array(count);
  const ph = new Float32Array(count);
  const tmp = new T.Color();

  for (let i = 0; i < count; i++) {
    const a = rnd() * TAU;
    const u = rnd() * 2 - 1;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const r = 36 + rnd() * 54;
    pos[i * 3] = r * s * Math.cos(a);
    pos[i * 3 + 1] = r * u;
    pos[i * 3 + 2] = r * s * Math.sin(a);

    const bpRp = -0.15 + Math.pow(rnd(), 1.35) * 2.55;
    bpRpToLinear(bpRp, tmp);
    const lum = 0.28 + Math.pow(rnd(), 2.8) * 0.72;
    col[i * 3] = tmp.r * lum;
    col[i * 3 + 1] = tmp.g * lum;
    col[i * 3 + 2] = tmp.b * lum;

    sz[i] = 0.055 + Math.pow(rnd(), 3.2) * 0.14;
    ph[i] = rnd() * TAU;
  }

  const geo = track(new T.BufferGeometry());
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new T.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new T.BufferAttribute(sz, 1));
  geo.setAttribute('aPhase', new T.BufferAttribute(ph, 1));

  const mat = track(new T.ShaderMaterial({
    name: 'Hypothesis Parallax Stars',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uH: { value: 914 },
      uTime: { value: 0 },
      uAlpha: { value: 0.72 }
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      uniform float uH;
      uniform float uTime;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        vTwinkle = 0.86 + 0.14 * sin(uTime * 1.1 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = max(1.0, -mv.z);
        gl_PointSize = clamp(aSize * uH / d, 1.1, 3.4);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.8);
        gl_FragColor = vec4(vColor * 1.35, clamp(g * uAlpha * vTwinkle, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));

  const pts = new T.Points(geo, mat);
  pts.name = 'Parallax Background Stars';
  pts.userData.shows = () => ({ far: true, light: mat.uniforms.uAlpha.value, illustrated: 'background stars',
    proof: drawn('faint stars for depth', OWN, { back: true, stars: { made: true } }) });
  pts.renderOrder = -10;
  pts.frustumCulled = false;
  return { pts, mat };
}

/** Utility: create a polar annulus geometry lying in XZ with UVs (angleFrac, radialFrac). */
function makeAnnulusXZ(rIn, rOut, segTheta, segR, flareAmp = 0, track) {
  const geo = track(new T.BufferGeometry());
  const verts = (segTheta + 1) * (segR + 1);
  const pos = new Float32Array(verts * 3);
  const uv = new Float32Array(verts * 2);
  const idx = [];
  let vi = 0;
  for (let ir = 0; ir <= segR; ir++) {
    const v = ir / segR;
    const r = lerp(rIn, rOut, v);
    const warp = flareAmp * Math.pow(v, 1.6);
    for (let it = 0; it <= segTheta; it++) {
      const u = it / segTheta;
      const a = u * TAU;
      pos[vi * 3] = Math.cos(a) * r;
      pos[vi * 3 + 1] = warp * Math.sin(a * 2.0 + 0.6);
      pos[vi * 3 + 2] = Math.sin(a) * r;
      uv[vi * 2] = u;
      uv[vi * 2 + 1] = v;
      vi++;
    }
  }
  const stride = segTheta + 1;
  for (let ir = 0; ir < segR; ir++) {
    for (let it = 0; it < segTheta; it++) {
      const a = ir * stride + it;
      const b = a + stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ===========================================================================
// STAGE 1: dust-disk (dark, nearly edge-on slanted dust curtain - not a bright Saturn ring)
// ===========================================================================

/** Pick physically plausible Mie backlit scattering colour for dust from star colour & colour_badge. */
function dustScatterColor(rc, out = new T.Color()) {
  const cb = String(rc?.raw?.colour_badge || '').toLowerCase();
  const bp = Number.isFinite(rc?.bp_rp) ? rc.bp_rp : 1.0;
  // In front of a star dust lets red light through. A report that names dust means that, also at a hot star.
  if (cb === 'bluer-when-fainter' || (bp < 0.25 && !rc?.raw?.cause_en)) return out.setRGB(0.28, 0.54, 1.02);
  if (cb === 'achromatic') return out.setRGB(1.12, 0.96, 0.78);
  if (cb === 'strongly-reddened' || bp > 1.85) return out.setRGB(1.32, 0.30, 0.08);
  return out.setRGB(1.22, 0.48, 0.14);
}

function buildDustDiskStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: dust-disk';

  const star = makeStarMesh({
    radius: 1.06,
    bpRp: 0.45,
    tintHex: '#B8D4FF',
    lean,
    name: 'Dust-Curtain Host Star',
    coronaScale: 4.1,
    coronaIntensity: 0.64,
    coronaTight: 4.9,
    intensity: 1.66,
    granuleScale: 4.6,
    granuleContrast: 0.38,
    speed: 0.56,
    limbStrength: 1.04,
    spotActivity: 0.24,
    spotCount: 3,
    seed: 2691,
    track
  });
  group.add(star.root);

  // Nearly edge-on, strongly slanted diagonal sweeping dust curtain assembly.
  const crossing = new T.Group();
  group.add(crossing);
  const centre = { value: new T.Vector3() };
  const eyeLocal = new T.Vector3();
  const diskGroup = new T.Group();
  diskGroup.name = 'Slanted Dust Curtain Assembly';
  diskGroup.rotation.set(0.032, 0.0, -0.25);
  crossing.add(diskGroup);

  const ringGeo = makeAnnulusXZ(1.85, 7.6, lean ? 96 : 168, lean ? 10 : 18, 0.22, track);

  const makeRingMat = (halfSign, label) => track(new T.ShaderMaterial({
    name: `Dust Curtain Sheet ${label}`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uHalf: { value: halfSign },
      uArcAngle: { value: Math.PI * 0.5 },
      uCenter: centre,
      uStarCol: { value: bpRpToLinear(0.45) },
      uRIn: { value: 1.85 },
      uROut: { value: 7.6 },
      uDip: { value: 0 },
      uLitCol: { value: new T.Color(1.05, 0.44, 0.14) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalf;
      uniform float uArcAngle;
      uniform vec3 uCenter;
      uniform vec3 uStarCol;
      uniform float uRIn;
      uniform float uROut;
      uniform float uDip;
      uniform vec3 uLitCol;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      ${GLSL_NOISE}

      void main() {
        vec3 toCam = normalize(cameraPosition - uCenter);
        float side = dot(vWorldPos - uCenter, toCam);
        float splitW = smoothstep(-0.32, 0.32, side * uHalf);
        if (splitW < 0.004) discard;

        float rFrac = vUv.y;
        float r = mix(uRIn, uROut, rFrac);
        float ang = atan(vLocalPos.z, vLocalPos.x);
        float dAng = atan(sin(ang - uArcAngle), cos(ang - uArcAngle));

        // Strongly asymmetric passing dusty sheet (fades into space away from the curtain, never a 360 Saturn ring).
        float swirl = ang - uTime * (0.028 / sqrt(max(0.6, r))) + log(r) * 1.45;
        vec3 np = vec3(cos(swirl) * r * 0.72, r * 1.35, sin(swirl) * r * 0.72);
        float f1 = fbm4(np + vec3(0.0, uTime * 0.015, 0.0));
        float f2 = fbm3(np * 2.2 - vec3(uTime * 0.02, 1.7, -2.3));

        float radEnv = smoothstep(0.0, 0.14, rFrac) * (1.0 - smoothstep(0.46, 1.0, rFrac));
        float streaks = clamp(0.45 + 0.38 * f1 + 0.28 * f2 + 0.12 * sin(r * 7.5 + f1 * 4.8), 0.05, 1.25);

        float sweepMask = gaussian((dAng - f1 * 0.18) / 1.08) * 0.94
                        + gaussian((dAng + 1.25) / 1.15) * 0.24;
        float arcCore = gaussian(dAng / 0.54) * smoothstep(0.04, 0.28, rFrac) * (1.0 - smoothstep(0.54, 0.86, rFrac));

        // Optical depth follows the measured dip (an 8% dip must not read as an opaque curtain).
        float tau = (radEnv * sweepMask * streaks * 0.92 + arcCore * streaks * 1.55) * mix(0.32, 1.25, smoothstep(0.02, 0.30, uDip));
        float alpha = clamp(1.0 - exp(-tau * 1.35), 0.0, 0.90) * splitW;
        if (alpha < 0.008) discard;

        // Dark charcoal-umber absorbing dust with razor-thin backlit amber-copper forward scatter only where starlight grazes it.
        vec3 starToP = normalize(vWorldPos - uCenter);
        vec3 pToCam = normalize(cameraPosition - vWorldPos);
        float cosTheta = dot(starToP, pToCam);
        float fwd = pow(clamp(cosTheta * 0.5 + 0.5, 0.0, 1.0), 6.2);
        float graze = pow(max(cosTheta, 0.0), 10.0);
        float thinEdge = tau * exp(-tau * 1.05) * 2.5;

        vec3 darkCore = vec3(0.002, 0.002, 0.0025);
        vec3 dimDust = mix(vec3(0.006, 0.005, 0.005), uLitCol * 0.024, streaks) * (0.28 + 0.72 * (1.0 - rFrac));
        vec3 scatter = mix(uLitCol, uLitCol * 0.45, clamp(tau * 0.55, 0.0, 1.0));
        float innerKiss = exp(-rFrac * 10.5) * sweepMask * (0.18 + 0.38 * fwd);
        // Scattered starlight falls off with the inverse-square of the distance from the star.
        float illum = clamp(pow(uRIn * 1.2 / r, 2.0), 0.0, 1.0);

        vec3 col = mix(dimDust, darkCore, clamp(arcCore * 1.2 + tau * 0.55, 0.0, 0.97));
        col += mix(uLitCol * 0.42, uStarCol * 0.38, 0.45) * innerKiss * 0.36;
        col += scatter * thinEdge * pow(fwd, 1.55) * (0.48 + 0.58 * graze) * illum;
        col += uLitCol * 0.42 * exp(-tau * 1.75) * graze * 0.14 * illum;

        col = min(max(col, vec3(0.0)), vec3(1.65));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));

  const ringBackMat = makeRingMat(-1.0, 'Back');
  const ringFrontMat = makeRingMat(1.0, 'Front');
  const ringBack = new T.Mesh(ringGeo, ringBackMat);
  const ringFront = new T.Mesh(ringGeo, ringFrontMat);
  ringBack.renderOrder = 1;
  ringFront.renderOrder = 5;
  diskGroup.add(ringBack, ringFront);

  // Tall flared billowing dark foreground dust curtain wall (silhouetted directly across the star during the dip).
  const wallGeo = track(new T.CylinderGeometry(3.25, 3.55, 3.25, lean ? 72 : 128, 8, true));
  const wallOuterGeo = track(new T.CylinderGeometry(4.35, 4.65, 3.95, lean ? 60 : 96, 6, true));
  const makeWallMat = (halfSign, label, densityScale = 1.0, widthAng = 0.58, seedOff = 0.0) => track(new T.ShaderMaterial({
    name: `Dust Curtain Wall ${label}`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uHalf: { value: halfSign },
      uArcAngle: { value: Math.PI * 0.5 },
      uCenter: centre,
      uDip: { value: 0.2 },
      uDensity: { value: densityScale },
      uWidthAng: { value: widthAng },
      uSeed: { value: seedOff },
      uLitCol: { value: new T.Color(1.05, 0.44, 0.14) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalf;
      uniform float uArcAngle;
      uniform vec3 uCenter;
      uniform float uDip;
      uniform float uDensity;
      uniform float uWidthAng;
      uniform float uSeed;
      uniform vec3 uLitCol;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;

      ${GLSL_NOISE}

      void main() {
        vec3 toCam = normalize(cameraPosition - uCenter);
        float side = dot(vWorldPos - uCenter, toCam);
        float splitW = smoothstep(-0.30, 0.30, side * uHalf);
        if (splitW < 0.004) discard;

        float ang = atan(vLocalPos.z, vLocalPos.x);
        float dAng = atan(sin(ang - uArcAngle), cos(ang - uArcAngle));
        float vy = (vUv.y - 0.5) * 2.0;

        // Domain-warped wind-sheared vertical dark dust curtain filaments.
        vec3 baseP = vec3(cos(ang) * 2.4, vy * 2.5, sin(ang) * 2.4) + vec3(uTime * 0.022 + uSeed, -uTime * 0.012, uSeed * 0.6);
        float warp = fbm3(baseP * 0.9);
        float n1 = fbm4(baseP + vec3(warp * 0.65, warp * 0.35, -warp * 0.45));
        float n2 = snoise(baseP * 2.9 + vec3(4.2, -3.1, 1.9));

        float azEnv = gaussian(dAng / uWidthAng)
                    + 0.48 * gaussian((dAng - 0.38) / (uWidthAng * 0.62))
                    + 0.34 * gaussian((dAng + 0.52) / (uWidthAng * 0.72));
        // Slight asymmetric vertical veil: denser slightly below the centreline so the upper star rim peeks through softly.
        float vEnv = gaussian((vy + 0.10 - n1 * 0.32) / 0.50) * (1.0 - smoothstep(0.70, 1.0, abs(vy)));
        float wisps = clamp(0.42 + 0.64 * n1 + 0.28 * n2, 0.0, 1.35);
        // Beer-Lambert calibration: mean veil opacity ~2x the measured dip (legible, not a sandstorm);
        // the previous gain gave tau ~5 (alpha 0.92) even for an 8% dip.
        float aT = clamp(2.0 * uDip, 0.03, 0.88);
        float dipGain = -log(1.0 - aT) * 0.85;
        float tau = azEnv * vEnv * wisps * dipGain * uDensity * 1.68;
        // Softly feather the cylinder's left/right silhouette limb so no hard vertical edge ever appears.
        float cylNdv = abs(dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos)));
        float cylFade = smoothstep(0.08, 0.48, cylNdv);
        float alpha = clamp(1.0 - exp(-tau), 0.0, 0.92) * splitW * cylFade;
        if (alpha < 0.01) discard;

        vec3 starToP = normalize(vWorldPos - uCenter);
        vec3 pToCam = normalize(cameraPosition - vWorldPos);
        float cosTheta = dot(starToP, pToCam);
        float fwd = pow(clamp(cosTheta * 0.5 + 0.5, 0.0, 1.0), 10.5);
        float graze = pow(max(cosTheta, 0.0), 14.0);
        // Tight backlit rim confined strictly to the translucent outer wisps; dense core stays dark soot-umber.
        float rim = tau * exp(-tau * 1.95) * 2.4;

        vec3 col = mix(uLitCol * 0.014, vec3(0.002, 0.0018, 0.002), clamp(tau * 0.82, 0.0, 1.0));
        col += uLitCol * rim * (0.20 + 1.05 * fwd) * (0.48 + 0.82 * graze);
        col += uLitCol * 0.35 * exp(-tau * 1.85) * graze * 0.14;

        gl_FragColor = vec4(min(col, vec3(1.85)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const wallBackMat = makeWallMat(-1.0, 'Back', 0.85, 0.62, 0.0);
  const wallFrontMat = makeWallMat(1.0, 'Front', 1.05, 0.62, 0.0);
  const wallOuterMat = makeWallMat(1.0, 'Outer', 0.62, 0.78, 7.4);
  const wallBack = new T.Mesh(wallGeo, wallBackMat);
  const wallFront = new T.Mesh(wallGeo, wallFrontMat);
  const wallOuter = new T.Mesh(wallOuterGeo, wallOuterMat);
  wallBack.renderOrder = 1;
  wallFront.renderOrder = 6;
  wallOuter.renderOrder = 7;
  wallOuter.rotation.set(0.04, 0.12, 0.06);
  diskGroup.add(wallBack, wallFront, wallOuter);

  // Sparse stray backlit dust specks drifting loosely with the curtain.
  const moteCount = lean ? 260 : 540;
  const rnd = mulberry32(2697);
  const mPos = new Float32Array(moteCount * 3);
  const mSz = new Float32Array(moteCount);
  const mCol = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = (rnd() - 0.5) * 3.8 + Math.PI * 0.5;
    const r = 2.1 + Math.pow(rnd(), 0.9) * 5.0;
    const h = (rnd() - 0.5) * 1.35 * (0.4 + r / 6.0);
    mPos[i * 3] = Math.cos(a) * r;
    mPos[i * 3 + 1] = h;
    mPos[i * 3 + 2] = Math.sin(a) * r;
    mSz[i] = 0.022 + Math.pow(rnd(), 3.0) * 0.054;
    const warm = 0.45 + rnd() * 0.5;
    mCol[i * 3] = warm * 0.96;
    mCol[i * 3 + 1] = warm * 0.44;
    mCol[i * 3 + 2] = warm * 0.18;
  }
  const moteGeo = track(new T.BufferGeometry());
  moteGeo.setAttribute('position', new T.BufferAttribute(mPos, 3));
  moteGeo.setAttribute('aSize', new T.BufferAttribute(mSz, 1));
  moteGeo.setAttribute('aColor', new T.BufferAttribute(mCol, 3));
  const moteMat = track(new T.ShaderMaterial({
    name: 'Dust Curtain Motes',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uH: { value: 914 }, uTime: { value: 0 }, uAlpha: { value: 0.20 } },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute vec3 aColor;
      uniform float uH;
      uniform float uTime;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        float r = length(position.xz);
        float a = atan(position.z, position.x) + uTime * (0.032 / sqrt(max(0.8, r)));
        vec3 p = vec3(cos(a) * r, position.y, sin(a) * r);
        vColor = aColor;
        vFade = (1.0 - smoothstep(2.3, 7.2, r));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * uH / max(1.0, -mv.z), 1.0, 2.8);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.6);
        gl_FragColor = vec4(vColor, clamp(g * vFade * uAlpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const motes = new T.Points(moteGeo, moteMat);
  motes.renderOrder = 4;
  diskGroup.add(motes);

  // Optional dark tilted multi-gap ringed companion (J1407b-like) for 'ringed-companion' mode.
  const ringed = makeRingedCompanion({ bodyRadius: 0.24, ringInner: 0.38, ringOuter: 2.05, lean, track });
  ringed.group.visible = false;
  crossing.add(ringed.group);
  const litColTmp = new T.Color();
  let isRingedMode = false;
  let caseDepth = 0.12;

  const cam = { dist: 9.2, fov: 38, elev: 0.034, az: 0.025, shiftX: 0.25, shiftY: 0.0, driftAz: 0.036, driftEl: 0.010 };
  const forward = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3();
  const axis = new T.Vector3(), aim = new T.Vector3(), toHost = new T.Vector3();
  const companionCentre = new T.Vector3();
  const hostCentre = ringed.ringMat.uniforms.uStarPos.value;
  const ringPole = new T.Vector3(), edgeNormal = new T.Vector3();

  // Fit both objects at the reference zoom. Keep the eye on its original
  // ray through the star so that a change of framing never creates a transit.
  function fitRings(camera, zoom, studyLayout) {
    ringed.rings.getWorldPosition(companionCentre);
    toHost.subVectors(hostCentre, camera.position);
    const distance = toHost.length();
    toHost.normalize();
    camera.matrixWorld.extractBasis(right, up, forward);
    forward.negate();
    const ax = toHost.dot(right), ay = toHost.dot(up), az = toHost.dot(forward);
    axis.subVectors(companionCentre, hostCentre);
    const hostRadius = star.body.scale.x * 1.08;
    const ringRadius = ringed.group.scale.x * ringed.rings.geometry.parameters.outerRadius;
    // Fit at the closest automatic camera setting. Manual zoom remains
    // proportional on both sides of that setting, including close studies.
    const pull = zoom / 0.88;
    let d = distance / pull;
    if (studyLayout?.height > 0 && studyLayout.x === 0.5 && camera.aspect < 1) {
      // The engine widens the field of view, then centres the host in the
      // free space above the study panel. Account for both operations here.
      const tangent = Math.tan(fitVerticalFov(camera.fov, camera.aspect) * DEG * 0.5);
      const field = 0.94 * tangent / studyLayout.scale;
      const halfX = field * camera.aspect, halfY = field * studyLayout.height;
      const pole = ringPole.set(0, 0, 1).transformDirection(ringed.rings.matrixWorld);
      const bodyRadius = ringed.group.scale.x * ringed.body.geometry.parameters.radius;
      // Each edge of the usable view defines a plane. The support of the
      // ring along its normal n is R times the length of n in the ring plane.
      // This remains valid as the observer crosses to the other face.
      for (let i = 0; i < 4; i++) {
        const horizontal = i < 2;
        const slope = (i % 2 ? 1 : -1) / (horizontal ? halfX : halfY);
        const n = edgeNormal.copy(horizontal ? right : up).multiplyScalar(slope)
          .addScaledVector(forward, -1 - slope * (horizontal ? ax : ay) / az);
        const nn = n.lengthSq(), np = n.dot(pole), length = Math.sqrt(nn);
        const reach = Math.max(bodyRadius * length, ringRadius * Math.sqrt(Math.max(0, nn - np * np)));
        d = Math.max(d, (axis.dot(n) + reach) / az, hostRadius * length / az);
      }
      const far = camera.far - axis.length() - ringRadius;
      camera.position.copy(hostCentre).addScaledVector(toHost, -Math.min(d * pull, far));
      camera.updateMatrixWorld(false);
      return;
    }

    const hostX = Math.atan2(ax, az), hostY = Math.atan2(ay, az);
    const x = axis.dot(right), y = axis.dot(up), z = axis.dot(forward);
    const portrait = clamp((0.88 - camera.aspect) / 0.42, 0, 1);
    const half = camera.fov * DEG * 0.5;
    const width = 0.90 * Math.atan(Math.tan(half) * camera.aspect);
    const height = half * (0.90 - portrait * 0.22);
    const offset = half * portrait * 0.22;
    // Bound the apparent angular intervals independently on the two axes.
    // Leave space below the system for the reading panel in portrait.
    let minX, maxX, minY, maxY;
    for (let i = 0; i < 4; i++) {
      const near = d * az + z;
      const a = Math.asin(Math.min(1, hostRadius / (d * az)));
      const b = Math.asin(Math.min(1, ringRadius / near));
      const dx = Math.atan2(d * ax + x, near), dy = Math.atan2(d * ay + y, near);
      minX = Math.max(hostX + a, dx + b) - width;
      maxX = Math.min(hostX - a, dx - b) + width;
      minY = Math.max(hostY + a, dy + b) - height - offset;
      maxY = Math.min(hostY - a, dy - b) + height - offset;
      if (minX <= maxX && minY <= maxY) break;
      d += Math.min(near, d) * Math.max((minX - maxX) / (2 * width), (minY - maxY) / (2 * height));
    }
    camera.position.copy(hostCentre).addScaledVector(toHost, -d * pull);
    aim.copy(forward)
      .addScaledVector(right, Math.tan(clamp(0, minX, maxX)))
      .addScaledVector(up, Math.tan(clamp(0, minY, maxY))).normalize();
    // Keep the existing roll even at high latitude.
    camera.quaternion.premultiply(TMP_QUAT.setFromUnitVectors(forward, aim));
    camera.updateMatrixWorld(false);
  }

  const stage = {
    group,
    // Nearly edge-on sightline matching an occulting dust curtain crossing directly across the star.
    cam,
    minScaleZoom: 0.80, maxScaleZoom: 1.50,
    lens: { bloom: 0.26, exposure: 0.98, knee: 0.72, sky: 0.42 },
    configure(rc) {
      isRingedMode = rc.stageType === 'ringed-companion' || rc.raw?.diskMode === 'ringed-companion';
      caseDepth = clamp(rc.gDepth || 0.12, 0.02, 0.9);
      const p = star.applyCase(rc, { diffraction: 0 });
      star.setRenderOrder(2, 3);
      star.setRadius((isRingedMode ? 1.24 : 1.16) * p.radiusMul);
      // Pull camera back for ringed-companion so the wide tilted ring system fits cleanly without cropping.
      cam.dist = isRingedMode ? 13.4 : 9.2;
      cam.elev = isRingedMode ? 0.075 : 0.034;
      cam.shiftX = isRingedMode ? 0.22 : 0.25;
      stage.minScaleZoom = isRingedMode ? 1.00 : 0.80;
      dustScatterColor(rc, litColTmp);
      ringBackMat.uniforms.uStarCol.value.copy(p.mid);
      ringFrontMat.uniforms.uStarCol.value.copy(p.mid);
      ringBackMat.uniforms.uLitCol.value.copy(litColTmp);
      ringFrontMat.uniforms.uLitCol.value.copy(litColTmp);
      for (const wm of [wallBackMat, wallFrontMat, wallOuterMat]) {
        wm.uniforms.uLitCol.value.copy(litColTmp);
      }
      const h = hashString(rc.raw?.source_id || rc.id);
      const roll = ((h % 13) / 12 - 0.5) * 0.48;
      diskGroup.rotation.set(0.032, 0.0, Math.abs(roll) < 0.08 ? -0.25 : roll);
      diskGroup.visible = !isRingedMode;
      ringed.group.visible = isRingedMode;
      if (isRingedMode) {
        ringed.group.scale.setScalar(0.84);
        ringed.group.rotation.set(0.42 + ((h % 5) - 2) * 0.06, 0.0, -0.34 + (((h >> 3) % 5) - 2) * 0.09);
        // Most reflected light inherits the stellar spectrum. Retain a
        // smaller warm or cool component for the illustrative ring dust.
        ringed.ringMat.uniforms.uStarCol.value.copy(p.cMid).lerp(litColTmp, 0.24);
        ringed.ringMat.uniforms.uSeed.value = (h % 97) * 0.37;
      }
    },
    getStar: () => star,
    get placesCamera() { return isRingedMode; },
    update(phase, time, flux, camera, height, _w, _ws, orbit) {
      star.body.rotation.y = time * star.profile.rotSpeed;
      orientCrossing(crossing, orbit);
      const corOcc = getGlobalStarFilter() === 'coronagraph';

      if (isRingedMode) {
        const ang = (phase - 0.5) * 1.12;
        const rOrb = Math.max(3.85, (star.body.scale.x || 1.24) + 2.55);
        ringed.group.position.set(Math.sin(ang) * rOrb, Math.sin((phase - 0.5) * 1.8) * 0.16, Math.cos(ang) * rOrb);
        ringed.setLight(star.body);
        if (camera) fitRings(camera, orbit?.zoom ?? 1, orbit?.studyLayout);
        orbit?.approach?.(camera);
        star.update(time, camera, height);
        const front = !camera || camera.position.distanceToSquared(companionCentre) < camera.position.distanceToSquared(hostCentre);
        ringed.body.renderOrder = front ? 6 : 0;
        ringed.rings.renderOrder = front ? (corOcc ? 4 : 6) : 1;
        star.bodyMat.uniforms.uTransmitTint.value.setRGB(1, 1, 1);
        star.coronaMat.uniforms.uTransmitTint?.value.setRGB(1, 1, 1);
        star.coronaMat.uniforms.uIntensity.value = 0.96;
        return;
      }

      // Sweep dark dust curtain right across the +Z front sightline at phase = 0.5.
      star.update(time, camera, height);
      const arcAngle = Math.PI * 0.5 - (phase - 0.5) * 2.45;
      star.body.getWorldPosition(centre.value);
      let coverage = 1;
      if (camera) {
        diskGroup.getWorldQuaternion(TMP_QUAT).invert();
        eyeLocal.setFromMatrixPosition(camera.matrixWorld).sub(centre.value).applyQuaternion(TMP_QUAT).normalize();
        const alignment = eyeLocal.x * Math.cos(arcAngle) + eyeLocal.z * Math.sin(arcAngle);
        coverage = smoothstep(0, 0.83, alignment) * (1 - smoothstep(0.20, 0.80, Math.abs(eyeLocal.y))) * (orbit?.outside ?? 1);
      }
      const dip = clamp(1 - flux.g, 0, 0.9);
      // Dust column is a property of the curtain (case depth), not only of the instantaneous flux:
      // it stays visible while sweeping on/off the disc instead of fading with the light curve.
      const dustDip = Math.max(dip, caseDepth * 0.75);
      ringBackMat.uniforms.uTime.value = time;
      ringFrontMat.uniforms.uTime.value = time;
      ringBackMat.uniforms.uArcAngle.value = arcAngle;
      ringFrontMat.uniforms.uArcAngle.value = arcAngle;
      ringBackMat.uniforms.uDip.value = dustDip;
      ringFrontMat.uniforms.uDip.value = dustDip;
      for (const wm of [wallBackMat, wallFrontMat, wallOuterMat]) {
        wm.uniforms.uTime.value = time;
        wm.uniforms.uArcAngle.value = arcAngle;
        wm.uniforms.uDip.value = dustDip;
      }
      moteMat.uniforms.uTime.value = time;
      moteMat.uniforms.uH.value = height;
      // Coronagraph: keep foreground curtain layers under the focal-plane occulter (order 5).
      ringFront.renderOrder = corOcc ? 4 : 5;
      wallFront.renderOrder = corOcc ? 4 : 6;
      wallOuter.renderOrder = corOcc ? 4 : 7;

      transmitDust(star, flux, coverage, 'dust-disk');
      star.coronaMat.uniforms.uIntensity.value = lerp(1.0, 0.68, coverage * clamp(dip / 0.40, 0, 1));
    }
  };
  return stage;
}

// ===========================================================================
// STAGE 1B: dust-cloud (irregular ejected/drifting dust cloud across giant star - zero ring!)
// ===========================================================================

function buildDustCloudStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: dust-cloud';

  // Larger convective giant / subgiant star (Betelgeuse-inspired granulation & warm starspots).
  const star = makeStarMesh({
    radius: 1.54,
    bpRp: 1.15,
    tintHex: '#FFD096',
    lean,
    name: 'Dust-Cloud Giant Star',
    coronaScale: 3.65,
    coronaIntensity: 0.54,
    coronaTight: 5.0,
    intensity: 1.50,
    granuleScale: 2.6,
    granuleContrast: 0.72,
    speed: 0.30,
    limbStrength: 1.24,
    spotActivity: 0.86,
    spotCount: 6,
    seed: 3905,
    track
  });
  group.add(star.root);
  // Some reports see the dust in front of a whole pair. Then the second star circles beside the first.
  const partner = makeStarMesh({
    radius: 1, bpRp: 1.15, lean, name: 'Dust-Cloud Second Star', coronaScale: 3.65, coronaIntensity: 0.54, coronaTight: 5.0,
    intensity: 1.50, granuleScale: 2.6, granuleContrast: 0.72, speed: 0.30, limbStrength: 1.24, spotActivity: 0.86, spotCount: 6, seed: 3906, track
  });
  partner.root.visible = false;
  group.add(partner.root);
  const both = makeDiscPair();
  let apart = 0, partnerR = 1, redden = 0;

  const crossing = new T.Group();
  group.add(crossing);
  const centre = { value: new T.Vector3() };
  const sightline = new T.Vector3(), offset = new T.Vector3();
  const cloudCluster = new T.Group();
  cloudCluster.name = 'Irregular Dust Cloud Cluster';
  crossing.add(cloudCluster);

  const puffGeo = track(new T.PlaneGeometry(1, 1, 1, 1));
  const puffSpecs = [
    // [bx, by, bz, size, freq, seed, density, isBack]
    [-1.45,  0.65, -1.85, 5.2, 1.55, 11.3, 0.52, true],   // faint trailing background wisp
    [ 0.12, -0.34,  2.15, 4.4, 1.85,  2.7, 1.12, false],  // primary dense occulting puff
    [-1.18, -0.10,  2.42, 3.8, 2.05,  6.1, 0.96, false],  // ragged left lobe
    [ 1.22, -0.52,  2.58, 3.9, 1.92,  9.8, 0.88, false],  // trailing lower-right billow
    [-0.42,  0.72,  2.72, 3.3, 2.25, 14.5, 0.72, false],  // thin upper wispy veil
    [ 0.68,  0.24,  2.95, 3.0, 2.45, 19.2, 0.68, false],  // foreground shredded clump
    [-2.05, -0.58,  2.30, 3.4, 1.78, 23.7, 0.60, false]   // drifting leading tendril
  ];

  const puffs = puffSpecs.map(([bx, by, bz, size, freq, seed, density, isBack], idx) => {
    const mat = track(new T.ShaderMaterial({
      name: `Dust Cloud Puff ${idx}`,
      transparent: true,
      depthWrite: false,
      blending: T.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uFreq: { value: freq },
        uSeed: { value: seed },
        uDensity: { value: density },
        uOpacity: { value: 0.9 },
        uClump: { value: 0.0 }, // 0=plume, 1=shredded clumps, 2=soft veil
        uStarPos: centre,
        uStarCol: { value: new T.Color('#FFD096') },
        uLitCol: { value: new T.Color(1.18, 0.46, 0.14) }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vRight;
        varying vec3 vUp;
        void main() {
          vUv = uv;
          vRight = normalize(vec3(modelMatrix[0][0], modelMatrix[0][1], modelMatrix[0][2]));
          vUp = normalize(vec3(modelMatrix[1][0], modelMatrix[1][1], modelMatrix[1][2]));
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uFreq;
        uniform float uSeed;
        uniform float uDensity;
        uniform float uOpacity;
        uniform float uClump;
        uniform vec3 uStarPos;
        uniform vec3 uStarCol;
        uniform vec3 uLitCol;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vRight;
        varying vec3 vUp;

        ${GLSL_NOISE}

        float cloudField(vec2 q, float t) {
          vec3 p = vec3(q * uFreq, t * 0.032 + uSeed);
          vec3 w = vec3(
            fbm3(p + vec3(1.7, 9.2, 0.0)),
            fbm3(p + vec3(8.3, 2.8, 4.1)),
            0.0
          );
          float warpAmt = mix(0.62, 0.88, clamp(uClump, 0.0, 1.0));
          float n = fbm4(p + w * warpAmt);
          return n;
        }

        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float r = length(q);
          if (r > 1.0 || uOpacity < 0.006) discard;

          // Heavily noise-distorted radial mask so zero circular or oval border ever shows.
          float n = cloudField(q, uTime);
          float dist = r + n * 0.34;
          float radial = (1.0 - smoothstep(0.14, 0.98, dist)) * (1.0 - smoothstep(0.78, 1.0, r));
          if (radial < 0.005) discard;

          float shred = smoothstep(0.5, 1.5, uClump); // 1 for soft veil? handled below
          float thresh = (uClump > 0.5 && uClump < 1.5) ? 0.06 : -0.18;
          float base = clamp((n - thresh) * 1.45 + 0.52, 0.0, 1.4);
          float softMul = (uClump > 1.5) ? 0.68 : 1.0;
          float tau = radial * base * base * uDensity * softMul * 2.55;
          float alpha = clamp((1.0 - exp(-tau)) * uOpacity, 0.0, 0.94);
          if (alpha < 0.008) discard;

          // Analytical directional backlit silver-lining toward the star; dense foreground core stays velvety obsidian!
          vec3 toStar = normalize(uStarPos - vWorldPos);
          vec2 stepUv = vec2(dot(toStar, vRight), dot(toStar, vUp));
          float nLit = cloudField(q + stepUv * 0.16, uTime);
          float edgeLit = clamp((n - nLit) * 2.8 + 0.10, 0.0, 1.0);

          vec3 starToP = normalize(vWorldPos - uStarPos);
          vec3 pToCam = normalize(cameraPosition - vWorldPos);
          float cosTheta = dot(starToP, pToCam);
          float fwd = pow(clamp(cosTheta * 0.5 + 0.5, 0.0, 1.0), 7.5);
          float graze = pow(max(cosTheta, 0.0), 11.0);
          float rim = tau * exp(-tau * 2.35) * 2.65;

          vec3 soot = vec3(0.002, 0.0018, 0.0022);
          vec3 warmUmber = uLitCol * 0.014;
          vec3 litCol = mix(uLitCol, uStarCol * 0.85, 0.25);

          vec3 col = mix(warmUmber, soot, clamp(tau * 0.92 + (1.0 - shred) * 0.06, 0.0, 0.985));
          col += litCol * rim * (0.18 + 1.08 * edgeLit) * (0.20 + 0.92 * fwd);
          col += uLitCol * 0.36 * exp(-tau * 1.95) * graze * 0.14;

          gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(2.4)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    const mesh = new T.Mesh(puffGeo, mat);
    mesh.name = `Dust Cloud Puff ${idx}`;
    mesh.scale.set(size, size * (0.76 + (idx % 3) * 0.12), 1);
    mesh.position.set(bx, by, bz);
    mesh.renderOrder = isBack ? 1 : 5 + idx;
    cloudCluster.add(mesh);
    return { mesh, mat, bx, by, bz, size, freq, seed, density, isBack };
  });

  // Sparse non-ring stray dust specks drifting linearly with the cloud plume.
  const moteCount = lean ? 180 : 380;
  const rnd = mulberry32(3909);
  const mPos = new Float32Array(moteCount * 3);
  const mSz = new Float32Array(moteCount);
  const mSeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    mPos[i * 3] = (rnd() - 0.5) * 6.8;
    mPos[i * 3 + 1] = (rnd() - 0.5) * 3.4;
    mPos[i * 3 + 2] = 1.6 + rnd() * 2.2;
    mSz[i] = 0.018 + Math.pow(rnd(), 3.2) * 0.048;
    mSeed[i] = rnd();
  }
  const moteGeo = track(new T.BufferGeometry());
  moteGeo.setAttribute('position', new T.BufferAttribute(mPos, 3));
  moteGeo.setAttribute('aSize', new T.BufferAttribute(mSz, 1));
  moteGeo.setAttribute('aSeed', new T.BufferAttribute(mSeed, 1));
  const moteMat = track(new T.ShaderMaterial({
    name: 'Dust Cloud Drift Motes',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uH: { value: 914 }, uTime: { value: 0 }, uAlpha: { value: 0.22 } },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aSeed;
      uniform float uH;
      uniform float uTime;
      varying float vFade;
      void main() {
        float drift = fract(aSeed + uTime * 0.012) - 0.5;
        vec3 p = position + vec3(drift * 1.4, sin(uTime * 0.18 + aSeed * 12.0) * 0.18, 0.0);
        vFade = (1.0 - smoothstep(0.8, 3.6, length(p.xy))) * (0.4 + 0.6 * sin(aSeed * 19.0 + uTime * 0.4));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * uH / max(1.0, -mv.z), 1.0, 2.6);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying float vFade;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.8);
        gl_FragColor = vec4(vec3(0.95, 0.52, 0.24), clamp(g * vFade * uAlpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const motes = new T.Points(moteGeo, moteMat);
  motes.renderOrder = 4;
  cloudCluster.add(motes);

  const qInv = new T.Quaternion();
  const litColTmp = new T.Color();
  let cloudMode = 0; // 0 = plume ejection, 1 = shredded clumps, 2 = broad smooth veil
  let baseTiltZ = -0.10;
  let depthGain = 1.0;

  return {
    group,
    // Slightly wider straight-on line of sight so giant coronas stay cleanly clear of top banners.
    cam: { dist: 10.8, fov: 38, elev: 0.02, az: 0.02, shiftX: 0.25, shiftY: 0.0, driftAz: 0.030, driftEl: 0.010 },
    minScaleZoom: 0.78, maxScaleZoom: 1.55,
    lens: { bloom: 0.25, exposure: 0.98, knee: 0.74, sky: 0.42 },
    configure(rc) {
      const h = hashString(rc.raw?.source_id || rc.id);
      const rawMode = String(rc.raw?.cloudMode || '').toLowerCase();
      if (rawMode === 'clumps') cloudMode = 1;
      else if (rawMode === 'veil') cloudMode = 2;
      else if (rawMode === 'plume') cloudMode = 0;
      else cloudMode = (h % 3);

      const pal = star.applyCase(rc);
      star.setRenderOrder(2, 3);
      redden = rc.raw?.cause_en ? 1 - smoothstep(0, 0.45, pal.physics?.bpRp ?? rc.bp_rp) : 0;
      const pair = rc.raw?.scene?.pair, second = clamp(toldRatio(rc.raw?.scene) || 1, 0.28, 1.4);
      const baseR = (cloudMode === 0 ? 1.56 : (cloudMode === 1 ? 1.44 : 1.40)) * pal.radiusMul * (pair ? 0.62 : 1);
      star.setRadius(baseR);
      partner.root.visible = !!pair;
      if (pair) {
        // Two equal stars share the measured heat. Only another colour makes the second one a star of its own.
        const hue = rc.raw.scene.colours?.[1], twin = !Number.isFinite(hue) || [rc.bp_rp, pal.physics?.bpRp].some(own => Math.abs(hue - own) < 0.15);
        partner.applyCase(rc, twin ? { seedSalt: 1 } : { isCompanion: true, bpRpOverride: hue });
        partnerR = baseR * second;
        partner.setRadius(partnerR);
        apart = (baseR + partnerR) * 1.35;
      }
      star.root.scale.setScalar(1.0);
      depthGain = lerp(0.98, 1.34, clamp((rc.gDepth || 0.15) / 0.55, 0, 1));
      // Dust that a report names is as thin as the dimming was small.
      if (rc.raw?.cause_en) depthGain *= lerp(0.5, 1, clamp((rc.gDepth || 0) / 0.25, 0, 1));

      dustScatterColor(rc, litColTmp);
      const rnd = mulberry32(h ^ 0x517cc1b7);
      baseTiltZ = (rnd() - 0.5) * 0.56;
      const flipX = rnd() < 0.5 ? 1 : -1;
      const flipY = rnd() < 0.5 ? 1 : -1;
      const isCometary = cloudMode === 1 && (rc.raw?.shape_group_id === 'G1' || rc.raw?.shape_group_id === 'G2');

      for (let i = 0; i < puffs.length; i++) {
        const pf = puffs[i];
        pf.mat.uniforms.uStarCol.value.copy(pal.mid);
        pf.mat.uniforms.uLitCol.value.copy(litColTmp);
        pf.mat.uniforms.uClump.value = cloudMode;
        pf.mat.uniforms.uSeed.value = pf.seed + rnd() * 48.0;
        pf.mat.uniforms.uFreq.value = pf.freq * (0.86 + rnd() * 0.34);
        const spreadX = (cloudMode === 1 ? 1.38 : (cloudMode === 2 ? 1.48 : 1.08)) * (0.88 + rnd() * 0.24);
        const spreadY = (cloudMode === 2 ? 1.24 : (isCometary ? 0.72 : 1.0)) * (0.85 + rnd() * 0.30);
        pf.mesh.position.set(
          pf.bx * spreadX * flipX + (rnd() - 0.5) * 0.55,
          pf.by * spreadY * flipY + (rnd() - 0.5) * 0.38,
          pf.bz + (rnd() - 0.5) * 0.35
        );
        const szMul = (cloudMode === 2 ? 1.18 : (cloudMode === 1 ? 0.84 : 0.96)) * (0.86 + rnd() * 0.28);
        const aspectY = isCometary ? 0.44 : (cloudMode === 2 ? 0.70 : 0.80);
        pf.mesh.scale.set(pf.size * szMul * (isCometary ? 1.35 : 1.0), pf.size * szMul * aspectY, 1);
      }
    },
    getStar: () => star,
    update(phase, time, flux, camera, height, _w, _ws, orbit) {
      star.body.rotation.y = time * star.profile.rotSpeed;
      star.update(time, camera, height);
      if (partner.root.visible) {
        // Beside the first star on the deepest visit, so that the cloud covers both.
        const angle = (phase - 0.5) * Math.PI * 4;
        partner.root.position.set(Math.cos(angle) * apart, 0.12 * apart, -Math.sin(angle) * apart);
        partner.body.rotation.y = time * partner.profile.rotSpeed;
        partner.update(time, camera, height);
      }

      const dip = clamp(1 - flux.g, 0, 0.55);
      orientCrossing(crossing, orbit);
      star.body.getWorldPosition(centre.value);
      if (camera) sightline.setFromMatrixPosition(camera.matrixWorld).sub(centre.value).normalize();
      else sightline.set(0, 0, 1);
      // Drift irregular cloud plume right across the star's face at phase = 0.50.
      const driftX = (phase - 0.5) * 6.8;
      const driftY = Math.sin((phase - 0.5) * 2.1) * 0.36;
      cloudCluster.position.set(driftX, driftY, 0);
      cloudCluster.rotation.z = baseTiltZ + Math.sin(time * 0.06) * 0.025;
      cloudCluster.updateWorldMatrix(true, true);

      const win = smootherstep(0.02, 0.18, phase) * smootherstep(0.98, 0.82, phase);
      const baseOp = (cloudMode === 2 ? 0.68 : (cloudMode === 1 ? 0.86 : 0.88)) * depthGain;
      const op = clamp(win * baseOp * lerp(0.82, 1.04, clamp(dip / 0.14, 0, 1)), 0, 0.94);

      if (camera) cloudCluster.getWorldQuaternion(qInv).invert();
      let coverage = 0;
      const corOcc = getGlobalStarFilter() === 'coronagraph';
      for (let i = 0; i < puffs.length; i++) {
        const pf = puffs[i];
        pf.mat.uniforms.uTime.value = time;
        const weight = pf.isBack ? 0.30 : 1;
        pf.mat.uniforms.uOpacity.value = weight * op;
        offset.setFromMatrixPosition(pf.mesh.matrixWorld).sub(centre.value);
        const z = offset.dot(sightline);
        pf.mesh.renderOrder = z > 0 ? (corOcc ? 4 : 5) : 1;
        if (z > 0) {
          const span = star.body.scale.x + 0.44 * Math.min(pf.mesh.scale.x, pf.mesh.scale.y);
          const radial2 = Math.max(0, offset.lengthSq() - z * z);
          const mask = 1 - smoothstep(0.08, 1, radial2 / (span * span));
          coverage = Math.max(coverage, weight * mask * smoothstep(0, star.body.scale.x, z));
        }
        if (camera) {
          pf.mesh.quaternion.copy(qInv).multiply(camera.quaternion);
        }
      }
      moteMat.uniforms.uTime.value = time;
      moteMat.uniforms.uH.value = height;
      moteMat.uniforms.uAlpha.value = 0.18 * win;

      coverage *= orbit?.outside ?? 1;
      transmitDust(star, flux, coverage, 'dust-cloud', redden);
      star.coronaMat.uniforms.uIntensity.value = lerp(1.0, 0.68, coverage * clamp(dip / 0.22, 0, 1));
      if (partner.root.visible) {
        // The same cloud lies in front of both, and the nearer star is drawn last.
        transmitDust(partner, flux, coverage, 'dust-cloud', redden);
        partner.coronaMat.uniforms.uIntensity.value = star.coronaMat.uniforms.uIntensity.value;
        both.sample(camera, star.body, partner.body, star.body.scale.x, partnerR);
        star.setRenderOrder(both.front ? 2 : 3.2, both.front ? 3 : 3.6);
        partner.setRenderOrder(both.front ? 3.2 : 2, both.front ? 3.6 : 3);
      }
    }
  };
}

// ===========================================================================
// STAGE 2: plateau-eclipse (warm gold giant eclipsing hot blue-white companion)
// ===========================================================================

function buildPlateauEclipseStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: plateau-eclipse';

  // Swollen warm gold giant (#FFD28A) with lazily boiling convective super-cells.
  const giant = makeStarMesh({
    radius: 1.52,
    bpRp: 0.93,
    tintHex: '#FFD28A',
    lean,
    name: 'Plateau Warm Gold Giant',
    coronaScale: 4.1,
    coronaIntensity: 0.62,
    coronaTight: 4.9,
    intensity: 1.54,
    granuleScale: 2.5,
    granuleContrast: 0.56,
    speed: 0.42,
    limbStrength: 1.24,
    spotActivity: 0.24,
    spotCount: 3,
    seed: 2642,
    starOrder: 3,
    coronaOrder: 4,
    track
  });
  group.add(giant.root);

  // Subtle translucent extended dusty chromospheric shell around the giant (zeta-Aurigae-like
  // extended atmosphere that softens the ~5-month ingress into the flat 84-85% plateau).
  const envGeo = track(new T.SphereGeometry(1.76, lean ? 44 : 72, lean ? 28 : 48));
  const envMat = track(new T.ShaderMaterial({
    name: 'Plateau Giant Extended Atmosphere',
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uCompDir: { value: new T.Vector3(1, -0.1, -0.5).normalize() },
      uIngress: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLP;
      void main() {
        vLP = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCompDir;
      uniform float uIngress;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLP;
      void main() {
        vec3 wn = normalize(-vWorldNormal);
        vec3 toCam = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(wn, toCam), 0.0, 1.0);
        float rim = pow(ndv, 4.4);
        float wisp = 0.78 + 0.22 * sin(vLP.y * 16.0 + uTime * 0.45) * cos(vLP.x * 12.0 - vLP.z * 11.0);
        // Backlit cool-blue scatter where the hot companion slips behind the giant's limb.
        float align = pow(max(dot(normalize(vWorldNormal), normalize(uCompDir)), 0.0), 4.5);
        vec3 warmAtmo = vec3(0.95, 0.56, 0.20) * rim * 0.22 * wisp;
        vec3 blueBacklit = vec3(0.68, 0.86, 1.24) * pow(ndv, 2.8) * align * uIngress * 1.15;
        vec3 col = min(warmAtmo + blueBacklit, vec3(2.2));
        float alpha = clamp(rim * 0.28 + align * pow(ndv, 2.6) * uIngress * 0.78, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const envShell = new T.Mesh(envGeo, envMat);
  envShell.renderOrder = 4;
  group.add(envShell);

  // Subtle whisper of the wide binary orbit plane + companion star behind the giant.
  const orbitGroup = new T.Group();
  orbitGroup.name = 'Plateau Companion Orbit';
  orbitGroup.rotation.set(0.06, 0.0, -0.06);
  group.add(orbitGroup);

  const RX = 4.65;
  const RZ = 2.55;
  orbitGroup.add(makeOrbitRing(RX, RZ, {
    segments: 220,
    color: PALETTE.ivory,
    opacity: 0.12,
    dashed: true,
    dashCount: 68,
    dashDuty: 0.38,
    renderOrder: 1,
    name: 'Plateau Orbit Track',
    track
  }));

  // Smaller, hotter blue-white companion (#BFD8FF) - losing it drops BP (18.3%) deeper than RP (13.2%)!
  const companion = makeStarMesh({
    radius: 0.36,
    bpRp: 0.05,
    tintHex: '#BFD8FF',
    lean,
    name: 'Plateau Hot Companion',
    coronaScale: 5.4,
    coronaIntensity: 0.92,
    coronaTight: 6.2,
    intensity: 1.98,
    granuleScale: 7.2,
    granuleContrast: 0.14,
    speed: 0.65,
    limbStrength: 0.68,
    spotActivity: 0.0,
    spotCount: 0,
    seed: 2649,
    diffraction: 0.24,
    starOrder: 1,
    coronaOrder: 2,
    track
  });
  orbitGroup.add(companion.root);

  // Delicate dusty tidal arc trailing gently along the giant's equatorial region (adds subtle depth).
  const dustHintGeo = makeAnnulusXZ(1.88, 2.95, lean ? 72 : 128, 6, 0.05, track);
  const makeDustHintMat = (halfSign, label) => track(new T.ShaderMaterial({
    name: `Plateau Tidal Dust Veil ${label}`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uHalf: { value: halfSign },
      uCenter: { value: new T.Vector3(0, 0, 0) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalf;
      uniform vec3 uCenter;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vec3 toCam = normalize(cameraPosition - uCenter);
        float side = dot(vWorldPos - uCenter, toCam);
        float splitW = smoothstep(-0.28, 0.28, side * uHalf);
        if (splitW < 0.004) discard;
        float ang = atan(vLocalPos.z, vLocalPos.x) - uTime * 0.035;
        float band = smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float streak = 0.55 + 0.45 * sin(ang * 5.0 + vUv.y * 9.0) * cos(ang * 3.0);
        float alpha = band * streak * 0.16 * splitW;
        if (alpha < 0.005) discard;
        vec3 col = mix(vec3(0.08, 0.045, 0.02), vec3(0.48, 0.28, 0.12), streak * (1.0 - vUv.y));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const dhBackMat = makeDustHintMat(-1.0, 'Back');
  const dhFrontMat = makeDustHintMat(1.0, 'Front');
  const dhBack = new T.Mesh(dustHintGeo, dhBackMat);
  const dhFront = new T.Mesh(dustHintGeo, dhFrontMat);
  dhBack.renderOrder = 2;
  dhFront.renderOrder = 5;
  orbitGroup.add(dhBack, dhFront);

  const pair = makeDiscPair();
  const compDir = new T.Vector3();
  const giantTint = new T.Color();

  return {
    group,
    cam: { dist: 10.6, fov: 38, elev: 0.055, az: 0.03, shiftX: 0.25, shiftY: 0.0, driftAz: 0.032, driftEl: 0.01 },
    minScaleZoom: 0.90, maxScaleZoom: 1.40,
    lens: { bloom: 0.28, exposure: 0.98, knee: 0.72, sky: 0.40 },
    configure(rc) {
      const phys = estimateStarPhysics(rc);
      const isEvolved = phys.sizeKnown ? (phys.rSun >= 4.0) : (rc.bp_rp >= 1.25);
      const profile = giant.applyCase(rc, { bulgeAmp: isEvolved && rc.bp_rp >= 0.85 ? 0.006 : 0.004 });
      giantTint.copy(profile.cHigh);
      giant.setRenderOrder(4, 5);
      companion.setRadius(0.44);
      companion.applyCase(rc, { isCompanion: true, bpRpOverride: 0.18, forceArchetype: 'blue-rapid', diffraction: 0 });
      companion.bodyMat.uniforms.uIntensity.value = 1.02;
      if (companion.bodyMat.uniforms.uLimbStrength) companion.bodyMat.uniforms.uLimbStrength.value = 1.18;
      companion.setRenderOrder(1, 2);
      orbitGroup.rotation.set(0.06, 0.0, -0.06);
    },
    getStar: () => giant,
    update(phase, time, _flux, camera, height, _w, _ws, orbit) {
      giant.body.rotation.y = time * giant.profile.rotSpeed;
      companion.body.rotation.y = time * companion.profile.rotSpeed;

      // The visible ingress ends at phase 0.55 in the reference view.
      // Keep the entire hot companion behind the giant during the plateau.
      orientCrossing(orbitGroup, orbit, -0.06, -0.08);
      let x;
      if (phase < 0.25) {
        x = lerp(3.18, 2.28, phase / 0.25);
      } else if (phase < 0.55) {
        x = lerp(2.28, 1.0, smootherstep(0.25, 0.55, phase));
      } else {
        x = lerp(1.0, -1.0, (phase - 0.55) / 0.45);
      }
      const xNorm = clamp(x / RX, -0.98, 0.98);
      const z = -Math.sqrt(Math.max(0.01, 1 - xNorm * xNorm)) * RZ;
      companion.root.position.set(x, 0, z);
      pair.sample(camera, giant.body, companion.body, giant.body.scale.x, companion.body.scale.x);
      companion.setRenderOrder(pair.front ? 6 : 1, pair.front ? 7 : 2);

      // Both stars emit light. Only their facing hemispheres receive the
      // extra contribution, which varies with inverse squared separation.
      compDir.subVectors(pair.b, pair.a);
      const irradiation = RZ * RZ / compDir.lengthSq();
      compDir.normalize();
      giant.bodyMat.uniforms.uSecondaryDir.value.copy(compDir);
      giant.bodyMat.uniforms.uSecondaryTint.value.setRGB(0.26, 0.36, 0.56).multiplyScalar(irradiation);
      companion.bodyMat.uniforms.uSecondaryDir.value.copy(compDir).negate();
      companion.bodyMat.uniforms.uSecondaryTint.value.copy(giantTint).multiplyScalar(0.25 * irradiation);

      const hidden = pair.front ? 0 : pair.overlap;
      envMat.uniforms.uTime.value = time;
      envMat.uniforms.uCompDir.value.copy(compDir);
      envMat.uniforms.uIngress.value = 4 * hidden * (1 - hidden);
      dhBackMat.uniforms.uTime.value = time;
      dhFrontMat.uniforms.uTime.value = time;
      dhBackMat.uniforms.uCenter.value.copy(pair.a);
      dhFrontMat.uniforms.uCenter.value.copy(pair.a);

      companion.coronaMat.uniforms.uIntensity.value = 1.05 * (1 - hidden);
      companion.coronaMat.uniforms.uDiffraction.value = 0.36 * (1 - hidden);
      giant.coronaMat.uniforms.uIntensity.value = pair.front ? 1 - 0.05 * pair.overlap : 1;

      giant.update(time, camera, height);
      companion.update(time, camera, height);
    }
  };
}

// ===========================================================================
// STAGE 3: white-dwarf-debris (cool ~6,150 K WD #FFF2D9 + wispy debris)
// ===========================================================================

function buildWhiteDwarfDebrisStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: white-dwarf-debris';

  // At BP-RP = 0.712, M_G ~ 13.8 is a cool Earth-sized white dwarf (~6,000-6,300 K),
  // warm yellow-white (#FFF2D9) - NOT a hot electric-blue 20,000 K degenerate star.
  const wd = makeStarMesh({
    radius: 0.44,
    bpRp: 0.712,
    tintHex: '#FFF2D9',
    blueBias: 0.0,
    lean,
    name: 'WD Cool White Dwarf',
    coronaScale: 5.2,
    coronaIntensity: 0.62,
    coronaTight: 6.4,
    intensity: 1.88,
    granuleScale: 7.5,
    granuleContrast: 0.16,
    speed: 0.42,
    limbStrength: 0.78,
    spotActivity: 0.0,
    spotCount: 0,
    seed: 871,
    diffraction: 0.34,
    track
  });
  group.add(wd.root);

  const RX = 3.05;
  const RZ = 2.25;
  const pair = makeDiscPair();
  const starPosition = { value: pair.a };
  const orbitGroup = new T.Group();
  orbitGroup.name = 'WD Roche Orbit';
  orbitGroup.rotation.set(0.11, 0.0, -0.14);
  group.add(orbitGroup);

  // Hairline elliptical Roche-limit orbit ring + faint inner dashed Roche reference.
  orbitGroup.add(makeOrbitRing(RX, RZ, {
    segments: 220,
    color: PALETTE.ivory,
    opacity: 0.14,
    name: 'WD Debris Orbit Ring',
    track
  }));
  orbitGroup.add(makeOrbitRing(1.85, 1.85, {
    segments: 160,
    color: PALETTE.gold,
    opacity: 0.075,
    dashed: true,
    dashCount: 56,
    dashDuty: 0.35,
    name: 'WD Roche Limit Hint',
    track
  }));

  // Sculpted jagged dark silicate planetesimal fragment with glowing sublimating edge.
  const rockGeo = makeRockGeometry(lean ? 2 : 3, 8703, 7, track);
  const rockMat = track(new T.ShaderMaterial({
    name: 'WD Planetesimal Fragment',
    uniforms: {
      uStarPos: starPosition,
      uStarRadius: { value: wd.body.scale.x },
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uStarPos;
      uniform float uStarRadius;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vec3 wn = normalize(vWorldNormal);
        vec3 source = uStarPos - vWorldPos;
        float distance2 = max(dot(source, source), 0.0001);
        vec3 toStar = source * inversesqrt(distance2);
        vec3 toCam = normalize(cameraPosition - vWorldPos);
        float ndl = clamp(dot(wn, toStar), 0.0, 1.0);
        float rim = pow(1.0 - clamp(dot(wn, toCam), 0.0, 1.0), 3.4);
        float backRim = rim * smoothstep(-uStarRadius, uStarRadius, dot(wn, source));

        float grit = 0.8 + 0.2 * sin(vLocalPos.x * 28.0) * cos(vLocalPos.y * 24.0 + vLocalPos.z * 21.0);
        vec3 rock = vec3(0.045, 0.042, 0.046) * grit;
        vec3 lit = rock * (0.25 + 2.4 * pow(ndl, 0.85)) * vec3(1.06, 0.96, 0.80);
        // Subtle warm silicate sublimation rim illuminated by the ~6,150 K cool white dwarf.
        vec3 glow = mix(vec3(1.05, 0.54, 0.22), vec3(1.18, 1.06, 0.82), ndl) * backRim * 1.25;
        float hot = pow(ndl, 4.0) * (0.45 + 0.1 * sin(uTime * 3.0 + vLocalPos.x * 12.0));
        vec3 col = (lit + glow + vec3(1.0, 0.55, 0.28) * hot * 0.45) * (${RZ * RZ} / distance2);
        gl_FragColor = vec4(min(col, vec3(2.4)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const rock = new T.Mesh(rockGeo, rockMat);
  rock.name = 'WD Planetesimal';
  rock.scale.setScalar(0.088);
  rock.renderOrder = 5;
  orbitGroup.add(rock);

  // Curved sweeping tidal dust & gas debris tail ribbon (computed dynamically along ellipse in VS!).
  function makeTailRibbonGeo(segs, tiltRad, startOff, endOff, widthStart, widthEnd) {
    const geo = track(new T.BufferGeometry());
    const verts = (segs + 1) * 2;
    const pos = new Float32Array(verts * 3);
    const param = new Float32Array(verts * 3); // (s in 0..1, side -1..1, width)
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      const w = lerp(widthStart, widthEnd, Math.pow(s, 0.82));
      for (let j = 0; j < 2; j++) {
        const vi = i * 2 + j;
        const side = j === 0 ? -1 : 1;
        param[vi * 3] = s;
        param[vi * 3 + 1] = side;
        param[vi * 3 + 2] = w;
        pos[vi * 3] = 0; pos[vi * 3 + 1] = 0; pos[vi * 3 + 2] = 0;
      }
      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aParam', new T.BufferAttribute(param, 3));
    geo.setIndex(idx);
    geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 5.0);
    return { geo, tiltRad, startOff, endOff };
  }

  const tailMats = [];
  function addTailRibbon({ segs, tiltRad, startOff, endOff, w0, w1, additive, opacity, renderOrder, label }) {
    const { geo } = makeTailRibbonGeo(segs, tiltRad, startOff, endOff, w0, w1);
    const mat = track(new T.ShaderMaterial({
      name: `WD Tidal Tail ${label}`,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
      uniforms: {
        uHeadAngle: { value: Math.PI * 0.5 },
        uTime: { value: 0 },
        uStartOff: { value: startOff },
        uEndOff: { value: endOff },
        uTilt: { value: tiltRad },
        uRx: { value: RX },
        uRz: { value: RZ },
        uOpacity: { value: opacity },
        uAdditive: { value: additive ? 1.0 : 0.0 }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aParam;
        uniform float uHeadAngle;
        uniform float uStartOff;
        uniform float uEndOff;
        uniform float uTilt;
        uniform float uRx;
        uniform float uRz;
        varying vec2 vUv;
        void main() {
          float s = aParam.x;
          float side = aParam.y;
          float w = aParam.z;
          float ang = uHeadAngle + mix(uStartOff, uEndOff, s);
          // Slight outward radiation-pressure drift along the tail.
          float drift = 1.0 + 0.075 * s * s;
          vec3 pt = vec3(cos(ang) * uRx * drift, 0.0, sin(ang) * uRz * drift);
          vec3 rad = normalize(vec3(cos(ang) * uRz, 0.0, sin(ang) * uRx));
          vec3 vert = vec3(0.0, 1.0, 0.0);
          vec3 crossDir = rad * cos(uTilt) + vert * sin(uTilt);
          pt += crossDir * (side * w);
          vUv = vec2(s, side * 0.5 + 0.5);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pt, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uAdditive;
        varying vec2 vUv;

        ${GLSL_NOISE}

        void main() {
          float s = vUv.x;
          float v = (vUv.y - 0.5) * 2.0;
          float across = exp(-v * v * 4.2) * (1.0 - smoothstep(0.68, 1.0, abs(v)));
          float along = smoothstep(0.0, 0.035, s) * pow(1.0 - s, 1.45);

          // Wispy sheared sublimation filaments flowing back from the fragment.
          float f1 = fbm3(vec3(s * 9.5 - uTime * 0.22, v * 5.2, s * 2.0));
          float f2 = snoise(vec3(s * 24.0 - uTime * 0.38, v * 11.0, 1.7));
          float strand = clamp(0.58 + 0.48 * f1 + 0.22 * f2, 0.0, 1.35);

          float coma = exp(-s * 11.0) * exp(-v * v * 2.4) * 1.1;
          float alpha = (across * along * strand + coma * 0.45) * uOpacity;
          if (alpha < 0.004) discard;

          vec3 col;
          if (uAdditive > 0.5) {
            vec3 headCol = vec3(1.16, 1.04, 0.84);
            vec3 midCol = vec3(0.86, 0.80, 0.70);
            vec3 farCol = vec3(0.52, 0.48, 0.44);
            col = mix(headCol, midCol, smoothstep(0.0, 0.28, s));
            col = mix(col, farCol, smoothstep(0.28, 1.0, s));
            col *= (0.72 + 0.50 * strand);
          } else {
            // Subtle cool dusty extinction core (creates the visible transit veil).
            col = mix(vec3(0.07, 0.06, 0.065), vec3(0.02, 0.022, 0.028), s);
          }
          gl_FragColor = vec4(min(col, vec3(2.2)), clamp(alpha, 0.0, 0.92));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    const mesh = new T.Mesh(geo, mat);
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    mesh.userData.still = true;
    orbitGroup.add(mesh);
    tailMats.push(mat);
  }

  const segs = lean ? 56 : 112;
  // Delicate wispy trailing tidal debris ribbons (crossed in 3D) + subtle extinction veil.
  addTailRibbon({ segs, tiltRad: 0.0, startOff: 0.02, endOff: 1.95, w0: 0.075, w1: 0.56, additive: false, opacity: 0.42, renderOrder: 4, label: 'Dust Plane' });
  addTailRibbon({ segs, tiltRad: Math.PI * 0.5, startOff: 0.02, endOff: 1.85, w0: 0.065, w1: 0.40, additive: false, opacity: 0.34, renderOrder: 4, label: 'Dust Vert' });
  addTailRibbon({ segs, tiltRad: 0.0, startOff: 0.0, endOff: 2.15, w0: 0.09, w1: 0.64, additive: true, opacity: 0.34, renderOrder: 6, label: 'Gas Plane' });
  addTailRibbon({ segs, tiltRad: Math.PI * 0.5, startOff: 0.0, endOff: 2.05, w0: 0.08, w1: 0.44, additive: true, opacity: 0.26, renderOrder: 6, label: 'Gas Vert' });
  // Faint leading Roche-lobe tidal wisp ahead of the fragment.
  addTailRibbon({ segs: 36, tiltRad: 0.25, startOff: 0.0, endOff: -0.44, w0: 0.065, w1: 0.20, additive: true, opacity: 0.16, renderOrder: 6, label: 'Leading Wisp' });

  // 2,400 sparkling micro-debris grains swept along the elliptical tidal stream.
  const debrisCount = lean ? 1100 : 2400;
  const rnd = mulberry32(8787);
  const dPos = new Float32Array(debrisCount * 3);
  const dOff = new Float32Array(debrisCount * 4); // (angOffset, radialJitter, vertJitter, size)
  const dCol = new Float32Array(debrisCount * 3);
  const dPh = new Float32Array(debrisCount);

  for (let i = 0; i < debrisCount; i++) {
    const mode = rnd();
    let angOff, radJ, vertJ, sz, lum;
    if (mode < 0.72) {
      // Dense trailing tidal debris stream.
      const s = Math.pow(rnd(), 1.55);
      angOff = s * 2.45;
      const spread = 0.05 + s * 0.56;
      radJ = (rnd() - 0.5) * 2 * spread + s * s * 0.22;
      vertJ = (rnd() - 0.5) * 2 * spread * 0.72;
      sz = 0.018 + Math.pow(rnd(), 3.2) * 0.058 * (1.2 - s * 0.5);
      lum = (0.35 + rnd() * 0.65) * (1.0 - s * 0.55);
    } else if (mode < 0.84) {
      // Compact sparkling coma & leading tidal wisp.
      const s = Math.pow(rnd(), 1.9);
      angOff = -s * 0.52 + (rnd() - 0.5) * 0.06;
      radJ = (rnd() - 0.5) * 0.18 * (0.4 + s);
      vertJ = (rnd() - 0.5) * 0.15 * (0.4 + s);
      sz = 0.02 + Math.pow(rnd(), 2.6) * 0.064;
      lum = 0.55 + rnd() * 0.45;
    } else {
      // Faint remnant grains scattered around the full elliptical ring.
      angOff = rnd() * TAU;
      radJ = (rnd() - 0.5) * 0.42;
      vertJ = (rnd() - 0.5) * 0.18;
      sz = 0.015 + Math.pow(rnd(), 3.4) * 0.036;
      lum = 0.18 + rnd() * 0.34;
    }
    dPos[i * 3] = 0; dPos[i * 3 + 1] = 0; dPos[i * 3 + 2] = 0;
    dOff[i * 4] = angOff;
    dOff[i * 4 + 1] = radJ;
    dOff[i * 4 + 2] = vertJ;
    dOff[i * 4 + 3] = sz;

    const warmMix = rnd() < 0.55 ? 0.62 : 0.18;
    dCol[i * 3] = lum * lerp(0.92, 1.06, warmMix);
    dCol[i * 3 + 1] = lum * lerp(0.89, 0.90, warmMix);
    dCol[i * 3 + 2] = lum * lerp(0.84, 0.68, warmMix);
    dPh[i] = rnd() * TAU;
  }

  const debrisGeo = track(new T.BufferGeometry());
  debrisGeo.setAttribute('position', new T.BufferAttribute(dPos, 3));
  debrisGeo.setAttribute('aOff', new T.BufferAttribute(dOff, 4));
  debrisGeo.setAttribute('aColor', new T.BufferAttribute(dCol, 3));
  debrisGeo.setAttribute('aPhase', new T.BufferAttribute(dPh, 1));
  debrisGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 5.0);

  const debrisMat = track(new T.ShaderMaterial({
    name: 'WD Micro-Debris Stream',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uHeadAngle: { value: Math.PI * 0.5 },
      uTime: { value: 0 },
      uRx: { value: RX },
      uRz: { value: RZ },
      uH: { value: 914 },
      uStarPos: starPosition
    },
    vertexShader: /* glsl */ `
      attribute vec4 aOff;
      attribute vec3 aColor;
      attribute float aPhase;
      uniform float uHeadAngle;
      uniform float uTime;
      uniform float uRx;
      uniform float uRz;
      uniform float uH;
      uniform vec3 uStarPos;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float ang = uHeadAngle + aOff.x + 0.008 * sin(uTime * 0.35 + aPhase);
        vec3 base = vec3(cos(ang) * uRx, 0.0, sin(ang) * uRz);
        vec3 rad = normalize(vec3(cos(ang) * uRz, 0.0, sin(ang) * uRx));
        vec3 p = base + rad * aOff.y + vec3(0.0, aOff.z, 0.0);

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec3 starToP = normalize(wp.xyz - uStarPos);
        vec3 pToCam = normalize(cameraPosition - wp.xyz);
        float fwd = pow(clamp(dot(starToP, pToCam) * 0.5 + 0.5, 0.0, 1.0), 3.0);

        // Crisp subtle specular glint as faceted silicate grains tumble.
        float glint = 0.62 + 0.38 * sin(uTime * 2.6 + aPhase * 3.1)
                    + 0.45 * pow(max(sin(uTime * 1.4 + aPhase * 7.3), 0.0), 16.0);
        vColor = aColor * (0.9 + 0.85 * fwd);
        vAlpha = clamp(glint * (0.48 + 0.42 * fwd), 0.0, 1.0);

        vec4 mv = viewMatrix * wp;
        gl_PointSize = clamp(aOff.w * uH / max(0.8, -mv.z), 1.0, 4.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.6);
        gl_FragColor = vec4(min(vColor, vec3(2.2)), clamp(g * vAlpha * 0.85, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const debrisPts = new T.Points(debrisGeo, debrisMat);
  debrisPts.name = 'WD Micro-Debris Points';
  debrisPts.renderOrder = 7;
  debrisPts.frustumCulled = false;
  debrisPts.userData.still = true;
  orbitGroup.add(debrisPts);

  return {
    group,
    cam: { dist: 6.2, fov: 38, elev: 0.135, az: 0.04, shiftX: 0.24, shiftY: 0.0, driftAz: 0.048, driftEl: 0.014 },
    minScaleZoom: 0.95, maxScaleZoom: 1.15,
    lens: { bloom: 0.28, exposure: 0.98, knee: 0.74, sky: 0.44 },
    configure(rc) {
      wd.applyCase(rc, { forceArchetype: 'white-dwarf', diffraction: 0.48 });
      wd.setRenderOrder(2, 3);
    },
    getStar: () => wd,
    update(phase, time, flux, camera, height, _w, _ws, orbit) {
      wd.body.rotation.y = time * wd.profile.rotSpeed;
      wd.update(time, camera, height);

      orientCrossing(orbitGroup, orbit, -0.14, 0.035);
      // Move planetesimal left-to-right across the +Z front face (decreasing angle goes -X -> +X).
      // Peak graze right at phase = 0.49; trailing debris sits at larger angle (to the left/behind).
      const headAngle = Math.PI * 0.5 - (phase - 0.49) * 1.42;
      rock.position.set(Math.cos(headAngle) * RX, 0, Math.sin(headAngle) * RZ);
      rock.rotation.set(time * 0.42, time * 0.68, time * 0.27);
      pair.sample(camera, wd.body, rock, wd.body.scale.x, rock.scale.x);
      rock.renderOrder = pair.front ? 5 : 1;
      rockMat.uniforms.uTime.value = time;

      for (let i = 0; i < tailMats.length; i++) {
        tailMats[i].uniforms.uHeadAngle.value = headAngle;
        tailMats[i].uniforms.uTime.value = time;
      }
      debrisMat.uniforms.uHeadAngle.value = headAngle;
      debrisMat.uniforms.uTime.value = time;
      debrisMat.uniforms.uH.value = height;

      const dim = pair.front ? pair.overlap * clamp((1 - flux.g) / 0.06, 0, 1) : 0;
      wd.coronaMat.uniforms.uIntensity.value = lerp(1.05, 0.82, dim);
      wd.coronaMat.uniforms.uDiffraction.value = lerp(0.48, 0.34, dim);
    }
  };
}

// ===========================================================================
// STAGE 4: be-star-envelope (oblate spinning star + dust shell)
// ===========================================================================

function buildBeStarEnvelopeStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: be-star-envelope';

  const star = makeStarMesh({
    radius: 1.08,
    bpRp: 0.49,
    tintHex: '#DCE8FF',
    lean,
    name: 'Be-Star Oblate',
    coronaScale: 3.9,
    coronaIntensity: 0.60,
    coronaTight: 5.4,
    intensity: 1.66,
    granuleScale: 5.0,
    granuleContrast: 0.30,
    speed: 0.72,
    limbStrength: 0.92,
    spotActivity: 0.12,
    spotCount: 2,
    seed: 2310,
    oblateXZ: 1.17,
    oblateY: 0.85,
    gravityDark: 0.76,
    track
  });
  group.add(star.root);

  // Nearly edge-on spin axis tilt so the erupting equatorial dust band crosses right in front of the star.
  const sysGroup = new T.Group();
  sysGroup.name = 'Be-Star Decretion System';
  const centre = { value: new T.Vector3() };
  const eyeLocal = new T.Vector3();
  sysGroup.rotation.set(0.105, 0.0, -0.16);
  group.add(sysGroup);
  star.root.rotation.set(0.105, 0.0, -0.16);

  // Wide gossamer glowing gas decretion disk (Additive, back/front split).
  const gasGeo = makeAnnulusXZ(1.26, 5.45, lean ? 96 : 160, lean ? 10 : 18, 0.06, track);
  const makeGasMat = (halfSign, label) => track(new T.ShaderMaterial({
    name: `Be-Star Gas Disk ${label}`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uHalf: { value: halfSign },
      uCenter: centre,
      uDiskColA: { value: new T.Color(PALETTE.ice) },
      uDiskColB: { value: new T.Color(PALETTE.amber) },
      uRingR: { value: 1.48 },
      uErupt: { value: 0 },
      uShown: { value: 1 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalf;
      uniform vec3 uCenter;
      uniform vec3 uDiskColA;
      uniform vec3 uDiskColB;
      uniform float uRingR;
      uniform float uErupt;
      uniform float uShown;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      ${GLSL_NOISE}

      void main() {
        vec3 toCam = normalize(cameraPosition - uCenter);
        float side = dot(vWorldPos - uCenter, toCam);
        float splitW = smoothstep(-0.28, 0.28, side * uHalf);
        if (splitW < 0.004) discard;

        float rFrac = vUv.y;
        float r = mix(1.26, 5.45, rFrac);
        float ang = atan(vLocalPos.z, vLocalPos.x);
        float swirl = ang - uTime * (0.28 / sqrt(max(0.7, r))) + log(r) * 4.4;

        vec3 np = vec3(cos(swirl) * r * 1.1, r * 2.2, sin(swirl) * r * 1.1);
        float f = fbm4(np - vec3(0.0, uTime * 0.08, 0.0));
        float ripples = 0.55 + 0.30 * sin(r * 16.0 - uTime * 1.1 + ang * 2.0 + f * 3.4)
                      + 0.15 * cos(r * 34.0 + ang * 3.0 - f * 2.5);

        float radEnv = smoothstep(0.0, 0.10, rFrac) * exp(-rFrac * 2.35) * (1.0 - smoothstep(0.72, 1.0, rFrac));
        // Subtle luminous shock crest traveling right ahead of the expanding dust ring.
        float shock = gaussian((r - (uRingR + 0.16)) / 0.26) * uErupt * 0.65;

        float alpha = (radEnv * (0.34 + 0.42 * ripples + 0.18 * f) + shock * (0.45 + 0.55 * ripples)) * 0.62 * splitW * uShown;
        if (alpha < 0.004) discard;

        vec3 col = mix(uDiskColA * 1.15, uDiskColB * 0.92, smoothstep(0.18, 0.78, rFrac));
        col += vec3(1.12, 0.62, 0.34) * shock * 0.85;
        gl_FragColor = vec4(min(col, vec3(2.0)), clamp(alpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const gasBackMat = makeGasMat(-1.0, 'Back');
  const gasFrontMat = makeGasMat(1.0, 'Front');
  const gasBack = new T.Mesh(gasGeo, gasBackMat);
  const gasFront = new T.Mesh(gasGeo, gasFrontMat);
  gasBack.renderOrder = 1;
  gasFront.renderOrder = 4;
  sysGroup.add(gasBack, gasFront);

  // Cool dark-reddish erupting equatorial dust ring (NormalBlending, thickens fast at 0.28, expands & shears 0.32..1.0).
  const dustGeo = makeAnnulusXZ(1.28, 5.2, lean ? 96 : 160, lean ? 10 : 18, 0.04, track);
  const makeDustMat = (halfSign, label) => track(new T.ShaderMaterial({
    name: `Be-Star Erupting Dust ${label}`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uHalf: { value: halfSign },
      uCenter: centre,
      uRingR: { value: 1.5 },
      uRingW: { value: 0.36 },
      uErupt: { value: 0 },
      uShear: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalf;
      uniform vec3 uCenter;
      uniform float uRingR;
      uniform float uRingW;
      uniform float uErupt;
      uniform float uShear;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      ${GLSL_NOISE}

      void main() {
        vec3 toCam = normalize(cameraPosition - uCenter);
        float side = dot(vWorldPos - uCenter, toCam);
        float splitW = smoothstep(-0.24, 0.24, side * uHalf);
        if (splitW < 0.004) discard;
        if (uErupt < 0.01) discard;

        float r = mix(1.28, 5.2, vUv.y);
        float ang = atan(vLocalPos.z, vLocalPos.x);
        // Differential shear increases as the dust shell expands outward over >700 days.
        float swirl = ang - uTime * (0.22 / sqrt(r)) + (r - uRingR) * (1.8 + uShear * 5.2);
        vec3 np = vec3(cos(swirl) * r * 1.4, r * 3.1, sin(swirl) * r * 1.4);
        float f = fbm4(np);

        float ringBand = gaussian((r - uRingR - f * 0.24 * (0.4 + uShear)) / uRingW);
        // Secondary sheared wispy tendril trailing inward.
        float tendril = 0.42 * gaussian((r - (uRingR - 0.55 * uShear)) / (uRingW * 1.45)) * uShear;
        float clump = clamp(0.62 + 0.55 * f, 0.0, 1.35);

        float tau = (ringBand + tendril) * clump * uErupt * 2.15;
        float alpha = clamp(1.0 - exp(-tau), 0.0, 0.88) * (1.0 - smoothstep(4.5, 5.2, r)) * splitW;
        if (alpha < 0.008) discard;

        vec3 starToP = normalize(vWorldPos - uCenter);
        vec3 pToCam = normalize(cameraPosition - vWorldPos);
        float fwd = pow(clamp(dot(starToP, pToCam) * 0.5 + 0.5, 0.0, 1.0), 4.2);
        float rim = tau * exp(-tau * 0.95) * 2.4;

        vec3 col = mix(vec3(0.14, 0.042, 0.028), vec3(0.025, 0.008, 0.007), clamp(tau * 0.6, 0.0, 1.0));
        col += vec3(0.96, 0.32, 0.14) * rim * (0.45 + 0.85 * fwd);
        gl_FragColor = vec4(min(col, vec3(1.8)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const dustBackMat = makeDustMat(-1.0, 'Back');
  const dustFrontMat = makeDustMat(1.0, 'Front');
  const dustBack = new T.Mesh(dustGeo, dustBackMat);
  const dustFront = new T.Mesh(dustGeo, dustFrontMat);
  dustBack.renderOrder = 1;
  dustFront.renderOrder = 5;
  sysGroup.add(dustBack, dustFront);

  // Filter harmony: expose the hard-coded warm scatter/shock colours as uniforms so H-alpha can
  // switch them to the monochrome 656.3 nm crimson-rose palette (True Color values unchanged).
  const warmUniform = (mat, name, literal, r, g, b) => {
    mat.uniforms[name] = { value: new T.Color(r, g, b) };
    mat.fragmentShader = `uniform vec3 ${name};\n` + mat.fragmentShader.replace(literal, name);
  };

  // Expanding flared vertical dust torus veil (visibly wraps & dims the equator during peak eruption).
  const veilGeo = track(new T.CylinderGeometry(1.0, 1.0, 0.72, lean ? 64 : 112, 4, true));
  const makeVeilMat = (halfSign, label) => track(new T.ShaderMaterial({
    name: `Be-Star Dust Veil ${label}`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uHalf: { value: halfSign },
      uCenter: centre,
      uErupt: { value: 0 },
      uShear: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalf;
      uniform vec3 uCenter;
      uniform float uErupt;
      uniform float uShear;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vNormalW;

      ${GLSL_NOISE}

      void main() {
        vec3 toCam = normalize(cameraPosition - uCenter);
        float side = dot(vWorldPos - uCenter, toCam);
        float splitW = smoothstep(-0.24, 0.24, side * uHalf);
        if (splitW < 0.004) discard;
        if (uErupt < 0.01) discard;

        // Melt cylinder tangent silhouette edges cleanly so no faint vertical rim line ever appears.
        float ndv = abs(dot(normalize(vNormalW), normalize(cameraPosition - vWorldPos)));
        float edgeFade = smoothstep(0.0, 0.44, ndv);
        if (edgeFade < 0.005) discard;

        float vy = (vUv.y - 0.5) * 2.0;
        float ang = atan(vLocalPos.z, vLocalPos.x) - uTime * 0.24 + vy * uShear * 2.4;
        float f = fbm3(vec3(cos(ang) * 3.8, vy * 3.2, sin(ang) * 3.8));
        float env = exp(-vy * vy * 3.2) * (1.0 - smoothstep(0.65, 1.0, abs(vy)));
        float tau = env * (0.65 + 0.52 * f) * uErupt * 1.45;
        float alpha = clamp(1.0 - exp(-tau), 0.0, 0.72) * splitW * edgeFade;
        if (alpha < 0.008) discard;

        vec3 col = mix(vec3(0.18, 0.055, 0.032), vec3(0.03, 0.01, 0.008), alpha);
        col += vec3(0.95, 0.36, 0.16) * tau * exp(-tau) * 1.4;
        gl_FragColor = vec4(min(col, vec3(1.6)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const veilBackMat = makeVeilMat(-1.0, 'Back');
  const veilFrontMat = makeVeilMat(1.0, 'Front');
  const veilBack = new T.Mesh(veilGeo, veilBackMat);
  const veilFront = new T.Mesh(veilGeo, veilFrontMat);
  veilBack.renderOrder = 1;
  veilFront.renderOrder = 6;
  sysGroup.add(veilBack, veilFront);

  // Subtle swirling outflow gas/dust motes.
  const moteCount = lean ? 440 : 960;
  const rnd = mulberry32(2319);
  const mPos = new Float32Array(moteCount * 3);
  const mSz = new Float32Array(moteCount);
  const mCol = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = rnd() * TAU;
    const r = 1.45 + Math.pow(rnd(), 1.1) * 3.9;
    mPos[i * 3] = Math.cos(a) * r;
    mPos[i * 3 + 1] = (rnd() - 0.5) * 0.24 * (0.5 + r / 5.0);
    mPos[i * 3 + 2] = Math.sin(a) * r;
    mSz[i] = 0.022 + Math.pow(rnd(), 3.0) * 0.056;
    const w = 0.45 + rnd() * 0.55;
    mCol[i * 3] = w; mCol[i * 3 + 1] = w; mCol[i * 3 + 2] = w;
  }
  const moteGeo = track(new T.BufferGeometry());
  moteGeo.setAttribute('position', new T.BufferAttribute(mPos, 3));
  moteGeo.setAttribute('aSize', new T.BufferAttribute(mSz, 1));
  moteGeo.setAttribute('aColor', new T.BufferAttribute(mCol, 3));
  const moteMat = track(new T.ShaderMaterial({
    name: 'Be-Star Outflow Motes',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uH: { value: 914 }, uTime: { value: 0 }, uTint: { value: new T.Color(PALETTE.ice) }, uShown: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute vec3 aColor;
      uniform float uH;
      uniform float uTime;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        float r = length(position.xz);
        float a = atan(position.z, position.x) + uTime * (0.24 / sqrt(r));
        vec3 p = vec3(cos(a) * r, position.y, sin(a) * r);
        vColor = aColor;
        vFade = (1.0 - smoothstep(1.6, 5.4, r));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * uH / max(1.0, -mv.z), 1.0, 3.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform float uShown;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.4);
        gl_FragColor = vec4(vColor * uTint, clamp(g * vFade * 0.42 * uShown, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const motes = new T.Points(moteGeo, moteMat);
  motes.renderOrder = 4;
  sysGroup.add(motes);
  for (const m of [gasBackMat, gasFrontMat]) warmUniform(m, 'uShockCol', 'vec3(1.12, 0.62, 0.34)', 1.12, 0.62, 0.34);
  for (const m of [dustBackMat, dustFrontMat]) warmUniform(m, 'uRimCol', 'vec3(0.96, 0.32, 0.14)', 0.96, 0.32, 0.14);
  for (const m of [veilBackMat, veilFrontMat]) warmUniform(m, 'uRimCol', 'vec3(0.95, 0.36, 0.16)', 0.95, 0.36, 0.16);
  const beColA = new T.Color('#7AB4FF');
  const beColB = new T.Color(0.88, 0.46, 0.28);
  let beFilter = null, reddish = false, brightens = false;
  const applyBeFilter = (mode) => {
    beFilter = mode;
    const ha = mode === 'halpha';
    // Be decretion discs are the classic H-alpha emitters (Rivinius et al. 2013): glow rose, never blue.
    const a = ha ? new T.Color('#ff9cb4') : reddish ? new T.Color('#ff9a62') : beColA;
    const b = ha ? new T.Color('#b81c36') : reddish ? new T.Color('#c2452a') : beColB;
    for (const m of [gasBackMat, gasFrontMat]) {
      m.uniforms.uDiskColA.value.copy(a);
      m.uniforms.uDiskColB.value.copy(b);
      if (ha) m.uniforms.uShockCol.value.setRGB(1.20, 0.30, 0.42); else m.uniforms.uShockCol.value.setRGB(1.12, 0.62, 0.34);
    }
    for (const m of [dustBackMat, dustFrontMat]) {
      if (ha) m.uniforms.uRimCol.value.setRGB(0.92, 0.16, 0.26); else m.uniforms.uRimCol.value.setRGB(0.96, 0.32, 0.14);
    }
    for (const m of [veilBackMat, veilFrontMat]) {
      if (ha) m.uniforms.uRimCol.value.setRGB(0.90, 0.18, 0.28); else m.uniforms.uRimCol.value.setRGB(0.95, 0.36, 0.16);
    }
    moteMat.uniforms.uTint.value.copy(a);
    // Coronagraph: the focal-plane occulter blocks everything inside its radius, foreground disc included,
    // so front disc layers must render below the occulter (renderOrder 5 = star coronaOrd + 2).
    const cor = mode === 'coronagraph';
    gasFront.renderOrder = 4;
    dustFront.renderOrder = cor ? 4 : 5;
    veilFront.renderOrder = cor ? 4 : 6;
  };

  return {
    group,
    // Nearly edge-on inclination matching a real dimming Be-star eclipse across the sightline.
    cam: { dist: 8.8, fov: 38, elev: 0.092, az: 0.0, shiftX: 0.25, shiftY: 0.0, driftAz: 0.040, driftEl: 0.012 },
    minScaleZoom: 0.82, maxScaleZoom: 1.45,
    lens: { bloom: 0.28, exposure: 0.96, knee: 0.74, sky: 0.42 },
    configure(rc) {
      const isWarm = rc.bp_rp > 0.85;
      const isDeepBlue = rc.bp_rp < 0.25 || rc.raw?.colour_badge === 'bluer-when-fainter';
      const h = hashString(rc.raw?.source_id || rc.id);
      const roll = -0.16 + ((h % 7) - 3) * 0.04;
      const pitch = 0.105 + (((h >> 3) % 5) - 2) * 0.015;
      brightens = gasAddsLight(rc);
      sysGroup.rotation.set(pitch, 0.0, roll);
      star.root.rotation.set(pitch, 0.0, roll);
      const prof = star.applyCase(rc, { oblateXZ: 1.09, oblateY: 0.92, gravityDark: 0.58, diffraction: 0 });
      star.setRenderOrder(2, 3);
      if (isWarm) {
        star.bodyMat.uniforms.uPoleTint.value.setRGB(1.25, 1.12, 0.92);
        star.bodyMat.uniforms.uEqTint.value.setRGB(0.88, 0.56, 0.30);
      } else {
        star.bodyMat.uniforms.uPoleTint.value.copy(prof.cPoleTint);
        star.bodyMat.uniforms.uEqTint.value.copy(prof.cEqTint);
      }
      const colA = isWarm ? new T.Color('#E8A458') : isDeepBlue ? new T.Color('#5A98FF') : new T.Color('#7AB4FF');
      const colB = isWarm ? new T.Color(PALETTE.amber) : isDeepBlue ? new T.Color(0.32, 0.52, 0.96) : new T.Color(0.88, 0.46, 0.28);
      beColA.copy(colA);
      beColB.copy(colB);
      applyBeFilter(getGlobalStarFilter());
    },
    getStar: () => star,
    update(phase, time, flux, camera, height, _w, _ws, orbit) {
      star.body.rotation.y = time * star.profile.rotSpeed;
      star.update(time, camera, height);
      star.body.getWorldPosition(centre.value);
      let coverage = 1;
      if (camera) {
        sysGroup.getWorldQuaternion(TMP_QUAT).invert();
        eyeLocal.setFromMatrixPosition(camera.matrixWorld).sub(centre.value).applyQuaternion(TMP_QUAT).normalize();
        coverage = (1 - smoothstep(0.30, 0.85, Math.abs(eyeLocal.y))) * (orbit?.outside ?? 1);
      }

      const env = beStarEnvelope(phase);
      // A star that grows brighter shows glowing gas only and no dust. glow = { gas, burst }, 0 to 1, says how much of the disc is there and how strongly fresh gas glows. The film sets it itself.
      const glow = orbit?.glow ?? (brightens ? { gas: 1, burst: env } : null), erupt = glow ? 0 : Math.max(0.04, env);
      for (const m of [gasBackMat, gasFrontMat, moteMat]) m.uniforms.uShown.value = glow ? glow.gas : 1;
      dustBack.visible = dustFront.visible = veilBack.visible = veilFront.visible = !glow;
      gasBack.visible = gasFront.visible = motes.visible = !glow || glow.gas > 0.004;
      const expandT = phase <= 0.32 ? 0 : (phase - 0.32) / 0.68;
      const ringR = phase < 0.22 ? 1.38
        : phase <= 0.32 ? lerp(1.38, 1.62, smootherstep(0.22, 0.32, phase))
        : lerp(1.62, 4.45, Math.pow(expandT, 0.78));
      const ringW = lerp(0.32, 0.88, expandT);
      const shear = Math.pow(expandT, 0.85);

      gasBackMat.uniforms.uTime.value = time;
      gasFrontMat.uniforms.uTime.value = time;
      gasBackMat.uniforms.uRingR.value = ringR;
      gasFrontMat.uniforms.uRingR.value = ringR;
      gasBackMat.uniforms.uErupt.value = gasFrontMat.uniforms.uErupt.value = glow ? glow.burst : erupt;

      dustBackMat.uniforms.uTime.value = time;
      dustFrontMat.uniforms.uTime.value = time;
      dustBackMat.uniforms.uRingR.value = ringR;
      dustFrontMat.uniforms.uRingR.value = ringR;
      dustBackMat.uniforms.uRingW.value = ringW;
      dustFrontMat.uniforms.uRingW.value = ringW;
      dustBackMat.uniforms.uErupt.value = erupt;
      dustFrontMat.uniforms.uErupt.value = erupt;
      dustBackMat.uniforms.uShear.value = shear;
      dustFrontMat.uniforms.uShear.value = shear;

      const veilY = lerp(0.75, 1.25, expandT);
      veilBack.scale.set(ringR, veilY, ringR);
      veilFront.scale.set(ringR, veilY, ringR);
      veilBackMat.uniforms.uTime.value = time;
      veilFrontMat.uniforms.uTime.value = time;
      veilBackMat.uniforms.uErupt.value = erupt * (1 - 0.35 * expandT);
      veilFrontMat.uniforms.uErupt.value = erupt * (1 - 0.35 * expandT);
      veilBackMat.uniforms.uShear.value = shear;
      veilFrontMat.uniforms.uShear.value = shear;

      moteMat.uniforms.uTime.value = time;
      moteMat.uniforms.uH.value = height;
      const fMode = getGlobalStarFilter();
      if (fMode !== beFilter || reddish !== !!glow) { reddish = !!glow; applyBeFilter(fMode); } // the extra light was reddish

      const dip = clamp(1 - flux.g, 0, 0.35);
      transmitDust(star, flux, coverage, 'be-star-envelope');
      star.coronaMat.uniforms.uIntensity.value = lerp(1.0, 0.72, coverage * clamp(dip / 0.16, 0, 1)) * (glow ? Math.max(1, flux.g) : 1);
    }
  };
}

// ===========================================================================
// STAGE 4B: brightening-outburst (diffuse asymmetric glowing gas outburst shell - NOT a ring!)
// ===========================================================================

function buildBrighteningOutburstStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: brightening-outburst';

  const star = makeStarMesh({
    radius: 1.08,
    bpRp: 0.25,
    tintHex: '#D6E6FF',
    lean,
    name: 'Outburst Hot Star',
    coronaScale: 4.4,
    coronaIntensity: 0.72,
    coronaTight: 4.6,
    intensity: 1.68,
    granuleScale: 5.2,
    granuleContrast: 0.28,
    speed: 0.92,
    limbStrength: 0.88,
    spotActivity: 0.10,
    spotCount: 2,
    seed: 3914,
    oblateXZ: 1.11,
    oblateY: 0.90,
    gravityDark: 0.50,
    track
  });
  group.add(star.root);

  const envGroup = new T.Group();
  envGroup.name = 'Asymmetric Outburst Envelope';
  group.add(envGroup);

  // Two turbulent 3D H-alpha emission shells (fast fbm3 single-warp + soft silhouette fade -> crisp filaments & 60 FPS!).
  const shellFrag = /* glsl */ `
    uniform float uTime;
    uniform float uBurst;
    uniform float uFreq;
    uniform float uSeed;
    uniform float uGain;
    uniform vec3 uColInner;
    uniform vec3 uColOuter;
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying vec3 vLocalDir;

    ${GLSL_NOISE}

    void main() {
      vec3 vDir = normalize(cameraPosition - vWorldPos);
      float ndv = abs(dot(normalize(vNormalW), vDir));
      // Softly fade both outer sphere silhouette and dead center so deep space breathes through between filaments.
      float shellMask = smoothstep(0.02, 0.54, ndv) * pow(1.0 - ndv * 0.68, 1.65);
      if (shellMask < 0.005) discard;

      vec3 p = vLocalDir * uFreq + vec3(uSeed, -uTime * 0.075, uTime * 0.048);
      float w1 = snoise(p * 1.15 + vec3(2.4, -5.1, 1.3));
      float w2 = snoise(p * 1.15 + vec3(-4.2, 3.7, 6.1));
      float n = fbm3(p + vec3(w1 * 0.68, w2 * 0.68, (w1 - w2) * 0.42));
      // Strong directional asymmetry so the outburst erupts unevenly instead of forming a round glowing ball.
      float lobe = clamp(dot(vLocalDir, normalize(vec3(0.72, 0.34, 0.28))), -1.0, 1.0);
      float counter = clamp(dot(vLocalDir, normalize(vec3(-0.66, -0.28, 0.36))), -1.0, 1.0);
      float asym = 0.22 + 0.92 * smoothstep(-0.25, 0.85, lobe) + 0.42 * smoothstep(0.05, 0.90, counter);
      float fil = clamp((n + 0.14) * 1.18, 0.0, 1.25);
      float alpha = clamp(shellMask * pow(fil, 2.2) * asym * uGain * mix(0.18, 0.95, uBurst), 0.0, 0.72);
      if (alpha < 0.005) discard;

      vec3 col = mix(uColInner * 0.92, uColOuter * 1.15, clamp(0.45 + (1.0 - ndv) * 0.48 + uBurst * 0.18, 0.0, 1.0));
      gl_FragColor = vec4(min(col, vec3(1.65)), alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const makeShellMat = (label, freq, seed, sideMode, baseGain) => track(new T.ShaderMaterial({
    name: `Outburst Gas Shell ${label}`,
    side: sideMode,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBurst: { value: 0.6 },
      uFreq: { value: freq },
      uSeed: { value: seed },
      uGain: { value: baseGain },
      uColInner: { value: new T.Color('#DCE8FF') },
      uColOuter: { value: new T.Color('#E86F4C') }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: shellFrag
  }));

  const shellGeo = track(new T.SphereGeometry(1.0, lean ? 36 : 64, lean ? 24 : 44));
  const shellDefs = [
    { r: [2.55, 1.75, 2.25], rot: [0.22, 0.30, -0.24], freq: 2.5, seed: 3.1, side: T.FrontSide, gain: 0.42, order: 4 },
    { r: [3.95, 2.65, 3.35], rot: [-0.18, -0.45, 0.32], freq: 1.9, seed: 9.7, side: T.BackSide,  gain: 0.36, order: 1 }
  ];
  const shells = shellDefs.map((d, i) => {
    const mat = makeShellMat(`${i}`, d.freq, d.seed, d.side, d.gain);
    const mesh = new T.Mesh(shellGeo, mat);
    mesh.name = `Outburst Gas Shell ${i}`;
    mesh.scale.set(d.r[0], d.r[1], d.r[2]);
    mesh.rotation.set(d.rot[0], d.rot[1], d.rot[2]);
    mesh.renderOrder = d.order;
    envGroup.add(mesh);
    return { mesh, mat, baseR: d.r };
  });

  // Four stretched, strongly asymmetric billowing glowing outburst plumes (fast fbm3, zero mirror symmetry).
  const plumeGeo = track(new T.PlaneGeometry(1, 1, 1, 1));
  const plumeSpecs = [
    // [bx, by, bz, sizeX, sizeY, freq, seed, warmMix, gain, isBack]
    [ 1.65,  0.68, -0.85, 5.8, 3.4, 2.15,  4.2, 0.86, 0.56, true],
    [-1.78, -0.52, -0.55, 5.2, 3.1, 2.35, 11.8, 0.72, 0.44, true],
    [ 0.92, -0.95,  0.95, 4.0, 2.8, 2.45, 17.5, 0.92, 0.32, false],
    [-0.85,  0.96,  0.65, 3.6, 2.5, 2.25, 22.1, 0.58, 0.26, false]
  ];
  const plumes = plumeSpecs.map(([bx, by, bz, sizeX, sizeY, freq, seed, warmMix, gain, isBack], idx) => {
    const mat = track(new T.ShaderMaterial({
      name: `Outburst Plume ${idx}`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uBurst: { value: 0.6 },
        uFreq: { value: freq },
        uSeed: { value: seed },
        uWarm: { value: warmMix },
        uGain: { value: gain },
        uColCool: { value: new T.Color('#DCE8FF') },
        uColWarm: { value: new T.Color('#E86F4C') },
        uColAmber: { value: new T.Color('#F5B084') }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uBurst;
        uniform float uFreq;
        uniform float uSeed;
        uniform float uWarm;
        uniform float uGain;
        uniform vec3 uColCool;
        uniform vec3 uColWarm;
        uniform vec3 uColAmber;
        varying vec2 vUv;

        ${GLSL_NOISE}

        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float r = length(q);
          if (r > 1.0) discard;

          vec3 p = vec3(q * uFreq, uTime * 0.045 + uSeed);
          vec2 w = vec2(snoise(p * 1.2 + vec3(3.1, 7.4, 0.0)), snoise(p * 1.2 + vec3(6.8, -2.9, 5.2)));
          float n = fbm3(p + vec3(w * 0.72, 0.0));
          float radial = (1.0 - smoothstep(0.12, 0.98, r + n * 0.34)) * (1.0 - smoothstep(0.78, 1.0, r));
          float wisp = clamp((n + 0.16) * 1.24, 0.0, 1.3);
          float alpha = clamp(radial * radial * pow(wisp, 2.1) * uGain * mix(0.14, 1.0, uBurst), 0.0, 0.68);
          if (alpha < 0.004) discard;

          vec3 midCol = mix(uColCool, uColWarm, clamp(uWarm + uBurst * 0.16, 0.0, 1.0));
          vec3 col = mix(midCol, uColAmber, smoothstep(0.15, 0.85, wisp) * 0.45);
          gl_FragColor = vec4(min(col, vec3(1.85)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    const mesh = new T.Mesh(plumeGeo, mat);
    mesh.name = `Outburst Plume ${idx}`;
    mesh.position.set(bx, by, bz);
    mesh.scale.set(sizeX, sizeY, 1);
    mesh.renderOrder = isBack ? 1 : 4 + idx;
    envGroup.add(mesh);
    return { mesh, mat, bx, by, bz, sizeX, sizeY };
  });

  // Radial outward-streaming plasma motes (NOT orbiting in a flat Saturn plane!).
  const moteCount = lean ? 320 : 680;
  const rnd = mulberry32(3918);
  const mDir = new Float32Array(moteCount * 3);
  const mSz = new Float32Array(moteCount);
  const mSeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    const u = rnd() * 2 - 1;
    const phi = rnd() * TAU;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    // Gently broader spherical distribution with subtle equatorial richness.
    mDir[i * 3] = s * Math.cos(phi) * 1.15;
    mDir[i * 3 + 1] = u * 0.82;
    mDir[i * 3 + 2] = s * Math.sin(phi) * 1.15;
    mSz[i] = 0.022 + Math.pow(rnd(), 3.0) * 0.056;
    mSeed[i] = rnd();
  }
  const moteGeo = track(new T.BufferGeometry());
  moteGeo.setAttribute('position', new T.BufferAttribute(mDir, 3));
  moteGeo.setAttribute('aSize', new T.BufferAttribute(mSz, 1));
  moteGeo.setAttribute('aSeed', new T.BufferAttribute(mSeed, 1));
  const moteMat = track(new T.ShaderMaterial({
    name: 'Outburst Radial Motes',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uH: { value: 914 }, uTime: { value: 0 }, uBurst: { value: 0.6 } },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aSeed;
      uniform float uH;
      uniform float uTime;
      uniform float uBurst;
      varying float vLife;
      void main() {
        float speed = 0.045 + 0.055 * fract(aSeed * 13.7);
        float life = fract(aSeed + uTime * speed * mix(0.6, 1.35, uBurst));
        float r = mix(1.18, 4.95, pow(life, 0.78));
        vec3 p = position * r;
        vLife = sin(life * 3.14159265) * mix(0.32, 1.0, uBurst);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * uH / max(1.0, -mv.z), 1.0, 3.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.2);
        vec3 col = mix(vec3(0.86, 0.92, 1.0), vec3(0.95, 0.56, 0.38), 0.62);
        gl_FragColor = vec4(col, clamp(g * vLife * 0.44, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const motes = new T.Points(moteGeo, moteMat);
  motes.renderOrder = 4;
  envGroup.add(motes);

  const shock = makeShockShell(lean, track);
  shock.mesh.visible = false;
  group.add(shock.mesh);

  const qInv = new T.Quaternion();
  const flareDir = new T.Vector3(0.46, 0.24, 0.85).normalize();
  let peakScale = 0.38;
  let isSurge = false;
  let isFlareMode = false;
  let isBluerBurst = false;
  let envelopeYaw = 0;

  return {
    group,
    // Moderate non-edge-on inclination matching brightening Be-star outbursts (emission envelope adds flux, does not eclipse).
    cam: { dist: 8.8, fov: 38, elev: 0.20, az: -0.06, shiftX: 0.25, shiftY: 0.0, driftAz: 0.042, driftEl: 0.015 },
    minScaleZoom: 0.78, maxScaleZoom: 1.50,
    lens: { bloom: 0.30, exposure: 0.96, knee: 0.70, sky: 0.40 },
    configure(rc) {
      isSurge = (rc.raw?.n_episodes ?? 0) === 1 && (rc.raw?.duration_min_d ?? 0) > 40;
      const dur = Number(rc.raw?.duration_min_d);
      const phys = estimateStarPhysics(rc);
      const isDwarfOrUnknown = !phys.sizeKnown || phys.lumClass === 'V';
      isFlareMode = rc.stageType === 'flare-star'
        || rc.raw?.outburstMode === 'superflare'
        || (isDwarfOrUnknown && rc.bp_rp >= 1.45 && Number.isFinite(dur) && dur < 5.0);
      isBluerBurst = isFlareMode || rc.raw?.colour_badge === 'bluer-when-brighter' || (Number.isFinite(rc.bpDepth) && Number.isFinite(rc.rpDepth) && rc.bpDepth > rc.rpDepth * 1.15);
      peakScale = Math.max(0.20, (rc.peak || 1.37) - 1.0);

      const prof = isFlareMode
        ? star.applyCase(rc, { frontBiasedSpots: true, spotActivity: Math.max(0.95, phys.lumClass === 'V' ? 1.15 : 0.72) })
        : star.applyCase(rc);
      star.setRenderOrder(2, 3);
      star.setRadius((isFlareMode ? 1.38 : 1.16) * prof.radiusMul);

      const h = hashString(rc.raw?.source_id || rc.id);
      flareDir.set(0.32 + ((h % 7) / 6 - 0.5) * 0.45, 0.18 + (((h >> 3) % 7) / 6 - 0.5) * 0.42, 0.84).normalize();
      shock.mesh.visible = isFlareMode;
      shock.mat.uniforms.uColor.value.setRGB(0.62, 1.15, 2.35);

      envGroup.rotation.set(
        isSurge ? -0.18 : isBluerBurst ? 0.22 : 0.14,
        isSurge ? 0.55 : isBluerBurst ? -0.42 : -0.12,
        isSurge ? 0.26 : isBluerBurst ? 0.18 : -0.14
      );
      envelopeYaw = envGroup.rotation.y;
      const outerHex = isFlareMode ? '#4A9BFF' : isBluerBurst ? '#5B9BE0' : (isSurge ? '#C9442E' : '#CF5638');
      const innerHex = isFlareMode ? '#DCEBFF' : isBluerBurst ? '#CFE3FF' : '#9CC4FF';
      const accentHex = isFlareMode ? '#9ECAF8' : isBluerBurst ? '#9ECAF8' : '#F59B62';
      for (const sh of shells) {
        sh.mat.uniforms.uColInner.value.set(innerHex);
        sh.mat.uniforms.uColOuter.value.set(outerHex);
        sh.mesh.visible = !isFlareMode;
      }
      for (const pl of plumes) {
        pl.mat.uniforms.uColCool.value.set(innerHex);
        pl.mat.uniforms.uColWarm.value.set(outerHex);
        pl.mat.uniforms.uColAmber.value.set(accentHex);
      }
    },
    getStar: () => star,
    update(phase, time, flux, camera, height) {
      const flareAngle = (phase - 0.5) * 0.44;
      star.body.rotation.y = isFlareMode ? flareAngle : time * star.profile.rotSpeed;
      star.update(time, camera, height);

      // Drive outburst brightness directly from measured normalized flux (0 = quiet baseline, 1 = peak flare).
      const rawGain = clamp((flux.g - 1.0) / peakScale, 0, 1.35);
      const burst = clamp(Math.pow(rawGain, 0.74), 0, 1.25);

      // Replaying the same instant must place the ejected gas on the same
      // side of the star independently of the number of frames drawn.
      envGroup.rotation.y = envelopeYaw + (isFlareMode ? flareAngle : time * 0.03);
      envGroup.updateMatrixWorld(false);
      if (camera) envGroup.getWorldQuaternion(qInv).invert();

      const swell = lerp(0.86, 1.26, burst);
      for (let i = 0; i < shells.length; i++) {
        const sh = shells[i];
        sh.mat.uniforms.uTime.value = time;
        sh.mat.uniforms.uBurst.value = burst;
        const s = swell * (1 + Math.sin(time * 0.45 + i * 1.3) * 0.025);
        sh.mesh.scale.set(sh.baseR[0] * s, sh.baseR[1] * s, sh.baseR[2] * s);
      }

      const pSwell = lerp(0.82, 1.30, burst);
      for (let i = 0; i < plumes.length; i++) {
        const pl = plumes[i];
        pl.mat.uniforms.uTime.value = time;
        pl.mat.uniforms.uBurst.value = isFlareMode ? burst * 0.65 : burst;
        pl.mesh.position.set(pl.bx * lerp(0.78, 1.22, burst), pl.by * lerp(0.78, 1.22, burst), pl.bz);
        pl.mesh.scale.set(pl.sizeX * pSwell, pl.sizeY * pSwell, 1);
        if (camera) pl.mesh.quaternion.copy(qInv).multiply(camera.quaternion);
      }

      moteMat.uniforms.uTime.value = time;
      moteMat.uniforms.uH.value = height;
      moteMat.uniforms.uBurst.value = burst;

      // Sync outburst FX palette strictly to active spectral filter (no electric-blue smoke in 656.3 nm H-alpha!).
      const fMode = getGlobalStarFilter();
      const isHa = fMode === 'halpha';
      const isCor = fMode === 'coronagraph';
      if (isHa) {
        shock.mat.uniforms.uColor.value.setRGB(1.85, 0.28, 0.44);
        for (const sh of shells) { sh.mat.uniforms.uColInner.value.set('#ff9cb4'); sh.mat.uniforms.uColOuter.value.set('#9c162c'); }
        for (const pl of plumes) { pl.mat.uniforms.uColCool.value.set('#ff9cb4'); pl.mat.uniforms.uColWarm.value.set('#b81c36'); pl.mat.uniforms.uColAmber.value.set('#e84460'); }
      } else {
        shock.mat.uniforms.uColor.value.setRGB(0.62, 1.15, 2.35);
        const outerHex = isFlareMode ? '#4A9BFF' : isBluerBurst ? '#5B9BE0' : (isSurge ? '#C9442E' : '#CF5638');
        const innerHex = isFlareMode ? '#DCEBFF' : isBluerBurst ? '#CFE3FF' : '#9CC4FF';
        const accentHex = isFlareMode ? '#9ECAF8' : isBluerBurst ? '#9ECAF8' : '#F59B62';
        for (const sh of shells) { sh.mat.uniforms.uColInner.value.set(innerHex); sh.mat.uniforms.uColOuter.value.set(outerHex); }
        for (const pl of plumes) { pl.mat.uniforms.uColCool.value.set(innerHex); pl.mat.uniforms.uColWarm.value.set(outerHex); pl.mat.uniforms.uColAmber.value.set(accentHex); }
      }
      if (isFlareMode) {
        const wave = clamp((phase - 0.38) / 0.52, 0, 1);
        star.setFlare(clamp(burst * 1.15 + 0.15, 0, 1.35), { wave, dir: flareDir, erupt: clamp(burst * 0.92, 0, 1.05) });
        if (isCor) star.setCmePhase?.(wave, flareDir);
        const sr = star.baseRadius * lerp(1.12, 2.55, Math.pow(wave, 0.72));
        shock.mesh.visible = !isCor;
        shock.mesh.scale.setScalar(sr);
        shock.mat.uniforms.uTime.value = time;
        shock.mat.uniforms.uOpacity.value = Math.sin(wave * Math.PI) * (0.28 + 0.58 * burst);
      } else {
        star.setErupt(clamp(burst * 0.42, 0, 0.60));
      }

      // Calibrated HDR surge so the star blazes dramatically without washing out crimson/sapphire hue.
      star.bodyMat.uniforms.uIntensity.value = isFlareMode
        ? lerp(0.88, 1.04, burst)
        : lerp(0.92, isSurge ? 1.16 : 1.10, burst);
      star.coronaMat.uniforms.uIntensity.value = isCor ? lerp(0.95, 1.35, burst) : lerp(0.85, isSurge ? 1.38 : 1.25, burst);
      if (isHa) {
        star.coronaMat.uniforms.uTransmitTint.value.setRGB(1.0, 1.0, 1.0);
      } else {
        star.coronaMat.uniforms.uTransmitTint.value.setRGB(
          lerp(0.96, isFlareMode ? 0.90 : 1.12, burst),
          lerp(0.98, 0.98, burst),
          lerp(1.04, isFlareMode ? 1.28 : 0.88, burst)
        );
      }
    }
  };
}

// ===========================================================================
// STAGE 5: microlensing (template - real-time Einstein ring!)
// ===========================================================================

function buildMicrolensingStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: microlensing';

  const quadGeo = track(new T.PlaneGeometry(2, 2));
  const quadMat = track(new T.ShaderMaterial({
    name: 'Microlensing Paczynski Field',
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uPhase: { value: 0.5 },
      uTime: { value: 0 },
      uAspect: { value: 1920 / 914 },
      uWidescreen: { value: 1.0 },
      uU0: { value: 0.278 },
      uThetaE: { value: 0.235 },
      uPan: { value: new T.Vector2(0, 0) },
      uZoom: { value: 1.0 },
      uLean: { value: lean ? 1.0 : 0.0 },
      uPixelSize: { value: 1.0 / 914.0 },
      uSeed: { value: 197.0 },
      uSourceCol: { value: new T.Color('#FFC278') }
    },
    vertexShader: /* glsl */ `
      uniform vec2 uShift;
      varying vec2 vUv;
      void main() {
        vUv = (position.xy + uShift) * 0.5 + 0.5;
        // Sit just in front of far plane so it draws cleanly after the Panorama (-480).
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPhase;
      uniform float uTime;
      uniform float uAspect;
      uniform float uWidescreen;
      uniform float uU0;
      uniform float uThetaE;
      uniform vec2 uPan;
      uniform float uZoom;
      uniform float uLean;
      uniform float uPixelSize;
      uniform float uSeed;
      uniform vec3 uSourceCol;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345) + uSeed * 0.013);
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      vec3 hash23(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + uSeed * 0.007);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xxy + p3.yzz) * p3.zyx);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm2(vec2 p) {
        float s = 0.0;
        float a = 0.5;
        mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
        s += a * vnoise(p); p = m * p * 2.02 + vec2(11.3, 4.7); a *= 0.5;
        s += a * vnoise(p); p = m * p * 2.03 + vec2(-5.1, 9.2); a *= 0.5;
        s += a * vnoise(p); p = m * p * 2.01 + vec2(3.4, -7.8); a *= 0.5;
        s += a * vnoise(p);
        return s;
      }

      // Realistic Galactic-bulge stellar tint (mostly warm K/G/M giants + occasional crisp A/F star).
      vec3 bulgeStarColor(float t) {
        vec3 coolBlue = vec3(0.68, 0.84, 1.08);
        vec3 ivory    = vec3(1.02, 0.98, 0.92);
        vec3 gold     = vec3(1.08, 0.82, 0.52);
        vec3 amber    = vec3(1.04, 0.54, 0.28);
        if (t < 0.14) return mix(coolBlue, ivory, t / 0.14);
        if (t < 0.56) return mix(ivory, gold, (t - 0.14) / 0.42);
        return mix(gold, amber, (t - 0.56) / 0.44);
      }

      // Seam-free 3x3 jittered pinpoint star layer evaluated in the lensed source plane beta.
      vec3 starLayer3x3(vec2 beta, float scale, float sizeMul, float brightMul, float density, float softPx, float layerOff) {
        vec2 g = beta * scale + vec2(layerOff, layerOff * 1.73);
        vec2 id = floor(g);
        vec2 f = fract(g);
        vec3 acc = vec3(0.0);
        float minR = max(0.012, softPx * scale * 0.72);

        for (int oy = -1; oy <= 1; oy++) {
          for (int ox = -1; ox <= 1; ox++) {
            vec2 off = vec2(float(ox), float(oy));
            vec3 h = hash23(id + off);
            if (h.z > density) continue;
            vec2 sp = off + vec2(0.16) + h.xy * 0.68;
            vec2 diff = f - sp;
            float d2 = dot(diff, diff);
            float lum = pow(fract(h.z * 37.17), 3.6);
            float rad = max(minR, (0.018 + lum * 0.044) * sizeMul);
            float core = exp(-d2 / (rad * rad));
            float halo = exp(-d2 / (rad * rad * 11.0)) * 0.22 * (0.2 + lum);
            // Exclude stars overlapping right on top of the hero source star at beta = (0,0).
            vec2 starBeta = (id + sp - vec2(layerOff, layerOff * 1.73)) / scale;
            float clearHero = smoothstep(0.032, 0.095, length(starBeta));
            acc += bulgeStarColor(fract(h.x * 19.7 + h.y * 7.3))
                 * (core + halo) * (0.18 + lum * 1.45) * brightMul * clearHero;
          }
        }
        return acc;
      }

      // Fast 1x1 jittered layer for faint distant unresolved bulge dust-stars.
      vec3 starLayer1x1(vec2 beta, float scale, float brightMul, float density, float softPx, float layerOff) {
        vec2 g = beta * scale + vec2(layerOff, layerOff * 0.61);
        vec2 id = floor(g);
        vec2 f = fract(g);
        vec3 h = hash23(id);
        if (h.z > density) return vec3(0.0);
        vec2 sp = vec2(0.24) + h.xy * 0.52;
        vec2 diff = f - sp;
        float d2 = dot(diff, diff);
        float lum = pow(fract(h.z * 53.7), 2.8);
        float rad = max(0.018, max(softPx * scale * 0.85, (0.022 + lum * 0.036)));
        float core = exp(-d2 / (rad * rad));
        return bulgeStarColor(fract(h.x * 13.3 + h.y * 29.1)) * core * (0.10 + lum * 0.72) * brightMul;
      }

      void main() {
        // Place hero slightly left of center (~39.5% from left) so right HUD never covers it.
        float shiftX = -0.105 * uWidescreen * min(uAspect, 2.2);
        vec2 theta = vec2((vUv.x - 0.5) * uAspect - shiftX, vUv.y - 0.5);
        float screenR = length(vec2((vUv.x - 0.5) * 1.25, vUv.y - 0.5));

        theta = theta * uZoom - uPan;
        float px = uPixelSize * uZoom;

        // Invisible dark compact foreground lens gliding horizontally across at impact parameter u0.
        vec2 lensPos = vec2((uPhase - 0.5) * 2.4, uU0) * uThetaE;
        vec2 d = theta - lensPos;
        float r2 = dot(d, d);
        float r = sqrt(r2);
        float thetaE2 = uThetaE * uThetaE;

        // Exact Paczynski single-lens deflection equation: beta = theta - thetaE^2 * (theta / |theta|^2).
        vec2 beta = lensPos + d * (1.0 - thetaE2 / max(r2, 1.0e-6));

        // Radial/tangential deflection Jacobian magnitude for alias-free sampling near the lens center.
        float jac = 1.0 + thetaE2 / max(r2, 1.0e-5);
        float softPx = px * min(jac, 12.0);
        // Smoothly attenuate extreme sub-pixel noise strictly inside the tiny dark demagnified core.
        float coreDamp = smoothstep(0.035 * uThetaE, 0.16 * uThetaE, r);

        // Deep obsidian Galactic-bulge backdrop with warm golden unresolved star-cloud haze (l=355, b=-7).
        float tilt = 0.42;
        vec2 bRot = vec2(beta.x * cos(tilt) - beta.y * sin(tilt), beta.x * sin(tilt) + beta.y * cos(tilt));
        float bulgeBand = exp(-bRot.y * bRot.y * 2.1);
        float haze = fbm2(bRot * 2.6 + vec2(1.4, -0.8));
        float dustLane = fbm2(bRot * 5.2 + vec2(-3.7, 2.9));
        float dustExt = 1.0 - 0.52 * smoothstep(0.42, 0.78, dustLane) * bulgeBand;

        vec3 col = vec3(0.005, 0.006, 0.011);
        vec3 bulgeCol = mix(vec3(0.022, 0.020, 0.026), vec3(0.092, 0.064, 0.038), haze);
        col += bulgeCol * bulgeBand * (0.45 + 0.65 * haze) * dustExt * (0.35 + 0.65 * coreDamp);

        // Crowded multi-temperature Galactic bulge star field (physically warped!).
        vec3 stars = vec3(0.0);
        stars += starLayer3x3(beta, 13.0, 0.95, 0.95, 0.62, softPx, 1.0);
        stars += starLayer3x3(beta, 24.0, 0.85, 0.62, 0.68, softPx, 17.0);
        stars += starLayer1x1(beta, 46.0, 0.40, 0.72, softPx, 41.0);
        if (uLean < 0.5) {
          stars += starLayer1x1(beta, 78.0, 0.24, 0.74, softPx, 83.0);
        }
        col += stars * (0.52 + 0.48 * dustExt) * coreDamp;

        // Prominent distant lensed source star centered at beta = (0, 0).
        // Under exact Paczynski lensing it splits into two razor-sharp curved arcs merging
        // toward a near-complete colourless Einstein ring at phase = 0.5!
        float b2 = dot(beta, beta);
        float sCore = 0.0068;
        float sMid  = 0.021;
        float sWing = 0.049;
        float core = exp(-b2 / (sCore * sCore));
        float mid  = exp(-b2 / (sMid * sMid));
        float wing = exp(-b2 / (sWing * sWing));
        float shimmer = 0.95 + 0.05 * sin(atan(d.y, d.x) * 8.0 + uTime * 1.4);

        // Strictly achromatic lensing of the warm golden-orange background source star
        // (warm #FFC278 / #FFA85C): zero false chromatic dispersion; core lifts to hot ivory.
        vec3 srcTint = mix(uSourceCol * 1.15, vec3(1.06, 1.00, 0.92), core * 0.48);
        vec3 srcLight = srcTint * (core * 2.35 + mid * 0.88 + wing * 0.24 * shimmer);

        // Delicate soft image-space Airy glow & subtle 4-point diffraction around the two Paczynski peaks.
        float uSep = length(lensPos) / uThetaE;
        float amp = (uSep * uSep + 2.0) / (max(uSep, 0.02) * sqrt(uSep * uSep + 4.0));
        vec2 uDir = lensPos / max(length(lensPos), 1.0e-5);
        float root = sqrt(uSep * uSep + 4.0);
        float yPlus = 0.5 * (uSep + root) * uThetaE;
        float yMinus = 0.5 * (root - uSep) * uThetaE;
        vec2 imgPlus = lensPos - uDir * yPlus;
        vec2 imgMinus = lensPos + uDir * yMinus;
        float glowP = exp(-dot(theta - imgPlus, theta - imgPlus) / (0.042 * 0.042)) * 0.16;
        float glowM = exp(-dot(theta - imgMinus, theta - imgMinus) / (0.032 * 0.032)) * 0.09 * (1.0 - smoothstep(0.35, 2.0, uSep));
        // Subtle diffraction cross on the brightest unlensed/major image.
        vec2 dp = theta - imgPlus;
        float spike = (exp(-abs(dp.y) / (px * 1.5)) * exp(-abs(dp.x) / (0.042 + 0.022 * (1.0 - smoothstep(0.3, 2.0, uSep))))
                     + exp(-abs(dp.x) / (px * 1.5)) * exp(-abs(dp.y) / (0.042 + 0.022 * (1.0 - smoothstep(0.3, 2.0, uSep))))) * 0.26;
        // Fade the straight diffraction cross slightly as the image stretches strongly into an arc.
        spike *= mix(0.28, 1.0, smoothstep(0.32, 1.15, uSep));

        col += srcLight * coreDamp + srcTint * (glowP + glowM + spike) * clamp(0.75 + 0.12 * amp, 0.75, 1.25);

        // Ultra-subtle thin dashed Einstein-radius circle & impact-parameter crosshair (ESA scale hint).
        float lineW = max(px * 1.05, 0.0009);
        float angL = atan(d.y, d.x);
        float dashRing = smoothstep(0.0, 0.14, fract(angL * 40.0 / 6.2831853))
                       * (1.0 - smoothstep(0.42, 0.56, fract(angL * 40.0 / 6.2831853)));
        float einsteinLine = (1.0 - smoothstep(lineW * 0.5, lineW * 1.6, abs(r - uThetaE))) * dashRing;

        // Tiny crisp crosshair at the invisible foreground lens position.
        float chX = (1.0 - smoothstep(lineW * 0.4, lineW * 1.4, abs(d.y)))
                  * smoothstep(0.005, 0.007, abs(d.x)) * (1.0 - smoothstep(0.015, 0.018, abs(d.x)));
        float chY = (1.0 - smoothstep(lineW * 0.4, lineW * 1.4, abs(d.x)))
                  * smoothstep(0.005, 0.007, abs(d.y)) * (1.0 - smoothstep(0.015, 0.018, abs(d.y)));

        // Whisper-thin dashed horizontal trajectory line along y = u0 * thetaE.
        float trajY = uU0 * uThetaE;
        float dashTraj = smoothstep(0.0, 0.16, fract(theta.x * 48.0))
                       * (1.0 - smoothstep(0.32, 0.48, fract(theta.x * 48.0)));
        float trajLine = (1.0 - smoothstep(lineW * 0.4, lineW * 1.5, abs(theta.y - trajY)))
                       * dashTraj * (1.0 - smoothstep(0.28, 0.48, abs(theta.x)));

        // Subtle vertical impact-parameter tick u0 between (0,0) and (0, trajY) near closest approach.
        float u0Vis = (1.0 - smoothstep(0.06, 0.24, abs(uPhase - 0.5)));
        float u0Line = (1.0 - smoothstep(lineW * 0.4, lineW * 1.4, abs(theta.x)))
                     * step(0.0, theta.y) * step(theta.y, trajY) * u0Vis;

        vec3 hudCol = vec3(0.76, 0.84, 0.94);
        col += hudCol * (einsteinLine * 0.13 + (chX + chY) * 0.18 + trajLine * 0.065 + u0Line * 0.12);

        // Opaque across the lensed field so unwarped Panorama stars never double up inside the ring;
        // softly feather toward the far periphery into the engine's Milky Way sky.
        float alpha = 1.0 - 0.36 * smoothstep(0.58, 1.05, screenR);
        gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(3.2)), clamp(alpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const quad = new T.Mesh(quadGeo, quadMat);
  quad.name = 'Microlensing Fullscreen Quad';
  followShift(quad);
  quad.renderOrder = -200;
  quad.frustumCulled = false;
  group.add(quad);

  return {
    group,
    hideParallax: true,
    cam: { dist: 5.0, fov: 38, elev: 0.0, az: 0.0, shiftX: 0.0, shiftY: 0.0, driftAz: 0.0, driftEl: 0.0 },
    lens: { bloom: 0.28, exposure: 1.00, knee: 0.72, sky: 0.36 },
    configure(rc) {
      // Keep the invisible foreground lens comfortably inside the frame even for shallow brightenings (e.g. +7%).
      quadMat.uniforms.uU0.value = clamp(rc.u0, 0.08, 1.12);
      quadMat.uniforms.uSeed.value = (hashString(rc.raw?.source_id || rc.id || '0') % 997) + 17.0;
      quadMat.uniforms.uSourceCol.value.set(rc.tint || '#FFC278');
    },
    update(phase, time, flux, _camera, height, width, widescreen, orbit) {
      const h = Math.max(1, height);
      const w = Math.max(1, width);
      quadMat.uniforms.uPhase.value = phase;
      quadMat.uniforms.uTime.value = time;
      quadMat.uniforms.uAspect.value = w / h;
      quadMat.uniforms.uWidescreen.value = widescreen;
      quadMat.uniforms.uPixelSize.value = 1.0 / h;
      // Gentle cinematic drift + interactive user pan & zoom across the lensed field.
      const panX = clamp((orbit?.yaw || 0) * 0.18 + Math.sin(time * 0.09) * 0.008, -0.32, 0.32);
      const panY = clamp((orbit?.pitch || 0) * 0.18 + Math.cos(time * 0.07) * 0.006, -0.24, 0.24);
      quadMat.uniforms.uPan.value.set(panX, panY);
      quadMat.uniforms.uZoom.value = clamp(orbit?.zoom || 1.0, 0.58, 1.9);
      const peakBoost = clamp((flux.g - 1.0) / 2.7, 0, 1);
      return { bloom: 0.26 + 0.05 * peakBoost };
    }
  };
}

// ===========================================================================
// STAGE 6: eclipsing-binary (twin orbiting stars)
// ===========================================================================

function buildEclipsingBinaryStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: eclipsing-binary';

  // orbitYaw turns the line of nodes so conjunction (theta = 0) faces the authored camera; orbitPlane
  // then carries the inclination (pitch) and a roll about the line of sight (pure screen-space tilt).
  const orbitYaw = new T.Group();
  orbitYaw.name = 'Binary Orbit Azimuth';
  group.add(orbitYaw);
  const orbitPlane = new T.Group();
  orbitPlane.name = 'Binary Orbit Plane';
  // Nearly edge-on inclination (~3.2 deg) with subtle cinematic diagonal roll.
  orbitPlane.rotation.set(0.055, 0.0, -0.095);
  orbitYaw.add(orbitPlane);

  const SEP = 3.65;
  let hides = false;
  let a1 = 0.96;
  let a2 = SEP - a1;

  const primary = makeStarMesh({
    radius: 1.18,
    bpRp: 0.85,
    tintHex: '#FFF0D4',
    lean,
    name: 'Binary Primary',
    coronaScale: 3.6,
    coronaIntensity: 0.56,
    coronaTight: 5.5,
    intensity: 1.62,
    granuleScale: 5.2,
    granuleContrast: 0.42,
    speed: 0.72,
    limbStrength: 1.02,
    spotActivity: 0.26,
    spotCount: 3,
    seed: 801,
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  const companion = makeStarMesh({
    radius: 0.54,
    bpRp: 1.28,
    lean,
    name: 'Binary Companion',
    coronaScale: 3.4,
    coronaIntensity: 0.42,
    coronaTight: 6.2,
    intensity: 1.18,
    granuleScale: 6.0,
    granuleContrast: 0.48,
    speed: 0.88,
    limbStrength: 1.14,
    spotActivity: 0.36,
    spotCount: 3,
    seed: 802,
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  orbitPlane.add(primary.root, companion.root);

  const ringOuter = makeOrbitRing(1.0, 1.0, {
    segments: 220,
    color: PALETTE.ivory,
    opacity: 0.14,
    name: 'Binary Companion Orbit',
    track
  });
  const ringInner = makeOrbitRing(1.0, 1.0, {
    segments: 160,
    color: PALETTE.gold,
    opacity: 0.09,
    dashed: true,
    dashCount: 40,
    dashDuty: 0.35,
    name: 'Binary Primary Orbit',
    track
  });
  ringOuter.scale.setScalar(a2);
  ringInner.scale.setScalar(a1);
  orbitPlane.add(ringOuter, ringInner);

  // Subtle whisper-thin barycenter crosshair marker.
  const bcGeo = track(new T.BufferGeometry());
  const s = 0.09;
  bcGeo.setAttribute('position', new T.BufferAttribute(new Float32Array([
    -s, 0, 0,  s, 0, 0,
     0, 0, -s, 0, 0, s
  ]), 3));
  const bcMat = track(new T.LineBasicMaterial({ color: PALETTE.ivory, transparent: true, opacity: 0.0, depthWrite: false }));
  const barycenter = new T.LineSegments(bcGeo, bcMat);
  barycenter.name = 'Binary Barycenter';
  barycenter.renderOrder = 1;
  barycenter.userData.isOrbitGuide = true;
  barycenter.userData.baseOpacity = 0.18;
  barycenter.visible = false;
  orbitPlane.add(barycenter);

  // Curved ballistic L1 plasma mass-transfer stream for semi-detached Algol-like binaries.
  const stream = makeMassTransferStream(lean, track);
  stream.mesh.visible = false;
  let streamLight = 0;
  orbitPlane.add(stream.mesh);

  const pair = makeDiscPair();
  const wp1 = pair.a, wp2 = pair.b;
  const dir12 = new T.Vector3();
  const dir21 = new T.Vector3();
  const impactWorld = new T.Vector3();
  let binaryMode = 'detached'; // 'detached' | 'semi-detached' | 'contact'
  let curSep = SEP;
  let basePitch = 0.055;
  let baseRoll = -0.095;
  let rPrim = 1.24;
  let rComp = 0.68;
  // Projected centre separation at conjunction in units of (rPrim + rComp): deeper dips = more central.
  let eclImpact = 0.4;
  const canonLocal = new T.Vector3();
  const invGroupQ = new T.Quaternion();

  const cam = { dist: 16.4, fov: 38, elev: 0.135, az: 0.26, shiftX: 0.21, shiftY: 0.0, driftAz: 0.04, driftEl: 0.012 };

  return {
    group,
    cam,
    minScaleZoom: 1.00, maxScaleZoom: 1.30,
    lens: { bloom: 0.28, exposure: 0.98, knee: 0.74, sky: 0.42 },
    configure(rc) {
      const depth = clamp(rc.gDepth || 0.14, 0.04, 0.90);
      const dur = Number(rc.raw?.duration_min_d);
      const per = Number(rc.raw?.period_d);
      const hasPer = Number.isFinite(per) && per > 0;
      const h = hashString(rc.raw?.source_id || rc.id);
      const rnd = mulberry32(h ^ 0x243f6a88);
      // What the report says about the pair comes first: how wide and how hot the second star is, and which one hides.
      const told = rc.raw?.scene, ratio = toldRatio(told), hue = told?.colours?.[1];
      const explicitMode = told?.binaryMode ?? rc.raw?.binaryMode;
      hides = told?.hides === true;

      // Pick visually distinct binary architecture from real orbital clues (wide periods stay detached).
      if (explicitMode === 'contact' || explicitMode === 'semi-detached' || explicitMode === 'detached') {
        binaryMode = explicitMode;
      } else if (!(hasPer && per > 2.5) && Number.isFinite(dur) && dur > 0 && dur <= 0.16 && depth >= 0.20 && rnd() < 0.35) {
        binaryMode = 'contact';
      } else if (!(hasPer && per > 12) && depth >= 0.26 && rnd() < 0.34) {
        binaryMode = 'semi-detached';
      } else {
        binaryMode = 'detached';
      }

      const deeper = depth > 0.22;
      let compBp = rc.bp_rp + (deeper ? 0.34 : 0.56);
      let primForce = null;
      let compForce = null;
      if (binaryMode === 'semi-detached') {
        // Classic Algol pair: cooler swollen teardrop donor (companion) feeding hotter primary (accretor).
        rPrim = 0.98;
        rComp = 0.88;
        curSep = 4.20;
        compBp = Number.isFinite(hue) ? hue : Math.max(1.18, rc.bp_rp + 0.52);
        // Keep the primary's true measured BP-RP & luminosity class (never recolour a cool star to A-type!).
        compForce = compBp >= 1.85 ? 'red-giant' : compBp >= 0.95 ? 'orange-k' : null;
      } else if (binaryMode === 'contact') {
        // W UMa overcontact peanut binary sharing a luminous neck.
        rPrim = 1.08;
        rComp = lerp(0.76, 0.92, rnd());
        curSep = (rPrim + rComp) * 1.04;
        compBp = rc.bp_rp + 0.08 + rnd() * 0.14;
      } else {
        // Detached pair with generous separation scaled to real orbital period so coronas & discs read clearly apart.
        rPrim = 1.04;
        rComp = lerp(0.42, 0.76, Math.pow(clamp(depth / 0.65, 0, 1), 0.55));
        const baseSep = (hasPer && per >= 60)
          ? lerp(6.0, 6.8, rnd())
          : (hasPer && per >= 15)
            ? lerp(5.2, 6.0, rnd())
            : lerp(4.7, 5.5, rnd());
        curSep = Math.max(baseSep, (rPrim + rComp) * 2.75);
        if (rnd() < 0.22 && rc.bp_rp < 0.6) compBp = 1.55 + rnd() * 0.4;
        else if (rnd() < 0.18 && rc.bp_rp > 1.0) compBp = 1.85 + rnd() * 0.45;
        if (ratio > 0) {
          rPrim = Math.max(0.28, ratio > 1 ? 1.04 / ratio : 1.04 - 0.08 * smoothstep(0.7, 1, ratio));
          rComp = clamp(rPrim * ratio, 0.28, 1.04);
          curSep = Math.max(baseSep, (rPrim + rComp) * 2.75);
        }
      }
      if (Number.isFinite(hue)) compBp = hue;

      primary.setRadius(rPrim);
      companion.setRadius(rComp);
      primary.root.scale.setScalar(1.0);
      companion.root.scale.setScalar(1.0);
      cam.dist = binaryMode === 'semi-detached'
        ? 13.6
        : (binaryMode === 'contact' ? 9.8 : 8.4 + curSep * 1.48);
      cam.az = binaryMode === 'detached' ? 0.26 : 0.24;
      cam.shiftX = binaryMode === 'semi-detached' ? 0.23 : 0.20;

      const q = binaryMode === 'contact' ? 0.44 : lerp(0.30, 0.48, clamp(depth / 0.70, 0, 1));
      a1 = (curSep * q) / (1 + q);
      a2 = curSep - a1;
      ringOuter.scale.setScalar(a2);
      ringInner.scale.setScalar(a1);

      basePitch = binaryMode === 'detached'
        ? lerp(0.032, 0.145, clamp(1 - depth / 0.55, 0, 1) * (0.55 + rnd() * 0.45))
        : (binaryMode === 'semi-detached' ? 0.24 : 0.18);
      const rawRoll = (rnd() - 0.5) * 0.44;
      baseRoll = Math.abs(rawRoll) < 0.24 ? (rawRoll < 0 ? -0.28 : 0.28) : rawRoll;
      orbitPlane.rotation.set(basePitch, 0.0, baseRoll);
      // Light-curve coupling: impact parameter from the measured G depth. A -80% Algol primary eclipse
      // needs a near-central passage, a ~10% dip only a grazing one (b ~ 0.5 of the summed radii).
      eclImpact = lerp(0.52, 0.10, clamp((depth - 0.08) / 0.55, 0, 1));
      if (binaryMode === 'contact') eclImpact = Math.max(eclImpact, 0.30);

      const p1 = primary.applyCase(rc, { forceArchetype: primForce, bpRpOverride: Number.isFinite(told?.colours?.[0]) ? told.colours[0] : null });
      const p2 = companion.applyCase(rc, { isCompanion: true, bpRpOverride: compBp, forceArchetype: compForce });
      // Weight each facing hemisphere by the other star's apparent area
      // at the near surface. Cap the illustrative gain for contact pairs.
      primary.bodyMat.uniforms.uSecondaryTint.value.copy(p2.cHigh)
        .multiplyScalar(Math.min(0.36, 4 * (rComp / (curSep - rPrim)) ** 2));
      companion.bodyMat.uniforms.uSecondaryTint.value.copy(p1.cHigh)
        .multiplyScalar(Math.min(0.55, 4 * (rPrim / (curSep - rComp)) ** 2));
      primary.bodyMat.uniforms.uIntensity.value = 1.0;
      companion.bodyMat.uniforms.uIntensity.value = deeper ? 0.98 : 0.92;

      if (binaryMode === 'semi-detached') {
        stream.mat.uniforms.uColDonor.value.copy(p2.cHigh).multiplyScalar(0.85);
        stream.mat.uniforms.uColImpact.value.setRGB(1.4, 2.4, 4.8);
        streamLight = 1.45;
      } else if (binaryMode === 'contact') {
        stream.mat.uniforms.uColDonor.value.copy(p2.cHigh).multiplyScalar(0.95);
        stream.mat.uniforms.uColImpact.value.copy(p1.cHigh).multiplyScalar(0.95);
        streamLight = 1.25;
      } else streamLight = 0;
    },
    // The brighter star is the one the light curve belongs to. The camera follows it on its orbit.
    getStar: () => primary,
    placesCamera: true,
    update(phase, time, _flux, camera, height, _w, _ws, orbit) {
      const pitchOff = (orbit && Number.isFinite(orbit.precessOff)) ? orbit.precessOff * 0.30 : 0;

      // Phase-lock the orbit to the light curve: engine phase 0.50 is the measured dip epoch t0
      // (computePeriodicPhase), so the companion must sit on the authored line of sight there.
      // Previously a +1.28/1.32 rad offset (semi-detached/contact) and an unaligned detached orbit
      // showed both stars side by side at the -81% / -47% eclipse minimum.
      let elC = 0.135;
      if (orbit && orbit.canonDir) {
        group.getWorldQuaternion(invGroupQ).invert();
        canonLocal.copy(orbit.canonDir).applyQuaternion(invGroupQ);
        orbitYaw.rotation.y = Math.atan2(canonLocal.x, canonLocal.z);
        elC = Math.asin(clamp(canonLocal.y, -1, 1));
      }
      // Inclination so that the projected separation at conjunction equals eclImpact * (r1 + r2),
      // including perspective (companion nearer the camera than the primary).
      const D = Math.max(cam.dist, curSep * 1.5);
      const [rFar, rNear, aFar, aNear] = hides ? [rComp, rPrim, a2, a1] : [rPrim, rComp, a1, a2];
      const near = (D + aFar) / Math.max(D - aNear, 0.5);
      const sinB = clamp(eclImpact * (rFar + rNear * near) / (aFar + aNear * near), 0.0, 0.5);
      const cr = Math.max(Math.cos(baseRoll), 0.5);
      const pitch = Math.asin(clamp(sinB / cr, -0.9, 0.9)) - elC + pitchOff;
      orbitPlane.rotation.x = pitch;
      // In-plane azimuth of the camera after pitch + roll (the roll shifts conjunction slightly).
      const pe = pitch + elC;
      const thetaCam = Math.atan2(Math.sin(pe) * Math.sin(baseRoll), Math.cos(pe));

      // Exact 360-deg periodic orbit (phase 0.50 = front eclipse at t0, 0.00 === 1.00 = rear / secondary).
      // The Roche teardrop and L1 stream read best at quadrature (phase 0.25 / 0.75) during playback.
      const theta = (phase - (hides ? 0 : 0.50)) * Math.PI * 2.0 + thetaCam;
      const st = Math.sin(theta);

      // Companion passes in front (towards the camera) at conjunction; primary sits on the opposite side. If the report says that the companion hides, it is the other way round.
      companion.root.position.set(st * a2, 0, Math.cos(theta) * a2);
      primary.root.position.set(-st * a1, 0, -Math.cos(theta) * a1);

      // A positive rotation about Y carries +Z towards +X just as the
      // companion moves. Locked stars keep the same face towards each other.
      primary.body.rotation.y = binaryMode === 'detached' ? time * primary.profile.rotSpeed : theta;
      companion.body.rotation.y = binaryMode === 'detached' ? time * companion.profile.rotSpeed : theta;

      // The stretch of the star sets how near the camera may come on this side.
      dir12.subVectors(companion.root.getWorldPosition(wp2), primary.root.getWorldPosition(wp1)).normalize();
      primary.setTidalWorldDir(binaryMode === 'contact' ? 0.36 : binaryMode === 'semi-detached' ? 0.06 : 0, dir12);
      orbit?.approach?.(camera);
      pair.sample(camera, primary.body, companion.body, rPrim, rComp);
      if (pair.front) {
        primary.setRenderOrder(2, 3);
        companion.setRenderOrder(5, 6);
      } else {
        companion.setRenderOrder(2, 3);
        primary.setRenderOrder(5, 6);
      }

      // Mutual-illumination reflection effect + Roche-lobe tidal elongation.
      dir12.subVectors(wp2, wp1).normalize();
      dir21.copy(dir12).negate();
      primary.bodyMat.uniforms.uSecondaryDir.value.copy(dir12);
      companion.bodyMat.uniforms.uSecondaryDir.value.copy(dir21);

      // The band turns towards the camera. Close to the star it would fold over the whole picture, so it fades on the way down.
      stream.mat.uniforms.uOpacity.value = streamLight * (orbit?.outside ?? 1);
      stream.mesh.visible = stream.mat.uniforms.uOpacity.value > 0.004;
      if (binaryMode === 'semi-detached') {
        companion.setTidalWorldDir(0.36, dir21);
        primary.setTidalWorldDir(0.06, dir12);
        const hitLocal = stream.update(companion.root.position, rComp * 1.24, primary.root.position, rPrim, time, camera, 0.15, 0.24);
        impactWorld.copy(hitLocal).applyMatrix4(orbitPlane.matrixWorld).sub(wp1).normalize();
        primary.setHotspotWorldDir(1.65, impactWorld);
        stream.mesh.renderOrder = 4;
      } else if (binaryMode === 'contact') {
        primary.setTidalWorldDir(0.36, dir12);
        companion.setTidalWorldDir(0.38, dir21);
        stream.update(companion.root.position, rComp * 0.88, primary.root.position, rPrim * 0.88, time, camera, 0.44, 0.0);
        stream.mesh.renderOrder = 4;
      } else {
        primary.setTidalWorldDir(0.0, dir12);
        companion.setTidalWorldDir(0.0, dir21);
      }

      primary.update(time, camera, height);
      companion.update(time, camera, height);

      // Only attenuate the more distant corona during apparent overlap.
      primary.coronaMat.uniforms.uIntensity.value = pair.front ? 1 - 0.28 * pair.overlap : 1;
      const strength = binaryMode === 'contact' ? 0.90 : 0.96;
      companion.coronaMat.uniforms.uIntensity.value = strength * (pair.front ? 1 : 1 - 0.28 * pair.overlap);
    }
  };
}

// ===========================================================================
// STAGE 7: exoplanet-transit (solar-type G-star + backlit exoplanet)
// ===========================================================================

function buildExoplanetTransitStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: exoplanet-transit';

  const star = makeStarMesh({
    radius: 1.78,
    bpRp: 0.68,
    tintHex: '#FFF6E8',
    lean,
    name: 'Transit Host Star',
    coronaScale: 3.3,
    coronaIntensity: 0.50,
    coronaTight: 5.8,
    intensity: 1.56,
    granuleScale: 6.2,
    granuleContrast: 0.48,
    speed: 0.78,
    limbStrength: 1.08,
    spotActivity: 0.82,
    spotCount: 6,
    seed: 101,
    track
  });
  group.add(star.root);

  const ORBIT_R = 3.4;
  // Base mesh radius; the live scale is solved per frame from the measured depth (see update()).
  const PLANET_R = 0.205;
  let caseDepth = 0.024;
  const pair = makeDiscPair();
  const lighting = {
    uStarPos: { value: pair.a },
    uStarRadius: { value: 1.78 },
    uTransit: { value: 0 }
  };

  const orbitGroup = new T.Group();
  orbitGroup.name = 'Transit Transit Plane';
  orbitGroup.rotation.set(0.0, 0.0, -0.095);
  group.add(orbitGroup);

  const segments = 220;
  const arcSpan = 1.48;
  const arcHalf = Math.ceil(0.5 * arcSpan * segments / TAU);
  const orbitArc = makeOrbitRing(ORBIT_R, ORBIT_R, {
    segments,
    allowArc: true,
    color: PALETTE.ivory,
    opacity: 0.11,
    name: 'Transit Exoplanet Orbit',
    track
  });
  orbitGroup.add(orbitArc);

  const planetGroup = new T.Group();
  planetGroup.name = 'Transit Exoplanet';
  orbitGroup.add(planetGroup);

  // Pitch-black nightside silhouette with wafer-thin backlit Rayleigh refraction rim.
  const pGeo = track(new T.SphereGeometry(PLANET_R, lean ? 40 : 68, lean ? 28 : 48));
  const pMat = track(new T.ShaderMaterial({
    name: 'Transit Exoplanet Body',
    uniforms: lighting,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uStarPos;
      uniform float uStarRadius;
      uniform float uTransit;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec3 wn = normalize(vWorldNormal);
        vec3 source = uStarPos - vWorldPos;
        float invDist = inversesqrt(max(0.0001, dot(source, source)));
        float angularSize = uStarRadius * invDist;
        vec3 toStar = source * invDist;
        vec3 toCam = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(wn, toCam), 0.0, 1.0);
        float ndl = dot(wn, toStar);

        // Pitch-black nightside silhouette against the bright photosphere.
        vec3 col = vec3(0.002, 0.002, 0.003);
        // Average a clipped cosine over the width of the extended star.
        // The entire disc has set once ndl drops below -angularSize.
        float penumbra = max(angularSize - abs(ndl), 0.0);
        float irradiance = max(ndl, 0.0) + 0.25 * penumbra * penumbra / angularSize;
        col += vec3(0.62, 0.56, 0.48) * irradiance * 0.22;

        // Wafer-thin backlit Rayleigh atmospheric refraction rim (pale-cyan outer, warm-amber inner).
        float rimInner = pow(1.0 - ndv, 9.5);
        float rimOuter = pow(1.0 - ndv, 18.0);
        float backBias = smoothstep(-angularSize, angularSize, ndl);
        vec3 amberSunset = vec3(1.18, 0.56, 0.20) * rimInner * 0.72;
        vec3 cyanRayleigh = vec3(0.62, 0.90, 1.24) * rimOuter * 1.45;
        col += (amberSunset + cyanRayleigh) * backBias * (0.55 + 0.65 * uTransit);

        gl_FragColor = vec4(min(col, vec3(2.2)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const planet = new T.Mesh(pGeo, pMat);
  planet.renderOrder = 4;
  planetGroup.add(planet);

  // Delicate BackSide atmospheric scattering shell around the exoplanet limb.
  const atmoGeo = track(new T.SphereGeometry(PLANET_R * 1.085, lean ? 36 : 56, lean ? 24 : 36));
  const atmoMat = track(new T.ShaderMaterial({
    name: 'Transit Rayleigh Atmosphere',
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: lighting,
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTransit;
      uniform vec3 uStarPos;
      uniform float uStarRadius;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 n = normalize(vWorldNormal);
        float ndv = clamp(dot(-n, normalize(cameraPosition - vWorldPos)), 0.0, 1.0);
        float lit = smoothstep(-uStarRadius, uStarRadius, dot(n, uStarPos - vWorldPos));
        float halo = smoothstep(0.0, 0.4, ndv) * lit * 0.23;
        vec3 col = mix(vec3(0.55, 0.84, 1.22), vec3(1.15, 0.68, 0.30), pow(ndv, 1.8) * 0.52);
        float alpha = halo * (0.28 + 0.58 * uTransit);
        gl_FragColor = vec4(min(col * 1.25, vec3(2.0)), clamp(alpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const atmo = new T.Mesh(atmoGeo, atmoMat);
  atmo.renderOrder = 5;
  planetGroup.add(atmo);

  return {
    group,
    // Keep the host prominent through the transit, including at the limb.
    cam: { dist: 10.0, fov: 38, elev: 0.015, az: 0.0, shiftX: 0.25, shiftY: 0.0, driftAz: 0.024, driftEl: 0.008 },
    minScaleZoom: 0.82, maxScaleZoom: 1.45,
    lens: { bloom: 0.26, exposure: 0.98, knee: 0.78, sky: 0.44 },
    configure(rc) {
      star.applyCase(rc);
      star.setRenderOrder(2, 3);
      caseDepth = clamp(rc.gDepth || 0.024, 0.003, 0.25);
    },
    getStar: () => star,
    update(phase, time, _flux, camera, height, _w, _ws, orbit) {
      star.body.rotation.y = time * star.profile.rotSpeed;
      star.update(time, camera, height);

      // Incline the orbit through the stellar centre to retain the slight
      // impact offset at conjunction. The guide and planet share this plane.
      orientCrossing(orbitGroup, orbit, -0.095, Math.asin(0.14 / ORBIT_R));
      const isArc = !!(orbit && orbit.isArc);
      // A single passage has no measured return path. Use an open guide
      // centred on +Z so that no chord closes across the illustrated arc.
      orbitArc.geometry.setDrawRange(isArc ? segments / 4 - arcHalf : 0, isArc ? 2 * arcHalf + 1 : segments + 1);
      let ang, sa, ca, arcFade = 1.0;
      if (isArc) {
        // Wide-orbit front transit arc (no invented 360-deg orbit when orbital period is unknown).
        ang = (phase - 0.5) * arcSpan;
        sa = Math.sin(ang);
        ca = Math.cos(ang);
        arcFade = smootherstep(0.0, 0.15, phase) * smootherstep(1.0, 0.85, phase);
      } else {
        // Full 360-deg seamless orbit (phase 0.50 = front transit center, 0.00 === 1.00 = rear occultation).
        ang = (phase - 0.5) * Math.PI * 2.0;
        sa = Math.sin(ang);
        ca = Math.cos(ang);
      }
      // Transit depth ~ (Rp/R*)^2 * I(centre)/<I> (Mandel & Agol 2002); with quadratic limb darkening
      // (u1 ~ 0.40, u2 ~ 0.26 for a Sun-like star in G) the centre-to-mean ratio is ~1.2. Solve the
      // planet scale so its projected size at mid-transit reproduces the measured depth, with perspective
      // (planet sits ORBIT_R nearer the camera than the star). Previously a fixed 2.4%-depth radius.
      const starR = star.body.scale.x;
      star.body.getWorldPosition(pair.a);
      // Near the surface the planet keeps the size it had in the framed view.
      const D = orbit?.framed ? Math.max(orbit.framed, ORBIT_R + 1.0) : camera ? Math.max(pair.eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(pair.a), ORBIT_R + 1.0) : 10;
      const k = Math.sqrt(caseDepth / 1.2);
      const depthScale = clamp((k * starR * (D - ORBIT_R) / D) / PLANET_R, 0.35, 2.4);
      planetGroup.visible = arcFade > 0.01;
      planetGroup.scale.setScalar((isArc ? (0.35 + 0.65 * arcFade) : 1.0) * depthScale);
      planetGroup.position.set(sa * ORBIT_R, 0, ca * ORBIT_R);

      pair.sample(camera, star.body, planet, starR, PLANET_R * planetGroup.scale.x);
      planet.renderOrder = pair.front ? 4 : 0;
      atmo.renderOrder = pair.front ? 5 : 1;
      lighting.uStarRadius.value = starR;
      lighting.uTransit.value = pair.front && planetGroup.visible ? pair.overlap : 0;
    }
  };
}

// ===========================================================================
// STAGE 8: artefact-epsl (calm steady star + BP optical streak)
// ===========================================================================

function buildArtefactEpslStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: artefact-epsl';

  // Completely calm, steady, UN-DIMMING normal star (the star itself never blinked!).
  const star = makeStarMesh({
    radius: 1.04,
    bpRp: 0.78,
    tintHex: '#FFF2D9',
    lean,
    name: 'EPSL Steady Star',
    coronaScale: 3.4,
    coronaIntensity: 0.52,
    coronaTight: 5.8,
    intensity: 1.54,
    granuleScale: 5.4,
    granuleContrast: 0.26,
    speed: 0.42,
    limbStrength: 1.0,
    spotActivity: 0.12,
    spotCount: 2,
    seed: 1601,
    track
  });
  group.add(star.root);

  // Refined architectural Gaia focal-plane / scanning-law optical reticle in 3D space.
  const reticle = new T.Group();
  reticle.name = 'Gaia EPSL Optical Reticle';
  reticle.rotation.set(0.08, -0.09, 0.44); // ~25 deg EPSL ecliptic-pole scan angle
  group.add(reticle);

  const makeXYRing = (radius, opts) => {
    const r = makeOrbitRing(radius, radius, { ...opts, isReticle: true, track });
    r.rotation.x = Math.PI * 0.5;
    return r;
  };
  reticle.add(makeXYRing(1.88, { segments: 200, color: PALETTE.ivory, opacity: 0.22, name: 'Reticle Inner Ring' }));
  reticle.add(makeXYRing(2.48, { segments: 200, color: PALETTE.ivory, opacity: 0.17, dashed: true, dashCount: 64, dashDuty: 0.42, name: 'Reticle Outer Dashed Ring' }));
  reticle.add(makeXYRing(3.16, { segments: 200, color: PALETTE.muted, opacity: 0.09, name: 'Reticle Reference Ring' }));

  // Subtle BP-band diagnostic highlight ring segment (pulses only when stray-light streak passes).
  const bpArcGeo = track(new T.RingGeometry(2.455, 2.505, 96, 1, -0.95, 1.9));
  const bpArcMat = track(new T.MeshBasicMaterial({
    color: PALETTE.ice,
    transparent: true,
    opacity: 0.0,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  const bpArc = new T.Mesh(bpArcGeo, bpArcMat);
  bpArc.renderOrder = 6;
  reticle.add(bpArc);

  // Architectural tick marks (72 minor, 12 major) + along-scan/across-scan reticle hairlines.
  const tickPts = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const major = i % 6 === 0;
    const r0 = major ? 2.34 : 2.41;
    const r1 = 2.48;
    tickPts.push(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0);
  }
  // Along-scan (X) and across-scan (Y) crosshair ticks (open center around star).
  const cross = [
    [-3.32, 0, -2.06, 0], [2.06, 0, 3.32, 0],
    [0, -3.32, 0, -2.06], [0, 2.06, 0, 3.32]
  ];
  for (const [x0, y0, x1, y1] of cross) tickPts.push(x0, y0, 0, x1, y1, 0);

  // Delicate corner brackets framing the Gaia CCD photometer aperture window.
  const bw = 1.62, bh = 1.06, bl = 0.24;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      tickPts.push(
        sx * bw, sy * bh, 0, sx * (bw - bl), sy * bh, 0,
        sx * bw, sy * bh, 0, sx * bw, sy * (bh - bl), 0
      );
    }
  }
  const tickGeo = track(new T.BufferGeometry());
  tickGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(tickPts), 3));
  const tickMat = track(new T.LineBasicMaterial({ color: PALETTE.ivory, transparent: true, opacity: 0.24, depthWrite: false }));
  const ticks = new T.LineSegments(tickGeo, tickMat);
  ticks.name = 'Reticle Ticks & Aperture';
  ticks.renderOrder = 4;
  reticle.add(ticks);

  // Three tiny refined spectral-band indicator marks (G, BP, RP) anchored neatly at lower-left outer rim.
  const bandGroup = new T.Group();
  bandGroup.name = 'Spectral Band Indicators';
  bandGroup.position.set(2.25, -1.55, 0.25);
  group.add(bandGroup);

  const bands = [
    { key: 'G',  label: 'All (G)',   color: PALETTE.gold, y:  0.34 },
    { key: 'BP', label: 'Blue (BP)', color: PALETTE.ice,  y:  0.00 },
    { key: 'RP', label: 'Red (RP)',  color: PALETTE.rose, y: -0.34 }
  ];
  const bandRefs = {};
  const barBgGeo = track(new T.PlaneGeometry(0.68, 0.022));
  const barFgGeo = track(new T.PlaneGeometry(0.68, 0.036));
  const pulseDotGeo = track(new T.CircleGeometry(0.042, 20));
  const labelGeo = track(new T.PlaneGeometry(0.74, 0.21));

  for (const b of bands) {
    const row = new T.Group();
    row.position.set(0, b.y, 0);
    bandGroup.add(row);

    const tex = makeLabelTexture(b.label, b.color, track);
    const lMat = track(new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.78, depthWrite: false }));
    const lbl = new T.Mesh(labelGeo, lMat);
    lbl.position.set(-0.74, 0, 0);
    lbl.renderOrder = 7;
    row.add(lbl);

    const bgMat = track(new T.MeshBasicMaterial({ color: PALETTE.slate, transparent: true, opacity: 0.32, depthWrite: false }));
    const bg = new T.Mesh(barBgGeo, bgMat);
    bg.renderOrder = 6;
    row.add(bg);

    const fgMat = track(new T.MeshBasicMaterial({
      color: b.color,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: T.AdditiveBlending
    }));
    const fg = new T.Mesh(barFgGeo, fgMat);
    fg.renderOrder = 7;
    row.add(fg);

    const dotMat = track(new T.MeshBasicMaterial({
      color: b.color,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: T.AdditiveBlending
    }));
    const dot = new T.Mesh(pulseDotGeo, dotMat);
    dot.position.set(0.46, 0, 0);
    dot.renderOrder = 8;
    row.add(dot);

    bandRefs[b.key] = { lMat, fg, fgMat, dot, dotMat };
  }

  // Crisp, faint diagonal BP-photometer optical diffraction / stray-light streak gliding past the aperture.
  const streakGeo = track(new T.PlaneGeometry(15.0, 4.6));
  const streakMat = track(new T.ShaderMaterial({
    name: 'EPSL BP Stray-Light Streak',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uSweep: { value: 0 },
      uStrength: { value: 0 },
      uTime: { value: 0 },
      uTint: { value: new T.Color(0.32, 0.58, 1.05) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_GAUSSIAN}
      uniform float uSweep;
      uniform float uStrength;
      uniform float uTime;
      uniform vec3 uTint;
      varying vec2 vUv;

      void main() {
        if (uStrength < 0.004) discard;
        vec2 q = (vUv - 0.5) * vec2(15.0, 4.6);
        float y = q.y;
        float x = q.x;

        // Primary razor-thin BP diffraction spike + delicate parallel optical ghost fringes.
        float primary = gaussian(y / 0.055);
        float softBand = gaussian(y / 0.34) * 0.28;
        float ghostA = gaussian((y - 0.24) / 0.032) * 0.38;
        float ghostB = gaussian((y + 0.28) / 0.038) * 0.30;
        float ghostC = gaussian((y - 0.56) / 0.06) * 0.12;
        float shimmer = 0.88 + 0.12 * sin(x * 3.4 - uTime * 2.2);

        // Soft finite length traveling along the scan diagonal.
        float along = gaussian((x - uSweep * 1.4) / 4.2) * (1.0 - smoothstep(5.2, 7.4, abs(x)));
        float intensity = (primary + softBand + ghostA + ghostB + ghostC) * along * shimmer * uStrength;
        if (intensity < 0.003) discard;

        // Restraint: refined Gaia BP prism ice-blue (zero neon glare).
        vec3 col = mix(uTint, vec3(0.92, 0.96, 1.15), primary * 0.62);
        gl_FragColor = vec4(min(col, vec3(1.8)), clamp(intensity * 0.78, 0.0, 0.92));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const streak = new T.Mesh(streakGeo, streakMat);
  streak.name = 'BP Stray-Light Streak';
  streak.renderOrder = 8;
  group.add(streak);

  let artMech = 'epsl';
  return {
    group,
    cam: { dist: 10.6, fov: 39, elev: 0.075, az: 0.06, shiftX: 0.25, shiftY: 0.0, driftAz: 0.032, driftEl: 0.01 },
    minScaleZoom: 0.90, maxScaleZoom: 1.28,
    lens: { bloom: 0.22, exposure: 0.98, knee: 0.82, sky: 0.46 },
    configure(rc) {
      star.applyCase(rc);
      star.setRenderOrder(2, 3);
      artMech = String(rc.raw?.artefact_mechanism || 'epsl').toLowerCase();
      if (artMech === 'two-fov-alternation') {
        streakMat.uniforms.uTint.value.setRGB(0.30, 0.78, 1.02);
        bpArcMat.color.setRGB(0.45, 0.85, 1.0);
      } else if (artMech.startsWith('bandpass')) {
        streakMat.uniforms.uTint.value.setRGB(0.96, 0.44, 0.72);
        bpArcMat.color.setRGB(1.0, 0.52, 0.76);
      } else if (artMech === 'gap-bridging') {
        streakMat.uniforms.uTint.value.setRGB(0.62, 0.68, 0.78);
        bpArcMat.color.setRGB(0.68, 0.74, 0.84);
      } else if (artMech.includes('blend')) {
        streakMat.uniforms.uTint.value.setRGB(1.02, 0.68, 0.28);
        bpArcMat.color.setRGB(1.0, 0.72, 0.34);
      } else {
        streakMat.uniforms.uTint.value.setRGB(0.32, 0.58, 1.05);
        bpArcMat.color.setRGB(0.46, 0.74, 1.0);
      }
    },
    getStar: () => star,
    update(phase, time, flux, camera, height) {
      // Star stays 100% calm and rock-steady across the entire window - it never blinked!
      star.body.rotation.y = time * star.profile.rotSpeed;
      star.bodyMat.uniforms.uIntensity.value = 0.96;
      star.coronaMat.uniforms.uIntensity.value = 0.88;
      star.update(time, camera, height);

      const isFov = artMech === 'two-fov-alternation';
      const isBand = artMech.startsWith('bandpass');
      const isGap = artMech === 'gap-bridging';
      const isBlend = artMech.includes('blend');
      const fovFlip = Math.sin(time * 2.1) >= 0 ? 1 : -1;
      const scanAngle = isFov ? (0.44 + fovFlip * 0.929) : (0.44 + Math.sin(time * 0.11) * (isBlend ? 0.55 : 0.035));
      reticle.rotation.z = scanAngle;
      if (camera) bandGroup.quaternion.copy(camera.quaternion);

      const env = artefactEnvelope(phase);
      const streakWin = smoothstep(0.30, 0.41, phase) * smoothstep(0.70, 0.59, phase);
      const sweep = (phase - 0.50) / 0.16;
      const tilt = isFov ? (fovFlip * 0.929) : isBand ? 0.08 : isBlend ? scanAngle + 0.32 : -0.54;
      streak.rotation.set(0, 0, tilt);
      const nx = -Math.sin(tilt);
      const ny = Math.cos(tilt);
      const offset = isBlend ? (1.15 + Math.sin(time * 0.45) * 0.35) : (sweep * 2.35);
      streak.position.set(nx * offset, ny * offset, 1.55);
      if (isFov) {
        if (fovFlip > 0) streakMat.uniforms.uTint.value.setRGB(0.30, 0.78, 1.02);
        else streakMat.uniforms.uTint.value.setRGB(1.02, 0.76, 0.30);
      }
      streakMat.uniforms.uSweep.value = sweep;
      streakMat.uniforms.uStrength.value = isGap ? 0.0 : isBlend ? (0.36 * (0.5 + 0.5 * Math.cos(scanAngle * 2.0)) * (0.45 + 0.55 * env)) : (streakWin * (0.42 + 0.58 * env));
      streakMat.uniforms.uTime.value = time;

      bpArcMat.opacity = isGap ? (0.14 + 0.16 * (Math.sin(time * 3.0) * 0.5 + 0.5)) : (env * 0.42);

      // Update G / BP / RP bars strictly proportional to true measured flux (1.0 = full baseline bar width, uniform thickness)
      const gVal = Number.isFinite(flux.g) ? clamp(flux.g, 0.08, 1.12) : 1.0;
      const bpVal = Number.isFinite(flux.bp) ? clamp(flux.bp, 0.08, 1.12) : gVal;
      const rpVal = Number.isFinite(flux.rp) ? clamp(flux.rp, 0.08, 1.12) : gVal;
      const setBandBar = (ref, val, highlight = 0) => {
        const sc = clamp(val, 0.08, 1.06);
        ref.fg.scale.set(sc, 1.0 + highlight * 0.22, 1);
        ref.fg.position.x = -(1 - sc) * 0.34;
        ref.fgMat.opacity = 0.52 + highlight * 0.38;
        ref.dot.scale.setScalar(1.0 + highlight * 0.38);
        ref.dotMat.opacity = 0.38 + highlight * 0.58;
        ref.lMat.opacity = 0.76 + highlight * 0.24;
      };
      const bpHi = isBand ? clamp(Math.abs(bpVal - rpVal) * 2.4, 0, 1) : isFov ? (fovFlip < 0 ? 0.8 : 0.2) : isGap ? 0.15 : env * 0.75;
      const gHi = isBand ? clamp(Math.abs(gVal - rpVal) * 2.0, 0, 1) : clamp((1 - gVal) * 3.0, 0, 0.8);
      const rpHi = isBlend ? clamp((1 - rpVal) * 2.8, 0, 0.8) : 0.0;
      setBandBar(bandRefs.G, gVal, gHi);
      setBandBar(bandRefs.BP, bpVal, bpHi);
      setBandBar(bandRefs.RP, rpVal, rpHi);
    }
  };
}

// ===========================================================================
// STAGE 9: starspot-rotation (RS CVn / BY Dra / magnetically spotted rotator)
// ===========================================================================

function buildStarspotRotationStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: starspot-rotation';

  const star = makeStarAsset({
    radius: 1.62,
    bpRp: 1.38,
    archetype: 'spotted-active',
    lean,
    name: 'Spotted Rotator Star',
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  group.add(star.root);

  let tiltX = 0.22;
  let tiltZ = -0.18;

  return {
    group,
    cam: { dist: 8.6, fov: 38, elev: 0.08, az: 0.0, shiftX: 0.25, shiftY: 0.0, driftAz: 0.030, driftEl: 0.010 },
    minScaleZoom: 0.76, maxScaleZoom: 1.55,
    lens: { bloom: 0.28, exposure: 0.98, knee: 0.72, sky: 0.42 },
    configure(rc) {
      const h = hashString(rc.raw?.source_id || rc.id);
      tiltX = 0.16 + ((h % 7) - 3) * 0.04;
      tiltZ = -0.22 + (((h >> 3) % 7) - 3) * 0.05;
      star.root.rotation.set(tiltX, 0, tiltZ);
      const arch = rc.raw?.starArchetype || (rc.bp_rp >= 1.75 ? 'red-dwarf-m' : 'spotted-active');
      const prof = star.applyCase(rc, {
        forceArchetype: arch,
        frontBiasedSpots: true,
        spotActivity: 1.25
      });
      star.setRadius(1.56 * prof.radiusMul);
    },
    getStar: () => star,
    update(phase, time, flux, camera, height) {
      // Match the endpoints of the illustrated rotation without a jump.
      star.body.rotation.y = (phase - 0.50) * TAU;
      const dip = clamp(1 - flux.g, 0, 0.35);
      star.bodyMat.uniforms.uIntensity.value = lerp(1.02, 0.90, clamp(dip / 0.22, 0, 1));
      star.coronaMat.uniforms.uIntensity.value = lerp(1.02, 1.18, clamp(dip / 0.22, 0, 1));
      star.update(time, camera, height);
    }
  };
}

// ===========================================================================
// STAGE 10: pulsating-star (Cepheid / Mira / RR Lyrae radial + thermal pulse)
// ===========================================================================

function buildPulsatingStarStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: pulsating-star';

  const star = makeStarAsset({
    radius: 1.48,
    bpRp: 0.95,
    lean,
    name: 'Pulsating Star',
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  group.add(star.root);

  const shock = makeShockShell(lean, track);
  group.add(shock.mesh);

  let pulseAmp = 0.12;
  let nonRad = 0.0;
  let isMira = false;

  return {
    group,
    cam: { dist: 9.0, fov: 38, elev: 0.04, az: 0.0, shiftX: 0.25, shiftY: 0.0, driftAz: 0.032, driftEl: 0.010 },
    minScaleZoom: 0.78, maxScaleZoom: 1.50,
    lens: { bloom: 0.28, exposure: 0.98, knee: 0.72, sky: 0.42 },
    configure(rc) {
      isMira = rc.bp_rp >= 1.65 || (Number.isFinite(rc.raw?.abs_g) && rc.raw.abs_g < 0.8 && rc.bp_rp >= 1.2);
      const isHotPulsator = rc.bp_rp < 0.55;
      const phys = estimateStarPhysics(rc);
      const prof = star.applyCase(rc, { forceArchetype: rc.raw?.starArchetype || null });
      star.setRadius((isMira ? 1.32 : 1.36) * phys.radiusMul);
      pulseAmp = isMira ? 0.15 : (isHotPulsator ? 0.07 : 0.11);
      nonRad = isHotPulsator ? 0.035 : (isMira ? 0.02 : 0.008);
      shock.mat.uniforms.uColor.value.copy(prof.cCoronaInner).multiplyScalar(1.15);
    },
    getStar: () => star,
    update(phase, time, flux, camera, height) {
      star.body.rotation.y = time * star.profile.rotSpeed;
      const cyc = ((phase - 0.18) % 1 + 1) % 1;
      const pAngle = cyc * TAU;
      // Live temperature oscillation coupled to brightness (keep red/carbon giants richly crimson, never bleached!).
      const tempShift = clamp((flux.g - 1.0) * (isMira ? 1.15 : 2.1) + Math.cos(pAngle) * 0.18, -0.65, isMira ? 0.35 : 0.65);
      star.setPulsation(pulseAmp, pAngle + time * 0.35, { nonRadial: nonRad, tempShift });
      star.bodyMat.uniforms.uIntensity.value = clamp(0.84 + (flux.g - 1.0) * (isMira ? 0.45 : 0.80), 0.70, isMira ? 1.04 : 1.18);
      star.coronaMat.uniforms.uIntensity.value = clamp(0.92 + (flux.g - 1.0) * 0.95, 0.72, 1.32);
      star.update(time, camera, height);

      // Soft whisper-faint asymmetric atmospheric shock mist launched at compression peak (zero bubble edge!).
      const wave = (cyc + 0.08) % 1;
      shock.mesh.scale.setScalar(star.baseRadius * lerp(1.14, 2.35, Math.pow(wave, 0.78)));
      shock.mat.uniforms.uTime.value = time;
      shock.mat.uniforms.uOpacity.value = Math.sin(wave * Math.PI) * (1 - wave) * (isMira ? 0.48 : 0.32);
    }
  };
}

// ===========================================================================
// STAGE 11: solar-home (Our Sun / Sol, G2V home reference, no dip/occulter)
// ===========================================================================

function buildSolarHomeStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: solar-home';

  const star = makeStarAsset({
    radius: 1.56,
    bpRp: 0.82,
    absG: 4.67,
    archetype: 'solar-g',
    lean,
    name: 'The Sun (Sol)',
    seed: 5772,
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  group.add(star.root);
  proveSun(star, getGlobalStarFilter);
  let sunStart = null;

  return {
    group,
    cam: { dist: 7.9, fov: 38, elev: 0.05, az: 0.12, shiftX: 0.21, shiftY: 0.0, driftAz: 0.028, driftEl: 0.008 },
    lens: { bloom: 0.28, exposure: 0.98, knee: 0.72, sky: 0.36 },
    configure() {
      star.applyCase({ id: 'SUN', bp_rp: 0.82, abs_g: 4.67, raw: { bp_rp: 0.82, abs_g: 4.67 } }, { forceArchetype: 'solar-g' });
      star.setRadius(1.56);
      applyCanonicalSun(star, { near: 0.92 });
      sunStart = null;
    },
    getStar: () => star,
    update(_phase, time, _flux, camera, height) {
      sunStart ??= time;
      star.body.rotation.y = sunTurnTowards(-0.3) + (time - sunStart) * SUN_SPIN;
      star.bodyMat.uniforms.uIntensity.value = 0.92;
      star.coronaMat.uniforms.uIntensity.value = 0.78;
      star.update(time, camera, height);
    }
  };
}

// ===========================================================================
// STAGE 12: observed (Scientifically honest neutral observational stage)
// Used by default for all unestablished candidates (single-dip, repeated-dips,
// box-dip, complex-dips, long-fade, brightening). Shows ONLY what photometry
// supports: the host star tinted by bp_rp + a translucent dark "unknown"
// silhouette sized by r_occ = sqrt(depth) * R_star (or luminous swell for
// brightening, with NO occulter). Physical models appear ONLY when the user
// explicitly clicks "What could this be?" in the drawer.
// ===========================================================================

function buildObservedStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: observed';

  const star = makeStarAsset({
    radius: 1.50,
    bpRp: 1.0,
    lean,
    name: 'Observed Host Star',
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  group.add(star.root);

  // The translucent guide illustrates the blocked area of a uniform disc.
  // Its radius is bounded for legibility and does not identify a body.
  function makeSilhouetteMat(shapeMode) {
    return track(new T.ShaderMaterial({
      name: `Unknown occulter silhouette (${shapeMode})`,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: T.DoubleSide,
      uniforms: {
        uOpacity: { value: 0.94 },
        uRimColor: { value: new T.Color(0.96, 0.78, 0.50) },
        uBehind: { value: 0.0 },
        uMode: { value: shapeMode },
        uTime: { value: 0.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        ${GLSL_GAUSSIAN}
        uniform vec3 uRimColor;
        uniform float uBehind;
        uniform float uMode;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          if (uMode > 0.5 && uMode < 1.5) {
            // Box-dip: tall silky eclipse shadow band smoothly feathering to zero before all 4 quad edges (zero hard rectangle!)
            float wy = gaussian(p.y * 1.55) * (1.0 - smoothstep(0.62, 0.99, abs(p.y)));
            float ax = abs(p.x);
            float wxEdge = 1.0 - smoothstep(0.68, 0.99, ax);
            float core = (1.0 - smoothstep(0.32, 0.56, ax)) * wxEdge;
            float penumbra = (1.0 - smoothstep(0.28, 0.86, ax)) * 0.45 * wxEdge;
            float edgeGlow = gaussian((ax - 0.46) / 0.055) * wy * wxEdge * 0.48;
            float hairline = gaussian((ax - 0.46) / 0.010) * wy * wxEdge * 0.26;
            float mask = clamp((core * 0.84 + penumbra * 0.52) * wy, 0.0, 0.90);
            if (mask + edgeGlow <= 0.003) discard;
            vec3 voidCol = vec3(0.009, 0.012, 0.022);
            vec3 col = mix(voidCol, uRimColor * 0.85, clamp(edgeGlow + hairline, 0.0, 0.82));
            float a = max(mask * uOpacity, (edgeGlow * 0.48 + hairline)) * (1.0 - uBehind * 0.88);
            gl_FragColor = vec4(col, clamp(a, 0.0, 0.92));
            return;
          }
          if (uMode > 1.5) {
            // Long-fade: broad silky atmospheric eclipse shadow veil
            float wx = 1.0 - smoothstep(0.18, 0.98, abs(p.x));
            float wy = 1.0 - smoothstep(0.32, 0.98, abs(p.y));
            float mask = pow(wx * wy, 1.35);
            if (mask <= 0.002) discard;
            float rim = gaussian((abs(p.x) - 0.56) / 0.08) * wy * 0.24;
            vec3 col = vec3(0.010, 0.013, 0.024) + uRimColor * rim;
            float a = mask * uOpacity * 0.72 * (1.0 - uBehind * 0.88);
            gl_FragColor = vec4(col, clamp(a, 0.0, 0.86));
            return;
          }
          // Single-dip / repeated-dips / complex-dips: velvety pitch-black eclipse silhouette + delicate backlit rim
          float r = length(p);
          if (r > 1.18) discard;
          // Normalize so core silhouette radius sits at r = 0.82 inside the quad (leaving room for soft penumbra + rim)
          float rn = r / 0.82;
          float core = 1.0 - smoothstep(0.90, 1.02, rn);
          float penumbra = (1.0 - smoothstep(0.86, 1.24, rn)) * 0.36;
          float rimSoft = gaussian((rn - 0.99) / 0.055) * 0.52;
          float rimFine = gaussian((rn - 1.00) / 0.012) * 0.42;
          float ang = atan(p.y, p.x);
          // Whisper-thin scientific crosshair/arc ticks just outside the silhouette rim
          float tick = smoothstep(0.96, 0.995, abs(cos(ang * 2.0))) * gaussian((rn - 1.13) / 0.016) * 0.34;
          float guide = gaussian((rn - 1.10) / 0.008) * (0.14 + 0.06 * sin(ang * 16.0 - uTime * 0.25));
          vec3 voidCol = vec3(0.008, 0.010, 0.018);
          // Subtle inner limb shading so the silhouette feels softly volumetric rather than a flat cutout
          vec3 rimCol = uRimColor * (rimSoft + rimFine + tick + guide);
          float darkA = clamp(core * 0.92 + penumbra * 0.48, 0.0, 0.94);
          vec3 col = voidCol * darkA + rimCol * (1.0 - core * 0.72);
          float a = max(darkA * uOpacity, clamp(rimSoft * 0.55 + rimFine + tick + guide, 0.0, 0.85)) * (1.0 - uBehind * 0.88);
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
        }
      `
    }));
  }

  const pair = makeDiscPair();
  const crossing = new T.Group();
  group.add(crossing);
  const occGroup = new T.Group();
  occGroup.name = 'Unknown occulter silhouette';
  crossing.add(occGroup);

  // Core radius sits at 0.82 of half-width -> Plane(2.44, 2.44) makes rn = 1.0 correspond exactly to 1.0 unit radius!
  const discMat = makeSilhouetteMat(0);
  const discMesh = new T.Mesh(track(new T.PlaneGeometry(2.44, 2.44)), discMat);
  occGroup.add(discMesh);

  const boxMat = makeSilhouetteMat(1);
  const boxMesh = new T.Mesh(track(new T.PlaneGeometry(3.10, 3.60)), boxMat);
  occGroup.add(boxMesh);

  const complexGroup = new T.Group();
  const cSub1 = new T.Mesh(track(new T.PlaneGeometry(1.78, 1.78)), discMat);
  const cSub2 = new T.Mesh(track(new T.PlaneGeometry(1.26, 1.26)), discMat);
  const cSub3 = new T.Mesh(track(new T.PlaneGeometry(1.04, 1.04)), discMat);
  cSub2.position.set(0.56, 0.24, 0.01);
  cSub3.position.set(-0.52, -0.20, 0.02);
  complexGroup.add(cSub1, cSub2, cSub3);
  occGroup.add(complexGroup);

  const veilMat = makeSilhouetteMat(2);
  const veilMesh = new T.Mesh(track(new T.PlaneGeometry(4.8, 3.8)), veilMat);
  occGroup.add(veilMesh);

  // Soft additive luminous swell shell for brightening mode (NO occulter)
  const bHaloMat = track(new T.ShaderMaterial({
    name: 'Brightening luminous swell',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uColor: { value: new T.Color(0.58, 0.82, 1.0) }, uOpacity: { value: 0.0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      ${GLSL_GAUSSIAN}
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float r = length(vUv * 2.0 - 1.0);
        if (r > 1.0) discard;
        // Soft limb-corona ring behind the photosphere so the star's granulation stays crisp even at +76% peak!
        float ring = smoothstep(0.24, 0.44, r) * gaussian((r - 0.42) * 3.8);
        float tail = exp(-r * r * 4.2) * (1.0 - smoothstep(0.68, 1.0, r)) * 0.42;
        float g = (ring + tail) * (1.0 - smoothstep(0.76, 1.0, r));
        gl_FragColor = vec4(uColor * g * uOpacity, g * uOpacity);
      }
    `
  }));
  const bHalo = new T.Mesh(track(new T.PlaneGeometry(5.6, 5.6)), bHaloMat);
  bHalo.renderOrder = 1;
  bHalo.visible = false;
  group.add(bHalo);

  let mode = 'single-dip';
  let starR = 1.50;
  let occR = 0.55;
  let occOrbitR = 2.25;
  let markedDepthCur = 0.08;
  let hasOcculter = true;
  let activeNucleus = false;
  let brightTint = new T.Color(0.62, 0.84, 1.0);
  const _haloWhite = new T.Color(1, 1, 1);
  const _haloBlue = new T.Color(0.62, 0.84, 1.0);

  const cam = { dist: 9.0, fov: 38, elev: 0.04, az: 0.0, shiftX: 0.28, shiftY: -0.01, driftAz: 0.024, driftEl: 0.008 };
  const stage = {
    group,
    cam,
    minScaleZoom: 0.72, maxScaleZoom: 1.65,
    lens: { bloom: 0.26, exposure: 0.98, knee: 0.72, sky: 0.40 },
    configure(rc) {
      mode = rc.stageType || 'single-dip';
      const raw = rc.raw || {};
      const uncertainRadius = !!raw.distUncertain || !Number.isFinite(raw.abs_g);
      const safeRc = uncertainRadius ? { ...rc, abs_g: null, raw: { ...raw, abs_g: null } } : rc;
      const prof = star.applyCase(safeRc);
      activeNucleus = prof.isActiveNucleus;
      starR = 1.26 * prof.radiusMul;
      star.setRadius(starR);

      const isArt = !!raw.is_artefact || mode === 'instrument-artefact';
      const markedDepth = Number.isFinite(raw.markedDepth) ? raw.markedDepth : (Number.isFinite(raw.g_depth) ? Math.abs(raw.g_depth) : rc.gDepth || 0);
      markedDepthCur = clamp(markedDepth, 0, 1);
      hasOcculter = !raw.alone && !activeNucleus && mode !== 'brightening' && !isArt && markedDepth > 0.0005 && passesInFront(raw);
      occR = clamp(Math.sqrt(clamp(markedDepth, 0, 1)), 0.11, 0.94) * starR;
      // Always clear starR + occR with generous space so deep-dip discs (e.g. 47.2%) never embed inside the star at elongation.
      const occFrac = hasOcculter ? (occR / Math.max(0.5, starR)) : 0;
      const orbitMul = hasOcculter && mode !== 'long-fade' ? Math.max(1.55, (1.0 + occFrac) * 1.32) : 1.55;
      occOrbitR = starR * orbitMul;
      const isDeepOcc = hasOcculter && occFrac > 0.34;
      const maxSpan = hasOcculter && mode !== 'long-fade' ? (orbitMul + (mode === 'box-dip' ? 0.25 : occFrac * 1.18)) : 1.0;
      cam.dist = mode === 'long-fade' ? 9.6 : Math.max(9.0, 9.0 + Math.max(0, maxSpan - 1.92) * 5.2);
      cam.shiftX = isDeepOcc ? 0.24 : 0.28;
      stage.minScaleZoom = isDeepOcc ? 1.0 : 0.72;

      discMesh.visible = hasOcculter && (mode === 'single-dip' || mode === 'repeated-dips');
      boxMesh.visible = hasOcculter && mode === 'box-dip';
      complexGroup.visible = hasOcculter && mode === 'complex-dips';
      veilMesh.visible = hasOcculter && mode === 'long-fade';
      occGroup.visible = hasOcculter;

      // Subtle rim tint cues colour signature without claiming a physical object
      const cb = raw.colour_badge || '';
      const rim = cb === 'strongly-reddened' ? [0.95, 0.56, 0.36]
        : cb === 'reddened' ? [0.94, 0.72, 0.44]
        : cb === 'bluer-when-fainter' ? [0.56, 0.82, 1.00]
        : [0.88, 0.86, 0.80];
      discMat.uniforms.uRimColor.value.setRGB(rim[0], rim[1], rim[2]);
      boxMat.uniforms.uRimColor.value.setRGB(rim[0], rim[1], rim[2]);
      veilMat.uniforms.uRimColor.value.setRGB(rim[0], rim[1], rim[2]);

      bHalo.visible = !activeNucleus && mode === 'brightening';
      if (cb === 'redder-when-brighter') brightTint.setRGB(1.0, 0.72, 0.44);
      else brightTint.copy(prof.cMid).lerp(_haloWhite, 0.35).lerp(_haloBlue, cb === 'bluer-when-brighter' ? 0.25 : 0.0);
      bHaloMat.uniforms.uColor.value.copy(brightTint);
    },
    // An active nucleus is a point of light without a surface.
    getStar: () => activeNucleus ? null : star,
    update(phase, time, flux, camera, height, _w, _ws, orbit) {
      star.body.rotation.y = time * star.profile.rotSpeed;
      // Filter harmony: H-alpha stays monochrome crimson-rose (no pale-blue guides or halos);
      // Coronagraph hides the additive swell halo so nothing glows over the occulting disc.
      const obsFilter = getGlobalStarFilter();
      const obsHa = obsFilter === 'halpha';
      if (mode === 'brightening') {
        const up = clamp((flux.g - 1.0) * 1.15, 0, 1.2);
        star.setRadius(activeNucleus ? starR : starR * (1.0 + up * 0.06));
        star.bodyMat.uniforms.uIntensity.value = clamp(0.88 + up * 0.22, 0.84, 1.12);
        star.coronaMat.uniforms.uIntensity.value = clamp(0.92 + up * 0.48, 0.86, 1.48);
        bHalo.visible = !activeNucleus && obsFilter !== 'coronagraph';
        bHalo.scale.setScalar(starR * (0.98 + up * 0.34));
        if (camera) bHalo.lookAt(camera.position);
        if (obsHa) bHaloMat.uniforms.uColor.value.setRGB(1.0, 0.38, 0.50);
        else bHaloMat.uniforms.uColor.value.copy(brightTint);
        // Restrained swell glow: the previous 0.46 cap painted a flat grey-blue fog donut ~2.4 R* wide.
        bHaloMat.uniforms.uOpacity.value = clamp(0.04 + up * 0.16, 0.03, 0.20);
      } else {
        const dip = clamp(1 - flux.g, 0, 0.92);
        // Where nothing passes in front, the star itself loses the light that Gaia missed.
        star.bodyMat.uniforms.uIntensity.value = hasOcculter ? lerp(1.0, 0.84, dip * 0.55) : 1 - 0.85 * dip;
        star.coronaMat.uniforms.uIntensity.value = hasOcculter ? lerp(1.0, 0.88, dip * 0.45) : 1 - dip;
        if (hasOcculter) {
          orientCrossing(crossing, orbit);
          discMat.uniforms.uTime.value = time;
          boxMat.uniforms.uTime.value = time;
          veilMat.uniforms.uTime.value = time;
          if (mode === 'long-fade') {
            occGroup.visible = true;
            veilMat.uniforms.uOpacity.value = 0.94;
            const sx = lerp(-2.75, 2.75, phase) * starR;
            occGroup.position.set(sx, 0, starR * 1.35);
            occGroup.scale.setScalar(Math.max(starR * 0.85, occR * 1.25));
          } else {
            const isArc = !!(orbit && orbit.isArc);
            const occFrac = occR / Math.max(0.5, starR);
            let ox = 0, oy = 0, oz = occOrbitR, arcFade = 1.0;
            if (isArc) {
              // Wide-orbit front chord crossing: keeps the star prominent and avoids inventing an unobserved 360-deg orbit.
              const s = (phase - 0.5) * 2.0;
              const spanX = starR * Math.max(2.65, (1.0 + occFrac) * 2.15);
              ox = s * spanX;
              oy = (mode === 'complex-dips' ? Math.sin(s * Math.PI) * 0.10 : s * s * 0.06) * starR;
              oz = occOrbitR - s * s * 0.52 * starR;
              arcFade = smootherstep(0.0, 0.16, phase) * smootherstep(1.0, 0.84, phase);
            } else {
              const ang = (phase - 0.5) * TAU;
              ox = Math.sin(ang) * occOrbitR;
              oy = Math.sin(ang * 2.0) * 0.04 * starR;
              oz = Math.cos(ang) * occOrbitR;
            }
            occGroup.visible = !isArc || arcFade > 0.004;
            discMat.uniforms.uOpacity.value = 0.94 * arcFade;
            boxMat.uniforms.uOpacity.value = 0.94 * arcFade;
            occGroup.position.set(ox, oy, oz);
          }
          pair.sample(camera, star.body, occGroup, starR, occR);
          if (mode !== 'long-fade') {
            const persp = clamp(pair.db / pair.da, 0.42, 1.48);
            if (mode === 'box-dip') {
              // Area-faithful vertical shadow band width: integrates ~markedDepth of the star disc (floor keeps shallow ~1-2% dips legible)
              const boxSx = clamp(markedDepthCur * 1.42, 0.04, 0.92) * starR * persp;
              occGroup.scale.set(boxSx, starR * persp * 0.98, 1);
            } else {
              occGroup.scale.setScalar(occR * persp);
            }
          }
          // A single passage can also lie behind the star when viewed from
          // the opposite side. Compare actual distances in world space.
          const rear = (pair.db - pair.da) / Math.max(0.001, pair.a.distanceTo(pair.b));
          const behind = smoothstep(-0.18, 0.24, rear);
          discMat.uniforms.uBehind.value = behind;
          boxMat.uniforms.uBehind.value = behind;
          veilMat.uniforms.uBehind.value = behind;
          const order = pair.front ? (obsFilter === 'coronagraph' ? 4 : 6) : 0;
          discMesh.renderOrder = boxMesh.renderOrder = veilMesh.renderOrder = order;
          cSub1.renderOrder = cSub2.renderOrder = cSub3.renderOrder = order;
          if (camera) occGroup.lookAt(pair.eye);
          // A question about the cause is open: the star stands alone, and the camera stays where it is.
          if (orbit?.bare) occGroup.visible = false;
        }
      }
      star.update(time, camera, height);
    }
  };
  return stage;
}

// ===========================================================================
// Public Factory: createHypothesisStage
// ===========================================================================

export async function createHypothesisStage({ lean = false, load = null, maxAniso = 4 } = {}) {
  const scene = new T.Scene();
  scene.name = 'Gaia DR4 Hypothesis Stage';
  scene.background = null; // Shares external Panorama sky mounted by the engine.

  const root = new T.Group();
  root.name = 'Hypothesis Stage Root';
  scene.add(root);

  const disposables = [];
  const track = (obj) => {
    if (obj && typeof obj.dispose === 'function') disposables.push(obj);
    return obj;
  };

  const parallax = makeParallaxStars(lean, track);
  root.add(parallax.pts);

  // The Alpha Centauri and 1:1 giants stages bake ~150 ms of procedural textures (craters, noise
  // LUTs, two galaxy references). Bake them first in ~5 ms background slices; the builders below
  // then only wrap the finished pixels, so no single task blocks a film frame.
  await prebakeAlphaCentauriStage();
  await prebakeBlackHoleTransfer(lean, track);
  await prebakeScaleGiantsStage(lean);

  // Build the 17 hypothesis stages incrementally across macrotask ticks so background
  // streaming during Act 4 (t > 108 s) never drops a frame (~157 ms -> <12 ms slices).
  const yieldTick = () => new Promise(r => setTimeout(r, 8));
  const stageBuilders = [
    ['observed',             () => buildObservedStage(lean, track)],
    ['dust-disk',            () => buildDustDiskStage(lean, track)],
    ['dust-cloud',           () => buildDustCloudStage(lean, track)],
    ['plateau-eclipse',      () => buildPlateauEclipseStage(lean, track)],
    ['white-dwarf-debris',   () => buildWhiteDwarfDebrisStage(lean, track)],
    ['be-star-envelope',     () => buildBeStarEnvelopeStage(lean, track)],
    ['brightening-outburst', () => buildBrighteningOutburstStage(lean, track)],
    ['microlensing',         () => buildMicrolensingStage(lean, track)],
    ['eclipsing-binary',     () => buildEclipsingBinaryStage(lean, track)],
    ['exoplanet-transit',    () => buildExoplanetTransitStage(lean, track)],
    ['artefact-epsl',        () => buildArtefactEpslStage(lean, track)],
    ['starspot-rotation',    () => buildStarspotRotationStage(lean, track)],
    ...Object.entries(MORE_STAGES).map(([key, more]) => [key, () => more.build(STAGE_KIT, lean, track)]),
    ['pulsating-star',       () => buildPulsatingStarStage(lean, track)],
    ['solar-home',           () => buildSolarHomeStage(lean, track)],
    ['triple-star',          () => buildAlphaCentauriStage(lean, track)],
    ['scale-giants',         () => buildScaleGiantsStage(lean, track, load, maxAniso)],
    ['black-hole',           () => buildBlackHoleStage(lean, track)]
  ];
  const stages = {};
  for (let i = 0; i < stageBuilders.length; i++) {
    const [key, build] = stageBuilders[i];
    stages[key] = build();
    const group = stages[key].group;
    group.visible = false;
    // Three.js normally recomputes every hidden stage's transforms on every
    // draw. Only the active stage and explicit rehearsals need world matrices.
    // Both set visibility before drawing, so the first frame is fully updated.
    const updateWorld = group.updateMatrixWorld;
    group.updateMatrixWorld = function (force) {
      if (this.visible) updateWorld.call(this, force);
    };
    group.traverse(part => { if (part.userData.shine) (stages[key].glints ??= []).push(part); });
    root.add(group);
    if (i < stageBuilders.length - 1) await yieldTick();
  }
  const STAGE_ALIAS = {
    'flare-star': 'brightening-outburst',
    'ringed-companion': 'dust-disk',
    'single-dip': 'observed',
    'repeated-dips': 'observed',
    'box-dip': 'observed',
    'complex-dips': 'observed',
    'long-fade': 'observed',
    'brightening': 'observed',
    'instrument-artefact': 'artefact-epsl',
    'known-eclipsing-binary': 'eclipsing-binary',
    'known-planet-candidate': 'exoplanet-transit',
    'known-emission-star': 'be-star-envelope'
  };
  const STAGE_KEYS = Object.keys(stages);

  // Every star can be reached down to 1.28 radii from its centre, like the Sun in free flight. What lies
  // on the way (dust, rings, gas, a planet, a companion) fades while the camera is close to it.
  const nearFade = { value: new T.Vector2(0, 1) };
  for (const key of STAGE_KEYS) {
    const stage = stages[key];
    if (!stage.getStar) continue;
    const kept = new Set((stage.stars ?? [stage.getStar()]).flatMap(star => [star.body, star.corona, star.glint]));
    // Bodies for comparison bring a setting of their own.
    const own = new Set();
    stage.fading?.traverse(obj => { if (obj.material) for (const m of [obj.material].flat()) own.add(m); });
    stage.group.traverse(obj => {
      if (obj.material && !kept.has(obj)) for (const m of [obj.material].flat()) if (!own.has(m)) fadeNearCamera(m, nearFade);
    });
    // Several stars of one system: the one that is reached stays, and the others fade like everything else on the way.
    if (MORE_STAGES[key]) for (const star of stage.stars ?? []) {
      star.nearFade = { value: new T.Vector2(0, 1) };
      for (const part of [star.body, star.corona, star.glint]) for (const m of [part?.material].flat()) if (m) fadeNearCamera(m, star.nearFade);
    }
  }
  const fadeStars = () => { for (const star of activeStage.stars ?? []) if (star.nearFade) star === target ? star.nearFade.value.set(0, 1) : star.nearFade.value.copy(nearFade.value); };
  const way = createSurfaceApproach();
  // Without a star to reach, the wheel keeps the limits of the framed view.
  const FRAMED_LIMIT = 0.48;

  // Collect all orbital guide rings & barycenter markers once so they fade in strictly while scrubbing/orbiting.
  const orbitGuides = [];
  root.traverse(obj => {
    if (obj.userData?.isOrbitGuide) orbitGuides.push(obj);
  });

  let currentCase = resolveCase(STAGE_DEFAULTS.be);
  proveCauses(stages, { host: () => [root.userData.shows?.()].flat()[0]?.proof, stageType: () => currentCase.stageType, mechanism: () => currentCase.raw?.artefact_mechanism });
  let activeStage = stages[currentCase.stageType];
  let disposed = false;
  let currentScaleZoom = 1.0;
  let currentGiantness = 0.0;

  // Smooth interactive orbit & camera transition state.
  // canonDir: unit direction from the stage origin to the authored (no user drag, no drift) camera,
  // so periodic stages can phase-lock their geometry to the real light curve (eclipse at the dip).
  const camState = { yaw: 0, pitch: 0, zoom: 1, precessOff: 0, needsSnap: true, lastTime: null, wasActive: false, canonDir: new T.Vector3(0, 0, 1) };
  let orbitHintSmooth = 0;
  // The zoom of the picture. Stages see camState.zoom, which stays at the start of the way down.
  let zoomNow = 1, target = null, pace = 1, closestRadii = way.closest, uncovered = 1;
  let framedAtOne = 1, lastDistance = 1;
  // Turn of the camera with the ground below it, and the star and angle it was read from.
  let hover = 0, spinOf = null, spinWas = 0;
  let pictureScale = 1, fieldOfView = 38, frameTime = 0, snapped = true;
  const pivot = new T.Vector3(), centreOfStar = new T.Vector3(), outward = new T.Vector3();
  // Close in, the view tilts up until the curved edge of the star and its glow come into the picture.
  // Dragging up lowers the view until it looks straight down, dragging down raises it again.
  let look = 1, lookDrag = 0, lookWas = 0;
  const composeAt = new T.Vector3(), RIGHT = new T.Vector3(1, 0, 0);
  const spinAxis = new T.Vector3(), spinTurn = new T.Quaternion();
  // A view that goes on to another body starts from the place and direction of the last picture.
  const lastPlace = new T.Vector3(), lastTurn = new T.Quaternion(), restPlace = new T.Vector3(), restTurn = new T.Quaternion();
  const NO_TURN = new T.Quaternion();
  let carry = 0;
  const dirVec = new T.Vector3();
  const rightVec = new T.Vector3();
  const upVec = new T.Vector3();
  const aimVec = new T.Vector3();
  const canonRight = new T.Vector3();
  const canonUp = new T.Vector3();

  // Single authoritative continuous star scale/framing from estimateStarPhysics (matches top-left badge & shader).
  function setCase(caseObj, { soft = false } = {}) {
    if (disposed) return;
    const prevKey = activeStage;
    currentCase = resolveCase(caseObj);
    const targetKey = STAGE_ALIAS[currentCase.stageType] || currentCase.stageType;
    for (const key of STAGE_KEYS) {
      stages[key].group.visible = key === targetKey;
    }
    activeStage = stages[targetKey];
    if (prevKey !== activeStage) prevKey?.leave?.();
    parallax.pts.visible = !activeStage.hideParallax;
    activeStage.configure?.(currentCase);
    const skipScale = !currentCase || currentCase.raw?.isContext || currentCase.raw?.kind === 'black-hole'
      || currentCase.stageType === 'solar-home' || currentCase.stageType === 'triple-star'
      || currentCase.stageType === 'scale-giants'
      || currentCase.stageType === 'black-hole' || currentCase.stageType === 'microlensing';
    const phys = skipScale ? null : estimateStarPhysics(currentCase);
    if (phys && phys.sizeKnown) {
      const lo = activeStage.minScaleZoom ?? 0.72;
      const hi = activeStage.maxScaleZoom ?? 1.65;
      currentScaleZoom = clamp(phys.camZoom, lo, hi);
      currentGiantness = phys.giantness;
    } else {
      currentScaleZoom = 1.0;
      currentGiantness = 0.0;
    }
    if (!soft || !prevKey) camState.needsSnap = true;
  }

  // Initialize cleanly to the primary featured case.
  setCase(STAGE_DEFAULTS.be);

  // The engine widens the field on a narrow screen after this update, and a small layout scales
  // the picture. The stages get that projection now, because a star sets its glare and its
  // detail by its size on the screen. The camera keeps the authored field for the engine.
  function project(camera) {
    camera.fov = fitVerticalFov(fieldOfView, camera.aspect);
    camera.zoom = pictureScale;
    camera.updateProjectionMatrix?.();
    camera.fov = fieldOfView;
    camera.zoom = 1;
    camera.updateMatrixWorld(false);
  }

  // Take the camera from the framed view towards the surface. The direction of view stays, so the star
  // keeps its place beside the card or above the sheet, and a star off the centre glides into that place.
  camState.approach = camera => {
    const star = target;
    if (!star || !camera) return;
    if (activeStage.getPivot) activeStage.getPivot(pivot); else pivot.set(0, 0, 0);
    if (activeStage.getStarCentre) activeStage.getStarCentre(centreOfStar); else star.body.getWorldPosition(centreOfStar);
    outward.subVectors(camera.position, pivot);
    const framed = outward.length() * way.from / camState.zoom;
    outward.normalize();
    const radius = star.surfaceRadius(outward);
    // A disc that covers the star works from a distance only, so the old limit stays while it is in use.
    // The whole way then counts as the view from outside: no surface is in sight, and nothing gives way to it.
    const covered = getGlobalStarFilter() === 'coronagraph';
    const wanted = covered ? Math.max(way.closest, FRAMED_LIMIT / way.from * framed / radius) : way.closest;
    closestRadii = snapped ? wanted : damp(closestRadii, wanted, 5, frameTime);
    uncovered = snapped ? +!covered : damp(uncovered, +!covered, 5, frameTime);
    if (covered && uncovered < 1e-3) uncovered = 0;
    way.set(radius, framed, closestRadii);
    if (camState.arrived) {
      if (zoomNow < way.from) zoomNow = way.zoomAt(framed * zoomNow / way.from);
      camState.arrived = false;
    }
    if (snapped) zoomNow = Math.max(zoomNow, way.closestZoom);
    const down = zoomNow < way.from;
    composeAt.set(0, 0, 0);
    const progress = down ? way.progress(zoomNow) * uncovered : 0;
    pace = down ? lerp(1, way.pace(zoomNow), uncovered) : 1;
    framedAtOne = framed / way.from;
    lastDistance = down ? way.distance(zoomNow) : framedAtOne * zoomNow;

    // Close in, the camera stays with the ground below it. Far out it returns to the line of sight from Earth.
    const spin = star.body.rotation.y;
    if (snapped) hover = 0;
    else if (spinOf === star) hover += Math.atan2(Math.sin(spin - spinWas), Math.cos(spin - spinWas)) * (1 - pace);
    spinOf = star;
    spinWas = spin;
    const front = TAU * Math.round(hover / TAU);
    hover = damp(hover, front, 1.2 * smoothstep(0.25, 0.9, pace), frameTime);

    way.fade(down && uncovered > 0 ? zoomNow : way.from, nearFade.value);
    if (uncovered > 0) nearFade.value.x /= uncovered; // the reach of the fade shrinks towards the camera
    fadeStars();
    if (down) {
      camState.outside = 1 - smoothstep(0.25, 0.70, progress);
      camState.framed = lerp(lastDistance, framed, uncovered);
      const reached = smoothstep(0, 0.55, progress);
      camera.position.lerpVectors(pivot, centreOfStar, reached).addScaledVector(outward, lastDistance);
      // The point that a small layout holds in its free part goes over to the star, which may be off the centre.
      composeAt.multiplyScalar(1 - reached).addScaledVector(centreOfStar, reached);
    }
    if (Math.abs(hover - front) > 1e-6) {
      spinAxis.setFromMatrixColumn(star.body.matrixWorld, 1).normalize();
      spinTurn.setFromAxisAngle(spinAxis, hover);
      camera.position.sub(centreOfStar).applyQuaternion(spinTurn).add(centreOfStar);
      composeAt.sub(centreOfStar).applyQuaternion(spinTurn).add(centreOfStar);
      camera.quaternion.premultiply(spinTurn);
    }
    const turned = lookDrag - lookWas;
    lookWas = lookDrag;
    const tilting = smoothstep(0.45, 1, progress);
    if (snapped || tilting === 0) look = 1;
    else look = clamp(look + turned * 0.55, 0, 1);
    if (tilting * look > 0) {
      // The edge of the star stands half way between the middle and the top of the free part of the picture.
      const { height: share = 1 } = camState.studyLayout ?? {};
      const half = Math.tan(fitVerticalFov(fieldOfView, camera.aspect) * 0.5 * DEG) / pictureScale;
      const edge = Math.asin(Math.min(1, radius / lastDistance));
      const tilt = Math.max(0, edge - Math.atan(0.5 * (share ?? 1) * half)) * tilting * look;
      camera.quaternion.multiply(spinTurn.setFromAxisAngle(RIGHT, tilt));
      // A small layout moves this point into its free part. It turns with the view, so the tilt stays.
      spinAxis.copy(RIGHT).applyQuaternion(camera.quaternion);
      composeAt.sub(camera.position).applyAxisAngle(spinAxis, tilt).add(camera.position);
    }
    if (down) camera.near = Math.min(camera.near, 0.3 * (lastDistance - radius)); // the fade ends at 0.35
    project(camera);
  };

  function getFluxAt(phase, caseObj) {
    return computeFluxAt(phase, caseObj || currentCase.raw || currentCase);
  }

  function update(phase, time, opts = {}) {
    if (disposed) return;
    const {
      camera,
      dimensions,
      lens,
      sky,
      orbitYaw = 0,
      orbitPitch = 0,
      orbitLook = 0, // the sum of all vertical drags, without the limits of the pitch
      orbitZoom = 1,
      orbitHint = 0,
      realFlux = null,
      precessOff = 0,
      isArc = false,
      bare = false,
      active = true
    } = opts;

    root.visible = Boolean(active);
    if (!active) {
      camState.wasActive = false;
      return;
    }

    const p = Number.isFinite(phase) ? clamp(phase, 0, 1) : 0.5;
    const t = Number.isFinite(time) ? time : 0;
    const width = Math.max(1, dimensions?.x || camera?.aspect * 914 || 1920);
    const height = Math.max(1, dimensions?.y || 914);
    const aspect = width / height;
    // Frame hero around 39-41% from left edge on widescreen; centered on narrow viewports (aspect < 1.15).
    // The Story film has no card beside the star, so the star stands in the middle.
    const widescreen = opts.film ? 0 : smoothstep(1.10, 1.48, aspect);

    // No limit on the turn: whole turns count, so the way back to the front is never cut short.
    const tgtYaw = Number.isFinite(orbitYaw) ? orbitYaw : 0;
    const tgtPitch = Number.isFinite(orbitPitch) ? clamp(orbitPitch, -1.05, 1.05) : 0;
    const before = target;
    target = opts.approach === false ? null : activeStage.getStar?.() ?? null;
    // Film and story keep their picture of a star at every distance.
    for (const star of activeStage.stars ?? [activeStage.getStar?.()]) if (star) star.closeUp = opts.approach !== false;
    const lowest = target && target === before ? way.closestZoom : target ? 0 : activeStage.getAimOffset ? 0.28 : FRAMED_LIMIT;
    const tgtZoom = Number.isFinite(orbitZoom) ? clamp(orbitZoom, lowest, opts.film || opts.transit ? 60 : 4.2) : 1;

    const rawDt = camState.lastTime === null ? 0 : t - camState.lastTime;
    const snap = opts.film || camState.needsSnap || !camState.wasActive || rawDt < 0 || rawDt > 0.45;
    if (snap) {
      camState.yaw = tgtYaw;
      camState.pitch = tgtPitch;
      lookDrag = orbitLook;
      zoomNow = tgtZoom;
      orbitHintSmooth = clamp(orbitHint, 0, 1);
      camState.needsSnap = false;
    } else if (rawDt > 0) {
      const dt = Math.min(rawDt, 0.1);
      // The view changes between a star and a body without a way down: go on from the same distance.
      if (before && !target && zoomNow < way.from) zoomNow = lastDistance / framedAtOne;
      camState.yaw = damp(camState.yaw, tgtYaw, 7.5, dt);
      camState.pitch = damp(camState.pitch, tgtPitch, 7.5, dt);
      lookDrag = damp(lookDrag, orbitLook, 7.5, dt);
      zoomNow = opts.transit ? tgtZoom : damp(zoomNow, tgtZoom, 7.5, dt); // a flight gives the distance itself
      orbitHintSmooth = damp(orbitHintSmooth, clamp(orbitHint, 0, 1), 6.5, dt);
    }
    snapped = snap;
    frameTime = snap ? 0 : Math.min(rawDt, 0.1);
    camState.zoom = target ? Math.max(zoomNow, way.from) : zoomNow;
    camState.arrived = !snap && !before && !!target;
    camState.outside = 1;
    camState.framed = 0;
    if (!target) {
      pace = 1;
      hover = 0;
      spinOf = null;
      nearFade.value.set(0, 1);
      fadeStars();
    }
    camState.precessOff = Number.isFinite(precessOff) ? precessOff : 0;
    camState.pairs = opts.pairs || null;
    camState.unseen = opts.unseen;
    camState.glow = opts.glow || null;
    camState.dust = opts.dust || null;
    camState.isArc = Boolean(isArc);
    camState.studyLayout = opts.studyLayout;
    camState.still = Boolean(opts.still);
    camState.open = opts.open ?? null;
    for (let i = 0; i < orbitGuides.length; i++) {
      const g = orbitGuides[i];
      const op = (g.userData.baseOpacity ?? 0.12) * orbitHintSmooth;
      g.visible = op > 0.002;
      if (g.material?.uniforms?.uOpacity) g.material.uniforms.uOpacity.value = op;
      else if (g.material) g.material.opacity = op;
    }
    camState.lastTime = t;
    camState.wasActive = true;

    activeStage.prepareCamera?.(t, width, height, widescreen, camState);
    const cfg = activeStage.cam;
    if (camera) {
      const drift = camState.still ? 0 : pace; // reduced motion
      const az = (cfg.az ?? 0) + camState.yaw + Math.sin(t * 0.11) * (cfg.driftAz ?? 0) * drift;
      const el = clamp((cfg.elev ?? cfg.el ?? 0) + camState.pitch + Math.cos(t * 0.085) * (cfg.driftEl ?? 0) * drift, -1.18, 1.18);
      const corPull = (!activeStage.getAimOffset && !activeStage.starless && getGlobalStarFilter() === 'coronagraph') ? 1.52 : 1.0;
      const dist = cfg.dist * camState.zoom * currentScaleZoom * corPull;

      const ce = Math.cos(el);
      dirVec.set(Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce).normalize();
      rightVec.crossVectors(WORLD_UP, dirVec);
      if (rightVec.lengthSq() < 1e-6) rightVec.set(1, 0, 0);
      else rightVec.normalize();
      upVec.crossVectors(dirVec, rightVec).normalize();

      const hh = dist * Math.tan((cfg.fov * 0.5) * DEG);
      const hw = hh * Math.min(aspect, 2.2);
      // Shift lookAt slightly right on desktop (clear of right-side HUD card),
      // and slightly downward on portrait phones so the star sits cleanly above the bottom sheet.
      const portraitShift = clamp((0.88 - aspect) / 0.42, 0, 1);
      if (activeStage.getAimOffset) activeStage.getAimOffset(aimVec);
      else aimVec.set(0, 0, 0);
      aimVec
        .addScaledVector(rightVec, cfg.shiftX * hw * widescreen)
        .addScaledVector(upVec, ((cfg.shiftY || 0) - portraitShift * 0.44) * hh);

      // Authored line of sight (camera position / dist is zoom-invariant): az/elev + framing shift only.
      {
        const azC = cfg.az ?? 0;
        const elC = clamp(cfg.elev ?? cfg.el ?? 0, -1.18, 1.18);
        const cd = camState.canonDir;
        cd.set(Math.sin(azC) * Math.cos(elC), Math.sin(elC), Math.cos(azC) * Math.cos(elC));
        canonRight.crossVectors(WORLD_UP, cd);
        if (canonRight.lengthSq() < 1e-6) canonRight.set(1, 0, 0); else canonRight.normalize();
        canonUp.crossVectors(cd, canonRight).normalize();
        const th = Math.tan((cfg.fov * 0.5) * DEG);
        cd.addScaledVector(canonRight, cfg.shiftX * th * Math.min(aspect, 2.2) * widescreen)
          .addScaledVector(canonUp, ((cfg.shiftY || 0) - portraitShift * 0.44) * th)
          .normalize();
      }

      camera.up.copy(WORLD_UP);
      camera.position.copy(aimVec).addScaledVector(dirVec, dist);
      camera.lookAt(aimVec);

      fieldOfView = cfg.fov + currentGiantness * 4.0;
      pictureScale = opts.pictureScale || 1;
      camera.near = activeStage.getAimOffset ? clamp(dist * 0.06, 0.012, 0.08) : 0.08;
      camera.far = Math.max(260, dist * 1.5 + 40); // on the way in and out the stars stand far away
      project(camera);
      if (!activeStage.placesCamera) {
        camState.approach(camera);
        if (snapped) carry = 0;
        else if (before !== target) {
          carry = 1;
          restPlace.subVectors(lastPlace, camera.position);
          restTurn.copy(camera.quaternion).invert().premultiply(lastTurn);
        }
        if (carry > 0) {
          camera.position.addScaledVector(restPlace, carry);
          camera.quaternion.premultiply(spinTurn.slerpQuaternions(NO_TURN, restTurn, carry));
          project(camera);
          carry = damp(carry, 0, 3, frameTime);
          if (carry < 1e-4) carry = 0;
        }
        lastPlace.copy(camera.position);
        lastTurn.copy(camera.quaternion);
      }
    }

    if (parallax.pts.visible) {
      parallax.mat.uniforms.uH.value = height;
      // With reduced motion the stars do not twinkle.
      if (!opts.still) parallax.mat.uniforms.uTime.value = t;
    }

    const flux = (realFlux && Number.isFinite(realFlux.g))
      ? realFlux
      : computeFluxAt(p, currentCase.raw || currentCase);
    camState.bare = !!bare;
    const lensOverride = activeStage.update(p, t, flux, camera, height, width, widescreen, camState) || {};
    // The stars themselves are what counts, most of all where several stand together, in the film as in Explore.
    const glints = activeStage.glints ?? [], lit = glints.filter(glint => { for (let part = glint; part; part = part.parent) if (!part.visible) return false; return true; }).length;
    for (const glint of glints) glint.userData.shine.value = lit > 1 ? SHINE.together : SHINE.alone;

    if (lens) {
      const lc = activeStage.lens;
      lens.bloom = clamp(lensOverride.bloom ?? lc.bloom, 0.16, 0.32);
      lens.exposure = clamp(lensOverride.exposure ?? lc.exposure, 0.88, 1.06);
      lens.sharpness = 0.24;
      if (lens.uniforms?.knee) {
        lens.uniforms.knee.value = clamp(lensOverride.knee ?? lc.knee, 0.6, 1.0);
      }
      if (lens.grade?.set) {
        lens.grade.set(1.04, 1.08, 0, 0.08);
      }
    }

    if (sky?.set) {
      // The lens draws its own deflected sky. Around the orbits of the central stars it gives way to this one.
      const gain = activeStage === stages['black-hole'] ? lensOverride.sky
        : clamp(lensOverride.sky ?? activeStage.lens.sky, 0.35, 0.55);
      sky.set(gain);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const key of STAGE_KEYS) {
      try { stages[key].dispose?.(); } catch { /* ignore */ }
    }
    for (let i = disposables.length - 1; i >= 0; i--) {
      try { disposables[i].dispose(); } catch { /* ignore double-dispose */ }
    }
    disposables.length = 0;
    root.clear();
    root.removeFromParent();
  }

  const PREWARM_ORDER = [
    'observed', 'dust-disk', 'dust-cloud', 'plateau-eclipse',
    'be-star-envelope', 'eclipsing-binary', 'artefact-epsl',
    'brightening-outburst', 'microlensing', 'exoplanet-transit',
    'white-dwarf-debris', 'starspot-rotation', 'pulsating-star', ...Object.keys(MORE_STAGES),
    'solar-home', 'black-hole', 'triple-star', 'scale-giants'
  ];
  function getPrewarmItems() {
    return [
      { key: 'parallax', object: parallax.pts, parent: root, keepVisible: () => parallax.pts.visible },
      ...PREWARM_ORDER.map(key => ({
        key,
        object: stages[key]?.group,
        parent: root,
        keepVisible: () => activeStage === stages[key]
      }))
    ];
  }

  return {
    scene, root, setCase, update, getFluxAt, getPrewarmItems, dispose,
    // The engine shows another scene. The next update() brings back what is needed.
    leave() { activeStage?.leave?.(); },
    stageKeyFor(caseObj) {
      const rc = resolveCase(caseObj);
      return STAGE_ALIAS[rc.stageType] || rc.stageType;
    },
    setStageFocus(mode, opts) {
      if (opts?.instant) camState.needsSnap = true;
      // The zoom of the last picture. It follows the hand of the visitor with a short delay.
      return activeStage?.setFocus?.(mode, { ...opts, zoom: zoomNow }) ?? null;
    },
    getStageFocus() { return activeStage?.getFocus?.() ?? null; },
    /** The zoom at the closest point of this view, about 1.28 radii from the centre of its star. */
    getClosestZoom() { return target ? way.closestZoom : FRAMED_LIMIT; },
    getApproachedStar() { return activeStage?.getStar?.() ?? null; },
    getNearFade() { return nearFade.value; },
    /** Whether the surface of the star fills the view. */
    isNearStar() { return !!target && camState.outside < 0.5; },
    /** The point that a small layout moves into its free part: the star, or the place where it stood before the tilt. */
    getComposePoint() { return target ? composeAt : null; },
    /** Share by which turning slows down close to a surface. */
    getTurnPace() { return pace; },
    getStageZoom() { return activeStage?.getZoom?.() ?? 1; },
    isStageMoving() { return activeStage?.isMoving?.() ?? false; },
    /** True when another frame would show the same picture. */
    isStageStill() { return activeStage?.isStill?.() ?? false; },
    getStageFrame() { return activeStage?.getFrame?.() ?? null; },
    setStageYear(year) { activeStage?.setYear?.(year); },
    getStageClock() { return activeStage?.getClock?.() ?? null; },
    setStagePaused(p) { return activeStage?.setPaused?.(p) ?? false; },
    isStagePaused() { return activeStage?.isPaused?.() ?? false; },
    pickStageBody(px, py, camera, width, height) { return activeStage?.pickBody?.(px, py, camera, width, height) ?? null; },
    projectLabels(camera, width, height) { return activeStage?.projectLabels?.(camera, width, height) || []; },
    getRulerState(camera, width, height) { return activeStage?.getRulerState?.(camera, width, height) || null; }
  };
}
