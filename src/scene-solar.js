// The outer to inner glide passes Neptune, Uranus, Saturn, Jupiter,
// the asteroid belt and Mars on the way to Earth and the Moon.

import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Giant } from '/saltkit/engine/giant.js';
import { disposeTree } from '/saltkit/engine/lifetime.js';
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { steadyLine, steadyPoints } from '/saltkit/engine/steady-marks.js';
import { makeCloudMotion } from './solar-clouds.js';
import { equatorKm, storyOrbit, setMoonScale, makeMoonFootprints } from './solar-moons.js';
import { makeSolarMap, makeSolarPassage, bindSolarPassage, galacticToChart } from './solar-passage.js';
import { makeHomeward } from './homeward.js';
import { makeOutward } from './outward.js';
import { journeySubject, HOMEWARD_SECONDS, OUTWARD_SECONDS } from './solar-clock.js';
import {
  EARTH_DOT_POS, EARTH_SUNLIGHT, LUNAR_FRAME, MOON_DOT_OFFSET, MOON_EARTHSHINE, MOON_EXPOSURE, MOON_SUNLIGHT, SOLAR_EUROPE_FRAME,
  SUN_POS, SUN_RADIUS, HOST_SHADOW_GLSL, MOON_SHADOW_GLSL,
  SUN_VISIBILITY_GLSL, makeSolarLight
} from './solar-light.js';
import { clamp, lerp, random, smooth } from '/saltkit/engine/math.js';
import { makeStarAsset, applyCanonicalSun, getGlobalStarFilter } from './star-assets.js';
import { ensureSunMaps, sunMapsMissed, sunTurnTowards, SUN_SPIN } from './sun-maps.js';
import { proveSun, renewSunCorona, sunImageState, sunMissing, sunView } from './sun-corona.js';
import { bodyLayer, earthLayer, withHeights } from './picture-caption.js';
import { FROM, OWN, drawn } from './proof-sources.js';
import { makeRings, RING_FRAGMENT, RINGS, ringLayer } from './saturn-rings.js';
import { JUPITER_GRADES, makeJupiterViews } from './jupiter-views.js';
import { makeReliefs, reliefUniforms, sunLatitude, RELIEF_GLSL, RELIEF_MOON_GLSL, RELIEF_PLANET_GLSL } from './planet-relief.js';
import { makePlumeSystem, makePlanetExtras, makeComet67P, uvToSphereNormal } from './scene-solar-fx.js';
import { JUPITER_2K, KM_PER_AU, PALETTE, SITE } from './config.js';
import { IMAGE_LIMIT } from './evidence-class.js';
import { ARRIVAL_LIMIT, askForArrival, attempt, either, optionalAsset, plainMap, twice, within } from './optional-asset.js';
import { createModelLoader, readyToShow } from './model-loader.js';
import { cloudsOfEarth, EARTH_CLOUDS, EARTH_WIND, waveVariance } from './earth-clouds.js';

// Names and places without a picture of their own. Nothing can be missing there.
const NO_PICTURE = /^(?:|solar|overview|(?:asteroid )?belt|comet67p|halley|LMC|SMC|M31|M33|(?:CL|GIANT_POS)_.+)$/;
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
// Planet radii share the Earth scale. The displayed Sun is compressed.
export { SUN_POS, EARTH_DOT_POS };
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
const EARTH_DOT_SCALE = 1.30;
const VENUS_POS            = new T.Vector3(-13.5,  0.15,  -83.0); //  0.72 AU
const VENUS_SCALE = 1.235;
const MERCURY_POS          = new T.Vector3(  7.5, -0.10, -119.0); //  0.39 AU
const MERCURY_SCALE = 0.498;

const BELT_Z_MIN = 61.0;  // ~2.2 AU
const BELT_Z_MAX = 151.0; // ~3.2 AU

// Extrapolate the incoming Europe shot to match pose and motion at the cut.
export function europeCut(t = 0) {
  const scale = EARTH_DOT_SCALE;
  const target = new T.Vector3(.18 + .18 * t, -.02 * t, 0);
  const eye = new T.Vector3(.22 + .16 * t, .16 - .1 * t, 3.15 - .89 * t);
  const distance = eye.distanceTo(target) * scale;
  const view = new T.Matrix4().lookAt(eye, target, new T.Vector3(0, 1, 0));
  const q = new T.Quaternion().setFromRotationMatrix(view)
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -.008 + .004 * t))
    .premultiply(SOLAR_EUROPE_FRAME);
  const e = new T.Euler().setFromQuaternion(q, 'YXZ');
  target.multiplyScalar(scale).applyQuaternion(SOLAR_EUROPE_FRAME).add(EARTH_DOT_POS);
  return [1, ...target, distance, T.MathUtils.radToDeg(e.y), -T.MathUtils.radToDeg(e.x), 42 - 3 * t, e.z];
}

const passage = { sun: SUN_POS, earth: EARTH_DOT_POS, auToRadius, radiusToAu, europeCut };
const ROUTE = makeSolarPassage(passage);
const CHART = makeSolarMap(passage);
const INNER = makeHomeward({ ...passage, ...CHART });
const OUTER = makeOutward({ ...passage, ...CHART });
const storySky = galacticToChart(CHART.alignment);

// Match each end of the Solar System flight to the galactic camera.
// A sky direction transformed by both cameras must land on the same pixel.
export function solarBoundary(inbound, aspect) {
  const shot = inbound ? INNER : OUTER;
  const row = shot.sample(inbound ? 0 : 1, new Float64Array(8), 0, aspect);
  const local = new T.Quaternion().setFromEuler(new T.Euler(row[5], row[4], row[7], 'YXZ'));
  const galactic = storySky.clone().invert().multiply(local);
  return { galactic, fov: row[6] };
}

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
const _north = new T.Vector3();
const _shotAngles = new T.Euler();
const _sunLights = [{ position: SUN_POS.toArray(), radius: SUN_RADIUS, color: 0xfff4e0, intensity: 16.0 }];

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

