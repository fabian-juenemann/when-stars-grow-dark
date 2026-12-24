// Alpha Centauri is a reference scene outside the film catalogue.
// ALPHA-CENTAURI.md records the observations, model choices and separate display scales.
// Solid planetary paths trace Proxima b and d. Dashed paths illustrate two hypotheses.

import * as T from 'three';
import { makeStarAsset, getGlobalStarFilter } from './star-assets.js';
import { clamp, smooth } from '/saltkit/engine/math.js';
import { fitVerticalFov } from '/saltkit/engine/viewport.js';
import { prebake, takeBaked } from './bake-slice.js';
import { makeProximaB, ensureProximaClimate, stepProximaClimate } from './proxima-climate.js';
import { FROM, drawn, rebuilt, supposed } from './proof-sources.js';
import { GAIA } from './picture-caption.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const AB_PERIOD = 79.762;
const AB_SECONDS = 74;
const A_MASS = 1.0788;
const B_MASS = 0.9092;
const AB_E = 0.51947;
const S1_E = 0.38;
const P_E = 0.497;
const INNER_SCALE = 28;
const SOLAR_RADIUS_AU = 695700 / 149597870.7;
const AB_MAJOR_AU = 17.493 / 0.75081;
const OUTER_DISTANCE_AU = 12060.259;
const OUTER_AU_PER_UNIT = OUTER_DISTANCE_AU / 12.3;
const A_SOLAR = 1.2175, B_SOLAR = 0.8591, P_SOLAR = 0.141; // measured radii in solar radii
const A_RADIUS = 0.70;
const B_RADIUS = A_RADIUS * B_SOLAR / A_SOLAR;
const P_RADIUS = 0.255;
// In these views Proxima b is on screen, so its climate maps are needed.
const NEAR_PROXIMA = new Set(['proxima', 'pd', 'pb']);

function solveKepler(M, e) {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 5; i++) {
    E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  return E;
}

// The focus of the ellipse is the origin. Both the ribbon and the body use this parametrisation.
function onEllipse(out, a, e, E) {
  return out.set(a * (Math.cos(E) - e), 0, a * Math.sqrt(1 - e * e) * Math.sin(E));
}

// Physical offset from the AB barycentre in au. Use years from the 2024 reference
// epoch so the full wide orbit can be sampled independently of the animation clock.
export function createProximaOrbit() {
  const radial = new T.Vector3(-0.44131101, -0.72467658, -0.52923382).normalize();
  const tangent = new T.Vector3(-0.35822674, 0.68301113, -0.63652918);
  tangent.addScaledVector(radial, -radial.dot(tangent)).normalize();
  const rate = TAU / 511000;
  const mean = -rate * 278000;
  const initial = solveKepler(mean, P_E);
  const major = OUTER_DISTANCE_AU / (1 - P_E * Math.cos(initial));
  const minor = major * Math.sqrt(1 - P_E * P_E);
  const angle = Math.atan2(minor * Math.sin(initial), major * (Math.cos(initial) - P_E));
  const x = radial.clone().multiplyScalar(Math.cos(angle)).addScaledVector(tangent, -Math.sin(angle));
  const z = tangent.clone().multiplyScalar(Math.cos(angle)).addScaledVector(radial, Math.sin(angle));
  return {
    radial,
    majorAu: major,
    frame: new T.Matrix4().makeBasis(x, new T.Vector3().crossVectors(z, x), z),
    positionAt(years, out) {
      const E = solveKepler((mean + years * rate) % TAU, P_E);
      return out.copy(x).multiplyScalar(major * (Math.cos(E) - P_E)).addScaledVector(z, minor * Math.sin(E));
    }
  };
}

// The sky frame runs east, north and away from the Sun. Position angles increase east of north.
// In the orbital frame, +X is periapsis and +Z is the direction of motion there.
function orbitalFrame(inclination, node, periapsis) {
  const i = inclination * DEG, O = node * DEG, w = periapsis * DEG;
  const asc = new T.Vector3(Math.sin(O), Math.cos(O), 0);
  const quad = new T.Vector3(Math.cos(O) * Math.cos(i), -Math.sin(O) * Math.cos(i), Math.sin(i));
  const x = asc.clone().multiplyScalar(Math.cos(w)).addScaledVector(quad, Math.sin(w));
  const z = quad.clone().multiplyScalar(Math.cos(w)).addScaledVector(asc, -Math.sin(w));
  return new T.Matrix4().makeBasis(x, new T.Vector3().crossVectors(z, x), z);
}

function tangentFrame(ra, dec) {
  const x = Math.cos(ra * DEG), y = Math.sin(ra * DEG);
  const c = Math.cos(dec * DEG), s = Math.sin(dec * DEG);
  return new T.Matrix4().makeBasis(
    new T.Vector3(-y, x, 0), new T.Vector3(-x * s, -y * s, c), new T.Vector3(x * c, y * c, s)
  );
}

