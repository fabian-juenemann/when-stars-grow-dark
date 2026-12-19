// Act 2A: Photorealistic Solar System fly-through (Salt 2.0).
// Calm, strictly outer-to-inner inward glide stopping at Earth while keeping the
// blazing Sun continuously anchored ahead at (0, 0, 0):
// Neptune (30.1 AU) -> Uranus (19.2 AU) -> Saturn (9.5 AU) -> Jupiter (5.2 AU)
// -> Asteroid Belt (2.7 AU) -> Mars (1.5 AU) -> Earth & Moon (1.0 AU),
// with Venus & Mercury faintly visible closer to the Sun ahead.

import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { Giant } from '/saltkit/engine/giant.js';
import { DeepField } from '/saltkit/engine/deep-field.js';
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { bakeVertexColor } from '/saltkit/engine/static-surface.js';
import { clamp, lerp, random, smooth } from '/saltkit/engine/math.js';
import { makeStarAsset, applyCanonicalSun, getGlobalStarFilter } from './star-assets.js';
import { makePlumeSystem, makePlanetExtras, makeComet67P, uvToSphereNormal } from './scene-solar-fx.js';
import { KM_PER_AU, PALETTE, SITE } from './config.js';

export const SOLAR_WAYPOINTS = [
  { key: 'neptune', label: 'NEPTUNE',       title: 'Neptune',       au: '30.1 AU', color: '#6ca0ff', uPeak: 0.340 },
  { key: 'uranus',  label: 'URANUS',        title: 'Uranus',        au: '19.2 AU', color: '#9ee4ec', uPeak: 0.422 },
  { key: 'saturn',  label: 'SATURN',        title: 'Saturn',        au: '9.5 AU',  color: '#e8c47a', uPeak: 0.505 },
  { key: 'jupiter', label: 'JUPITER',       title: 'Jupiter',       au: '5.2 AU',  color: '#e2a87c', uPeak: 0.582 },
  { key: 'belt',    label: 'ASTEROID BELT', title: 'Asteroid Belt', au: '2.7 AU',  color: '#b4bcc8', uPeak: 0.652 },
  { key: 'mars',    label: 'MARS',          title: 'Mars',          au: '1.5 AU',  color: '#de7f58', uPeak: 0.728 },
  { key: 'earth',   label: 'EARTH & MOON',  title: 'Earth & Moon',  au: '1.0 AU',  color: '#8ec8f6', uPeak: 0.825 }
];

// Semi-linear astronomical distance law (r = 36 + 115 * AU^0.88 from Sun at z = -205) so the vast
// empty voids between Jupiter (5.2 AU), Saturn (9.5 AU), Uranus (19.2 AU), Neptune (30.1 AU),
// and Pluto (39.5 AU) are immediately palpable during high-speed cruise and Free Flight.
// Planet radii are logarithmically compressed for legibility while preserving true physical order:
// Sun (16.5) > Jupiter (12.0) > Saturn (10.0) > Uranus (5.4) > Neptune (5.2)
// > Earth (1.65) > Venus (1.56) > Mars (0.88) > Mercury (0.64) > Pluto (0.56) > Moon (0.45).
export const SUN_POS = new T.Vector3(0.0, 0.0, -205.0);
const SUN_RADIUS = 19.5; // Compressed (true 109.1x Earth = 141.8 units would swallow Mercury & Venus)
const AU_OFFSET = 36.0;
const AU_SCALE = 115.0;
const AU_EXP = 0.88;
const AU_R05 = AU_OFFSET + AU_SCALE * Math.pow(0.05, AU_EXP);

export function auToRadius(au) {
  const a = Math.max(0, Number(au) || 0);
  if (a < 0.05) return SUN_RADIUS + (AU_R05 - SUN_RADIUS) * (a / 0.05);
  return AU_OFFSET + AU_SCALE * Math.pow(a, AU_EXP);
}

export function radiusToAu(r) {
  const d = Math.max(0, Number(r) || 0);
  if (d <= SUN_RADIUS) return 0.00465 * (d / SUN_RADIUS);
  if (d < AU_R05) return 0.00465 + (0.05 - 0.00465) * ((d - SUN_RADIUS) / (AU_R05 - SUN_RADIUS));
  return Math.pow((d - AU_OFFSET) / AU_SCALE, 1 / AU_EXP);
}

export function localKmPerUnit(r) {
  const d = Math.max(SUN_RADIUS + 0.5, Number(r) || SUN_RADIUS + 0.5);
  return Math.max(1e4, (radiusToAu(d + 0.5) - radiusToAu(d - 0.5)) * KM_PER_AU);
}

// Exact 1:1 NASA equatorial radii relative to Earth (EARTH_DOT_SCALE = 1.30):
// Mercury 0.383, Venus 0.950, Earth 1.000, Mars 0.532, Jupiter 11.209, Saturn 9.449, Uranus 4.007, Neptune 3.883, Pluto 0.187.
export const PLUTO_POS     = new T.Vector3( 28.0,  8.50, 2755.0); // 39.5 AU
const PLUTO_SCALE = 0.243;
export const NEPTUNE_POS   = new T.Vector3(-19.5, -0.35, 2135.0); // 30.1 AU
const NEPTUNE_SCALE = 5.05;
export const URANUS_POS    = new T.Vector3( 19.5, -0.25, 1381.0); // 19.2 AU
const URANUS_SCALE = 5.21;
export const SATURN_POS    = new T.Vector3(-23.0, -0.80,  669.0); //  9.5 AU
const SATURN_SCALE = 12.28;
export const JUPITER_POS   = new T.Vector3( 20.0,  0.50,  322.0); //  5.2 AU
const JUPITER_SCALE = 14.57;
export const MARS_POS      = new T.Vector3( -4.2,  0.12,   -3.0); //  1.52 AU
const MARS_SCALE = 0.692;
export const CERES_POS     = new T.Vector3( 24.5, -2.40,  108.0); //  2.77 AU (main asteroid belt)
const CERES_SCALE = 0.34;
export const COMET67P_POS  = new T.Vector3( 19.5, 11.20,  198.0); //  ~3.7 AU (Jupiter-family comet)
const COMET67P_SCALE = 0.82;
export const HALLEY_POS    = new T.Vector3( 24.0, -18.50, 1780.0); // ~24.5 AU outer Solar System showcase (retrograde 162.3 deg; next perihelion 2061)
const HALLEY_SCALE = 1.35;
export const EARTH_DOT_POS = new T.Vector3(  5.5,  0.06,  -54.0); //  1.00 AU
const EARTH_DOT_SCALE = 1.30;
const MOON_DOT_OFFSET = new T.Vector3(2.15, 1.35, -0.55);
const VENUS_POS            = new T.Vector3(-13.5,  0.15,  -83.0); //  0.72 AU
const VENUS_SCALE = 1.235;
const MERCURY_POS          = new T.Vector3(  7.5, -0.10, -119.0); //  0.39 AU
const MERCURY_SCALE = 0.498;

const BELT_Z_MIN = 61.0;  // ~2.2 AU
const BELT_Z_MAX = 151.0; // ~3.2 AU

// Normalized progress u in [0, 1] -> [u, x, y, z, dx, dy, fov, roll]
// Calibrated strictly to the measured 50 ms speech envelope of audio/c02_01.mp3 (start 29.5 s,
// duration 12.08 s) across Act 2A (t = 28..44 s), locked to live audio currentTime in engine.js.
const ROUTE = new ScaleTrack([
  [0.000, -5.80,  1.68, 2278.0, -0.100, -0.015, 50, -0.002], // 28.0 s: Direct approach straight onto Neptune (first planet dead-ahead)
  [0.165, -7.50,  1.52, 2218.0, -0.155, -0.024, 47, -0.006], // 30.6 s: "To catch those shadows, we glide inward."
  [0.305, -9.20,  1.35, 2174.0, -0.34, -0.054, 45, -0.011], // 32.9 s: Neptune hero hold start ("Past Neptune" 33.15..34.10)
  [0.372, -9.90,  1.28, 2166.0, -0.36, -0.056, 45, -0.012], // 34.0 s: Neptune hero hold end
  [0.385,  0.50,  1.50, 1790.0,  0.02, -0.020, 55,  0.000], // 34.2 s: 10.9 AU void dash
  [0.398,  9.20,  1.35, 1416.0,  0.32, -0.050, 45,  0.010], // 34.4 s: Uranus hero hold start ("Uranus" 34.45..34.95)
  [0.448,  9.90,  1.28, 1408.0,  0.35, -0.054, 45,  0.012], // 35.2 s: Uranus hero hold end
  [0.459,  2.50,  8.60, 1040.0, -0.08, -0.072, 55, -0.004], // 35.3 s: 9.7 AU void dash
  [0.470, -2.00, 13.60,  748.0, -0.27, -0.192, 48, -0.013], // 35.5 s: Saturn hero hold start ("Saturn's rings" 35.50..36.60)
  [0.540, -2.80, 14.30,  736.0, -0.29, -0.204, 48, -0.014], // 36.6 s: Saturn hero hold end
  [0.549,  0.20,  6.20,  545.0,  0.08, -0.040, 54,  0.002], // 36.8 s: 4.3 AU void dash
  [0.558, -1.60,  3.10,  384.0,  0.36, -0.044, 46,  0.011], // 36.9 s: Jupiter hero hold start ("Jupiter" 36.90..37.50)
  [0.606, -2.30,  2.92,  374.0,  0.39, -0.046, 46,  0.012], // 37.7 s: Jupiter hero hold end
  [0.620, -0.15,  1.20,  156.0,  0.00, -0.012, 50,  0.000], // 37.9 s: Asteroid Belt entry ("the asteroid belt" 37.85..38.80)
  [0.682, -0.10,  0.76,   74.0, -0.02, -0.010, 49, -0.004], // 38.9 s: Asteroid Belt cruise exit
  [0.698, -2.30,  0.38,    2.6, -0.34, -0.046, 44, -0.009], // 39.2 s: Mars hero hold start ("and Mars" 39.20..40.00)
  [0.756, -2.62,  0.33,    1.0, -0.38, -0.052, 44, -0.010], // 40.1 s: Mars hero hold end
  [0.780,  3.40,  0.34,  -36.0,  0.10, -0.018, 45, -0.002], // 40.5 s: Earth looms ahead ("toward Earth" 40.35..41.20)
  [0.880,  5.45,  0.30,  -46.2,  0.004, -0.034, 43, -0.006], // 42.1 s: Serene glide centering cloudless Europe
  [1.000,  5.786, 0.268, -49.905, -0.0127, -0.0508, 42, -0.008] // 44.0 s: Exact match-cut to scene-earth-gaia ROUTE[0.00]
]);

// Smooth logarithmic physical telemetry: [u, distToSunKm, distToEarthKm, speedHintKmS]
const TELEMETRY = new ScaleTrack([
  [0.000, 32.2 * KM_PER_AU, 31.2 * KM_PER_AU, 0.44 * KM_PER_AU],
  [0.340, 30.1 * KM_PER_AU, 29.1 * KM_PER_AU, 0.12 * KM_PER_AU], // Neptune hold
  [0.385, 24.5 * KM_PER_AU, 23.5 * KM_PER_AU, 5.80 * KM_PER_AU], // Void dash
  [0.422, 19.2 * KM_PER_AU, 18.2 * KM_PER_AU, 0.10 * KM_PER_AU], // Uranus hold
  [0.459, 14.0 * KM_PER_AU, 13.0 * KM_PER_AU, 5.00 * KM_PER_AU], // Void dash
  [0.505,  9.5 * KM_PER_AU,  8.5 * KM_PER_AU, 0.08 * KM_PER_AU], // Saturn hold
  [0.549,  7.2 * KM_PER_AU,  6.2 * KM_PER_AU, 3.20 * KM_PER_AU], // Void dash
  [0.582,  5.2 * KM_PER_AU,  4.2 * KM_PER_AU, 0.08 * KM_PER_AU], // Jupiter hold
  [0.652,  2.7 * KM_PER_AU,  1.7 * KM_PER_AU, 0.85 * KM_PER_AU], // Asteroid belt
  [0.728,  1.5 * KM_PER_AU,  0.5 * KM_PER_AU, 0.05 * KM_PER_AU], // Mars hold
  [0.835,  1.04 * KM_PER_AU, 2.8e6,           9.0e3],
  [1.000,  1.00 * KM_PER_AU, 4_800,           6.2]               // Exact match to scene-earth-gaia TELEMETRY[0.00]
], { log: [0, 1, 2] });

const _dir = new T.Vector3();
const _sunLights = [{ position: [0, 0, -205.0], radius: 19.5, color: 0xfff4e0, intensity: 16.0 }];
// Dramatic sunward 3/4 terminator lighting (classic Voyager/Cassini relief while keeping bands vivid).
const _neptuneLight = new T.Vector3( 0.90, 0.22, 0.28).normalize();
const _plutoLight   = new T.Vector3(-0.88, 0.20, 0.34).normalize();
const _uranusLight  = new T.Vector3(-0.76, 0.34, 0.55).normalize();
const _saturnLight  = new T.Vector3( 0.92, 0.32, 0.14).normalize();
const _jupiterLight = new T.Vector3(-0.92, 0.18, 0.24).normalize();
const _marsLight    = new T.Vector3( 0.90, 0.22, 0.28).normalize();
const _earthSunDir  = new T.Vector3(-0.78, 0.28, 0.56).normalize();
const _europeSunDir = new T.Vector3(-0.28, 0.36, 0.89).normalize();
const _earthSunTmp  = new T.Vector3();
const _earthPhysSun = new T.Vector3().subVectors(SUN_POS, EARTH_DOT_POS).add(new T.Vector3(0, 24, 0)).normalize();
const _venusLight   = new T.Vector3( 0.86, 0.20, 0.44).normalize();
const _mercuryLight = new T.Vector3(-0.84, 0.18, 0.48).normalize();

function beltCenterAtZ(z) {
  const f = clamp((z - BELT_Z_MIN) / (BELT_Z_MAX - BELT_Z_MIN), 0, 1);
  return [lerp(-0.15, 0.10, f), lerp(0.68, 1.00, f)];
}

