// Reusable illustrative surfaces for When Stars Grow Dark.
// The generator in stellar-surface.js separates observed colour and flags from
// estimates and scene choices. Only displayed objects need Three.js resources.
// Stars of each quality setting share a 3D convection field, a geodesic sphere
// and magnetic loop meshes. The surface and loop bases use the same deformation.
// See STELLAR-SURFACES.md for sources, units and limits.

import * as T from 'three';
import { inverseStarBody, refreshStarFrame, faceEye, coverStar, starEye, starOutline, starPixels } from '/saltkit/engine/stellar-pose.js';
import { getSharedStarResources, STAR_ARCHETYPES, ARCHETYPE_NAMES, buildStarspotArray } from '/saltkit/engine/stellar.js';
export { getSharedStarResources, STAR_ARCHETYPES, ARCHETYPE_NAMES, buildStarspotArray };
import { random } from '/saltkit/engine/math.js';
import { sunMaps, wantSunMaps, SUN_GLSL } from './sun-maps.js';
import { sunCorona, wantSunCorona, viewSunCorona, SUN_CORONA_GLSL } from './sun-corona.js';
import { C2, BANDS } from './thermal-colour.js';
import { starTint } from './star-colours.js';
import { closeGrain, colourAt, generateStellarSurface, isActiveNucleus, lookupTeffBc, radiusFromMagnitude, uncertainDistance } from './stellar-surface.js';
export { hashString, generateStellarSurface, isActiveNucleus, writeStellarPoint } from './stellar-surface.js';

const { PI, sin, cos, sqrt, pow, min, max, abs, floor, round } = Math;
const WORLD_UP = new T.Vector3(0, 1, 0);
const TMP_Q = new T.Quaternion();
const TMP_V = new T.Vector3();
const TMP_MAT = new T.Matrix4();

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};


// Stellar fields, activity templates and shared geometry belong to Salt.

// ---------------------------------------------------------------------------
// 2B. Continuous Empirical Gaia BP-RP -> Teff / BC_G / Radius / Spectral Ramp
// ---------------------------------------------------------------------------
// Colour and bolometric correction anchors are shared with the stand-alone generator.

// Apparent MK spectral subtype anchors keyed to Gaia BP-RP.
const SPECTRAL_SUBTYPES = [
  [-0.42, 'O6'], [-0.38, 'O9'], [-0.35, 'B0'], [-0.30, 'B2'], [-0.22, 'B5'],
  [-0.14, 'B7'], [-0.09, 'B9'], [-0.02, 'A0'], [ 0.06, 'A2'], [ 0.17, 'A5'],
  [ 0.28, 'A8'], [ 0.38, 'F0'], [ 0.50, 'F3'], [ 0.60, 'F5'], [ 0.70, 'F8'],
  [ 0.77, 'G0'], [ 0.82, 'G2'], [ 0.89, 'G5'], [ 0.94, 'G8'], [ 1.00, 'K0'],
  [ 1.18, 'K2'], [ 1.38, 'K4'], [ 1.52, 'K5'], [ 1.72, 'K7'], [ 1.88, 'M0'],
  [ 2.08, 'M1'], [ 2.28, 'M2'], [ 2.55, 'M3'], [ 2.85, 'M4'], [ 3.25, 'M5'],
  [ 3.70, 'M6']
];

// Approximate linear display palette keyed to apparent Gaia BP minus RP.
// The renderer and exposure also affect the final colour. These illustrative
// ramps are independent of measured fluxes and of the plotted light curves.
const SPECTRAL_HDR_STOPS = [
  {
    bp: -0.32,
    swatch: '#5b7bff',
    cLow: [0.18, 0.30, 0.80], cMid: [0.46, 0.68, 1.56], cHigh: [0.84, 1.12, 2.05], cPeak: [1.38, 1.62, 2.35],
    cLimb: [0.32, 0.42, 0.64], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [0.42, 0.66, 1.48], cCoronaOuter: [0.18, 0.34, 0.92],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.1, 1.45, 2.2]
  },
  {
    bp: -0.14,
    swatch: '#6988ff',
    cLow: [0.24, 0.36, 0.78], cMid: [0.58, 0.78, 1.48], cHigh: [1.02, 1.24, 1.96], cPeak: [1.52, 1.72, 2.28],
    cLimb: [0.34, 0.44, 0.62], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [0.54, 0.74, 1.44], cCoronaOuter: [0.24, 0.40, 0.88],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.25, 1.55, 2.15]
  },
  {
    bp: 0.00,
    swatch: '#cadcff',
    cLow: [0.42, 0.50, 0.72], cMid: [0.92, 1.06, 1.42], cHigh: [1.40, 1.52, 1.86], cPeak: [1.85, 1.94, 2.18],
    cLimb: [0.38, 0.44, 0.56], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [0.76, 0.86, 1.18], cCoronaOuter: [0.40, 0.52, 0.82],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.55, 1.68, 2.0]
  },
  {
    bp: 0.32,
    swatch: '#e8f0ff',
    cLow: [0.52, 0.56, 0.66], cMid: [1.14, 1.18, 1.28], cHigh: [1.58, 1.62, 1.72], cPeak: [1.98, 2.02, 2.12],
    cLimb: [0.40, 0.40, 0.44], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [0.88, 0.92, 1.06], cCoronaOuter: [0.52, 0.60, 0.80],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.75, 1.80, 1.95]
  },
  {
    bp: 0.60,
    swatch: '#fff6ee',
    cLow: [0.54, 0.44, 0.34], cMid: [1.20, 1.14, 1.06], cHigh: [1.64, 1.58, 1.52], cPeak: [2.04, 2.00, 1.94],
    cLimb: [0.42, 0.32, 0.22], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [0.96, 0.94, 0.92], cCoronaOuter: [0.60, 0.70, 0.86],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.95, 1.88, 1.78]
  },
  {
    bp: 0.82,
    swatch: '#ffede6',
    cLow: [0.46, 0.30, 0.18], cMid: [1.18, 1.06, 0.94], cHigh: [1.62, 1.54, 1.44], cPeak: [2.02, 1.96, 1.88],
    cLimb: [0.38, 0.24, 0.14], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [1.00, 0.97, 0.92], cCoronaOuter: [0.66, 0.76, 0.92],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.95, 1.82, 1.65]
  },
  {
    bp: 1.22,
    swatch: '#ffd2a6',
    cLow: [0.38, 0.19, 0.075], cMid: [1.16, 0.76, 0.38], cHigh: [1.66, 1.22, 0.72], cPeak: [2.08, 1.68, 1.18],
    cLimb: [0.36, 0.18, 0.068], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [1.00, 0.80, 0.54], cCoronaOuter: [0.56, 0.44, 0.32],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.85, 1.38, 0.86]
  },
  {
    bp: 1.72,
    swatch: '#ffb177',
    cLow: [0.30, 0.11, 0.026], cMid: [1.14, 0.50, 0.135], cHigh: [1.68, 0.86, 0.28], cPeak: [2.10, 1.28, 0.56],
    cLimb: [0.34, 0.12, 0.028], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [1.00, 0.68, 0.38], cCoronaOuter: [0.56, 0.32, 0.18],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.80, 0.96, 0.36]
  },
  {
    bp: 2.25,
    swatch: '#ffa153',
    cLow: [0.22, 0.062, 0.011], cMid: [1.08, 0.34, 0.058], cHigh: [1.64, 0.62, 0.125], cPeak: [2.04, 0.96, 0.26],
    cLimb: [0.32, 0.082, 0.015], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [1.00, 0.62, 0.32], cCoronaOuter: [0.58, 0.26, 0.12],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.75, 0.72, 0.20]
  },
  {
    bp: 3.15,
    swatch: '#ffa349',
    cLow: [0.20, 0.052, 0.009], cMid: [1.08, 0.32, 0.050], cHigh: [1.66, 0.60, 0.115], cPeak: [2.06, 0.94, 0.24],
    cLimb: [0.30, 0.072, 0.012], cRim: [0.0, 0.0, 0.0],
    cCoronaInner: [1.00, 0.74, 0.52], cCoronaOuter: [0.72, 0.38, 0.22],
    cLoopA: [1.25, 0.10, 0.20], cLoopB: [2.8, 0.34, 0.56], cLoopHot: [3.8, 1.55, 1.95], cPlage: [1.75, 0.68, 0.18]
  }
];