// A small indexed strip gives the guides a stable width on WebGL implementations with 1 px lines.
// The tangent is projected analytically so sharp zooms never require rebuilding geometry.
function makeOrbit({ a, e = 0, color, dashes = 0, viewport, track, name }) {
  const segments = 144;
  const position = new Float32Array((segments + 1) * 6);
  const tangent = new Float32Array((segments + 1) * 4);
  const uv = new Float32Array((segments + 1) * 4);
  const index = new Uint16Array(segments * 6);
  const p = new T.Vector3();
  for (let j = 0; j <= segments; ++j) {
    const k = j * 2;
    const E = TAU * j / segments;
    onEllipse(p, a, e, E);
    for (let side = 0; side < 2; ++side) {
      p.toArray(position, (k + side) * 3);
      const n = (k + side) * 2;
      tangent[n] = -Math.sin(E);
      tangent[n + 1] = Math.sqrt(1 - e * e) * Math.cos(E);
      uv[n] = side * 2 - 1;
      uv[n + 1] = j * dashes / segments;
    }
    if (j < segments) index.set([k, k + 1, k + 2, k + 1, k + 3, k + 2], j * 6);
  }
  const geo = track(new T.BufferGeometry());
  geo.setAttribute('position', new T.BufferAttribute(position, 3));
  geo.setAttribute('aTangent', new T.BufferAttribute(tangent, 2));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geo.setIndex(new T.BufferAttribute(index, 1));
  const mat = track(new T.ShaderMaterial({
    name,
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    uniforms: {
      uViewport: { value: viewport },
      uColor: { value: new T.Color(color) },
      uOpacity: { value: 0 }
    },
    vertexShader: `
      attribute vec2 aTangent;
      uniform vec2 uViewport;
      varying vec2 vStrip;
      void main() {
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 t = projectionMatrix * modelViewMatrix * vec4(aTangent.x, 0.0, aTangent.y, 0.0);
        vec2 d = (t.xy * p.w - p.xy * t.w) * uViewport;
        vec2 side = vec2(-d.y, d.x) * inversesqrt(max(1.e-8, dot(d, d)));
        p.xy += 2.45 * uv.x * side * p.w / uViewport;
        vStrip = uv;
        gl_Position = p;
      }
    `,
    fragmentShader: `
      varying vec2 vStrip;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        float a = 1.0 - smoothstep(0.06, 1.0, abs(vStrip.x));
        float w = min(0.24, max(0.015, fwidth(vStrip.y) * 0.55));
        float dash = 1.0 - smoothstep(0.29 - w, 0.29 + w, abs(fract(vStrip.y + 0.5) - 0.5));
        gl_FragColor = vec4(uColor, a * dash * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const mesh = new T.Mesh(geo, mat);
  mesh.name = name;
  mesh.renderOrder = -1;
  return mesh;
}

function makeHabitableZoneRing({ rIn, rOut, lean, track, name }) {
  const geo = track(new T.RingGeometry(rIn, rOut, lean ? 64 : 112, 1));
  geo.rotateX(-Math.PI / 2);
  const mat = track(new T.ShaderMaterial({
    name,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
    uniforms: {
      uIn: { value: rIn },
      uOut: { value: rOut },
      uOpacity: { value: 0 }
    },
    vertexShader: `
      varying vec2 vXZ;
      void main() {
        vXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uIn;
      uniform float uOut;
      uniform float uOpacity;
      varying vec2 vXZ;
      void main() {
        float u = (length(vXZ) - uIn) / (uOut - uIn);
        float bell = smoothstep(0.0, 0.28, u) * (1.0 - smoothstep(0.59, 1.0, u));
        gl_FragColor = vec4(vec3(0.035, 0.50, 0.30), bell * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const mesh = new T.Mesh(geo, mat);
  mesh.name = name;
  mesh.renderOrder = -2;
  return mesh;
}

// Bake the illustrative impact basins, ejecta and tangent slopes in short background slices.
function* bakeCraterTexture() {
  const W = 512, H = 256;
  const h = new Float32Array(W * H);
  const rim = new Float32Array(W * H);
  const cosLat = new Float32Array(H);
  const sinLat = new Float32Array(H);
  const cosLon = new Float32Array(W);
  const sinLon = new Float32Array(W);
  for (let y = 0; y < H; y++) {
    const lat = ((y + 0.5) / H - 0.5) * Math.PI;
    cosLat[y] = Math.cos(lat);
    sinLat[y] = Math.sin(lat);
  }
  for (let x = 0; x < W; x++) {
    const lon = ((x + 0.5) / W - 0.5) * Math.PI * 2;
    cosLon[x] = Math.cos(lon);
    sinLon[x] = Math.sin(lon);
  }
  let seed = 20261218;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const total = 342;
  for (let i = 0; i < total; i++) {
    const cy = rnd() * 2 - 1;
    const cphi = rnd() * Math.PI * 2;
    const cr = Math.sqrt(Math.max(0, 1 - cy * cy));
    const cx = cr * Math.cos(cphi), cz = cr * Math.sin(cphi);
    const latC = Math.asin(cy);
    const lonC = Math.atan2(cz, cx);
    const rad = i < 7 ? (0.13 + rnd() * 0.12) : i < 45 ? (0.06 + rnd() * 0.07) : (0.016 + rnd() * 0.043);
    const depth = (0.55 + rnd() * 0.45) * Math.min(1, rad * 8);
    const ext = rad * 1.45;
    const y0 = Math.max(0, Math.floor(((latC - ext) / Math.PI + 0.5) * H));
    const y1 = Math.min(H - 1, Math.ceil(((latC + ext) / Math.PI + 0.5) * H));
    const minCos = Math.min(Math.cos(Math.min(Math.PI * 0.499, Math.abs(latC) + ext)), 1);
    const dLon = minCos < 0.08 ? Math.PI : Math.min(Math.PI, ext / minCos + 0.02);
    const dxSpan = Math.min(W / 2, Math.ceil((dLon / (Math.PI * 2)) * W) + 1);
    const xCenter = Math.round((lonC / (Math.PI * 2) + 0.5) * W);
    const cosCut = Math.cos(ext);
    for (let y = y0; y <= y1; y++) {
      const cl = cosLat[y], sl = sinLat[y];
      const row = y * W;
      for (let dx = -dxSpan; dx < Math.min(dxSpan + 1, W / 2); dx++) {
        const x = ((xCenter + dx) % W + W) % W;
        const dot = cl * cosLon[x] * cx + sl * cy + cl * sinLon[x] * cz;
        if (dot <= cosCut) continue;
        const ang = Math.sqrt(Math.max(0, 2 - 2 * dot));
        const u = ang / rad;
        if (u >= 1.42) continue;
        const bowl = (u * u - 1.0) * (1.0 - sstep(0.72, 1.02, u));
        const rt = (u - 0.98) * 5.0;
        const rm = Math.exp(-rt * rt) * 0.28;
        const et = (u - 1.08) * 2.8;
        const ej = Math.exp(-et * et) * 0.45 * depth;
        const idx = row + x;
        h[idx] += (bowl * 0.54 + rm) * depth;
        if (ej > rim[idx]) rim[idx] = Math.min(1, ej);
      }
    }
    if ((i & 7) === 7) yield;
  }
  const rgba = new Uint8Array(W * H * 4);
  const inv2dLon = W / (4 * Math.PI);
  const inv2dLat = H / (2 * Math.PI);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    const rowU = Math.min(H - 1, y + 1) * W;
    const rowD = Math.max(0, y - 1) * W;
    const sec = 1 / Math.max(0.22, cosLat[y]);
    for (let x = 0; x < W; x++) {
      const xL = (x + W - 1) % W;
      const xR = (x + 1) % W;
      const idx = row + x;
      const gE = Math.max(-12, Math.min(12, (h[row + xR] - h[row + xL]) * inv2dLon * sec));
      const gN = Math.max(-12, Math.min(12, (h[rowU + x] - h[rowD + x]) * inv2dLat));
      const o = idx * 4;
      rgba[o]     = Math.max(0, Math.min(255, Math.round((h[idx] / 1.6 + 0.5) * 255)));
      rgba[o + 1] = Math.max(0, Math.min(255, Math.round(rim[idx] * 255)));
      rgba[o + 2] = Math.max(0, Math.min(255, Math.round((gE / 24 + 0.5) * 255)));
      rgba[o + 3] = Math.max(0, Math.min(255, Math.round((gN / 24 + 0.5) * 255)));
    }
    if ((y & 31) === 31) yield;
  }
  return rgba;
}

function buildCraterTexture(track) {
  const W = 512, H = 256;
  const rgba = takeBaked('alpha-cen-craters', bakeCraterTexture);
  const tex = new T.DataTexture(rgba, W, H, T.RGBAFormat);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return track(tex);
}

// Two adjacent noise slices in one bilinear fetch. Only the two sampled channels are stored.
function* bakeNoiseLut3D() {
  const S = 256;
  const raw = new Uint8Array(S * S);
  let seed = 13374209;
  for (let i = 0; i < raw.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    raw[i] = seed >>> 24;
  }
  const rg = new Uint8Array(S * S * 2);
  for (let y = 0; y < S; y++) {
    const y2 = (y + 17) & 255;
    for (let x = 0; x < S; x++) {
      const x2 = (x + 37) & 255;
      const o = (y * S + x) * 2;
      rg[o] = raw[y * S + x];
      rg[o + 1] = raw[y2 * S + x2];
    }
    if ((y & 63) === 63) yield;
  }
  return rg;
}

function buildNoiseLut3D(track) {
  const S = 256;
  const rg = takeBaked('alpha-cen-noise3d', bakeNoiseLut3D);
  const tex = new T.DataTexture(rg, S, S, T.RGFormat);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return track(tex);
}

const EXO_NOISE_GLSL = `
  uniform sampler2D uNoiseTex;
  float n3(vec3 x) {
    vec3 p = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    vec2 uv = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy;
    vec2 rg = texture2D(uNoiseTex, (uv + 0.5) / 256.0).rg;
    return mix(rg.r, rg.g, f.z);
  }
  float fbm3(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 3; i++) { v += a * n3(p); p = p * 2.06 + vec3(13.1, -7.7, 5.3); a *= 0.5; }
    return v;
  }
  float fbm4(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * n3(p); p = p * 2.06 + vec3(13.1, -7.7, 5.3); a *= 0.5; }
    return v;
  }
  float ridged3(vec3 p) {
    float v = 0.0, a = 0.52;
    for (int i = 0; i < 3; i++) { float s = 1.0 - abs(n3(p) * 2.0 - 1.0); v += a * s * s; p = p * 2.18 + vec3(-9.4, 4.8, 11.2); a *= 0.5; }
    return v;
  }
`;

// One unit sphere for all four worlds. The two giant planet scenarios share a shader. Proxima b has its own in proxima-climate.js.
function makeExoplanetMesh({ geo, radius, style, track, name, noiseTex, craterMap = null }) {
  const needsBasis = style === 'rock';
  const uniforms = {
    uSunDir: { value: new T.Vector3() },
    uSecondDir: { value: new T.Vector3() },
    uThirdDir: { value: new T.Vector3() },
    uSunTint: { value: new T.Vector3() },
    uSecondTint: { value: new T.Vector3() },
    uThirdTint: { value: new T.Vector3() },
    uIrradiance: { value: new T.Vector3() },
    uSinRadius: { value: new T.Vector3() },
    uExposure: { value: 1 },
    uTime: { value: 0 },
    uNoiseTex: { value: noiseTex }
  };
  if (!needsBasis) uniforms.uIce = { value: style === 'ice' ? 1 : 0 };
  if (style === 'rock') uniforms.uCraterMap = { value: craterMap };

  const vertexShader = needsBasis ? `
    varying vec3 vWorldP;
    varying vec3 vWorldN;
    varying vec3 vLocalN;
    varying vec3 vBasisX;
    varying vec3 vBasisY;
    varying vec3 vBasisZ;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldP = wp.xyz;
      mat3 mm = mat3(modelMatrix);
      vWorldN = normalize(mm * normal);
      vLocalN = normalize(normal);
      vBasisX = normalize(mm * vec3(1.0, 0.0, 0.0));
      vBasisY = normalize(mm * vec3(0.0, 1.0, 0.0));
      vBasisZ = normalize(mm * vec3(0.0, 0.0, 1.0));
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  ` : `
    varying vec3 vWorldP;
    varying vec3 vWorldN;
    varying vec3 vLocalN;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldP = wp.xyz;
      vWorldN = normalize(mat3(modelMatrix) * normal);
      vLocalN = normalize(normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  let bodyGlsl = '';
  let extraHeader = '';
  if (!needsBasis) {
    extraHeader = 'uniform float uIce;';
    bodyGlsl = `
      // Latitude-dependent shear and a tilted vortex break the regularity of the cloud belts.
      float lat = q.y;
      float shear = 0.37 * sin(16.0 * lat + 0.42) + 0.22 * cos(29.0 * lat);
      vec3 flow = q * vec3(3.8, 8.2, 3.8) + vec3(shear, 0.0, -0.5 * shear);
      float billow = fbm4(flow + vec3(1.7, 0.45, uTime * 0.012)) - 0.44;
      vec3 storm = q - normalize(vec3(0.7, -0.26, 0.62));
      float oval = dot(storm.xz, storm.xz) * 13.0 + storm.y * storm.y * 78.0;
      float wake = exp(-oval);
      float swirl = smoothstep(0.0, 0.7, wake) * storm.x + 0.025 * sin(oval * 5.0) * wake;
      float y = lat + billow * 0.082 + (0.25 * swirl + wake * 0.052) * (1.0 - uIce);
      vec3 band = vec3(q.x, y, q.z);
      float rolls = fbm3(band * vec3(11.0, 38.0, 11.0) + billow * 2.8);
      float fibres = fbm3(band * vec3(24.0, 92.0, 24.0) + rolls * 1.8);
      float belt = 0.5 + 0.5 * sin(y * 24.0 + 1.1 + 1.7 * rolls);
      float ripple = 0.5 + 0.5 * cos(y * 89.0 + fibres * 3.6);
      float jet = 0.5 + 0.5 * sin(y * 176.0 + rolls * 2.5);
      float wave = belt * 0.51 + ripple * 0.19 + jet * 0.06 + rolls * 0.24;
      vec3 cream = mix(vec3(0.24, 0.125, 0.069), vec3(0.86, 0.72, 0.50), wave);
      cream = mix(cream, vec3(0.24, 0.26, 0.29), smoothstep(0.58, 0.96, abs(lat)) * 0.69);
      cream = mix(cream, vec3(0.74, 0.48, 0.30), wake * (0.45 + 0.35 * ripple));
      vec3 ice = mix(vec3(0.035, 0.135, 0.245), vec3(0.24, 0.51, 0.69), wave * 0.7 + 0.25 * billow);
      ice = mix(ice, vec3(0.25, 0.58, 0.71), smoothstep(0.36, 0.96, abs(lat)) * 0.71);
      float cloud = smoothstep(0.54, 0.78, rolls * 0.47 + fibres * 0.53 + 0.065 * jet);
      col = mix(mix(cream, ice, uIce), vec3(0.89, 0.86, 0.80), cloud * (0.38 + 0.38 * uIce));
      col *= 0.74 + 0.41 * fibres + 0.23 * rolls;
      rimCol = mix(vec3(1.0, 0.77, 0.50), vec3(0.43, 0.77, 1.0), uIce);
      rimAmt = 0.24;
    `;
  } else {
    extraHeader = 'uniform sampler2D uCraterMap; varying vec3 vBasisX; varying vec3 vBasisY; varying vec3 vBasisZ;';
    bodyGlsl = `
      vec2 suv = vec2(atan(q.z, q.x) / 6.2831853 + 0.5, asin(clamp(q.y, -0.9999, 0.9999)) / 3.14159265 + 0.5);
      vec4 cr = texture2D(uCraterMap, suv);
      float cH = (cr.r - 0.5) * 1.6;
      float cRim = cr.g;
      float gE = (cr.b - 0.5) * 24.0;
      float gN = (cr.a - 0.5) * 24.0;
      float macro = fbm4(q * 3.6 + vec3(-1.3, 2.7, 0.9));
      float mid = fbm3(q * 10.0 + vec3(4.1, -3.2, 1.8));
      float rdg = ridged3(q * 8.2 + vec3(2.4, 1.1, -4.5));
      col = mix(vec3(0.18, 0.14, 0.14), vec3(0.47, 0.35, 0.28), smoothstep(0.32, 0.68, macro));
      col = mix(col, vec3(0.70, 0.55, 0.44), clamp(cRim * 0.85 + smoothstep(0.62, 0.90, rdg) * 0.26, 0.0, 0.78));
      float regolith = n3(q * 131.0 + rdg);
      col *= clamp(0.57 + 0.47 * mid + cH * 0.56 + regolith * 0.26, 0.41, 1.28);
      vec2 hLen = vec2(q.x, q.z);
      vec3 east = dot(hLen, hLen) > 1e-6 ? normalize(vec3(-q.z, 0.0, q.x)) : vec3(0.0, 0.0, 1.0);
      vec3 north = cross(east, q);
      float eps = 0.008;
      float mE = clamp((n3(normalize(q + east * eps) * 14.0) - n3(q * 14.0)) / eps, -8.0, 8.0);
      float mN = clamp((n3(normalize(q + north * eps) * 14.0) - n3(q * 14.0)) / eps, -8.0, 8.0);
      vec3 nL = normalize(q - (east * (gE * 0.055 + mE * 0.018) + north * (gN * 0.055 + mN * 0.018)));
      n = normalize(vBasisX * nL.x + vBasisY * nL.y + vBasisZ * nL.z);
      rimAmt = 0.0;
    `;
  }

  const fragmentShader = `
    uniform vec3 uSunDir;
    uniform vec3 uSecondDir;
    uniform vec3 uThirdDir;
    uniform vec3 uSunTint;
    uniform vec3 uSecondTint;
    uniform vec3 uThirdTint;
    uniform vec3 uIrradiance;
    uniform vec3 uSinRadius;
    uniform float uExposure;
    uniform float uTime;
    varying vec3 vWorldP;
    varying vec3 vWorldN;
    varying vec3 vLocalN;
    ${extraHeader}
    ${EXO_NOISE_GLSL}

    // The undisturbed sphere hides sources below the horizon even on a tilted crater wall.
    float distantLight(vec3 light, float radius, vec3 base, vec3 normal) {
      return smoothstep(-radius, radius, dot(base, light)) * max(0.0, dot(normal, light));
    }

    void main() {
      vec3 q = normalize(vLocalN);
      vec3 n0 = normalize(vWorldN);
      vec3 n = n0;
      vec3 v = normalize(cameraPosition - vWorldP);
      vec3 s = uSunDir;
      float ndl0 = dot(n0, s);
      float ndv = clamp(dot(n0, v), 0.0, 1.0);
      vec3 col = vec3(0.5);
      vec3 rimCol = vec3(0.6, 0.8, 1.0);
      float rimAmt = 0.28;
      float specAmt = 0.0;
      ${bodyGlsl}
      float ndl = dot(n, s);
      // Only a partly visible stellar disc can contribute across the geometric horizon.
      // A uniform disc gives 2 / (3 pi) times its angular radius at the horizon.
      float daylight = smoothstep(-uSinRadius.x, uSinRadius.x, ndl0);
      float horizon = max(0.0, 1.0 - abs(ndl0) / uSinRadius.x);
      float lit = daylight * max(0.0, ndl) + 0.2122 * uSinRadius.x * horizon * horizon;
      vec3 halfSum = s + v;
      vec3 hVec = halfSum * inversesqrt(max(0.00001, dot(halfSum, halfSum)));
      float faces = step(0.0, min(ndl, dot(n, v)));
      float glint = pow(max(0.0, dot(n, hVec)), 89.0) * faces * daylight * specAmt;
      float fres = pow(1.0 - ndv, 3.75) * daylight * rimAmt;
      vec3 fill = uSecondTint * (uIrradiance.y * distantLight(uSecondDir, uSinRadius.y, n0, n))
                + uThirdTint * (uIrradiance.z * distantLight(uThirdDir, uSinRadius.z, n0, n));
      vec3 diffuse = uSunTint * (uIrradiance.x * lit) + fill;
      vec3 outCol = uExposure * (1.38 * col * diffuse + uIrradiance.x * (uSunTint * glint + rimCol * fres));
      gl_FragColor = vec4(outCol, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const mat = track(new T.ShaderMaterial({
    name,
    uniforms,
    vertexShader,
    fragmentShader
  }));
  const mesh = new T.Mesh(geo, mat);
  mesh.scale.setScalar(radius);
  mesh.name = name;
  mesh.renderOrder = 3;
  return { mesh, mat };
}

/** Bake the procedural textures of this stage in short background slices before it is built. */
export async function prebakeAlphaCentauriStage() {
  await prebake('alpha-cen-noise3d', bakeNoiseLut3D);
  await prebake('alpha-cen-craters', bakeCraterTexture);
}

export function buildAlphaCentauriStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: triple-star (Alpha Centauri)';
  const viewport = new T.Vector2(1280, 720);
  const scene = new T.Group();
  const sky = new T.Group();
  const abPlane = new T.Group();
  const anchorA = new T.Group(), anchorB = new T.Group(), anchorP = new T.Group();
  const s1Plane = new T.Group(), proxSys = new T.Group(), pcPlane = new T.Group();
  group.add(scene);
  scene.add(sky);
  sky.add(abPlane, anchorP);
  abPlane.add(anchorA, anchorB);
  anchorA.add(s1Plane);
  anchorP.add(proxSys, pcPlane);

  // Akeson et al. (2021), Tables 8 to 10 and Gaia Collaboration (2026), Table 1.
  // Propagate the relative ICRS state to 10 August 2024 for Proxima's bearing and tangent.
  const binaryFrame = orbitalFrame(79.243, 205.073, 231.519);
  abPlane.quaternion.setFromRotationMatrix(binaryFrame);
  const outer = createProximaOrbit();
  const radial = outer.radial;

  // A single rigid change of viewpoint keeps the true relative directions of all three stars.
  const sight = new T.Vector3(1.14, -1, -0.20).transformDirection(binaryFrame);
  const right = sight.clone().multiplyScalar(sight.dot(radial)).sub(radial).normalize();
  const up = new T.Vector3().crossVectors(sight, right);
  sky.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right, up, sight).transpose());
  // Proxima's local east, north and radial directions differ from the AB tangent frame.
  const proximaSky = tangentFrame(219.85892215, -60.83163195).transpose()
    .multiply(tangentFrame(217.3923215549, -62.676075128));
  // The inclinations of b and d are unknown. Assume alignment with the stellar spin
  // estimate and choose the unconstrained node for a readable view of the inner pair.
  proxSys.quaternion.setFromRotationMatrix(proximaSky.clone().multiply(orbitalFrame(47, 311, 0)));
  // A conditional example for the disputed c signal from Gaia DR4, Table A.8.
  // Choose the published node of the two allowed by astrometry alone.
  pcPlane.quaternion.setFromRotationMatrix(proximaSky.multiply(orbitalFrame(73.1, 358.5, 0)));
  // One geometric example conditional on S1 and C1 being the same object.
  const s1Frame = orbitalFrame(116.5, 254, 309);
  s1Plane.quaternion.copy(abPlane.quaternion).invert().multiply(new T.Quaternion().setFromRotationMatrix(s1Frame));

  const aAB = 6.2;
  const aA = aAB * B_MASS / (A_MASS + B_MASS);
  const aB = aAB - aA;
  const aS1 = 1.662;
  const aPd = INNER_SCALE * 0.02881;
  const aPb = INNER_SCALE * 0.04848;
  const aPc = 3.04;
  const orbit = (parent, name, a, e, color, dashes = 0) => {
    const mesh = makeOrbit({ name, a, e, color, dashes, track, viewport });
    parent.add(mesh);
    return mesh;
  };
  const pathA = orbit(abPlane, 'Alpha Centauri A orbit', aA, AB_E, 0xe9ca96);
  pathA.rotation.y = Math.PI;
  const pathB = orbit(abPlane, 'Alpha Centauri B orbit', aB, AB_E, 0xe8a475);
  // Use the physical ellipse in the AB sky frame. Compress only the wide scale,
  // by exactly the same factor as the moving star. Its focus stays at the AB barycentre.
  const aP = outer.majorAu / OUTER_AU_PER_UNIT;
  const pathP = orbit(sky, 'Proxima Centauri orbit', aP, P_E, 0xf59686);
  pathP.quaternion.setFromRotationMatrix(outer.frame);
  const pathS1 = orbit(s1Plane, 'S1 example orbit', aS1, S1_E, 0xfad891, 36);
  const pathD = orbit(proxSys, 'Proxima d orbit', aPd, 0, 0xe9a277);
  const pathPb = orbit(proxSys, 'Proxima b orbit', aPb, 0, 0x7cd9bc);
  const pathC = orbit(pcPlane, 'Proxima c disputed orbit', aPc, 0, 0x93bad6, 48);

  // Conservative, illustrative one-Earth-mass limits. The green bands are planar guides.
  const hzA = makeHabitableZoneRing({ rIn: 1.166, rOut: 2.055, lean, track, name: 'Alpha Cen A HZ' });
  const hzB = makeHabitableZoneRing({ rIn: 0.691, rOut: 1.238, lean, track, name: 'Alpha Cen B HZ' });
  const hzP = makeHabitableZoneRing({ rIn: 0.04056 * INNER_SCALE, rOut: 0.08105 * INNER_SCALE, lean, track, name: 'Proxima HZ' });
  anchorA.add(hzA);
  anchorB.add(hzB);
  proxSys.add(hzP);

  const stellar = (parent, radius, bpRp, archetype, spotActivity, name, kelvin, solarRadii, customSpots, measured) => {
    const star = makeStarAsset({ radius, bpRp, archetype, spotActivity, customSpots, lean, name, seed: kelvin, starOrder: 2, coronaOrder: 3, track });
    star.setTemperature(kelvin, measured);
    star.setGrain(kelvin, solarRadii);
    parent.add(star.root);
    // The natural colour comes from spectra by Gaia, those of the filters do not. Without the planets and the guides
    // the stars are all that is drawn, so they name the place as well.
    star.root.userData.shows = () => [{ key: 'ALPHA_CEN', place: 'Alpha Centauri', illustrated: 'Alpha Centauri' },
      getGlobalStarFilter() === 'true' && { data: GAIA, of: [star.body, star.corona, star.glint] }];
    return star;
  };
  // Illustrative active regions rotate with the photospheres. Proxima's first pair
  // shares the flare longitude. None of these surface features has been resolved.
  // Proxima is drawn in the colour of its own Gaia spectrum, at BP minus RP 3.80. A and B are too bright for one.
  const starA = stellar(anchorA, A_RADIUS, 0.80, 'solar-g', 0.39, 'Alpha Centauri A', 5790, A_SOLAR, [
    [-19, 103, 0.058], [-21, 107, 0.032], [-13, 159, 0.046], [11, -63, 0.048], [-16, -100, 0.044]
  ]);
  const starB = stellar(anchorB, B_RADIUS, 1.12, 'orange-k', 0.55, 'Alpha Centauri B', 5260, B_SOLAR, [
    [-26, 154, 0.081], [-28, 147, 0.042], [-18, 87, 0.059], [15, 125, 0.052],
    [6, -64, 0.074], [-13, -100, 0.065]
  ]);
  const starP = stellar(proxSys, P_RADIUS, 3.15, 'red-dwarf-m', 1.03, 'Proxima Centauri', 3050, P_SOLAR, [
    [-24, 37, 0.13], [-19, 30, 0.062], [-46, -1, 0.153], [9, -15, 0.074],
    [-52, 90, 0.097], [28, 133, 0.14], [-15, 125, 0.076], [-40, -85, 0.103],
    [38, -157, 0.18], [-36, 16, 0.083], [12, -94, 0.12]
  ], 3.80);
  const flareDir = new T.Vector3().copy(starP.bodyMat.uniforms.uSpots.value[0]).normalize();
  const flareWorld = new T.Vector3(), toEye = new T.Vector3();
  const flare = { dir: flareDir, wave: 0, erupt: 0 };

  const geo = track(new T.SphereGeometry(1, lean ? 48 : 80, lean ? 32 : 52));
  const noiseTex = buildNoiseLut3D(track);
  const world = (parent, radius, style, name) => {
    const craterMap = style === 'rock' ? buildCraterTexture(track) : null;
    const planet = makeExoplanetMesh({ geo, radius, style, name, track, noiseTex, craterMap });
    parent.add(planet.mesh);
    return planet;
  };
  const planetS1 = world(s1Plane, 0.137, 'gas', 'Alpha Cen A S1 candidate');
  const planetD = world(proxSys, 0.052, 'rock', 'Proxima d');
  const planetB = makeProximaB({ geo, radius: 0.078, track, name: 'Proxima b' });
  proxSys.add(planetB.mesh);
  const planetC = world(pcPlane, 0.115, 'ice', 'Proxima c candidate');

  // How each part is known. Proxima b speaks for itself.
  const prove = (proof, ...objects) => { for (const object of objects) object.userData.proof = proof; };
  // The light that the visitor chose decides what is still measured in it.
  const LOOKS = { true: 'Sizes and colours follow measurements, the surfaces are drawn.', halpha: 'Sizes follow measurements, the red light of hydrogen is drawn.',
    coronagraph: 'Sizes follow measurements, the covering discs and the faint light around the stars are drawn.' };
  for (const [{ root }, name] of [[starA, 'Alpha Centauri A'], [starB, 'Alpha Centauri B'], [starP, 'Proxima Centauri']]) {
    const looks = Object.fromEntries(Object.entries(LOOKS).map(([filter, note]) => [filter, drawn(name, [FROM.alphaCen, FROM.nearStars], { many: 'stars', note })]));
    prove(() => looks[getGlobalStarFilter()] ?? looks.true, root);
  }
  prove(rebuilt('the orbits', [FROM.alphaCen, FROM.nearStars], { note: 'The lines follow orbits that were fitted to observations.', at: { still: true, thin: true } }), pathA, pathB, pathP, pathPb, pathD);
  prove(drawn('the habitable zones', FROM.habitable, { at: { still: true } }), hzA, hzB, hzP);
  prove(supposed('the possible planet S1', FROM.s1), planetS1.mesh);
  prove(supposed('the possible planet S1', FROM.s1, { at: { still: true, thin: true } }), pathS1);
  prove(drawn('Proxima d', FROM.proximaD, { note: 'Proxima d is a real planet, but its surface is imagined.' }), planetD.mesh);
  prove(supposed('the disputed planet Proxima c', FROM.proximaC), planetC.mesh);
  prove(supposed('the disputed planet Proxima c', FROM.proximaC, { at: { still: true, thin: true } }), pathC);

  const bodies = [];
  const byKey = new Map();
  function body(key, id, name, sub, kind, object, radius, world = null, host = null) {
    const b = { key, id, name, sub, kind, object, radius, drawRadius: radius, world, host, pos: new T.Vector3(), stopKey: 'alphacen:' + key };
    bodies.push(b);
    byKey.set(key, b);
    return b;
  }
  const a = body('a', 'ac_a', 'α Cen A', 'G2 V', 'sun', anchorA, A_RADIUS);
  const b = body('b', 'ac_b', 'α Cen B', 'K1 V', 'planet', anchorB, B_RADIUS);
  const p = body('proxima', 'ac_p', 'Proxima Cen', 'M5.5 V', 'planet', anchorP, P_RADIUS);
  const s1 = body('s1', 'ac_s1', 'S1?', 'Candidate', 'mission', planetS1.mesh, planetS1.mesh.scale.x, planetS1, a);
  const pd = body('pd', 'ac_pd', 'Proxima d', '5.12 days', 'planet', planetD.mesh, planetD.mesh.scale.x, planetD, p);
  const pb = body('pb', 'ac_pb', 'Proxima b', '11.18 days', 'planet', planetB.mesh, planetB.mesh.scale.x, planetB, p);
  const pc = body('pc', 'ac_pc', 'Proxima c?', 'Disputed', 'mission', planetC.mesh, planetC.mesh.scale.x, planetC, p);

  // Restore physical distances around the binary barycentre. The displayed system
  // uses several scales, so distances between meshes cannot set the irradiance.
  const origin = new T.Vector3(), scaleAxis = new T.Vector3();
  function source(star, luminosity, radius, red, green, blue) {
    // Keep illustrative colour separate from the relative power of the source.
    const tint = new T.Vector3(red, green, blue).divideScalar(0.2126 * red + 0.7152 * green + 0.0722 * blue);
    star.au = new T.Vector3();
    return { star, luminosity, radius: radius * SOLAR_RADIUS_AU, tint };
  }
  const sunA = source(a, 1.5059, A_SOLAR, 1.04, 0.97, 0.88);
  const sunB = source(b, 0.4981, B_SOLAR, 1.08, 0.91, 0.74);
  const sunP = source(p, 10 ** -2.82, P_SOLAR, 1.11, 0.76, 0.55);
  function lightSources(planet, auPerUnit, host, second, third) {
    const u = planet.world.mat.uniforms;
    planet.au = new T.Vector3();
    planet.auPerUnit = auPerUnit;
    planet.sources = [host, second, third];
    planet.directions = [u.uSunDir.value, u.uSecondDir.value, u.uThirdDir.value];
    u.uSunTint.value.copy(host.tint);
    u.uSecondTint.value.copy(second.tint);
    u.uThirdTint.value.copy(third.tint);
  }
  lightSources(s1, 1, sunA, sunB, sunP);
  lightSources(pd, 1 / INNER_SCALE, sunP, sunA, sunB);
  lightSources(pb, 1 / INNER_SCALE, sunP, sunA, sunB);
  lightSources(pc, 1.60 / aPc, sunP, sunA, sunB);

  // The binary and the wide orbit share a clock. The compact systems run at their own
  // demonstration speeds. The measured period ratio of the two inner planets is preserved.
  const s1Period = Math.sqrt(aS1 ** 3 / A_MASS);
  const refBjd = 2460533;
  const refYear = 2000 + (refBjd - 2451545) / 365.25;
  // At inferior conjunction an inner planet is nearest to us, at argument 270 degrees.
  // The hypothetical companion sits half a turn from the photocentre in the Gaia fit.
  const dPhase0 = -TAU / 4 + TAU * (refBjd - 2460557.55) / 5.12338;
  const bPhase0 = -TAU / 4 + TAU * (refBjd - 2460548.59) / 11.18465;
  const cPhase0 = (82.1 + 180) * DEG + TAU * (refYear - 2017.5) * 365.25 / 2106;
  const binaryM = TAU * (refYear - 1955.564) / AB_PERIOD;
  const binaryPos = new T.Vector3();
  function placeAt(t) {
    const E = solveKepler((binaryM + t * TAU / AB_SECONDS) % TAU, AB_E);
    onEllipse(binaryPos, 1, AB_E, E);
    anchorA.position.copy(binaryPos).multiplyScalar(-aA);
    anchorB.position.copy(binaryPos).multiplyScalar(aB);
    outer.positionAt(t * AB_PERIOD / AB_SECONDS, anchorP.position).multiplyScalar(1 / OUTER_AU_PER_UNIT);
    const Es = solveKepler((4.19 + t * TAU / (s1Period * 15)) % TAU, S1_E);
    onEllipse(planetS1.mesh.position, aS1, S1_E, Es);
    const dPhase = (dPhase0 + t * TAU / (5.12338 * 3.8)) % TAU;
    const bPhase = (bPhase0 + t * TAU / (11.18465 * 3.8)) % TAU;
    const cPhase = (cPhase0 + t * TAU / 118) % TAU;
    onEllipse(planetD.mesh.position, aPd, 0, dPhase);
    onEllipse(planetB.mesh.position, aPb, 0, bPhase);
    onEllipse(planetC.mesh.position, aPc, 0, cPhase);
    // Synchronous rotation is one possible state for b and d. Keep the same face to the star.
    planetD.mesh.rotation.y = -dPhase;
    planetB.mesh.rotation.y = -bPhase;
    planetC.mesh.rotation.y = -t * 0.13;
    planetS1.mesh.rotation.y = -t * 0.19;
    group.updateWorldMatrix(true, true);
    for (const body of bodies) body.pos.setFromMatrixPosition(body.object.matrixWorld);
    origin.setFromMatrixPosition(abPlane.matrixWorld);
    const unit = 1 / scaleAxis.setFromMatrixColumn(abPlane.matrixWorld, 0).length();
    a.au.subVectors(a.pos, origin).multiplyScalar(unit * AB_MAJOR_AU / aAB);
    b.au.subVectors(b.pos, origin).multiplyScalar(unit * AB_MAJOR_AU / aAB);
    p.au.subVectors(p.pos, origin).multiplyScalar(unit * OUTER_AU_PER_UNIT);
    for (const body of bodies) {
      if (body.world) body.au.subVectors(body.pos, body.host.pos)
        .multiplyScalar(unit * body.auPerUnit).add(body.host.au);
    }
  }

  const cam = { dist: 24, fov: 40, elev: 0, az: 0, shiftX: 0.30, shiftY: 0, driftAz: 0.006, driftEl: 0.003 };
  const lens = { bloom: 0.24, exposure: 0.96, knee: 0.74, sky: 0.35 };
  const aim = new T.Vector3(), target = new T.Vector3(), start = new T.Vector3();
  const framedAim = new T.Vector3();
  const normal = new T.Vector3(), light = new T.Vector3(), view = new T.Vector3();
  const innerPole = new T.Vector3();
  const sheetLayout = globalThis.matchMedia?.('(max-width: 640px)');
  const compactLayout = globalThis.matchMedia?.('(max-width: 960px)');
  const halfTan = Math.tan(cam.fov * 0.5 * DEG);
  let outerOpacity = 0;
  const paths = [
    { mesh: pathA, major: aA, e: AB_E, pad: A_RADIUS },
    { mesh: pathB, major: aB, e: AB_E, pad: B_RADIUS },
    { mesh: pathS1, major: aS1, e: S1_E, pad: s1.radius },
    { mesh: pathP, major: aP, e: P_E, pad: P_RADIUS },
    { mesh: pathC, major: aPc, e: 0, pad: pc.radius }
  ];
  for (const path of paths) path.minor = path.major * Math.sqrt(1 - path.e * path.e);
  let focusMode = 'full', focus = null;
  // Reduced motion: nothing moves until the visitor starts the orbits. choice is what the button said, if anything.
  let still = false, choice = null, simAcc = 0, lastT = null;
  // Seconds that the stars stood still as well. Their surfaces, spots and winds go on from there.
  let lag = 0;
  const orbitsPaused = () => choice ?? still;
  let transition = 1, duration = 1, fromDist = cam.dist, travel = 0;
  let fromA = A_RADIUS, fromP = P_RADIUS;
  let lastPrepared = null;

  function setFocus(mode) {
    const next = byKey.has(mode) || mode === 'ab' ? mode : 'full';
    if (NEAR_PROXIMA.has(next)) void ensureProximaClimate();
    if (focusMode === next) return next;
    focusMode = next;
    focus = byKey.get(next) || null;
    start.copy(aim);
    fromDist = cam.dist;
    fromA = a.drawRadius;
    fromP = p.drawRadius;
    transition = 0;
    return next;
  }

  // Restore each host's physical radius at the local orbital scale on the way to a
  // planet. Only the star asset changes size. The orbit and light direction stay put.
  function sizeHosts() {
    const u = smooth(0, 0.82, transition);
    const sizeA = focus === s1 ? sunA.radius : A_RADIUS;
    const sizeP = focus?.host === p ? sunP.radius / focus.auPerUnit : P_RADIUS;
    const rA = fromA + (sizeA - fromA) * u;
    const rP = fromP + (sizeP - fromP) * u;
    if (rA !== a.drawRadius) starA.setRadius(rA);
    if (rP !== p.drawRadius) starP.setRadius(rP);
    a.drawRadius = rA;
    p.drawRadius = rP;
  }

  // Bound each tilted ellipse against a side of the perspective frustum. The support
  // function is analytic, so a moving orbit needs no vertex scan or GPU readback.
  function bound(axis, slope, sign) {
    let edge = -Infinity;
    for (const path of paths) {
      if (focusMode === 'ab' && (path.mesh === pathC || path.mesh === pathP)) continue;
      const m = path.mesh.matrixWorld.elements;
      const u = path.major * (m[axis] + slope * m[2]);
      const v = path.minor * (m[axis + 8] + slope * m[10]);
      const centre = m[12 + axis] + slope * m[14] - path.e * u;
      edge = Math.max(edge, sign * centre + Math.sqrt(u * u + v * v) + path.pad);
    }
    return sign * edge;
  }

  function overview(tanX, tanY, shift, lift, width, height) {
    const left = bound(0, (-shift - width) * tanX, -1);
    const right = bound(0, (-shift + width) * tanX, 1);
    const bottom = bound(1, (lift - height) * tanY, -1);
    const top = bound(1, (lift + height) * tanY, 1);
    target.set((left + right) * 0.5, (bottom + top) * 0.5, 0);
    return 0.5 * Math.max((right - left) / (width * tanX), (top - bottom) / (height * tanY));
  }

  // Run before scene-hypotheses samples the aim. This avoids one frame of trailing error
  // when following a small moving planet, including at the lowest supported frame rates.
  function prepareCamera(time, width, height, wide = 0, state) {
    const first = lastT === null;
    const dt = first ? 0 : clamp(time - lastT, 0, 0.1);
    still = !!state?.still;
    if (still && orbitsPaused() && !first) lag += time - lastT;
    lastT = lastPrepared = time;
    // Without motion the next view is there at once.
    const snap = first || still;
    // The wide view shows the planet too.
    if (NEAR_PROXIMA.has(focusMode) || planetB.mesh.visible) stepProximaClimate(dt);
    const aspect = Math.max(0.1, width / Math.max(1, height));
    const phone = sheetLayout?.matches ?? (width <= 640);
    const compact = compactLayout?.matches ?? (width <= 960);
    // The host applies Hor+ sizing after the case camera has been set up. Account for the
    // final projection both in the framing offset and in the distance to the subject.
    // A longer lens also keeps the stellar discs round near the top of a tall screen.
    cam.fov = phone ? clamp(2 * Math.atan(0.31 * aspect) / DEG, 11, 40) : 40;
    const baseTan = Math.tan(cam.fov * 0.5 * DEG);
    const tanY = Math.tan(fitVerticalFov(cam.fov, aspect) * DEG * 0.5);
    const tanX = tanY * aspect;
    const shift = phone ? 0 : compact ? 0.46 : 0.335;
    const lift = phone ? 0.485 : 0;
    const marginX = phone ? 0.88 : 0.91 - shift;
    const marginY = phone ? 0.30 : 0.76;
    cam.shiftY = clamp((0.88 - aspect) / 0.42, 0, 1) * 0.44 - lift * tanY / baseTan;
    cam.shiftX = shift * tanX / (Math.min(aspect, 2.2) * baseTan);
    viewport.set(Math.max(1, width), Math.max(1, height));
    scene.rotation.z = -(phone ? 31 : 11) * DEG;
    if (!orbitsPaused()) simAcc += dt * (focus?.world ? 0.27 : 1);
    placeAt(simAcc);
    const filter = getGlobalStarFilter();
    let az = 0, elev = 0, dist;
    if (!focus) {
      dist = overview(tanX, tanY, shift, lift, marginX, marginY);
    } else {
      target.copy(focus.pos);
      if (focus.world) {
        // Keep a useful phase angle in the initial view without overriding manual camera controls.
        light.subVectors(focus.host.pos, focus.pos).normalize();
        normal.setFromMatrixColumn(focus.object.parent.matrixWorld, 1).normalize();
        if (focus === pc) {
          // Approach the tilted example orbit from the same side as the inner pair.
          // Switching sides during the flight can take the eye through the enlarged star.
          innerPole.setFromMatrixColumn(proxSys.matrixWorld, 1);
          if (innerPole.z * normal.dot(innerPole) < 0) normal.negate();
        } else if (normal.z < 0) normal.negate();
        view.copy(normal).addScaledVector(light, 0.59);
        view.z += 0.32;
        view.normalize();
        // Offsetting the optical axis for the drawer moves the eye as well as the aim.
        // Solve for the camera angles that preserve the selected lighting direction.
        const dx = shift * tanX, dy = -lift * tanY;
        const incline = view.y * Math.sqrt(1 + dx * dx / (1 + dy * dy));
        elev = clamp(Math.asin(clamp(incline, -1, 1)) - Math.atan(dy), -1.18, 1.18);
        az = Math.atan2(view.x, view.z) - Math.atan2(dx, Math.cos(elev) - dy * Math.sin(elev));
        dist = focus.radius * 5.85;
      } else if (focus === p && filter === 'true') {
        dist = Math.max(4.30, 1.64 / (marginX * tanX), (phone ? 1.09 : 1.34) / (marginY * tanY));
      } else {
        dist = focus.radius * (filter === 'coronagraph' ? 8.6 : 5.18);
      }
      if (focus !== p || filter !== 'true') {
        dist *= Math.max(1, 0.56 / (marginX * aspect), 0.58 / marginY) * halfTan / tanY;
      }
    }
    if (focus && state?.zoom) dist = Math.max(dist, focus.radius * 1.24 / state.zoom);
    const damp = snap ? 1 : 1 - Math.exp(-dt * 5.6);
    if (transition === 0) {
      travel = start.distanceTo(target);
      duration = 0.66 + Math.min(0.52, travel * 0.045);
    }
    const previous = smooth(0, 1, transition);
    transition = snap ? 1 : Math.min(1, transition + dt / duration);
    sizeHosts();
    const u = smooth(0, 1, transition);
    aim.lerpVectors(start, target, u);
    let steer = damp;
    if (transition < 1) {
      // Move along the shorter arc in step with the changing aim, then track the orbit.
      steer = (u - previous) / Math.max(1e-9, 1 - previous);
      const pull = Math.min(9, travel * 0.48);
      cam.dist = fromDist + (dist - fromDist) * u + 4 * u * (1 - u) * pull;
    } else {
      cam.dist += (dist - cam.dist) * damp;
    }
    const turn = az - cam.az;
    cam.az += Math.atan2(Math.sin(turn), Math.cos(turn)) * steer;
    cam.elev += (elev - cam.elev) * steer;
    // Estimate the apparent diameter once from the same fitted field as the camera.
    // Fade as the field gets crowded, or when zooming in to the local orbits.
    if (focusMode === 'full') {
      const zoom = state?.zoom || 1;
      const span = aP * height / (cam.dist * zoom * tanY);
      outerOpacity = 0.20 * smooth(130, 216, span) * smooth(0.58, 0.98, zoom) * smooth(0.65, 1, transition);
    }
    framedAim.copy(aim);
    // The shared host reduces horizontal offsets on tablets even with the side drawer open.
    if (wide < 1 && shift > 0) {
      const azimuth = cam.az + (state?.yaw || 0) + (still ? 0 : Math.sin(time * 0.11) * cam.driftAz);
      const correction = shift * (1 - wide) * cam.dist * (state?.zoom || 1) * tanX;
      framedAim.x += correction * Math.cos(azimuth);
      framedAim.z -= correction * Math.sin(azimuth);
    }
  }

  const projected = new T.Vector3(), toward = new T.Vector3(), offset = new T.Vector3();
  function projectBody(body, camera, width, height) {
    if (!body.object.visible) return false;
    toward.subVectors(body.pos, camera.position);
    const dist = toward.length();
    if (dist <= body.drawRadius) return false;
    projected.copy(body.pos).project(camera);
    if (projected.z < -1 || projected.z > 1) return false;
    toward.multiplyScalar(1 / dist);
    // A pin or hit area must disappear behind a nearer star or planet.
    for (const other of bodies) {
      if (other === body || !other.object.visible) continue;
      offset.subVectors(other.pos, camera.position);
      const along = offset.dot(toward);
      if (along <= 0 || along >= dist) continue;
      if (offset.lengthSq() - along * along < other.drawRadius * other.drawRadius) return false;
    }
    projected.x = (projected.x * 0.5 + 0.5) * width;
    projected.y = (0.5 - projected.y * 0.5) * height;
    projected.z = 0.5 * height * camera.projectionMatrix.elements[5] * body.drawRadius / dist;
    return dist;
  }

  function guide(mesh, opacity, k) {
    const u = mesh.material.uniforms.uOpacity;
    u.value += (opacity - u.value) * k;
    mesh.visible = u.value > 0.001;
  }
  let lastRender = null;
  function updateGuides(time, filter) {
    const k = time === null || lastRender === null ? 1 : 1 - Math.exp(-clamp(time - lastRender, 0, 0.1) * 9);
    lastRender = time;
    const visible = filter === 'true' && !focus?.world;
    const ab = visible && !focus;
    const proxima = visible && (focusMode === 'full' || focus === p);
    const nearby = focus === p ? 1 : 0.57;
    guide(pathA, ab ? 0.23 : 0, k);
    guide(pathB, ab ? 0.21 : 0, k);
    // A close view shows the local paths. Never leave a detached arc in a portrait.
    const showOuter = ab && focusMode === 'full' && outerOpacity > 0;
    guide(pathP, showOuter ? outerOpacity : 0, showOuter ? k : 1);
    guide(pathS1, ab ? (focusMode === 'ab' ? 0.37 : 0.30) : 0, k);
    guide(pathD, proxima ? 0.46 * nearby : 0, k);
    guide(pathPb, proxima ? 0.49 * nearby : 0, k);
    guide(pathC, proxima ? (focus === p ? 0.13 : 0.17) : 0, k);
    guide(hzA, ab ? 0.020 : 0, k);
    guide(hzB, ab ? 0.019 : 0, k);
    guide(hzP, proxima ? 0.023 : 0, k);
  }

  function shade(body, time, pulse, still) {
    const u = body.world.mat.uniforms;
    // Clouds and weather hold still with reduced motion.
    if (!still) u.uTime.value = time;
    for (let i = 0; i < 3; i++) {
      const light = body.sources[i];
      // Match the visible bearing of each star, including after a turn of the entire scene.
      const ray = body.directions[i].subVectors(light.star.pos, body.pos).normalize();
      const r2 = light.star.au.distanceToSquared(body.au);
      const steady = light.luminosity / r2;
      const flash = light === sunP ? 0.20 * pulse * Math.max(0, -flareWorld.dot(ray)) : 0;
      u.uIrradiance.value.setComponent(i, steady * (1 + flash));
      u.uSinRadius.value.setComponent(i, light.radius / Math.sqrt(r2));
      // Adapt once to the quiescent host. This preserves the ratio of all three
      // sources across the same planet and does not cancel a transient flare.
      if (i === 0) u.uExposure.value = 0.88 * Math.pow(steady, -0.90);
    }
  }

  return {
    group, cam, lens, prepareCamera,
    setFocus,
    getFocus: () => focusMode,
    setPaused(pause) { choice = !!pause; return choice; },
    isPaused: () => orbitsPaused(),
    getAimOffset(out) { return out.copy(framedAim); },
    // The stars can be reached. Their planets and the wide views keep the framed limits.
    stars: [starA, starB, starP],
    getStar: () => !focus || focus.world ? null : focus === a ? starA : focus === b ? starB : focus === p ? starP : null,
    getPivot(out) { return out.copy(aim); },
    getStarCentre(out) { return out.copy(aim); },
    configure() {
      focusMode = 'full';
      focus = null;
      choice = null;
      lag = 0;
      transition = 1;
      lastT = lastRender = lastPrepared = null;
      cam.az = cam.elev = 0;
      cam.fov = 40;
      scene.rotation.z = -11 * DEG;
      placeAt(simAcc);
      cam.dist = overview(16 / 9 * halfTan, halfTan, 0.335, 0, 0.575, 0.76);
      aim.copy(target);
      framedAim.copy(target);
    },
    pickBody(px, py, camera, width, height) {
      if (!camera || !width || !height) return null;
      let best = null, bestScore = Infinity;
      for (const body of bodies) {
        if (body === focus || !projectBody(body, camera, width, height)) continue;
        const d = Math.hypot(px - projected.x, py - projected.y);
        if (d > Math.max(17, projected.z + 7)) continue;
        const score = d + (d > projected.z ? 10 : 0);
        if (score < bestScore) { bestScore = score; best = body.key; }
      }
      return best;
    },
    projectLabels(camera, width, height) {
      if (!camera || !width || !height) return [];
      const out = [];
      const phone = sheetLayout?.matches ?? (width <= 640);
      for (const body of bodies) {
        if (body === focus) continue;
        if (body.world && !focus && (focusMode === 'full' || body !== s1)) continue;
        if (body.world && focus && body.host !== focus && body.host !== focus.host) continue;
        if (focus?.world && body !== focus.host) continue;
        const dist = projectBody(body, camera, width, height);
        if (!dist) continue;
        const x = projected.x, y = projected.y - Math.max(4, projected.z) - 13;
        if (x < 16 || x > width - 16 || y < 58 || y > height - 56) continue;
        const { id, name, sub, kind, stopKey } = body;
        out.push({ id, name, sub: phone && kind !== 'mission' ? '' : sub, kind, x, y, dist, stopKey });
      }
      return out;
    },
    update(_phase, time, _flux, camera, height = 720, width = height * (camera?.aspect || 16 / 9), wide = 0, state) {
      // Retain compatibility with stage hosts that only implement update.
      if (lastPrepared !== time) prepareCamera(time, width, height, wide, state);
      const guides = still ? null : time;
      time -= lag;
      const filter = getGlobalStarFilter();
      const broad = filter === 'true', cor = filter === 'coronagraph';
      const cycle = (time * 0.057 + 0.025 * Math.sin(time * 0.21)) % 1;
      // No flashes with reduced motion.
      const pulse = still ? 0 : smooth(0, 0.018, cycle) * Math.exp(-Math.max(0, cycle - 0.018) * 21) * (1 - smooth(0.16, 0.27, cycle));
      const cme = !still && cycle < 0.41 ? cycle / 0.41 : 0;
      // Individual stellar portraits isolate the photosphere and the filter views.
      // Keep Proxima's planets together in the visible light view of their system.
      const subject = focus && (focus.host || focus);
      anchorA.visible = !subject || subject === a;
      anchorB.visible = !subject || subject === b;
      anchorP.visible = focusMode !== 'ab' && (!subject || subject === p);
      starA.body.rotation.y = -time * 0.041;
      starB.body.rotation.y = -time * 0.031;
      starP.body.rotation.y = 0.66 - time * 0.014;
      flareWorld.copy(flareDir).applyQuaternion(starP.body.quaternion).transformDirection(starP.root.matrixWorld);
      const flareView = camera ? Math.max(0, toEye.subVectors(camera.position, p.pos).normalize().dot(flareWorld)) : 0;
      const system = broad && (!focus || focus === p);
      for (const body of bodies) {
        if (!body.world) continue;
        body.object.visible = focus === body || (system && body.host.object.visible);
        if (body.object.visible) shade(body, time, pulse, state?.still);
      }
      starA.bodyMat.uniforms.uIntensity.value = broad ? 1 : 0.94;
      starB.bodyMat.uniforms.uIntensity.value = broad ? 0.96 : 0.92;
      starP.bodyMat.uniforms.uIntensity.value = (broad ? 0.94 : 0.92) + pulse * flareView * 0.13;
      starA.coronaMat.uniforms.uIntensity.value = cor ? 1.02 : 0.95;
      starB.coronaMat.uniforms.uIntensity.value = cor ? 1.00 : 0.85;
      starP.coronaMat.uniforms.uIntensity.value = (cor ? 1.05 : 0.75) + pulse * flareView * 0.31;
      flare.wave = smooth(0, 0.13, cycle);
      flare.erupt = broad ? 0 : pulse;
      starP.setFlare?.(pulse * 1.12, flare);
      if (cor) starP.setCmePhase?.(cme, flareDir);
      if (anchorA.visible) starA.update(time, camera, height);
      if (anchorB.visible) starB.update(time, camera, height);
      if (anchorP.visible) starP.update(time, camera, height);
      updateGuides(guides, filter);
    }
  };
}