// The maps already contain clouds, bands and surface detail. Work on one
// linear-light sample, with a separate response for rocky and cloudy discs.
const planetFragment = `
  varying vec3 vLocal;
  varying vec2 vUV;
  uniform sampler2D globe;
  uniform vec3 sun, eye, haze;
  uniform float drift;
  uniform sampler2D strips;
  ${MOON_SHADOW_GLSL}
  uniform vec3 uBase, uTint;
  uniform vec4 uGrade;
  uniform float uStart;
  uniform vec3 uMinnaert, uSide;
  uniform float uOwnLight;
  #ifdef RELIEF
    ${RELIEF_GLSL}
  #endif
  void main() {
    vec3 p = vLocal * vec3(1., flatten, 1.);
    vec3 n = normalize(vLocal * vec3(1., 1. / flatten, 1.));
    vec3 v = normalize(eye - p);
    float mu = clamp(dot(n, v), 0., 1.);
    vec3 ray = uLocalSun.xyz - p;
    float invD = inversesqrt(dot(ray, ray));
    vec3 L = ray * invD;
    float nl = dot(n, L);
    float angular = uLocalSun.w * invD;
    #ifdef HAS_MAP
      vec2 uv = vUV + vec2(drift + uStart, 0.);
      #ifdef PLUTO_MAP
        // New Horizons did not see the entire southern hemisphere.
        // Match the footprint of the sharp mosaic and soften its border
        // into the existing low detail polar fill. Keep the read unwrapped.
        float x = fract(uv.x);
        float tongue = smoothstep(.290, .360, x) * (1. - smoothstep(.423, .580, x));
        float edge = .335 - .025 * smoothstep(.14, .55, x) * (1. - smoothstep(.76, .98, x)) - .126 * tongue;
        float cap = 1. - smoothstep(edge - .025, edge + .085, uv.y);
        float slot = (1. - smoothstep(.007, .036, abs(uv.y - .29)))
          * smoothstep(.29, .32, x) * (1. - smoothstep(.40, .43, x));
        vec3 tex = texture2D(globe, uv, max(4.8 * cap, 3.8 * slot)).rgb;
      #else
        vec3 tex = texture2D(globe, uv).rgb;
      #endif
    #else
      float theta = vUV.y + .00073 * sin(vUV.x * 100.53 + vUV.y * 100. + drift * 51.);
      float storm = .0148 * pow(max(0., sin(theta * 533. + 1.8 * sin(theta * 287.) + vUV.x * 18.85)), 3.);
      vec3 tex = texture2D(strips, vec2(theta, .75)).rgb + storm;
    #endif
    ${RELIEF_PLANET_GLSL}
    float y = dot(tex, vec3(.2126, .7152, .0722));
    // A raised contrast has a negative base.
    vec3 c = max(vec3(0.), uBase + uTint * (tex * uGrade.x + y * uGrade.y));
    float light = moonVisibility(p);
    #ifdef HAS_RING
      light *= ringVisibility(p);
    #endif
    // A Lommel-Seeliger component flattens the lit face of bare regolith.
    // Clouds have a stronger fall-off towards the limb and a soft terminator.
    float lit = solarCosine(dot(reliefN, L), angular);
    float disc = mix(lit, 2. * lit / (lit + max(.05, mu)), uGrade.z);
    float air = uGrade.w;
    float day = smoothstep(-angular - .12 * air, angular + .135 * air, nl);
    float rim = 1. - mu;
    float rim4 = rim * rim;
    rim4 *= rim4;
    float scatter = .065 * air;
    vec3 shade = vec3((scatter + (1. - scatter) * disc * reliefSun) * (1. - .43 * air * rim4));
    // Hubble's maps of the ice giants hold the reflectance with the measured
    // limb darkening divided out. Put the same law back, once per colour.
    // It was measured near full phase. An exponent below one grows without end
    // at the grazing limb, so hold it there. One above one darkens the limb to
    // the end, as on Venus. The colour fades towards the terminator, which
    // Hubble never sees.
    // In light from the side its exponents would bleach the lit limb. There a
    // second set with values above one lets the limb darken softly.
    // The angle is taken once, at the centre of the planet. Seen from close by,
    // the rays to the limb spread so far that a full disc would get both laws.
    if (uMinnaert.x > 0.) {
      float full = smoothstep(.72, .97, dot(normalize(eye), normalize(uLocalSun.xyz)));
      vec3 k = mix(uSide, mix(uMinnaert.yyy, uMinnaert, smoothstep(0., .4, lit)), full);
      shade = pow(vec3(lit), k) * pow(max(.05 + .4 * full * step(k, vec3(1.)), vec3(mu)), k - 1.);
    }
    float forward = max(0., -dot(v, L));
    float path = rim4 * (.25 + .75 * rim4);
    // A radar brings its own light. Its map has no night side and no shadow.
    // A soft limb alone tells the globe from a flat disc.
    c *= uOwnLight > .5 ? vec3(.62 + .38 * mu) : .004 + light * day * shade;
    c += haze * (light * air * path * (.095 + .34 * forward * forward)
      * smoothstep(-.14, .28, nl));
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The grade contains map colour, neutral luminance, regolith weight and air.
// The start sets the initial cloud longitude in turns. The Minnaert exponents
// for red, green and blue replace the general disc shading. The first set holds
// near full phase, the second in light from the side. ownLight ignores the Sun.
function gradePlanet(g, { grade, base = [0, 0, 0], tint = [1, 1, 1], start = 0, minnaert = [0, 0, 0], side = minnaert, ownLight = 0 }) {
  g.solarLight = makeSolarLight(g);
  const mat = g.shell.material;
  mat.uniforms.uGrade = { value: new T.Vector4(...grade) };
  mat.uniforms.uBase = { value: new T.Vector3(...base) };
  mat.uniforms.uTint = { value: new T.Vector3(...tint) };
  mat.uniforms.uStart = { value: start };
  mat.uniforms.uMinnaert = { value: new T.Vector3(...minnaert) };
  mat.uniforms.uSide = { value: new T.Vector3(...side) };
  mat.uniforms.uOwnLight = { value: ownLight };
  mat.fragmentShader = planetFragment;
  return g;
}

// Scale how far a measured map departs from its mean colour. Positions and
// shapes stay. The film gain is one constant per colour. It makes up for the
// tone curve of the film, which would bleach the measured colour.
const measured = (mean, contrast, film) => ({
  base: mean.map((v, c) => v * film[c] * (1 - contrast[c])), tint: contrast.map((k, c) => k * film[c])
});

// Radii are in kilometres from the planet centre, from the PDS Ring-Moon
// Systems tables. Optical depths, subpixel widths and colour are illustrative.
// Separate one-row maps keep the complete mip chains free from colour bleed.
// Saturn has measured profiles, see saturn-rings.js.
function makeUranusRings() {
  const size = 1024, equator = 25559, inner = 1.48, outer = 2.04;
  const pixels = new Uint8ClampedArray(size * 4);
  const start = equator * inner;
  const step = equator * (outer - inner) / size;
  // At full-disc scale even Epsilon is narrower than one pixel. Widen
  // the narrow components before filtering, keeping the inner ones dim.
  const bands = [
    [39600, 1750, .009], [41838, 42, .095], [42234, 42, .13], [42571, 42, .095],
    [44718, 56, .27], [45661, 58, .25], [47176, 48, .175], [47627, 48, .21],
    [48300, 50, .30], [50024, 44, .08], [51149, 96, .68]
  ];
  for (let i = 0; i < size; i++) {
    const k = i * 4;
    pixels[k] = 55;
    pixels[k + 1] = 56;
    pixels[k + 2] = 58;
  }
  for (const [centre, half, peak] of bands) {
    const lo = Math.max(0, Math.floor((centre - half - start) / step));
    const hi = Math.min(size, Math.ceil((centre + half - start) / step));
    for (let i = lo; i < hi; i++) {
      const d = Math.abs(start + step * (i + .5) - centre);
      pixels[i * 4 + 3] = 255 * peak * (1 - smooth(0, half, d));
    }
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), size, 1);
  map.name = 'Uranus radial profile';
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return { map, inner, outer };
}

// saturn holds the measured rings. Without it these are the drawn rings of Uranus.
function addPlanetRings(g, saturn, lean, ownedTextures) {
  const { map, inner, outer } = saturn || makeUranusRings();
  ownedTextures.push(saturn || map);
  const u = g.uniforms;
  u.uProfile = { value: map };
  u.uRingUV = { value: new T.Vector2(1 / (outer - inner), -inner / (outer - inner)) };
  g.shell.material.defines.HAS_RING = 1;
  const segments = saturn ? (lean ? 184 : 352) : (lean ? 160 : 280);
  const geo = new T.RingGeometry(inner, outer, segments, 1).rotateX(-Math.PI / 2);
  const mat = new T.ShaderMaterial({
    name: saturn ? 'Saturn rings' : 'Uranus rings',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    premultipliedAlpha: !!saturn,
    uniforms: u,
    vertexShader: `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: saturn ? RING_FRAGMENT : `
      varying vec3 vLocal;
      uniform vec3 eye;
      ${MOON_SHADOW_GLSL}
      uniform vec2 uRingUV;
      uniform sampler2D uProfile;
      void main() {
        float r = length(vLocal.xz);
        vec4 band = texture2D(uProfile, vec2(r * uRingUV.x + uRingUV.y, .5));
        if (band.a < .001) discard;
        vec3 sun = normalize(uLocalSun.xyz - vLocal);
        float light = globeVisibility(vLocal) * moonVisibility(vLocal);
        vec3 v = normalize(eye - vLocal);
        float mu = max(.055, abs(v.y));
        float density = 1. - pow(max(.0001, 1. - band.a), 1. / mu);
        // The front face points north. Use the actual side being drawn
        // even if the camera changes after the scene has been sampled.
        float pass = 1. - band.a;
        float back = max(0., -dot(v, sun));
        bool sunlit = gl_FrontFacing == (sun.y >= 0.);
        float lit = sunlit ? .81 + .26 * abs(sun.y) : .022 + 1.08 * pass * pass;
        lit += pass * back * back * back * back * .64;
        gl_FragColor = vec4(band.rgb * (.008 + light * lit), density);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = mat.name;
  // Rings name no picture. They reach far past the globe and would win against a nearer moon.
  mesh.userData.shows = saturn ? () => ringLayer(saturn.measured)
    : { illustrated: 'rings of Uranus', proof: drawn('the rings of Uranus', FROM.uranusRings, { note: 'The edges of the rings of Uranus follow published sizes, their texture does not.' }) };
  g.root.add(mesh);
}

// Procedural Mars: crisp multi-octave terracotta/ochre plains, dark basaltic basins,
// Valles Marineris canyon scar, micro-craters, and visible bright north polar ice cap.
// It is drawn in slices of a few rows. Each yield lets the running film draw a frame.
function* makeMarsTexture(lean, maxAniso) {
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
    if (y % 4 === 3) yield;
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
function makeRockGeometry(detail, seed, craters, globe = false) {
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
    if (globe) {
      // Retain Three's seam triangles and align the zero meridian with
      // SphereGeometry. Longitude repeats only at the map boundary.
      uv.setX(i, uv.getX(i) - .5);
    } else if (uv) {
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
        vAlpha = smoothstep(-66.0, -8.0, -d) * smoothstep(0.6, 3.2, d);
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
  // Colour and alpha both carry the profile, so the light is as narrow as its square.
  steadyPoints(material, { core: .211 });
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

function makeAsteroidBelt(lean, plainRock) {
  const nTotal = lean ? 460 : 1014;
  const heroCount = 14;
  const rnd = random(28139);
  const geoA = makeRockGeometry(lean ? 2 : 3, 101, lean ? 5 : 9);
  const geoB = makeRockGeometry(lean ? 2 : 3, 307, lean ? 5 : 11);
  const geoC = makeRockGeometry(lean ? 2 : 3, 619, lean ? 4 : 8);
  const regolithBump = makeFallbackRegolithBump();

  const material = new T.MeshStandardMaterial({
    name: 'Asteroid regolith PBR',
    map: plainRock,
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

  // This same key illuminates rocks and spacecraft. The distance law
  // is compressed, so use constant exposure and the true ray direction.
  const sunKey = new T.PointLight(0xffebd0, 6.8, 0, 0);
  sunKey.position.copy(SUN_POS);
  const fill = new T.HemisphereLight(0xb8ccf0, 0x3c342b, 0.54);

  const dust = makeZodiacalDust(lean);
  const root = new T.Group();
  root.name = 'Asteroid belt';
  root.add(rocksA, rocksB, rocksC, dust.points);
  // Keep lights attached directly to the parent scene (always visible) so toggling
  // belt.root.visible keeps the precompiled light counts unchanged.
  const lights = [sunKey, fill];
  let previousFade = 0;

  return {
    root,
    lights,
    setLightFade(fade) {
      if (fade === previousFade) return;
      previousFade = fade;
      // Reduce exposure outside the belt to preserve spacecraft detail.
      sunKey.intensity = lerp(6.8, 2.45, fade);
      fill.intensity = lerp(.54, .15, fade);
    },
    setMap(map) { material.map = map; },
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
function makeDistantEarthMoon(lean, plainEarth, noClouds, plainMoon) {
  const root = new T.Group();
  root.name = 'Distant Earth and Moon';
  root.position.copy(EARTH_DOT_POS);
  root.scale.setScalar(EARTH_DOT_SCALE);

  const moonCentre = EARTH_DOT_POS.clone().addScaledVector(MOON_DOT_OFFSET, EARTH_DOT_SCALE);
  const moonRadius = .2724;
  // The height map spans 22 km from black to white. The mean radius of the Moon is 1737.4 km.
  const LUNAR_SLOPE = 22 / 1737.4;
  const earthGeo = new T.SphereGeometry(1.0, lean ? 64 : 96, lean ? 44 : 64);
  const earthMat = new T.ShaderMaterial({
    name: 'Approach Earth',
    transparent: true,
    depthWrite: true,
    defines: {
      CLOUD_ALBEDO: EARTH_CLOUDS.albedo.toFixed(4),
      SUNLIGHT: EARTH_SUNLIGHT.toFixed(4),
      WAVES: waveVariance(EARTH_WIND).toFixed(6),
      CLOUD_INNER: Math.cos(EARTH_CLOUDS.gap.inner * Math.PI / 180).toFixed(6),
      CLOUD_OUTER: Math.cos(EARTH_CLOUDS.gap.outer * Math.PI / 180).toFixed(6),
      ...(lean ? {} : { CLOUD_RELIEF: 1 })
    },
    uniforms: {
      uDay: { value: plainEarth },
      uClouds: { value: noClouds },
      uHasClouds: { value: 0 },
      uNight: { value: null },
      uHasNight: { value: 0 },
      uWater: { value: null },
      uHasWater: { value: 0 },
      uSunPos: { value: SUN_POS },
      uSunRadius: { value: SUN_RADIUS },
      uMoonPos: { value: moonCentre },
      uMoonRadius: { value: moonRadius * EARTH_DOT_SCALE },
      uCloudGap: { value: new T.Vector4() },
      uAlpha: { value: 0 },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN, vLocalL, vLocalV;
      uniform vec3 uSunPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        vLocalN = normalize(normal);
        vLocalL = transpose(mat3(modelMatrix)) * (uSunPos - wp.xyz);
        vLocalV = transpose(mat3(modelMatrix)) * (cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uDay;
      uniform sampler2D uClouds;
      uniform float uHasClouds;
      uniform sampler2D uNight;
      uniform float uHasNight;
      uniform sampler2D uWater;
      uniform float uHasWater;
      ${SUN_VISIBILITY_GLSL}
      uniform vec3 uSunPos, uMoonPos;
      uniform float uSunRadius, uMoonRadius;
      uniform vec4 uCloudGap;
      uniform float uAlpha;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN, vLocalL, vLocalV;
      vec2 atlas(vec3 p) {
        return .5 + vec2(atan(-p.z, p.x) * .15915494, asin(clamp(p.y, -1., 1.)) * .31830989);
      }
      // Distance to the cloud layer, 6 km up, along a ray with this cosine.
      float climb(float mu) { return .00188 / (sqrt(mu * mu + .00188) + mu); }
      // The derivative of atlas() at q for a small step d. It has no jump at
      // the date line and none at a pole.
      vec2 slope(vec3 q, vec3 d) {
        float r = dot(q.xz, q.xz);
        if (r < 1.e-10) return vec2(0., length(d.xz) * .31830989); // at a pole every step leads away from it
        return vec2((d.x * q.z - d.z * q.x) * .15915494 / max(r, .0039),
          (r * d.y - q.y * dot(q.xz, d.xz)) * inversesqrt(r) * .31830989);
      }
      // Reflectance of the clouds at a point q of the layer, for a pixel that
      // covers x and y there. The clear sky over Europe is asked for at q too.
      float cloudShare(vec3 q) {
        return uHasClouds * CLOUD_ALBEDO * (1. - uCloudGap.w * smoothstep(CLOUD_OUTER, CLOUD_INNER, dot(q, uCloudGap.xyz)));
      }
      float cloudAt(float share, vec3 q, vec3 x, vec3 y) {
        if (share <= 0.) return 0.;
        return share * textureGrad(uClouds, atlas(q), slope(q, x), slope(q, y)).r;
      }
      void main() {
        vec3 n = normalize(vWorldN);
        vec3 v = normalize(cameraPosition - vWorldP);
        vec3 ray = uSunPos - vWorldP;
        vec3 L = normalize(ray);
        float visibility = sunlightFraction(ray, uSunRadius, uMoonPos - vWorldP, uMoonRadius);
        float ndl = dot(n, L);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        // Approximate the day, cloud and air terms of the following Globe
        // shot without allocating its optical or weather tables here.
        float daylight = smoothstep(-.18, .12, ndl) * visibility;
        float width = uSunRadius / length(ray);
        float lit = solarCosine(ndl, width);
        float phase = clamp(dot(L, v), -1., 1.);
        vec3 extinction = vec3(.079, .166, .39);
        vec3 sky = exp2(-extinction * inversesqrt(ndv * ndv + .004));
        vec3 source = exp2(-extinction * inversesqrt(lit * lit + .003));
        vec3 direct = source * (SUNLIGHT * visibility);
        vec3 ambient = vec3(.003, .005, .010) + vec3(.079, .140, .252) * daylight;
        vec3 surf = texture2D(uDay, vUv).rgb;
        // Same cloud layer as the next scene: reflectance at 6 km, and the
        // shadow where a ray to the Sun meets that layer. The displayed Sun is
        // wide. The ray points at the middle of the part above the horizon.
        vec3 p = normalize(vLocalN), sl = normalize(vLocalL), vl = normalize(vLocalV);
        float risen = ndl < width ? .5 * (ndl + width) : ndl;
        vec3 sun = normalize(sl + p * (risen - ndl));
        vec3 roof = normalize(p + vl * climb(ndv));
        vec3 eave = normalize(p + sun * climb(dot(p, sun)));
        vec3 roofX = dFdx(roof), roofY = dFdy(roof), eaveX = dFdx(eave), eaveY = dFdy(eave);
        float share = cloudShare(roof), cl = cloudAt(share, roof, roofX, roofY);
        float shade = risen > 0. ? cloudAt(cloudShare(eave), eave, eaveX, eaveY) : 0.;
        float above = cloudAt(cloudShare(p), p, dFdx(p), dFdy(p));
        // From 6 km up the horizon lies .0434 radian lower, so the rough tops
        // keep the part of the Sun that has set for a level surface. This ends
        // as soon as the whole Sun stands above that lower horizon. Less air
        // dims their light.
        float high = dot(roof, sl), over = dot(roof, vl);
        float top = solarCosine(high + .0217 * (1. - clamp((high + .0434) / width, -1., 1.)), width);
        vec3 thin = vec3(.046, .115, .18);
        vec3 sunCloud = exp2(-thin * inversesqrt(top * top + .0044)) * (SUNLIGHT * visibility);
        vec3 skyCloud = exp2(-thin * inversesqrt(over * over + .0044));
        float rise = 0.;
        #ifdef CLOUD_RELIEF
          // A step on the sphere, so that it holds at the poles too. Past the
          // terminator the relief gets no light, so nothing is read there. The
          // edge of the clear sky over Europe is no flank of a cloud.
          if (cl > 0. && high > -.03) rise = .7 * (cl - cloudAt(share, normalize(roof + .0027 * sl), roofX, roofY));
        #endif
        float water = uHasWater > .5 ? texture2D(uWater, vUv).r :
          smoothstep(.05, .22, surf.b - max(surf.r, surf.g));
        // A wind-roughened ocean gives a small, soft glint. Use the same
        // slope variance as the next scene and keep it off land and ice.
        float spec = 0.;
        if (water > .001 && ndl > 0.) {
          float c = max(.07, (ndv + ndl) * inversesqrt(max(.00001, 2. + 2. * phase)));
          float tilt = max(0., 1. / (c * c) - 1.);
          if (tilt < 12. * WAVES) {
            float f = 1. - sqrt(.5 * (1. + phase));
            float reflection = .02037 + .97963 * f * f * f * f * f;
            float d = reflection * exp(-tilt / WAVES) / (WAVES * max(.0001, c * c * c * c));
            spec = water * smoothstep(0., .09, ndl) * d / (4. * max(.14, ndv) + .35 * d);
            spec *= exp(-3. * (cl / ((1. - cl) * max(.2, ndv)) + shade / ((1. - shade) * max(.2, ndl))));
          }
        }
        vec3 ocean = vec3(.0014, .005, .015) * water * daylight;
        // Sunlight comes through the cloud towards the Sun, the light of the
        // sky through the cloud straight above the ground.
        vec3 beam = direct * lit;
        surf = min(surf, vec3(1.));
        vec3 ground = (surf + ocean / (beam + ambient)) * (beam * (1. - shade) + ambient * (1. - above)) + direct * spec;
        vec3 town = vec3(0.);
        if (uHasNight > .5) {
          float y = texture2D(uNight, vUv).r;
          float lamps = y * (.4 + 1.1 * y) * (1. - smoothstep(-.19, .035, ndl));
          town = mix(vec3(1., .38, .1), vec3(1., .74, .44), y) * lamps * 1.75;
        }
        vec3 white = vec3(.003, .005, .010) + vec3(.056, .085, .14) * daylight;
        float glow = 1.7225 + 1.7 * phase;
        glow = min(6., .2775 / (glow * sqrt(glow)));
        white += sunCloud * clamp(top + rise * smoothstep(-.03, .12, high), 0., 1.) * (1. + .25 * (1. - cl) * glow);
        vec3 air = .13 * (1. + phase * phase) * vec3(.62, .87, 1.225)
          * (1. - sky) * sqrt(source) * daylight;
        float limb = 1. - ndv;
        air += vec3(.0045, .018, .029) * (limb * limb * daylight);
        // Sunlit ground and cloud exchange light. What the cloud throws back
        // from a lamp lands elsewhere, so lamps only lose what it holds back.
        vec3 col = (ground / (1. - cl * surf) + town) * sky * (1. - cl)
          + cl * white * skyCloud + air * (1. - .5 * cl);
        // The auroral oval is an illustration, restricted to the dark poles.
        float lat = abs(vLocalN.y);
        if (lat > .80 && lat < .997 && ndl < .06) {
          float lon = atan(vLocalN.z, vLocalN.x);
          float wave = sin(lon * 2. + uTime * .05) + .6 * sin(lon * 5. - uTime * .08) + .3 * sin(lon * 17. + uTime * .2);
          float d = (lat - .918 - .005 * wave) / .016;
          float curtain = .55 + .22 * sin(lon + 1.3) + .12 * sin(lon * 11. + 3. * wave);
          float band = exp(-d * d) * (1. - smoothstep(-.32, .06, ndl)) * curtain;
          col += mix(vec3(.16, .84, .46), vec3(.42, .30, .70), smoothstep(.93, .96, lat)) * band * .11;
        }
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
  earthMesh.quaternion.copy(euQuat).multiply(euSpin0).premultiply(SOLAR_EUROPE_FRAME);
  root.add(earthMesh);

  const moonGeo = new T.SphereGeometry(moonRadius, lean ? 40 : 64, lean ? 28 : 44);
  const moonMat = new T.ShaderMaterial({
    name: 'Approach Moon',
    transparent: true,
    depthWrite: true,
    uniforms: {
      uMap: { value: plainMoon },
      uHeight: { value: null },
      uHasHeight: { value: 0 },
      uSunPos: earthMat.uniforms.uSunPos,
      uSunRadius: earthMat.uniforms.uSunRadius,
      uEarthPos: { value: EARTH_DOT_POS },
      uEarthRadius: { value: EARTH_DOT_SCALE },
      uPole: { value: new T.Vector3(0, 1, 0).applyQuaternion(LUNAR_FRAME) },
      ...reliefUniforms(),
      uAlpha: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldN, vLocalN;
      varying vec3 vWorldP;
      varying float vExposure;
      void main() {
        vUv = uv;
        // Exposed for Earth from seven lunar radii on, for the Moon within four.
        float away = distance(cameraPosition, modelMatrix[3].xyz) / (${moonRadius} * length(modelMatrix[0].xyz));
        vExposure = mix(${MOON_EXPOSURE}, 1., smoothstep(4., 7., away));
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        vLocalN = normal;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uHeight;
      uniform float uHasHeight;
      ${SUN_VISIBILITY_GLSL}
      uniform vec3 uSunPos, uEarthPos, uPole;
      uniform float uSunRadius, uEarthRadius;
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vWorldN, vLocalN;
      varying vec3 vWorldP;
      varying float vExposure;
      // Three samples around the centre recover both lunar height slopes.
      // Keep the footprint large enough for the current mip level and
      // taper the longitude term where meridians converge at each pole.
      vec3 lunarNormal(vec3 n) {
        vec2 spacing = 1. / vec2(textureSize(uHeight, 0));
        vec2 stepUV = max(spacing, min(.65 * fwidth(vUv), vec2(.015)));
        float a = texture2D(uHeight, vUv + stepUV * vec2(1., 0.)).r;
        float b = texture2D(uHeight, vUv + stepUV * vec2(-.5, .8660254)).r;
        float c = texture2D(uHeight, vUv + stepUV * vec2(-.5, -.8660254)).r;
        vec3 east = cross(uPole, n);
        float e = max(.14, length(east));
        east /= e;
        vec3 north = cross(n, east);
        vec2 grad = vec2((2. * a - b - c) / 3., (b - c) * .5773503);
        vec2 slope = ${LUNAR_SLOPE.toFixed(5)} * grad / (stepUV * vec2(6.2831853 * e, 3.1415927));
        return normalize(n - east * slope.x - north * slope.y);
      }
      ${RELIEF_GLSL}
      void main() {
        vec3 baseN = normalize(vWorldN);
        vec3 n = uHasHeight > .5 && uReliefShare < 1. ? lunarNormal(baseN) : baseN;
        vec3 v = normalize(cameraPosition - vWorldP);
        vec3 ray = uSunPos - vWorldP;
        vec3 L = normalize(ray);
        float visibleSun = sunlightFraction(ray, uSunRadius, uEarthPos - vWorldP, uEarthRadius);
        float angular = uSunRadius / length(ray);
        ${RELIEF_MOON_GLSL}
        float m = solarCosine(dot(n, L), angular);
        float ndv = max(.02, dot(n, v));
        float disc = mix(m, 2. * m / (m + ndv), .65);
        float phase = max(0., dot(v, L));
        float light = ${MOON_SUNLIGHT} * disc * (.65 + .24 * phase) * sunEdge * visibleSun;
        // Earthshine follows both the illuminated fraction of Earth as
        // seen from the Moon and the part of the Moon facing Earth.
        vec3 toEarth = normalize(uEarthPos - vWorldP);
        float earthLit = max(0., dot(baseN, toEarth)) * .5 * (1. - dot(toEarth, L));
        vec3 fill = vec3(.30, .54, .94) * ${MOON_EARTHSHINE} * (.22 + .78 * earthLit) * (.45 + .55 * ndv);
        vec3 col = reliefRead(uMap, q, vec2(0.)).rgb * (light + fill) * vExposure;
        gl_FragColor = vec4(col, uAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const moonMesh = new T.Mesh(moonGeo, moonMat);
  moonMesh.name = 'Approach Moon';
  moonMesh.position.copy(MOON_DOT_OFFSET);
  moonMesh.quaternion.copy(LUNAR_FRAME);
  root.add(moonMesh);

  // Draw only the thin annulus outside the solid Earth. The vertices lie on
  // the tangent circle in view space even when the centre moves off axis.
  const haloGeo = new T.RingGeometry(1, 1.026, lean ? 64 : 96, 1);
  const haloMat = new T.ShaderMaterial({
    name: 'Distant Earth halo',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uSunPos: earthMat.uniforms.uSunPos,
      uSunRadius: earthMat.uniforms.uSunRadius,
      uMoonPos: earthMat.uniforms.uMoonPos,
      uMoonRadius: earthMat.uniforms.uMoonRadius,
      uAlpha: earthMat.uniforms.uAlpha
    },
    vertexShader: `
      ${SUN_VISIBILITY_GLSL}
      uniform vec3 uSunPos, uMoonPos;
      uniform float uSunRadius, uMoonRadius;
      varying vec2 vAir;
      void main() {
        vec3 centre = modelViewMatrix[3].xyz;
        float radius = length(modelViewMatrix[0].xyz);
        float invDist = 1. / max(radius, length(centre));
        vec3 eye = -centre * invDist;
        vec3 ref = abs(eye.y) > .98 ? vec3(1., 0., 0.) : vec3(0., 1., 0.);
        vec3 right = normalize(cross(ref, eye));
        vec3 up = cross(eye, right);
        float s = min(.999, radius * invDist);
        vec3 radial = right * position.x + up * position.y;
        vec3 limb = s * eye + sqrt(1. - s * s) * radial;
        vec3 outward = transpose(mat3(viewMatrix)) * limb;
        vec3 point = modelMatrix[3].xyz + radius * outward;
        vec3 ray = uSunPos - point;
        float light = sunlightFraction(ray, uSunRadius, uMoonPos - point, uMoonRadius);
        vAir = vec2(length(position.xy) - 1., light * smoothstep(-.17, .28, dot(outward, normalize(ray))));
        gl_Position = projectionMatrix * vec4(centre + radius * limb, 1.);
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      varying vec2 vAir;
      void main() {
        float glow = vAir.y * exp2(-300. * vAir.x);
        gl_FragColor = vec4(vec3(.068, .27, .58), uAlpha * glow * .55);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const halo = new T.Mesh(haloGeo, haloMat);
  halo.name = 'Distant Earth halo';
  halo.renderOrder = 1;
  halo.userData.proof = drawn('the glow around Earth');
  root.add(halo);
  root.visible = false;

  return {
    root,
    get hasClouds() { return earthMat.uniforms.uHasClouds.value > 0; },
    setMaps(maps) {
      const earth = earthMat.uniforms, lunar = moonMat.uniforms;
      if (maps.day) earth.uDay.value = maps.day;
      if (maps.clouds) { earth.uClouds.value = maps.clouds; earth.uHasClouds.value = 1; }
      if (maps.night) { earth.uNight.value = maps.night; earth.uHasNight.value = 1; }
      if (maps.water) { earth.uWater.value = maps.water; earth.uHasWater.value = 1; }
      if (maps.moon) lunar.uMap.value = maps.moon;
      if (maps.height) { lunar.uHeight.value = maps.height; lunar.uHasHeight.value = 1; }
    },
    // Clear the sky over Europe, as the next scene does for its map.
    clearEurope(amount) {
      earthMat.uniforms.uCloudGap.value.set(euUp.x, euUp.y, euUp.z, clamp(amount, 0, 1));
    },
    fade(alpha, time = 0, moonFade = 1) {
      const a = clamp(alpha, 0, 1);
      root.visible = a > 0.002;
      earthMat.uniforms.uAlpha.value = a;
      earthMat.uniforms.uTime.value = time;
      const ma = a * clamp(moonFade, 0, 1);
      moonMesh.visible = ma > 0.004;
      moonMat.uniforms.uAlpha.value = ma;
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

// Real-texture orbiting major moons (20 bodies: all 18 non-Earth rounded/major moons + Phobos & Deimos).
function makeMoonSystem({ lean, planets }) {
  const disposables = [];
  const track = (o) => { if (o?.dispose) disposables.push(o); return o; };
  const sphereGeo = track(new T.SphereGeometry(1, lean ? 32 : 64, lean ? 24 : 44));
  const phobosGeo = track(makeRockGeometry(lean ? 2 : 3, 911, 5, true));
  const deimosGeo = track(makeRockGeometry(lean ? 2 : 3, 977, 4, true));
  const systems = new Map();

  // Match the USGS centres used by the volcanic plume system.
  const ioPele = uvToSphereNormal(.79089, .60394);
  const ioLoki = uvToSphereNormal(.64222, .42794);
  const ioTvashtar = uvToSphereNormal(.15686, .15133);
  const ioPillan = uvToSphereNormal(.82431, .56856);

  const makeMoonMat = spec => track(new T.ShaderMaterial({
    name: `Moon shader ${spec.id}`,
    defines: planets[spec.parentKey].uniforms.uProfile ? { HAS_RING: 1 } : {},
    uniforms: {
      ...spec.solarLight.moonUniforms(spec.scale),
      uMap: { value: null },
      uHasMap: { value: 0 },
      uCoverage: { value: spec.id === 'triton' ? 1 : spec.id === 'charon' ? -1 :
        spec.id === 'deimos' || spec.id === 'mimas' ? 2 : 0 },
      uSpec: { value: spec.spec ?? 0.0 },
      uMode: { value: spec.id === 'io' ? 1.0 : spec.id === 'titan' ? 2.0 : 0.0 },
      uTime: { value: 0.0 },
      uTint: { value: new T.Color(spec.tint) },
      uBounce: { value: new T.Color(spec.bounce) },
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
        vWorldN = transpose(mat3(viewMatrix)) * (normalMatrix * normal);
        vLocalN = normalize(normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uCoverage;
      uniform float uSpec;
      uniform float uMode;
      uniform float uTime;
      uniform vec3 uTint;
      ${HOST_SHADOW_GLSL}
      uniform vec3 uSunPos;
      uniform vec3 uBounce;
      uniform vec3 uIoH1;
      uniform vec3 uIoH2;
      uniform vec3 uIoH3;
      uniform vec3 uIoH4;
      varying vec2 vUv;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec3 vLocalN;

      float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
      float vent(vec3 offset, float radius) {
        return exp(-dot(offset, offset) / (radius * radius));
      }
      void main() {
        vec3 baseN = normalize(vWorldN);
        vec3 ln = normalize(vLocalN);
        float bias = 0.;
        if (uCoverage != 0.) {
          // Voyager and New Horizons cover only part of these worlds.
          // Vary the mip level smoothly across the joins between their pictures.
          float x = vUv.x;
          float y = vUv.y;
          if (uCoverage > 1.5) {
            // A narrow seam between the end columns of these two maps.
            float seam = abs(fract(x + .5) - .5);
            bias = 2.4 * (1. - smoothstep(.0008, .004, seam));
          } else if (uCoverage > 0.) {
            // The map of Triton already fades into the plain tone of the north, so its edge needs no blur.
            float margin = min(abs(x - .303), abs(x - .735));
            float joinDist = abs(y - x - .19);
            bias = 1.7 * (1. - smoothstep(0., .045, min(margin, joinDist)));
          } else {
            float top = .84 - .55 * smoothstep(.04, .44, min(x, .93 - x));
            float join = 1. - smoothstep(.012, .085, abs(y - top));
            float edge = .36 - .06 * (1. - smoothstep(0., .11, abs(x - .455)));
            float cap = 1. - smoothstep(edge - .025, edge + .09, y);
            bias = max(3.8 * join, 4.4 * cap);
          }
        }
        // The global mosaics contain shading. Leave their albedo intact
        // instead of interpreting bright ice or sulphur as raised terrain.
        vec3 tex = uHasMap > .5 ? texture2D(uMap, vUv, bias).rgb : vec3(.48);
        if (abs(uCoverage) == 1.) tex = mix(tex, vec3(luma(tex)), .22);
        vec3 v = normalize(cameraPosition - vWorldP);
        vec3 L = normalize(uSunPos - vWorldP);
        float sunlight = hostVisibility(vWorldP);
        float angular = uLocalSun.w / length(uLocalSun.xyz - uToHost * (vWorldP - uPlanetPos));
        float ndlBase = dot(baseN, L);
        float m = solarCosine(ndlBase, angular);
        float ndv = max(.02, dot(baseN, v));
        bool titan = uMode > 1.5 && uMode < 2.5;
        float lsMix = titan ? .18 : (uSpec > .2 ? .42 : .64);
        float disc = mix(m, 2. * m / (m + ndv), lsMix);
        float term = titan ? smoothstep(-.22, .18, ndlBase) : smoothstep(-angular, angular, ndlBase);
        vec3 toHost = normalize(uPlanetPos - vWorldP);
        float hostLit = max(0., dot(baseN, toHost)) * .5 * (1. - dot(toHost, L));
        vec3 fill = uBounce * (.016 + .076 * hostLit) * (.45 + .55 * ndv);
        vec3 col = tex * uTint * (disc * 1.18 * term * sunlight + fill);
        if (uSpec > .01) {
          vec3 h = normalize(L + v);
          float sp = pow(max(0., dot(baseN, h)), 28.) * smoothstep(-.04, .20, ndlBase) * uSpec;
          float ice = smoothstep(.18, .72, luma(tex));
          col += vec3(.92, .96, 1.) * sp * (.16 + .34 * ice) * sunlight;
        }

        if (uMode > .5 && uMode < 1.5) {
          // Io's thermal emission is an illustration in visible colours.
          float night = 1. - sunlight * smoothstep(-.26, .14, ndlBase);
          float dark = 1. - smoothstep(.024, .088, luma(tex));
          float caldera = dark * (1. - smoothstep(.78, .95, abs(ln.y)));
          float flick = .83 + .17 * sin(uTime * 2.1 + ln.x * 19. + ln.z * 23.);
          float h1 = vent(ln - uIoH1, .036) * 1.25;
          float h2 = vent(ln - uIoH2, .046) * 1.55;
          float h3 = vent(ln - uIoH3, .040) * 1.35;
          float h4 = vent(ln - uIoH4, .034) * 1.05;
          float hot = min((h1 + h2 + h3 + h4) * (.8 + .4 * caldera), 2.2) * flick;
          vec3 lava = mix(vec3(1., .26, .04), vec3(1., .78, .24), min(1., hot * .65));
          col += lava * hot * (.04 + .74 * night);
        }
        if (titan) {
          // Amber haze with a faint blue edge on the sunlit limb.
          float rim = 1. - clamp(dot(baseN, v), 0., 1.);
          float lit = .08 + .92 * sunlight * smoothstep(-.28, .36, ndlBase);
          float gold = pow(rim, 2.6) * lit * .39;
          float blue = pow(rim, 9.5) * lit * .24;
          col += vec3(.96, .64, .24) * gold + vec3(.46, .78, 1.) * blue;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));

  // Match local shadows to the planet scale even though the journey
  // compresses interplanetary space. Nominal solar radius from IAU B3.
  // https://arxiv.org/abs/1510.07674
  for (const [key, km] of Object.entries(equatorKm)) {
    const au = radiusToAu(CHART.positions[key].distanceTo(SUN_POS) / CHART.scale);
    planets[key].storyLight = { distance: au * KM_PER_AU / km, radius: 695700 / km };
  }
  let scaled = false;
  // Explore enlarges moons and brings their orbits closer for selection.
  const specs = [
    // Mars (irregular captured/impact triaxial bodies)
    { id: 'phobos',    name: 'Phobos',    parent: 'Mars',    parentKey: 'mars',    parentScale: MARS_SCALE,    orbitR: 1.56, r: 0.14,  scale: [1.22, 0.96, 0.84], speed: 0.090, phase: 1.55, incl: 0.04,  tint: '#ddd0c2', bounce: '#8c4c34', geo: phobosGeo, spec: 0.0, isHero: true },
    { id: 'deimos',    name: 'Deimos',    parent: 'Mars',    parentKey: 'mars',    parentScale: MARS_SCALE,    orbitR: 2.25, r: 0.095, scale: [1.18, 0.94, 0.86], speed: 0.048, phase: 0.55, incl: -0.05, tint: '#d6ccc0', bounce: '#8c4c34', geo: deimosGeo, spec: 0.0, isHero: false },
    // Jupiter (4 Galilean moons: Ganymede > Callisto > Io > Europa)
    { id: 'io',        name: 'Io',        parent: 'Jupiter', parentKey: 'jupiter', parentScale: JUPITER_SCALE, orbitR: 1.48, r: 0.068, speed: 0.052, phase: 2.65, incl: 0.01,  tint: '#fff8e2', bounce: '#b88e64', spec: 0.04, isHero: true },
    { id: 'europa',    name: 'Europa',    parent: 'Jupiter', parentKey: 'jupiter', parentScale: JUPITER_SCALE, orbitR: 1.82, r: 0.060, speed: 0.036, phase: 0.65, incl: -0.02, tint: '#e5e3ff', bounce: '#b88e64', spec: 0.38, isHero: true },
    { id: 'ganymede',  name: 'Ganymede',  parent: 'Jupiter', parentKey: 'jupiter', parentScale: JUPITER_SCALE, orbitR: 2.26, r: 0.092, speed: 0.024, phase: 2.86, incl: 0.015, tint: '#f0eae0', bounce: '#b88e64', spec: 0.14, isHero: true },
    { id: 'callisto',  name: 'Callisto',  parent: 'Jupiter', parentKey: 'jupiter', parentScale: JUPITER_SCALE, orbitR: 2.82, r: 0.084, speed: 0.015, phase: 5.75, incl: -0.01, tint: '#ebe3da', bounce: '#b88e64', spec: 0.08, isHero: true },
    // Saturn (all 7 major rounded moons, clearing Cassini F-ring r ~ 2.32; Enceladus peaks E-ring r ~ 2.68)
    { id: 'mimas',     name: 'Mimas',     parent: 'Saturn',  parentKey: 'saturn',  parentScale: SATURN_SCALE,  orbitR: 2.44, r: 0.036, speed: 0.062, phase: 1.05, incl: 0.026, tint: '#f0eee8', bounce: '#c2a876', spec: 0.22, isHero: true },
    { id: 'enceladus', name: 'Enceladus', parent: 'Saturn',  parentKey: 'saturn',  parentScale: SATURN_SCALE,  orbitR: 2.68, r: 0.044, speed: 0.048, phase: 1.57, incl: 0.008, tint: '#f8fcff', bounce: '#c2a876', spec: 0.48, isHero: true },
    { id: 'tethys',    name: 'Tethys',    parent: 'Saturn',  parentKey: 'saturn',  parentScale: SATURN_SCALE,  orbitR: 2.94, r: 0.054, speed: 0.038, phase: 3.15, incl: 0.018, tint: '#f2f0ec', bounce: '#c2a876', spec: 0.26, isHero: true },
    { id: 'dione',     name: 'Dione',     parent: 'Saturn',  parentKey: 'saturn',  parentScale: SATURN_SCALE,  orbitR: 3.24, r: 0.056, speed: 0.030, phase: 4.90, incl: -0.01, tint: '#f0eee8', bounce: '#c2a876', spec: 0.24, isHero: true },
    { id: 'rhea',      name: 'Rhea',      parent: 'Saturn',  parentKey: 'saturn',  parentScale: SATURN_SCALE,  orbitR: 3.62, r: 0.066, speed: 0.022, phase: 2.15, incl: 0.014, tint: '#edeae4', bounce: '#c2a876', spec: 0.22, isHero: true },
    { id: 'titan',     name: 'Titan',     parent: 'Saturn',  parentKey: 'saturn',  parentScale: SATURN_SCALE,  orbitR: 4.18, r: 0.106, speed: 0.014, phase: 5.55, incl: -0.02, tint: '#ffdf9c', bounce: '#c2a876', spec: 0.0,  haze: true, isHero: true },
    { id: 'iapetus',   name: 'Iapetus',   parent: 'Saturn',  parentKey: 'saturn',  parentScale: SATURN_SCALE,  orbitR: 4.92, r: 0.064, speed: 0.008, phase: 2.85, incl: 0.268, tint: '#f2eee6', bounce: '#c2a876', spec: 0.14, isHero: true },
    // Uranus (all 5 major rounded moons, inside the tilted uranus.root, clearing epsilon ring r ~ 2.04).
    // They circle clockwise about its IAU north pole, together with the planet's own rotation.
    { id: 'miranda',   name: 'Miranda',   parent: 'Uranus',  parentKey: 'uranus',  parentScale: URANUS_SCALE,  orbitR: 2.28, r: 0.048, speed: -0.056, phase: 0.72, incl: 0.072, tint: '#eaecf0', bounce: '#5ca0ac', spec: 0.20, isHero: false },
    { id: 'ariel',     name: 'Ariel',     parent: 'Uranus',  parentKey: 'uranus',  parentScale: URANUS_SCALE,  orbitR: 2.58, r: 0.066, speed: -0.042, phase: 3.25, incl: 0.010, tint: '#eef0f2', bounce: '#5ca0ac', spec: 0.24, isHero: false },
    { id: 'umbriel',   name: 'Umbriel',   parent: 'Uranus',  parentKey: 'uranus',  parentScale: URANUS_SCALE,  orbitR: 2.94, r: 0.064, speed: -0.030, phase: 5.10, incl: -0.01, tint: '#d4d6dc', bounce: '#5ca0ac', spec: 0.08, isHero: false },
    { id: 'titania',   name: 'Titania',   parent: 'Uranus',  parentKey: 'uranus',  parentScale: URANUS_SCALE,  orbitR: 3.38, r: 0.084, speed: -0.020, phase: 0.85, incl: -0.015, tint: '#eae6e2', bounce: '#5ca0ac', spec: 0.16, isHero: false },
    { id: 'oberon',    name: 'Oberon',    parent: 'Uranus',  parentKey: 'uranus',  parentScale: URANUS_SCALE,  orbitR: 3.88, r: 0.080, speed: -0.013, phase: 2.60, incl: 0.010, tint: '#e4ddd8', bounce: '#5ca0ac', spec: 0.14, isHero: false },
    // Neptune (Triton orbits retrograde and strongly inclined)
    { id: 'triton',    name: 'Triton',    parent: 'Neptune', parentKey: 'neptune', parentScale: NEPTUNE_SCALE, orbitR: 2.22, r: 0.102, speed: -0.036, phase: 1.65, incl: 0.40, tint: '#eeedf4', bounce: '#4678d0', spec: 0.30, isHero: true },
    // Pluto-Charon binary dwarf-planet pair (Charon is ~half Pluto's radius, tidally locked)
    { id: 'charon',    name: 'Charon',    parent: 'Pluto',   parentKey: 'pluto',   parentScale: PLUTO_SCALE,   orbitR: 3.10, r: 0.51,  speed: 0.044, phase: 5.28, incl: 0.12,  tint: '#e4ded8', bounce: '#9a7a64', spec: 0.14, isHero: true }
  ];
  const entries = [];
  for (const s of specs) {
    const { root, solarLight } = planets[s.parentKey];
    s.root = root;
    s.solarLight = solarLight;
    const plane = new T.Group();
    plane.name = `${s.name} orbit plane`;
    plane.rotation.set(s.incl, 0, s.incl * 0.4);
    if (!systems.has(s.root)) systems.set(s.root, []);
    systems.get(s.root).push({ r: s.orbitR, tiltX: s.incl, tiltZ: s.incl * .4, alpha: 1 });

    const mat = makeMoonMat(s);
    const mesh = new T.Mesh(s.geo || sphereGeo, mat);
    mesh.name = s.name;
    if (s.scale) mesh.scale.set(s.r * s.scale[0], s.r * s.scale[1], s.r * s.scale[2]);
    else mesh.scale.setScalar(s.r);
    plane.add(mesh);

    if (s.haze) {
      // The solid disc hides the back of Titan's haze.
      const hGeo = track(new T.SphereGeometry(1.07, 48, 32));
      const hMat = track(new T.ShaderMaterial({
        name: 'Titan layered haze',
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
        uniforms: mat.uniforms,
        defines: mat.defines,
        vertexShader: `
          varying vec3 vN; varying vec3 vV; varying vec3 vPoint;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            vPoint = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          ${HOST_SHADOW_GLSL}
          uniform vec3 uSunPos;
          varying vec3 vN; varying vec3 vV; varying vec3 vPoint;
          void main() {
            float t = clamp(dot(-vN, vV) / .356, 0., 1.);
            float gold = pow(t, 4.2) * .39;
            float h = (t - .60) / .235;
            float blue = exp(-h * h) * .21;
            vec3 L = normalize(uSunPos - vPoint);
            float lit = .08 + .92 * hostVisibility(vPoint) * smoothstep(-.28, .38, dot(normalize(vN), L));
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
      hMesh.userData.shows = { illustrated: 'haze of ' + s.name, proof: drawn('the haze of ' + s.name) };
      mesh.add(hMesh);
    }

    const plumes = makePlumeSystem(s.id, lean, track);
    if (plumes) {
      plumes.group.userData.shows = { illustrated: 'plumes of ' + s.name, proof: drawn('the plumes of ' + s.name, FROM.plumes[s.id]) };
      mesh.add(plumes.group);
    }

    // A centred zero meridian faces the planet at u = .5. The other
    // mosaics place the near side across the seam. Titan's cloud layer
    // has no reliable surface landmarks, so its longitude is illustrative.
    const centred = s.id === 'io' || s.id === 'triton' || s.id === 'charon' ||
      s.parentKey === 'uranus' || s.parentKey === 'mars';
    const meridian = centred ? Math.PI : 0;
    const ang0 = s.phase || 0;
    mesh.position.set(Math.cos(ang0) * s.orbitR, 0, Math.sin(ang0) * s.orbitR);
    mesh.rotation.y = -ang0 + meridian;
    s.root.add(plane);
    const { r, orbitR, speed, phase, scale } = s;
    entries.push({ ...s, meridian, plane, mesh, mat, plumes,
      story: storyOrbit(s), explore: { r, orbitR, speed, phase, scale } });
  }
  const footprints = makeMoonFootprints(entries, track);
  const guides = [];
  for (const [host, rings] of systems) {
    const line = makeOrbitGuides(rings, true);
    // Guide lines are no part of the planet. Like those of the planets they add nothing to a caption.
    line.userData.shows = () => null;
    track(line.geometry);
    track(line.material);
    host.add(line);
    guides.push(line);
  }

  return {
    entries,
    update(orbitTime, fxTime, isFree, camera, storySeconds) {
      const story = Number.isFinite(storySeconds);
      if (story !== scaled) {
        for (const m of entries) setMoonScale(m, story, sphereGeo);
        scaled = story;
      }
      if (story) orbitTime = storySeconds;
      for (const line of guides) {
        if (story) { line.visible = false; continue; }
        const host = line.parent;
        if (!host.visible) continue;
        const d = camera ? camera.position.distanceTo(host.position) / host.scale.x : 10;
        const fade = smooth(2.5, 5, d) * (1 - smooth(17, 40, d));
        line.visible = fade > .005;
        line.material.uniforms.uOpacity.value = fade * (isFree ? .065 : .017);
      }
      for (const m of entries) {
        if (!m.root.visible) continue;
        const ang = m.phase - orbitTime * m.speed;
        m.mesh.position.set(Math.cos(ang) * m.orbitR, 0, Math.sin(ang) * m.orbitR);
        // Each moon keeps the same face towards its parent.
        m.mesh.rotation.y = -ang + m.meridian;
        m.solarLight.addMoon(m);
        if (m.mat?.uniforms?.uTime) m.mat.uniforms.uTime.value = fxTime;
        if (m.plumes) {
          m.plumes.group.visible = isFree;
          if (isFree) m.plumes.update(fxTime);
        }
      }
      footprints.update(story);
    },
    dispose() {
      footprints.dispose();
      for (const m of entries) m.plane.removeFromParent();
      for (const line of guides) line.removeFromParent();
      for (const d of disposables) { try { d.dispose(); } catch {} }
    }
  };
}

// The Cassini asset has 306 rigid parts with separate copies of the same
// material. Only combine leaves with identical transforms and material data.
// Keep the first mesh in place so the anchor, bounds and spin stay intact.
function batchSpacecraft(gltf) {
  const { scene, parser, animations } = gltf;
  const definitions = parser?.json?.materials;
  if (!definitions || !parser.associations || animations?.length) return;
  const batches = new Map();
  scene.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.children.length) return;
    const { geometry, material } = mesh;
    if (Array.isArray(material) || !material.visible || material.transparent || material.transmission > 0
      || material.opacity !== 1 || material.alphaTest > 0) return;
    if (geometry.groups.length || geometry.drawRange.start || geometry.drawRange.count !== Infinity
      || Object.keys(geometry.morphAttributes).length) return;
    const def = definitions[parser.associations.get(material)?.materials];
    if (!def) return;
    const { name, ...properties } = def;
    const attributes = Object.entries(geometry.attributes).map(([key, attr]) =>
      [key, attr.itemSize, attr.normalized, attr.array.constructor.name]);
    const key = JSON.stringify([properties, material.type, material.vertexColors, material.flatShading,
      mesh.matrixWorld.elements, mesh.renderOrder, mesh.layers.mask, !!geometry.index, attributes]);
    let batch = batches.get(key);
    if (!batch) batches.set(key, batch = []);
    batch.push(mesh);
  });
  const retired = new Set();
  for (const batch of batches.values()) {
    if (batch.length < 2) continue;
    const merged = mergeGeometries(batch.map(part => part.geometry));
    if (!merged) continue;
    for (const part of batch) {
      retired.add(part.geometry);
      if (part !== batch[0]) {
        retired.add(part.material);
        part.removeFromParent();
      }
    }
    batch[0].geometry = merged;
  }
  if (!retired.size) return;
  // An unmerged part may still share an original material or buffer.
  scene.traverse(part => {
    retired.delete(part.geometry);
    if (Array.isArray(part.material)) {
      for (const mat of part.material) retired.delete(mat);
    } else retired.delete(part.material);
  });
  for (const item of retired) item.dispose();
}

// A simple shape takes the place of a model until it has arrived: a small craft with a
// dish and two solar panels, or a rock. Its longest side measures 1.
function makeStandIns() {
  const parts = [
    new T.BoxGeometry(0.20, 0.20, 0.26),
    new T.CylinderGeometry(0.13, 0.04, 0.07, 24).rotateX(Math.PI / 2).translate(0, 0, 0.165),
    new T.BoxGeometry(0.38, 0.012, 0.17).translate(-0.31, 0, 0),
    new T.BoxGeometry(0.38, 0.012, 0.17).translate(0.31, 0, 0)
  ];
  const craft = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  // Bennu is widest at its equator and narrows towards both poles in almost straight lines.
  const rock = new T.IcosahedronGeometry(0.5, 4);
  const at = rock.attributes.position, p = new T.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    const up = Math.abs(p.y) * 2;
    p.multiplyScalar(1 - 0.12 * up - 0.16 * up * (1 - up) - 0.025 * (1 + Math.sin(p.x * 17 + p.z * 11) * Math.sin(p.y * 13 - p.x * 7)));
    at.setXYZ(i, p.x, p.y, p.z);
  }
  rock.computeVertexNormals();
  const material = new T.MeshStandardMaterial({ name: 'Mission stand-in', color: 0x9a9ca0, roughness: 0.9, metalness: 0, emissive: 0x0b0b0d });
  return {
    make(e) {
      const mesh = new T.Mesh(e.id === 'bennu' ? rock : craft, material);
      mesh.name = 'Stand-in for ' + e.name;
      mesh.scale.setScalar(e.size);
      return mesh;
    },
    dispose() { for (const d of [craft, rock, material]) d.dispose(); }
  };
}

// Strictly lazy-loaded NASA Public Domain 3D spacecraft & asteroid geek landmarks (Solar Free Flight only).
// Zero download, zero VRAM, and zero draw calls during the documentary.
function makeGeekMissions({ assetRoot, scene, models, prepareModel = null }) {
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

  const standIns = makeStandIns();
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
    const standIn = standIns.make(s);
    anchor.add(standIn);
    return { ...s, anchor, standIn, asset: null, model: null, isMoving: !!s.center };
  });

  // Subtle dedicated glint key light + ambient fill so metallic gold-foil NASA GLBs read crisply anywhere in Solar Free Flight.
  // Keep permanently attached to scene (toggle intensity, never visible) so Three.js numHemiLights stays constant.
  const fillLight = new T.HemisphereLight(0xdce8ff, 0x2c241c, 0.0);
  scene.add(fillLight);

  const _box = new T.Box3();
  const _sz = new T.Vector3();
  const _cen = new T.Vector3();

  // Bring a new model to its size on the map and soften its materials.
  function fit(e, gltf) {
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
    batchSpacecraft(gltf);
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
    m.visible = false;
    e.anchor.add(m);
    return m;
  }

  // A model stays hidden behind its stand-in until the host has uploaded its textures and buffers and linked its
  // programs (prepareModel): its first visible frame otherwise did all of that at once (TESS near
  // Earth 70-83 ms, Juno at Jupiter 35-47 ms). After 20 s it shows anyway, so a stalled prepare
  // never hides a spacecraft for good.
  for (const e of entries) {
    e.asset = optionalAsset({
      request: twice(async signal => {
        const model = fit(e, await models.load(assetRoot + 'spacecraft/' + e.file, signal));
        return { model, whenFree: await readyToShow(() => prepareModel?.(model, scene)) };
      }),
      use({ model }) {
        e.model = model;
        model.visible = true;
        e.standIn.visible = false;
      },
      discard({ model, whenFree }) {
        model.visible = false;
        if (e.model === model) {
          e.model = null;
          e.standIn.visible = true;
        }
        whenFree(() => disposeTree(model, { closeImages: !T.Cache.enabled }));
      }
    });
  }
  /** Give every spacecraft back. A later visit loads it again. */
  function retire() {
    for (const e of entries) e.asset.forget();
    models.release();
  }

  function update(time, isFree, camera) {
    if (!isFree) {
      root.visible = false;
      fillLight.intensity = 0.0;
      return;
    }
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
      e.anchor.rotation.y = e.phase ? e.phase + time * e.spinY : time * e.spinY;
      const dist = camera ? camera.position.distanceTo(e.anchor.position) : Infinity;
      if (dist < e.maxVis * 2) e.asset.want();
      e.anchor.visible = dist < e.maxVis;
    }
  }

  function dispose() {
    retire();
    standIns.dispose();
    fillLight.removeFromParent();
    root.removeFromParent();
  }

  return { entries, update, retire, dispose };
}

// Share each circle across all the orbits of one host. The two basis
// vectors carry the original inclination and radius for each instance.
function makeOrbitGuides(rings, lunar) {
  const count = lunar ? 128 : 512;
  const circle = new Float32Array(count * 3);
  const x = new Float32Array(rings.length * 4);
  const z = new Float32Array(rings.length * 3);
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2;
    circle[i * 3] = Math.cos(a);
    circle[i * 3 + 2] = Math.sin(a);
  }
  const rotation = new T.Euler();
  const axis = new T.Vector3();
  for (let i = 0; i < rings.length; i++) {
    const { r, tiltX, tiltZ, alpha } = rings[i];
    rotation.set(tiltX, 0, tiltZ);
    axis.set(r, 0, 0).applyEuler(rotation).toArray(x, i * 4);
    x[i * 4 + 3] = alpha;
    axis.set(0, 0, r).applyEuler(rotation).toArray(z, i * 3);
  }
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(circle, 3));
  geo.setAttribute('aOrbitX', new T.InstancedBufferAttribute(x, 4));
  geo.setAttribute('aOrbitZ', new T.InstancedBufferAttribute(z, 3));
  geo.instanceCount = rings.length;
  const mat = new T.ShaderMaterial({
    name: lunar ? 'Moon orbits' : 'Ecliptic orbit hairlines',
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColour: { value: new T.Color(lunar ? 0xd8d4c8 : PALETTE.ivory) },
      uOpacity: { value: 1 },
      uLunar: { value: lunar }
    },
    vertexShader: `
      attribute vec4 aOrbitX;
      attribute vec3 aOrbitZ;
      uniform float uOpacity;
      uniform bool uLunar;
      varying float vAlpha;
      void main() {
        vec3 p = position.x * aOrbitX.xyz + position.z * aOrbitZ;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        vAlpha = uOpacity * aOrbitX.w;
        if (uLunar) {
          // Distance of the sight line from the planet centre, in radii.
          // Leave the entire disc and a short stretch beyond its limb clear.
          vec3 q = cross(modelViewMatrix[3].xyz, mv.xyz);
          vec3 axis = modelViewMatrix[0].xyz;
          float d2 = dot(q, q) / max(1.e-10, dot(mv.xyz, mv.xyz) * dot(axis, axis));
          vAlpha *= smoothstep(1.02, 1.48, d2);
        } else {
          float d = length(mv.xyz);
          vAlpha *= smoothstep(3., 14., d) * (1. - .70 * smoothstep(1200., 7500., d));
        }
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColour;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(uColour, vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const loop = new T.LineLoop(geo, mat);
  loop.name = mat.name;
  loop.renderOrder = lunar ? -2 : -10;
  // A smooth band one pixel wide. The line of the graphics interface crawls in steps when the camera moves.
  const band = steadyLine(loop);
  // The unit circle in position says nothing about the size of the orbits.
  band.geometry.boundingSphere = new T.Sphere(new T.Vector3(), Math.max(...rings.map(({ r }) => r)));
  // Circles through the places of the stage. No orbit from a catalogue is behind them.
  band.userData.proof = drawn(`the orbits of the ${lunar ? 'moons' : 'planets'}`, OWN, { note: `The orbits of the ${lunar ? 'moons' : 'planets'} are simple circles and not to scale.`, at: { still: true, thin: true } });
  return band;
}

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
  const loop = makeOrbitGuides(rings, false);
  root.add(loop);
  return {
    root,
    setBoost(mul = 1) {
      root.visible = mul > .005;
      loop.material.uniforms.uOpacity.value = mul;
    },
    dispose() {
      root.removeFromParent();
      loop.geometry.dispose();
      loop.material.dispose();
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
        vA = smoothstep(-5400.0, -900.0, -d) * smoothstep(8.0, 60.0, d);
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
  steadyPoints(mat, { core: .236 });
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

export async function createSolarScene({
  lean = false, small = lean, lens = null, renderer = null, load, maxAniso = 4, scene: providedScene = null, prepareModel = null, redraw = () => {},
  models = createModelLoader({ draco: SITE.assetRoot + 'draco/' })
} = {}) {
  const scene = providedScene || new T.Scene();
  if (!scene.name) scene.name = 'Solar System';
  scene.background = new T.Color(0.00061, 0.00092, 0.0025);

  // The Milky Way panorama already contains the measured background.
  const yieldTick = () => new Promise(r => setTimeout(r, 12));
  await yieldTick();

  const aniso = Math.min(8, maxAniso);
  let solarDisposed = false;
  const closing = new AbortController();
  const ownedTextures = [];
  const plain = hex => plainMap(hex, ownedTextures);
  const wrapEqui = (t) => {
    t.wrapS = T.RepeatWrapping;
    t.wrapT = T.ClampToEdgeWrapping;
    t.anisotropy = aniso;
    return t;
  };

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
  let sunTurn = 0;
  let lastSunFilter = '';
  sun.root.position.copy(SUN_POS);
  applyCanonicalSun(sun, { near: 0.0 });
  await yieldTick();

  // Hubble's colour and reflectance as measured. The mean colour in linear light
  // stays, departures from it are doubled here and raised by half on Uranus. The
  // two ice giants come out close to each other, as Irwin et al. found. The plain
  // colour of each stand-in is the mean of its map.
  const neptune = gradePlanet(new Giant({ map: plain('#8ec2dd'), flatten: 0.983, haze: 0x98c9e6, lean }), {
    ...measured([.270, .541, .720], [2, 2, 2], [.928, .982, 1.085]),
    grade: [1, 0, 0, .3], start: .72, minnaert: [.50, .80, .88], side: [1.1, 1.1, 1.1]
  });
  neptune.shell.material.name = 'Neptune atmosphere';
  neptune.root.position.copy(NEPTUNE_POS);
  neptune.root.scale.setScalar(NEPTUNE_SCALE);
  // Local +Y leans 28.3 degrees from ecliptic north, the published obliquity.
  // https://nssdc.gsfc.nasa.gov/planetary/factsheet/neptunefact.html
  neptune.root.rotation.set(0.24, -0.35, -0.36);

  // Pluto is never visible in the film. Its image waits for free flight.
  const pluto = gradePlanet(new Giant({ map: plain('#d8c4ae'), flatten: 0.999, haze: 0x83aacc, lean }), {
    grade: [.26, .81, .47, .09], tint: [1.035, 1, .842], base: [.012, .008, .004]
  });
  const plutoObj = pluto.root;
  plutoObj.position.copy(PLUTO_POS);
  plutoObj.scale.setScalar(PLUTO_SCALE);
  plutoObj.rotation.set(0.28, -2.05, -0.14);
  plutoObj.visible = false;
  pluto.shell.material.name = 'Pluto surface';
  pluto.shell.material.defines.PLUTO_MAP = 1;

  const uranus = gradePlanet(new Giant({ map: plain('#a0d0df'), flatten: 0.977, haze: 0xa9d2dc, lean }), {
    ...measured([.353, .631, .741], [1.5, 1.5, 1.5], [.846, .972, 1.055]),
    grade: [1, 0, 0, .3], minnaert: [.57, .80, .85], side: [1.1, 1.1, 1.1]
  });
  uranus.shell.material.name = 'Uranus atmosphere';
  addPlanetRings(uranus, null, lean, ownedTextures);
  uranus.root.position.copy(URANUS_POS);
  uranus.root.scale.setScalar(URANUS_SCALE);
  // The planet, rings and satellites share the tilted equatorial frame. Local
  // +Y is the IAU north pole, 82.2 degrees from ecliptic north. The planet and
  // its moons turn clockwise about it, which gives the 97.8 degree tilt. The
  // turn about Y is staged. It puts the Sun 58 degrees north, so the mapped
  // hemisphere faces the light and all five moons stay in view on the flyby.
  uranus.root.rotation.set(0, -2.1, 1.435);

  const saturn = gradePlanet(new Giant({ map: plain('#d7bc7d'), flatten: 0.902, haze: 0xb5c4db, lean }), {
    grade: [.53, .45, .14, .9], base: [.048, .043, .039]
  });
  saturn.shell.material.name = 'Saturn atmosphere';
  // The table is asked for when Saturn first comes into view, and again on a later visit if it did not arrive.
  const rings = makeRings(() => attempt(twice(signal => fetch(SITE.assetRoot + RINGS.asset, { signal }).then(answer => {
    if (!answer.ok) throw Error('No ring table');
    return answer.arrayBuffer();
  })), { closing: closing.signal }));
  const ringTable = { get missed() { return rings.missed; }, ask: () => rings.load() };
  addPlanetRings(saturn, rings, lean, ownedTextures);
  saturn.root.position.copy(SATURN_POS);
  saturn.root.scale.setScalar(SATURN_SCALE);
  saturn.root.rotation.set(0.36, 0.24, -0.28);

  // Stage the OPAL map so the Great Red Spot can cross the camera's field
  // during the inward flight without rotating the Galilean satellite system.
  const jupiter = gradePlanet(new Giant({ map: plain('#b49d78'), flatten: 0.935, haze: 0xbac8dc, lean }), {
    grade: JUPITER_GRADES.hubble.grade, base: JUPITER_GRADES.hubble.base, start: JUPITER_GRADES.hubble.start
  });
  jupiter.shell.material.name = 'Jupiter atmosphere';
  jupiter.root.position.copy(JUPITER_POS);
  jupiter.root.scale.setScalar(JUPITER_SCALE);
  jupiter.root.rotation.set(-0.18, 2.35, 0.14);

  const mars = gradePlanet(new Giant({ map: plain('#b65c40'), flatten: 0.9935, haze: 0xaecaf0, lean }), {
    grade: [.68, .375, .31, .51], base: [.030, .034, .010], tint: [.99, 1.025, .78]
  });
  mars.shell.material.name = 'Mars atmosphere';
  mars.shell.material.defines.RELIEF = 1;
  Object.assign(mars.shell.material.uniforms, reliefUniforms());
  mars.root.position.copy(MARS_POS);
  mars.root.scale.setScalar(MARS_SCALE);
  // Tilt Mars slightly forward so its crisp white north polar ice cap is visible.
  mars.root.rotation.set(0.46, 1.05, -0.34);

  await yieldTick();
  const belt = makeAsteroidBelt(lean, plain('#d6cfc5'));
  belt.root.visible = false;
  for (const l of belt.lights) scene.add(l);
  await yieldTick();
  const distantEarth = makeDistantEarthMoon(lean, plain('#27415e'), plain('#000000'), plain('#a09b97'));
  // One grey map of the ultraviolet clouds serves two views of Venus. Its mean
  // is .45 in linear light. The natural view takes its colour from published
  // photometry at a phase angle of 42 degrees. The film's tone curve flattens
  // bright clouds, so the shares below leave about a third of the ultraviolet
  // contrast on screen. The unknown absorber reaches into blue light, hence the
  // larger share there. Its limb darkening was measured from MESSENGER. The
  // ultraviolet view raises the contrast 1.7 times around the albedo of .348
  // near 360 nm. PLANET-IMAGERY.md explains the sources and the choices.
  const venusCream = [.687, .682, .588];
  const cloudShare = [.5, .54, .9], venusFilm = [1.465, 1.461, 1.396];
  const venusViews = {
    natural: {
      ...measured([1, 1, 1], cloudShare, venusCream.map((v, c) => v * venusFilm[c])), grade: [0, 1 / .45, 0, 1.08], start: .95,
      minnaert: [1.36, 1.36, 1.36], haze: 0xf2eedf
    },
    ultraviolet: { grade: [0, 1.7 * .348 / .45, .23, 1.08], base: [-.7 * .348, -.7 * .348, -.7 * .348], start: .95, haze: 0xeeeeee },
    // The radar map starts near Beta Regio, away from the gaps in the north.
    // A radar sends its own pulses, so sunlight plays no part in this view.
    radar: { grade: [1, 0, 0, 0], start: .633, haze: 0, ownLight: 1 }
  };
  let venusClouds = plain('#b3b3b3');
  const venus = gradePlanet(new Giant({ map: venusClouds, flatten: 0.999, haze: venusViews.natural.haze, lean }), venusViews.natural);
  const venusObj = venus.root;
  venusObj.position.copy(VENUS_POS);
  venusObj.scale.setScalar(VENUS_SCALE);
  venus.shell.material.name = 'Venus atmosphere';

  const mercury = gradePlanet(new Giant({ map: plain('#b8b0a6'), flatten: 0.999, haze: 0x000000, lean }), {
    grade: [.71, .19, .65, 0], tint: [1.025, 1, .972]
  });
  const mercuryObj = mercury.root;
  mercuryObj.position.copy(MERCURY_POS);
  mercuryObj.scale.setScalar(MERCURY_SCALE);
  mercury.shell.material.name = 'Mercury surface';
  const hairlines = makeEclipticHairlines();
  const planets = { jupiter, saturn, uranus, neptune, venus, mars, mercury, pluto };
  const planetList = Object.values(planets);
  const updateCloudMotion = makeCloudMotion(planets);
  const moons = makeMoonSystem({ lean, planets });
  for (const planet of planetList) planet.solarLight.begin();
  const extraDisposables = [];
  const trackExtra = (o) => { if (o?.dispose) extraDisposables.push(o); return o; };
  await yieldTick();
  const planetExtras = makePlanetExtras({ lean, jupiter, saturn, plutoObj, neptune, uranus, sunPosition: SUN_POS, track: trackExtra });
  await yieldTick();
  const ioEntry = moons.entries.find(e => e.id === 'io');
  const charon = moons.entries.find(e => e.id === 'charon');
  const charonLocal = new T.Vector3();
  const planetEye = new T.Vector3();

  // 1 Ceres (dwarf planet in the main asteroid belt, NASA Dawn HAMO mosaic with Occator bright salt spots)
  const ceresGeo = trackExtra(new T.SphereGeometry(1.0, lean ? 28 : 48, lean ? 20 : 32));
  const ceresMat = trackExtra(new T.ShaderMaterial({
    name: '1 Ceres Dawn shader',
    uniforms: { uMap: { value: null }, uHasMap: { value: 0.0 }, uSunPos: { value: SUN_POS }, uSunRadius: { value: SUN_RADIUS } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vWN; varying vec3 vWP;
      void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; vWN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uHasMap;
      ${SUN_VISIBILITY_GLSL}
      uniform vec3 uSunPos;
      uniform float uSunRadius;
      varying vec2 vUv;
      varying vec3 vWN;
      varying vec3 vWP;
      void main() {
        vec3 baseN = normalize(vWN);
        vec3 v = normalize(cameraPosition - vWP);
        vec3 tex = uHasMap > .5 ? texture2D(uMap, vUv).rgb : vec3(.24);
        // The Dawn mosaic already contains relief shading.
        vec3 ray = uSunPos - vWP;
        float nl = dot(baseN, normalize(ray));
        float angular = uSunRadius / length(ray);
        float m = solarCosine(nl, angular);
        float ndv = max(.02, dot(baseN, v));
        float disc = mix(m, 2. * m / (m + ndv), .65);
        gl_FragColor = vec4(tex * (disc * 1.03 * smoothstep(-angular, angular, nl) + .02), 1.);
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

  // The scene opens with plain globes, which keep the same phase, normal
  // transforms and shadows. Every image takes its place when it arrives, and none of them holds up another or the view itself.
  const pRoot = SITE.assetRoot + 'planets/', mRoot = pRoot + 'moons/';
  const grid = (path, srgb, width, options) => signal =>
    load(path, srgb, width, { globe: true, anisotropy: aniso, signal, ...options });
  // A planet is a small disc until somebody goes there, so it first wears its map at half the size: 11 MiB instead of 43, before both are packed.
  // Each full map belongs to a visit, see fineMaps.
  const half = lean ? 1024 : 2048;
  const jupiterMap = small => grid(small ? JUPITER_2K : pRoot + 'jupiter-4k.webp', true, half);
  const earthDay = small => grid(small ? 'space/earth-day-2k.webp' : 'space/earth-day.webp', true, small ? 2048 : 4096);
  const onPlanet = (planet, request) => optionalAsset({ request: twice(request), use(map) { planet.uniforms.globe.value = wrapEqui(map); } });
  // The maps at half and at full size take turns on these globes.
  const worn4K = new Map(), standIn = { jupiter: jupiter.uniforms.globe.value, mars: mars.uniforms.globe.value, saturn: saturn.uniforms.globe.value, mercury: mercury.uniforms.globe.value };
  function dress(id) {
    const map = worn4K.get(id)?.map ?? film[id].value ?? (id === 'mars' && drawnMars || standIn[id]);
    if (id === 'jupiter') jupiterViews.setHome(map);
    else planets[id].uniforms.globe.value = map;
    if (id === 'mars' && drawnMars && map !== drawnMars) { drawnMars.dispose(); drawnMars = null; }
  }
  // film[id] has its value only after use, so the map is handed over.
  const onGlobe = (id, request) => optionalAsset({ request: twice(request), use(map) {
    wrapEqui(map);
    if (worn4K.has(id)) return;
    if (id === 'jupiter') jupiterViews.setHome(map);
    else planets[id].uniforms.globe.value = map;
    if (id === 'mars') { drawnMars?.dispose(); drawnMars = null; }
  } });
  const onEarth = (name, request) => optionalAsset({ request: twice(request), use(map) { distantEarth.setMaps({ [name]: map }); } });
  const FINE_RADII = { jupiter: JUPITER_SCALE, mars: MARS_SCALE, saturn: SATURN_SCALE, mercury: MERCURY_SCALE };
  let drawnMars = null; // the generated surface, until the map arrives
  const film = {
    // The globe may show the view by Cassini when this map arrives.
    jupiter: onGlobe('jupiter', either(jupiterMap(lean), jupiterMap(!lean))),
    mars: onGlobe('mars', grid(pRoot + 'mars-4k.webp', true, half)),
    saturn: onGlobe('saturn', grid(pRoot + 'saturn-4k.webp', true, half)),
    uranus: onPlanet(uranus, grid(pRoot + 'uranus-opal-1k.webp', true, lean ? 512 : 1024)),
    neptune: onPlanet(neptune, grid(pRoot + 'neptune-opal-1k.webp', true, lean ? 512 : 1024)),
    venus: optionalAsset({
      request: twice(grid(pRoot + 'venus-uvi-1k.webp', true, lean ? 512 : 1024)),
      use(map) {
        venusClouds = wrapEqui(map);
        if (venusView !== 'radar') venus.uniforms.globe.value = venusClouds;
      }
    }),
    mercury: onGlobe('mercury', grid(pRoot + 'mercury-4k.webp', true, half)),
    rock: optionalAsset({
      request: twice(grid(SITE.matRoot + 'acg_granite001a-color.webp', true, 512, { globe: false, tiled: true, anisotropy: Math.min(4, maxAniso) })),
      use: belt.setMap
    }),
    day: onEarth('day', lean ? earthDay(true) : either(earthDay(false), earthDay(true))),
    clouds: cloudsOfEarth(load, lean, { globe: true, anisotropy: aniso }, map => distantEarth.setMaps({ clouds: map })),
    moon: onEarth('moon', grid('space/moon.webp', true, lean ? 1024 : 2048)),
    // Gaia shares this exact texture. Match its filter on the first upload
    // so the lunar relief is independent of scene order and context recovery.
    height: onEarth('height', grid('space/moon-height.webp', false, lean ? 1024 : 2048)),
    night: onEarth('night', grid('space/earth-night.webp', true, lean ? 1024 : 2048)),
    water: onEarth('water', grid('space/earth-water.webp', false, lean ? 512 : 1024, { anisotropy: Math.min(4, aniso) }))
  };

  // The radar map of Venus loads only when a visitor asks for it. It fills about
  // 43 MiB. Keep it for a quick return, then let it go. The time runs from the
  // moment the visitor leaves Radar, whatever is shown after it. The visitor waits for
  // the answer to this choice, so the next press is the second try.
  let venusView = 'natural', radarRest = null, choice = 0;
  const radar = optionalAsset({
    async request(signal) {
      let lease = null;
      const map = await grid(pRoot + 'venus-magellan-4k.webp', true, lean ? 1024 : 4096, { blocks: false, onLease(held) { lease = held; } })(signal);
      return map && { map: wrapEqui(map), lease };
    },
    use: restRadar,
    discard(got) {
      if (venus.uniforms.globe.value === got.map) showVenus('natural');
      got.lease?.release();
    }
  });
  function restRadar() {
    clearTimeout(radarRest);
    radarRest = setTimeout(() => { if (radar.value && venusView !== 'radar') radar.forget(); }, 20000);
    radarRest.unref?.();
  }
  function showVenus(id) {
    const { grade, base = [0, 0, 0], tint = [1, 1, 1], start = 0, minnaert = [0, 0, 0], ownLight = 0, haze } = venusViews[id], u = venus.shell.material.uniforms;
    u.uGrade.value.fromArray(grade);
    u.uBase.value.fromArray(base);
    u.uTint.value.fromArray(tint);
    u.uStart.value = start;
    u.uMinnaert.value.fromArray(minnaert);
    u.uSide.value.fromArray(minnaert);
    u.uOwnLight.value = ownLight;
    u.haze.value.set(haze);
    u.globe.value = id === 'radar' ? radar.value.map : venusClouds;
    if (venusView === 'radar' && id !== 'radar') restRadar();
    venusView = id;
  }
  // Resolves to the view on screen, or to null if the map for it is missing. Every
  // choice of Radar waits for the same request, but only the latest one counts. A
  // failed or silent request keeps the current view and may be tried again.
  async function setVenusView(id) {
    if (solarDisposed || !venusViews[id]) return venusView;
    const mine = ++choice;
    if (id === 'ultraviolet' && film.venus.state !== 'ready') return null;
    if (id === 'radar') {
      await within(radar.ask(), IMAGE_LIMIT);
      if (solarDisposed || mine !== choice) return venusView;
      // Nobody waits for it any more, so it must not arrive later and stay.
      if (!radar.value) { radar.forget(); return null; }
    }
    showVenus(id);
    return id;
  }

  // The second map of Jupiter loads on request and leaves again like the radar map. A device that never holds
  // more than 2048 columns of a map gets the file of that size.
  const jupiterViews = makeJupiterViews({ uniforms: jupiter.shell.material.uniforms, small, load: (file, width) => attempt(async signal => {
    let lease = null;
    const map = await grid(pRoot + file, true, width, { onLease(held) { lease = held; } })(signal);
    return map && { map: wrapEqui(map), release() { lease?.release(); } };
  }, { closing: closing.signal, drop: got => got?.release() }) });

  // The full maps come with a visit and leave some time after it. A device that holds no more than 2048 columns of a map has them already.
  const fineMaps = new Map(small ? [] : Object.keys(standIn).map(id => [id, optionalAsset({
    request: twice(async signal => {
      let lease = null;
      const map = await grid(`${pRoot}${id}-4k.webp`, true, 4096, { onLease(held) { lease = held; } })(signal);
      return map && { map: wrapEqui(map), lease };
    }),
    use(got) { worn4K.set(id, got); dress(id); },
    discard(got) {
      if (worn4K.get(id) === got) { worn4K.delete(id); if (!solarDisposed) dress(id); }
      got.lease?.release();
    }
  })]));
  let visited = null, lastVisited = null, near = null, fineRest = null;
  /** The visitor goes to this planet or to a body beside it, or leaves it (null). The full maps of all others go, but not at once: people look back.
   *  Only the one of the last planet waits. On a quick tour the maps would otherwise pile up. */
  function restFineMaps(id) {
    if (visited && visited !== id) lastVisited = visited;
    visited = id;
    if (id) for (const [other, map] of fineMaps) if (other !== id && other !== lastVisited && map.asked) map.forget();
    clearTimeout(fineRest);
    fineRest = setTimeout(() => { for (const [other, map] of fineMaps) if (other !== visited && map.asked) map.forget(); }, 30000);
    fineRest.unref?.();
  }

  // Moons, Pluto and Ceres hold their images on loan from the image bank.
  const moonUniforms = id => id === 'ceres' ? ceresMat.uniforms : moons.entries.find(m => m.id === id).mat.uniforms;
  const plainPluto = pluto.uniforms.globe.value;
  const worn = new Map();
  function wear(id, got) {
    if (got) worn.set(id, got);
    else worn.delete(id);
    if (id === 'pluto') { pluto.uniforms.globe.value = got?.map ?? plainPluto; return; }
    const u = moonUniforms(id);
    u.uMap.value = got?.map ?? null;
    u.uHasMap.value = got ? 1 : 0;
  }
  function onMoon(id, width, options, use = got => wear(id, got)) {
    return optionalAsset({
      request: twice(async signal => {
        let lease = null;
        const map = await grid(mRoot + id + '.webp', true, width, { ...options, onLease(held) { lease = held; } })(signal);
        return map && { map: wrapEqui(map), lease };
      }),
      use,
      discard(got) {
        if (worn.get(id) === got) wear(id, null);
        got.lease?.release();
      }
    });
  }
  // The Jupiter flyby can bring a Galilean moon within a few dozen
  // pixels of the camera's centre. Load the four small views with the
  // rest of the film. Other maps can wait for free flight.
  const previews = new Map(['io', 'europa', 'ganymede', 'callisto'].map(id => [id, onMoon(id, 512, { retainSource: !lean })]));
  const heroMaps = new Set(['pluto', 'io', 'europa', 'ganymede', 'callisto', 'enceladus', 'mimas', 'iapetus', 'triton']);
  const moonMaps = new Map();
  for (const id of ['pluto', 'ceres', ...moons.entries.map(m => m.id)]) {
    const small = previews.get(id);
    if (lean && small) { moonMaps.set(id, small); continue; }
    const width = id === 'ceres' ? lean ? 512 : 1024 : heroMaps.has(id) ? lean ? 512 : 2048 : lean ? 256 : 1024;
    moonMaps.set(id, onMoon(id, width, id === 'ceres' ? { anisotropy: Math.min(4, aniso) } : {}, got => {
      if (small?.value && got.map.image?.width < small.value.map.image?.width) {
        // The global image budget can offer a smaller replacement. Keep
        // the sharper map and close the unused lease.
        got.lease?.release();
        Object.assign(got, small.value);
        got.lease?.releaseSource?.();
        worn.set(id, got);
      } else {
        // Replace the small image before releasing its lease.
        wear(id, got);
        small?.forget();
      }
      previews.delete(id);
    }));
  }

  // Request every image of the film at once. Nothing on stage waits for them:
  // a globe wears its stand-in and each image takes its place when it arrives.
  // Mars gets a generated surface after a long silence, in small slices,
  // because the film can be running.
  async function drawMars() {
    try {
      const work = makeMarsTexture(lean, aniso);
      while (!solarDisposed && !film.mars.value) {
        const { done, value } = work.next();
        if (done) { mars.uniforms.globe.value = drawnMars = value; redraw(); return; }
        await new Promise(resolve => setTimeout(resolve, 16));
      }
    } catch { /* Without a canvas the plain globe stays. */ }
  }
  const pictures = Promise.all([
    ...Object.entries(film).map(async ([key, asset]) => {
      await within(asset.ask(), IMAGE_LIMIT);
      if (key === 'mars' && !asset.value) await drawMars();
    }),
    ...[...previews.values()].map(asset => within(asset.ask(), IMAGE_LIMIT)),
    within(ensureSunMaps(), IMAGE_LIMIT)
  ]);

  // These two views have a map of their own and do not need the first one of the planet.
  const ownMap = key => key === 'venus' && venusView === 'radar' || key === 'jupiter' && jupiterViews.view === 'cassini';

  // Tell the panel whether the body really wears its images or its model has
  // arrived. Without them a globe shows a plain or generated stand-in.
  function getImageState(key) {
    if (key === 'sun') return sunImageState(getGlobalStarFilter());
    if (key === 'earth_solar') return film.day.state;
    // The film shows both in one picture. The worse of the two maps counts.
    if (key === 'earth and moon' || key === 'earth & moon') {
      const states = [film.day.state, film.moon.state];
      return ['failed', 'stalled', 'loading'].find(state => states.includes(state)) ?? 'ready';
    }
    if (ownMap(key)) return 'ready';
    if (Object.hasOwn(film, key)) return film[key].state;
    if (moonMaps.has(key)) {
      if (worn.has(key)) return 'ready';
      const map = moonMaps.get(key), small = previews.get(key);
      return !map.asked && small ? small.state : map.state;
    }
    const craft = missions.entries.find(e => e.id === key);
    // A name that is not listed anywhere may not pass for a map that has arrived.
    return craft ? craft.asset.state : NO_PICTURE.test(key) ? 'ready' : 'failed';
  }
  // 'map', 'photo' or 'model' while a stand-in is on screen and its request failed or
  // stays silent, otherwise nothing. The open card also counts a request on its way.
  function missingPart(key, waiting = false) {
    const state = key === 'venus' || key === 'jupiter' ? film[key].state : getImageState(key);
    if (state === 'ready' || state === 'open' || state === 'loading' && !waiting) return '';
    if (key === 'sun') return sunMissing(getGlobalStarFilter());
    return missions.entries.some(e => e.id === key) ? 'model' : 'map';
  }

  // Prepare an entire destination at its original resolution. A parent and its
  // moons can share a frame, especially the close views of Pluto and Charon.
  const systems = new Map();
  for (const m of moons.entries) {
    let system = systems.get(m.parentKey);
    if (!system) {
      // Labels appear inside 24 parent radii. Start farther out, including
      // enough lead distance for the two small outer and inner systems.
      system = { centre: m.root.position, distanceSq: Math.max(100, 30 * m.parentScale) ** 2, parent: m.parentKey,
        ids: m.parentKey === 'pluto' ? ['pluto'] : [] };
      systems.set(m.parentKey, system);
    }
    system.ids.push(m.id);
    systems.set(m.id, system);
  }
  const nearSystems = new Set(systems.values());
  systems.set('juno', systems.get('jupiter'));
  systems.set('cassini', systems.get('saturn'));
  // Only an unmounted scene can retire its free flight assets. Every map that it
  // opens with stays, including upgraded Galilean moons.
  let parked = false, cold = false, visits = 0, retirement = null;
  function setParked(value) {
    parked = value;
    clearTimeout(retirement);
    retirement = null;
    if (!parked || visits) cold = false;
    if (!parked || cold || visits || solarDisposed) return;
    if (![radar, ...moonMaps.values(), ...fineMaps.values()].some(map => map.asked) && !jupiterViews.used && !reliefs.used && !missions.entries.some(e => e.asset.asked)) return;
    const timer = setTimeout(() => {
      if (retirement !== timer || solarDisposed) return;
      retirement = null;
      cold = true;
      missions.retire();
      reliefs.release();
      jupiterViews.drop();
      radar.forget();
      for (const map of fineMaps.values()) map.forget();
      // Cancel every request for free flight that is still open, too.
      for (const [id, map] of moonMaps) {
        if (['pluto', 'charon', 'ceres'].includes(id) || map.state !== 'ready' && map !== previews.get(id)) map.forget();
      }
    }, lean ? 30000 : 60000);
    retirement = timer;
    timer?.unref?.();
  }
  const sunMapSet = { get missed() { return sunMapsMissed(); }, ask: ensureSunMaps };
  // An arrival waits only a moment for its images. A silent request can then
  // neither hold the visitor nor keep the parked scene from retiring.
  async function prepareBodyView(key) {
    if (solarDisposed) return [];
    visits++;
    if (parked) setParked(true);
    try { return await within(prepareDestination(key), ARRIVAL_LIMIT) ?? []; }
    finally {
      visits--;
      if (!visits && parked) setParked(true);
    }
  }
  async function prepareDestination(key) {
    const view = getBodyView(key);
    if (!view) return [];
    const arrival = new T.Vector3().fromArray(view.pos);
    const waiting = [];
    for (const e of missions.entries) {
      // During a glide an orbiter may cross the visibility threshold.
      // Cover its full path while keeping static landmarks at their exact range.
      const centre = e.center || e.anchor.position;
      if (e.id === key || arrival.distanceToSquared(centre) < (e.maxVis + (e.orbitR || 0)) ** 2)
        waiting.push(askForArrival(e.asset));
    }
    // A moon or an orbiter shares the view with its planet.
    const system = systems.get(key), body = system?.parent ?? key;
    if (key === 'sun' || key === 'parker') { waiting.push(askForArrival(sunMapSet)); renewSunCorona(); }
    else if (key === 'solar' || key === 'overview') waiting.push(askForArrival(sunMapSet), ...Object.keys(planets).map(id => film[id] && askForArrival(film[id])));
    else if (Object.hasOwn(planets, body) && film[body]) waiting.push(askForArrival(film[body]));
    restFineMaps(body);
    if (fineMaps.has(body) && !ownMap(body)) waiting.push(askForArrival(fineMaps.get(body)));
    else if (['earth_solar', 'moon', 'iss', 'tess', 'jwst', 'roman'].includes(key))
      waiting.push(...['day', 'clouds', 'night', 'water', 'moon', 'height'].map(id => askForArrival(film[id])));
    if (body === 'saturn') waiting.push(askForArrival(ringTable));
    // Heights fade in whenever they are drawn. No arrival waits for them.
    void reliefs.ask(body);
    const maps = await Promise.all((system ? system.ids : key === 'ceres' ? ['ceres'] : []).map(id => askForArrival(moonMaps.get(id))));
    await Promise.all(waiting);
    return solarDisposed ? [] : maps.filter(Boolean).map(got => got.map);
  }
  function wantMap(id) {
    if (!solarDisposed && !cold) moonMaps.get(id).want();
  }
  function approachSystems(camera) {
    if (!camera) return;
    if (camera.position.distanceToSquared(CERES_POS) < 180 ** 2) wantMap('ceres');
    // Half the size is enough up to about 600 pixels. Whoever flies there by hand gets the full map well before that.
    for (const [id, map] of fineMaps) {
      const radii = camera.position.distanceTo(planets[id].root.position) / FINE_RADII[id];
      if (radii < 6) {
        if (near !== id) restFineMaps(near = id);
        if (!cold && !ownMap(id)) map.want();
      } else if (near === id && radii > 12) {
        near = null;
        if (visited === id) restFineMaps(null);
      }
    }
    for (const system of nearSystems) {
      if (camera.position.distanceToSquared(system.centre) <= system.distanceSq) system.ids.forEach(wantMap);
    }
  }
  const missions = makeGeekMissions({ assetRoot: SITE.assetRoot, scene, models, prepareModel });
  function wantModel(e) {
    if (!solarDisposed && !cold) e.asset.want();
  }
  const streaks = makeSpeedStreaks(lean);
  const kuiper = makeKuiperBelt(lean);

  // What each layer shows, for the caption of a saved picture. A body counts as
  // an illustration until its map is on screen, even if the request still runs.
  const say = (object, shows) => { object.userData.shows = shows; };
  const [earth, moon] = ['Approach Earth', 'Approach Moon'].map(name => distantEarth.root.getObjectByName(name));
  // Measured heights of Mars and the Moon, for free flight. The Sun keeps its latitude on both of them. The film turns
  // Mars to another pose and leaves it there for a while, so both latitudes are worked out here, before any film.
  const moonPos = EARTH_DOT_POS.clone().addScaledVector(MOON_DOT_OFFSET, EARTH_DOT_SCALE), north = q => new T.Vector3(0, 1, 0).applyQuaternion(q);
  const reliefs = makeReliefs({ renderer, root: pRoot, closing: closing.signal, small, bodies: {
    mars: { uniforms: mars.shell.material.uniforms, radius: MARS_SCALE, centre: MARS_POS, latitude: sunLatitude(SUN_POS.clone().sub(MARS_POS), north(mars.root.quaternion)), hasMap: () => film.mars.state === 'ready' },
    moon: { uniforms: moon.material.uniforms, radius: EARTH_DOT_SCALE * .2724, centre: moonPos, latitude: sunLatitude(SUN_POS.clone().sub(moonPos), north(LUNAR_FRAME)), hasMap: () => film.moon.state === 'ready' }
  } });
  const asSeen = (key, layer) => reliefs.drawn(key) ? withHeights(key, layer) : layer;
  // The light around the Sun reaches further than its disc, so it has a report of its
  // own. Behind the coronagraph the photograph belongs to it.
  say(sun.root, () => {
    const view = sunView(getGlobalStarFilter()), { data, illustrated, ...disc } = bodyLayer('sun', !sunMissing(getGlobalStarFilter()), view);
    const around = { of: [sun.corona, sun.glint], illustrated };
    return view === 'coronagraph' ? [{ radius: SUN_RADIUS, of: [sun.body], ...disc }, { data, ...around }]
      : [{ radius: SUN_RADIUS, of: [sun.body], ...disc, data, illustrated: !data && illustrated }, data && around];
  });
  proveSun(sun, getGlobalStarFilter);
  for (const [key, { root, uniforms }] of Object.entries(planets)) say(root, () => {
    const view = { venus: venusView, jupiter: jupiterViews.view }[key];
    const layer = asSeen(key, bodyLayer(key, (key === 'pluto' ? worn.has(key) : film[key].state === 'ready'), view));
    // The shader draws a haze at the limb, wherever its colour is not black.
    return { radius: root.scale.x, flatten: uniforms.flatten.value, ...layer, illustrated: layer.illustrated || (uniforms.haze.value.getHex() > 0 && 'limb haze') };
  });
  say(earth, () => {
    const { uAlpha, uHasClouds } = earth.material.uniforms, layer = earthLayer(uHasClouds.value > 0, film.day.state === 'ready');
    return { radius: EARTH_DOT_SCALE, light: uAlpha.value, ...layer, illustrated: ['limb haze', 'auroras', layer.illustrated].flat().filter(Boolean) };
  });
  say(moon, () => ({ radius: EARTH_DOT_SCALE * .2724, light: moon.material.uniforms.uAlpha.value, ...asSeen('moon', bodyLayer('moon', film.moon.state === 'ready')) }));
  say(ceresMesh, () => ({ radius: CERES_SCALE, ...bodyLayer('ceres', ceresMat.uniforms.uHasMap.value > .5) }));
  // The renderer draws the comets whatever the camera sees. One of them is named if
  // its head spans a hundredth of the height of the picture. It reaches from the head
  // to the end of the bright half of its tail. The coma is a veil. It hides nothing
  // behind it, and nor does a spacecraft.
  for (const [key, { root }, radius, tail] of [['comet67p', comet67p, 3.2, 24], ['halley', halley, 4.5, 57]]) {
    const step = root.position.clone().sub(SUN_POS).setLength(tail / 6);
    const balls = Array.from({ length: 7 }, (_, i) => new T.Sphere(root.position.clone().addScaledVector(step, i), radius));
    say(root, camera => radius * camera.projectionMatrix.elements[5] >= .01 * camera.position.distanceTo(root.position)
      && { radius, balls, open: true, ...bodyLayer(key) });
    root.userData.proof = { ...bodyLayer(key).proof, at: { radius, balls, open: true } };
  }
  for (const m of moons.entries) say(m.mesh, () => ({ radius: m.r * m.parentScale, open: !!m.geo, ...bodyLayer(m.id, m.mat.uniforms.uHasMap.value > .5) }));
  for (const e of missions.entries) say(e.anchor, () => ({ radius: e.size * .5, open: true, ...bodyLayer(e.id, !!e.model) }));
  say(belt.root, { still: true, illustrated: 'asteroid belt', proof: drawn('the asteroid belt') });
  say(kuiper.pts, { still: true, illustrated: 'Kuiper Belt', proof: drawn('the Kuiper Belt') });
  say(streaks.lines, () => ({ light: streaks.lines.material.uniforms.uAlpha.value, illustrated: 'dust streaks', proof: drawn('streaks of dust') }));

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

  function planetView(centre, distance, azimuth, elevation) {
    const yaw = T.MathUtils.degToRad(azimuth);
    const pitch = T.MathUtils.degToRad(elevation);
    const pos = new T.Vector3().setFromSphericalCoords(distance, Math.PI * .5 - pitch, yaw).add(centre);
    return { pos: pos.toArray(), target: centre.toArray(), isMoon: false };
  }

  // The glide samples the moving target every frame. Only an explicit
  // prepareBodyView call asks again for an image that has failed.
  function getBodyView(key) {
    if (key === 'solar' || key === 'overview') {
      // Sweeping elevated broadside showing the true vast separation across all 8 planets (Sun right -> Neptune far left).
      return { pos: [2250, 1480, 1780], target: [0, -10, 960], isMoon: false };
    }
    if (key === 'sun') return { pos: [21, 9.5, -140], target: [0, 0, -205], isMoon: false };
    if (key === 'mercury') return planetView(MERCURY_POS, 2.7, -124, 9);
    if (key === 'venus') return planetView(VENUS_POS, 5.6, 132, 9);
    if (key === 'earth_solar') return { pos: [EARTH_DOT_POS.x + 4.8, EARTH_DOT_POS.y + 0.68, EARTH_DOT_POS.z - 2.1], target: [EARTH_DOT_POS.x, EARTH_DOT_POS.y, EARTH_DOT_POS.z], isMoon: false };
    // Close to half phase and from the south, where craters and volcanoes meet the night at every hour.
    if (key === 'mars') return planetView(MARS_POS, 1.8, 104, -38);
    if (key === 'ceres') { wantMap('ceres'); return { pos: [CERES_POS.x - 0.92, CERES_POS.y + 0.32, CERES_POS.z - 1.12], target: [CERES_POS.x, CERES_POS.y, CERES_POS.z], isMoon: false }; }
    if (key === 'comet67p') { wantModel(missions.entries.find(e => e.id === 'rosetta')); return { pos: [COMET67P_POS.x + 18.5, COMET67P_POS.y + 5.8, COMET67P_POS.z - 2.5], target: [COMET67P_POS.x, COMET67P_POS.y, COMET67P_POS.z], isMoon: false }; }
    if (key === 'halley') return { pos: [HALLEY_POS.x + 30.0, HALLEY_POS.y + 8.5, HALLEY_POS.z - 4.5], target: [HALLEY_POS.x, HALLEY_POS.y, HALLEY_POS.z], isMoon: false };
    if (key === 'jupiter') return planetView(JUPITER_POS, 73.4, -130, -3);
    if (key === 'saturn') return planetView(SATURN_POS, 56, -158, -5);
    if (key === 'uranus') return planetView(URANUS_POS, 31.1, -140, 11);
    if (key === 'neptune') return planetView(NEPTUNE_POS, 26, 126, 11);
    if (key === 'pluto') {
      wantMap('pluto');
      wantMap('charon');
      return planetView(PLUTO_POS, 1.14, -114, 50);
    }
    const mis = missions.entries.find(e => e.id === key);
    if (mis) {
      wantModel(mis);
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
      // The southern highlands with Tycho and Clavius lie along the day-night line.
      return { ...planetView(moonPos, 1, -100, -62), isMoon: true };
    }
    const m = moons.entries.find(e => e.id === key);
    if (m) {
      wantMap(m.id);
      m.root.updateMatrixWorld(true);
      m.mesh.getWorldPosition(_wp);
      const wr = m.r * m.parentScale;
      const mult = m.id === 'enceladus' ? 4.65
        : m.id === 'europa' ? 4.05
        : m.id === 'triton' ? 4.05
        : m.id === 'io' ? 3.85
        : 3.45;
      const d = Math.max(0.46, wr * mult);
      // Start on the mapped hemispheres. Neither pose follows the camera
      // or moves the satellite once the visitor takes control.
      if (m.id === 'charon' || m.id === 'triton') {
        const view = m.id === 'charon' ? planetView(_wp, d, -114, 29) : planetView(_wp, d, 125, -10);
        view.isMoon = true;
        return view;
      }
      // Place camera at a dramatic 3/4 terminator angle (sunlit face + glowing/shadowed limb against black space).
      const outX = _wp.x - m.root.position.x;
      const outZ = _wp.z - m.root.position.z;
      const outL = Math.hypot(outX, outZ) || 1;
      const direction = _dir.subVectors(SUN_POS, _wp).normalize();
      const tanX = -direction.z, tanZ = direction.x;
      const tanSign = (tanX * outX + tanZ * outZ) >= 0 ? 1 : -1;
      let vx, vy, vz;
      if (m.parentKey === 'uranus') {
        // Voyager 2 mapped the southern halves in the sunlight of 1986. In this scene
        // the Sun stands 58 degrees north, so of that ground only the part near the
        // equator is lit. Look from the noon meridian, 8 degrees south of the equator.
        const me = m.mesh.matrixWorld.elements, north = _north.set(me[4], me[5], me[6]).normalize();
        const noon = direction.addScaledVector(north, -direction.dot(north)).normalize();
        ({ x: vx, y: vy, z: vz } = noon.multiplyScalar(.990).addScaledVector(north, -.139));
      } else {
        const sunW = m.id === 'io' ? 0.44 : m.id === 'enceladus' ? 0.50 : m.id === 'iapetus' ? 0.72 : 0.62;
        const tanW = m.id === 'io' ? 0.76 : m.id === 'iapetus' ? 0.42 : 0.56;
        vx = direction.x * sunW + tanX * tanSign * tanW + (outX / outL) * 0.24;
        // A low angle keeps the south polar sources clear of the rings.
        vy = m.id === 'enceladus' ? -.30 : m.id === 'europa' ? -.36 : m.id === 'io' ? .08 : .18;
        vz = direction.z * sunW + tanZ * tanSign * tanW + (outZ / outL) * 0.24;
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
    const push = (id, name, words, kind, worldPos, worldR, stopKey) => {
      const gone = ownMap(stopKey) ? '' : missingPart(stopKey);
      const sub = gone === 'map' ? 'Illustration, map missing' : gone === 'photo' ? 'Illustration, smooth corona' : gone ? 'Illustration, model missing' : words;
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
        slot = { id: '', name: '', sub: '', missing: '', kind: '', x: 0, y: 0, dist: 0, stopKey: '' };
        _lblPool[outIdx] = slot;
      }
      outIdx++;
      slot.id = id; slot.name = name; slot.sub = sub; slot.missing = gone; slot.kind = kind;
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
        push('moon', 'Moon', 'Earth', 'moon', _wp, EARTH_DOT_SCALE * .2724, 'moon');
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

  const deepLayout = bindSolarPassage(ROUTE, SUN_POS, planets, belt.root);
  const storyLayout = bindSolarPassage(CHART, SUN_POS, planets, belt.root);
  const outwardLayout = bindSolarPassage(OUTER, SUN_POS, planets, belt.root);
  let layout = deepLayout;
  let lastJourney = null;
  const routeRow = new Float64Array(ROUTE.size);
  const routeRowA = new Float64Array(ROUTE.size);
  const routeRowB = new Float64Array(ROUTE.size);
  const _velDir = new T.Vector3(0, 0, -1);
  let lastU = 0;
  let lastFree = false;
  let orbitsPaused = false;
  let orbitTimeAcc = 0;
  let lastOrbitWall = null;
  let lastCamera = null;
  let clockPaused = false;
  let daylightAdvance = 0;

  function sampleOrbits(time) {
    const storySeconds = lastJourney === 'outward' ? lastU * OUTWARD_SECONDS
      : lastJourney === 'homeward' ? lastU * HOMEWARD_SECONDS : null;
    for (const planet of planetList) {
      if (planet.root.visible) planet.solarLight.begin(storySeconds === null ? null : planet.storyLight);
    }
    moons.update(orbitTimeAcc, time, lastFree, lastCamera, storySeconds);
    missions.update(orbitTimeAcc, lastFree, lastCamera);
  }

  function getMoonLight(key) {
    const paused = orbitsPaused || clockPaused;
    if (key === 'moon') {
      // The Earth pair keeps a fixed, non-eclipsing separation.
      return { parentName: 'Earth', visibility: 1, centreVisibility: 1, secondsToLight: 0, paused };
    }
    const moon = moons.entries.find(m => m.id === key);
    if (!moon) return null;
    const centreVisibility = moon.mat.uniforms.uSunVisibility.value;
    const visibility = moon.solarLight.discVisibility(moon);
    const secondsToLight = visibility > 0 ? 0 : moon.solarLight.daylightDelay(moon, orbitTimeAcc, false);
    return { parentName: moon.parent, visibility, centreVisibility, secondsToLight, paused };
  }

  function showDaylight(key) {
    const moon = moons.entries.find(m => m.id === key);
    if (!moon || moon.solarLight.discVisibility(moon) >= 1) return 0;
    const delay = moon.solarLight.daylightDelay(moon, orbitTimeAcc, true);
    if (!(delay > 0)) return 0;
    orbitTimeAcc += delay;
    daylightAdvance += delay;
    sampleOrbits((lastOrbitWall ?? 0) + daylightAdvance);
    return delay;
  }

  function update(uRaw, timeRaw, ctx = {}) {
    const u = clamp(Number.isFinite(uRaw) ? uRaw : 0, 0, 1);
    const wall = Number.isFinite(timeRaw) ? timeRaw : 0;
    const time = wall + daylightAdvance;
    if (lastOrbitWall !== null && !orbitsPaused && !ctx.paused) {
      orbitTimeAcc += clamp(wall - lastOrbitWall, 0, .25);
    }
    lastOrbitWall = wall;
    lastCamera = ctx.camera;
    clockPaused = !!ctx.paused;
    lastU = u;

    const { camera, lens: activeLens, glare, sky, free = false, paused = false } = ctx;
    const isFree = !!free;
    lastFree = isFree;
    const journey = lastJourney = isFree ? null : ctx.journey || null;
    const outward = journey === 'outward';
    const route = outward ? OUTER : journey ? INNER : ROUTE;
    const chart = outward ? OUTER : journey ? CHART : ROUTE;
    const routeSeconds = outward ? OUTWARD_SECONDS : journey ? HOMEWARD_SECONDS : 16;
    const nextLayout = outward ? outwardLayout : journey ? storyLayout : deepLayout;
    if (layout !== nextLayout) {
      layout.setFilm(false);
      layout = nextLayout;
    }
    layout.setFilm(!isFree);
    hairlines.root.visible = isFree;

    let zRef = camera ? camera.position.z : 2440;
    const travelRate = ctx.travelRate ?? 1;
    let routeSpeedAuS = 0;
    if (!isFree && camera) {
      const [x, y, z, , yaw, pitch, fov, roll] = route.sample(u, routeRow, 0.0045 * smooth(0, 0.02, u) * smooth(1, 0.98, u), camera.aspect);
      camera.position.set(x, y, z);
      camera.quaternion.setFromEuler(_shotAngles.set(pitch, yaw, roll, 'YXZ'));
      camera.fov = fov;
      const distOrigin = Math.hypot(x, y, z);
      camera.near = clamp(distOrigin * 0.0005, 0.01, 0.45);
      camera.far = Math.max(4800, distOrigin + 2800);
      zRef = z;
      // Derive the streak direction and illustrative speed from the film path.
      const du = 0.0025;
      const ua = Math.max(0, u - du), ub = Math.min(1, u + du);
      const a = route.sample(ua, routeRowA, 0.004, camera.aspect);
      const b = route.sample(ub, routeRowB, 0.004, camera.aspect);
      const dtSec = Math.max(1e-4, (ub - ua) * routeSeconds);
      const stepU = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      routeSpeedAuS = paused ? 0 : chart.segmentAu(a, b) * travelRate / dtSec;
      if (journey) streaks.lines.visible = false;
      else {
        if (stepU > 1e-4) _velDir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).divideScalar(stepU);
        streaks.update(camera.position, _velDir, routeSpeedAuS);
      }
    }

    const distSun = camera ? camera.position.distanceTo(SUN_POS) : Math.abs(zRef - SUN_POS.z);
    const t = u * routeSeconds;
    neptune.root.visible = isFree || (journey ? outward && t > 19.93 : u < .398);
    plutoObj.visible = isFree;
    uranus.root.visible = isFree || (journey ? outward && t > 14.93 && t < 21.6 : u < .470);
    saturn.root.visible = isFree || (journey ? outward && t > 9.73 && t < 16.8 : u < .558);
    jupiter.root.visible = isFree || (journey ? outward && t > 3.13 && t < 11.6 : u < .620);
    const beltDistance = isFree && camera
      ? Math.max(Math.abs(zRef - 106) - 145, Math.hypot(camera.position.x, camera.position.y) - 180)
      : 0;
    belt.root.visible    = isFree ? !camera || beltDistance < 0 : journey ? outward && t > 3.13 && t < 7.24 : u > .59 && u < .72;
    belt.setLightFade(smooth(0, 40, beltDistance));
    mars.root.visible = isFree || (journey ? outward && t < 4.12 : u < .780);
    ceresMesh.visible    = isFree;
    if (isFree) {
      approachSystems(camera);
      ceresMesh.rotation.y = -1.94 + time * 0.008;
    }
    comet67p.update(time, isFree);
    halley.update(time, isFree);
    // Distant inner planets can appear between passes. Let the view
    // frustum reject them instead of tying them to the Mars cue.
    venusObj.visible = mercuryObj.visible = true;

    // Fade Sun smoothly as Earth fills the frame so its diffraction spike never pops at the 44.0 s match-cut
    // and zero fullscreen solar shader overdraw runs behind opaque Earth.
    const sunVisFade = isFree || outward ? 1.0 : (1.0 - smooth(0.88, 0.972, u));
    const sunActive = (sun.root.visible = sunVisFade > 0.004);
    kuiper.pts.visible = isFree;
    const clearSky = journey && !outward ? smooth(.54, .795, u) : smooth(.78, .94, u);
    distantEarth.clearEurope(isFree ? 0 : clearSky);
    const earthFade = isFree || journey ? 1 : smooth(.30, .36, u);
    const moonFade = isFree || journey ? 1 : (1 - smooth(0.86, 0.95, u));
    distantEarth.fade(earthFade, time, moonFade);
    // These are Explore guides. Their boost also toggles visibility,
    // so skip the distance checks altogether on both film routes.
    if (isFree) {
      const elevFade = camera ? smooth(4, 26, Math.abs(camera.position.y)) : 1;
      const sunFade = smooth(SUN_RADIUS * 2.5, SUN_RADIUS * 6.5, distSun);
      let nearest = camera ? camera.position.distanceToSquared(CERES_POS) / (CERES_SCALE * CERES_SCALE) : Infinity;
      if (camera) {
        for (const b of primaryBodies) {
          nearest = Math.min(nearest, camera.position.distanceToSquared(b.pos) / (b.r * b.r));
        }
      }
      const viewFade = smooth(8 * 8, 18 * 18, nearest);
      hairlines.setBoost(viewFade * 1.85 * (.08 + .92 * elevFade) * (.12 + .88 * sunFade));
    }
    sampleOrbits(time);

    if (sky?.set) {
      sky.set(0.72 - 0.14 * smooth(0.65, 0.95, u));
    }
    const targetLens = activeLens || lens;
    if (targetLens) {
      // A frame filled by the Sun is exposed for its surface. Bloom would only fog the spots.
      // The shorter side counts, as in star-assets.js. In a wide picture that is its height.
      const view = camera?.projectionMatrix.elements;
      const solarFilter = sunActive && camera ? smooth(0.5, 1.2, Math.max(view[0], view[5]) * SUN_RADIUS / distSun) : 0;
      targetLens.bloom = (0.19 + 0.04 * smooth(0.84, 1.0, u)) * (1 - 0.95 * solarFilter);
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

    const auSun = radiusToAu(isFree ? distSun : distSun / chart.scale);
    const distEarthUnits = camera ? camera.position.distanceTo(EARTH_DOT_POS) : Math.abs(zRef - EARTH_DOT_POS.z);
    let distToEarthKm = Math.max(12_000, Math.abs(auSun - 1.0) * KM_PER_AU + (distEarthUnits < 25 ? distEarthUnits * 280_000 : 0));
    let cameraSpeedKmS = routeSpeedAuS * KM_PER_AU;
    if (!isFree && camera) distToEarthKm = chart.earthDistanceAu(camera.position) * KM_PER_AU;
    if (!isFree && !outward && u > 0.76) {
      // Preserve the established close-up scale of the Europe chapter.
      const tel = TELEMETRY.sample(u, routeRowA, 0);
      const closeUp = smooth(.78, .96, u);
      distToEarthKm = lerp(distToEarthKm, tel[1], closeUp);
      if (!paused && camera) cameraSpeedKmS = lerp(cameraSpeedKmS, tel[2] * travelRate, closeUp);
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
    const waypointIdx = journey ? -1 : activeWaypointIndex(u);
    const label = journey ? journeySubject(journey, t).toUpperCase() : SOLAR_WAYPOINTS[waypointIdx]?.label || 'SOLAR';
    void time;
    return {
      distToEarthKm,
      distToSunKm: auSun * KM_PER_AU,
      distToSunAu: auSun,
      speedHintKmS: cameraSpeedKmS,
      waypointIdx,
      waypointLabel: label + (missingPart(label.replace('THE ', '').toLowerCase()) ? ' · ILLUSTRATION' : '')
    };
  }

  function before(uRaw, timeRaw, ctx = {}) {
    const u = clamp(Number.isFinite(uRaw) ? uRaw : lastU, 0, 1);
    const time = (Number.isFinite(timeRaw) ? timeRaw : 0) + daylightAdvance;
    const { camera, dimensions } = ctx;
    if (!camera) return;
    const height = Math.max(1, dimensions?.y ?? 1080);
    const distSun = camera.position.distanceTo(SUN_POS);

    if (sun.root.visible) {
      // Single canonical 5,772 K Sun (Harre & Heller 2021 #ffede6 true color, H-alpha, or Coronagraph).
      const nearSun = smooth(155, 54, distSun);
      // From afar the turn is free to choose. Arrive with the largest spot group left of the centre;
      // rotation then carries it across the disc.
      if (lastSunNear < 0.004) {
        const azimuth = Math.atan2(camera.position.x - SUN_POS.x, camera.position.z - SUN_POS.z);
        sunTurn = sunTurnTowards(azimuth - 0.45) - time * SUN_SPIN;
      }
      sun.body.rotation.y = sunTurn + time * SUN_SPIN;
      const curFilter = getGlobalStarFilter();
      if (Math.abs(nearSun - lastSunNear) > 0.002 || curFilter !== lastSunFilter) {
        applyCanonicalSun(sun, { near: nearSun });
        lastSunNear = nearSun;
        lastSunFilter = curFilter;
      }
      const su = sun.bodyMat.uniforms;
      const sunTailFade = lastFree || lastJourney === 'outward' ? 1.0 : (1.0 - smooth(0.88, 0.972, u));
      const beaconBoost = curFilter === 'true' ? (0.34 * smooth(110, 260, distSun) + 0.62 * smooth(260, 1200, distSun)) : 0.0;
      su.uIntensity.value = (lerp(0.92, 0.96, nearSun) + beaconBoost) * sunTailFade;
      sun.coronaMat.uniforms.uIntensity.value = (curFilter === 'coronagraph' ? 1.05 : lerp(0.82, 0.78, nearSun) + (curFilter === 'true' ? 0.55 * smooth(140, 900, distSun) : 0.0)) * sunTailFade;
      sun.closeUp = lastFree; // the flights of the film pass low over the Sun and keep their picture
      sun.update(time, camera, height);
    } else lastSunNear = -1;
    // The planets share this camera pose until the next frame.
    for (const planet of planetList) {
      if (!planet.root.visible) continue;
      camera.getWorldPosition(planetEye);
      break;
    }
    if (neptune.root.visible) {
      neptune.root.updateMatrixWorld();
      neptune.sample(time * 0.6, planetEye, neptune.solarLight.direction);
    }
    if (plutoObj.visible) {
      plutoObj.updateMatrixWorld();
      // Pluto and Charon retain their mutual orientation when time is
      // paused. Pluto's prime meridian runs along the edge of this map.
      charonLocal.copy(charon.mesh.position).applyQuaternion(charon.plane.quaternion);
      pluto.sample(0, planetEye, pluto.solarLight.direction);
      pluto.uniforms.drift.value = Math.atan2(charonLocal.z, charonLocal.x) / (2 * Math.PI) - .5;
    }
    if (uranus.root.visible) {
      uranus.root.updateMatrixWorld();
      uranus.sample(time * 0.4, planetEye, uranus.solarLight.direction);
    }
    if (saturn.root.visible) {
      if (!rings.asked) void rings.load();
      saturn.root.updateMatrixWorld();
      saturn.sample(time, planetEye, saturn.solarLight.direction);
    }
    if (jupiter.root.visible) {
      jupiter.root.updateMatrixWorld();
      jupiter.sample(time, planetEye, jupiter.solarLight.direction);
    }
    planetExtras.update(time, lastFree, camera, ioEntry?.mesh);
    if (mars.root.visible) {
      mars.root.updateMatrixWorld();
      mars.sample(time * 0.15, planetEye, mars.solarLight.direction);
    }
    if (venusObj.visible) {
      venusObj.updateMatrixWorld();
      venus.sample(time * 0.08, planetEye, venus.solarLight.direction);
    }
    if (mercuryObj.visible) {
      mercuryObj.updateMatrixWorld();
      mercury.sample(time * 0.04, planetEye, mercury.solarLight.direction);
    }
    updateCloudMotion(time, camera, !lastFree && ctx.journey === 'outward' ? ctx.outwardU : null, lastFree);
    // The ground turns once in 243 days, far too slowly to see here.
    if (venusView === 'radar') venus.uniforms.drift.value = 0;
    if (belt.root.visible) {
      belt.update(time, height);
    }
    reliefs.update(camera.position, lastFree);
  }

  function dispose() {
    if (solarDisposed) return;
    solarDisposed = true;
    clearTimeout(fineRest);
    for (const asset of [...Object.values(film), radar, ...previews.values(), ...moonMaps.values(), ...fineMaps.values()]) asset.forget();
    clearTimeout(retirement);
    clearTimeout(radarRest);
    closing.abort();
    jupiterViews.dispose();
    reliefs.dispose();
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
    uranus.dispose();
    saturn.dispose();
    jupiter.dispose();
    mars.dispose();
    drawnMars?.dispose();
    for (const t of ownedTextures) { try { t.dispose(); } catch {} }
    venus.dispose();
    mercury.dispose();
    distantEarth.dispose();
    hairlines.dispose();
    kuiper.dispose();
    streaks.dispose();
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
    return b ? out.copy(layout.position(b)) : null;
  }

  function getBodyMeta(key) {
    if (key === 'ceres') return { key, worldR: CERES_SCALE, isMoving: false, minDist: CERES_SCALE * 1.5, maxDist: 45 };
    if (key === 'comet67p') return { key, worldR: 1.15, isMoving: false, minDist: 1.8, maxDist: 110 };
    if (key === 'halley') return { key, worldR: 1.9, isMoving: false, minDist: 2.8, maxDist: 220 };
    if (key === 'moon') {
      const r = EARTH_DOT_SCALE * .2724;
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
        minDist: b.r * (b.id === 'sun' ? 1.28 : 1.42),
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
      test('moon', 'Moon', _wp, EARTH_DOT_SCALE * .2724, 10);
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
    prepareBodyView,
    setParked,
    getBodyView,
    getBodyWorldPos,
    storySky, solarBoundary,
    departureMars: mars,
    enterExplore(camera) {
      layout.enterExplore(camera, lastU, lastJourney);
      if (lastJourney) {
        lastJourney = null;
        sampleOrbits((lastOrbitWall ?? 0) + daylightAdvance);
      }
    },
    getBodyMeta,
    getMoonLight,
    pictures,
    getImageState,
    showDaylight,
    pickBody,
    setVenusView,
    async setJupiterView(id) {
      const shown = await jupiterViews.set(id);
      if (shown === 'hubble' && visited === 'jupiter') fineMaps.get('jupiter')?.want();
      return shown;
    },
    missingPart,
    get hasClouds() { return distantEarth.hasClouds; },
    // Whether the measured rings of Saturn or the measured heights of this body are on screen.
    measured: key => key === 'saturn' ? rings.measured : reliefs.shows(key),
    get venusView() { return venusView; },
    get jupiterView() { return jupiterViews.view; },
    get reliefs() { return reliefs.report(); },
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
