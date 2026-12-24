// Saturn's rings from measured profiles: how much starlight they let through (Cassini UVIS) and how bright their
// lit and unlit sides are (Voyager). The light law below continues these measurements to other angles.
// Sources, processing and limits: PLANET-IMAGERY.md. scripts/pack-saturn-rings.mjs writes the table.
import * as T from 'three';
import { MOON_SHADOW_GLSL } from './solar-light.js';
import { FROM, drawn, rebuilt } from './proof-sources.js';

export const RINGS = { asset: 'planets/saturn-rings.bin', steps: 4096, inner: 74000, outer: 140700, equator: 60268 }; // km
// Largest values of the three channels: light held back, single scattering times that, light that several scatterings bring through.
export const RING_RANGE = [1, 0.5, 0.05];
// Angles of the two Voyager profiles, from their labels: incidence, emission and phase in degrees.
export const VOYAGER = { lit: [81.95, 66.7, 47], unlit: [86.13, 101.9, 46.6] };
const PHASE_POWER = 3.301; // A ring, Dones et al. 1993 as quoted in arXiv:1310.2966
const REST_SUN = Math.cos(VOYAGER.unlit[0] * Math.PI / 180);
// The rings share the scale of the globe. Saturn's disc returns .499 of the light at full phase (V, globe alone, Mallama et al.
// 2017, arXiv:1609.05048, uncertain by about a tenth). The disc in this scene comes out at .4295 there, so an I/F of one is drawn at .861.
export const DISPLAY = 0.4295 / 0.499;
export const RING_CREDIT = 'NASA PDS Ring-Moon Systems Node, Cassini UVIS and Voyager';
const PROFILE = rebuilt('the rings of Saturn', FROM.saturnProfile, { note: 'The gaps and the brightness of the rings are measured, the light on them is simulated.' });
const SKETCH = drawn('the rings of Saturn', FROM.saturnRings, { note: 'The edges of the rings follow published sizes, their texture does not.' });
/** What the rings show, for the caption of a saved picture. The medians of a few wide regions are a drawing. */
export const ringLayer = measured => measured ? { data: RING_CREDIT, proof: PROFILE } : { illustrated: 'rings of Saturn', proof: SKETCH };

/** Brightness (I/F) of a ring. sun and eye are the sines of the elevation above the ring plane, phase is in radians. */
export function ringLight([held, strength, rest], sun, eye, phase, sameSide) {
  if (held <= 0) return 0;
  const tau = -Math.log(Math.max(1e-4, 1 - held));
  const scatter = strength / held * (Math.max(0, Math.PI - phase) / (Math.PI - VOYAGER.lit[2] * Math.PI / 180)) ** PHASE_POWER;
  if (sameSide) return scatter * sun / (sun + eye) * (1 - Math.exp(-tau * (1 / sun + 1 / eye)));
  const d = tau * (1 / sun - 1 / eye);
  const through = Math.abs(d) < 0.01 ? tau / eye * Math.exp(-tau / eye) * (1 - d / 2)
    : (Math.exp(-tau / eye) - Math.exp(-tau / sun)) * sun / (eye - sun);
  return scatter * through + rest * sun / REST_SUN;
}

/** The same law for shaders. band: a read of the ring texture, whose alpha holds the light held back. */
export const RING_LIGHT_GLSL = `
  float ringLight(vec4 band, float sun, float eye, float cosPhase, bool sameSide) {
    float tau = -log(max(.0001, 1. - band.a));
    // A graphics card may return a little more than pi here, and pow() of a negative number is undefined.
    float phase = acos(clamp(cosPhase, -1., 1.));
    float scatter = band.r / max(band.a, .0001) * pow(max(0., 3.14159265 - phase) * ${(1 / (Math.PI - VOYAGER.lit[2] * Math.PI / 180)).toFixed(7)}, ${PHASE_POWER});
    if (sameSide) return scatter * sun / (sun + eye) * (1. - exp(-tau * (1. / sun + 1. / eye)));
    float d = tau * (1. / sun - 1. / eye);
    float through = abs(d) < .01 ? tau / eye * exp(-tau / eye) * (1. - .5 * d)
      : (exp(-tau / eye) - exp(-tau / sun)) * sun / (eye - sun);
    return scatter * through + band.g * sun * ${(1 / REST_SUN).toFixed(5)};
  }
`;