function lerpRgb3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function hexToRgb3(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(h0, h1, t) {
  const a = hexToRgb3(h0), b = hexToRgb3(h1);
  const to = v => clamp(round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + to(a[0] + (b[0] - a[0]) * t) + to(a[1] + (b[1] - a[1]) * t) + to(a[2] + (b[2] - a[2]) * t);
}


function lookupSpectralSubtype(bpRp) {
  const bp = Number.isFinite(bpRp) ? bpRp : 0.90;
  let best = SPECTRAL_SUBTYPES[0][1];
  let bestD = Infinity;
  for (let i = 0; i < SPECTRAL_SUBTYPES.length; i++) {
    const d = abs(bp - SPECTRAL_SUBTYPES[i][0]);
    if (d < bestD) { bestD = d; best = SPECTRAL_SUBTYPES[i][1]; }
  }
  return best;
}

export function sampleSpectralRamp(bpRp) {
  const bp = clamp(Number.isFinite(bpRp) ? bpRp : 0.90, SPECTRAL_HDR_STOPS[0].bp, SPECTRAL_HDR_STOPS[SPECTRAL_HDR_STOPS.length - 1].bp);
  let s0 = SPECTRAL_HDR_STOPS[0], s1 = SPECTRAL_HDR_STOPS[0], f = 0;
  for (let i = 0; i < SPECTRAL_HDR_STOPS.length - 1; i++) {
    if (bp <= SPECTRAL_HDR_STOPS[i + 1].bp) {
      s0 = SPECTRAL_HDR_STOPS[i];
      s1 = SPECTRAL_HDR_STOPS[i + 1];
      f = (bp - s0.bp) / (s1.bp - s0.bp || 1e-6);
      break;
    }
  }
  const out = { swatch: lerpHex(s0.swatch, s1.swatch, f) };
  for (const k of ['cLow', 'cMid', 'cHigh', 'cPeak', 'cLimb', 'cRim', 'cCoronaInner', 'cCoronaOuter', 'cLoopA', 'cLoopB', 'cLoopHot', 'cPlage']) {
    out[k] = lerpRgb3(s0[k], s1[k], f);
  }
  return out;
}

/**
 * Single authoritative estimator for apparent spectral class, temperature, bolometric-corrected
 * radius (R / R_sun), luminosity class, plain-language category, swatch hex, and visual framing
 * scale. Shared by 3D star shaders, camera scale framing, the top-left scale badge, and Data tab.
 */
export function estimateStarPhysics(rc, { bpRpOverride = null, absGOverride = undefined } = {}) {
  const raw = rc?.raw || rc || {};
  const st = rc?.stageType || raw.stageType || '';
  const isHome = !!(raw.isHome || rc?.isHome || st === 'solar-home');
  // A temperature and a radius from a model of the star come before the estimate from its colour, which dust can redden.
  const modelled = bpRpOverride === null && Number.isFinite(raw.temperature_k) && raw.temperature_k > 0;
  const bp = Number.isFinite(bpRpOverride) ? bpRpOverride : modelled ? colourAt(raw.temperature_k)
    : (Number.isFinite(raw.bp_rp) ? raw.bp_rp : (Number.isFinite(rc?.bp_rp) ? rc.bp_rp : 0.90));
  const ramp = sampleSpectralRamp(bp);

  const nucleus = isActiveNucleus(rc);
  const noColour = !isHome && !modelled && !Number.isFinite(bpRpOverride) && !Number.isFinite(raw.bp_rp);
  if (nucleus || noColour) {
    const category = nucleus ? 'Unresolved source' : 'Star of unknown colour';
    return {
      bpRp: bp, teff: null, bcG: null, absG: null, rSun: null, sizeKnown: false,
      sizeNote: nucleus ? 'Possible active galactic nucleus' : 'Missing BP minus RP colour',
      spectral: '', lumClass: '', archKey: nucleus ? 'unresolved' : 'solar-g', category, fullCategory: category,
      swatchHex: ramp.swatch, radiusMul: 1, camZoom: 1, giantness: 0
    };
  }

  if (isHome) {
    return {
      bpRp: 0.82,
      teff: 5772,
      bcG: 0.06,
      absG: 4.67,
      rSun: 1.0,
      sizeKnown: true,
      sizeNote: 'exact solar reference',
      spectral: 'G2',
      lumClass: 'V',
      archKey: 'solar-g',
      category: 'Sun-like Star',
      fullCategory: 'G2V · Our Sun',
      swatchHex: sampleSpectralRamp(0.82).swatch,
      radiusMul: 1.0,
      camZoom: 1.0,
      giantness: 0.0
    };
  }

  const [byColour, bcG] = lookupTeffBc(bp), teffRaw = modelled ? raw.temperature_k : byColour;
  const teff = round(teffRaw / 10) * 10;
  const spectral = lookupSpectralSubtype(bp);
  const reg = String(raw.lmc_smc_region || '').toUpperCase();
  const candidateMg = absGOverride === undefined ? raw.abs_g : absGOverride;
  const rSun = modelled ? (Number.isFinite(raw.radius_solar) && raw.radius_solar > 0 ? raw.radius_solar : null) : radiusFromMagnitude(!uncertainDistance(rc) && Number.isFinite(candidateMg) ? candidateMg : null, bcG, teffRaw);
  // The class of a star with a model follows from its size and heat alone, so that the words cannot contradict each other.
  const absG = modelled ? (rSun === null ? null : 4.74 - bcG - 2.5 * Math.log10(rSun ** 2 * (teffRaw / 5772) ** 4))
    : !uncertainDistance(rc) && Number.isFinite(candidateMg) ? candidateMg : null;
  const sizeKnown = rSun !== null;

  const colourWord = bp < -0.05 ? 'Hot Blue'
    : bp < 0.22 ? 'Blue-White'
    : bp < 0.45 ? 'White'
    : bp < 0.68 ? 'Yellow-White'
    : bp < 0.96 ? 'Yellow'
    : bp < 1.38 ? 'Gold-Orange'
    : bp < 1.85 ? 'Orange'
    : bp < 2.65 ? 'Red-Orange'
    : 'Deep-Red';

  let lumClass = '';
  let category = `${colourWord} Star`;
  let archKey = bp < -0.05 ? 'blue-rapid'
    : bp < 0.28 ? 'white-a'
    : bp < 0.68 ? 'yellow-white-f'
    : bp < 0.98 ? 'solar-g'
    : 'orange-k';
  let sizeNote = modelled ? 'Size and heat from a model' : 'apparent BP-RP · not dust-corrected';

  if (sizeKnown) {
    if (absG > 8.2 && bp < 1.55) {
      lumClass = 'WD';
      category = 'White Dwarf';
      archKey = 'white-dwarf';
    } else if (absG >= 7.2 && bp >= 1.72 && rSun < 0.78) {
      lumClass = 'V';
      category = 'Red Dwarf';
      archKey = 'red-dwarf-m';
    } else if ((rSun >= 20 && absG < -1.0) || (absG < -1.8 && rSun >= 12)) {
      lumClass = 'Ib';
      if (bp < 0.0) { category = 'Blue Supergiant'; archKey = 'blue-supergiant'; }
      else if (bp < 0.45) { category = 'Blue-White Supergiant'; archKey = 'blue-supergiant'; }
      else if (bp < 0.68) { category = 'Yellow-White Supergiant'; archKey = 'yellow-white-f'; }
      else if (bp < 0.98) { category = 'Yellow Supergiant'; archKey = 'solar-g'; }
      else if (bp < 1.55) { category = 'Orange Supergiant'; archKey = 'red-supergiant'; }
      else if (bp >= 2.85 && absG < 1.5) { category = 'Deep-Red Giant'; archKey = 'red-supergiant'; lumClass = 'II'; }
      else { category = 'Red Supergiant'; archKey = 'red-supergiant'; }
    } else if (rSun >= 4.5 || (absG < 2.2 && bp >= 1.10 && rSun >= 3.8)) {
      lumClass = 'III';
      if (bp < 0.0) { category = 'Blue Giant'; archKey = 'blue-supergiant'; }
      else if (bp < 0.45) { category = 'Blue-White Giant'; archKey = 'blue-supergiant'; }
      else if (bp < 0.68) { category = 'Yellow-White Giant'; archKey = 'yellow-white-f'; }
      else if (bp < 0.98) { category = 'Yellow Giant'; archKey = 'solar-g'; }
      else if (bp < 1.65) { category = 'Orange Giant'; archKey = 'red-giant'; }
      else if (bp >= 2.85 && absG < 3.0) { category = 'Deep-Red Giant'; archKey = 'red-giant'; }
      else { category = 'Red Giant'; archKey = 'red-giant'; }
    } else if (rSun >= 2.0 && bp >= 0.65) {
      lumClass = 'IV';
      category = bp >= 1.25 ? 'Orange Subgiant' : 'Yellow Subgiant';
      archKey = bp >= 1.00 ? 'orange-k' : 'solar-g';
    } else {
      lumClass = 'V';
      if (bp < -0.05) { category = 'Hot Blue Star'; archKey = 'blue-rapid'; }
      else if (bp < 0.28) { category = 'Blue-White Star'; archKey = 'white-a'; }
      else if (bp < 0.68) { category = 'Yellow-White Star'; archKey = 'yellow-white-f'; }
      else if (bp < 0.98) { category = 'Sun-like Star'; archKey = 'solar-g'; }
      else if (bp < 1.75) { category = 'Orange Dwarf'; archKey = 'orange-k'; }
      else if (rSun < 0.85) { category = 'Red Dwarf'; archKey = 'red-dwarf-m'; }
      else { category = 'Red-Orange Star'; archKey = 'orange-k'; }
    }
  } else {
    sizeNote = modelled ? 'Heat from a model · size not known' : reg === 'LMC' ? 'LMC footprint · parallax neg.'
      : reg === 'SMC' ? 'SMC footprint · parallax neg.'
      : raw.has_acc ? 'Accel. solution · not dust-corrected'
      : (raw.parallax == null || !Number.isFinite(raw.parallax)) ? 'No 5-param parallax · not dust-corrected'
      : 'Weak/non-pos. parallax · not dust-corrected';
  }

  const fullCategory = lumClass === 'WD'
    ? 'White Dwarf'
    : (lumClass ? `${spectral} ${category} (${lumClass})` : `${spectral} ${category}`);

  // Smooth, monotonic log10(R/Rsun) -> visual scale progression across 0.01 .. 300 R_sun
  // (~5.3x apparent diameter jump from tiny White Dwarf to towering Supergiant, zero hard cliffs).
  let radiusMul = 1.0;
  let camZoom = 1.0;
  let giantness = 0.0;
  if (sizeKnown) {
    const lr = Math.log10(clamp(rSun, 0.008, 300)); // -2.10 .. +2.48 (0.0 = Sun)
    if (lr >= 0) {
      const t = clamp(lr / 2.0, 0, 1); // 1 -> 100 R_sun
      const te = pow(t, 0.78);
      radiusMul = lerp(1.00, 1.38, te);
      camZoom = lerp(1.00, 0.66, te);
      giantness = smoothstep(0.45, 1.70, lr); // 2.8 -> 50 R_sun
    } else {
      const t = clamp(-lr / 2.0, 0, 1); // 1 -> 0.01 R_sun
      const te = pow(t, 0.72);
      radiusMul = lerp(1.00, 0.56, te);
      camZoom = lerp(1.00, 1.62, te);
    }
  }

  return {
    bpRp: bp,
    teff,
    bcG,
    absG,
    rSun,
    sizeKnown,
    sizeNote,
    modelled,
    spectral,
    lumClass,
    archKey,
    category,
    fullCategory,
    swatchHex: ramp.swatch,
    radiusMul,
    camZoom,
    giantness
  };
}

/** Deterministically classify any Gaia DR4 case into a cohesive, continuous star profile. */
export function classifyStarProfile(rc, {
  isCompanion = false,
  bpRpOverride = null,
  absGOverride = undefined,
  forceArchetype = null,
  frontBiasedSpots = false,
  customSpots = null,
  seedSalt = 0
} = {}) {
  const raw = rc?.raw || rc || {};
  const st = rc?.stageType || raw.stageType || raw.stage_type || '';
  const explicit = forceArchetype || (isCompanion ? raw.companionArchetype : raw.starArchetype);
  const phys = estimateStarPhysics(rc, { bpRpOverride, absGOverride: isCompanion && absGOverride === undefined ? null : absGOverride });
  // The surface follows the same heat and size as the colour. Dust reddens a hot star, but gives it no dark spots.
  const surface = generateStellarSurface(rc, { isCompanion, seedSalt, forceArchetype: explicit,
    bpRpOverride: phys.modelled ? phys.bpRp : bpRpOverride, absGOverride: phys.modelled && absGOverride === undefined ? phys.absG : absGOverride });
  const { model, observed } = surface;
  const { seed, granuleScale, giantMix, radiative, flowSpeed, rotSpeed, contrast,
    bulgeAmp, bulgeFreq, spotActivity } = model;
  const rand = random(seed);
  const bp = phys.bpRp;
  const mg = phys.absG;

  if (explicit && !STAR_ARCHETYPES[explicit] && !warnedArchetypes.has(explicit)) {
    warnedArchetypes.add(explicit);
    console.warn(`[saltkit/stellar] Unknown star archetype "${explicit}". Valid keys: ${ARCHETYPE_NAMES.join(', ')}`);
  }
  let archKey = explicit && STAR_ARCHETYPES[explicit] ? explicit : phys.archKey;
  if (!explicit && !isCompanion) {
    if (st === 'white-dwarf-debris') archKey = 'white-dwarf';
    else if (st === 'starspot-rotation' || st === 'flare-star') {
      if (phys.lumClass === 'V' || phys.lumClass === 'IV' || !phys.sizeKnown) archKey = 'spotted-active';
    }
  }

  // A red colour alone cannot establish chemical composition.
  const isCarbon = archKey === 'carbon-star' || (!isCompanion && raw.simbad_types?.split('|').includes('C*'));
  const base = STAR_ARCHETYPES[archKey] || STAR_ARCHETYPES['solar-g'];
  const ramp = archKey === 'carbon-star'
    ? {
        ...sampleSpectralRamp(3.15),
        cLow: [0.09, 0.008, 0.004], cMid: [0.84, 0.068, 0.014], cHigh: [1.38, 0.20, 0.038], cPeak: [1.82, 0.44, 0.10],
        cLimb: [0.22, 0.022, 0.008], cRim: [0.0, 0.0, 0.0],
        cCoronaInner: [0.92, 0.24, 0.08], cCoronaOuter: [0.46, 0.08, 0.03]
      }
    : sampleSpectralRamp(bp);
  // Catalogue colours set the palette. The seed affects the surface, never the colour index.
  const shiftCol = rgb => new T.Color(...rgb);
  const isWD = archKey === 'white-dwarf' || phys.lumClass === 'WD';
  const isRedDwarf = phys.lumClass === 'V' && bp >= 1.72 && (phys.rSun ?? 1) < 0.85;
  const placedSpots = customSpots ?? model.spotMap;
  const spots = buildStarspotArray(seed ^ 0x9e3779b9, model.spotCount, {
    sizeMul: placedSpots ? 1 : model.spotSize,
    polar: model.polar,
    frontBiased: frontBiasedSpots,
    custom: placedSpots
  });

  // Hot O/B/A stars spin rapidly (subtle gravity darkening & equatorial oblateness); Be stages boost it.
  const forceRapidOblate = !isCompanion && (st === 'be-star-envelope' || st === 'known-emission-star');
  const hotSpin = isWD ? 0.0 : smoothstep(7200, 14000, phys.teff);
  const oblateXZ = forceRapidOblate ? max(1.13 + rand() * 0.03, base.oblateXZ) : lerp(1.0, 1.045, hotSpin);
  const oblateY = forceRapidOblate ? min(0.88 - rand() * 0.02, base.oblateY) : lerp(1.0, 0.96, hotSpin);
  const gravityDark = forceRapidOblate ? 0.72 : lerp(0.0, 0.44, hotSpin);
  // Linsky-Haisch dividing line (~K1-K2 III, Teff < 4,800 K, BP-RP >= 1.25): cool giants/supergiants
  // lack hot solar-like coronal magnetic loops (even when rSun is 4.5-11 R_sun and giantMix < 0.45!).
  const isEvolvedGiant = phys.lumClass === 'III' || phys.lumClass === 'II' || phys.lumClass === 'Ib' || phys.lumClass === 'Ia';
  const isCoolGiant = giantMix > 0.45 || isCarbon || (isEvolvedGiant && phys.teff < 4800 && bp >= 1.25);
  const isNoCorona = observed.activeNucleus || isWD || radiative > 0.55 || isCoolGiant;
  const isActiveFlare = !isNoCorona && (archKey === 'spotted-active' || explicit === 'red-dwarf-m' ||
    (spotActivity >= 0.65 && (observed.youngCandidate || isRedDwarf)));
  const loopSet = isCoolGiant ? 'giant' : isActiveFlare ? 'active' : 'solar';
  // True Color (broadband visible): optically thin prominences & spicules are drowned out (~10^-3..10^-6 of photosphere).
  const loopIntensity = 0.0;
  const loopHeight = isActiveFlare ? 1.12 : 0.98;
  const spiculeIntensity = 0.0;
  // Narrowband H-alpha (656.3 nm) chromosphere filter intensities (toggled explicitly by the user).
  const halphaLoopIntensity = isNoCorona ? 0.0 : isActiveFlare ? 2.05 : lerp(1.18, 1.45, clamp((bp - 0.55) / 0.85, 0, 1));
  const halphaSpiculeIntensity = isNoCorona ? 0.0 : isActiveFlare ? 0.78 : 0.68;
  // Coronagraph regime: 2=Sun/FGK helmet streamers, 3=Active M dwarf + CME, 4=Cool giant dust, 5=O/B/A wind, 6=WD
  const coronaRegime = isWD ? 6 : isCoolGiant ? 4 : radiative > 0.55 ? 5 : isActiveFlare ? 3 : 2;
  // In True Color, corona is strictly a subtle silky optical glare (NO spiky eclipse streamers!).
  const coronaIntensity = isWD ? 0.24 : isCoolGiant ? 0.30 : radiative > 0.55 ? 0.34 : lerp(0.30, 0.38, clamp((1.2 - bp) / 1.0, 0, 1));
  const coronaScale = isWD ? 0.92 : lerp(1.0, 1.14, phys.giantness);
  const diffraction = isWD ? 0.22 : (radiative * 0.07 + (phys.sizeKnown && phys.rSun >= 12 && radiative > 0.5 ? 0.05 : 0.0));
  const outerGlow = isWD ? 0.14 : lerp(0.06, 0.11, max(radiative * 0.7, phys.giantness * 0.5));
  const intensity = isWD ? 0.86 : lerp(0.90, 0.88, giantMix) * (1 - 0.09 * radiative);
  const radiusMul = isCompanion ? base.radiusMul : phys.radiusMul;

  return {
    archetype: archKey,
    label: observed.activeNucleus ? 'Unresolved source' : phys.fullCategory,
    physics: phys,
    surface,
    isActiveNucleus: observed.activeNucleus,
    seed,
    rand,
    bp_rp: bp,
    abs_g: mg,
    noiseOffset: new T.Vector3(...model.offset),
    cLow: shiftCol(ramp.cLow),
    cMid: shiftCol(ramp.cMid),
    cHigh: shiftCol(ramp.cHigh),
    cPeak: shiftCol(ramp.cPeak),
    cLimb: new T.Color(...model.limbRGB),
    cRim: shiftCol(ramp.cRim),
    cPoleTint: new T.Color(...base.cPoleTint),
    cEqTint: new T.Color(...base.cEqTint),
    cCoronaInner: shiftCol(ramp.cCoronaInner),
    cCoronaOuter: shiftCol(ramp.cCoronaOuter),
    cLoopA: shiftCol(ramp.cLoopA),
    cLoopB: shiftCol(ramp.cLoopB),
    cLoopHot: shiftCol(ramp.cLoopHot),
    cPlage: shiftCol(ramp.cPlage),
    cFlare: new T.Color(...base.cFlare),
    granuleScale,
    giantMix,
    radiative,
    contrast,
    flowSpeed,
    oblateXZ,
    oblateY,
    gravityDark,
    bulgeAmp,
    bulgeFreq,
    spotActivity,
    spots,
    loopSet,
    loopIntensity,
    loopHeight,
    spiculeIntensity,
    halphaLoopIntensity,
    halphaSpiculeIntensity,
    coronaRegime,
    isCoolGiant,
    isActiveFlare,
    // Real spectra give red dwarfs and carbon stars colours of their own.
    colourFamily: isCarbon ? 'carbon' : archKey === 'red-dwarf-m' || phys.lumClass === 'V' && bp >= 1.5 ? 'dwarf' : 'ordinary',
    coronaIntensity,
    coronaScale,
    diffraction,
    outerGlow,
    radiusMul,
    camZoom: phys.camZoom,
    rotSpeed,
    intensity,
    // Backwards-compatible palette aliases for stage dust/disk tinting
    mid: new T.Color(clamp(ramp.cMid[0] * 0.65, 0, 1), clamp(ramp.cMid[1] * 0.65, 0, 1), clamp(ramp.cMid[2] * 0.65, 0, 1)),
    hot: new T.Color(clamp(ramp.cHigh[0] * 0.55, 0, 1), clamp(ramp.cHigh[1] * 0.55, 0, 1), clamp(ramp.cHigh[2] * 0.55, 0, 1)),
    rim: new T.Color(clamp(ramp.cRim[0] * 0.65, 0, 1), clamp(ramp.cRim[1] * 0.65, 0, 1), clamp(ramp.cRim[2] * 0.65, 0, 1)),
    corona: new T.Color(clamp(ramp.cCoronaInner[0] * 0.65, 0, 1), clamp(ramp.cCoronaInner[1] * 0.65, 0, 1), clamp(ramp.cCoronaInner[2] * 0.65, 0, 1))
  };
}

// ---------------------------------------------------------------------------
// 3. GLSL Shaders (Shared Deform + Voronoi Photosphere + 3D Corona + Loops)
// ---------------------------------------------------------------------------

const GLSL_DEFORM = /* glsl */ `
uniform highp sampler3D uField;
uniform float uTime;
uniform vec4 uCycle;
uniform float uFlowSpeed;
uniform float uFieldFreq;
uniform vec3 uNoiseOffset;
uniform float uOblateXZ;
uniform float uOblateY;
uniform float uBulgeAmp;
uniform float uBulgeFreq;
uniform float uPulseAmp;
uniform float uPulsePhase;
uniform float uPulseNonRad;
uniform float uTidalAmp;
uniform vec3 uTidalDir;

vec3 deformStar(vec3 n, out float cellLift) {
  float r = 1.0;
  cellLift = 0.5;

  // Giant boiling convective lobes (broad, smooth ESO VLTI Betelgeuse domes, zero popcorn knobbiness).
  if (uBulgeAmp > 0.0005) {
    vec3 drift = vec3(uCycle.z, -uCycle.w, uCycle.y * 0.38) * 0.035;
    vec4 cBig = textureLod(uField, n * (uBulgeFreq * uFieldFreq) + uNoiseOffset + drift, 1.0);
    vec4 cBroad = textureLod(uField, n.yzx * (uBulgeFreq * 0.62 * uFieldFreq) + uNoiseOffset * 0.7 - drift.yzx, 1.0);
    float swell = (cBroad.r - 0.5) * 1.15 + (cBig.g - 0.5) * 0.78 + (smoothstep(0.08, 0.85, cBig.a) - 0.48) * 0.45;
    r += swell * uBulgeAmp;
    cellLift = clamp(0.5 + swell * 0.65, 0.0, 1.0);
  }

  // Radial + optional non-radial (quadrupole Y_2^2 + Y_2^0) stellar pulsation.
  if (uPulseAmp > 0.0005) {
    float radP = sin(uPulsePhase);
    float nr = 0.0;
    if (uPulseNonRad > 0.001) {
      float y20 = 0.5 * (3.0 * n.y * n.y - 1.0);
      float y22 = (n.x * n.x - n.z * n.z);
      nr = (y20 * sin(uPulsePhase * 1.5) + y22 * cos(uPulsePhase * 2.0)) * uPulseNonRad;
    }
    r *= 1.0 + uPulseAmp * radP + nr;
  }

  // Tidal Roche-lobe teardrop elongation pointing toward the companion star (L1 nose).
  if (uTidalAmp > 0.0005) {
    float cd = dot(n, normalize(uTidalDir));
    float toward = max(cd, 0.0);
    float away = max(-cd, 0.0);
    float nose = pow(toward, 3.6) * 0.82 + pow(toward, 1.8) * 0.18;
    float back = pow(away, 2.2) * 0.28;
    float waist = (1.0 - cd * cd) * 0.14;
    r += uTidalAmp * (nose + back - waist);
  }

  vec3 p = n * r;
  p.xz *= uOblateXZ;
  p.y *= uOblateY;
  return p;
}
`;

const BODY_VS = /* glsl */ `
${GLSL_DEFORM}
varying vec3 vUnitDir;
varying vec3 vLocalPos;
varying vec3 vLocalNormal;
varying vec3 vWorldNormal;
varying float vCellLift;

void main() {
  vec3 n = normalize(position);
  float lift = 0.5;
  vec3 p = deformStar(n, lift);
  vCellLift = lift;
  vUnitDir = n;
  vLocalPos = p;

  vec3 ln;
  if (uBulgeAmp > 0.0005 || uTidalAmp > 0.0005 || uPulseNonRad > 0.001) {
    vec3 up = abs(n.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(up, n));
    vec3 t2 = cross(n, t1);
    float eps = 0.018;
    float dummy;
    vec3 p1 = deformStar(normalize(n + t1 * eps), dummy);
    vec3 p2 = deformStar(normalize(n + t2 * eps), dummy);
    ln = normalize(cross(p1 - p, p2 - p));
    if (dot(ln, n) < 0.0) ln = -ln;
  } else {
    ln = normalize(vec3(n.x / max(0.01, uOblateXZ), n.y / max(0.01, uOblateY), n.z / max(0.01, uOblateXZ)));
  }

  vLocalNormal = ln;
  vWorldNormal = normalize(mat3(modelMatrix) * ln);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

// Light scattered inside an eye or a lens falls with the square of the angle. Added up over a
// uniform disc this gives a closed form. x is the distance from the centre in disc radii. It is
// continuous across the limb, so the glare belongs to the star instead of ringing it.
const VEIL_SOFT = 0.0144;
const GLARE = 0.46;
const HALO = 1.35; // strength of the glow at the horizon close to a star like the Sun, against 1 from afar
const VEIL_GLSL = /* glsl */ `
#define GLARE ${GLARE.toFixed(3)}
#define HALO ${HALO.toFixed(3)}
float veilingGlare(float x) {
  float a = 1.0 + ${VEIL_SOFT.toFixed(4)} - x * x;
  float s = sqrt(a * a + ${(4 * VEIL_SOFT).toFixed(4)} * x * x);
  return log(a > 0.0 ? (a + s) * ${(0.5 / VEIL_SOFT).toFixed(5)} : 2.0 * x * x / (s - a));
}
`;
/** How far the glare of a star reaches: 1 is the full reach, less makes a calmer picture. The rays stay, but fade sooner. The film and Explore share the values. */
export const SHINE = Object.freeze({ full: 1, alone: 0.5, together: 0.2 });
export function veilingGlare(x) {
  const a = 1 + VEIL_SOFT - x * x, s = sqrt(a * a + 4 * VEIL_SOFT * x * x);
  return Math.log(a > 0 ? (a + s) / (2 * VEIL_SOFT) : 2 * x * x / (s - a));
}

// Measured behaviour at 611, 549 and 464 nm: how strongly a cooler patch dims, relative to the
// 617 nm of the maps, and how the light falls towards the edge (Hestroffer and Magnan 1998).
// The contrast factor raises both for the display, as most photographs of the Sun do.
export const SUN_COOL = [1.010, 1.124, 1.330];
export const SUN_EDGE = [0.455, 0.509, 0.606];
export const SUN_CONTRAST = [1.5, 2.1, 2.9];
const raised = law => `vec3(${law.map((v, i) => (v * SUN_CONTRAST[i]).toFixed(3)).join(', ')})`;

const BODY_FS = /* glsl */ `
uniform highp sampler3D uField;
uniform vec3 uEye;
uniform vec4 uCycle;
uniform float uDetailPx;
uniform float uLimbCurve;
uniform vec3 uLimbGlow;
uniform float uFieldFreq;
uniform vec3 uNoiseOffset;
uniform float uGranuleScale;
uniform float uGiantMix;
uniform float uRadiative;
uniform vec3 uGrain; // cell width in stellar radii, strength, softness
uniform float uNear;
uniform float uHalo; // 1 close to a star like the Sun, whose glow then begins as bright as from afar
uniform float uContrast;
uniform float uIntensity;
uniform float uBaseIntensity;
uniform float uGravityDark;
uniform float uTempShift;
uniform float uSpotActivity;
uniform vec4 uSpots[12];
uniform vec3 uFlareDir;
uniform float uFlareStrength;
uniform float uFlareWave;
uniform vec3 uHotspotDir;
uniform float uHotspotStrength;
uniform vec3 uSecondaryDir;
uniform vec3 uSecondaryTint;
uniform vec3 uTransmitTint;
uniform vec3 uPoleTint;
uniform vec3 uEqTint;
uniform vec3 uColorLow;
uniform vec3 uColorMid;
uniform vec3 uColorHigh;
uniform vec3 uColorPeak;
uniform vec3 uColorLimb;
uniform vec3 uColorRim;
uniform vec3 uColorPlage;
uniform vec3 uColorFlare;
uniform float uFilterMode;
uniform bool uLean;
uniform float uSun;
uniform sampler2D uSunMap;
uniform sampler2D uSunFaculae;
uniform sampler2D uSunClose;
uniform float uSunMaps;
uniform float uGlare;
uniform float uTeff;
uniform vec3 uTint;
uniform float uEmber;
uniform vec3 uVeil;

varying vec3 vUnitDir;
varying vec3 vLocalPos;
varying vec3 vLocalNormal;
varying vec3 vWorldNormal;
varying float vCellLift;

float squareValue(float v) { return v * v; }
${VEIL_GLSL}
${SUN_GLSL}
// The filmic curve would flatten the measured ratios. Undo it, so the disc reaches the display
// as in a photograph through a filter, then apply the light of the scene.
vec3 shoulder(vec3 photo) { return mix(photo, 0.62 + 0.31 * (1.0 - exp((0.62 - photo) / 0.31)), step(0.62, photo)); }
vec3 unfilm(vec3 photo) {
  vec3 qa = 1.0 - 0.983729 * photo, qb = 0.432951 * photo - 0.0245786, qc = 0.238081 * photo + 0.000090537;
  return 0.6 * (qb + sqrt(qb * qb + 4.0 * qa * qc)) / (2.0 * qa);
}
// The same with the two colour matrices of the curve, for strongly coloured light.
vec3 unfilmColour(vec3 photo) {
  photo = mat3(0.64304, 0.05927, 0.00596, 0.31119, 0.93144, 0.06393, 0.04578, 0.00929, 0.93012) * photo;
  return max(mat3(1.76474, -0.14703, -0.03634, -0.67578, 1.16025, -0.16244, -0.08896, -0.01322, 1.19877) * unfilm(photo), 0.0);
}
// The full veil would hide the surface. Keep the middle clear and let the edge melt into the glare.
vec3 dazzle(float b2, float clear, float narrow) {
  float d2 = dot(uEye, uEye);
  float x = min(1.0, sqrt(b2 * (d2 - 1.0) / max(d2 - b2, 0.001)));
  return uVeil * GLARE * max(uGlare, HALO * uHalo) * veilingGlare(x) * mix(clear * (1.0 - uHalo), 1.0, pow(x, mix(narrow, 60.0, uHalo)));
}

const vec3 PHOTON = vec3(${BANDS.map(l => (C2 / l).toFixed(1)).join(', ')});
const float CLOSE_LIGHT = 0.92; // what the filter lets through close to a surface
const mat3 TILT = mat3(0.5641, -0.7071, 0.4263, 0.6030, 0.7071, 0.3695, -0.5627, 0.0486, 0.8252);
// Cells close up. A slightly blurred level of the field gives each cell a soft slope instead of a thin outline.
// The value foot is the size of a pixel on the unit sphere in texels of a field that repeats once per radius.
vec4 cellAt(vec3 q, float turns, float foot, float least) {
  return textureLod(uField, q, log2(max(foot * turns, least)));
}
// The surface from a few tenths of a radius away, as brightness in red, green and blue around 1.
// Cells of the computed size have bright middles, warm lanes and a lit side towards the eye. Larger and
// smaller groups of them differ in brightness, and magnetic bright points sit in the lanes at the
// borders of the groups. Hot stars show slow, wide waves above weak or soft patches.
// The last value is the brightness before the darkening towards the edge. A small device leaves out the finest layer and the lit side.
vec3 closeSurface(vec3 g, vec3 side, float mu, float foot, vec4 a, vec4 b, vec4 c0, out vec4 mid, out vec4 ripple, out float even) {
  float turns = 0.127 * uFieldFreq / uGrain.x, broad = sqrt(7.0 * turns);
  mid = cellAt(g.yzx * broad + uNoiseOffset + (c0.rgb - 0.5) * 0.5, broad, foot, 1.6);
  ripple = vec4(0.5, 0.5, 0.5, 0.48);
  if (!uLean) ripple = cellAt(g.zxy * turns * 2.061 + uNoiseOffset - uCycle.y * 0.05, turns * 2.061, foot, 1.0);
  vec3 at = g * turns + uNoiseOffset.zxy + (c0.rgb - 0.5) * min(1.1, 0.017 * turns) + (mid.rgb - 0.5) * 0.3 + (ripple.rgb - 0.5) * 0.1 + g * uCycle.w * 0.11;
  vec4 cell = cellAt(at, turns * 1.3, foot, 1.42), up = cell;
  if (!uLean) up = cellAt(at + side * 0.05, turns * 1.3, foot, 1.42);
  float hot = uRadiative * (1.0 - uSun), soft = uGrain.z;
  float slope = mix(cell.a - up.a, 1.6 * (cell.g - up.g), soft);
  float lane = (1.0 - smoothstep(0.03, 0.26, cell.a)) * (1.0 - soft);
  float points = lane * smoothstep(0.42, 0.60, ripple.b) * (1.0 - smoothstep(0.08, 0.5, c0.a)) * min(1.0, 0.4 + uSpotActivity);
  float level = 1.0 + mix(1.0, 0.5, hot) * uGrain.y * (mix(1.05 * (cell.a - 0.40), 1.5 * (cell.g - 0.5), soft)
              + 0.55 * (cell.r - 0.5) + 0.25 * (ripple.r - 0.5) + 0.9 * slope * (1.0 - mu) + 0.8 * points);
  float group = (a.g - 0.5) + 0.8 * (b.g - 0.5) + 0.6 * (c0.b - 0.5);
  level *= 1.0 + mix(1.1, 0.6, min(uGrain.y, 1.0)) * group + mix(1.0, 0.4, min(uGrain.y, 1.0)) * (1.0 - 0.6 * hot) * (0.55 * mix(mid.a - 0.42, mid.g - 0.5, soft) + 0.5 * (mid.r - 0.5));
  if (hot > 0.1) {
    level *= 1.0 + hot * (0.13 * sin(6.2832 * (5.0 * a.r + 1.6 * b.r + 0.5 * c0.r) + uCycle.x) + 0.09 * sin(6.2832 * (4.0 * a.b - 2.0 * b.b) + uCycle.z) + 0.5 * group);
  }
  level = max(level * (1.0 + 2800.0 * uTempShift / uTeff), 0.1);
  even = pow(level, 1.25);
  return pow(vec3(level), mix(vec3(0.8, 1.25, 2.25), vec3(1.25), hot)) * pow(vec3(max(mu, 0.03)), mix(vec3(0.364, 0.407, 0.485), vec3(0.4), hot));
}

void main() {
  // Coronagraph mode: keep body opaque matte near-black for zero HDR bloom bleed across the occulter rim
  // (while keeping child corona & loops visible and rotated with body).
  if (uFilterMode > 1.5) {
    gl_FragColor = vec4(0.0005, 0.0007, 0.0014, 1.0);
    return;
  }
  bool isHa = uFilterMode > 0.5;
  vec3 n = normalize(vUnitDir);
  vec3 ln = normalize(vLocalNormal);
  vec3 vd = normalize(uEye - vLocalPos);
  float mu = clamp(dot(ln, vd), 0.0, 1.0);
  // Near a smooth silhouette mu squared varies linearly with projected depth
  // inside the disc. Use its screen gradient to resolve the final pixel without
  // moving vertices, writing depth outside the surface or sorting transparent stars.
  float inward = mu * mu;
  float pixel = max(0.000001, length(vec2(dFdx(inward), dFdy(inward))));
  float coverage = smoothstep(-0.3 * pixel, 0.95 * pixel, inward);
  float edgeWeight = smoothstep(14.0, 48.0, uDetailPx) * (1.0 - coverage);
  vec3 g = TILT * n;
  float foot = max(length(dFdx(g)), length(dFdy(g))) * 64.0 / uFieldFreq;
  vec3 side = TILT * ((vd - n * dot(vd, n)) / max(sqrt(1.0 - mu * mu), 0.05));
  vec4 mid, ripple;
  float even;

  // The Sun in visible light comes from measurements: SDO/HMI spots and faculae,
  // limb darkening after Hestroffer & Magnan (1998) and the colour of the disc.
  if (uSun > 0.5 && !isHa) {
    vec2 surface = sunSurface(n);
    float level = surface.x;
    // Faculae are bright near the edge and almost invisible in the middle of the disc.
    level += surface.y * 0.168 * (1.0 - smoothstep(0.2, 0.82, mu)) * smoothstep(0.7, 0.95, level);
    // Granules are about 1,300 km wide, finer than the map. This layer illustrates them at true
    // size and fades out before a cell shrinks to a pixel. Strong magnetic fields suppress them.
    float grain = smoothstep(1.1, 3.2, uDetailPx * 0.00093);
    if (grain > 0.0 && uNear < 1.0) {
      // The noise repeats. This tilt and the slow, wide warp keep the repeats from lining up.
      vec4 broad = texture(uField, g * 7.31 + uCycle.z * 0.01);
      vec4 ripple = texture(uField, g.zxy * 137.7 - uCycle.y * 0.05);
      vec4 cell = texture(uField, g * 66.8 + (broad.rgb - 0.5) * 1.1 + (ripple.rgb - 0.5) * 0.2 + g * uCycle.w * 0.11);
      float bright = 0.33 * (smoothstep(0.04, 0.62, cell.a) - 0.62) + 0.30 * (cell.r - 0.5) + 0.12 * (ripple.r - 0.5);
      level *= 1.0 + grain * bright * smoothstep(0.62, 0.96, surface.x) * (0.35 + 0.65 * mu);
    }
    // A cooler patch loses more blue than red light. Like most photographs of the Sun, the image
    // raises these measured differences in brightness and colour, or the surface would look blank.
    // Seen from afar, the exposure is longer and washes out part of the darker edge.
    level = clamp(level, 0.03, 1.4);
    // Measured spots and bright faculae, which every distance shares.
    vec3 measured = pow(vec3(min(level, 1.0)), ${raised(SUN_COOL)}) * vec3(1.0, 0.9375, 0.924) * pow(max(level, 1.0), 1.8);
    vec3 sunlight = vec3(0.0);
    if (uNear < 1.0) {
      sunlight = measured * pow(vec3(max(mu, 0.02)), ${raised(SUN_EDGE)} * mix(1.0, 0.72, uGlare));
      sunlight = shoulder(sunlight * uBaseIntensity * mix(0.95, 1.28, uGlare));
    }
    if (uNear > 0.0) {
      // Close up the view goes through a filter, as in a solar telescope, so that every cell keeps its shape.
      vec4 a = texture(uField, g * 1.44 * uFieldFreq + uNoiseOffset), b = texture(uField, g.zxy * 3.39 * uFieldFreq + (a.rgb - 0.5) * 0.25);
      vec4 c0 = texture(uField, g * 7.0 * uFieldFreq + (a.rgb - 0.5) * 0.48 + (b.brg - 0.5) * 0.15);
      vec3 cells = closeSurface(g, side, mu, foot, a, b, c0, mid, ripple, even);
      vec3 calm = pow(vec3(max(mu, 0.03)), vec3(0.364, 0.407, 0.485));
      vec3 near = mix(calm, cells, smoothstep(0.62, 0.96, surface.x)) * measured;
      sunlight = mix(sunlight, shoulder(near * CLOSE_LIGHT), uNear);
    }
    sunlight = unfilm(sunlight);
    if (max(uGlare, uHalo) > 0.0) sunlight += dazzle(1.0 - mu * mu, 0.04, 16.0);
    sunlight *= uIntensity * uTransmitTint;
    gl_FragColor = vec4(mix(sunlight, uLimbGlow, edgeWeight), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // Three-dimensional, co-rotating convection. Slice the repeating volume locally along the
  // radius. The tilt keeps its repeats from lining up. Two clocks and local phases keep cells
  // from sliding in unison.
  vec3 p = g * uFieldFreq * uGranuleScale;
  vec3 drift = vec3(uCycle.z, -uCycle.w, uCycle.y * 0.38) * 0.035;
  // Only coherent, per-draw branches surround implicit mip selection. The expensive
  // detail bands ease in from zero contrast before they are resolved.
  float density = uDetailPx / max(0.10, uGranuleScale);
  vec4 a, b, c0, cells, fine;
  float heat, knots;
  // What the last radii above the surface show. It takes the place of the broad pattern before that blurs.
  vec3 close = vec3(0.0);
  if (uGiantMix > 0.45) {
    // A few huge cells. One cell of the field is as wide as the cells seen on real giants. Wide
    // bends fold their edges. Smaller cells and thin folds ride on top of the hot regions.
    p += uNoiseOffset;
    a = texture(uField, p * 0.47 + drift);
    b = texture(uField, p.zxy * 1.37 + (a.rgb - 0.5) * 0.3 - drift.yzx);
    c0 = texture(uField, p.yzx * 4.1 + (b.rgb - 0.5) * 0.45);
    float upwelling = dot(b.rg - 0.5, uCycle.zw);
    vec3 at = p + (a.rgb - 0.5) * 0.16 + (b.rgb - 0.5) * 0.10 + (c0.rgb - 0.5) * 0.030 + n * (0.05 * upwelling);
    float glowing = smoothstep(0.02, 0.75, texture(uField, at).a);
    // The lanes differ in width and depth, and some neighbours merge.
    glowing = 1.0 - (1.0 - glowing) * mix(1.0, 0.2 + 0.95 * smoothstep(0.30, 0.66, b.g), 0.35 + 0.5 * uNear);
    cells = texture(uField, at * 2.9 + (c0.gbr - 0.5) * 0.09);
    fine = texture(uField, at.zxy * 9.7 + (cells.rgb - 0.5) * 0.5 + (c0.rgb - 0.5) * 0.6);
    float ridge = 1.0 - abs(2.0 * fine.g - 1.0);
    float crisp = 0.24;
    if (!uLean && density > 300.0 && uNear < 1.0) {
      vec4 thin = texture(uField, at.yzx * 31.0 + (fine.rgb - 0.5) * 0.9);
      float near = smoothstep(300.0, 9000.0, density);
      ridge += (0.8 * (thin.r - 0.5) - 1.1 * abs(thin.g - 0.5) + 0.11) * (0.5 + 0.7 * near) * smoothstep(300.0, 1400.0, density);
      crisp += 0.26 * near;
    }
    knots = smoothstep(0.54, 0.79, fine.r);
    heat = 0.48 + 0.34 * (glowing - 0.55) + 0.85 * (a.g - 0.5) + 0.55 * (b.b - 0.5)
         + (0.12 + 0.20 * glowing) * (cells.a - 0.45) + crisp * (ridge - 0.7) * (0.35 + glowing);
    if (uNear > 0.0) {
      // Many small, short-lived cells ride on the few large ones (Freytag et al. 2017, A&A 600, A137).
      float scale = uFieldFreq * uGranuleScale, hold = 0.45 + 0.55 * glowing;
      vec3 q = at.yzx * 26.0 + (fine.rgb - 0.5) * 0.25 + (cells.rgb - 0.5) * 0.1;
      mid = cellAt(q, 26.0 * scale, foot, 1.6);
      vec4 midUp = mid;
      if (!uLean) midUp = cellAt(q + side.yzx * 0.05, 26.0 * scale, foot, 1.6);
      q = at.zxy * 104.0 + (mid.rgb - 0.5) * 0.45 + (fine.rgb - 0.5) * 0.3;
      ripple = cellAt(q, 104.0 * scale, foot, 1.42);
      vec4 rippleUp = ripple;
      if (!uLean) rippleUp = cellAt(q + side.zxy * 0.05, 104.0 * scale, foot, 1.42);
      float h = 0.48 + 0.34 * (glowing - 0.55) + 0.85 * (a.g - 0.5) + 0.55 * (b.b - 0.5)
              + (0.066 + 0.11 * glowing) * (cells.a - 0.45) + 0.24 * (ridge - 0.7) * (0.35 + glowing)
              + hold * (0.42 * (mid.a - 0.42) + 0.22 * (mid.r - 0.5) + 0.35 * (mid.a - midUp.a) * (1.0 - mu)
              + 0.23 * (ripple.a - 0.42) + 0.14 * (ripple.r - 0.5) + 0.28 * (ripple.a - rippleUp.a) * (1.0 - mu));
      float warm = max(900.0, uTeff * (1.0 + 0.40 * (h - 0.48)) * pow(0.75 * mu + 0.5, 0.2) + 700.0 * uTempShift);
      vec3 level = (exp(PHOTON / (1.0573713 * uTeff)) - 1.0) / (exp(PHOTON / warm) - 1.0);
      close = pow(min(level, 1.0), vec3(1.1, 1.75, 2.5)) * max(level, 1.0) * mix(1.55, 1.18, uEmber);
      heat = mix(heat, h, uNear);
    }
  } else {
    a = texture(uField, p * 0.90 + uNoiseOffset + drift);
    vec3 warp = a.rgb - 0.5;
    b = texture(uField, p.zxy * 2.12 + uNoiseOffset.yzx + warp * 0.25 - drift.yzx);
    float upwelling = dot(b.rg - 0.5, uCycle.zw);
    vec3 local = p + warp * 0.11 + (b.brg - 0.5) * 0.035;
    c0 = texture(uField, local * 4.38 + uNoiseOffset.zxy + n * (upwelling * 0.11));
    cells = fine = vec4(0.5, 0.5, 0.5, 0.48);
    heat = knots = 0.5;
    if (uNear < 1.0) {
      float turnover = dot(c0.rg - 0.5, uCycle.xy);
      vec3 lift = n * (0.18 * turnover + 0.05 * upwelling);
      vec3 folds = (c0.bgr - 0.5) * 0.12;
      cells = texture(uField, local.yzx * 10.37 + uNoiseOffset + lift.yzx + folds);
      if (density > 128.0) {
        vec3 sub = local.zxy * 28.7 + uNoiseOffset.yzx - lift.zxy + (cells.gbr - 0.5) * 0.10;
        fine = mix(fine, texture(uField, sub), smoothstep(128.0, 420.0, density));
      }
      float grit = 0.0;
      if (!uLean && density > 430.0) {
        vec4 micro = texture(uField, local * 67.7 + uNoiseOffset.zxy + lift + (fine.gbr - 0.5) * 0.12);
        grit = ((micro.a - 0.48) * 0.19 + (micro.r - 0.5) * 0.34) * smoothstep(430.0, 960.0, density);
      }

      // Hot upflows spread and lose contrast as a cool lane opens through a cell.
      // Wider groups survive the zoom levels where individual granules are unresolved.
      float phase = clamp(0.5 + 1.65 * turnover + (cells.b - 0.5) * 0.8, 0.0, 1.0);
      float lanes = 1.0 - smoothstep(0.055, 0.36, cells.a);
      float split = (1.0 - smoothstep(0.03, 0.19, fine.a)) * smoothstep(0.57, 0.93, phase);
      knots = smoothstep(0.54, 0.79, fine.r) * smoothstep(0.45, 0.74, cells.g);
      float convection = (c0.a - 0.48) * 0.32 + (cells.a - 0.48) * 0.41
                       + (fine.a - 0.48) * 0.32 + (cells.r - 0.5) * 0.38
                       + (phase - 0.50) * (0.19 - 0.12 * lanes)
                       + 0.17 * knots - 0.095 * lanes - 0.13 * split + grit;
      float network = dot(warp, vec3(0.29, -0.10, 0.16)) + (b.g - 0.5) * 0.34
                    + (c0.b - 0.5) * 0.42 + (b.a - 0.48) * 0.11;
      heat = 0.50 + network + convection * (0.66 + 0.34 * mu);
      if (uRadiative > 0.01) {
        // Hot stars have no large cells. Slow, wide waves cross the surface instead, as in stars
        // that pulsate in many directions at once. Thin wisps follow the slopes of the waves.
        vec4 wide = texture(uField, p * 0.31 + uNoiseOffset.zxy + warp * 0.16 + drift * 0.5);
        float swell = 0.95 * (wide.g - 0.5) + 0.40 * (a.b - 0.5);
        vec4 flow = texture(uField, p * 1.55 + (a.rgb - 0.5) * 0.9 + (wide.brg - 0.5) * 0.7 + drift);
        vec4 thread = texture(uField, p.yzx * 4.6 + (flow.rgb - 0.5) * 1.3 - drift.zxy);
        float wisp = (1.0 - smoothstep(0.0, 0.34, abs(flow.g - 0.5) * 2.0)) * 0.6 + (1.0 - smoothstep(0.0, 0.30, abs(thread.r - 0.5) * 2.0)) * 0.4;
        heat = mix(heat, 0.50 + swell + 0.30 * (wisp - 0.42) + 0.06 * (fine.r - 0.5) + 0.04 * upwelling, uRadiative);
      }
    }
    if (uNear > 0.0) {
      close = closeSurface(g, side, mu, foot, a, b, c0, mid, ripple, even);
      cells = mix(cells, mid, uNear);
      fine = mix(fine, ripple, uNear);
      heat = mix(heat, 0.5 + 0.35 * (even - 0.95), uNear);
      knots = mix(knots, smoothstep(0.54, 0.79, ripple.r) * smoothstep(0.45, 0.74, mid.g), uNear);
      close *= mix(1.0, 1.1, uRadiative);
    }
  }

  // Contrast centered around mid-photosphere + pulsation temperature shift.
  heat = 0.48 + (heat - 0.48) * uContrast + uTempShift * 0.28;

  // 12-slot bipolar/clustered starspots with fractal umbra, radial Evershed penumbra & light bridges.
  float spotDark = 0.0;
  float plage = 0.0;
  float bridge = 0.0;
  // A deep red star that is not a giant: all twelve small spots show.
  float deep = (1.0 - smoothstep(0.29, 0.36, uTint.b)) * (1.0 - uGiantMix) * (1.0 - uSun);
  float act = clamp(uSpotActivity * (1.0 + 1.1 * deep), 0.0, 1.65);
  float pixelRad = max(0.000001, max(length(dFdx(n)), length(dFdy(n))));
  if (act > 0.005) {
    vec3 qn = normalize(n + (b.rgb - 0.5) * 0.028 + (c0.bgr - 0.5) * 0.016 + (cells.rgb - 0.5) * 0.008);
    for (int i = 0; i < 12; i++) {
      float sr = uSpots[i].w;
      if (sr <= 0.001) continue;
      float slotVis = smoothstep(float(i) * 0.10 - 0.08, float(i) * 0.10 + 0.10, act)
                    * smoothstep(0.45, 1.80, sr / pixelRad);
      if (slotVis <= 0.002) continue;
      vec3 sc = uSpots[i].xyz;
      float cd = dot(qn, sc);
      if (cd < 1.0 - 3.38 * sr * sr) continue;
      // The chord stays precise at small angles. The artwork only uses the inner few degrees.
      float q = length(qn - sc) / sr;

      // Local radial Evershed fibril angle for crisp filamentary penumbrae.
      vec3 dvec = qn - sc * cd;
      vec3 refU = abs(sc.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 tu = normalize(cross(refU, sc));
      vec3 tv = cross(sc, tu);
      float circumference = 6.2831853 * length(dvec) / pixelRad;
      float phi = circumference > 1.0 ? atan(dot(dvec, tv), dot(dvec, tu)) : 0.0;
      float fibrils = 0.5 + 0.5 * smoothstep(56.0, 112.0, circumference)
                    * sin(phi * 28.0 + (c0.r - 0.5) * 7.5 + float(i) * 1.9);
      float fibrils2 = 0.5 + 0.5 * smoothstep(104.0, 208.0, circumference)
                     * sin(phi * 52.0 - (cells.g - 0.5) * 9.0);
      float penStreak = 0.45 + 0.35 * fibrils + 0.20 * fibrils2;

      // Realistic white-light contrast: dark umbra (~10-18% photosphere), softer Evershed penumbra (~65-76%).
      float umbra = 1.0 - smoothstep(0.18, 0.46, q + (cells.a - 0.44) * 0.14);
      float pen = (1.0 - smoothstep(0.42, 1.12, q + (cells.a - 0.44) * 0.26 + (fibrils - 0.5) * 0.14)) * (1.0 - umbra * 0.88);

      // Rare, subtle granular light bridge (~20% of mega-spots only, never bright cat-eye/coffee-bean slashes!).
      float lb = 0.0;
      if (sr > 0.185 && mod(float(i) * 3.17, 5.0) < 1.0) {
        float slash = abs(dot(dvec, tu * cos(float(i) * 1.3) + tv * sin(float(i) * 1.3)) + (c0.g - 0.5) * sr * 0.38);
        lb = (1.0 - smoothstep(0.0, sr * 0.065, slash)) * umbra * (0.28 + 0.72 * cells.a * fine.r) * 0.55;
      }

      float localDark = clamp(umbra * 0.90 + pen * (0.44 - 0.18 * penStreak) - lb * 0.32, 0.0, 0.92) * slotVis;
      // Supergiants have no sunspot umbra/penumbra; their dark patches are broad cool downflow / dust-veiled regions.
      // Nobody has resolved a spot on a red dwarf. It is only 200 to 300 K cooler than the surface, so it gets one
      // soft tone with a ragged rim that follows the grain, without dark core, filaments or light bridge.
      float soft = max(smoothstep(0.55, 0.95, uGiantMix), deep);
      if (soft > 0.0) {
        float ragged = max(0.0, q + (cells.a - 0.44) * 0.30 * deep);
        float softDark = exp(-ragged * ragged * mix(0.9, 1.5, deep)) * mix(0.46, 0.58, deep) * slotVis;
        localDark = mix(localDark, softDark, soft);
      }
      spotDark = max(spotDark, localDark);
      bridge = max(bridge, lb * slotVis * (1.0 - deep));

      float halo = exp(-squareValue((q - 1.32) / 0.56)) * slotVis;
      float fluxTubes = smoothstep(0.29, 0.74, c0.g + 0.28 * (cells.b - 0.5));
      plage += halo * (0.12 + 0.86 * fluxTubes) * (0.55 + 0.45 * cells.b);
    }
    spotDark = clamp(spotDark, 0.0, 0.93);
    plage *= clamp(act, 0.0, 1.2) * (0.26 + 0.98 * (1.0 - mu));
    heat += plage * 0.10;
  }
  if (uSun > 0.5) {
    // Hydrogen light: the measured spots stay dark and the measured faculae mark the bright plage.
    vec2 surface = sunSurface(n);
    spotDark = clamp(0.84 * (1.0 - surface.x), 0.0, 0.8);
    plage = 0.62 * smoothstep(0.12, 0.8, surface.y) * (1.0 - spotDark);
    heat += plage * 0.10;
  }

  heat = clamp(heat, 0.0, 1.28);

  // Localized jagged serpentine two-ribbon magnetic flare & subtle Moreton chromospheric ripple!
  vec3 flash = vec3(0.0);
  if (uFlareStrength > 0.005) {
    vec3 fd = normalize(uFlareDir);
    float fCd = clamp(dot(n, fd), -1.0, 1.0);
    float fAng = acos(fCd);
    vec3 fRef = abs(fd.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 fu = normalize(cross(fRef, fd));
    vec3 fv = cross(fd, fu);
    vec3 fp = n - fd * fCd;
    float ux = dot(fp, fu);
    float uy = dot(fp, fv);
    float bend = (c0.r - 0.5) * 0.085 + (cells.g - 0.5) * 0.035;
    float r1 = exp(-squareValue((uy - 0.026 - bend) / 0.013));
    float r2 = exp(-squareValue((uy + 0.026 - bend * 0.8) / 0.014));
    float span = exp(-squareValue(ux / 0.145));
    float knot = smoothstep(0.28, 0.78, cells.r * 0.6 + fine.g * 0.4);
    float ribbon = step(0.0, fCd) * (r1 + r2 * 0.85) * span * (0.45 + 0.95 * knot);
    float glowHalo = exp(-squareValue(fAng / 0.16)) * (0.35 + 0.65 * c0.b) * 0.28;
    float waveR = 0.08 + uFlareWave * 1.15;
    float wave = exp(-squareValue((fAng - waveR) / 0.032)) * (1.0 - uFlareWave) * smoothstep(0.42, 0.82, c0.g);
    flash = uColorFlare * (ribbon * 2.4 + glowHalo + wave * 0.35) * uFlareStrength;
  }

  // Mutual illumination from a close binary companion + optional ballistic stream accretion hotspot.
  float secDiff = max(dot(normalize(vWorldNormal), normalize(uSecondaryDir)), 0.0);
  vec3 secCol = isHa ? vec3(1.0, 0.22, 0.28) * dot(uSecondaryTint, vec3(0.3, 0.6, 0.1)) : uSecondaryTint;
  vec3 lit = secCol * pow(secDiff, 1.9) * 0.36;
  if (uHotspotStrength > 0.005) {
    float hs = pow(max(dot(n, normalize(uHotspotDir)), 0.0), 34.0);
    vec3 hsCol = isHa ? vec3(2.8, 0.65, 0.82) : vec3(1.6, 2.5, 4.8);
    lit += hsCol * hs * uHotspotStrength * (0.75 + 0.45 * cells.r);
  }

  if (!isHa) {
    // One law for every star. The pattern sets a local temperature. A grey atmosphere (Eddington)
    // makes the edge cooler than the middle. Planck's law then gives the brightness in red, green
    // and blue: hot gas shines more and turns paler, cool lanes sink into a deeper red.
    vec3 aside = cross(normalize(vLocalPos), vd);
    float globe = sqrt(max(0.0, 1.0 - dot(aside, aside)));
    float far = uGlare * uGlare * uGlare * uGlare;
    vec3 cover = pow(vec3(1.0 - spotDark), vec3(0.91, 1.0, 1.18)) * (1.0 + 0.5 * plage);
    if (uGravityDark > 0.005) {
      float pole = abs(n.y);
      cover *= mix(1.0 - 0.42 * uGravityDark, 1.0 + 0.34 * uGravityDark, pow(pole, 1.15))
             * mix(vec3(1.0), mix(uEqTint, uPoleTint, smoothstep(0.08, 0.86, pole)), uGravityDark * 0.85);
    }
    vec3 photo = vec3(0.0);
    // At the closest point nothing of the distant light is left.
    if (uNear < 1.0) {
      float pale = uGiantMix - uEmber;
      float kelvin = uTeff * (1.0 + (uGiantMix > 0.45 ? 0.42 - 0.17 * pale : mix(0.16 + 0.10 * deep, 0.55, uRadiative)) * (heat - 0.48)) + 700.0 * uTempShift;
      // The edge is darker than the middle, a little more so on a giant, so that it reads as a round body.
      kelvin *= pow(0.75 * mix(globe, mu, 0.25) + 0.5, 0.25 + 0.16 * uGiantMix - mix(0.12, 0.05, max(uRadiative, 0.55 * uEmber)) * uGlare);
      vec3 light = (exp(PHOTON / (1.0573713 * uTeff)) - 1.0) / (exp(PHOTON / max(kelvin, 900.0)) - 1.0);
      light *= cover;
      // As for the Sun, the image raises these differences, or a camera exposure would flatten them.
      // Hot gas barely changes its hue with temperature, so hot stars keep one blue and change in brightness.
      light = mix(pow(min(light, 1.0), vec3(1.1, 1.75, 2.5)) * max(light, 1.0), pow(uTint, vec3(0.8)) * pow(light.g, 2.5), uRadiative);
      // Up close the brightest gas keeps its warm or blue tint. From afar it burns out towards white.
      // A brightening star shines further out. On the disc the light passes through the exposure curve,
      // so the pattern stays visible.
      vec3 shine = (uTint * light + 0.35 * flash + lit) * uBaseIntensity * sqrt(max(uIntensity, 1.0));
      if (uEmber < 1.0) {
        // A white star has no hue to keep its pattern visible, so it burns out sooner than a golden one.
        float white = 1.0 - 0.5 * smoothstep(0.72, 0.95, uTint.b) * (1.0 - uRadiative);
        photo = shine * (mix(1.06, 0.70, max(uGiantMix, 1.0 - smoothstep(0.1, 0.7, uTint.b))) - 0.2 * pale + 0.5 * uRadiative + (uGlare + far) * white);
        float top = max(photo.r, max(photo.g, photo.b));
        // Each channel on its own would burn a deep red out to yellow, so red stars keep their hue while they dazzle.
        float burn = 0.3 + 0.7 * uGlare * (0.25 + 0.75 * smoothstep(0.1, 0.7, uTint.b));
        photo = mix(photo * (shoulder(vec3(top)).r / max(top, 0.001)), shoulder(photo), burn);
      }
      if (uEmber > 0.0) {
        // A deep red giant dazzles through its cells. The shoulder starts earlier and holds the brightest
        // channel, so hot gas keeps its gold and the lanes between the cells stay dark from afar.
        vec3 ember = shine * (0.7 + 1.42 * uGlare + 1.7 * far);
        float crest = max(ember.r, max(ember.g, ember.b)), knee = 0.62 - 0.2 * far, room = 0.95 - knee;
        vec3 rolled = mix(ember, 0.95 - room * exp((knee - ember) / room), step(knee, ember));
        float held = crest > knee ? 0.95 - room * exp((knee - crest) / room) : crest;
        photo = mix(photo, mix(ember * (held / max(crest, 0.001)), rolled, 0.3 + 0.12 * uGlare), uEmber);
      }
    }
    // Close up every star is seen through a filter that holds back its light, so no cell burns out.
    if (uNear > 0.0) {
      // Yellow light looks darker than white at the same level, so a cool dwarf gets a thinner filter.
      float filtered = uGiantMix > 0.45 ? 0.56 : CLOSE_LIGHT * (1.0 + 0.1 * (1.0 - uRadiative) * (1.0 - uTint.b));
      vec3 near = pow(uTint, vec3(1.0 + 0.4 * uRadiative)) * close * cover * filtered + (0.35 * flash + lit) * uTint * 0.5;
      photo = mix(photo, shoulder(near * sqrt(max(uIntensity, 1.0))), uNear);
    }
    vec3 c = unfilmColour(photo);
    if (max(uGlare, uHalo) > 0.0) {
      vec3 veil = dazzle(1.0 - globe * globe, 0.04 + mix(0.42, 0.26, uEmber) * far, 60.0);
      c = sqrt(c * c + veil * veil);
    }
    c *= min(uIntensity, 1.0) * uTransmitTint;
    // The opaque disc hides the light immediately behind its last pixel. Mix
    // that sample with the adjacent optical glow to avoid dark speckles.
    gl_FragColor = vec4(mix(c, uLimbGlow, edgeWeight), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // Hydrogen light only from here on.
  // Overlap the two ramps around the mean, preserving contrast through the midtones.
  vec3 c = mix(uColorLow, uColorMid, smoothstep(0.055, 0.69, heat));
  c = mix(c, uColorHigh, smoothstep(0.31, 0.92, heat));
  c += uColorPeak * smoothstep(0.84, 1.24, heat) * 0.56;

  // Pulsation changes the brightness only, because this filter passes a single colour.
  if (abs(uTempShift) > 0.005) c *= clamp(1.0 + uTempShift * 0.24, 0.72, 1.32);

  // Apply dark fractal starspots (residual dim ember glow in umbra) + subtle rare light bridges + plage.
  c *= (1.0 - spotDark);
  c += uColorMid * bridge * 0.34;
  c += uColorPlage * plage * (1.0 - spotDark) * (0.24 + 0.68 * knots);

  // Soft dark velvety H-alpha (656.3 nm) absorption filaments across convective chromospheres (GONG/Lunt style).
  // Built from low-frequency warped zero-crossings so they read as broad organic ribbons, not thin ink scribbles.
  if (uRadiative < 0.55) {
    float filRidge = abs((a.g - 0.5) + (b.r - 0.5) * 0.28 + (c0.b - 0.5) * 0.06);
    float filPatch = smoothstep(0.55, 0.80, a.r + (b.b - 0.5) * 0.18) * (1.0 - smoothstep(0.34, 0.84, abs(n.y)));
    float filMask = (1.0 - smoothstep(0.012, 0.068, filRidge)) * filPatch * (1.0 - spotDark) * (1.0 - smoothstep(0.28, 0.68, plage));
    c *= mix(vec3(1.0), vec3(0.32, 0.14, 0.16), filMask * 0.86);
  }

  c += flash;

  // von Zeipel gravity darkening (bright poles, cooler equator).
  if (uGravityDark > 0.005) {
    float pole = abs(n.y);
    float gFac = mix(1.0 - 0.42 * uGravityDark, 1.0 + 0.34 * uGravityDark, pow(pole, 1.15));
    c *= gFac;
  }

  // Quadratic limb darkening. The floor is a fraction of each centre intensity.
  float om = 1.0 - mu;
  c *= mix(1.0, 0.48, om * (1.0 - uLimbCurve * mu));
  c += lit;

  // Crisp glowing chromospheric rim ONLY when uColorRim > 0 (H-alpha narrowband; zero in True Color!).
  if (max(uColorRim.r, max(uColorRim.g, uColorRim.b)) > 0.005) {
    float rim = exp2(-mu * mu * 78.0) * (0.45 + 0.85 * b.r + 0.35 * c0.a);
    float giantVeil = exp2(-mu * mu * 18.0) * (0.18 + 0.14 * a.g) * uGiantMix;
    c += uColorRim * (rim * (0.58 + 0.18 * uGiantMix) + giantVeil);
  }

  c = max(c * uBaseIntensity * uIntensity * uTransmitTint, vec3(0.0));
  // Roll off bright flares and impact spots together in RGB, preserving their hue.
  float brightest = max(c.r, max(c.g, c.b));
  float excess = max(0.0, brightest - 2.1);
  c *= 1.0 - excess * excess / ((2.5 + excess) * max(1.0, brightest));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Volumetric BackSide tangent-column 3D coronal streamers (oblate-aware, zero muddy flat billboard!).
const CORONA_VS = /* glsl */ `
uniform float uMeshScale;
varying vec3 vLocalPoint;
void main() {
  // Transform coronaSphere vertices into parent body's local unit-sphere space so ray height matches uEye!
  vLocalPoint = position * uMeshScale;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CORONA_FS = /* glsl */ `
uniform highp sampler3D uField;
uniform vec3 uEye;
uniform float uTime;
uniform float uFlowSpeed;
uniform float uFieldFreq;
uniform vec3 uNoiseOffset;
uniform float uOblateXZ;
uniform float uOblateY;
uniform float uPulseAmp;
uniform float uPulsePhase;
uniform float uCoronaScale;
uniform float uMeshScale;
uniform float uIntensity;
uniform float uBaseIntensity;
uniform vec3 uColorInner;
uniform vec3 uColorOuter;
uniform vec3 uTransmitTint;
uniform float uCoronaMode;
uniform float uFadeOut;
uniform float uCmePhase;
uniform vec3 uCmeDir;
uniform bool uLean;

varying vec3 vLocalPoint;

float squareValue(float v) { return v * v; }
${SUN_CORONA_GLSL}
void main() {
  vec3 ray = normalize(vLocalPoint - uEye);
  float offset = -dot(uEye, ray);
  vec3 closest = uEye + ray * max(offset, 0.0);

  // The Sun shows the corona of a real eclipse. All branches below draw illustrations.
  if (uSunCorona > 0.5) {
    vec3 c = sunCorona(closest, normalize(uEye)) * step(0.0, offset) * uBaseIntensity * uIntensity;
    gl_FragColor = vec4(min(c, vec3(4.5)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  float pScale = 1.0 + uPulseAmp * sin(uPulsePhase);
  vec3 invEll = 1.0 / (vec3(uOblateXZ, uOblateY, uOblateXZ) * pScale);
  float h = max(0.0, length(closest * invEll) - 1.0) / max(0.45, uCoronaScale);
  // Always fade smoothly to zero well inside the coronaSphere geometry (radius 2.15 * uMeshScale)
  // regardless of oblateness, pulsation, or coronaScale (zero hard circular boundary!).
  float maxAxis = max(uOblateXZ, uOblateY) * pScale;
  float hCap = max(0.28, (2.15 * uMeshScale / maxAxis - 1.0) / max(0.45, uCoronaScale) * 0.92);
  float effFadeOut = min(uFadeOut, hCap);
  if (h >= effFadeOut) discard;

  float column = 0.5 + 0.5 * offset * inversesqrt(0.047 + offset * offset);
  float fadeOut = 1.0 - smoothstep(effFadeOut * 0.34, effFadeOut, h);
  float edgeFade = fadeOut * fadeOut;

  // Mode 0: True Color (unocculted broadband) - whisper-soft silky optical glare only (NO spiky eclipse streamers!).
  if (uCoronaMode < 0.5) {
    float g1 = exp2(-h * 20.0) * 0.28;
    float g2 = exp2(-h * 6.0) * 0.055;
    vec3 c = mix(uColorInner, uColorOuter, clamp(h * 1.4, 0.0, 1.0)) * (g1 + g2);
    c *= column * edgeFade * uBaseIntensity * uIntensity * uTransmitTint;
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // Mode 6: Coronagraph - White Dwarf (virtually zero corona; clean black sky + whisper instrumental rim).
  if (uCoronaMode >= 5.5) {
    float rim = exp2(-max(0.0, h - 0.04) * 22.0) * 0.14;
    vec3 c = vec3(0.68, 0.80, 1.0) * rim * column * fadeOut * uIntensity;
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  float path = 0.5 * (offset + sqrt(offset * offset + 0.138));
  vec3 strandCentre = uEye + ray * path;
  vec3 radial = normalize(strandCentre * invEll);
  float t = uTime * uFlowSpeed;
  vec3 drift = vec3(0.009, 0.004, -0.007) * t;
  vec4 bank = texture(uField, radial.zxy * (uFieldFreq * 1.12) + uNoiseOffset + drift);

  // Mode 1: H-alpha (656.3 nm narrowband) - pitch-black sky + razor-thin crisp glowing ruby chromospheric rim.
  if (uCoronaMode < 1.5) {
    vec4 fine = texture(uField, radial.yzx * (uFieldFreq * 14.0) + uNoiseOffset + drift * 2.0);
    float rim = exp2(-h * 58.0) * (0.72 + 0.48 * fine.r + 0.25 * bank.g);
    vec3 c = uColorInner * rim * 0.58 * column * fadeOut * uBaseIntensity * uIntensity;
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // Mode 4: Coronagraph - Cool Giants / Supergiants / Carbon Stars (VLT/SPHERE & VISIR silky billowing 3D dust nebula;
  // uses smooth FBM .rgb channels, NEVER Voronoi .a, so there are zero honeycomb tiles or radial spokes!).
  if (uCoronaMode >= 3.5 && uCoronaMode < 4.5) {
    vec3 q3 = strandCentre * invEll;
    vec3 pD = q3 * (uFieldFreq * 0.16) + uNoiseOffset + drift * 0.14;
    vec4 d1 = texture(uField, pD);
    vec4 d2 = texture(uField, pD.yzx * 2.15 + (d1.rgb - 0.5) * 0.92 - drift * 0.12);
    vec4 d3 = texture(uField, pD.zxy * 4.45 + (d2.rgb - 0.5) * 0.58 + drift * 0.08);
    // Asymmetric Great-Dimming-style mass-loss cloud lobes + billowing warped dust shells.
    vec3 lobeDir1 = normalize(vec3(-0.62, -0.44, 0.42));
    vec3 lobeDir2 = normalize(vec3(0.56, 0.34, -0.32));
    float asym = 0.22
      + 0.92 * smoothstep(-0.20, 0.88, dot(radial, lobeDir1))
      + 0.36 * smoothstep(0.14, 0.92, dot(radial, lobeDir2));
    float fbm = d1.r * 0.52 + d2.g * 0.30 + d3.b * 0.18;
    float clump = smoothstep(0.32, 0.78, fbm);
    float wisp = smoothstep(0.34, 0.82, d2.r * 0.60 + d3.g * 0.40);
    float arcR1 = 0.65 + (d1.g - 0.5) * 0.72;
    float arcR2 = 1.55 + (d2.b - 0.5) * 0.95;
    float shellArc = exp(-squareValue((h - arcR1) / 0.34)) * 0.62 * (0.35 + 0.65 * wisp)
                   + exp(-squareValue((h - arcR2) / 0.54)) * 0.32 * clump;
    float innerHaze = exp2(-h * 2.65) * (0.34 + 0.66 * clump);
    float outerCloud = clump * exp2(-h * 1.18) * 0.62;
    float cloud = (outerCloud + shellArc + innerHaze) * asym;
    vec3 c = mix(uColorInner, uColorOuter, smoothstep(0.18, 2.4, h)) * cloud;
    c += vec3(1.0, 0.68, 0.36) * exp2(-h * 7.2) * (0.38 + 0.62 * clump);
    c *= column * edgeFade * uBaseIntensity * uIntensity;
    gl_FragColor = vec4(min(max(c, vec3(0.0)), vec3(4.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // Mode 5: Coronagraph - Hot O/B/A radiative stars (smooth spherical blue-white line-driven wind + gentle CIR spiral arcs).
  if (uCoronaMode >= 4.5 && uCoronaMode < 5.5) {
    float twist = h * 0.32;
    float ct = cos(twist), st = sin(twist);
    vec3 swDir = vec3(radial.x * ct - radial.z * st, radial.y, radial.x * st + radial.z * ct);
    vec4 w = texture(uField, swDir.zxy * (uFieldFreq * 1.85) + uNoiseOffset + drift * 1.2);
    float cir = 0.72 + 0.38 * smoothstep(0.28, 0.80, w.g * 0.65 + bank.r * 0.35);
    float ripple = 0.90 + 0.10 * sin(h * 5.8 - t * 2.2 + bank.b * 3.5);
    float fall = 1.0 / pow(1.0 + h * 1.38, 2.45);
    float innerRim = exp2(-h * 7.5) * 0.58;
    vec3 c = mix(uColorInner, uColorOuter, smoothstep(0.12, 2.4, h)) * (fall * cir * ripple * 0.92 + innerRim);
    c *= column * edgeFade * uBaseIntensity * uIntensity;
    gl_FragColor = vec4(min(max(c, vec3(0.0)), vec3(4.5)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // Modes 2 (Sun/FGK) & 3 (Active Flare M Dwarf): ESA Proba-3 ASPIICS / SOHO LASCO C2 / Druckmueller white-light coronagraph!
  bool isFlareStar = uCoronaMode >= 2.5;
  vec3 sweep = (bank.rgb - 0.5) * (0.08 + 0.34 * h) + drift.yzx * 0.20;
  vec3 p = radial * uFieldFreq + vec3(-radial.z, 0.06, radial.x) * ((bank.g - 0.46) * 0.52 * min(h, 2.5));
  vec4 wind = texture(uField, p * 3.8 + uNoiseOffset + sweep);
  vec4 fine = texture(uField, p.zxy * 15.0 + uNoiseOffset + sweep);

  // Tangent-footpoint azimuthal coherence for crisp feathery radial streamer & polar-plume fibers.
  vec3 eyeE = uEye * invEll;
  vec3 rayE = normalize(ray * invEll);
  float horizon = inversesqrt(max(1.0, dot(eyeE, eyeE)));
  vec3 axis = eyeE * horizon;
  vec3 azimuth = rayE - dot(rayE, axis) * axis;
  float arc = 1.0 - horizon * horizon;
  vec3 foot = horizon * axis + azimuth * sqrt(arc / max(1e-7, dot(azimuth, azimuth)));
  // Gently bend polar plume footpoints outward like dipole field lines exiting a coronal hole.
  vec3 pFoot = normalize(foot + vec3(foot.x, 0.0, foot.z) * (abs(radial.y) * 0.16 * min(h, 2.0)));
  vec3 winds = texture(uField, pFoot * (uFieldFreq * 6.8) + uNoiseOffset + drift + (0.5 - bank.gbr) * (0.03 + 0.20 * h)).rgb;
  float streak = smoothstep(0.24, 0.82, winds.g + 0.40 * (winds.r - 0.5) + 0.16 * (winds.b - 0.5));
  float stalk = smoothstep(0.32, 0.78, bank.r + 0.42 * (bank.g - 0.5));

  // Subtle magnetic dipole tilt + 3-4 sculpted asymmetric equatorial helmet-streamer lobes (not uniform bicycle spokes!).
  float az = atan(radial.z, radial.x) + uNoiseOffset.x * 6.2831;
  float lobe = 0.44 + 0.36 * cos(az * 2.0 + 0.38) + 0.24 * cos(az * 3.0 - 1.12) + 0.14 * cos(az + 2.05);
  lobe = smoothstep(0.12, 0.90, lobe);
  float tilt = radial.x * 0.16 + radial.z * 0.11;
  float lat = abs(radial.y - tilt);

  vec3 c;
  if (isFlareStar) {
    // Mode 3 (active M dwarf): extended, puffy, weakly structured corona (unchanged).
    float beltW = mix(1.02, 0.52, clamp(h * 0.30, 0.0, 1.0));
    float belt = exp(-pow(lat / beltW, 2.0));
    float helmet = belt * (0.48 + 0.72 * lobe) * (0.36 + 0.64 * stalk) * (0.46 + 0.78 * streak);
    float polar = smoothstep(0.56, 0.88, lat) * (0.16 + 0.84 * pow(streak, 1.35)) * (0.58 + 0.42 * fine.g) * 0.42;
    float kInner = exp2(-h * 3.8) * 1.18 * (0.76 + 0.34 * wind.a);
    float kStream = helmet * exp2(-h * (0.96 - 0.28 * stalk)) * 0.96;
    float kPolar = polar * exp2(-h * 1.50) * 0.46;
    float fCorona = exp2(-h * 0.92) * 0.036;
    c = uColorInner * (kInner + kStream * 0.72 + kPolar * 0.58)
      + uColorOuter * (kStream * 0.48 + kPolar * 0.64 + fCorona * 1.15);
  } else {
    // Mode 2 (Sun / FGK white-light corona), physically structured:
    // radial envelope = Baumbach-Allen K-corona electron-scattering profile
    //   I/I_sun = 1e-6 (0.0532 r^-2.5 + 1.425 r^-7 + 2.565 r^-17),
    // shown with a radial-gradient compression (power 0.34), the same idea as the radial filters used for
    // eclipse composites and coronagraph products, so angular structure stays readable from 1.05 to ~5 R*.
    // Angular structure: tilted streamer belt with cusped helmet streamers (wide closed-arch base that pinches
    // into narrow stalks above ~2-2.5 R*), dark coronal holes at mid/high latitude, thin radial polar plumes.
    float rr = 1.0 + h * max(0.45, uCoronaScale);   // true radius in stellar radii
    float kBA = 0.0532 * pow(rr, -2.5) + 1.425 * pow(rr, -7.0) + 2.565 * pow(rr, -17.0);
    float envelope = pow(kBA * 0.4878, 0.34);              // normalised to 1 at the 1.055 R* occulter edge
    float arch = exp(-squareValue((rr - 1.55) / 0.42));          // bulbous closed-field helmet base
    float streamW = mix(0.44, 0.075, smoothstep(1.35, 2.8, rr)) + 0.09 * arch;
    float belt = exp(-pow(lat / streamW, 2.0));
    // Secondary mid-latitude streamers (declining-phase corona), cusped the same way, weaker.
    float wingLat = abs(radial.y + tilt * 0.8) - 0.40;
    float wing = exp(-squareValue(wingLat / (mix(0.20, 0.05, smoothstep(1.35, 2.8, rr)) + 0.05 * arch)))
               * smoothstep(0.45, 0.90, cos(az * 2.0 - 2.2) * 0.5 + 0.5) * 0.40;
    float helmet = (belt + wing) * (0.30 + 0.90 * lobe) * (0.55 + 0.45 * stalk) * (0.50 + 0.70 * streak);
    // Polar plumes: thin, ray-like, fading faster than streamers (visible to ~2-2.5 R*).
    float plume = smoothstep(0.70, 0.94, lat) * pow(streak, 1.7) * (0.55 + 0.45 * fine.g) * exp2(-(rr - 1.0) * 1.6);
    // Coronal-hole floor: density is roughly 3x lower than in streamers; a little extra near the limb.
    float holeFloor = 0.055 + 0.17 * exp(-(rr - 1.055) * 9.0) * (0.80 + 0.20 * wind.a);
    float angular = holeFloor + helmet * 1.05 + plume * 0.26;
    // F-corona (dust-scattered photospheric light): very flat, slightly redder, dominates only far out.
    float fCorona = 0.022 * pow(rr, -1.2);
    vec3 kCol = uColorInner;
    vec3 fCol = uColorOuter;
    c = kCol * envelope * angular * 1.55 + fCol * fCorona;
  }

  // Classical Three-Part Coronal Mass Ejection (CME): bright leading edge, dark flux-rope cavity, bright rose-white core!
  if (uCmePhase > 0.01 && uCmePhase < 0.99) {
    float cmeEnv = sin(uCmePhase * 3.14159265);
    float cmeR = 0.22 + uCmePhase * (isFlareStar ? 3.9 : 3.0);
    float cmeAng = acos(clamp(dot(radial, normalize(uCmeDir)), -1.0, 1.0));
    float cmeCone = exp(-pow(cmeAng / (0.34 + uCmePhase * 0.22), 2.1));
    float leadFront = exp(-squareValue((h - cmeR) / (0.12 + 0.13 * uCmePhase))) * cmeCone;
    float cavity = exp(-squareValue((h - (cmeR - 0.38 - 0.14 * uCmePhase)) / (0.22 + 0.09 * uCmePhase))) * cmeCone;
    float core = exp(-squareValue((h - (cmeR - 0.64 - 0.16 * uCmePhase)) / 0.14)) * exp(-squareValue(cmeAng / 0.18));
    // Sun/FGK: ejecta brightness dilutes as the CME expands (density ~ r^-2), so the front fades with height.
    float cmeStr = (isFlareStar ? 1.48 : 0.68 * (0.28 + 0.72 * exp2(-h * 0.85))) * cmeEnv;
    c *= (1.0 - cavity * 0.80 * cmeEnv);
    vec3 frontCol = mix(uColorInner, vec3(1.0, 0.97, 0.94), 0.52);
    vec3 coreCol = isFlareStar ? vec3(1.0, 0.44, 0.52) : vec3(1.0, 0.58, 0.66);
    c += (frontCol * leadFront * 1.15 + coreCol * core * 1.05) * (0.72 + 0.48 * wind.r) * cmeStr;
  }

  // Note: monochrome tint ignored in coronagraph white-light so Thomson K-corona keeps true starlight tint.
  c *= column * edgeFade * uBaseIntensity * uIntensity;
  gl_FragColor = vec4(min(max(c, vec3(0.0)), vec3(4.5)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Analytic anti-aliased Coronagraph Occulting Disc (ESA Proba-3 ASPIICS / SOHO LASCO C2 style)
// with crisp dashed 1.00 R* hairline ring marking the hidden photosphere.
const OCCULTER_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const OCCULTER_FS = /* glsl */ `
varying vec2 vUv;
uniform float uReach;
uniform float uDistance;
uniform mat3 uFrame;
uniform vec3 uToward;
// How far the star departs from an ellipsoid: a teardrop towards a companion, and two waves of a pulsation.
uniform vec3 uDepart;
// The outline of deformStar() in one direction of the disc, as the eye sees it.
float outline(vec2 way) {
  vec3 edge = uFrame * vec3(way, 0.0);
  float far = 0.5;
  for (int i = 0; i < 15; i++) {
    float a = (float(i) - 7.0) * 0.14, c = cos(a), s = sin(a);
    vec3 n = edge * c + uFrame[2] * s;
    float cd = dot(n, uToward), toward = max(cd, 0.0), away = max(-cd, 0.0);
    float r = 1.0 + uDepart.y * 0.5 * (3.0 * n.y * n.y - 1.0) + uDepart.z * (n.x * n.x - n.z * n.z)
      + uDepart.x * (pow(toward, 3.6) * 0.82 + pow(toward, 1.8) * 0.18 + pow(away, 2.2) * 0.28 - (1.0 - cd * cd) * 0.14);
    far = max(far, r * c * (uDistance > 0.0 ? sqrt(max(0.25, uDistance * uDistance - 1.0)) / max(0.05, uDistance - r * s) : 1.0));
  }
  return far;
}
void main() {
  vec2 qe = vUv * uReach; // The unit circle is the outline of a round star, see coverStar().
  float r = length(qe);
  if (r > 0.5 && any(greaterThan(abs(uDepart), vec3(0.0005)))) r /= outline(qe / r);
  float aa = max(fwidth(r), 0.004);
  const float OCC_R = 1.055;
  if (r > OCC_R + aa) discard;
  vec3 col = vec3(0.0005, 0.0007, 0.0014);
  // Subtle machined charcoal bevel at occulter rim (1.055 R*)
  float bevel = 1.0 - smoothstep(0.0, aa * 1.5, abs(r - OCC_R + aa * 0.55));
  col += vec3(0.042, 0.054, 0.078) * bevel;
  // Crisp faint dashed circle at exact hidden photosphere (1.00 R*); soften when disc is small on screen.
  float ringVis = 1.0 - smoothstep(0.015, 0.065, aa);
  float ang = atan(qe.y, qe.x);
  float dash = step(0.45, fract(ang * 44.0 / 6.2831853));
  float ring = (1.0 - smoothstep(0.0, aa * 1.25, abs(r - 1.0))) * dash * ringVis;
  col += vec3(0.32, 0.30, 0.27) * ring * 0.58;
  float alpha = 1.0 - smoothstep(OCC_R - aa, OCC_R + aa, r);
  gl_FragColor = vec4(col, alpha);
}
`;

// Single-draw-call view-aligned 3D magnetic prominence arcades + radial spicules (anchored to deformStar!).
const FILAMENT_VS = /* glsl */ `
${GLSL_DEFORM}
attribute float aHeight;
attribute vec3 aRail;
attribute vec4 aStrand;
uniform vec3 uEye;
uniform float uAnglePerPixel;
uniform float uLoopHeight;
uniform float uErupt;
varying vec4 vFibre;

void main() {
  float along = aStrand.z;
  float tag = aStrand.w;
  bool isSpicule = tag < 0.0;
  bool isEruptive = tag > 1.5;
  float phase = isSpicule ? (-tag - 1.0) : (isEruptive ? (tag - 2.0) : tag);

  vec3 n = normalize(position);
  float dummy;
  vec3 rootPos = deformStar(n, dummy);
  vec3 outDir = normalize(rootPos);

  float h = aHeight;
  if (!isSpicule) {
    h *= uLoopHeight;
    if (isEruptive) {
      float lift = sin(3.14159265 * along);
      h *= mix(0.38, 1.58, uErupt) * (1.0 + lift * uErupt * 0.35);
    }
    float swell = sin(3.14159265 * along);
    float wave = sin(uTime * 0.85 + phase * 6.0 + along * 8.0)
               + 0.42 * sin(uTime * 1.31 + phase * 15.0 + along * 21.0);
    h += wave * swell * 0.0042 * uLoopHeight;
  }

  vec3 p = rootPos + outDir * h;
  vec3 line = uEye - p;
  float distToEye = max(length(line), 1e-5);
  vec3 view = line / distToEye;
  vec3 rail = normalize(vec3(aRail.x * uOblateXZ, aRail.y * uOblateY, aRail.z * uOblateXZ));
  vec3 wing = cross(rail, view);
  float facing = dot(wing, wing);
  wing *= inversesqrt(max(1e-10, facing));

  float width = abs(aStrand.x) * (isEruptive ? mix(0.9, 2.15, uErupt) : 1.0);
  float visible = max(width, distToEye * uAnglePerPixel);
  float energy = aStrand.y * (width / visible) * smoothstep(0.002, 0.135, facing);
  float limb = 1.0 - min(1.0, abs(dot(outDir, view)));
  energy *= isSpicule ? (limb * limb) : (0.38 + 0.62 * limb);
  if (isEruptive) energy *= mix(0.14, 1.35, uErupt);

  p += wing * visible * sign(aStrand.x);
  vFibre = vec4(sign(aStrand.x), along, energy, tag);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FILAMENT_FS = /* glsl */ `
uniform highp sampler3D uField;
uniform float uTime;
uniform float uFlowSpeed;
uniform float uLoopIntensity;
uniform float uSpiculeIntensity;
uniform float uIntensity;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorHot;
uniform vec3 uTransmitTint;
uniform bool uLean;
varying vec4 vFibre;

void main() {
  float q = vFibre.x;
  float t = vFibre.y;
  float tag = vFibre.w;
  bool isSpicule = tag < 0.0;
  bool isEruptive = tag > 1.5;
  float phase = isSpicule ? (-tag - 1.0) : (isEruptive ? (tag - 2.0) : tag);

  float core = exp2(-5.6 * q * q);
  float energy = vFibre.z * core * uIntensity;
  float fire = 0.45;
  float tm = uTime * max(0.35, uFlowSpeed);

  if (isSpicule) {
    energy *= uSpiculeIntensity * (1.0 - smoothstep(0.04, 1.0, t)) * (0.78 + 0.22 * sin(tm * 1.7 + phase * 37.0));
  } else {
    float fall = abs(2.0 * t - 1.0);
    vec3 uv = vec3(fall * 1.34 - tm * (0.17 + 0.08 * phase), phase * 2.7 + 0.082 * q, 0.071 * tm + t);
    vec4 gas = texture(uField, uv);
    float grain = uLean ? gas.r : texture(uField, uv.yzx * 3.1 + vec3(0.0, q * 0.13, 0.0)).b;
    float strandLight = smoothstep(0.26, 0.74, gas.g + 0.27 * (gas.a - 0.45) + 0.46 * (grain - 0.5));
    float flow = 0.22 + 1.92 * strandLight * strandLight;
    float foot = smoothstep(0.68, 0.98, fall);
    fire = clamp(0.24 + 0.54 * strandLight + 0.32 * foot + (isEruptive ? 0.18 : 0.0), 0.0, 1.0);
    energy *= uLoopIntensity * flow * (0.74 + 0.26 * sin(tm + phase * 53.0) + 0.65 * foot);
  }

  vec3 c = mix(uColorA, uColorB, fire) * energy;
  c += uColorHot * energy * core * pow(fire, 5.2);
  c = max(c * uTransmitTint, vec3(0.0));
  gl_FragColor = vec4(min(c, vec3(isSpicule ? 4.0 : 14.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Crisp subtle 4-point Hubble diffraction glint + restrained outer glow (no muddy wide fog!).
const GLINT_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const GLINT_FS = /* glsl */ `
uniform float uGlare;
uniform float uShine;
uniform float uHalo;
uniform vec4 uLimb;
uniform vec2 uLimbAt;
uniform vec3 uVeil;
uniform vec3 uColor;
uniform vec3 uCoreColor;
uniform float uPointScale;
uniform float uDiffraction;
uniform float uOuterGlow;
uniform float uIntensity;
uniform vec3 uTransmitTint;
varying vec2 vUv;
${VEIL_GLSL}
// Distance from the limb of a flattened star, 1 on it. The limb is an ellipse: its squared half axes and the direction
// of the short one. Further out the confocal ellipses turn into circles, as the scattered light does.
float limbDistance(vec2 q) {
  float u = dot(q, vec2(uLimb.w, -uLimb.z)), v = dot(q, uLimb.zw), r2 = dot(q, q);
  float p = uLimb.x + uLimb.y - r2, c = uLimb.x * uLimb.y - u * u * uLimb.y - v * v * uLimb.x;
  float grown = 0.5 * (sqrt(max(p * p - 4.0 * c, 0.0)) - p);
  return sqrt(max(1.0 + 2.0 * grown / (uLimb.x + uLimb.y), 1.0));
}
// Fine rays from the fibres of the lens in the eye. Neighbouring rays differ in strength and
// length. They fade out before they become finer than a few pixels.
float needle(float turn, float count, float fine) {
  if (count * fine >= 0.6) return 0.0;
  float s = turn * count, i = floor(s), f = s - i;
  vec2 h = fract(sin(vec2(i, mod(i + 1.0, count)) * 12.9898 + count) * 43758.5453);
  return pow(mix(h.x, h.y, f * f * (3.0 - 2.0 * f)), 3.0) * (1.0 - smoothstep(0.2, 0.6, count * fine));
}

void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  float fine = length(vec2(dFdx(q.x), dFdy(q.y))) / max(r, 0.01) * 0.1592;
  if (r > 1.0) discard;
  float edge = 1.0 - smoothstep(0.55, 1.0, r);
  edge *= edge;

  if (uGlare > 0.0) {
    float x = limbDistance(q - uLimbAt);
    float turn = atan(q.y, q.x) * 0.15915494 + 0.5;
    float rays = needle(turn, 83.0, fine) + needle(turn, 199.0, fine) + needle(turn, 467.0, fine);
    // Every point of the disc makes its own rays, so they only separate well away from it.
    // So close, the picture shows only the innermost part of the glow. It falls off faster there, or it would lie over the sky as a grey veil.
    float light = veilingGlare(x) / pow(x, 0.8 + 10.0 * uHalo + 0.8 * (1.0 - uShine)) * mix(1.0, 0.5 + 0.92 * rays, smoothstep(1.02, 4.2, x)) * (1.0 - smoothstep(0.3, 1.0, r));
    vec3 glare = uVeil * mix(vec3(1.0), vec3(1.0, 0.915, 0.795), smoothstep(1.0, mix(2.6, 1.25, uHalo), x)) * light * GLARE * uGlare * uIntensity * uTransmitTint;
    gl_FragColor = vec4(glare, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  // An unresolved active nucleus has only an optical point response.
  if (uPointScale > 0.0) {
    float d = r * uPointScale;
    float core = 3.8 * exp2(-d * d * 1.55);
    float wings = 0.72 / (1.0 + d * d * 0.18);
    vec3 point = (core * uCoreColor + wings * uColor) * uIntensity * uTransmitTint * edge;
    gl_FragColor = vec4(point, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  vec3 col = vec3(0.0);
  // Restrained tight outer atmospheric bloom around the star limb (never a foggy wash!).
  float h = max(0.0, r - 0.22);
  float glow = exp(-h * 9.5) * uOuterGlow * edge;
  col += uColor * glow;

  if (uDiffraction > 0.002) {
    vec2 qr = vec2(q.x * 0.996 - q.y * 0.087, q.x * 0.087 + q.y * 0.996);
    float sx = exp(-abs(qr.y) * 230.0) * exp(-abs(qr.x) * 4.8);
    float sy = exp(-abs(qr.x) * 230.0) * exp(-abs(qr.y) * 4.8);
    vec2 qd = vec2(q.x + q.y, q.x - q.y) * 0.7071;
    float diag = (exp(-abs(qd.y) * 300.0) * exp(-abs(qd.x) * 10.5)
                + exp(-abs(qd.x) * 300.0) * exp(-abs(qd.y) * 10.5)) * 0.22;
    float mask = smoothstep(0.28, 0.42, r) * edge;
    float spike = (sx + sy + diag) * mask * uDiffraction;
    col += mix(uColor, uCoreColor, 0.72) * spike * 2.4;
  }

  col = max(col * uIntensity * uTransmitTint, vec3(0.0));
  if (dot(col, col) < 1e-7) discard;
  gl_FragColor = vec4(min(col, vec3(8.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------------------------------------------------------------------------
// 4. Global Spectral Filter ('true' | 'halpha' | 'coronagraph') + Canonical Sun + makeStarAsset
// ---------------------------------------------------------------------------

const warnedArchetypes = new Set();
let globalStarFilter = 'true';
const liveStarAssets = new Set();
const filterListeners = new Set();

// One granulation offset for every view of the Sun. Its spots come from the measured maps in sun-maps.js.
const CANONICAL_SUN_OFFSET = new T.Vector3(1.42, 0.58, 1.94);

export function getGlobalStarFilter() {
  return globalStarFilter;
}

export function setGlobalStarFilter(mode) {
  const next = (mode === 'halpha' || mode === 'coronagraph') ? mode : 'true';
  if (next === globalStarFilter) return next;
  globalStarFilter = next;
  for (const a of liveStarAssets) a.refreshFilter?.();
  for (const cb of filterListeners) {
    try { cb(next); } catch {}
  }
  return next;
}

/** Subscribe external scene FX (dust shells, flare shocks, lens glare) to global spectral filter changes. */
export function onStarFilterChange(cb) {
  if (typeof cb !== 'function') return () => {};
  filterListeners.add(cb);
  return () => filterListeners.delete(cb);
}

/**
 * Apply the single canonical 5,772 K Sun (Sol, G2V, Harre & Heller 2021 #ffede6)
 * everywhere in the app (Solar System, Top 20 Giants #03, solar-home stage).
 * Every view shares the measured maps of SDO/HMI and respects globalStarFilter
 * ('true' broadband visible light, 'halpha' 656.3 nm narrowband, or 'coronagraph' white-light eclipse).
 */
export function applyCanonicalSun(asset, { near = 0.92, filter = null } = {}) {
  if (!asset) return;
  const n = clamp(near, 0, 1);
  const mode = (filter === 'halpha' || filter === 'coronagraph' || filter === 'true') ? filter : globalStarFilter;
  asset._setSunNear?.(n);
  const bu = asset.bodyMat?.uniforms;
  const cu = asset.coronaMat?.uniforms;
  const lu = asset.loopsMat?.uniforms;
  const gu = asset.glintMat?.uniforms;
  if (!bu) return;
  wantSunMaps();
  if (mode === 'coronagraph') wantSunCorona();
  if (cu) cu.uSunCorona.value = mode === 'coronagraph' ? 1.0 : 0.0;
  bu.uSun.value = 1.0;
  bu.uVeil.value.setRGB(1, 0.94, 0.83);

  // Crisp hydrostatic sphere with the same granulation offset everywhere.
  if (bu.uBulgeAmp) bu.uBulgeAmp.value = 0.0;
  if (bu.uGiantMix) bu.uGiantMix.value = 0.0;
  if (bu.uOblateXZ) bu.uOblateXZ.value = 1.0;
  if (bu.uOblateY) bu.uOblateY.value = 1.0;
  if (bu.uGravityDark) bu.uGravityDark.value = 0.0;
  if (bu.uPulseAmp) bu.uPulseAmp.value = 0.0;
  if (bu.uTidalAmp) bu.uTidalAmp.value = 0.0;
  if (bu.uNoiseOffset) bu.uNoiseOffset.value.copy(CANONICAL_SUN_OFFSET);
  if (bu.uGranuleScale) bu.uGranuleScale.value = 1.62;
  if (bu.uFlowSpeed) bu.uFlowSpeed.value = 0.75;
  if (bu.uLimbCurve) bu.uLimbCurve.value = 0.30;
  if (bu.uBaseIntensity) bu.uBaseIntensity.value = 0.86;
  if (bu.uPoleTint) bu.uPoleTint.value.setRGB(1.0, 1.0, 1.0);
  if (bu.uEqTint) bu.uEqTint.value.setRGB(1.0, 1.0, 1.0);
  if (bu.uFilterMode) bu.uFilterMode.value = mode === 'coronagraph' ? 2.0 : mode === 'halpha' ? 1.0 : 0.0;

  if (mode === 'halpha') {
    bu.uRadiative.value = lerp(0.45, 0.08, n);
    bu.uContrast.value = lerp(0.78, 1.24, n);
    bu.uSpotActivity.value = 0.0;
    bu.uColorLow.value.setRGB(0.14, 0.008, 0.008);
    bu.uColorMid.value.setRGB(0.92, 0.085, 0.055);
    bu.uColorHigh.value.setRGB(1.62, 0.24, 0.15);
    bu.uColorPeak.value.setRGB(2.45, 0.72, 0.56);
    bu.uColorLimb.value.setRGB(0.28, 0.025, 0.028);
    bu.uColorRim.value.setRGB(1.65, 0.18, 0.26);
    if (bu.uColorPlage) bu.uColorPlage.value.setRGB(2.65, 0.68, 0.52);
    if (bu.uColorFlare) bu.uColorFlare.value.setRGB(3.6, 1.6, 2.0);
    if (cu) {
      cu.uCoronaMode.value = 1.0;
      cu.uFadeOut.value = 0.22;
      cu.uColorInner.value.setRGB(1.05, 0.14, 0.22);
      cu.uColorOuter.value.setRGB(0.42, 0.04, 0.10);
      cu.uBaseIntensity.value = 0.34;
      cu.uCoronaScale.value = 1.0;
      if (cu.uMeshScale) cu.uMeshScale.value = 1.0;
      cu.uDiffraction.value = 0.0;
    }
    if (asset.corona) asset.corona.scale.setScalar(1.0);
    if (lu) {
      asset._useLoopSet?.('solar');
      lu.uLoopIntensity.value = lerp(0.28, 1.48, n);
      lu.uLoopHeight.value = 0.98;
      lu.uSpiculeIntensity.value = lerp(0.18, 0.74, n);
      lu.uColorA.value.setRGB(1.25, 0.10, 0.20);
      lu.uColorB.value.setRGB(2.8, 0.34, 0.56);
      lu.uColorHot.value.setRGB(3.8, 1.55, 1.95);
    }
    if (gu) { gu.uColor.value.setRGB(0.96, 0.20, 0.26); gu.uCoreColor.value.setRGB(1.9, 0.36, 0.28); gu.uOuterGlow.value = 0.04; }
  } else if (mode === 'coronagraph') {
    // Keep True Color photosphere loaded as fallback if viewed from afar (apparentPx < 16).
    bu.uColorLow.value.setRGB(0.88, 0.72, 0.56);
    bu.uColorMid.value.setRGB(1.58, 1.48, 1.38);
    bu.uColorHigh.value.setRGB(2.08, 2.00, 1.92);
    bu.uColorPeak.value.setRGB(2.55, 2.48, 2.40);
    bu.uColorLimb.value.setRGB(0.72, 0.56, 0.42);
    bu.uColorRim.value.setRGB(0.0, 0.0, 0.0);
    if (cu) {
      cu.uCoronaMode.value = 2.0;
      cu.uFadeOut.value = 5.0;
      cu.uColorInner.value.setRGB(1.00, 0.97, 0.92);
      cu.uColorOuter.value.setRGB(1.00, 0.90, 0.78);
      cu.uBaseIntensity.value = 0.86;
      cu.uCoronaScale.value = 1.0;
      if (cu.uMeshScale) cu.uMeshScale.value = 3.0;
      cu.uDiffraction.value = 0.0;
    }
    if (asset.corona) asset.corona.scale.setScalar(3.0);
    if (lu) {
      // The photograph brings its own prominences.
      lu.uLoopIntensity.value = 0.0;
      lu.uSpiculeIntensity.value = 0.0;
    }
    if (gu) { gu.uOuterGlow.value = 0.0; }
  } else {
    // True Color broadband visible light (Harre & Heller 2021 #ffede6). The palette below only serves the coronagraph's distant fallback.
    bu.uRadiative.value = lerp(0.84, 0.20, n);
    bu.uContrast.value = lerp(0.32, 0.86, n);
    bu.uSpotActivity.value = 0.0;
    bu.uColorLow.value.setRGB(lerp(0.88, 0.46, n), lerp(0.72, 0.30, n), lerp(0.56, 0.18, n));
    bu.uColorMid.value.setRGB(lerp(1.58, 1.18, n), lerp(1.48, 1.06, n), lerp(1.38, 0.94, n));
    bu.uColorHigh.value.setRGB(lerp(2.08, 1.62, n), lerp(2.00, 1.54, n), lerp(1.92, 1.44, n));
    bu.uColorPeak.value.setRGB(lerp(2.55, 2.02, n), lerp(2.48, 1.96, n), lerp(2.40, 1.88, n));
    bu.uColorLimb.value.setRGB(lerp(0.72, 0.38, n), lerp(0.56, 0.24, n), lerp(0.42, 0.14, n));
    bu.uColorRim.value.setRGB(0.0, 0.0, 0.0);
    if (bu.uColorPlage) bu.uColorPlage.value.setRGB(1.95, 1.82, 1.65);
    if (bu.uColorFlare) bu.uColorFlare.value.setRGB(3.2, 3.6, 5.8);
    if (cu) {
      cu.uCoronaMode.value = 0.0;
      cu.uFadeOut.value = 0.95;
      cu.uColorInner.value.setRGB(1.00, 0.97, 0.92);
      cu.uColorOuter.value.setRGB(0.68, 0.78, 0.94);
      // The veil of scattered light replaces the thin glow of the other stars.
      cu.uBaseIntensity.value = 0.0;
      cu.uCoronaScale.value = 1.0;
      if (cu.uMeshScale) cu.uMeshScale.value = 1.0;
      cu.uDiffraction.value = 0.0;
    }
    if (asset.corona) asset.corona.scale.setScalar(1.0);
    if (lu) {
      lu.uLoopIntensity.value = 0.0;
      lu.uSpiculeIntensity.value = 0.0;
      lu.uIntensity.value = 0.0;
    }
    if (asset.loops) asset.loops.visible = false;
    if (gu) { gu.uColor.value.setRGB(1.00, 0.96, 0.90); gu.uCoreColor.value.setRGB(1.62, 1.54, 1.44); gu.uOuterGlow.value = 0.03; }
  }
}

export function makeStarAsset({
  radius = 1.0,
  bpRp = 0.85,
  absG = null,
  archetype = null,
  lean = false,
  name = 'Star',
  spotActivity = null,
  customSpots = null,
  seed = 17,
  oblateXZ = null,
  oblateY = null,
  gravityDark = null,
  diffraction = null,
  starOrder = 2,
  coronaOrder = 3,
  track
} = {}) {
  const shared = getSharedStarResources(lean);
  if (track) track({ dispose: () => shared.release() });

  const root = new T.Group();
  root.name = name;

  const initProfile = classifyStarProfile(
    { id: String(seed), bp_rp: bpRp, abs_g: absG },
    { forceArchetype: archetype, customSpots, bpRpOverride: bpRp, absGOverride: absG }
  );

  const sharedTime = { value: 0 };
  const sharedCycle = { value: new T.Vector4(0, 1, 0, 1) };
  const sharedEye = { value: new T.Vector3(0, 0, 8) };
  const sharedFlow = { value: initProfile.flowSpeed };
  const sharedOffset = { value: initProfile.noiseOffset.clone() };
  const sharedOblXZ = { value: oblateXZ ?? initProfile.oblateXZ };
  const sharedOblY = { value: oblateY ?? initProfile.oblateY };
  const sharedBulgeAmp = { value: initProfile.bulgeAmp };
  const sharedBulgeFreq = { value: initProfile.bulgeFreq };
  const sharedPulseAmp = { value: 0.0 };
  const sharedPulsePhase = { value: 0.0 };
  const sharedPulseNonRad = { value: 0.0 };
  const sharedTidalAmp = { value: 0.0 };
  const sharedTidalDir = { value: new T.Vector3(1, 0, 0) };

  const uGlare = { value: 0 }, uGlow = { value: 0 }, uHalo = { value: 0 }, uLimb = { value: new T.Vector4(0.0576, 0.0576, 0, 1) }, uLimbAt = { value: new T.Vector2() }, uVeil = { value: new T.Color(1, 0.94, 0.83) };
  const bodyMat = track(new T.ShaderMaterial({
    name: `${name} Photosphere`,
    uniforms: {
      uField: { value: shared.field },
      uFieldFreq: { value: shared.fieldFreq },
      uTime: sharedTime,
      uEye: sharedEye,
      uFlowSpeed: sharedFlow,
      uNoiseOffset: sharedOffset,
      uOblateXZ: sharedOblXZ,
      uOblateY: sharedOblY,
      uBulgeAmp: sharedBulgeAmp,
      uBulgeFreq: sharedBulgeFreq,
      uPulseAmp: sharedPulseAmp,
      uPulsePhase: sharedPulsePhase,
      uPulseNonRad: sharedPulseNonRad,
      uTidalAmp: sharedTidalAmp,
      uTidalDir: sharedTidalDir,
      uCycle: sharedCycle,
      uDetailPx: { value: 1080 },
      uLimbCurve: { value: initProfile.surface.model.limbCurve },
      uLimbGlow: { value: new T.Color(0, 0, 0) },
      uGranuleScale: { value: initProfile.granuleScale },
      uGiantMix: { value: initProfile.giantMix },
      uRadiative: { value: initProfile.radiative ?? 0.0 },
      uGrain: { value: new T.Vector3(0.0019, 1, 0) },
      uNear: { value: 0 },
      uHalo,
      uContrast: { value: initProfile.contrast },
      uBaseIntensity: { value: initProfile.intensity },
      uIntensity: { value: 1.0 },
      uGravityDark: { value: gravityDark ?? initProfile.gravityDark },
      uTempShift: { value: 0.0 },
      uSpotActivity: { value: spotActivity ?? initProfile.spotActivity },
      uSpots: { value: initProfile.spots.map(spot => spot.clone()) },
      uFlareDir: { value: new T.Vector3(0.45, 0.25, 0.85).normalize() },
      uFlareStrength: { value: 0.0 },
      uFlareWave: { value: 0.0 },
      uHotspotDir: { value: new T.Vector3(1, 0, 0) },
      uHotspotStrength: { value: 0.0 },
      uSecondaryDir: { value: new T.Vector3(1, 0, 0) },
      uSecondaryTint: { value: new T.Color(0, 0, 0) },
      uTransmitTint: { value: new T.Color(1, 1, 1) },
      uPoleTint: { value: initProfile.cPoleTint.clone() },
      uEqTint: { value: initProfile.cEqTint.clone() },
      uColorLow: { value: initProfile.cLow.clone() },
      uColorMid: { value: initProfile.cMid.clone() },
      uColorHigh: { value: initProfile.cHigh.clone() },
      uColorPeak: { value: initProfile.cPeak.clone() },
      uColorLimb: { value: initProfile.cLimb.clone() },
      uColorRim: { value: initProfile.cRim.clone() },
      uColorPlage: { value: initProfile.cPlage.clone() },
      uColorFlare: { value: initProfile.cFlare.clone() },
      uFilterMode: { value: 0.0 },
      uLean: { value: !!lean },
      uSun: { value: 0.0 },
      uGlare,
      uVeil,
      uTint: { value: new T.Color(1, 1, 1) },
      uEmber: { value: 0 },
      uTeff: { value: 5772 },
      ...sunMaps
    },
    vertexShader: BODY_VS,
    fragmentShader: BODY_FS
  }));

  const body = new T.Mesh(shared.unitSphere, bodyMat);
  body.name = `${name} Body`;
  body.scale.setScalar(radius);
  body.renderOrder = starOrder;
  root.add(body);

  const uDiffraction = { value: diffraction ?? initProfile.diffraction };
  const uCoronaInt = { value: 1.0 };
  const uCoronaTransmit = { value: new T.Color(1, 1, 1) };

  const coronaMat = track(new T.ShaderMaterial({
    name: `${name} Corona`,
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    forceSinglePass: true,
    uniforms: {
      uField: { value: shared.field },
      uFieldFreq: { value: shared.fieldFreq },
      uTime: sharedTime,
      uEye: sharedEye,
      uFlowSpeed: sharedFlow,
      uNoiseOffset: sharedOffset,
      uOblateXZ: sharedOblXZ,
      uOblateY: sharedOblY,
      uPulseAmp: sharedPulseAmp,
      uPulsePhase: sharedPulsePhase,
      uCoronaScale: { value: initProfile.coronaScale },
      uMeshScale: { value: 1.0 },
      uBaseIntensity: { value: initProfile.coronaIntensity },
      uIntensity: uCoronaInt,
      uDiffraction, // alias so legacy callers setting coronaMat.uniforms.uDiffraction work seamlessly
      uColorInner: { value: initProfile.cCoronaInner.clone() },
      uColorOuter: { value: initProfile.cCoronaOuter.clone() },
      uTransmitTint: uCoronaTransmit,
      uCoronaMode: { value: 0.0 },
      uFadeOut: { value: 0.95 },
      uCmePhase: { value: 0.0 },
      uCmeDir: { value: new T.Vector3(0.86, 0.34, 0.38).normalize() },
      uSunCorona: { value: 0.0 },
      ...sunCorona,
      uLean: { value: !!lean }
    },
    vertexShader: CORONA_VS,
    fragmentShader: CORONA_FS
  }));

  const corona = new T.Mesh(shared.coronaSphere, coronaMat);
  corona.name = `${name} Corona`;
  corona.renderOrder = coronaOrder;
  corona.raycast = () => {};
  body.add(corona);

  const loopsMat = track(new T.ShaderMaterial({
    name: `${name} Magnetic Arcades`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    forceSinglePass: true,
    uniforms: {
      uField: { value: shared.field },
      uFieldFreq: { value: shared.fieldFreq },
      uTime: sharedTime,
      uEye: sharedEye,
      uFlowSpeed: sharedFlow,
      uNoiseOffset: sharedOffset,
      uOblateXZ: sharedOblXZ,
      uOblateY: sharedOblY,
      uBulgeAmp: sharedBulgeAmp,
      uBulgeFreq: sharedBulgeFreq,
      uPulseAmp: sharedPulseAmp,
      uPulsePhase: sharedPulsePhase,
      uPulseNonRad: sharedPulseNonRad,
      uTidalAmp: sharedTidalAmp,
      uTidalDir: sharedTidalDir,
      uCycle: sharedCycle,
      uAnglePerPixel: { value: 0.0009 },
      uLoopIntensity: { value: initProfile.loopIntensity },
      uLoopHeight: { value: initProfile.loopHeight },
      uSpiculeIntensity: { value: initProfile.spiculeIntensity },
      uErupt: { value: 0.0 },
      uIntensity: { value: 1.0 },
      uColorA: { value: initProfile.cLoopA.clone() },
      uColorB: { value: initProfile.cLoopB.clone() },
      uColorHot: { value: initProfile.cLoopHot.clone() },
      uTransmitTint: uCoronaTransmit,
      uLean: { value: !!lean }
    },
    vertexShader: FILAMENT_VS,
    fragmentShader: FILAMENT_FS
  }));

  const loops = new T.Mesh(shared.loops[initProfile.loopSet] || shared.loops.solar, loopsMat);
  loops.name = `${name} Prominences`;
  loops.renderOrder = coronaOrder;
  loops.frustumCulled = false;
  loops.userData.still = true;
  loops.raycast = () => {};
  body.add(loops);

  const glintMat = track(new T.ShaderMaterial({
    name: `${name} Optical Glint`,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    uniforms: {
      uColor: { value: initProfile.cCoronaInner.clone() },
      uCoreColor: { value: initProfile.cHigh.clone() },
      uPointScale: { value: 0.0 },
      uGlare: uGlow,
      uShine: { value: SHINE.full },
      uHalo,
      uLimb,
      uLimbAt,
      uVeil,
      uDiffraction,
      uOuterGlow: { value: initProfile.outerGlow },
      uIntensity: uCoronaInt,
      uTransmitTint: uCoronaTransmit
    },
    vertexShader: GLINT_VS,
    fragmentShader: GLINT_FS
  }));
  const glint = new T.Mesh(shared.glintQuad, glintMat);
  glint.name = `${name} Glint`;
  glint.userData.shine = glintMat.uniforms.uShine;
  let glintSpan = 4.2;
  glint.scale.setScalar(radius * glintSpan);
  glint.renderOrder = coronaOrder;
  glint.raycast = () => {};
  root.add(glint);

  // Some scenes change extinction after updating the orbit, so set the light at the edge of the
  // disc at draw time. The camera-facing halo spans 4.2 stellar radii on each side, 9 while it dazzles.
  // The halo can still be in view when the star has left the frame, so both draws ask for it.
  body.onBeforeRender = glint.onBeforeRender = () => {
    // A star that spins fast is flat, and its outline is an ellipse: where the cone of sight lines that touch it
    // cuts the plane of the halo. The plane is measured in the space of the body, in units of the quad.
    const pulse = 1 + sharedPulseAmp.value * sin(sharedPulsePhase.value);
    const flat = 1 / max(1e-6, sharedOblXZ.value * pulse) ** 2, tall = 1 / max(1e-6, sharedOblY.value * pulse) ** 2;
    const eye = sharedEye.value, m = TMP_MAT.copy(body.matrixWorld).invert().multiply(glint.matrixWorld).elements;
    const gx = flat * (eye.x * m[0] + eye.z * m[2]) + tall * eye.y * m[1], gy = flat * (eye.x * m[4] + eye.z * m[6]) + tall * eye.y * m[5];
    const out = flat * (eye.x * eye.x + eye.z * eye.z) + tall * eye.y * eye.y - 1;
    if (out > 1e-6) {
      const xx = out * (flat * (m[0] * m[0] + m[2] * m[2]) + tall * m[1] * m[1]) - gx * gx;
      const yy = out * (flat * (m[4] * m[4] + m[6] * m[6]) + tall * m[5] * m[5]) - gy * gy;
      const xy = out * (flat * (m[0] * m[4] + m[2] * m[6]) + tall * m[1] * m[5]) - gx * gy, det = xx * yy - xy * xy;
      if (det > 1e-12 * xx * yy && xx > 0) {
        const cx = (xy * gy - yy * gx) / det, cy = (xy * gx - xx * gy) / det;
        const size = 1 + out - gx * cx - gy * cy, half = 0.5 * (xx - yy), spread = sqrt(half * half + xy * xy), mean = 0.5 * (xx + yy);
        // The direction of the short axis. A round outline has none.
        const ax = half > 0 ? half + spread : xy, ay = half > 0 ? xy : spread - half, length = sqrt(ax * ax + ay * ay);
        const none = !(length > 1e-9 * mean);
        uLimb.value.set(size / (mean - spread), size / (mean + spread), none ? 0 : ax / length, none ? 1 : ay / length);
        uLimbAt.value.set(cx, cy);
      }
    }
    bodyMat.uniforms.uLimbGlow.value.copy(uVeil.value).multiply(uCoronaTransmit.value)
      .multiplyScalar(veilingGlare(1) * GLARE * uGlow.value * uCoronaInt.value);
  };

  // Analytic anti-aliased Coronagraph black occulting disc (1.055 R* matte black + 1.00 R* dashed photosphere ring).
  // Rendered AFTER additive corona & loops (depthWrite: false, depthTest: true) so it cleanly masks both front-side
  // coronal glow and front-hemisphere prominence loops while letting foreground planets/spacecraft pass in front!
  const occulterMat = track(new T.ShaderMaterial({
    name: `${name} Coronagraph Occulter`,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.NormalBlending,
    uniforms: { uReach: { value: 1.14 }, uDistance: { value: 0 }, uFrame: { value: new T.Matrix3() },
      uToward: sharedTidalDir, uDepart: { value: new T.Vector3() } },
    vertexShader: OCCULTER_VS,
    fragmentShader: OCCULTER_FS
  }));
  const shape = { rise: 0, frame: occulterMat.uniforms.uFrame.value, distance: 0, reach: 1.14 };
  const occulter = new T.Mesh(shared.glintQuad, occulterMat);
  occulter.name = `${name} Occulter`;
  occulter.renderOrder = coronaOrder + 2;
  occulter.raycast = () => {};
  occulter.visible = false;
  root.add(occulter);

  // Compatibility shim so legacy shell/shellMat references never throw.
  const shell = new T.Group();
  shell.visible = false;
  root.add(shell);
  const shellMat = coronaMat;

  let currentProfile = initProfile;
  let baseRadius = radius;
  let overrides = { oblateXZ, oblateY, gravityDark, spotActivity, diffraction, customSpots };
  let lastProfileOpts = {};
  let sunNear = null;
  let manualCme = false;
  const _toCam = new T.Vector3();
  const _facing = new T.Quaternion();

  function applyFilterColors(profile, opts) {
    const mode = globalStarFilter;
    const isHa = mode === 'halpha';
    const isCor = mode === 'coronagraph';
    const effGiantMix = opts.giantMix ?? profile.giantMix;
    const effRadiative = opts.radiative ?? profile.radiative ?? 0.0;
    const isCoolGiant = !!profile.isCoolGiant || (effGiantMix ?? 0) > 0.45;
    const isWD = profile.archetype === 'white-dwarf';
    const isRadiative = isWD || effRadiative > 0.55;
    const isNoCorona = isWD || isRadiative || isCoolGiant;
    const regime = isWD ? 6 : isCoolGiant ? 4 : isRadiative ? 5 : (profile.isActiveFlare ? 3 : 2);
    const bu = bodyMat.uniforms;
    const cu = coronaMat.uniforms;
    const lu = loopsMat.uniforms;
    const gu = glintMat.uniforms;

    body.visible = !profile.isActiveNucleus;
    gu.uPointScale.value = profile.isActiveNucleus ? 24.0 : 0.0;
    if (profile.isActiveNucleus) {
      gu.uColor.value.copy(profile.cMid);
      gu.uCoreColor.value.copy(profile.cHigh);
      gu.uDiffraction.value = 0;
      gu.uOuterGlow.value = 0;
      glint.visible = true;
      loops.visible = corona.visible = occulter.visible = false;
      return;
    }

    bu.uFilterMode.value = isCor ? 2.0 : isHa ? 1.0 : 0.0;
    bu.uGiantMix.value = effGiantMix;
    bu.uRadiative.value = isHa && !isRadiative ? min(effRadiative, 0.14) : effRadiative;
    bu.uContrast.value = isHa && !isRadiative ? max(profile.contrast, 1.14) : profile.contrast;
    const rawSpot = opts.spotActivity ?? overrides.spotActivity ?? profile.spotActivity;
    bu.uSpotActivity.value = isHa ? rawSpot * 0.62 : rawSpot;

    if (isHa) {
      bu.uColorLow.value.setRGB(0.14, 0.008, 0.008);
      bu.uColorMid.value.setRGB(0.92, 0.085, 0.055);
      bu.uColorHigh.value.setRGB(1.62, 0.24, 0.15);
      bu.uColorPeak.value.setRGB(2.45, 0.72, 0.56);
      bu.uColorLimb.value.setRGB(0.28, 0.025, 0.028);
      bu.uColorRim.value.setRGB(1.65, 0.18, 0.26);
      bu.uColorPlage.value.setRGB(2.65, 0.68, 0.52);
      bu.uColorFlare.value.setRGB(3.6, 1.6, 2.0);
      cu.uCoronaMode.value = 1.0;
      cu.uFadeOut.value = 0.22;
      cu.uCoronaScale.value = profile.coronaScale;
      cu.uMeshScale.value = 1.0;
      cu.uBaseIntensity.value = isCoolGiant ? 0.22 : 0.34;
      cu.uColorInner.value.setRGB(1.05, 0.14, 0.22);
      cu.uColorOuter.value.setRGB(0.42, 0.04, 0.10);
      corona.scale.setScalar(1.0);
      gu.uColor.value.setRGB(0.96, 0.20, 0.26);
      gu.uCoreColor.value.setRGB(1.9, 0.36, 0.28);
      gu.uOuterGlow.value = 0.03;
      uDiffraction.value = 0.0;
    } else if (isCor) {
      // Keep True Color photosphere palette loaded in case star drops below apparentPx < 16 (distant overview)
      bu.uColorLow.value.copy(profile.cLow);
      bu.uColorMid.value.copy(profile.cMid);
      bu.uColorHigh.value.copy(profile.cHigh);
      bu.uColorPeak.value.copy(profile.cPeak);
      bu.uColorLimb.value.copy(profile.cLimb);
      bu.uColorRim.value.setRGB(0.0, 0.0, 0.0);
      cu.uCoronaMode.value = regime;
      cu.uFadeOut.value = 5.0;
      cu.uCoronaScale.value = profile.coronaScale;
      cu.uMeshScale.value = 3.0;
      cu.uBaseIntensity.value = regime === 3 ? 0.96 : regime === 4 ? 0.84 : regime === 5 ? 0.68 : regime === 6 ? 0.08 : 0.86;
      if (regime === 2) {
        // K-corona: Thomson scattering is grey, so it keeps the photospheric tint; F-corona (dust) slightly redder.
        cu.uColorInner.value.setRGB(1.00, 0.97, 0.92);
        cu.uColorOuter.value.setRGB(1.00, 0.90, 0.78);
      } else if (regime === 3) {
        cu.uColorInner.value.setRGB(1.00, 0.84, 0.70);
        cu.uColorOuter.value.setRGB(0.86, 0.48, 0.34);
      } else if (regime === 4) {
        cu.uColorInner.value.setRGB(0.98, 0.46, 0.16);
        cu.uColorOuter.value.setRGB(0.52, 0.12, 0.05);
      } else if (regime === 5) {
        cu.uColorInner.value.setRGB(0.64, 0.84, 1.32);
        cu.uColorOuter.value.setRGB(0.22, 0.42, 0.96);
      } else {
        cu.uColorInner.value.setRGB(0.70, 0.82, 1.0);
        cu.uColorOuter.value.setRGB(0.35, 0.48, 0.72);
      }
      corona.scale.setScalar(3.0);
      gu.uOuterGlow.value = 0.0;
      uDiffraction.value = 0.0;
    } else {
      bu.uColorLow.value.copy(profile.cLow);
      bu.uColorMid.value.copy(profile.cMid);
      bu.uColorHigh.value.copy(profile.cHigh);
      bu.uColorPeak.value.copy(profile.cPeak);
      bu.uColorLimb.value.copy(profile.cLimb);
      bu.uColorRim.value.setRGB(0.0, 0.0, 0.0);
      bu.uColorPlage.value.copy(profile.cPlage);
      bu.uColorFlare.value.copy(profile.cFlare);
      cu.uCoronaMode.value = 0.0;
      cu.uFadeOut.value = 0.95;
      cu.uCoronaScale.value = profile.coronaScale;
      cu.uMeshScale.value = 1.0;
      cu.uBaseIntensity.value = profile.coronaIntensity;
      cu.uColorInner.value.copy(profile.cCoronaInner);
      cu.uColorOuter.value.copy(profile.cCoronaOuter);
      corona.scale.setScalar(1.0);
      gu.uColor.value.copy(profile.cCoronaInner);
      gu.uCoreColor.value.copy(profile.cHigh);
      gu.uOuterGlow.value = opts.outerGlow ?? profile.outerGlow;
      uDiffraction.value = opts.diffraction ?? overrides.diffraction ?? profile.diffraction;
    }

    const targetGeo = shared.loops[profile.loopSet] || shared.loops.solar;
    if (loops.geometry !== targetGeo) loops.geometry = targetGeo;
    const haLoop = isNoCorona ? 0.0 : (opts.halphaLoopIntensity ?? profile.halphaLoopIntensity ?? 0.0);
    const haSpic = isNoCorona ? 0.0 : (opts.halphaSpiculeIntensity ?? profile.halphaSpiculeIntensity ?? 0.0);
    lu.uLoopIntensity.value = isHa ? haLoop : isCor ? haLoop * (regime === 2 ? 1.3 : 1.0) : 0.0;
    lu.uLoopHeight.value = (opts.loopHeight ?? profile.loopHeight) * (isCor ? 1.06 : 1.0);
    lu.uSpiculeIntensity.value = isHa ? haSpic : 0.0;
    lu.uColorA.value.setRGB(1.25, 0.10, 0.20);
    lu.uColorB.value.setRGB(2.8, 0.34, 0.56);
    lu.uColorHot.value.setRGB(3.8, 1.55, 1.95);
    loops.visible = (isHa || isCor) && (lu.uLoopIntensity.value > 0.002 || lu.uSpiculeIntensity.value > 0.002);
    glint.visible = !isCor && (gu.uOuterGlow.value > 0.002 || uDiffraction.value > 0.002);
  }

  function applyProfile(profile, opts = {}) {
    currentProfile = profile;
    lastProfileOpts = opts || {};
    sunNear = null;
    bodyMat.uniforms.uSun.value = 0.0;
    coronaMat.uniforms.uSunCorona.value = 0.0;
    uGlare.value = uGlow.value = uHalo.value = 0;
    manualCme = false;
    const bu = bodyMat.uniforms;
    const lu = loopsMat.uniforms;

    sharedFlow.value = profile.flowSpeed;
    sharedOffset.value.copy(profile.noiseOffset);
    sharedOblXZ.value = opts.oblateXZ ?? overrides.oblateXZ ?? profile.oblateXZ;
    sharedOblY.value = opts.oblateY ?? overrides.oblateY ?? profile.oblateY;
    sharedBulgeAmp.value = opts.bulgeAmp ?? profile.bulgeAmp;
    sharedBulgeFreq.value = opts.bulgeFreq ?? profile.bulgeFreq;
    sharedPulseAmp.value = opts.pulseAmp ?? 0.0;
    sharedPulseNonRad.value = opts.pulseNonRad ?? 0.0;
    sharedTidalAmp.value = opts.tidalAmp ?? 0.0;

    bu.uGranuleScale.value = profile.granuleScale;
    const grain = profile.surface.model.grain;
    bu.uGrain.value.set(grain.share, grain.strength, grain.soft);
    bu.uLimbCurve.value = profile.surface.model.limbCurve;
    bu.uBaseIntensity.value = profile.intensity;
    bu.uIntensity.value = 1.0;
    bu.uGravityDark.value = opts.gravityDark ?? overrides.gravityDark ?? profile.gravityDark;
    bu.uTempShift.value = 0.0;
    if (opts.teff) setTemperature(opts.teff);
    else setTemperature(profile.physics.teff ?? 5772, profile.physics.bpRp);
    for (let i = 0; i < 12; i++) bu.uSpots.value[i].copy(profile.spots[i]);
    bu.uFlareStrength.value = 0.0;
    bu.uFlareWave.value = 0.0;
    bu.uHotspotStrength.value = 0.0;
    bu.uTransmitTint.value.setRGB(1, 1, 1);
    bu.uPoleTint.value.copy(profile.cPoleTint);
    bu.uEqTint.value.copy(profile.cEqTint);
    uCoronaInt.value = 1.0;
    uCoronaTransmit.value.setRGB(1, 1, 1);
    lu.uErupt.value = 0.0;
    lu.uIntensity.value = 1.0;
    coronaMat.uniforms.uCmePhase.value = 0.0;

    applyFilterColors(profile, lastProfileOpts);
    return profile;
  }

  /** The temperature sets the contrast of the pattern, the colour comes from spectra of real stars. */
  function setTemperature(kelvin, bpRp = colourAt(kelvin)) {
    bodyMat.uniforms.uTeff.value = kelvin;
    const tint = starTint(bpRp, currentProfile.colourFamily);
    bodyMat.uniforms.uTint.value.setRGB(...tint);
    // The filmic curve pales bright colours. A slightly deeper veil lets the glow keep the star's colour.
    // The dark lanes take light from the disc of a deep red giant. Its glow gives that light back.
    const glow = 1 + 0.25 * (lastProfileOpts.giantMix ?? currentProfile.giantMix ?? 0) * (1 - smoothstep(0.25, 0.8, tint[2]));
    uVeil.value.setRGB(...tint.map(v => glow * v ** 1.45));
  }

  function applyCase(rc, opts = {}) {
    const prof = classifyStarProfile(rc, {
      ...opts,
      customSpots: opts.customSpots ?? overrides.customSpots
    });
    return applyProfile(prof, opts);
  }

  function setBpRp(newBpRp, opts = {}) {
    const prof = classifyStarProfile(
      opts.rc || { id: String(opts.seed ?? seed), bp_rp: newBpRp, abs_g: opts.absG ?? absG },
      {
        bpRpOverride: newBpRp,
        absGOverride: opts.absG !== undefined ? opts.absG : (opts.rc ? undefined : absG),
        forceArchetype: opts.archetype ?? archetype,
        customSpots: overrides.customSpots
      }
    );
    return applyProfile(prof, opts);
  }

  function setRadius(r) {
    baseRadius = r;
    body.scale.setScalar(r);
    glint.scale.setScalar(r * glintSpan);
  }

  function setRenderOrder(bodyOrd, coronaOrd = bodyOrd + 1) {
    body.renderOrder = bodyOrd;
    corona.renderOrder = coronaOrd;
    loops.renderOrder = coronaOrd;
    glint.renderOrder = coronaOrd;
    occulter.renderOrder = coronaOrd + 2;
  }

  function setPulsation(amp, phase, { nonRadial = 0, tempShift = 0 } = {}) {
    sharedPulseAmp.value = amp;
    sharedPulsePhase.value = phase;
    sharedPulseNonRad.value = nonRadial;
    bodyMat.uniforms.uTempShift.value = tempShift;
  }

  function setTidalWorldDir(amp, worldDir) {
    sharedTidalAmp.value = amp;
    if (amp > 0.0005 && worldDir) {
      inverseStarBody(body, TMP_Q);
      sharedTidalDir.value.copy(worldDir).applyQuaternion(TMP_Q).normalize();
    }
  }

  /** Distance from the centre to the drawn surface along a world direction, with the pulsation of this moment and the highest swell of its cells. */
  function surfaceRadius(worldDir) {
    inverseStarBody(body, TMP_Q);
    const beat = sharedPulseAmp.value > 0.0005 ? sharedPulseAmp.value * sin(sharedPulsePhase.value) + sharedPulseNonRad.value : 0;
    const swell = (1 + sharedBulgeAmp.value) * (1 + beat);
    const local = radiusAlong(TMP_V.copy(worldDir).applyQuaternion(TMP_Q)) * swell;
    return local * body.getWorldScale(TMP_V).x;
  }
  // The same in units of the body, along a direction in its frame. Uses up the vector.
  function radiusAlong(n) {
    const wide = sharedOblXZ.value, tall = sharedOblY.value, tide = sharedTidalAmp.value;
    n.set(n.x / wide, n.y / tall, n.z / wide).normalize();
    // The same teardrop as in deformStar().
    const cd = tide > 0.0005 ? n.dot(sharedTidalDir.value) : 0, toward = max(cd, 0), away = max(-cd, 0);
    const r = tide > 0.0005 ? 1 + tide * (toward ** 3.6 * 0.82 + toward ** 1.8 * 0.18 + away ** 2.2 * 0.28 - (1 - cd * cd) * 0.14) : 1;
    return n.set(n.x * wide * r, n.y * tall * r, n.z * wide * r).length();
  }

  function setHotspotWorldDir(strength, worldDir) {
    bodyMat.uniforms.uHotspotStrength.value = strength;
    if (strength > 0.005 && worldDir) {
      inverseStarBody(body, TMP_Q);
      bodyMat.uniforms.uHotspotDir.value.copy(worldDir).applyQuaternion(TMP_Q).normalize();
    }
  }

  function setFlare(strength, { wave = 0, dir = null, erupt = null } = {}) {
    bodyMat.uniforms.uFlareStrength.value = strength;
    bodyMat.uniforms.uFlareWave.value = wave;
    if (dir) bodyMat.uniforms.uFlareDir.value.copy(dir).normalize();
    if (erupt !== null) loopsMat.uniforms.uErupt.value = erupt;
  }

  function setErupt(val) {
    loopsMat.uniforms.uErupt.value = val;
  }

  function setCmePhase(phase, dir = null) {
    manualCme = true;
    coronaMat.uniforms.uCmePhase.value = clamp(phase, 0, 1);
    if (dir) coronaMat.uniforms.uCmeDir.value.copy(dir).normalize();
  }

  function update(time, camera, height = 1080) {
    sharedTime.value = time;
    // Oscillators are evaluated once per displayed star, with no accumulated frame state.
    const cycle = time * sharedFlow.value;
    sharedCycle.value.set(sin(cycle * 0.91), cos(cycle * 0.91), sin(cycle * 0.29), cos(cycle * 0.29));
    const isCor = globalStarFilter === 'coronagraph';
    const isTrue = globalStarFilter === 'true';
    let camDistLocal = 10.0;
    let projX = 0, projY = 2.8;
    let covers = false;
    if (camera) {
      refreshStarFrame(root, body, camera);
      camDistLocal = starEye(sharedEye.value, body, camera);
      projX = camera.projectionMatrix?.elements?.[0] || 0;
      projY = camera.projectionMatrix?.elements?.[5] || 2.8;
      loopsMat.uniforms.uAnglePerPixel.value = 2.15 / (camera.isOrthographicCamera
        ? starPixels(body, camera, camDistLocal, height) * camDistLocal : max(1, height) * projY);
      faceEye(root, camera, _facing, _toCam);
      glint.quaternion.copy(_facing);
      if (isCor && !currentProfile.isActiveNucleus) {
        // The disc covers the star as deformStar() draws it, up to the slow lobes of a giant.
        const pulse = sharedPulseAmp.value > 0.0005, phase = sharedPulsePhase.value;
        const swell = 1 + (pulse ? sharedPulseAmp.value * sin(phase) : 0);
        const waves = pulse && sharedPulseNonRad.value > 0.001 ? sharedPulseNonRad.value / swell : 0;
        const depart = occulterMat.uniforms.uDepart.value;
        depart.set(sharedTidalAmp.value > 0.0005 ? sharedTidalAmp.value / swell : 0, waves * sin(phase * 1.5), waves * cos(phase * 2));
        shape.rise = depart.x + 1.5 * waves;
        // The star at the height of its pulsation, so that the disc does not come and go with it.
        const peak = 1 + (pulse ? sharedPulseAmp.value + 1.5 * sharedPulseNonRad.value : 0) + (sharedTidalAmp.value > 0.0005 ? sharedTidalAmp.value : 0);
        // Closer in, the eye would stand too close to the edge for a disc.
        if (camDistLocal > 1.35 * peak * max(sharedOblXZ.value, sharedOblY.value)) {
          covers = coverStar(occulter, root, body, camera, sharedOblXZ.value * swell, sharedOblY.value * swell, 1.14, shape)
            && starOutline(body, camera, sharedOblXZ.value * peak, sharedOblY.value * peak, height) >= 16;
          occulterMat.uniforms.uReach.value = shape.reach;
          occulterMat.uniforms.uDistance.value = shape.distance;
        }
      }
    }
    const apparentPx = starPixels(body, camera, camDistLocal, height);
    const vis = uCoronaInt.value > 0.002 && bodyMat.uniforms.uIntensity.value > 0.002;
    if (currentProfile.isActiveNucleus) {
      glintMat.uniforms.uPointScale.value = clamp(apparentPx * 0.34, 3.0, 640.0);
      glint.visible = vis;
      return;
    }
    // Like a camera or an eye that adapts: the star dazzles from afar, and the exposure
    // drops on approach until the surface shows its structure. What counts is how much of
    // the shorter side of the picture the star fills, so that it blazes on a phone as well.
    const isSun = bodyMat.uniforms.uSun.value > 0.5;
    // Hot stars and deep red giants keep part of their glare. A pale giant would burn out to white.
    const skin = bodyMat.uniforms;
    skin.uEmber.value = skin.uGiantMix.value * (1 - smoothstep(0.25, 0.8, skin.uTint.value.b));
    uGlare.value = isTrue ? 1 - (isSun ? 0.985 : 0.8 - 0.2 * max(skin.uRadiative.value, skin.uEmber.value)) * smoothstep(isSun ? 0.5 : 0.35, isSun ? 1.2 : 0.95, max(projX, projY) / max(0.5, camDistLocal)) : 0;
    const maxRadius = max(sharedOblXZ.value, sharedOblY.value) *
      (1 + sharedBulgeAmp.value + sharedPulseAmp.value * sin(sharedPulsePhase.value) + sharedTidalAmp.value);
    // A star drawn out by its companion is far narrower at its flanks than at its tip.
    // The last radii above the surface: finer cells appear, and the exposure drops as far as it does for the Sun.
    const tideGap = camera && sharedTidalAmp.value > 0.0005 ? 0.75 * (camDistLocal - radiusAlong(TMP_V.copy(sharedEye.value))) : 0;
    const gap = max(0.05, camDistLocal - maxRadius, tideGap);
    skin.uNear.value = !api.closeUp || camera?.isOrthographicCamera ? 0 : 1 - smoothstep(0.35, isSun ? 0.9 : 1.35, gap);
    if (!isSun) uGlare.value *= 1 - 0.85 * skin.uNear.value;
    // The glow above the curved edge keeps some of its strength.
    const giant = skin.uGiantMix.value > 0.45;
    const white = isSun ? 1 : giant ? 0 : (1 - skin.uRadiative.value) * smoothstep(0.45, 0.8, skin.uTint.value.b);
    uHalo.value = isTrue ? white * skin.uNear.value : 0;
    uGlow.value = isTrue ? max(uGlare.value, (giant ? 0.22 : 0.34 + (HALO - 0.34) * white) * skin.uNear.value) : 0;
    const span = uGlow.value > 0 ? 9 : 4.2;
    if (span !== glintSpan) glint.scale.setScalar(baseRadius * (glintSpan = span));
    skin.uDetailPx.value = camera?.isOrthographicCamera ? apparentPx : max(1, height) * projY / gap;
    const showOcc = isCor && vis && covers;
    occulter.visible = showOcc;
    // Each drawn Sun wants its images. A visit that gave up a failed request finds it renewed here.
    if (isSun && vis) {
      wantSunMaps();
      if (showOcc) wantSunCorona();
    }
    // The card and the credit name only what this view shows.
    if (camera && vis && coronaMat.uniforms.uSunCorona.value > 0.5)
      viewSunCorona(showOcc, Math.hypot(sharedEye.value.x, sharedEye.value.z) / max(camDistLocal, 1e-6));
    if (bodyMat.uniforms.uFilterMode) {
      bodyMat.uniforms.uFilterMode.value = showOcc ? 2.0 : (globalStarFilter === 'halpha' ? 1.0 : 0.0);
    }
    if (isCor && !manualCme) {
      const reg = coronaMat.uniforms.uCoronaMode.value;
      if (reg >= 1.5 && reg < 3.5) {
        // Gentle periodic Three-Part CME on quiet Sun/FGK (~26 s cycle), faster on active flare M dwarfs (~13 s).
        const rate = reg >= 2.5 ? 0.077 : 0.038;
        const cyc = (time * rate) % 1.0;
        coronaMat.uniforms.uCmePhase.value = cyc < 0.42 ? cyc / 0.42 : 0.0;
      } else {
        coronaMat.uniforms.uCmePhase.value = 0.0;
      }
    }
    // Visible light hides a corona behind the glare of the star. The narrowband view draws it, and the coronagraph
    // only while its disc covers the star.
    corona.visible = vis && !isTrue && (!isCor || showOcc) && coronaMat.uniforms.uBaseIntensity.value > 0.002;
    loops.visible = !isTrue && (!isCor || showOcc) && vis && (loopsMat.uniforms.uLoopIntensity.value > 0.002 || loopsMat.uniforms.uSpiculeIntensity.value > 0.002);
    loopsMat.uniforms.uIntensity.value = isTrue ? 0.0 : uCoronaInt.value;
    glint.visible = !showOcc && vis && (uGlow.value > 0 || glintMat.uniforms.uOuterGlow.value > 0.002 || uDiffraction.value > 0.002);
  }

  const api = {
    closeUp: true, // false keeps the picture from afar at every distance
    root,
    body,
    corona,
    loops,
    glint,
    shell,
    bodyMat,
    coronaMat,
    loopsMat,
    glintMat,
    shellMat,
    get profile() { return currentProfile; },
    get baseRadius() { return baseRadius; },
    applyProfile,
    applyCase,
    setTemperature,
    setBpRp,
    setRadius,
    setRenderOrder,
    setPulsation,
    setTidalWorldDir,
    setHotspotWorldDir,
    surfaceRadius,
    /** Cells close to the surface from a published temperature and radius in solar radii. */
    setGrain(kelvin, solarRadii) {
      const { share, strength, soft } = closeGrain(kelvin, solarRadii);
      bodyMat.uniforms.uGrain.value.set(share, strength, soft);
    },
    setFlare,
    setErupt,
    setCmePhase,
    setOverrides(next) { overrides = { ...overrides, ...next }; },
    _setSunNear(n) { sunNear = n; },
    _useLoopSet(name) { const g = shared.loops[name]; if (g && loops.geometry !== g) loops.geometry = g; },
    refreshFilter() {
      if (sunNear !== null) applyCanonicalSun(api, { near: sunNear });
      else if (currentProfile) applyFilterColors(currentProfile, lastProfileOpts);
    },
    update
  };
  applyProfile(initProfile);
  liveStarAssets.add(api);
  if (track) track({ dispose: () => liveStarAssets.delete(api) });
  return api;
}

// ---------------------------------------------------------------------------
// 5. Reusable Phenomenon Props (Mass-Transfer Stream, Shock Shell, Ringed Body)
// ---------------------------------------------------------------------------

/** Curved ballistic L1 plasma mass-transfer stream ribbon for semi-detached Algol binaries. */
export function makeMassTransferStream(lean, track) {
  const shared = getSharedStarResources(lean);
  if (track) track({ dispose: () => shared.release() });
  const segs = lean ? 36 : 64;
  const verts = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    uvs[i * 4] = t; uvs[i * 4 + 1] = -1;
    uvs[i * 4 + 2] = t; uvs[i * 4 + 3] = 1;
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = track(new T.BufferGeometry());
  const posAttr = new T.BufferAttribute(verts, 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  geo.setIndex(idx);

  const mat = track(new T.ShaderMaterial({
    name: 'L1 Mass Transfer Stream',
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uField: { value: shared.field },
      uTime: { value: 0 },
      uOpacity: { value: 0.85 },
      uColDonor: { value: new T.Color(1.4, 0.55, 0.16) },
      uColImpact: { value: new T.Color(1.4, 2.3, 4.4) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform highp sampler3D uField;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColDonor;
      uniform vec3 uColImpact;
      varying vec2 vUv;
      void main() {
        float t = vUv.x;
        float q = vUv.y;
        float core = exp(-q * q * 9.0);
        vec4 n = texture(uField, vec3(t * 2.4 - uTime * 0.52, q * 0.55, uTime * 0.08));
        vec4 n2 = texture(uField, vec3(t * 6.2 - uTime * 0.95, q * 1.1 + n.r * 0.25, uTime * 0.14));
        float fil = smoothstep(0.24, 0.78, n.g * 0.58 + n2.b * 0.42);
        float ends = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
        float accel = mix(0.62, 1.45, t * t);
        float e = core * (0.28 + 1.35 * fil) * ends * accel * uOpacity;
        vec3 col = mix(uColDonor, uColImpact, smoothstep(0.32, 0.96, t)) * e;
        float approach = (t - 0.94) / 0.08;
        col += uColImpact * exp(-approach * approach) * core * uOpacity * 1.6;
        gl_FragColor = vec4(min(col, vec3(10.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));

  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'L1 Mass Transfer Stream';
  mesh.frustumCulled = false;
  mesh.userData.still = true;
  mesh.renderOrder = 4;

  const p0 = new T.Vector3(), p1 = new T.Vector3(), p2 = new T.Vector3();
  const pt = new T.Vector3(), ptNext = new T.Vector3(), tan = new T.Vector3();
  const side = new T.Vector3(), toCam = new T.Vector3(), camLocal = new T.Vector3();
  const invMat = new T.Matrix4(), perp = new T.Vector3();

  function update(donorPos, donorR, accPos, accR, time, camera, width = 0.16, curveMul = 0.19) {
    mat.uniforms.uTime.value = time;
    TMP_V.subVectors(accPos, donorPos);
    const sep = max(0.01, TMP_V.length());
    TMP_V.divideScalar(sep);
    perp.set(-TMP_V.z, 0, TMP_V.x).normalize();

    // Start at donor L1 nose, curve sideways via Coriolis deflection, strike accretor's leading limb.
    p0.copy(donorPos).addScaledVector(TMP_V, donorR * 0.92);
    p1.copy(donorPos).lerp(accPos, 0.54).addScaledVector(perp, sep * curveMul).addScaledVector(WORLD_UP, curveMul > 0.01 ? 0.05 : 0.0);
    p2.copy(accPos).addScaledVector(TMP_V, -accR * 0.88).addScaledVector(perp, accR * curveMul * 2.1);

    if (camera && mesh.parent) {
      mesh.parent.updateWorldMatrix(true, false);
      invMat.copy(mesh.parent.matrixWorld).invert();
      camLocal.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(invMat);
    } else {
      camLocal.set(0, 1, 9);
    }

    const evalBez = (t, out) => {
      const it = 1 - t;
      out.set(
        it * it * p0.x + 2 * it * t * p1.x + t * t * p2.x,
        it * it * p0.y + 2 * it * t * p1.y + t * t * p2.y,
        it * it * p0.z + 2 * it * t * p1.z + t * t * p2.z
      );
    };

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      evalBez(t, pt);
      evalBez(min(1, t + 0.015), ptNext);
      tan.subVectors(ptNext, pt).normalize();
      toCam.subVectors(camLocal, pt).normalize();
      side.crossVectors(tan, toCam);
      if (side.lengthSq() < 1e-5) side.copy(WORLD_UP);
      else side.normalize();
      const w = width * (0.42 + 0.72 * sin(t * PI) + 0.35 * (1 - t));
      const k = i * 6;
      verts[k] = pt.x - side.x * w; verts[k + 1] = pt.y - side.y * w; verts[k + 2] = pt.z - side.z * w;
      verts[k + 3] = pt.x + side.x * w; verts[k + 4] = pt.y + side.y * w; verts[k + 5] = pt.z + side.z * w;
    }
    posAttr.needsUpdate = true;
    // The curve stays between its three points, and the ribbon is less than 1.2 widths wide on each side.
    geo.boundingSphere ??= new T.Sphere();
    geo.boundingSphere.set(p1, max(p1.distanceTo(p0), p1.distanceTo(p2)) + 1.2 * width);
    return p2;
  }

  return { mesh, mat, update };
}

/** Expanding delicate turbulent gaseous shock mist (BackSide, heavily shredded - zero soap-bubble edge!). */
export function makeShockShell(lean, track) {
  const shared = getSharedStarResources(lean);
  if (track) track({ dispose: () => shared.release() });
  const geo = track(new T.SphereGeometry(1, lean ? 36 : 64, lean ? 24 : 40));
  const mat = track(new T.ShaderMaterial({
    name: 'Atmospheric Shock Shell',
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uField: { value: shared.field },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColor: { value: new T.Color(1.2, 0.85, 0.55) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform highp sampler3D uField;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vDir;
      void main() {
        if (uOpacity < 0.002) discard;
        float ndv = clamp(dot(-normalize(vN), normalize(vV)), 0.0, 1.0);
        // Wide silky fade at both outer limb (zero bubble circle!) and dead center.
        float shell = smoothstep(0.06, 0.62, ndv) * pow(1.0 - ndv, 2.2);
        vec4 n1 = texture(uField, vDir * 1.45 + vec3(uTime * 0.04, -uTime * 0.03, 0.2));
        vec4 n2 = texture(uField, vDir.yzx * 3.8 + (n1.rgb - 0.5) * 0.65 - vec3(0.0, uTime * 0.06, 0.0));
        float asym = 0.25 + 0.95 * smoothstep(-0.2, 0.85, dot(vDir, normalize(vec3(0.76, 0.44, 0.18))));
        float wisp = pow(smoothstep(0.30, 0.78, n1.g * 0.55 + n2.b * 0.45), 2.3) * asym;
        vec3 col = uColor * shell * wisp * uOpacity * 1.35;
        if (dot(col, col) < 1e-6) discard;
        gl_FragColor = vec4(min(col, vec3(4.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const mesh = new T.Mesh(geo, mat);
  mesh.renderOrder = 5;
  mesh.raycast = () => {};
  return { mesh, mat };
}

// World-space lighting for a spherical companion and a co-centred ring in the XZ plane.
// The stellar disc has finite angular size. Both passes use the same gap and opacity law.
const RING_LIGHT = /* glsl */ `
uniform vec3 uStarPos;
uniform vec3 uStarCol;
uniform float uStarRadius;
uniform float uBodyRadius;
uniform float uRIn;
uniform float uROut;
uniform float uSeed;
uniform float uOpacity;
varying vec3 vWP;
varying vec3 vCentre;
varying vec3 vPole;

float ringGap(float x, float width, float footprint) {
  // Fade fine gaps towards their local average as the footprint widens.
  float w = width + footprint;
  return 1.0 - (width / w) * (1.0 - smoothstep(0.5 * w, w, abs(x)));
}
float ringDepth(float distanceFromAxis, float blur) {
  float span = max(0.001, uROut - uRIn);
  float r = (distanceFromAxis - uRIn) / span;
  float w = max(0.0001, blur / span);
  vec3 keep = exp2(-vec3(305.0, 2010.0, 8350.0) * w * w);
  float bands = 0.53 + 0.23 * keep.x * sin(r * 46.0 + uSeed)
                     + 0.16 * keep.y * cos(r * 118.0 - 2.1 * uSeed)
                     + 0.08 * keep.z * sin(r * 240.0);
  float gaps = ringGap(r - 0.31, 0.048, w) * ringGap(r - 0.62, 0.042, w) * ringGap(r - 0.81, 0.028, w);
  float edges = smoothstep(-w, 0.06 + w, r) * (1.0 - smoothstep(0.86 - w, 1.0 + w, r));
  return max(0.0, bands * gaps * edges * 1.24);
}
`;

export function makeRingedCompanion({ bodyRadius = 0.22, ringInner = 0.36, ringOuter = 1.65, lean = false, track } = {}) {
  const group = new T.Group();
  group.name = 'Ringed Companion';
  const lighting = {
    uStarPos: { value: new T.Vector3() },
    uStarRadius: { value: 1 },
    uBodyRadius: { value: bodyRadius },
    uRIn: { value: ringInner },
    uROut: { value: ringOuter },
    uSeed: { value: 1.7 },
    uStarCol: { value: new T.Color(1.0, 0.68, 0.38) },
    uOpacity: { value: 0.92 }
  };
  const bodyGeo = track(new T.SphereGeometry(bodyRadius, lean ? 28 : 48, lean ? 20 : 32));
  const bodyMat = track(new T.ShaderMaterial({
    name: 'Ringed Companion Body',
    uniforms: { ...lighting },
    vertexShader: /* glsl */ `
      varying vec3 vWP;
      varying vec3 vCentre;
      varying vec3 vPole;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        vCentre = modelMatrix[3].xyz;
        vPole = modelMatrix[1].xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ RING_LIGHT + `
      void main() {
        float scale = max(0.0001, length(vPole));
        vec3 pole = vPole / scale;
        vec3 pos = (vWP - vCentre) / scale;
        vec3 n = normalize(pos);
        vec3 viewDir = normalize(cameraPosition - vWP);
        vec3 star = uStarPos - vWP;
        float dist = max(0.0001, length(star));
        vec3 dir = star / dist;
        float radius = clamp(uStarRadius / dist, 0.001, 0.95);
        float incidence = dot(n, dir);
        float day = max(0.0, incidence) + 0.24 * radius * (1.0 - smoothstep(0.0, radius, abs(incidence)));
        float cosRay = dot(pole, dir);
        float t = -dot(pos, pole) * cosRay / max(1e-8, cosRay * cosRay);
        float r = length(pos + t * dir);
        float spread = abs(t) * radius / max(0.08, abs(cosRay));
        float tau = ringDepth(r, max(fwidth(r), spread));
        float forward = step(0.0, t) * step(t * scale, dist);
        float blocked = forward * uOpacity * (1.0 - exp(-tau / max(0.07, abs(cosRay)))) *
                        (uROut - uRIn) / (uROut - uRIn + spread);
        float rim = pow(1.0 - clamp(dot(viewDir, n), 0.0, 1.0), 5.0);
        float flux = min(1.55, 10.0 * radius * radius);
        vec3 reflected = vec3(0.24, 0.19, 0.15) * day;
        vec3 limb = vec3(0.40, 0.35, 0.30) * rim * smoothstep(-radius, 0.40, incidence);
        vec3 col = vec3(0.0012, 0.0016, 0.0024) + (reflected + limb) * uStarCol * flux * (1.0 - blocked);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const body = new T.Mesh(bodyGeo, bodyMat);
  body.renderOrder = 6;
  group.add(body);

  const ringGeo = track(new T.RingGeometry(ringInner, ringOuter, lean ? 96 : 160, 1));
  const ringMat = track(new T.ShaderMaterial({
    name: 'Companion Multi-Gap Rings',
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: { ...lighting },
    vertexShader: /* glsl */ `
      varying vec3 vWP;
      varying vec3 vCentre;
      varying vec3 vPole;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        vCentre = modelMatrix[3].xyz;
        vPole = modelMatrix[2].xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ RING_LIGHT + `
      void main() {
        float scale = max(0.0001, length(vPole));
        vec3 pole = vPole / scale;
        vec3 pos = (vWP - vCentre) / scale;
        vec3 viewDir = normalize(cameraPosition - vWP);
        vec3 star = uStarPos - vWP;
        float dist = max(length(star), 0.0001);
        vec3 dir = star / dist;
        float radius = clamp(uStarRadius / dist, 0.001, 0.95);
        float r = length(pos);
        float tau = ringDepth(r, fwidth(r));
        float incidence = dot(dir, pole);
        float view = dot(viewDir, pole);
        float alpha = uOpacity * (1.0 - exp(-tau / max(0.06, abs(view))));
        // The companion intercepts the bundle of rays towards the extended star.
        float t = clamp(-dot(pos, dir), 0.0, dist / scale);
        float miss = length(pos + t * dir);
        float spread = max(0.001, t * radius);
        float covered = 1.0 - smoothstep(-spread, spread, miss - uBodyRadius);
        float shadow = covered * min(1.0, uBodyRadius * uBodyRadius / (spread * spread));
        float light = clamp(abs(incidence) + 0.30 * radius, 0.03, 1.0);
        float scatter = 0.16 + 0.84 * smoothstep(-0.02, 0.03, incidence * view);
        float forward = pow(max(0.0, -dot(dir, viewDir)), 12.0) * exp(-tau * 2.2);
        float flux = min(1.65, 10.0 * radius * radius) * (1.0 - shadow);
        vec3 col = vec3(0.003, 0.003, 0.004) + uStarCol * flux * (0.44 * scatter * light + 0.12 * forward);
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const rings = new T.Mesh(ringGeo, ringMat);
  rings.rotation.x = PI * 0.5;
  rings.renderOrder = 6;
  group.add(rings);

  function setLight(starBody) {
    starBody.updateWorldMatrix(true, false);
    lighting.uStarPos.value.setFromMatrixPosition(starBody.matrixWorld);
    lighting.uStarRadius.value = starBody.matrixWorld.getMaxScaleOnAxis();
  }

  return { group, body, rings, bodyMat, ringMat, setLight };
}