// Strictly periodic 2D lattice value noise (wraps seamlessly at any integer frequency).
function makeNoise2D(seed) {
  const s = (seed | 0) >>> 0;
  const hash = (ix, iy) => {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (u, v, freqX, freqY) => {
    const px = Math.max(1, Math.round(freqX));
    const py = Math.max(1, Math.round(freqY));
    const fx = u * px;
    const fy = v * py;
    const i0 = Math.floor(fx);
    const j0 = Math.floor(fy);
    const x0 = ((i0 % px) + px) % px;
    const y0 = ((j0 % py) + py) % py;
    const x1 = (x0 + 1) % px;
    const y1 = (y0 + 1) % py;
    const tx = fx - i0;
    const ty = fy - j0;
    const ux = tx * tx * (3 - 2 * tx);
    const uy = ty * ty * (3 - 2 * ty);
    const a = lerp(hash(x0, y0), hash(x1, y0), ux);
    const b = lerp(hash(x0, y1), hash(x1, y1), ux);
    return lerp(a, b, uy);
  };
}

function finishPlanetTexture(canvas, name, maxAniso) {
  const tex = new T.CanvasTexture(canvas);
  tex.name = name;
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

// Procedural Neptune: seamless deep cobalt-azure zonal bands, subtle dark oval, delicate methane wisps.
function makeNeptuneTexture(lean, maxAniso) {
  const w = lean ? 512 : 1024;
  const h = lean ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const n = makeNoise2D(71033);

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const lat = (v - 0.5) * Math.PI;
    const absLat = Math.abs(v - 0.5) * 2;
    const band = Math.sin(v * Math.PI * 10.0) * 0.45
      + Math.sin(v * Math.PI * 24.0 + 1.1) * 0.26
      + Math.cos(v * Math.PI * 42.0 - 0.4) * 0.14;
    const polar = smooth(0.66, 0.99, absLat);
    const eqDark = Math.exp(-Math.pow((v - 0.52) / 0.14, 2)) * 0.18;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const turb = n(u, v, 6, 12) * 0.50 + n(u, v, 14, 28) * 0.30 + n(u, v, 28, 56) * 0.20;
      const fine = n(u, v, 64, 96);
      const bv = clamp(v + (turb - 0.5) * 0.010, 0, 1);
      const zonal = clamp(0.5 + 0.28 * band + 0.18 * Math.sin(bv * Math.PI * 18.0 + turb * 2.2) - eqDark, 0, 1);

      // Subtle Great Dark Spot at southern mid-latitude
      const du = ((u - 0.54 + 1.5) % 1) - 0.5;
      const dv = v - 0.61;
      const dSpot = Math.hypot(du * 13.0, dv * 28.0);
      const spot = Math.max(0, 1 - dSpot * dSpot);
      const spotMask = spot * spot * 0.46;

      // Delicate, razor-thin wispy high-altitude methane cirrus (restrained realism)
      const cA = n(u, bv, 10, 64);
      const cB = n(u + 0.31, bv, 22, 128);
      const streak = smooth(0.62, 0.79, cA * 0.62 + cB * 0.38) * (1 - polar * 0.85) * 0.22;
      const comp = Math.max(0, 1 - Math.hypot((du - 0.010) * 20, (dv + 0.028) * 72)) * 0.48;
      const cirrus = clamp(streak + comp, 0, 0.55);

      let r = lerp(26, 62, zonal) * (1 - spotMask * 0.55) + polar * 16 + (fine - 0.5) * 4;
      let g = lerp(66, 124, zonal) * (1 - spotMask * 0.48) + polar * 22 + (fine - 0.5) * 5;
      let b = lerp(152, 206, zonal) * (1 - spotMask * 0.30) + polar * 16 + (fine - 0.5) * 6;
      r = lerp(r, 198, cirrus);
      g = lerp(g, 224, cirrus);
      b = lerp(b, 248, cirrus);
      const eqGlow = Math.cos(lat) * 6;
      const o = (y * w + x) * 4;
      img.data[o]     = clamp(Math.round(r + eqGlow * 0.25), 0, 255);
      img.data[o + 1] = clamp(Math.round(g + eqGlow * 0.55), 0, 255);
      img.data[o + 2] = clamp(Math.round(b + eqGlow * 0.75), 0, 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finishPlanetTexture(canvas, 'Neptune procedural map', maxAniso);
}

// Procedural Uranus: balanced pale cyan-aquamarine ice giant (restrained albedo so terminator reads richly).
function makeUranusTexture(lean, maxAniso) {
  const w = lean ? 512 : 1024;
  const h = lean ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const n = makeNoise2D(58319);

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const northHood = smooth(0.30, 0.03, v);
    const southBand = smooth(0.68, 0.96, v);
    const faintBand = Math.sin(v * Math.PI * 14.0) * 0.38 + Math.cos(v * Math.PI * 30.0) * 0.18;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const wisp = n(u, v, 8, 18) * 0.6 + n(u, v, 18, 36) * 0.4;
      const mixB = 0.5 + 0.18 * faintBand + 0.08 * (wisp - 0.5);
      const r = lerp(74, 108, mixB) + northHood * 36 - southBand * 12;
      const g = lerp(142, 174, mixB) + northHood * 28 - southBand * 10;
      const b = lerp(156, 188, mixB) + northHood * 22 - southBand * 8;
      const o = (y * w + x) * 4;
      img.data[o]     = clamp(Math.round(r), 0, 255);
      img.data[o + 1] = clamp(Math.round(g), 0, 255);
      img.data[o + 2] = clamp(Math.round(b), 0, 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finishPlanetTexture(canvas, 'Uranus procedural map', maxAniso);
}

// Whisper-thin, razor-sharp icy-dust Uranus ringlets (alpha, beta, eta, gamma, delta, epsilon).
function makeUranusRings(lean) {
  const geo = new T.RingGeometry(1.48, 2.04, lean ? 160 : 280, 1).rotateX(-Math.PI / 2);
  const mat = new T.ShaderMaterial({
    name: 'Uranus rings',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      uSun: { value: new T.Vector3(1, 0, 0) },
      uEye: { value: new T.Vector3(0, 0, 5) }
    },
    vertexShader: `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSun;
      uniform vec3 uEye;
      varying vec3 vLocal;
      float ringlet(float r, float c, float w, float fw) {
        float ew = max(w, fw * 1.15);
        float d = (r - c) / ew;
        return exp(-d * d) * (w / ew);
      }
      void main() {
        float r = length(vLocal.xz);
        float fw = fwidth(r);
        float a = 0.0;
        a += 0.24 * ringlet(r, 1.56, 0.0032, fw); // alpha
        a += 0.20 * ringlet(r, 1.62, 0.0028, fw); // beta
        a += 0.26 * ringlet(r, 1.71, 0.0036, fw); // eta
        a += 0.34 * ringlet(r, 1.78, 0.0032, fw); // gamma
        a += 0.36 * ringlet(r, 1.85, 0.0034, fw); // delta
        a += 0.72 * ringlet(r, 1.98, 0.0068, fw); // epsilon (brightest outer ring)
        a += 0.018 * smoothstep(1.50, 1.58, r) * (1.0 - smoothstep(1.94, 2.02, r));
        if (a < 0.005) discard;
        // Planetary shadow cone
        float t = -dot(vLocal, uSun);
        float edge = length(vLocal + uSun * max(0.0, t));
        float shadow = smoothstep(0.975, 1.025, edge);
        // Voyager 2 photometry: ring particles are charcoal-dark and spectrally neutral (Bond
        // albedo ~0.014, Ockert et al. 1987, JGR 92, 14969), so no pale cyan sheen.
        vec3 col = vec3(0.47, 0.48, 0.49) * (0.03 + shadow * 0.66);
        gl_FragColor = vec4(col, clamp(a * 0.38, 0.0, 0.42));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Uranus rings';
  return { mesh, geo, mat };
}

// Procedural Mars: crisp multi-octave terracotta/ochre plains, dark basaltic basins,
// Valles Marineris canyon scar, micro-craters, and visible bright north polar ice cap.
function makeMarsTexture(lean, maxAniso) {
  const w = lean ? 512 : 1024;
  const h = lean ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const n = makeNoise2D(39107);
  const rnd = random(88103);

  const albedoPatches = [
    [0.52, 0.46, 0.10, 0.14, 0.66], // Syrtis Major-like dark shield
    [0.36, 0.32, 0.14, 0.11, 0.54], // Acidalia Planitia
    [0.64, 0.56, 0.16, 0.08, 0.48], // Mare Tyrrhenum
    [0.24, 0.58, 0.12, 0.10, 0.42], // Margaritifer
    [0.78, 0.42, 0.12, 0.12, 0.38], // Elysium flank
    [0.44, 0.62, 0.09, 0.07, 0.46]  // Mare Erythraeum
  ];
  const craters = [];
  for (let k = 0; k < 48; k++) {
    craters.push([rnd(), 0.14 + rnd() * 0.72, 0.008 + rnd() * 0.022, 0.12 + rnd() * 0.18]);
  }

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const northCapEdge = 0.088;
    const southCapEdge = 0.945;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const fbm = n(u, v, 4, 4) * 0.36 + n(u, v, 8, 8) * 0.26 + n(u, v, 16, 16) * 0.18
        + n(u, v, 32, 32) * 0.12 + n(u, v, 64, 64) * 0.08;
      const grit = n(u + 0.19, v + 0.37, 128, 96);
      const ridge = 1.0 - Math.abs(n(u + 0.41, v + 0.13, 24, 24) * 2 - 1);
      let dark = smooth(0.45, 0.72, 1.0 - fbm) * 0.40 + (1 - ridge) * 0.08;
      for (let p = 0; p < albedoPatches.length; p++) {
        const [pu, pv, rx, ry, s] = albedoPatches[p];
        const du = ((u - pu + 1.5) % 1) - 0.5;
        const dv = v - pv;
        const d = Math.hypot(du / rx, dv / ry) + (fbm - 0.5) * 0.42;
        if (d < 1.1) dark = Math.max(dark, (1 - d / 1.1) * s);
      }
      // Sharp equatorial canyon scar (Valles Marineris motif)
      const cu = ((u - 0.42 + 1.5) % 1) - 0.5;
      const cv = v - 0.53 - cu * 0.14 + (fbm - 0.5) * 0.012;
      if (Math.abs(cu) < 0.098 && Math.abs(cv) < 0.014) {
        const canyon = (1 - Math.abs(cu) / 0.098) * (1 - Math.abs(cv) / 0.014);
        dark = Math.max(dark, canyon * 0.78);
      }
      // Subtle impact basins (dark floor + bright dusty rim)
      let craterDelta = 0;
      for (let k = 0; k < craters.length; k++) {
        const [cu2, cv2, cr, cs] = craters[k];
        const du = ((u - cu2 + 1.5) % 1) - 0.5;
        if (Math.abs(du) > cr * 1.4) continue;
        const dv = (v - cv2) * 0.5;
        const d = Math.hypot(du, dv) / cr;
        if (d < 0.82) craterDelta -= cs * (1 - d / 0.82) * 0.55;
        else if (d < 1.18) craterDelta += cs * (1 - Math.abs(d - 1.0) / 0.18) * 0.35;
      }

      const shade = clamp(1 - dark + craterDelta, 0.30, 1.12);
      const brightDust = smooth(0.56, 0.84, fbm);

      let r = lerp(168, 212, brightDust) * shade + (grit - 0.5) * 20;
      let g = lerp(84, 122, brightDust) * shade + (grit - 0.5) * 14;
      let b = lerp(48, 72, brightDust) * shade + (grit - 0.5) * 10;

      const capJitter = (fbm - 0.5) * 0.036 + (grit - 0.5) * 0.012;
      const nCap = smooth(northCapEdge + capJitter + 0.014, northCapEdge + capJitter, v);
      const sCap = smooth(southCapEdge + capJitter - 0.012, southCapEdge + capJitter, v);
      const ice = Math.max(nCap, sCap);
      r = lerp(r, 240, ice);
      g = lerp(g, 236, ice);
      b = lerp(b, 230, ice);

      const o = (y * w + x) * 4;
      img.data[o]     = clamp(Math.round(r), 0, 255);
      img.data[o + 1] = clamp(Math.round(g), 0, 255);
      img.data[o + 2] = clamp(Math.round(b), 0, 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finishPlanetTexture(canvas, 'Mars procedural map', maxAniso);
}

// Sculpt a cratered, ridged carbonaceous/silicate asteroid mesh.
function makeRockGeometry(detail, seed, craters) {
  const rnd = random(seed);
  const shape = new T.IcosahedronGeometry(1, detail);
  const pits = [];
  for (let k = 0; k < craters; k++) {
    const a = rnd() * Math.PI * 2;
    const u = rnd() * 2 - 1;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    pits.push([s * Math.cos(a), u, s * Math.sin(a), 0.17 + rnd() * 0.27, 0.045 + rnd() * 0.085]);
  }
  const pos = shape.getAttribute('position');
  const uv = shape.getAttribute('uv');
  const ph1 = rnd() * 6.283;
  const ph2 = rnd() * 6.283;
  const ph3 = rnd() * 6.283;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const inv = 1 / (Math.hypot(x, y, z) || 1);
    const nx = x * inv;
    const ny = y * inv;
    const nz = z * inv;
    let r = 0.94
      + 0.145 * Math.sin(2.4 * nx + 1.9 * ny - 2.1 * nz + ph1)
      + 0.092 * Math.cos(4.8 * nz - 3.7 * ny + 2.6 * nx + ph2)
      + 0.050 * (1 - Math.abs(Math.sin(9.5 * nx + 7.2 * ny - 8.1 * nz + ph3)))
      + 0.024 * Math.cos(19.0 * nx - 15.0 * nz + 11.0 * ny);
    for (let k = 0; k < pits.length; k++) {
      const [cx, cy, cz, cr, cd] = pits[k];
      const d = Math.acos(clamp(nx * cx + ny * cy + nz * cz, -1, 1));
      if (d < cr * 1.32) {
        const q = d / cr;
        if (q < 1) {
          r -= cd * (1 - q * q);
        } else {
          const rim = (q - 1) / 0.32;
          r += cd * 0.28 * Math.sin(rim * Math.PI);
        }
      }
    }
    pos.setXYZ(i, nx * r, ny * r, nz * r);
    if (uv) {
      uv.setXY(
        i,
        (0.5 + Math.atan2(nz, nx) / (Math.PI * 2)) * 2.0,
        (0.5 - Math.asin(clamp(ny, -1, 1)) / Math.PI) * 1.5
      );
    }
  }
  if (uv) shape.setAttribute('uv1', uv);
  shape.computeVertexNormals();
  const nAttr = shape.getAttribute('normal');
  const accum = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 10000)},${Math.round(pos.getY(i) * 10000)},${Math.round(pos.getZ(i) * 10000)}`;
    let acc = accum.get(key);
    if (!acc) { acc = [0, 0, 0]; accum.set(key, acc); }
    acc[0] += nAttr.getX(i);
    acc[1] += nAttr.getY(i);
    acc[2] += nAttr.getZ(i);
  }
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 10000)},${Math.round(pos.getY(i) * 10000)},${Math.round(pos.getZ(i) * 10000)}`;
    const acc = accum.get(key);
    const l = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    nAttr.setXYZ(i, acc[0] / l, acc[1] / l, acc[2] / l);
  }
  nAttr.needsUpdate = true;
  shape.computeBoundingSphere();
  return shape;
}

function makeFallbackRegolithBump() {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(size, size);
  const n = makeNoise2D(44917);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const h = 0.50 * n(u, v, 8, 8) + 0.28 * n(u, v, 16, 16) + 0.14 * n(u, v, 32, 32) + 0.08 * n(u, v, 64, 64);
      const byte = Math.round(clamp(h, 0, 1) * 255);
      const o = (y * size + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = byte;
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.name = 'Procedural asteroid regolith bump';
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeZodiacalDust(lean) {
  const count = lean ? 420 : 1100;
  const rnd = random(90421);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const sz = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.6 + Math.pow(rnd(), 1.35) * 14.5;
    const pz = BELT_Z_MIN - 2 + rnd() * (BELT_Z_MAX - BELT_Z_MIN + 6);
    const [cx, cy] = beltCenterAtZ(pz);
    pos[i * 3] = cx + r * Math.cos(a);
    pos[i * 3 + 1] = cy + (rnd() - 0.5) * 4.4;
    pos[i * 3 + 2] = pz;
    const w = 0.62 + rnd() * 0.38;
    col[i * 3] = w;
    col[i * 3 + 1] = w * 0.91;
    col[i * 3 + 2] = w * 0.78;
    sz[i] = 0.018 + Math.pow(rnd(), 3) * 0.085;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(pos, 3));
  geometry.setAttribute('color', new T.BufferAttribute(col, 3));
  geometry.setAttribute('aSize', new T.BufferAttribute(sz, 1));
  const material = new T.ShaderMaterial({
    name: 'Zodiacal dust',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uHeight: { value: 960 },
      uAlpha: { value: 0.24 }
    },
    vertexShader: `
      attribute float aSize;
      uniform float uHeight;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = max(0.5, -mv.z);
        gl_PointSize = clamp(aSize * uHeight / d, 1.2, 4.0);
        vAlpha = smoothstep(66.0, 8.0, d) * smoothstep(0.6, 3.2, d);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float glow = exp(-r2 * 5.6);
        gl_FragColor = vec4(vColor * glow, glow * vAlpha * uAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const points = new T.Points(geometry, material);
  points.name = 'Zodiacal dust';
  points.frustumCulled = false;
  return {
    points,
    material,
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
    }
  };
}

function makeAsteroidBelt(lean, rockColor) {
  const nTotal = lean ? 460 : 1014;
  const heroCount = 14;
  const rnd = random(28139);
  const geoA = makeRockGeometry(lean ? 2 : 3, 101, lean ? 5 : 9);
  const geoB = makeRockGeometry(lean ? 2 : 3, 307, lean ? 5 : 11);
  const geoC = makeRockGeometry(lean ? 2 : 3, 619, lean ? 4 : 8);
  const regolithBump = makeFallbackRegolithBump();

  const material = new T.MeshStandardMaterial({
    name: 'Asteroid regolith PBR',
    color: rockColor ? 0xffffff : 0xd6cfc5,
    map: rockColor || null,
    bumpMap: regolithBump,
    bumpScale: regolithBump ? 0.042 : 0,
    roughness: 0.96,
    metalness: 0.0
  });

  const nA = Math.floor(nTotal * 0.40);
  const nB = Math.floor(nTotal * 0.34);
  const nC = nTotal - nA - nB;
  const rocksA = new T.InstancedMesh(geoA, material, nA);
  const rocksB = new T.InstancedMesh(geoB, material, nB);
  const rocksC = new T.InstancedMesh(geoC, material, nC);
  const meshes = [rocksA, rocksB, rocksC];

  const tone = new T.Color();
  const local = new T.Object3D();
  const heroes = [];
  const zSpan = BELT_Z_MAX - BELT_Z_MIN;

  for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
    const mesh = meshes[mIdx];
    const count = mesh.count;
    for (let i = 0; i < count; i++) {
      const isHero = mIdx === 0 && i < heroCount;
      let px, py, pz, rx, ry, rz, sx, sy, sz;
      if (isHero) {
        const side = i % 2 === 0 ? -1 : 1;
        const f = i / Math.max(1, heroCount - 1);
        pz = BELT_Z_MIN + 2.5 + f * (zSpan - 5.0);
        const [cx, cy] = beltCenterAtZ(pz);
        const lateral = 2.05 + (i % 3) * 1.15;
        px = cx + side * lateral + (rnd() - 0.5) * 0.32;
        py = cy + (rnd() - 0.5) * 1.65;
        const radius = 0.34 + rnd() * 0.36;
        sx = radius * (1.0 + rnd() * 0.42);
        sy = radius * (0.64 + rnd() * 0.38);
        sz = radius * (0.70 + rnd() * 0.40);
        rx = rnd() * Math.PI * 2;
        ry = rnd() * Math.PI * 2;
        rz = rnd() * Math.PI * 2;
        heroes.push({
          mesh, i, px, py, pz, rx, ry, rz, sx, sy, sz,
          wx: (rnd() - 0.5) * 0.22,
          wy: (rnd() - 0.5) * 0.28,
          wz: (rnd() - 0.5) * 0.16
        });
      } else {
        const radius = 0.015 + 0.125 * Math.pow(rnd(), 2.8);
        const angle = rnd() * Math.PI * 2;
        const pzCandidate = BELT_Z_MIN + rnd() * zSpan;
        const [cx, cy] = beltCenterAtZ(pzCandidate);
        const r = 2.4 + Math.pow(rnd(), 1.55) * 13.0;
        px = cx + r * Math.cos(angle);
        py = cy + 0.42 * r * Math.sin(angle) + (rnd() - 0.5) * 0.4;
        pz = pzCandidate;
        const distXY = Math.hypot(px - cx, py - cy);
        if (distXY < 2.35) {
          const push = 2.35 / Math.max(distXY, 1e-4);
          px = cx + (px - cx) * push;
          py = cy + (py - cy) * push;
        }
        rx = angle;
        ry = rnd() * 6.283;
        rz = rnd() * 3.141;
        sx = radius * (0.85 + rnd() * 0.45);
        sy = radius * (0.52 + rnd() * 0.66);
        sz = radius * (0.56 + rnd() * 0.46);
      }
      local.position.set(px, py, pz);
      local.rotation.set(rx, ry, rz);
      local.scale.set(sx, sy, sz);
      local.updateMatrix();
      mesh.setMatrixAt(i, local.matrix);

      const albedo = 0.24 + 0.50 * rnd();
      const warm = rnd();
      tone.setRGB(
        albedo * (0.88 + warm * 0.24),
        albedo * (0.81 + warm * 0.11),
        albedo * (0.73 - warm * 0.06)
      );
      mesh.setColorAt(i, tone);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.name = `Asteroid belt ${mIdx + 1}`;
    mesh.frustumCulled = false;
  }

  const sunKey = new T.DirectionalLight(0xffebd0, 4.4);
  sunKey.position.set(-4.2, 1.4, -8.0);
  const rim = new T.DirectionalLight(0xfff4e0, 2.8);
  rim.position.set(0.3, -0.2, -26.0);
  const sideBounce = new T.DirectionalLight(0xffe1b8, 2.6);
  sideBounce.position.set(5.5, 1.8, 5.5);
  const fill = new T.HemisphereLight(0xb8ccf0, 0x3c342b, 0.54);

  const dust = makeZodiacalDust(lean);
  const root = new T.Group();
  root.name = 'Asteroid belt';
  root.add(rocksA, rocksB, rocksC, dust.points);
  // Keep lights attached directly to the parent scene (always visible) so toggling
  // belt.root.visible never changes numDirLights/numHemiLights and invalidates precompiled shaders.
  const lights = [sunKey, rim, sideBounce, fill];

  return {
    root,
    lights,
    update(time, height) {
      dust.material.uniforms.uHeight.value = Math.max(1, height);
      for (let k = 0; k < heroes.length; k++) {
        const o = heroes[k];
        local.position.set(o.px, o.py, o.pz);
        local.rotation.set(o.rx + o.wx * time, o.ry + o.wy * time, o.rz + o.wz * time);
        local.scale.set(o.sx, o.sy, o.sz);
        local.updateMatrix();
        o.mesh.setMatrixAt(o.i, local.matrix);
      }
      rocksA.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      root.removeFromParent();
      for (const l of lights) l.removeFromParent();
      material.dispose();
      regolithBump?.dispose();
      geoA.dispose();
      geoB.dispose();
      geoC.dispose();
      rocksA.dispose();
      rocksB.dispose();
      rocksC.dispose();
      dust.dispose();
    }
  };
}

// Photorealistic approach Earth & Moon pair at 1.0 AU using the bundled NASA/ESA textures
// (zero extra bundle weight) so the handoff into Act 2B's sunlit Europe globe feels seamless.
function makeDistantEarthMoon(lean, earthDayMap, earthCloudMap, moonMap, earthNightMap = null, earthWaterMap = null, moonHeightMap = null) {
  const root = new T.Group();
  root.name = 'Distant Earth and Moon';
  root.position.copy(EARTH_DOT_POS);
  root.scale.setScalar(EARTH_DOT_SCALE);

  const earthGeo = new T.SphereGeometry(1.0, lean ? 64 : 96, lean ? 44 : 64);
  const earthMat = new T.ShaderMaterial({
    name: 'Approach Earth',
    transparent: true,
    depthWrite: true,
    uniforms: {
      uDay: { value: earthDayMap },
      uClouds: { value: earthCloudMap },
      uNight: { value: earthNightMap },
      uHasNight: { value: earthNightMap ? 1.0 : 0.0 },
      uWater: { value: earthWaterMap },
      uHasWater: { value: earthWaterMap ? 1.0 : 0.0 },
      uSun: { value: _earthSunDir.clone() },
      uCloudOpacity: { value: 0.62 },
      uSpecGain: { value: 1.0 },
      uAlpha: { value: 0 },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        vLocalN = normalize(normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uDay;
      uniform sampler2D uClouds;
      uniform sampler2D uNight;
      uniform float uHasNight;
      uniform sampler2D uWater;
      uniform float uHasWater;
      uniform vec3 uSun;
      uniform float uCloudOpacity;
      uniform float uSpecGain;
      uniform float uAlpha;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN;
      void main() {
        vec3 n = normalize(vWorldN);
        vec3 v = normalize(cameraPosition - vWorldP);
        float ndl = dot(n, uSun);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float wrap = smoothstep(-0.14, 0.22, ndl);
        float diff = wrap * (0.10 + 1.45 * max(ndl, 0.0));
        vec3 surf = texture2D(uDay, vUv).rgb;
        float cl = texture2D(uClouds, vUv + vec2(uTime * 0.0012, 0.0)).r * uCloudOpacity;
        vec3 albedo = mix(surf, vec3(0.95, 0.96, 0.98), cl);
        // Subtle ocean specular glint on sunlit crescent (using exact water mask when available)
        vec3 h = normalize(uSun + v);
        float ocean = (uHasWater > 0.5 ? texture2D(uWater, vUv).r : smoothstep(0.05, 0.22, surf.b - max(surf.r, surf.g))) * (1.0 - cl);
        float spec = pow(max(dot(n, h), 0.0), 38.0) * ocean * wrap * 0.34 * uSpecGain;
        float nightMask = smoothstep(0.08, -0.22, ndl) * (1.0 - cl * 0.72);
        vec3 city = uHasNight > 0.5 ? texture2D(uNight, vUv).rgb * nightMask * 0.72 : vec3(0.0);
        float fres = pow(1.0 - ndv, 3.2);
        vec3 air = vec3(0.28, 0.58, 1.0) * fres * (0.08 + 0.92 * smoothstep(-0.22, 0.35, ndl)) * 0.85;
        // Subtle shimmering polar auroral ovals on Earth's dark night hemisphere (0 extra draw calls).
        float lat = abs(vLocalN.y);
        float oval = exp(-pow((lat - 0.918) / 0.030, 2.0));
        float lon = atan(vLocalN.z, vLocalN.x);
        float curtain = 0.55 + 0.45 * sin(lon * 7.0 + uTime * 0.45) * cos(lon * 13.0 - uTime * 0.28 + lat * 22.0);
        float aurMask = oval * smoothstep(0.06, -0.32, ndl) * clamp(curtain, 0.0, 1.0);
        vec3 aurora = mix(vec3(0.14, 0.92, 0.56), vec3(0.56, 0.34, 0.96), smoothstep(0.91, 0.955, lat)) * aurMask * 0.42;
        vec3 col = albedo * (diff + 0.015) + city + aurora + vec3(0.95, 0.92, 0.86) * spec + air;
        gl_FragColor = vec4(col, uAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const earthMesh = new T.Mesh(earthGeo, earthMat);
  earthMesh.name = 'Approach Earth';
  // Exact match to scene-earth-gaia.js Globe orientation at u = 0 (Central Europe 50.5 N, 11.5 E -> +Z, north -> +Y).
  const euPhi = 50.5 * (Math.PI / 180);
  const euLam = 11.5 * (Math.PI / 180);
  const euUp = new T.Vector3(Math.cos(euPhi) * Math.cos(euLam), Math.sin(euPhi), -Math.cos(euPhi) * Math.sin(euLam));
  const euEast = new T.Vector3(-Math.sin(euLam), 0, -Math.cos(euLam));
  const euNorth = new T.Vector3().crossVectors(euUp, euEast).normalize();
  const euQuat = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(euEast, euNorth, euUp)).invert();
  const euSpin0 = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -0.24 * 0.085);
  earthMesh.quaternion.copy(euQuat).premultiply(euSpin0);
  root.add(earthMesh);

  const moonGeo = new T.SphereGeometry(0.273, lean ? 40 : 64, lean ? 28 : 44);
  const moonMat = new T.ShaderMaterial({
    name: 'Approach Moon',
    transparent: true,
    depthWrite: true,
    uniforms: {
      uMap: { value: moonMap },
      uHeight: { value: moonHeightMap },
      uHasHeight: { value: moonHeightMap ? 1.0 : 0.0 },
      uSun: { value: _earthSunDir.clone() },
      uEarthPos: { value: EARTH_DOT_POS.clone() },
      uAlpha: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        vLocalN = normalize(normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uHeight;
      uniform float uHasHeight;
      uniform vec3 uSun;
      uniform vec3 uEarthPos;
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN;
      void main() {
        vec3 n = normalize(vWorldN);
        if (uHasHeight > 0.5) {
          vec2 e = vec2(1.0 / 2048.0, 1.0 / 1024.0);
          float hL = texture2D(uHeight, vUv - vec2(e.x, 0.0)).r;
          float hR = texture2D(uHeight, vUv + vec2(e.x, 0.0)).r;
          float hD = texture2D(uHeight, vec2(vUv.x, clamp(vUv.y - e.y, 0.001, 0.999))).r;
          float hU = texture2D(uHeight, vec2(vUv.x, clamp(vUv.y + e.y, 0.001, 0.999))).r;
          vec3 upRef = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 t = normalize(cross(upRef, n));
          vec3 b = cross(n, t);
          float poleAtten = smoothstep(0.995, 0.90, abs(vLocalN.y));
          n = normalize(n + (t * (hL - hR) + b * (hD - hU)) * 3.8 * poleAtten);
        }
        vec3 v = normalize(cameraPosition - vWorldP);
        float ndl = dot(n, uSun);
        float m = max(0.0, ndl);
        float ndv = max(0.02, dot(n, v));
        float disk = mix(m, 2.0 * m / (m + ndv), 0.65);
        vec3 tex = texture2D(uMap, vUv).rgb;
        // Directional blue Earthshine illuminating the Earth-facing night side
        vec3 toEarth = normalize(uEarthPos - vWorldP);
        float earthLit = max(0.0, dot(normalize(vWorldN), toEarth));
        vec3 fill = vec3(0.30, 0.54, 0.94) * (0.028 + 0.095 * earthLit) * (0.45 + 0.55 * ndv);
        vec3 col = tex * (disk * 1.48 * smoothstep(-0.07, 0.07, ndl) + fill);
        gl_FragColor = vec4(col, uAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const moonMesh = new T.Mesh(moonGeo, moonMat);
  moonMesh.name = 'Approach Moon';
  moonMesh.position.copy(MOON_DOT_OFFSET);
  moonMesh.rotation.y = -1.25;
  root.add(moonMesh);

  // Subtle pale-blue atmospheric halo around Earth
  const haloGeo = new T.PlaneGeometry(3.15, 3.15);
  const haloMat = new T.ShaderMaterial({
    name: 'Distant Earth halo',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uColor: { value: new T.Color('#6db4f8') },
      uAlpha: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float rim = smoothstep(0.45, 0.66, r) * exp(-pow((r - 0.66) * 4.8, 2.0));
        float veil = exp(-r * r * 5.2) * 0.14;
        float a = (rim * 0.34 + veil) * uAlpha;
        gl_FragColor = vec4(uColor * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const halo = new T.Mesh(haloGeo, haloMat);
  halo.name = 'Distant Earth halo';
  halo.renderOrder = 1;
  root.add(halo);
  root.visible = false;

  return {
    root,
    setSunDir(dir) {
      earthMat.uniforms.uSun.value.copy(dir);
      moonMat.uniforms.uSun.value.copy(dir);
    },
    setClouds(opacity, specGain = 1) {
      earthMat.uniforms.uCloudOpacity.value = clamp(opacity, 0, 1);
      earthMat.uniforms.uSpecGain.value = clamp(specGain, 0, 1);
    },
    fade(alpha, time = 0, moonFade = 1) {
      const a = clamp(alpha, 0, 1);
      root.visible = a > 0.002;
      earthMat.uniforms.uAlpha.value = a;
      earthMat.uniforms.uTime.value = time;
      const ma = a * clamp(moonFade, 0, 1);
      moonMesh.visible = ma > 0.004;
      moonMat.uniforms.uAlpha.value = ma;
      haloMat.uniforms.uAlpha.value = a * 0.44;
    },
    dispose() {
      root.removeFromParent();
      earthGeo.dispose();
      earthMat.dispose();
      moonGeo.dispose();
      moonMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
    }
  };
}

// Compact distant inner-planet spheres (Venus & Mercury) closer to the Sun ahead.
function makeInnerPlanetDot(name, pos, radius, hex, sunDir) {
  const geo = new T.SphereGeometry(radius, 24, 16);
  const base = new T.Color(hex);
  const mat = new T.MeshBasicMaterial({ name, vertexColors: true });
  bakeVertexColor(geo, (color, x, y, z) => {
    const inv = 1 / (Math.hypot(x, y, z) || 1);
    const lit = Math.max(0, (x * inv) * sunDir.x + (y * inv) * sunDir.y + (z * inv) * sunDir.z);
    const k = 0.06 + 0.94 * Math.pow(lit, 0.72);
    color.setRGB(base.r * k, base.g * k, base.b * k);
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.copy(pos);
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
    }
  };
}

// Real-texture orbiting major moons (20 bodies: all 18 non-Earth rounded/major moons + Phobos & Deimos).
function makeMoonSystem({ lean, moonMaps, saturnRoot, jupiterRoot, marsRoot, uranusRoot, neptuneRoot, plutoRoot }) {
  const disposables = [];
  const track = (o) => { if (o?.dispose) disposables.push(o); return o; };
  const sphereGeo = track(new T.SphereGeometry(1, lean ? 32 : 64, lean ? 24 : 44));
  const phobosGeo = track(makeRockGeometry(lean ? 2 : 3, 911, 5));
  const deimosGeo = track(makeRockGeometry(lean ? 2 : 3, 977, 4));
  const unitRingPts = new Float32Array(128 * 3);
  for (let i = 0; i < 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    unitRingPts[i * 3] = Math.cos(a);
    unitRingPts[i * 3 + 1] = 0;
    unitRingPts[i * 3 + 2] = Math.sin(a);
  }
  const unitRingGeo = track(new T.BufferGeometry());
  unitRingGeo.setAttribute('position', new T.BufferAttribute(unitRingPts, 3));
  const orbitMat = track(new T.LineBasicMaterial({
    color: 0xd8d4c8,
    transparent: true,
    opacity: 0.14,
    depthWrite: false
  }));

  // Io primary volcanic caldera unit normals for warm night-side thermal glow
  const ioPele = uvToSphereNormal(0.790, 0.604);
  const ioLoki = uvToSphereNormal(0.635, 0.432);
  const ioTvashtar = uvToSphereNormal(0.165, 0.155);
  const ioPillan = uvToSphereNormal(0.755, 0.768);

  const makeMoonMat = (map, spec) => track(new T.ShaderMaterial({
    name: `Moon shader ${spec.id}`,
    uniforms: {
      uMap: { value: map || null },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uTexel: { value: new T.Vector2(1 / (spec.isHero ? 2048 : 1024), 1 / (spec.isHero ? 1024 : 512)) },
      uBump: { value: spec.bump ?? 1.85 },
      uSpec: { value: spec.spec ?? 0.0 },
      uMode: { value: spec.id === 'io' ? 1.0 : spec.id === 'titan' ? 2.0 : spec.id === 'enceladus' ? 3.0 : 0.0 },
      uTime: { value: 0.0 },
      uTint: { value: new T.Color(spec.tint) },
      uSun: { value: spec.light.clone().normalize() },
      uPlanetPos: { value: spec.root.position.clone() },
      uBounce: { value: new T.Color(spec.bounce) },
      uHaze: { value: new T.Color(spec.haze || 0x000000) },
      uHazeAmt: { value: spec.haze ? 0.64 : (spec.spec > 0.25 ? 0.08 : 0.0) },
      uIoH1: { value: ioPele },
      uIoH2: { value: ioLoki },
      uIoH3: { value: ioTvashtar },
      uIoH4: { value: ioPillan }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        vLocalN = normalize(normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform vec2 uTexel;
      uniform float uBump;
      uniform float uSpec;
      uniform float uMode;
      uniform float uTime;
      uniform vec3 uTint;
      uniform vec3 uSun;
      uniform vec3 uPlanetPos;
      uniform vec3 uBounce;
      uniform vec3 uHaze;
      uniform float uHazeAmt;
      uniform vec3 uIoH1;
      uniform vec3 uIoH2;
      uniform vec3 uIoH3;
      uniform vec3 uIoH4;
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

      void main() {
        vec3 baseN = normalize(vWorldN);
        vec3 n = baseN;
        vec3 ln = normalize(vLocalN);
        vec3 tex = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.72);
        // 4-tap spherical tangent-space micro-relief bump from surface luminance (crisp crater rims at terminator)
        if (uHasMap > 0.5 && uBump > 0.01) {
          float hL = luma(texture2D(uMap, vUv - vec2(uTexel.x, 0.0)).rgb);
          float hR = luma(texture2D(uMap, vUv + vec2(uTexel.x, 0.0)).rgb);
          float hD = luma(texture2D(uMap, vec2(vUv.x, clamp(vUv.y - uTexel.y, 0.002, 0.998))).rgb);
          float hU = luma(texture2D(uMap, vec2(vUv.x, clamp(vUv.y + uTexel.y, 0.002, 0.998))).rgb);
          vec3 upRef = abs(baseN.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 t = normalize(cross(upRef, baseN));
          vec3 b = cross(baseN, t);
          float poleAtten = smoothstep(0.994, 0.88, abs(ln.y));
          // Subtle fine regolith grain so ultra-close-ups stay tactile without extra textures
          float grain = (hash3(floor(ln * 520.0)) - 0.5) * 0.018 * uBump;
          n = normalize(baseN + (t * ((hL - hR) * uBump + grain) + b * ((hD - hU) * uBump - grain)) * poleAtten);
        }
        vec3 v = normalize(cameraPosition - vWorldP);
        float ndl = dot(n, uSun);
        float ndlBase = dot(baseN, uSun);
        float m = max(0.0, ndl);
        float ndv = max(0.02, dot(n, v));
        // Lommel-Seeliger regolith shading blended toward Lambertian on hazy/icy worlds
        float lsMix = uMode > 1.5 && uMode < 2.5 ? 0.18 : (uSpec > 0.2 ? 0.42 : 0.64);
        float disk = mix(m, 2.0 * m / (m + ndv), lsMix);
        float termWrap = uMode > 1.5 && uMode < 2.5 ? smoothstep(-0.22, 0.18, ndlBase) : smoothstep(-0.08, 0.08, ndlBase);
        vec3 albedo = tex * uTint;

        // Directional host-planet shine illuminating the planet-facing hemisphere (e.g. Jupiter-shine on Io/Europa)
        vec3 toHost = normalize(uPlanetPos - vWorldP);
        float hostLit = max(0.0, dot(baseN, toHost));
        vec3 fill = uBounce * (0.024 + 0.095 * hostLit) * (0.45 + 0.55 * ndv);
        vec3 col = albedo * (disk * 1.48 * termWrap + fill);

        // Crisp grazing specular sheen on icy crusts (Europa, Enceladus, Triton, Mimas, etc.)
        if (uSpec > 0.01) {
          vec3 h = normalize(uSun + v);
          float sp = pow(max(0.0, dot(n, h)), 28.0) * smoothstep(-0.04, 0.20, ndl) * uSpec;
          float lumMask = smoothstep(0.18, 0.72, luma(tex));
          col += vec3(0.92, 0.96, 1.0) * sp * (0.35 + 0.65 * lumMask);
        }

        // Io: pixel-aligned incandescent night-side lava calderas + Pele/Loki/Tvashtar/Pillan thermal hotspots
        if (uMode > 0.5 && uMode < 1.5) {
          float night = smoothstep(0.14, -0.26, ndlBase);
          float lum = luma(tex);
          float caldera = smoothstep(0.088, 0.024, lum) * smoothstep(0.95, 0.78, abs(ln.y));
          float flick = 0.72 + 0.28 * sin(uTime * 2.1 + ln.x * 19.0 + ln.z * 23.0);
          float h1 = exp(-pow(distance(ln, uIoH1) / 0.036, 2.0)) * 1.25;
          float h2 = exp(-pow(distance(ln, uIoH2) / 0.046, 2.0)) * 1.55; // Loki Patera lava lake
          float h3 = exp(-pow(distance(ln, uIoH3) / 0.040, 2.0)) * 1.35;
          float h4 = exp(-pow(distance(ln, uIoH4) / 0.034, 2.0)) * 1.05;
          float hot = clamp(caldera * 0.95 + h1 + h2 + h3 + h4, 0.0, 2.2) * flick;
          vec3 lavaCol = mix(vec3(1.0, 0.26, 0.04), vec3(1.0, 0.78, 0.24), clamp(hot * 0.65, 0.0, 1.0));
          col += lavaCol * hot * (0.09 + 0.92 * night) * 0.88;
        }

        // Titan: dense golden smog + iconic Cassini detached pale-blue high-altitude nitrogen haze rim
        if (uMode > 1.5 && uMode < 2.5) {
          float ndvB = clamp(dot(baseN, v), 0.0, 1.0);
          float sunSide = 0.16 + 0.84 * smoothstep(-0.28, 0.36, ndlBase);
          float goldRim = pow(1.0 - ndvB, 2.6) * sunSide * 0.72;
          float blueDetached = pow(1.0 - ndvB, 9.5) * sunSide * 0.92;
          col += vec3(0.96, 0.64, 0.24) * goldRim + vec3(0.46, 0.78, 1.0) * blueDetached;
        } else if (uHazeAmt > 0.01) {
          float fres = pow(1.0 - clamp(dot(baseN, v), 0.0, 1.0), 3.4);
          vec3 rimCol = uHazeAmt > 0.2 ? uHaze : vec3(0.76, 0.88, 1.0);
          col += rimCol * fres * (0.14 + 0.86 * smoothstep(-0.18, 0.35, ndlBase)) * uHazeAmt;
        }

        // Enceladus: crisp icy glint along south-polar tiger-stripe fissures
        if (uMode > 2.5 && ln.y < -0.70) {
          float south = smoothstep(-0.70, -0.92, ln.y);
          float stripe = smoothstep(0.02, 0.14, tex.b - tex.r * 0.88);
          float pulse = 0.78 + 0.22 * sin(uTime * 1.4 + ln.x * 16.0);
          col += vec3(0.32, 0.74, 1.0) * south * stripe * pulse * (0.18 + 0.32 * smoothstep(-0.20, 0.30, ndlBase));
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));

  // Parent-local radii (parent planet radius = 1.0) preserving true physical relative ordering per system.
  const specs = [
    // Mars (irregular captured/impact triaxial bodies)
    { id: 'phobos',    name: 'Phobos',    parent: 'Mars',    parentKey: 'mars',    root: marsRoot,    parentScale: MARS_SCALE,    orbitR: 1.56, r: 0.14,  scale: [1.22, 0.96, 0.84], speed: 0.090, phase: 2.35, incl: 0.04,  tint: '#ddd0c2', light: _marsLight,    bounce: '#8c4c34', geo: phobosGeo, bump: 1.65, spec: 0.0, isHero: true },
    { id: 'deimos',    name: 'Deimos',    parent: 'Mars',    parentKey: 'mars',    root: marsRoot,    parentScale: MARS_SCALE,    orbitR: 2.25, r: 0.095, scale: [1.18, 0.94, 0.86], speed: 0.048, phase: 0.55, incl: -0.05, tint: '#d6ccc0', light: _marsLight,    bounce: '#8c4c34', geo: deimosGeo, bump: 1.35, spec: 0.0, isHero: false },
    // Jupiter (4 Galilean moons: Ganymede > Callisto > Io > Europa)
    { id: 'io',        name: 'Io',        parent: 'Jupiter', parentKey: 'jupiter', root: jupiterRoot, parentScale: JUPITER_SCALE, orbitR: 1.48, r: 0.068, speed: 0.052, phase: 2.65, incl: 0.01,  tint: '#fff8e2', light: _jupiterLight, bounce: '#b88e64', bump: 1.25, spec: 0.04, isHero: true },
    { id: 'europa',    name: 'Europa',    parent: 'Jupiter', parentKey: 'jupiter', root: jupiterRoot, parentScale: JUPITER_SCALE, orbitR: 1.82, r: 0.060, speed: 0.036, phase: 0.38, incl: -0.02, tint: '#f8f4ec', light: _jupiterLight, bounce: '#b88e64', bump: 1.15, spec: 0.38, isHero: true },
    { id: 'ganymede',  name: 'Ganymede',  parent: 'Jupiter', parentKey: 'jupiter', root: jupiterRoot, parentScale: JUPITER_SCALE, orbitR: 2.26, r: 0.092, speed: 0.024, phase: 3.65, incl: 0.015, tint: '#f0eae0', light: _jupiterLight, bounce: '#b88e64', bump: 1.30, spec: 0.14, isHero: true },
    { id: 'callisto',  name: 'Callisto',  parent: 'Jupiter', parentKey: 'jupiter', root: jupiterRoot, parentScale: JUPITER_SCALE, orbitR: 2.82, r: 0.084, speed: 0.015, phase: 5.75, incl: -0.01, tint: '#ebe3da', light: _jupiterLight, bounce: '#b88e64', bump: 1.45, spec: 0.08, isHero: true },
    // Saturn (all 7 major rounded moons, clearing Cassini F-ring r ~ 2.32; Enceladus peaks E-ring r ~ 2.68)
    { id: 'mimas',     name: 'Mimas',     parent: 'Saturn',  parentKey: 'saturn',  root: saturnRoot,  parentScale: SATURN_SCALE,  orbitR: 2.44, r: 0.036, speed: 0.062, phase: 1.85, incl: 0.026, tint: '#f0eee8', light: _saturnLight,  bounce: '#c2a876', bump: 1.25, spec: 0.22, isHero: true },
    { id: 'enceladus', name: 'Enceladus', parent: 'Saturn',  parentKey: 'saturn',  root: saturnRoot,  parentScale: SATURN_SCALE,  orbitR: 2.68, r: 0.044, speed: 0.048, phase: 0.52, incl: 0.008, tint: '#f8fcff', light: _saturnLight,  bounce: '#c2a876', bump: 1.10, spec: 0.48, isHero: true },
    { id: 'tethys',    name: 'Tethys',    parent: 'Saturn',  parentKey: 'saturn',  root: saturnRoot,  parentScale: SATURN_SCALE,  orbitR: 2.94, r: 0.054, speed: 0.038, phase: 3.15, incl: 0.018, tint: '#f2f0ec', light: _saturnLight,  bounce: '#c2a876', bump: 1.20, spec: 0.26, isHero: true },
    { id: 'dione',     name: 'Dione',     parent: 'Saturn',  parentKey: 'saturn',  root: saturnRoot,  parentScale: SATURN_SCALE,  orbitR: 3.24, r: 0.056, speed: 0.030, phase: 4.90, incl: -0.01, tint: '#f0eee8', light: _saturnLight,  bounce: '#c2a876', bump: 1.20, spec: 0.24, isHero: true },
    { id: 'rhea',      name: 'Rhea',      parent: 'Saturn',  parentKey: 'saturn',  root: saturnRoot,  parentScale: SATURN_SCALE,  orbitR: 3.62, r: 0.066, speed: 0.022, phase: 2.15, incl: 0.014, tint: '#edeae4', light: _saturnLight,  bounce: '#c2a876', bump: 1.20, spec: 0.22, isHero: true },
    { id: 'titan',     name: 'Titan',     parent: 'Saturn',  parentKey: 'saturn',  root: saturnRoot,  parentScale: SATURN_SCALE,  orbitR: 4.18, r: 0.106, speed: 0.014, phase: 5.55, incl: -0.02, tint: '#ffdf9c', light: _saturnLight,  bounce: '#c2a876', bump: 0.0,  spec: 0.0,  haze: '#f0a642', isHero: true },
    { id: 'iapetus',   name: 'Iapetus',   parent: 'Saturn',  parentKey: 'saturn',  root: saturnRoot,  parentScale: SATURN_SCALE,  orbitR: 4.92, r: 0.064, speed: 0.008, phase: 2.85, incl: 0.268, tint: '#f2eee6', light: _saturnLight,  bounce: '#c2a876', bump: 1.15, spec: 0.14, isHero: true },
    // Uranus (all 5 major rounded moons, inside 97.8-deg tilted uranus.root, clearing epsilon ring r ~ 2.04)
    { id: 'miranda',   name: 'Miranda',   parent: 'Uranus',  parentKey: 'uranus',  root: uranusRoot,  parentScale: URANUS_SCALE,  orbitR: 2.28, r: 0.048, speed: 0.056, phase: 1.40, incl: 0.072, tint: '#eaecf0', light: _uranusLight,  bounce: '#5ca0ac', bump: 1.25, spec: 0.20, isHero: false },
    { id: 'ariel',     name: 'Ariel',     parent: 'Uranus',  parentKey: 'uranus',  root: uranusRoot,  parentScale: URANUS_SCALE,  orbitR: 2.58, r: 0.066, speed: 0.042, phase: 3.25, incl: 0.010, tint: '#eef0f2', light: _uranusLight,  bounce: '#5ca0ac', bump: 1.20, spec: 0.24, isHero: false },
    { id: 'umbriel',   name: 'Umbriel',   parent: 'Uranus',  parentKey: 'uranus',  root: uranusRoot,  parentScale: URANUS_SCALE,  orbitR: 2.94, r: 0.064, speed: 0.030, phase: 5.10, incl: -0.01, tint: '#d4d6dc', light: _uranusLight,  bounce: '#5ca0ac', bump: 1.15, spec: 0.08, isHero: false },
    { id: 'titania',   name: 'Titania',   parent: 'Uranus',  parentKey: 'uranus',  root: uranusRoot,  parentScale: URANUS_SCALE,  orbitR: 3.38, r: 0.084, speed: 0.020, phase: 0.85, incl: -0.015, tint: '#eae6e2', light: _uranusLight, bounce: '#5ca0ac', bump: 1.20, spec: 0.16, isHero: false },
    { id: 'oberon',    name: 'Oberon',    parent: 'Uranus',  parentKey: 'uranus',  root: uranusRoot,  parentScale: URANUS_SCALE,  orbitR: 3.88, r: 0.080, speed: 0.013, phase: 2.60, incl: 0.010, tint: '#e4ddd8', light: _uranusLight,  bounce: '#5ca0ac', bump: 1.20, spec: 0.14, isHero: false },
    // Neptune (Triton orbits retrograde and strongly inclined)
    { id: 'triton',    name: 'Triton',    parent: 'Neptune', parentKey: 'neptune', root: neptuneRoot, parentScale: NEPTUNE_SCALE, orbitR: 2.22, r: 0.102, speed: -0.036, phase: 0.95, incl: 0.40, tint: '#f4e8e2', light: _neptuneLight, bounce: '#4678d0', bump: 1.10, spec: 0.30, isHero: true },
    // Pluto-Charon binary dwarf-planet pair (Charon is ~half Pluto's radius, tidally locked)
    { id: 'charon',    name: 'Charon',    parent: 'Pluto',   parentKey: 'pluto',   root: plutoRoot,   parentScale: PLUTO_SCALE,   orbitR: 3.10, r: 0.51,  speed: 0.044, phase: 0.45, incl: 0.12,  tint: '#e4ded8', light: _plutoLight,   bounce: '#9a7a64', bump: 1.20, spec: 0.14, isHero: true }
  ];

  const entries = [];
  for (const s of specs) {
    const plane = new T.Group();
    plane.name = `${s.name} orbit plane`;
    plane.rotation.set(s.incl, 0, s.incl * 0.4);
    const line = new T.LineLoop(unitRingGeo, orbitMat);
    line.scale.setScalar(s.orbitR);
    line.renderOrder = -2;
    plane.add(line);

    const mat = makeMoonMat(moonMaps[s.id], s);
    const mesh = new T.Mesh(s.geo || sphereGeo, mat);
    mesh.name = s.name;
    if (s.scale) mesh.scale.set(s.r * s.scale[0], s.r * s.scale[1], s.r * s.scale[2]);
    else mesh.scale.setScalar(s.r);
    plane.add(mesh);

    if (s.haze) {
      // Smooth Fresnel golden-amber haze + iconic Cassini detached pale-blue upper nitrogen haze ring (zero hard edge!)
      const hGeo = track(new T.SphereGeometry(1.16, 48, 32));
      const hMat = track(new T.ShaderMaterial({
        name: 'Titan layered haze',
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
        uniforms: { uSun: { value: s.light.clone().normalize() } },
        vertexShader: `
          varying vec3 vN; varying vec3 vV;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uSun;
          varying vec3 vN; varying vec3 vV;
          void main() {
            float ndv = clamp(dot(-vN, vV), 0.0, 1.0);
            // Solid Titan limb sits at sin(theta) = 1.0 / 1.16 -> ndv ~ 0.506
            float t = clamp(ndv / 0.506, 0.0, 1.0);
            float gold = pow(t, 4.2) * 0.62;
            float blue = exp(-pow((t - 0.64) / 0.12, 2.0)) * 0.34;
            float lit = 0.14 + 0.86 * smoothstep(-0.28, 0.38, dot(vN, uSun));
            vec3 col = vec3(0.96, 0.64, 0.24) * gold + vec3(0.46, 0.82, 1.0) * blue;
            float a = (gold + blue) * lit;
            gl_FragColor = vec4(col * lit, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
      }));
      const hMesh = new T.Mesh(hGeo, hMat);
      hMesh.renderOrder = 3;
      mesh.add(hMesh);
    }

    const plumes = makePlumeSystem(s.id, lean, track);
    if (plumes) mesh.add(plumes.group);

    // Initialize exact orbital position immediately so cross-domain jumps before first update() never land at (0,0,0)
    const ang0 = s.phase || 0;
    mesh.position.set(Math.cos(ang0) * s.orbitR, 0, Math.sin(ang0) * s.orbitR);
    mesh.rotation.y = -ang0 + Math.PI * 0.5;
    s.root.add(plane);
    entries.push({ ...s, plane, line, mesh, mat, plumes });
  }

  return {
    entries,
    orbitMat,
    update(orbitTime, fxTime, isFree) {
      orbitMat.opacity = isFree ? 0.135 : 0.045;
      for (const m of entries) {
        if (!m.root.visible) continue;
        const ang = m.phase + orbitTime * m.speed;
        m.mesh.position.set(Math.cos(ang) * m.orbitR, 0, Math.sin(ang) * m.orbitR);
        // Tidally locked face toward parent planet
        m.mesh.rotation.y = -ang + Math.PI * 0.5;
        if (m.mat?.uniforms?.uTime) m.mat.uniforms.uTime.value = fxTime;
        if (m.plumes) {
          m.plumes.group.visible = isFree;
          if (isFree) m.plumes.update(fxTime);
        }
      }
    },
    dispose() {
      for (const m of entries) m.plane.removeFromParent();
      for (const d of disposables) { try { d.dispose(); } catch {} }
    }
  };
}

// Strictly lazy-loaded NASA Public Domain 3D spacecraft & asteroid geek landmarks (Solar Free Flight only).
// Zero download, zero VRAM, and zero draw calls during the documentary or Star Map.
function makeGeekMissions({ assetRoot, scene, prepareModel = null }) {
  const root = new T.Group();
  root.name = 'NASA spacecraft geek landmarks (lazy)';
  root.visible = false;
  scene.add(root);

  const specs = [
    { id: 'parker',  name: 'Parker Solar Probe', sub: 'Sun · 2018-present',          file: 'parker.glb',  center: SUN_POS,       orbitR: SUN_RADIUS + 14.5, speed: 0.045, phase: 0.85, incl: 0.22, size: 2.1,  spinY: 0.06, maxVis: 95,  pinDist: 145 },
    { id: 'iss',     name: 'ISS',                sub: 'Low Earth orbit · 420 km',    file: 'iss.glb',     center: EARTH_DOT_POS, orbitR: 2.15,              speed: 0.095, phase: 2.05, incl: 0.90, size: 0.36, spinY: 0.04, maxVis: 14,  pinDist: 28 },
    { id: 'tess',    name: 'TESS',               sub: 'Transit & dip survey',        file: 'tess.glb',    center: EARTH_DOT_POS, orbitR: 4.85,              speed: 0.042, phase: 4.65, incl: 0.62, size: 0.56, spinY: 0.05, maxVis: 16,  pinDist: 38 },
    { id: 'jwst',    name: 'James Webb (JWST)',  sub: 'Sun-Earth L2 · Gaia pair',    file: 'jwst.glb',    pos: [EARTH_DOT_POS.x + 5.4, 2.0, EARTH_DOT_POS.z + 6.8], size: 1.05, spinY: 0.03, maxVis: 18, pinDist: 44 },
    { id: 'roman',   name: 'Nancy Grace Roman',  sub: 'Sun-Earth L2 · wide-field IR', file: 'roman.glb',  pos: [EARTH_DOT_POS.x + 7.2, 0.9, EARTH_DOT_POS.z + 8.6], size: 0.92, spinY: 0.03, maxVis: 18, pinDist: 48 },
    { id: 'bennu',   name: '101955 Bennu',       sub: 'OSIRIS-REx asteroid',         file: 'bennu.glb',   pos: [-16.0, 4.2, 106.0], size: 2.4, spinY: 0.14, maxVis: 80, pinDist: 115 },
    { id: 'rosetta', name: 'ESA Rosetta',        sub: 'Comet 67P · 2014-2016',       file: 'rosetta.glb', center: COMET67P_POS, orbitR: 2.95,               speed: 0.055, phase: 0.55, incl: 0.42, size: 1.05, spinY: 0.04, maxVis: 85,  pinDist: 145 },
    { id: 'juno',    name: 'Juno',               sub: 'Jupiter polar orbiter',       file: 'juno.glb',    center: JUPITER_POS,   orbitR: 20.4,              speed: 0.062, phase: 1.45, incl: 1.36, size: 1.95, spinY: 0.09, maxVis: 78,  pinDist: 140 },
    { id: 'cassini', name: 'Cassini-Huygens',    sub: 'Saturn · 1997-2017',          file: 'cassini.glb', center: SATURN_POS,    orbitR: 32.5,              speed: 0.048, phase: 3.65, incl: 0.58, size: 1.80, spinY: 0.04, maxVis: 95,  pinDist: 170 },
    { id: 'voyager', name: 'Voyager 1',          sub: 'Interstellar · >165 AU',      file: 'voyager.glb', pos: [-72.0, 24.0, 3995.0], size: 3.4, spinY: 0.025, maxVis: 220, pinDist: 4800 }
  ];

  const entries = specs.map(s => {
    const anchor = new T.Group();
    anchor.name = s.name;
    anchor.visible = false;
    if (s.pos) anchor.position.set(s.pos[0], s.pos[1], s.pos[2]);
    else {
      const a0 = s.phase || 0;
      const x0 = Math.cos(a0) * s.orbitR;
      const z0 = Math.sin(a0) * s.orbitR;
      const ci0 = Math.cos(s.incl || 0), si0 = Math.sin(s.incl || 0);
      anchor.position.set(s.center.x + x0, s.center.y + z0 * si0, s.center.z + z0 * ci0);
    }
    root.add(anchor);
    return { ...s, anchor, model: null, loaded: false, isMoving: !!s.center };
  });

  // Subtle dedicated glint key light + ambient fill so metallic gold-foil NASA GLBs read crisply anywhere in Solar Free Flight.
  // Keep permanently attached to scene (toggle intensity, never visible) so Three.js numHemiLights stays constant.
  const fillLight = new T.HemisphereLight(0xdce8ff, 0x2c241c, 0.0);
  scene.add(fillLight);

  let loadStarted = false;
  let disposed = false;
  let draco = null;
  const _box = new T.Box3();
  const _sz = new T.Vector3();
  const _cen = new T.Vector3();

  function ensureLoaded() {
    if (loadStarted || disposed) return;
    loadStarted = true;
    try {
      draco = new DRACOLoader();
      draco.setDecoderPath(assetRoot + 'draco/');
      draco.setDecoderConfig({ type: 'wasm' });
      const loader = new GLTFLoader();
      loader.setDRACOLoader(draco);
      const base = assetRoot + 'spacecraft/';
      for (const e of entries) {
        loader.load(base + e.file, (gltf) => {
          if (disposed) return;
          const m = gltf.scene;
          // Strip stray detached Maya proxy meshes floating far above the real NASA iss.glb (y = 40.8..41.3 vs ISS -2.8..15.5)
          if (e.id === 'iss') {
            const drop = [];
            m.traverse(ch => { if (ch.isMesh && /^(bendedtru|pCylinder)/i.test(ch.name || '')) drop.push(ch); });
            for (const ch of drop) {
              ch.parent?.remove(ch);
              ch.geometry?.dispose?.();
            }
          }
          m.updateMatrixWorld(true);
          _box.setFromObject(m);
          _box.getSize(_sz);
          _box.getCenter(_cen);
          const maxDim = Math.max(_sz.x, _sz.y, _sz.z) || 1;
          const sc = e.size / maxDim;
          m.scale.setScalar(sc);
          m.position.copy(_cen).multiplyScalar(-sc);
          m.traverse((ch) => {
            if (!ch.isMesh) return;
            if (ch.geometry && !ch.geometry.boundingSphere) ch.geometry.computeBoundingSphere();
            ch.frustumCulled = true;
            ch.castShadow = false;
            ch.receiveShadow = false;
            const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
            for (const mat of mats) {
              if (!mat) continue;
              // Without a heavy HDRI PMREM envMap, pure-metal PBR foils look black; soften slightly so details gleam.
              if (typeof mat.metalness === 'number' && mat.metalness > 0.50) mat.metalness = 0.45;
              if (typeof mat.roughness === 'number' && mat.roughness < 0.28) mat.roughness = 0.28;
              if (mat.emissive && mat.emissive.r + mat.emissive.g + mat.emissive.b < 0.02 && e.id !== 'bennu') {
                mat.emissive.setRGB(0.045, 0.045, 0.05);
              }
            }
          });
          m.traverse((ch) => {
            ch.updateMatrix();
            ch.matrixAutoUpdate = false;
          });
          e.anchor.add(m);
          e.model = m;
          // A model stays hidden until the host has uploaded its textures and buffers and linked its
          // programs (prepareModel): its first visible frame otherwise did all of that at once (TESS near
          // Earth 70-83 ms, Juno at Jupiter 35-47 ms). After 20 s it shows anyway, so a stalled prepare
          // never hides a spacecraft for good.
          const ready = () => { if (!disposed) e.loaded = true; };
          if (prepareModel) {
            Promise.race([Promise.resolve().then(() => prepareModel(m)), new Promise(r => setTimeout(r, 20000))]).then(ready, ready);
          } else ready();
        }, undefined, (err) => { console.warn('Spacecraft load failed:', e.file, err?.message || err); });
      }
    } catch (err) {
      console.warn('Mission loader init failed:', err?.message || err);
    }
  }

  function update(time, isFree, camera) {
    if (!isFree) {
      root.visible = false;
      fillLight.intensity = 0.0;
      return;
    }
    ensureLoaded();
    root.visible = true;
    fillLight.intensity = 0.95;
    for (const e of entries) {
      if (e.center) {
        const a = e.phase + time * e.speed;
        const x = Math.cos(a) * e.orbitR;
        const z = Math.sin(a) * e.orbitR;
        const ci = Math.cos(e.incl), si = Math.sin(e.incl);
        e.anchor.position.set(e.center.x + x, e.center.y + z * si, e.center.z + z * ci);
      }
      if (e.model) e.anchor.rotation.y = e.phase ? e.phase + time * e.spinY : time * e.spinY;
      const dist = camera ? camera.position.distanceTo(e.anchor.position) : Infinity;
      e.anchor.visible = e.loaded && dist < e.maxVis;
    }
  }

  function dispose() {
    disposed = true;
    draco?.dispose?.();
    root.traverse((ch) => {
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) {
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        for (const m of mats) m?.dispose?.();
      }
    });
    root.removeFromParent();
    fillLight.removeFromParent();
  }

  return { entries, ensureLoaded, update, dispose };
}

// Concentric ecliptic orbit-arc hairlines centered strictly on the Sun (SUN_POS).
function makeEclipticHairlines() {
  const root = new T.Group();
  root.name = 'Ecliptic orbit hairlines';
  root.position.copy(SUN_POS);
  const radTo = (p) => Math.hypot(p.x - SUN_POS.x, p.z - SUN_POS.z);
  const rings = [
    { r: radTo(MERCURY_POS),   tiltX:  0.008, tiltZ: -0.005, alpha: 0.045 },
    { r: radTo(VENUS_POS),     tiltX: -0.005, tiltZ:  0.004, alpha: 0.052 },
    { r: radTo(EARTH_DOT_POS), tiltX:  0.001, tiltZ:  0.000, alpha: 0.080 },
    { r: radTo(MARS_POS),      tiltX: -0.004, tiltZ:  0.003, alpha: 0.062 },
    { r: BELT_Z_MIN - SUN_POS.z, tiltX:  0.005, tiltZ:  0.004, alpha: 0.036 },
    { r: BELT_Z_MAX - SUN_POS.z, tiltX: -0.005, tiltZ:  0.003, alpha: 0.036 },
    { r: radTo(JUPITER_POS),   tiltX:  0.005, tiltZ: -0.004, alpha: 0.064 },
    { r: radTo(SATURN_POS),    tiltX: -0.005, tiltZ:  0.005, alpha: 0.068 },
    { r: radTo(URANUS_POS),    tiltX:  0.004, tiltZ: -0.003, alpha: 0.060 },
    { r: radTo(NEPTUNE_POS),   tiltX: -0.004, tiltZ:  0.004, alpha: 0.058 },
    { r: radTo(PLUTO_POS),     tiltX:  0.012, tiltZ: -0.006, alpha: 0.036 }
  ];
  const segments = 512;
  const geos = [];
  const mats = [];
  const ivory = new T.Color(PALETTE.ivory);

  for (let i = 0; i < rings.length; i++) {
    const spec = rings[i];
    const pts = new Float32Array(segments * 3);
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      pts[s * 3] = Math.cos(a) * spec.r;
      pts[s * 3 + 1] = 0;
      pts[s * 3 + 2] = Math.sin(a) * spec.r;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pts, 3));
    const mat = new T.ShaderMaterial({
      name: 'Ecliptic orbit hairline',
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: { value: ivory },
        uOpacity: { value: spec.alpha }
      },
      vertexShader: `
        varying float vDist;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDist = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vDist;
        void main() {
          float nearFade = smoothstep(3.0, 14.0, vDist);
          float farFade = smoothstep(7500.0, 1200.0, vDist);
          float a = uOpacity * nearFade * (0.30 + 0.70 * farFade);
          if (a < 0.001) discard;
          gl_FragColor = vec4(uColor, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    const loop = new T.LineLoop(geo, mat);
    loop.name = `Orbit hairline ${i + 1}`;
    loop.rotation.set(spec.tiltX, 0, spec.tiltZ);
    loop.renderOrder = -10;
    loop.frustumCulled = false;
    loop.updateMatrix();
    loop.matrixAutoUpdate = false;
    root.add(loop);
    geos.push(geo);
    mats.push(mat);
  }

  return {
    root,
    setBoost(mul = 1) {
      for (let i = 0; i < mats.length; i++) mats[i].uniforms.uOpacity.value = rings[i].alpha * mul;
    },
    dispose() {
      root.removeFromParent();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    }
  };
}

// Speed-gated faint interplanetary dust streaks that convey blistering multi-AU/s void crossings.
function makeSpeedStreaks(lean) {
  const count = lean ? 96 : 184;
  const rnd = random(30199);
  const seeds = new Float32Array(count * 2 * 3);
  const ends = new Float32Array(count * 2);
  const pos = new Float32Array(count * 2 * 3);
  for (let i = 0; i < count; i++) {
    const sx = rnd(), sy = rnd(), sz = rnd();
    const b0 = i * 6, b1 = b0 + 3;
    seeds[b0] = sx; seeds[b0 + 1] = sy; seeds[b0 + 2] = sz;
    seeds[b1] = sx; seeds[b1 + 1] = sy; seeds[b1 + 2] = sz;
    ends[i * 2] = 0;
    ends[i * 2 + 1] = 1;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new T.BufferAttribute(seeds, 3));
  geo.setAttribute('aEnd', new T.BufferAttribute(ends, 1));
  const mat = new T.ShaderMaterial({
    name: 'Interplanetary speed streaks',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uCamPos: { value: new T.Vector3() },
      uVelDir: { value: new T.Vector3(0, 0, -1) },
      uLen: { value: 0 },
      uAlpha: { value: 0 },
      uBox: { value: new T.Vector3(170, 110, 240) }
    },
    vertexShader: `
      attribute vec3 aSeed;
      attribute float aEnd;
      uniform vec3 uCamPos;
      uniform vec3 uVelDir;
      uniform float uLen;
      uniform vec3 uBox;
      varying float vFade;
      varying float vTone;
      void main() {
        vec3 rel = mod(aSeed * uBox - uCamPos, uBox) - 0.5 * uBox;
        // Keep central hero corridor completely unobstructed while streaks rush past the periphery.
        float rad = length(rel.xy / vec2(85.0, 55.0));
        float hole = smoothstep(0.14, 0.42, rad);
        vec3 edge = smoothstep(vec3(0.5), vec3(0.30), abs(rel / uBox));
        float boxFade = edge.x * edge.y * edge.z;
        float h = fract(sin(dot(aSeed.xy, vec2(127.1, 311.7))) * 43758.5453);
        vec3 wp = uCamPos + rel - uVelDir * (uLen * aEnd * (0.45 + 0.85 * h));
        vFade = hole * boxFade * (1.0 - aEnd * 0.92) * (0.45 + 0.55 * h);
        vTone = h;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      varying float vFade;
      varying float vTone;
      void main() {
        float a = uAlpha * vFade;
        if (a <= 0.002) discard;
        vec3 col = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.92, 0.78), vTone);
        gl_FragColor = vec4(col * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const lines = new T.LineSegments(geo, mat);
  lines.name = 'Interplanetary speed streaks';
  lines.frustumCulled = false;
  lines.visible = false;
  lines.renderOrder = 3;
  return {
    lines,
    update(camPos, velDir, speedAuS) {
      const f = smooth(0.32, 3.2, speedAuS);
      lines.visible = f > 0.005;
      if (!lines.visible) return;
      mat.uniforms.uCamPos.value.copy(camPos);
      mat.uniforms.uVelDir.value.copy(velDir);
      mat.uniforms.uLen.value = lerp(2.2, 34.0, f) * (1 + 0.35 * clamp((speedAuS - 3.2) / 14, 0, 1));
      mat.uniforms.uAlpha.value = f * 0.42;
    },
    dispose() { lines.removeFromParent(); geo.dispose(); mat.dispose(); }
  };
}

// Faint icy outer-Solar-System Kuiper Belt dust ring (30..50 AU, visible only in Solar Free Flight).
function makeKuiperBelt(lean) {
  const count = lean ? 220 : 480;
  const rnd = random(39501);
  const pos = new Float32Array(count * 3);
  const sz = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 2320 + Math.pow(rnd(), 0.78) * 1320;
    const incl = (rnd() + rnd() - 1.0) * 0.14;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = Math.sin(incl) * r;
    pos[i * 3 + 2] = Math.sin(a) * r;
    sz[i] = 1.2 + Math.pow(rnd(), 2.2) * 2.4;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new T.BufferAttribute(sz, 1));
  const mat = new T.ShaderMaterial({
    name: 'Kuiper Belt icy dust',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uColor: { value: new T.Color('#9ec4e8') } },
    vertexShader: `
      attribute float aSize;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = max(1.0, -mv.z);
        gl_PointSize = clamp(aSize * (1600.0 / (d + 800.0)), 1.0, 3.2);
        vA = smoothstep(5400.0, 900.0, d) * smoothstep(8.0, 60.0, d);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vA;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float a = exp(-r2 * 4.5) * vA * 0.24;
        gl_FragColor = vec4(uColor * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const pts = new T.Points(geo, mat);
  pts.name = 'Kuiper Belt dust';
  pts.position.copy(SUN_POS);
  pts.frustumCulled = false;
  pts.visible = false;
  pts.renderOrder = -8;
  return { pts, dispose() { pts.removeFromParent(); geo.dispose(); mat.dispose(); } };
}

function activeWaypointIndex(u) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < SOLAR_WAYPOINTS.length; i++) {
    const d = Math.abs(u - SOLAR_WAYPOINTS[i].uPeak);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

export async function createSolarScene({ lean = false, lens = null, load, maxAniso = 4, scene: providedScene = null, prepareModel = null } = {}) {
  const scene = providedScene || new T.Scene();
  if (!scene.name) scene.name = 'Solar System';
  scene.background = new T.Color(0.00061, 0.00092, 0.0025);

  // Subtle illustrative Cosmic Web filaments in the deep background (continuity tie-back to Act 1).
  // Rendered just after the 8K Milky Way skybox (-480) and behind every planet/Sun (0).
  // Pin strictly to infinity via rotation-only mat3(modelViewMatrix) and radial length(eye.xyz) so
  // fast Solar System flight (thousands of AU/s) never causes 1-frame parallax lag, Float32 jitter,
  // or point-size wobble while turning the camera.
  const yieldTick = () => new Promise(r => setTimeout(r, 12));
  const solarWeb = new DeepField({ seed: 148, count: lean ? 12000 : 28000, span: 180 });
  solarWeb.root.name = 'Solar System Subtle Cosmic Web';
  solarWeb.root.renderOrder = -420;
  solarWeb.root.material.depthTest = true;
  solarWeb.root.material.depthFunc = T.LessEqualDepth;
  solarWeb.root.material.depthWrite = false;
  solarWeb.root.material.vertexShader = solarWeb.root.material.vertexShader
    .replace(
      'vec4 eye=modelViewMatrix*vec4(position,1.);',
      'vec4 eye=vec4(mat3(modelViewMatrix)*(position+vec3(0.,4.,-22.)),1.);'
    )
    .replace(
      'float d=max(.00001,-eye.z);',
      'float d=max(.00001,length(eye.xyz));'
    )
    .replace(
      'gl_PointSize=ceil(radius*2.);',
      'gl_PointSize=radius*2.;'
    );
  solarWeb.root.material.needsUpdate = true;
  const _webBaseQuat = new T.Quaternion().setFromEuler(new T.Euler(-0.53, 0.74, 0, 'YXZ'));
  let _webOriented = false;
  solarWeb.root.quaternion.copy(_webBaseQuat);
  scene.add(solarWeb.root);
  await yieldTick();

  const pRoot = SITE.assetRoot + 'planets/';
  const aniso = Math.min(8, maxAniso);
  const ownedTextures = [];
  const wrapEqui = (t) => {
    if (!t) return null;
    t.wrapS = T.RepeatWrapping;
    t.wrapT = T.ClampToEdgeWrapping;
    t.anisotropy = aniso;
    return t;
  };

  const [
    jupiterMap, marsMapRaw, saturnMap, uranusMapRaw, neptuneMapRaw, venusMap, mercuryMap,
    rockColor, earthDayMap, earthCloudMap, moonMap, moonHeightMap, earthNightMap, earthWaterMap
  ] = await Promise.all([
    load(pRoot + 'jupiter-4k.webp', true, lean ? 1024 : 4096, { globe: true, anisotropy: aniso })
      .catch(() => load('space/jupiter.webp', true, lean ? 1024 : 2048, { globe: true, anisotropy: aniso })),
    load(pRoot + 'mars-4k.webp', true, lean ? 1024 : 4096, { globe: true, anisotropy: aniso }).catch(() => null),
    load(pRoot + 'saturn-4k.webp', true, lean ? 1024 : 4096, { globe: true, anisotropy: aniso }).catch(() => null),
    load(pRoot + 'uranus-2k.webp', true, lean ? 512 : 2048, { globe: true, anisotropy: aniso }).catch(() => null),
    load(pRoot + 'neptune-2k.webp', true, lean ? 512 : 2048, { globe: true, anisotropy: aniso }).catch(() => null),
    load(pRoot + 'venus-4k.webp', true, lean ? 1024 : 4096, { globe: true, anisotropy: aniso }).catch(() => null),
    load(pRoot + 'mercury-4k.webp', true, lean ? 1024 : 4096, { globe: true, anisotropy: aniso }).catch(() => null),
    load(SITE.matRoot + 'acg_granite001a-color.webp', true, 512, { tiled: true, anisotropy: Math.min(4, maxAniso) }).catch(() => null),
    load(lean ? 'space/earth-day-2k.webp' : 'space/earth-day.webp', true, lean ? 2048 : 4096, { globe: true, anisotropy: aniso })
      .catch(() => load('space/earth-day-2k.webp', true, 2048, { globe: true, anisotropy: aniso })),
    load('space/earth-clouds.webp', false, lean ? 1024 : 2048, { globe: true, anisotropy: aniso }),
    load('space/moon.webp', true, lean ? 1024 : 2048, { globe: true, anisotropy: aniso }),
    load('space/moon-height.webp', false, lean ? 1024 : 2048, { globe: true, anisotropy: Math.min(4, aniso) }).catch(() => null),
    load('space/earth-night.webp', true, lean ? 1024 : 2048, { globe: true, anisotropy: aniso }).catch(() => null),
    load('space/earth-water.webp', false, lean ? 512 : 1024, { globe: true, anisotropy: Math.min(4, aniso) }).catch(() => null)
  ]);

  // Stream Pluto now (used to construct Giant) and stream the 20 orbiting moon textures lazily after
  // scene creation so createSolarScene resolves fast without stalling Act 1 on parallel decodes.
  const mRoot = pRoot + 'moons/';
  const moonIds = [
    'io', 'europa', 'enceladus', 'titan', 'mimas', 'iapetus', 'ganymede', 'callisto',
    'triton', 'charon', 'tethys', 'dione', 'rhea', 'phobos', 'deimos',
    'miranda', 'ariel', 'umbriel', 'titania', 'oberon'
  ];
  const heroMoons = new Set([
    'io', 'europa', 'ganymede', 'callisto', 'enceladus', 'mimas', 'iapetus', 'triton'
  ]);
  const moonMaps = {};
  const moonLoading = new Map();
  let solarDisposed = false;
  moonMaps.pluto = wrapEqui(await load(mRoot + 'pluto.webp', true, lean ? 512 : 2048, { globe: true, anisotropy: aniso }).catch(() => null));

  wrapEqui(jupiterMap);
  wrapEqui(saturnMap);
  wrapEqui(venusMap);
  wrapEqui(mercuryMap);
  const neptuneMap = wrapEqui(neptuneMapRaw) || (() => { const t = makeNeptuneTexture(lean, aniso); ownedTextures.push(t); return t; })();
  const uranusMap = wrapEqui(uranusMapRaw) || (() => { const t = makeUranusTexture(lean, aniso); ownedTextures.push(t); return t; })();
  const marsMap = wrapEqui(marsMapRaw) || (() => { const t = makeMarsTexture(lean, aniso); ownedTextures.push(t); return t; })();

  // Realistic 5,772 K pure warm-white Sun as actually seen from space (not a fiery orange SDO false-colour ball).
  const sunDisposables = [];
  const trackSun = (o) => { if (o && typeof o.dispose === 'function') sunDisposables.push(o); return o; };
  const sun = makeStarAsset({
    radius: SUN_RADIUS,
    bpRp: 0.82,
    absG: 4.67,
    archetype: 'solar-g',
    lean,
    name: 'The Sun (Sol)',
    seed: 5772,
    diffraction: 0.14,
    starOrder: 1,
    coronaOrder: 2,
    track: trackSun
  });
  let lastSunNear = -1;
  let lastSunFilter = '';
  sun.root.position.copy(SUN_POS);
  applyCanonicalSun(sun, { near: 0.0 });
  await yieldTick();

  // Film-grade Giant shader calibration (keeps saltkit Giant untouched while curbing its 1.74x
  // direct blowout & bright haze so ACESFilmic preserves rich Hubble/Cassini belt saturation).
  // Optional luma-normalized 'tint' (Rec.709 luma of tint ~ 1) recolors the desaturated part of a
  // legacy enhanced-color map toward a measured true-color hue while keeping every cloud feature.
  // Default (1,1,1) is an exact no-op, so every planet without a tint renders as before.
  const gradeGiant = (g, { gain = 0.72, sat = 1.18, gamma = 1.12, hazeScale = 0.45, tint = [1, 1, 1] } = {}) => {
    const mat = g?.shell?.material;
    if (!mat?.fragmentShader) return g;
    mat.uniforms.uGrade = { value: new T.Vector4(gain, sat, gamma, hazeScale) };
    mat.uniforms.uGradeTint = { value: new T.Vector3(tint[0], tint[1], tint[2]) };
    mat.fragmentShader = mat.fragmentShader
      .replace('uniform float drift;', 'uniform float drift;\nuniform vec4 uGrade;\nuniform vec3 uGradeTint;')
      .replace(
        'vec3 col=texture2D(globe,vUV+vec2(drift,0.)).rgb;',
        'vec3 col=pow(max(texture2D(globe,vUV+vec2(drift,0.)).rgb,vec3(0.)),vec3(uGrade.z));float _gl=dot(col,vec3(.2126,.7152,.0722));col=max(vec3(0.),mix(vec3(_gl)*uGradeTint,col,uGrade.y))*uGrade.x;'
      )
      .replace(
        'c+=haze*light*fres*(.02+wrap*forward);',
        'c+=haze*uGrade.w*light*fres*(.02+wrap*forward);'
      );
    mat.needsUpdate = true;
    return g;
  };

  // Neptune true color: the classic 1989 Voyager 2 release was contrast/color enhanced (deep cobalt).
  // Irwin et al. 2024 (MNRAS 527, 11521) recalibrated Voyager/HST/VLT data: Neptune is a pale
  // greenish-azure only slightly bluer than Uranus, with a similar visible albedo (~0.44 vs ~0.49).
  // The map's cobalt chroma is reduced to 15 % and its luma re-tinted to that measured hue.
  const neptune = gradeGiant(new Giant({ map: neptuneMap, flatten: 0.983, haze: 0x76a9d2, lean }), { gain: 1.42, sat: 0.15, gamma: 0.94, hazeScale: 0.40, tint: [0.556, 1.09, 1.395] });
  neptune.shell.material.name = 'Neptune atmosphere';
  neptune.root.position.copy(NEPTUNE_POS);
  neptune.root.scale.setScalar(NEPTUNE_SCALE);
  neptune.root.rotation.set(0.24, -0.35, -0.49);

  const pluto = moonMaps.pluto
    ? gradeGiant(new Giant({ map: moonMaps.pluto, flatten: 0.999, haze: 0x425468, lean }), { gain: 0.78, sat: 1.08, gamma: 1.06, hazeScale: 0.25 })
    : makeInnerPlanetDot('Pluto', PLUTO_POS, 1.0, '#d8c4ae', _plutoLight);
  const plutoObj = pluto.root || pluto.mesh;
  plutoObj.position.copy(PLUTO_POS);
  plutoObj.scale.setScalar(PLUTO_SCALE);
  plutoObj.rotation.set(0.28, -2.05, -0.14);
  plutoObj.visible = false;
  if (pluto.shell) pluto.shell.material.name = 'Pluto surface';

  const uranus = gradeGiant(new Giant({ map: uranusMap, flatten: 0.977, haze: 0x5cc6d4, lean }), { gain: 0.72, sat: 0.92, gamma: 1.12, hazeScale: 0.30 });
  uranus.shell.material.name = 'Uranus atmosphere';
  const uranusRings = makeUranusRings(lean);
  uranus.root.add(uranusRings.mesh);
  uranus.root.position.copy(URANUS_POS);
  uranus.root.scale.setScalar(URANUS_SCALE);
  // Real 97.8-degree axial tilt (1986 Voyager 2 southern-summer solstice so all 5 imaged southern moon hemispheres face the Sun!).
  uranus.root.rotation.set(0.22, 0.30, -1.707);

  const saturn = gradeGiant(new Giant({ map: saturnMap, rings: true, flatten: 0.902, haze: 0xd8a85c, lean }), { gain: 0.72, sat: 0.92, gamma: 1.12, hazeScale: 0.28 });
  saturn.shell.material.name = 'Saturn atmosphere';
  if (saturn.rings) {
    saturn.rings.material.name = 'Saturn rings';
    // Unlit-face ring photometry: seen from the side away from the Sun, light only arrives by
    // diffuse transmission, so the optically thick B ring turns darkest while the thin C ring,
    // Cassini Division and A ring glow relatively brighter (Cassini ISS PIA07559, 2005). saltkit
    // used one flat 0.43 factor for every region; now it follows local optical depth (layer.a).
    const rm = saturn.rings.material;
    const from = 'float albedo=mix(.43,1.12,step(0.,v.y*sun.y));';
    if (rm.fragmentShader?.includes(from)) {
      rm.fragmentShader = rm.fragmentShader.replace(from,
        'float albedo=mix(.43*mix(1.55,.30,smoothstep(.10,.90,layer.a)),1.12,step(0.,v.y*sun.y));');
      rm.needsUpdate = true;
    }
  }
  if (saturn.strips) saturn.strips.anisotropy = maxAniso;
  saturn.root.position.copy(SATURN_POS);
  saturn.root.scale.setScalar(SATURN_SCALE);
  saturn.root.rotation.set(0.36, 0.24, -0.28);

  // Jupiter: chroma pulled back from the boosted orange-red grade (sat 1.04 -> 0.84) toward
  // natural-color Hubble OPAL renders (Simon et al. 2015, ApJ 812, 55); the Great Red Spot keeps
  // its orange hue. Luma and banding contrast are unchanged.
  const jupiter = gradeGiant(new Giant({ map: jupiterMap, flatten: 0.935, haze: 0xd8966c, lean }), { gain: 0.70, sat: 0.84, gamma: 1.12, hazeScale: 0.26 });
  jupiter.shell.material.name = 'Jupiter atmosphere';
  jupiter.root.position.copy(JUPITER_POS);
  jupiter.root.scale.setScalar(JUPITER_SCALE);
  jupiter.root.rotation.set(-0.18, 2.35, 0.14);

  const mars = gradeGiant(new Giant({ map: marsMap, flatten: 0.9935, haze: 0xc26e42, lean }), { gain: 0.78, sat: 1.10, gamma: 1.06, hazeScale: 0.42 });
  mars.shell.material.name = 'Mars atmosphere';
  mars.root.position.copy(MARS_POS);
  mars.root.scale.setScalar(MARS_SCALE);
  // Tilt Mars slightly forward so its crisp white north polar ice cap is visible.
  mars.root.rotation.set(0.46, 1.05, -0.34);

  await yieldTick();
  const belt = makeAsteroidBelt(lean, rockColor);
  belt.root.visible = false;
  for (const l of belt.lights) scene.add(l);
  await yieldTick();
  const distantEarth = makeDistantEarthMoon(lean, earthDayMap, earthCloudMap, moonMap, earthNightMap, earthWaterMap, moonHeightMap);
  const venus = venusMap
    ? gradeGiant(new Giant({ map: venusMap, flatten: 0.999, haze: 0xdca860, lean }), { gain: 0.68, sat: 1.18, gamma: 1.14, hazeScale: 0.36 })
    : makeInnerPlanetDot('Venus', VENUS_POS, 1.0, '#f0d8a8', _venusLight);
  const venusObj = venus.root || venus.mesh;
  venusObj.position.copy(VENUS_POS);
  venusObj.scale.setScalar(VENUS_SCALE);
  if (venus.shell) venus.shell.material.name = 'Venus atmosphere';

  const mercury = mercuryMap
    ? gradeGiant(new Giant({ map: mercuryMap, flatten: 0.999, haze: 0x161412, lean }), { gain: 0.78, sat: 1.04, gamma: 1.08, hazeScale: 0.12 })
    : makeInnerPlanetDot('Mercury', MERCURY_POS, 1.0, '#b8b0a6', _mercuryLight);
  const mercuryObj = mercury.root || mercury.mesh;
  mercuryObj.position.copy(MERCURY_POS);
  mercuryObj.scale.setScalar(MERCURY_SCALE);
  if (mercury.shell) mercury.shell.material.name = 'Mercury surface';
  const hairlines = makeEclipticHairlines();
  const moons = makeMoonSystem({
    lean, moonMaps,
    saturnRoot: saturn.root,
    jupiterRoot: jupiter.root,
    marsRoot: mars.root,
    uranusRoot: uranus.root,
    neptuneRoot: neptune.root,
    plutoRoot: plutoObj
  });
  const extraDisposables = [];
  const trackExtra = (o) => { if (o?.dispose) extraDisposables.push(o); return o; };
  await yieldTick();
  const planetExtras = makePlanetExtras({ lean, jupiter, saturn, plutoObj, neptune, uranus, track: trackExtra });
  await yieldTick();
  const ioEntry = moons.entries.find(e => e.id === 'io');

  // 1 Ceres (dwarf planet in the main asteroid belt, NASA Dawn HAMO mosaic with Occator bright salt spots)
  const ceresLight = new T.Vector3().subVectors(SUN_POS, CERES_POS).add(new T.Vector3(-40, 26, 40)).normalize();
  const ceresGeo = trackExtra(new T.SphereGeometry(1.0, lean ? 28 : 48, lean ? 20 : 32));
  const ceresMat = trackExtra(new T.ShaderMaterial({
    name: '1 Ceres Dawn shader',
    uniforms: { uMap: { value: null }, uHasMap: { value: 0.0 }, uSun: { value: ceresLight } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vWN; varying vec3 vWP;
      void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; vWN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }
    `,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uSun;
      varying vec2 vUv; varying vec3 vWN; varying vec3 vWP;
      void main() {
        vec3 n = normalize(vWN); vec3 v = normalize(cameraPosition - vWP);
        if (uHasMap > 0.5) {
          vec2 e = vec2(1.0/1024.0, 1.0/512.0);
          float hL = texture2D(uMap, vUv - vec2(e.x,0.0)).r, hR = texture2D(uMap, vUv + vec2(e.x,0.0)).r;
          float hD = texture2D(uMap, vec2(vUv.x, clamp(vUv.y-e.y,0.002,0.998))).r, hU = texture2D(uMap, vec2(vUv.x, clamp(vUv.y+e.y,0.002,0.998))).r;
          vec3 t = normalize(cross(abs(n.y)<0.99?vec3(0,1,0):vec3(1,0,0), n)); vec3 b = cross(n, t);
          n = normalize(n + (t*(hL-hR) + b*(hD-hU)) * 1.15);
        }
        float ndl = dot(n, uSun); float m = max(0.0, ndl); float ndv = max(0.02, dot(n, v));
        float disk = mix(m, 2.0*m/(m+ndv), 0.65);
        vec3 tex = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.45);
        gl_FragColor = vec4(tex * (disk * 1.48 * smoothstep(-0.08, 0.08, ndl) + 0.055), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const ceresMesh = new T.Mesh(ceresGeo, ceresMat);
  ceresMesh.name = '1 Ceres';
  ceresMesh.position.copy(CERES_POS);
  ceresMesh.scale.setScalar(CERES_SCALE);
  ceresMesh.rotation.y = -1.94;
  ceresMesh.visible = false;
  scene.add(ceresMesh);

  // Comet 67P/Churyumov-Gerasimenko (dual-tail: straight blue ion tail + curved golden dust tail)
  const comet67p = makeComet67P({ pos: COMET67P_POS, sunPos: SUN_POS, scale: COMET67P_SCALE, lean, track: trackExtra, makeRockGeo: makeRockGeometry });
  comet67p.root.visible = false;
  scene.add(comet67p.root);

  // Comet 1P/Halley (elongated Giotto dark nucleus, sunward jets, grand cyan-blue ion + golden dust tail)
  const halley = makeComet67P({ pos: HALLEY_POS, sunPos: SUN_POS, scale: HALLEY_SCALE, variant: 'halley', lean, track: trackExtra, makeRockGeo: makeRockGeometry });
  halley.root.visible = false;
  scene.add(halley.root);

  let ceresLoaded = false;
  function ensureCeresTex() {
    if (solarDisposed || ceresLoaded) return;
    ceresLoaded = true;
    void load(mRoot + 'ceres.webp', true, lean ? 512 : 1024, { globe: true, anisotropy: Math.min(4, aniso) })
      .then(raw => {
        const t = wrapEqui(raw);
        if (!t || solarDisposed) return;
        ceresMat.uniforms.uMap.value = t;
        ceresMat.uniforms.uHasMap.value = 1.0;
      })
      .catch(() => {});
  }

  function ensureMoonTex(id) {
    if (solarDisposed || moonMaps[id]) return Promise.resolve(moonMaps[id] || null);
    if (moonLoading.has(id)) return moonLoading.get(id);
    const w = lean ? (heroMoons.has(id) ? 512 : 256) : (heroMoons.has(id) ? 2048 : 1024);
    const p = load(mRoot + id + '.webp', true, w, { globe: true, anisotropy: aniso })
      .then(raw => {
        const t = wrapEqui(raw);
        if (!t || solarDisposed) return null;
        moonMaps[id] = t;
        const entry = moons.entries.find(e => e.id === id);
        const u = entry?.mesh?.material?.uniforms;
        if (u?.uMap && u?.uHasMap) {
          u.uMap.value = t;
          u.uHasMap.value = 1.0;
          if (u.uTexel && t.image?.width && t.image?.height) {
            u.uTexel.value.set(1 / t.image.width, 1 / t.image.height);
          }
        }
        return t;
      })
      .catch(() => null);
    moonLoading.set(id, p);
    return p;
  }

  // Stream the 20 orbiting moon textures only once Solar Free Flight is entered (the documentary
  // never visits any moon close-up, so skipping them during film avoids background decode/upload stalls).
  let moonStreamStarted = false;
  function startMoonStream() {
    if (moonStreamStarted || solarDisposed) return;
    moonStreamStarted = true;
    void (async () => {
      for (const id of moonIds) {
        if (solarDisposed) return;
        await new Promise(r => setTimeout(r, 75));
        if (solarDisposed) return;
        await ensureMoonTex(id);
      }
    })();
  }
  const missions = makeGeekMissions({ assetRoot: SITE.assetRoot, scene, prepareModel });
  const streaks = makeSpeedStreaks(lean);
  const kuiper = makeKuiperBelt(lean);

  scene.add(
    hairlines.root,
    kuiper.pts,
    streaks.lines,
    sun.root,
    mercuryObj,
    venusObj,
    distantEarth.root,
    mars.root,
    belt.root,
    jupiter.root,
    saturn.root,
    uranus.root,
    neptune.root,
    plutoObj
  );

  const bodies = [
    { c: SUN_POS.clone(), r: SUN_RADIUS + 1.8 },
    { c: MERCURY_POS.clone(), r: MERCURY_SCALE + 0.25 },
    { c: VENUS_POS.clone(), r: VENUS_SCALE + 0.30 },
    { c: EARTH_DOT_POS.clone(), r: EARTH_DOT_SCALE + 0.30 },
    { c: MARS_POS.clone(), r: MARS_SCALE + 0.28 },
    { c: JUPITER_POS.clone(), r: JUPITER_SCALE + 0.50 },
    { c: SATURN_POS.clone(), r: SATURN_SCALE + 0.80 },
    { c: URANUS_POS.clone(), r: URANUS_SCALE + 0.45 },
    { c: NEPTUNE_POS.clone(), r: NEPTUNE_SCALE + 0.45 },
    { c: PLUTO_POS.clone(), r: PLUTO_SCALE + 0.25 }
  ];

  const _wp = new T.Vector3();
  const _proj = new T.Vector3();
  const primaryBodies = [
    { id: 'sun',     name: 'SUN',     sub: '5,772 K · G2V · 109× Earth', kind: 'sun',    pos: SUN_POS,       r: SUN_RADIUS,      stopKey: 'sun' },
    { id: 'mercury', name: 'MERCURY', sub: '0.39 AU',       kind: 'planet', pos: MERCURY_POS,   r: MERCURY_SCALE,   stopKey: 'mercury' },
    { id: 'venus',   name: 'VENUS',   sub: '0.72 AU',       kind: 'planet', pos: VENUS_POS,     r: VENUS_SCALE,     stopKey: 'venus' },
    { id: 'earth',   name: 'EARTH',   sub: '1.00 AU · 1 moon', kind: 'planet', pos: EARTH_DOT_POS, r: EARTH_DOT_SCALE, stopKey: 'earth_solar' },
    { id: 'mars',    name: 'MARS',    sub: '1.52 AU · 2 moons', kind: 'planet', pos: MARS_POS,   r: MARS_SCALE,      stopKey: 'mars' },
    { id: 'jupiter', name: 'JUPITER', sub: '5.2 AU · 4 Galilean', kind: 'planet', pos: JUPITER_POS, r: JUPITER_SCALE, stopKey: 'jupiter' },
    { id: 'saturn',  name: 'SATURN',  sub: '9.5 AU · 7 moons', kind: 'planet', pos: SATURN_POS, r: SATURN_SCALE, stopKey: 'saturn' },
    { id: 'uranus',  name: 'URANUS',  sub: '19.2 AU · 5 moons', kind: 'planet', pos: URANUS_POS, r: URANUS_SCALE,   stopKey: 'uranus' },
    { id: 'neptune', name: 'NEPTUNE', sub: '30.1 AU · Triton', kind: 'planet', pos: NEPTUNE_POS, r: NEPTUNE_SCALE,  stopKey: 'neptune' },
    { id: 'pluto',   name: 'PLUTO',   sub: '39.5 AU · Charon', kind: 'planet', pos: PLUTO_POS,   r: PLUTO_SCALE,    stopKey: 'pluto' }
  ];

  function getBodyView(key) {
    if (key === 'solar' || key === 'overview') {
      // Sweeping elevated broadside showing the true vast separation across all 8 planets (Sun right -> Neptune far left).
      return { pos: [2250, 1480, 1780], target: [0, -10, 960], isMoon: false };
    }
    if (key === 'sun') return { pos: [21, 9.5, -140], target: [0, 0, -205], isMoon: false };
    if (key === 'mercury') return { pos: [MERCURY_POS.x - 1.5, MERCURY_POS.y + 0.44, MERCURY_POS.z + 2.2], target: [MERCURY_POS.x, MERCURY_POS.y, MERCURY_POS.z], isMoon: false };
    if (key === 'venus') return { pos: [VENUS_POS.x + 3.2, VENUS_POS.y + 0.9, VENUS_POS.z + 4.5], target: [VENUS_POS.x, VENUS_POS.y, VENUS_POS.z], isMoon: false };
    if (key === 'earth_solar') return { pos: [EARTH_DOT_POS.x + 4.8, EARTH_DOT_POS.y + 0.68, EARTH_DOT_POS.z - 2.1], target: [EARTH_DOT_POS.x, EARTH_DOT_POS.y, EARTH_DOT_POS.z], isMoon: false };
    if (key === 'mars') return { pos: [MARS_POS.x + 2.2, MARS_POS.y + 0.75, MARS_POS.z + 3.3], target: [MARS_POS.x, MARS_POS.y, MARS_POS.z], isMoon: false };
    if (key === 'ceres') { ensureCeresTex(); return { pos: [CERES_POS.x - 0.92, CERES_POS.y + 0.32, CERES_POS.z - 1.12], target: [CERES_POS.x, CERES_POS.y, CERES_POS.z], isMoon: false }; }
    if (key === 'comet67p') { missions.ensureLoaded(); return { pos: [COMET67P_POS.x + 18.5, COMET67P_POS.y + 5.8, COMET67P_POS.z - 2.5], target: [COMET67P_POS.x, COMET67P_POS.y, COMET67P_POS.z], isMoon: false }; }
    if (key === 'halley') return { pos: [HALLEY_POS.x + 30.0, HALLEY_POS.y + 8.5, HALLEY_POS.z - 4.5], target: [HALLEY_POS.x, HALLEY_POS.y, HALLEY_POS.z], isMoon: false };
    if (key === 'jupiter') return { pos: [JUPITER_POS.x - 42.0, JUPITER_POS.y + 16.0, JUPITER_POS.z + 58.0], target: [JUPITER_POS.x, JUPITER_POS.y, JUPITER_POS.z], isMoon: false };
    if (key === 'saturn') return { pos: [SATURN_POS.x + 44.0, SATURN_POS.y + 34.0, SATURN_POS.z + 78.0], target: [SATURN_POS.x, SATURN_POS.y, SATURN_POS.z], isMoon: false };
    if (key === 'uranus') return { pos: [URANUS_POS.x - 16.8, URANUS_POS.y + 6.2, URANUS_POS.z + 25.5], target: [URANUS_POS.x, URANUS_POS.y, URANUS_POS.z], isMoon: false };
    if (key === 'neptune') return { pos: [NEPTUNE_POS.x + 14.5, NEPTUNE_POS.y + 4.8, NEPTUNE_POS.z + 21.0], target: [NEPTUNE_POS.x, NEPTUNE_POS.y, NEPTUNE_POS.z], isMoon: false };
    if (key === 'pluto') return { pos: [PLUTO_POS.x - 0.62, PLUTO_POS.y + 0.28, PLUTO_POS.z + 0.92], target: [PLUTO_POS.x, PLUTO_POS.y, PLUTO_POS.z], isMoon: false };
    const mis = missions.entries.find(e => e.id === key);
    if (mis) {
      missions.ensureLoaded();
      const p = mis.anchor.position;
      const d = Math.max(0.75, mis.size * 2.15);
      // Offset radially outward from host planet when orbiting so camera never clips inside Earth/Mars/Jupiter/Saturn!
      if (mis.center) {
        const ox = p.x - mis.center.x, oy = p.y - mis.center.y, oz = p.z - mis.center.z;
        const ol = Math.hypot(ox, oy, oz) || 1;
        return { pos: [p.x + (ox / ol) * d * 0.92, p.y + (oy / ol) * d * 0.45 + d * 0.28, p.z + (oz / ol) * d * 0.92], target: [p.x, p.y, p.z], isMoon: mis.isMoving };
      }
      return { pos: [p.x - d * 0.55, p.y + d * 0.34, p.z + d * 0.85], target: [p.x, p.y, p.z], isMoon: mis.isMoving };
    }
    if (key === 'moon') {
      const mp = EARTH_DOT_POS.clone().addScaledVector(MOON_DOT_OFFSET, EARTH_DOT_SCALE);
      return { pos: [mp.x - 1.12, mp.y + 0.38, mp.z - 0.68], target: [mp.x, mp.y, mp.z], isMoon: true };
    }
    const m = moons.entries.find(e => e.id === key);
    if (m) {
      void ensureMoonTex(m.id);
      m.root.updateMatrixWorld(true);
      m.mesh.getWorldPosition(_wp);
      const wr = m.r * m.parentScale;
      const mult = m.id === 'enceladus' ? 4.65
        : m.id === 'europa' ? 4.05
        : m.id === 'triton' ? 4.05
        : m.id === 'io' ? 3.85
        : 3.45;
      const d = Math.max(0.46, wr * mult);
      // Place camera at a dramatic 3/4 terminator angle (sunlit face + glowing/shadowed limb against black space).
      const outX = _wp.x - m.root.position.x;
      const outZ = _wp.z - m.root.position.z;
      const outL = Math.hypot(outX, outZ) || 1;
      const tanX = -m.light.z, tanZ = m.light.x;
      const tanSign = (tanX * outX + tanZ * outZ) >= 0 ? 1 : -1;
      let vx, vy, vz;
      if (m.parentKey === 'uranus') {
        // Uranus is tilted 97.8 deg: point toward each moon's actual world-space SOUTH pole (Voyager 2 imaged hemisphere!)
        const me = m.mesh.matrixWorld.elements;
        const sl = Math.hypot(me[4], me[5], me[6]) || 1;
        const sx = -me[4] / sl, sy = -me[5] / sl, sz = -me[6] / sl;
        vx = sx * 0.62 + m.light.x * 0.34 + tanX * tanSign * 0.62;
        vy = sy * 0.62 + m.light.y * 0.25 + 0.16;
        vz = sz * 0.62 + m.light.z * 0.34 + tanZ * tanSign * 0.62;
      } else {
        const sunW = m.id === 'io' ? 0.44 : m.id === 'enceladus' ? 0.50 : m.id === 'iapetus' ? 0.72 : 0.62;
        const tanW = m.id === 'io' ? 0.76 : m.id === 'iapetus' ? 0.42 : 0.56;
        vx = m.light.x * sunW + tanX * tanSign * tanW + (outX / outL) * 0.24;
        // Frame Enceladus, Europa & Triton below equator so south-polar plumes erupt boldly above the bottom bar!
        vy = m.id === 'enceladus' ? -0.38 : m.id === 'europa' ? -0.36 : m.id === 'triton' ? -0.44 : (m.id === 'io' ? 0.08 : 0.18);
        vz = m.light.z * sunW + tanZ * tanSign * tanW + (outZ / outL) * 0.24;
      }
      const vl = Math.hypot(vx, vy, vz) || 1;
      return {
        pos: [_wp.x + (vx / vl) * d, _wp.y + (vy / vl) * d, _wp.z + (vz / vl) * d],
        target: [_wp.x, _wp.y, _wp.z],
        isMoon: true
      };
    }
    return null;
  }

  const _rayD = new T.Vector3();
  const _toP = new T.Vector3();
  function isOccludedBySphere(camPos, targetPos, sphereCenter, sphereR) {
    _rayD.subVectors(targetPos, camPos);
    const len = _rayD.length();
    if (len < 1e-4) return false;
    _rayD.divideScalar(len);
    _toP.subVectors(sphereCenter, camPos);
    const t = _toP.dot(_rayD);
    if (t <= 0 || t >= len) return false;
    const d2 = _toP.lengthSq() - t * t;
    return d2 < sphereR * sphereR;
  }

  const _lblPool = [];
  const _lblOut = [];
  const hostByPos = new Map();
  for (const b of primaryBodies) hostByPos.set(b.pos, b);

  const _focPos = new T.Vector3();
  function projectLabels(camera, width, height, { showAllMissions = false, focusKey = null } = {}) {
    _lblOut.length = 0;
    if (!camera) return _lblOut;
    let focR = 0, focDist = Infinity;
    if (focusKey) {
      const fm = getBodyMeta(focusKey);
      const fp = fm ? getBodyWorldPos(focusKey, _focPos) : null;
      if (fp && fm) { focR = fm.worldR * 1.04; focDist = camera.position.distanceTo(fp); }
    }
    const tanHalf = Math.tan(((camera.fov || 52) * 0.5) * (Math.PI / 180));
    let outIdx = 0;
    const push = (id, name, sub, kind, worldPos, worldR, stopKey) => {
      const dist = camera.position.distanceTo(worldPos);
      // Keep the actively focused hero clean without a floating label stamped above it
      if (focusKey && stopKey === focusKey && dist < Math.max(4, worldR * 9.5)) return;
      // Never stamp background Sun/planet/moon pins across the face of the currently focused hero sphere
      if (focR > 0 && dist > focDist + focR * 0.5 && isOccludedBySphere(camera.position, worldPos, _focPos, focR)) return;
      _proj.copy(worldPos).project(camera);
      if (_proj.z < -1 || _proj.z > 1) return;
      const screenR = worldR > 0 ? clamp((worldR / Math.max(0.1, dist * tanHalf)) * (height * 0.5), 4, 180) : 0;
      const x = (_proj.x * 0.5 + 0.5) * width;
      // Lift planet/Sun pins cleanly toward their top edge so labels never stamp over the planet's equator.
      const liftY = kind === 'moon' ? (screenR + 10) : clamp(screenR * 0.78 + 10, 14, 150);
      const y = (-_proj.y * 0.5 + 0.5) * height - liftY;
      if (x < -40 || x > width + 40 || y < 56 || y > height - 96) return;
      let slot = _lblPool[outIdx];
      if (!slot) {
        slot = { id: '', name: '', sub: '', kind: '', x: 0, y: 0, dist: 0, stopKey: '' };
        _lblPool[outIdx] = slot;
      }
      outIdx++;
      slot.id = id; slot.name = name; slot.sub = sub; slot.kind = kind;
      slot.x = x; slot.y = y; slot.dist = dist; slot.stopKey = stopKey;
      _lblOut.push(slot);
    };
    for (const b of primaryBodies) {
      // Hide SUN floating pin when already parked right beside the Sun so it never stamps over the solar disc
      if (b.id === 'sun' && camera.position.distanceTo(SUN_POS) < SUN_RADIUS * 6.0) continue;
      // Also hide distant background planet/Sun pins when occluded behind a much closer foreground planet
      const bd = camera.position.distanceTo(b.pos);
      let occ = false;
      for (const o of primaryBodies) {
        if (o === b) continue;
        if (camera.position.distanceTo(o.pos) < bd && isOccludedBySphere(camera.position, b.pos, o.pos, o.r * 0.98)) { occ = true; break; }
      }
      if (occ) continue;
      push(b.id, b.name, b.sub, b.kind, b.pos, b.r, b.stopKey);
    }
    // Show Earth's Moon when near Earth
    if (camera.position.distanceTo(EARTH_DOT_POS) < EARTH_DOT_SCALE * 22) {
      _wp.copy(EARTH_DOT_POS).addScaledVector(MOON_DOT_OFFSET, EARTH_DOT_SCALE);
      if (!isOccludedBySphere(camera.position, _wp, EARTH_DOT_POS, EARTH_DOT_SCALE * 0.98)) {
        push('moon', 'Moon', 'Earth', 'moon', _wp, EARTH_DOT_SCALE * 0.273, 'moon');
      }
    }
    // Show major moons when within 24 parent radii of their host planet (skipping moons behind their planet!)
    for (const m of moons.entries) {
      if (!m.root.visible) continue;
      if (camera.position.distanceTo(m.root.position) > m.parentScale * 24) continue;
      m.mesh.getWorldPosition(_wp);
      if (isOccludedBySphere(camera.position, _wp, m.root.position, m.parentScale * 0.96)) continue;
      push(m.id, m.name, m.parent, 'moon', _wp, m.r * m.parentScale, m.id);
    }
    // Geek spacecraft & asteroid landmarks: discoverable when nearby (or all shown when Missions toggle is on)
    for (const ms of missions.entries) {
      const dist = camera.position.distanceTo(ms.anchor.position);
      if (!showAllMissions && dist > (ms.id === 'rosetta' ? 58 : ms.pinDist)) continue;
      if (ms.center) {
        const host = hostByPos.get(ms.center);
        if (host && isOccludedBySphere(camera.position, ms.anchor.position, host.pos, host.r * 0.96)) continue;
      }
      push(ms.id, ms.name, ms.sub, 'mission', ms.anchor.position, ms.size * 0.55, ms.id);
    }
    // Dwarf planet Ceres & dual-tail Comets 67P / Halley: always discoverable from Solar System Overview when Labels are on
    const dCeres = camera.position.distanceTo(CERES_POS);
    if (showAllMissions || dCeres < 2200) push('ceres', 'Ceres', '2.77 AU · dwarf planet', 'comet', CERES_POS, CERES_SCALE, 'ceres');
    const dComet = camera.position.distanceTo(COMET67P_POS);
    if (showAllMissions || dComet < 3000) push('comet67p', 'Comet 67P', 'Rosetta · dual tail', 'comet', COMET67P_POS, 1.4, 'comet67p');
    const dHalley = camera.position.distanceTo(HALLEY_POS);
    if (showAllMissions || dHalley < 4500) push('halley', 'Comet 1P/Halley', '75-79 yr · dual tail', 'comet', HALLEY_POS, 2.4, 'halley');
    return _lblOut;
  }

  const routeRow = new Float64Array(ROUTE.size);
  const routeRowA = new Float64Array(ROUTE.size);
  const routeRowB = new Float64Array(ROUTE.size);
  const _velDir = new T.Vector3(0, 0, -1);
  let lastU = 0;
  let lastFree = false;
  let orbitsPaused = false;
  let orbitTimeAcc = 0;
  let lastOrbitWall = null;

  function update(uRaw, timeRaw, ctx = {}) {
    const u = clamp(Number.isFinite(uRaw) ? uRaw : 0, 0, 1);
    const time = Number.isFinite(timeRaw) ? timeRaw : 0;
    if (lastOrbitWall === null) {
      orbitTimeAcc = time;
    } else if (!orbitsPaused && !ctx.paused) {
      orbitTimeAcc += clamp(time - lastOrbitWall, 0, 0.25);
    }
    lastOrbitWall = time;
    lastU = u;

    const { camera, lens: activeLens, glare, sky, free = false, paused = false } = ctx;
    const isFree = !!free;
    lastFree = isFree;

    let zRef = camera ? camera.position.z : 2440;
    let routeSpeedAuS = 0;
    if (!isFree && camera) {
      const [x, y, z, dx, dy, fov, roll] = ROUTE.sample(u, routeRow, 0.0045 * smooth(0, 0.02, u) * smooth(1, 0.98, u));
      camera.position.set(x, y, z);
      camera.lookAt(_dir.set(x + dx, y + dy, z - 1));
      camera.rotateZ(roll);
      camera.fov = fov;
      const distOrigin = Math.hypot(x, y, z);
      camera.near = clamp(distOrigin * 0.0005, 0.01, 0.45);
      camera.far = Math.max(4800, distOrigin + 2800);
      zRef = z;
      // Exact analytic speed along the 16-second AU-calibrated linger-and-dash route.
      const du = 0.0025;
      const ua = Math.max(0, u - du), ub = Math.min(1, u + du);
      const a = ROUTE.sample(ua, routeRowA, 0.004);
      const b = ROUTE.sample(ub, routeRowB, 0.004);
      const dtSec = Math.max(1e-4, (ub - ua) * 16.0);
      const stepU = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const rMid = Math.hypot(x - SUN_POS.x, y - SUN_POS.y, z - SUN_POS.z);
      routeSpeedAuS = paused ? 0 : (stepU * localKmPerUnit(rMid) / dtSec) / KM_PER_AU;
      if (stepU > 1e-4) _velDir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).divideScalar(stepU);
      streaks.update(camera.position, _velDir, routeSpeedAuS);
    }

    const distSun = camera ? camera.position.distanceTo(SUN_POS) : Math.abs(zRef - SUN_POS.z);
    neptune.root.visible = isFree || zRef > 2100;
    plutoObj.visible     = isFree;
    uranus.root.visible  = isFree || zRef > 1345;
    saturn.root.visible  = isFree || zRef > 620;
    jupiter.root.visible = isFree || zRef > 288;
    const nearBelt = !camera || (Math.abs(zRef - 106) < 145 && Math.hypot(camera.position.x, camera.position.y) < 180);
    belt.root.visible    = (isFree && nearBelt) || (!isFree && u > 0.59 && u < 0.72);
    mars.root.visible    = isFree || zRef > -12;
    ceresMesh.visible    = isFree;
    if (isFree) {
      startMoonStream();
      ensureCeresTex();
      ceresMesh.rotation.y = -1.94 + time * 0.008;
    }
    comet67p.update(time, isFree);
    halley.update(time, isFree);
    venusObj.visible     = isFree || (u > 0.72 && u < 0.88);
    mercuryObj.visible   = isFree || (u > 0.75 && u < 0.88);

    // Fade Sun smoothly as Earth fills the frame so its diffraction spike never pops at the 44.0 s match-cut
    // and zero fullscreen solar shader overdraw runs behind opaque Earth.
    const sunVisFade = isFree ? 1.0 : (1.0 - smooth(0.88, 0.972, u));
    const sunActive = (sun.root.visible = sunVisFade > 0.004);
    kuiper.pts.visible = isFree;
    if (isFree) {
      distantEarth.setSunDir(_earthPhysSun);
      distantEarth.setClouds(0.62);
    } else {
      const euMix = smooth(0.80, 0.98, u);
      _earthSunTmp.copy(_earthSunDir).lerp(_europeSunDir, euMix).normalize();
      distantEarth.setSunDir(_earthSunTmp);
      // As the clouds clear, the unmasked ocean glint would balloon into a grey blob over the North Sea and
      // then pop down at the 44.0 s match-cut; hold it near the softer glint of the earth-gaia globe instead.
      distantEarth.setClouds(lerp(0.58, 0.0, smooth(0.78, 0.94, u)), lerp(1.0, 0.6, smooth(0.80, 0.92, u)));
    }
    const earthFade = isFree ? 1 : smooth(0.72, 0.77, u);
    const moonFade = isFree ? 1 : (1 - smooth(0.86, 0.95, u));
    distantEarth.fade(earthFade, time, moonFade);
    // Fade horizontal ecliptic hairlines near edge-on angles so they never slice like telephone wires across the Sun
    const elevFade = camera ? smooth(4.0, 26.0, Math.abs(camera.position.y)) : 1.0;
    const sunFade = camera ? smooth(SUN_RADIUS * 2.5, SUN_RADIUS * 6.5, camera.position.distanceTo(SUN_POS)) : 1.0;
    hairlines.setBoost((isFree ? 1.85 : 0.95) * (0.08 + 0.92 * elevFade) * (0.12 + 0.88 * sunFade));
    moons.update(orbitTimeAcc, time, isFree);
    missions.update(orbitTimeAcc, isFree, camera);

    if (sky?.set) {
      sky.set(0.72 - 0.14 * smooth(0.65, 0.95, u));
    }
    if (camera) {
      if (!_webOriented && ctx.galToEcliptic) {
        solarWeb.root.quaternion.copy(ctx.galToEcliptic).multiply(_webBaseQuat);
        _webOriented = true;
      }
      const vh = ctx.dimensions?.y || 914;
      const webGain = isFree ? 0.92 : 0.78 * smooth(0.0, 0.08, u) * (1 - smooth(0.80, 0.985, u));
      solarWeb.root.visible = webGain > 0.004;
      if (solarWeb.root.visible) solarWeb.sample(vh, webGain);
    }
    const targetLens = activeLens || lens;
    if (targetLens) {
      targetLens.bloom = 0.19 + 0.04 * smooth(0.84, 1.0, u);
      targetLens.exposure = 1.02 - 0.04 * smooth(0.78, 1.0, u);
      targetLens.grade?.set?.(1.02, 1.05, 0, 0.10);
      targetLens.sharpness = 0.24;
      if (targetLens.uniforms?.knee) {
        targetLens.uniforms.knee.value = 0.56 + 0.38 * smooth(0.76, 1.0, u);
      }
    }

    _sunLights[0].intensity = 14.0 + 0.0022 * Math.pow(Math.min(1800, distSun), 2);
    if (glare) {
      // Suppress lens glare right up close to the Sun or when viewing narrowband H-alpha / Coronagraph.
      const fMode = getGlobalStarFilter();
      const glareAllow = (sunActive && fMode === 'true') ? 1 : 0;
      glare.strength = glareAllow * 0.68 * smooth(56.0, 145.0, distSun) * sunVisFade * (isFree ? 1 : smooth(0.0, 0.14, u));
    }
    ctx.lights = sunActive ? _sunLights : [];

    const auSun = radiusToAu(distSun);
    const distEarthUnits = camera ? camera.position.distanceTo(EARTH_DOT_POS) : Math.abs(zRef - EARTH_DOT_POS.z);
    let distToEarthKm = Math.max(12_000, Math.abs(auSun - 1.0) * KM_PER_AU + (distEarthUnits < 25 ? distEarthUnits * 280_000 : 0));
    if (!isFree && u > 0.76) {
      const tel = TELEMETRY.sample(u, routeRowA, 0);
      distToEarthKm = lerp(distToEarthKm, tel[1], smooth(0.78, 0.96, u));
    }
    if (isFree && camera) {
      return {
        distToSunKm: auSun * KM_PER_AU,
        distToSunAu: auSun,
        distToEarthKm,
        speedHintKmS: clamp(distSun * 1.1e5, 40, 1.2e9),
        waypointIdx: -1,
        waypointLabel: 'SOLAR'
      };
    }
    const waypointIdx = activeWaypointIndex(u);
    void time;
    return {
      distToEarthKm,
      distToSunKm: auSun * KM_PER_AU,
      distToSunAu: auSun,
      speedHintKmS: routeSpeedAuS * KM_PER_AU,
      waypointIdx,
      waypointLabel: SOLAR_WAYPOINTS[waypointIdx]?.label || 'SOLAR'
    };
  }

  function before(uRaw, timeRaw, ctx = {}) {
    const u = clamp(Number.isFinite(uRaw) ? uRaw : lastU, 0, 1);
    const time = Number.isFinite(timeRaw) ? timeRaw : 0;
    const { camera, dimensions } = ctx;
    if (!camera) return;
    const height = Math.max(1, dimensions?.y ?? 1080);
    const distSun = camera.position.distanceTo(SUN_POS);

    if (sun.root.visible) {
      sun.body.rotation.y = time * 0.036;
      // Single canonical 5,772 K Sun (Harre & Heller 2021 #ffede6 true color, H-alpha, or Coronagraph).
      const nearSun = smooth(155, 54, distSun);
      const curFilter = getGlobalStarFilter();
      if (Math.abs(nearSun - lastSunNear) > 0.002 || curFilter !== lastSunFilter) {
        applyCanonicalSun(sun, { near: nearSun });
        lastSunNear = nearSun;
        lastSunFilter = curFilter;
      }
      const su = sun.bodyMat.uniforms;
      const sunTailFade = lastFree ? 1.0 : (1.0 - smooth(0.88, 0.972, u));
      const beaconBoost = curFilter === 'true' ? (0.34 * smooth(110, 260, distSun) + 0.62 * smooth(260, 1200, distSun)) : 0.0;
      su.uIntensity.value = (lerp(0.92, 0.96, nearSun) + beaconBoost) * sunTailFade;
      sun.coronaMat.uniforms.uIntensity.value = (curFilter === 'coronagraph' ? 1.05 : lerp(0.82, 0.78, nearSun) + (curFilter === 'true' ? 0.55 * smooth(140, 900, distSun) : 0.0)) * sunTailFade;
      sun.update(time, camera, height);
    }
    if (neptune.root.visible) {
      neptune.root.updateMatrixWorld();
      neptune.sample(time * 0.6, camera, _neptuneLight);
    }
    if (pluto.sample && plutoObj.visible) {
      plutoObj.updateMatrixWorld();
      pluto.sample(time * 0.05, camera, _plutoLight);
    }
    if (uranus.root.visible) {
      uranus.root.updateMatrixWorld();
      uranus.sample(time * 0.4, camera, _uranusLight);
      // Sync Uranus's custom thin ringlet shadow vector to Giant's local sun & eye vectors.
      uranusRings.mat.uniforms.uSun.value.copy(uranus.uniforms.sun.value);
      uranusRings.mat.uniforms.uEye.value.copy(uranus.uniforms.eye.value);
    }
    if (saturn.root.visible) {
      saturn.root.updateMatrixWorld();
      saturn.sample(time, camera, _saturnLight);
    }
    if (jupiter.root.visible) {
      jupiter.root.updateMatrixWorld();
      jupiter.sample(time, camera, _jupiterLight);
    }
    planetExtras.update(time, lastFree, camera, ioEntry?.mesh);
    if (mars.root.visible) {
      mars.root.updateMatrixWorld();
      mars.sample(time * 0.15, camera, _marsLight);
    }
    if (venus.sample && venusObj.visible) {
      venusObj.updateMatrixWorld();
      venus.sample(time * 0.08, camera, _venusLight);
    }
    if (mercury.sample && mercuryObj.visible) {
      mercuryObj.updateMatrixWorld();
      mercury.sample(time * 0.04, camera, _mercuryLight);
    }
    if (belt.root.visible) {
      belt.update(time, height);
    }
  }

  function dispose() {
    solarDisposed = true;
    belt.dispose();
    moons.dispose();
    ceresMesh.removeFromParent();
    comet67p.dispose();
    halley.dispose();
    planetExtras.dispose();
    for (const d of extraDisposables) { try { d.dispose(); } catch {} }
    missions.dispose();
    pluto.dispose();
    sun.root.removeFromParent();
    for (const d of sunDisposables) { try { d.dispose(); } catch {} }
    neptune.dispose();
    uranusRings.mesh.removeFromParent();
    uranusRings.geo.dispose();
    uranusRings.mat.dispose();
    uranus.dispose();
    saturn.dispose();
    jupiter.dispose();
    mars.dispose();
    for (const t of ownedTextures) { try { t.dispose(); } catch {} }
    venus.dispose();
    mercury.dispose();
    distantEarth.dispose();
    hairlines.dispose();
    kuiper.dispose();
    streaks.dispose();
    solarWeb.dispose();
    if (!providedScene) {
      scene.clear();
    }
  }

  function getBodyWorldPos(key, out = new T.Vector3()) {
    if (key === 'ceres') return out.copy(CERES_POS);
    if (key === 'comet67p') return out.copy(COMET67P_POS);
    if (key === 'halley') return out.copy(HALLEY_POS);
    if (key === 'moon') return out.copy(EARTH_DOT_POS).addScaledVector(MOON_DOT_OFFSET, EARTH_DOT_SCALE);
    const ms = missions.entries.find(e => e.id === key);
    if (ms) return out.copy(ms.anchor.position);
    const m = moons.entries.find(e => e.id === key);
    if (m) { m.root.updateMatrixWorld(true); return m.mesh.getWorldPosition(out); }
    const b = primaryBodies.find(p => p.id === key || p.stopKey === key);
    return b ? out.copy(b.pos) : null;
  }

  function getBodyMeta(key) {
    if (key === 'ceres') return { key, worldR: CERES_SCALE, isMoving: false, minDist: CERES_SCALE * 1.5, maxDist: 45 };
    if (key === 'comet67p') return { key, worldR: 1.15, isMoving: false, minDist: 1.8, maxDist: 110 };
    if (key === 'halley') return { key, worldR: 1.9, isMoving: false, minDist: 2.8, maxDist: 220 };
    if (key === 'moon') {
      const r = EARTH_DOT_SCALE * 0.273;
      return { key, worldR: r, isMoving: false, minDist: r * 1.48, maxDist: r * 36 };
    }
    const ms = missions.entries.find(e => e.id === key);
    if (ms) {
      const r = Math.max(0.28, ms.size * 0.55);
      return { key, worldR: r, isMoving: !!ms.isMoving, minDist: Math.max(0.55, r * 1.6), maxDist: Math.max(18, r * 42) };
    }
    const m = moons.entries.find(e => e.id === key);
    if (m) {
      const r = m.r * m.parentScale;
      return { key, worldR: r, isMoving: true, minDist: r * 1.45, maxDist: Math.max(r * 38, m.parentScale * 8.5) };
    }
    const b = primaryBodies.find(p => p.id === key || p.stopKey === key);
    if (b) {
      const isRinged = b.id === 'saturn' || b.id === 'uranus';
      return {
        key: b.stopKey,
        worldR: b.r,
        isMoving: false,
        minDist: b.r * (b.id === 'sun' ? 1.55 : 1.42),
        maxDist: b.r * (isRinged ? 22 : b.id === 'jupiter' ? 20 : 48)
      };
    }
    return null;
  }

  // Direct 3D screen-space pick on any Sun, planet, moon, or spacecraft (nearest to cursor wins).
  function pickBody(px, py, camera, width, height) {
    if (!camera || !width || !height) return null;
    const tanHalf = Math.tan(((camera.fov || 52) * 0.5) * (Math.PI / 180));
    let bestKey = null, bestName = '', bestScore = Infinity;
    const test = (key, name, wp, wr, padPx = 8) => {
      const dist = camera.position.distanceTo(wp);
      if (dist < 0.05) return;
      _proj.copy(wp).project(camera);
      if (_proj.z < -1 || _proj.z > 1) return;
      const sx = (_proj.x * 0.5 + 0.5) * width;
      const sy = (-_proj.y * 0.5 + 0.5) * height;
      const sr = (wr / Math.max(0.05, dist * tanHalf)) * (height * 0.5);
      const hitR = clamp(sr, 7, Math.max(width, height) * 0.65) + padPx;
      const dPx = Math.hypot(px - sx, py - sy);
      if (dPx <= hitR) {
        // Prefer moons/missions slightly over huge host planet when cursor sits right on them
        const score = dPx + dist * 0.0005;
        if (score < bestScore) { bestScore = score; bestKey = key; bestName = name; }
      }
    };
    for (const m of moons.entries) {
      if (!m.root.visible) continue;
      if (camera.position.distanceTo(m.root.position) > m.parentScale * 30) continue;
      m.mesh.getWorldPosition(_wp);
      if (isOccludedBySphere(camera.position, _wp, m.root.position, m.parentScale * 0.96)) continue;
      test(m.id, m.name, _wp, m.r * m.parentScale, 10);
    }
    for (const ms of missions.entries) {
      if (camera.position.distanceTo(ms.anchor.position) > (ms.id === 'rosetta' ? 160 : ms.pinDist)) continue;
      test(ms.id, ms.name, ms.anchor.position, ms.size * 0.72, 14);
    }
    if (camera.position.distanceTo(EARTH_DOT_POS) < EARTH_DOT_SCALE * 26) {
      _wp.copy(EARTH_DOT_POS).addScaledVector(MOON_DOT_OFFSET, EARTH_DOT_SCALE);
      test('moon', 'Moon', _wp, EARTH_DOT_SCALE * 0.273, 10);
    }
    if (ceresMesh.visible && camera.position.distanceTo(CERES_POS) < 2200) test('ceres', 'Ceres', CERES_POS, CERES_SCALE, 16);
    if (comet67p.root.visible && camera.position.distanceTo(COMET67P_POS) < 3000) test('comet67p', 'Comet 67P', COMET67P_POS, 3.2, 18);
    if (halley.root.visible && camera.position.distanceTo(HALLEY_POS) < 4500) test('halley', 'Comet 1P/Halley', HALLEY_POS, 4.5, 20);
    for (const b of primaryBodies) {
      test(b.stopKey, b.name, b.pos, b.r * (b.id === 'saturn' ? 1.15 : 1.0), 6);
    }
    return bestKey ? { key: bestKey, name: bestName } : null;
  }

  return {
    scene,
    update,
    before,
    bodies,
    projectLabels,
    getBodyView,
    getBodyWorldPos,
    getBodyMeta,
    pickBody,
    setOrbitsPaused(v) { orbitsPaused = !!v; return orbitsPaused; },
    get orbitsPaused() { return orbitsPaused; },
    sunPos: SUN_POS,
    radiusToAu,
    auToRadius,
    localKmPerUnit,
    updateStreaks(camera, velDir, speedAuS) {
      if (camera && velDir) streaks.update(camera.position, velDir, speedAuS);
    },
    dispose,
    report: () => ({ solar: 0, moons: moons.entries.length })
  };
}