// The profiles hold one colour near 460 nm, drawn as blue. Green and red follow from the slope of the spectrum that Cassini VIMS
// measured between 350 and 550 nm: 2.8 to 3.8 per micrometre in the A and B rings, more in B, and 2.0 to 3.2 in the Cassini Division
// (Filacchione et al. 2012, arXiv:1203.6230). The rise goes on to about 600 nm and ends there (Nicholson et al. 2008). The C ring is
// given the value of the Division. Green and blue sit at the peaks of sRGB, 549 and 464 nm.
const tint = slope => `vec3(${(1 + slope * .051).toFixed(3)}, 1., ${(1 - slope * .085).toFixed(3)})`;
// A ring in shadow stays black and still hides what lies behind it.
export const RING_FRAGMENT = `
  varying vec3 vLocal;
  uniform vec3 eye;
  ${MOON_SHADOW_GLSL}
  uniform vec2 uRingUV;
  uniform sampler2D uProfile;
  ${RING_LIGHT_GLSL}
  void main() {
    float r = length(vLocal.xz);
    vec4 band = texture2D(uProfile, vec2(r * uRingUV.x + uRingUV.y, .5));
    if (band.a < .0005) discard;
    vec3 L = normalize(uLocalSun.xyz - vLocal), v = normalize(eye - vLocal);
    float sun = max(.002, abs(L.y)), look = max(.02, abs(v.y));
    // The front face points north. Use the actual side being drawn
    // even if the camera changes after the scene has been sampled.
    bool sunlit = gl_FrontFacing == (L.y >= 0.);
    float light = ringLight(band, sun, look, dot(v, L), sunlit) * globeVisibility(vLocal) * moonVisibility(vLocal);
    float km = r * ${RINGS.equator.toFixed(1)};
    vec3 tint = km > 122050. ? ${tint(3.1)} : km > 91975. && km < 117570. ? ${tint(3.5)} : ${tint(2.6)};
    float cover = 1. - pow(max(.0001, 1. - band.a), 1. / look);
    gl_FragColor = vec4(${DISPLAY.toFixed(4)} * light / tint.b * tint, cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Medians of the measured regions, with the wide gaps: from km, held back, single scattering, rest.
const REGIONS = [[74658, .076, .0070, .0012], [87343, 0, 0, 0], [87610, .10, .0098, .0014], [91975, .72, .159, .0040], [99000, .967, .272, .0012],
  [104500, .996, .285, .0003], [110000, .951, .263, .0017], [117570, 0, 0, 0], [117930, .084, .0134, .0033], [122050, .49, .100, .0067],
  [133423, 0, 0, 0], [133745, .456, .101, .0058], [136487, 0, 0, 0], [136522, .456, .101, .0058], [136770, 0, 0, 0], [140180, .1, .008, .0002], [140270, 0, 0, 0]];

/** Three values for each step: the packed table, or the medians of the regions while there is none. */
export function ringProfile(bytes) {
  const { steps, inner, outer } = RINGS, out = new Float32Array(steps * 3);
  if (bytes) {
    if (bytes.byteLength !== steps * 6) throw new Error('Unexpected size of the ring table');
    const view = new DataView(bytes);
    for (let i = 0; i < out.length; i++) out[i] = view.getUint16(i * 2, true) / 65535 * RING_RANGE[i % 3];
    return out;
  }
  for (let i = 0, k = -1; i < steps; i++) {
    const r = inner + (i + 0.5) * (outer - inner) / steps;
    while (k + 1 < REGIONS.length && REGIONS[k + 1][0] <= r) k++;
    if (k >= 0) out.set(REGIONS[k].slice(1), i * 3);
  }
  return out;
}

/**
 * One row of half floats with a complete mip chain: scattering, rest, 0, light held back. Averages of these values stay
 * correct for a view from above, so narrow gaps fade as they should with distance.
 */
export function ringTexture(profile, texture) {
  const { toHalfFloat } = T.DataUtils, mipmaps = [];
  let level = new Float32Array(RINGS.steps * 4);
  for (let i = 0; i < RINGS.steps; i++) level.set([profile[i * 3 + 1], profile[i * 3 + 2], 0, profile[i * 3]], i * 4);
  for (let width = RINGS.steps; ; width >>= 1) {
    mipmaps.push({ data: Uint16Array.from(level, toHalfFloat), width, height: 1 });
    if (width === 1) break;
    const next = new Float32Array(width * 2);
    for (let i = 0; i < next.length; i++) { const k = (i >> 2) * 8 + (i & 3); next[i] = (level[k] + level[k + 4]) / 2; }
    level = next;
  }
  if (texture) {
    // Same size and format, so three only uploads the new values.
    texture.image = mipmaps[0];
    texture.mipmaps = mipmaps;
    texture.needsUpdate = true;
    return texture;
  }
  const map = new T.DataTexture(mipmaps[0].data, RINGS.steps, 1, T.RGBAFormat, T.HalfFloatType);
  map.name = 'Saturn radial profile';
  map.mipmaps = mipmaps;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/**
 * The rings of one scene. They start with the medians of the regions and take the measured table when it arrives. A failed request
 * keeps the medians, and the next call asks again.
 */
export function makeRings(get) {
  const map = ringTexture(ringProfile(null));
  const rings = { map, inner: RINGS.inner / RINGS.equator, outer: RINGS.outer / RINGS.equator, asked: false, missed: false, measured: false };
  let request = null, closed = false;
  rings.load = () => {
    rings.asked = true;
    if (rings.measured || closed) return Promise.resolve();
    return request ??= get().then(ringProfile).then(profile => {
      if (closed) return;
      ringTexture(profile, map);
      rings.measured = true;
      rings.missed = false;
    }).catch(() => { rings.missed = true; }).finally(() => { request = null; });
  };
  rings.dispose = () => { closed = true; map.dispose(); };
  return rings;
}
