// Stage: triple-star (Alpha Centauri A + B + Proxima Centauri + all confirmed & candidate exoplanets).
// Context-only published reference showcase (NOT part of the ESA Gaia DR4 dip-candidate catalogue).
// Sizes, orbital speeds, and Proxima's ~10,000 AU separation are compressed so the entire system stays legible.
// Solid orbits = confirmed; dashed orbits = unconfirmed / disputed candidates.

import * as T from 'three';
import { makeStarAsset } from './star-assets.js';
import { clamp, smooth } from '/saltkit/engine/math.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

// Exact Kepler equation solver: M = E - e * sin(E) (5 Newton-Raphson iterations).
function solveKepler(M, e) {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 5; i++) {
    const d = (E - e * Math.sin(E) - M) / Math.max(1e-5, 1 - e * Math.cos(E));
    E -= d;
  }
  return E;
}

function makeEllipseLine({ a, e = 0, segs = 160, color = 0xd8e4f5, opacity = 0.28, dashed = false, dashSize = 0.16, gapSize = 0.12, offsetX = 0, track }) {
  const b = a * Math.sqrt(Math.max(0.01, 1 - e * e));
  const c = a * e;
  const pts = new Float32Array((segs + 1) * 3);
  for (let i = 0; i <= segs; i++) {
    const E = (i / segs) * TAU;
    pts[i * 3] = a * Math.cos(E) - c + offsetX;
    pts[i * 3 + 1] = 0;
    pts[i * 3 + 2] = b * Math.sin(E);
  }
  const geo = track(new T.BufferGeometry());
  geo.setAttribute('position', new T.BufferAttribute(pts, 3));
  const mat = track(dashed
    ? new T.LineDashedMaterial({ color, transparent: true, opacity, depthWrite: false, dashSize, gapSize })
    : new T.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  const line = new T.Line(geo, mat);
  if (dashed) line.computeLineDistances();
  line.renderOrder = -1;
  return { line, mat };
}

function makeHabitableZoneRing({ rIn, rOut, color = '#38d896', opacity = 0.14, lean, track, name }) {
  const geo = track(new T.RingGeometry(rIn, rOut, lean ? 64 : 112, 1));
  geo.rotateX(-Math.PI / 2);
  const mat = track(new T.ShaderMaterial({
    name,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: {
      uIn: { value: rIn },
      uOut: { value: rOut },
      uColor: { value: new T.Color(color) },
      uOpacity: { value: opacity }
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
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vXZ;
      void main() {
        float r = length(vXZ);
        float u = (r - uIn) / max(1e-4, uOut - uIn);
        float bell = smoothstep(0.0, 0.22, u) * (1.0 - smoothstep(0.78, 1.0, u));
        float a = bell * uOpacity;
        gl_FragColor = vec4(uColor * a, a);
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

// Bake 110 true spherical circular impact craters (bowl + raised rim + ejecta + tangent slopes)
// into a single 512x256 RGBA DataTexture (~3 ms once on CPU) so Proxima d's shader stays tiny and
// compiles in milliseconds on ANGLE/D3D11 (avoiding multi-second FXC unroll freezes).
function buildCraterTexture(track) {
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
  const total = 110;
  for (let i = 0; i < total; i++) {
    const cy = rnd() * 2 - 1;
    const cphi = rnd() * Math.PI * 2;
    const cr = Math.sqrt(Math.max(0, 1 - cy * cy));
    const cx = cr * Math.cos(cphi), cz = cr * Math.sin(cphi);
    const latC = Math.asin(cy);
    const lonC = Math.atan2(cz, cx);
    const rad = i < 16 ? (0.14 + rnd() * 0.14) : i < 52 ? (0.065 + rnd() * 0.07) : (0.028 + rnd() * 0.036);
    const depth = (0.50 + rnd() * 0.50) * (i < 16 ? 1.05 : i < 52 ? 0.78 : 0.52);
    const ext = rad * 1.45;
    const y0 = Math.max(0, Math.floor(((latC - ext) / Math.PI + 0.5) * H));
    const y1 = Math.min(H - 1, Math.ceil(((latC + ext) / Math.PI + 0.5) * H));
    const minCos = Math.min(Math.cos(Math.min(Math.PI * 0.499, Math.abs(latC) + ext)), 1);
    const dLon = minCos < 0.08 ? Math.PI : Math.min(Math.PI, ext / minCos + 0.02);
    const dxSpan = Math.ceil((dLon / (Math.PI * 2)) * W) + 1;
    const xCenter = Math.round((lonC / (Math.PI * 2) + 0.5) * W);
    const cosCut = Math.cos(ext);
    for (let y = y0; y <= y1; y++) {
      const cl = cosLat[y], sl = sinLat[y];
      const row = y * W;
      for (let dx = -dxSpan; dx <= dxSpan; dx++) {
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
  }
  const tex = new T.DataTexture(rgba, W, H, T.RGBAFormat);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return track(tex);
}

// 256x256 repeating 2-slice 3D noise LUT (IQ shift trick: R = slice z, G = slice z+1).
// Turns 8-tap hash3 ALU noise into a single bilinear texture fetch so ANGLE/D3D11 compiles
// all 4 exoplanet shaders in ~10-20 ms each instead of 350-1250 ms each.
function buildNoiseLut3D(track) {
  const S = 256;
  const raw = new Uint8Array(S * S);
  let seed = 13374209;
  for (let i = 0; i < raw.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    raw[i] = seed >>> 24;
  }
  const rgba = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    const y2 = (y + 17) & 255;
    for (let x = 0; x < S; x++) {
      const x2 = (x + 37) & 255;
      const o = (y * S + x) * 4;
      rgba[o]     = raw[y * S + x];
      rgba[o + 1] = raw[y2 * S + x2];
      rgba[o + 2] = 0;
      rgba[o + 3] = 255;
    }
  }
  const tex = new T.DataTexture(rgba, S, S, T.RGBAFormat);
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

// Dedicated lightweight per-style exoplanet shader (each compiles in ~10-20 ms on ANGLE/D3D11).
function makeExoplanetMesh({ radius, style, opacity = 1.0, lean, track, name, noiseTex, craterMap = null }) {
  const geo = track(new T.SphereGeometry(radius, lean ? 28 : 56, lean ? 20 : 40));
  const needsBasis = style === 'eyeball' || style === 'rock';
  const uniforms = {
    uSunPos: { value: new T.Vector3() },
    uTime: { value: 0 },
    uAlpha: { value: opacity },
    uNoiseTex: { value: noiseTex }
  };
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
  if (style === 'gas') {
    bodyGlsl = `
      float lat = q.y;
      vec3 flow = q * vec3(4.2, 7.5, 4.2) + vec3(uTime * 0.025, 0.0, -uTime * 0.015);
      float turb = fbm4(flow) - 0.5;
      float fine = fbm3(q * vec3(10.0, 20.0, 10.0) + turb * 2.2);
      float y = lat + turb * 0.10;
      float b1 = 0.5 + 0.5 * sin(y * 28.0);
      float b2 = 0.5 + 0.5 * cos(y * 58.0 + turb * 4.2);
      float b3 = 0.5 + 0.5 * sin(y * 102.0 + fine * 2.6);
      col = mix(vec3(0.50, 0.42, 0.35), vec3(0.87, 0.80, 0.71), b1 * 0.56 + b2 * 0.28 + b3 * 0.16);
      col = mix(col, vec3(0.72, 0.56, 0.40), smoothstep(0.54, 0.90, fine) * (1.0 - abs(lat)) * 0.36);
      col = mix(col, vec3(0.42, 0.50, 0.60), smoothstep(0.58, 0.96, abs(lat)) * 0.62);
      float st = length((q - normalize(vec3(0.62, -0.34, 0.70))) * vec3(1.0, 2.2, 1.0));
      col = mix(col, vec3(0.93, 0.85, 0.75), exp(-st * st * 48.0) * 0.55);
      col *= 0.95 + 0.08 * fine;
      rimCol = vec3(0.96, 0.86, 0.68);
      rimAmt = 0.52;
    `;
  } else if (style === 'ice') {
    bodyGlsl = `
      float turb = fbm3(q * vec3(4.5, 9.0, 4.5) + vec3(uTime * 0.015, 0.0, 0.0));
      float b = 0.5 + 0.5 * sin((q.y + turb * 0.09) * 24.0);
      float wisp = smoothstep(0.62, 0.86, fbm3(q * vec3(11.0, 24.0, 11.0) + turb * 1.9));
      col = mix(vec3(0.30, 0.48, 0.70), vec3(0.62, 0.78, 0.92), b * 0.72 + turb * 0.28);
      col = mix(col, vec3(0.88, 0.95, 1.0), wisp * 0.48);
      rimCol = vec3(0.60, 0.86, 1.0);
      rimAmt = 0.58;
    `;
  } else if (style === 'eyeball') {
    extraHeader = 'varying vec3 vBasisX; varying vec3 vBasisY; varying vec3 vBasisZ;';
    bodyGlsl = `
      float sub = ndl0;
      float cont = fbm4(q * 3.1 + vec3(1.4, -0.8, 2.1));
      float detail = fbm3(q * 10.5 - vec3(2.2, 3.1, -1.7));
      float ridge = ridged3(q * 8.4 + vec3(0.5, 4.1, -2.3));
      float elev = cont * 0.68 + detail * 0.22 + ridge * 0.10;
      float seaLvl = 0.515;
      float isLand = smoothstep(seaLvl - 0.014, seaLvl + 0.022, elev);
      float depth = clamp((seaLvl - elev) * 5.0, 0.0, 1.0);
      vec3 ocean = mix(vec3(0.08, 0.42, 0.58), vec3(0.03, 0.14, 0.34), depth);
      vec3 land = mix(vec3(0.58, 0.48, 0.34), vec3(0.32, 0.26, 0.24), smoothstep(0.53, 0.76, elev));
      land = mix(land, vec3(0.28, 0.36, 0.23), smoothstep(0.18, 0.55, sub) * smoothstep(0.52, 0.60, elev) * 0.55);
      float iceEdge = 0.06 + (cont - 0.5) * 0.32 + (detail - 0.5) * 0.14 + (isLand * 0.07);
      float iceMask = 1.0 - smoothstep(iceEdge - 0.08, iceEdge + 0.12, sub);
      vec3 ice = mix(vec3(0.68, 0.82, 0.94), vec3(0.92, 0.96, 1.0), 0.58 + detail * 0.42) - vec3(0.12, 0.08, 0.04) * smoothstep(0.64, 0.88, ridge) * 0.32;
      vec3 surf = mix(mix(ocean, land, isLand), ice, iceMask);
      vec3 cq = q * 4.8 + vec3(uTime * 0.018, 0.0, -uTime * 0.012);
      float cWarp = fbm3(cq * 1.4);
      float c1 = fbm3(cq + vec3(cWarp * 1.6, -cWarp * 1.1, cWarp * 0.9));
      float clouds = smoothstep(0.51, 0.76, c1) * smoothstep(-0.34, 0.38, sub + 0.18);
      col = mix(surf, vec3(0.96, 0.98, 1.0), clouds * 0.72);
      float bScale = isLand * (1.0 - iceMask) * (1.0 - clouds * 0.72) * 0.028;
      if (bScale > 0.0005) {
        vec3 up = abs(q.y) < 0.96 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tL = normalize(cross(up, q));
        vec3 bL = cross(q, tL);
        float eps = 0.007;
        float gx = clamp((fbm3(normalize(q + tL * eps) * 10.5 - vec3(2.2, 3.1, -1.7)) - detail) / eps, -10.0, 10.0);
        float gy = clamp((fbm3(normalize(q + bL * eps) * 10.5 - vec3(2.2, 3.1, -1.7)) - detail) / eps, -10.0, 10.0);
        vec3 nL = normalize(q - (tL * gx + bL * gy) * bScale);
        n = normalize(vBasisX * nL.x + vBasisY * nL.y + vBasisZ * nL.z);
      }
      specAmt = (1.0 - isLand) * (1.0 - iceMask) * (1.0 - clouds) * 0.58;
      rimCol = vec3(0.42, 0.84, 1.0);
      rimAmt = 0.68;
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
      col *= clamp(0.88 + 0.24 * mid + cH * 0.42, 0.52, 1.26);
      vec2 hLen = vec2(q.x, q.z);
      vec3 east = dot(hLen, hLen) > 1e-6 ? normalize(vec3(-q.z, 0.0, q.x)) : vec3(0.0, 0.0, 1.0);
      vec3 north = cross(east, q);
      float eps = 0.008;
      float mE = clamp((n3(normalize(q + east * eps) * 14.0) - n3(q * 14.0)) / eps, -8.0, 8.0);
      float mN = clamp((n3(normalize(q + north * eps) * 14.0) - n3(q * 14.0)) / eps, -8.0, 8.0);
      vec3 nL = normalize(q - (east * (gE * 0.055 + mE * 0.018) + north * (gN * 0.055 + mN * 0.018)));
      n = normalize(vBasisX * nL.x + vBasisY * nL.y + vBasisZ * nL.z);
      rimCol = vec3(1.0, 0.58, 0.32);
      rimAmt = 0.44;
    `;
  }

  const fragmentShader = `
    uniform vec3 uSunPos;
    uniform float uTime;
    uniform float uAlpha;
    varying vec3 vWorldP;
    varying vec3 vWorldN;
    varying vec3 vLocalN;
    ${extraHeader}
    ${EXO_NOISE_GLSL}
    void main() {
      vec3 q = normalize(vLocalN);
      vec3 n0 = normalize(vWorldN);
      vec3 n = n0;
      vec3 v = normalize(cameraPosition - vWorldP);
      vec3 s = normalize(uSunPos - vWorldP);
      float ndl0 = dot(n0, s);
      float ndv = clamp(dot(n0, v), 0.0, 1.0);
      vec3 col = vec3(0.5);
      vec3 rimCol = vec3(0.6, 0.8, 1.0);
      float rimAmt = 0.28;
      float specAmt = 0.0;
      ${bodyGlsl}
      float ndl = dot(n, s);
      float wrap = smoothstep(-0.14, 0.22, ndl0);
      float lit = wrap * (0.12 + 1.50 * max(0.0, ndl));
      vec3 hVec = normalize(s + v);
      float spec = pow(max(0.0, dot(n, hVec)), 42.0) * wrap * specAmt;
      float fres = pow(1.0 - ndv, 2.7) * (0.22 + 0.78 * wrap) * rimAmt;
      vec3 outCol = col * (lit + 0.14) + vec3(0.95, 0.88, 0.82) * spec + rimCol * fres;
      gl_FragColor = vec4(outCol, uAlpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const mat = track(new T.ShaderMaterial({
    name,
    transparent: opacity < 0.99,
    depthWrite: opacity >= 0.99,
    uniforms,
    vertexShader,
    fragmentShader,
    customProgramCacheKey: () => `ac-exo-v3-${style}`
  }));
  const mesh = new T.Mesh(geo, mat);
  mesh.name = name;
  mesh.renderOrder = 3;
  return { mesh, mat };
}

export function buildAlphaCentauriStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: triple-star (Alpha Centauri)';

  // Subtle barycenter cross marker for A+B
  const bcPts = new Float32Array([-0.24, 0, 0, 0.24, 0, 0, 0, 0, -0.24, 0, 0, 0.24]);
  const bcGeo = track(new T.BufferGeometry());
  bcGeo.setAttribute('position', new T.BufferAttribute(bcPts, 3));
  const bcMat = track(new T.LineBasicMaterial({ color: 0xe8c47a, transparent: true, opacity: 0.30, depthWrite: false }));
  const bcCross = new T.LineSegments(bcGeo, bcMat);
  group.add(bcCross);

  // Tilted A+B binary orbital plane (visualized gently inclined for clear 3D depth)
  const abPlane = new T.Group();
  abPlane.rotation.set(0.08, 0, -0.05);
  group.add(abPlane);

  // True mass ratio mA = 1.10, mB = 0.91 -> semi-major axes around barycenter
  const mA = 1.10, mB = 0.91, mTot = mA + mB;
  const aAB = 6.2; // compressed visual separation (true a = 23.4 AU; e = 0.519 -> 11.2 to 35.6 AU)
  const eAB = 0.519;
  const aA = aAB * (mB / mTot);
  const aB = aAB * (mA / mTot);
  const orbA = makeEllipseLine({ a: aA, e: eAB, color: 0xffe4b0, opacity: 0.26, track });
  const orbB = makeEllipseLine({ a: aB, e: eAB, color: 0xffb478, opacity: 0.26, track });
  orbB.line.rotation.y = Math.PI; // opposite phase around barycenter
  abPlane.add(orbA.line, orbB.line);

  // 1. Alpha Centauri A (Rigil Kentaurus, G2V, 5,790 K, 1.10 Msun, 1.22 Rsun)
  const anchorA = new T.Group();
  abPlane.add(anchorA);
  const starA = makeStarAsset({
    radius: 0.72, bpRp: 0.80, absG: 4.38, archetype: 'solar-g', lean,
    name: 'Alpha Centauri A', seed: 5790, starOrder: 2, coronaOrder: 3, track
  });
  anchorA.add(starA.root);
  if (starA.loops) starA.loops.visible = false;
  const suA = starA.bodyMat?.uniforms;
  if (suA) {
    if (suA.uRadiative) suA.uRadiative.value = 0.14;
    if (suA.uContrast) suA.uContrast.value = 0.96;
    if (suA.uSpotActivity) suA.uSpotActivity.value = 0.28;
    suA.uColorLow?.value.setRGB(0.86, 0.58, 0.26);
    suA.uColorMid?.value.setRGB(1.85, 1.56, 1.08);
    suA.uColorHigh?.value.setRGB(2.85, 2.66, 2.24);
    suA.uColorPeak?.value.setRGB(3.75, 3.60, 3.25);
  }
  // Habitable zone around Alpha Cen A (contains the JWST S1 candidate!)
  const hzA = makeHabitableZoneRing({ rIn: 1.30, rOut: 2.02, color: '#3cd89a', opacity: 0.13, lean, track, name: 'Alpha Cen A HZ' });
  anchorA.add(hzA);

  // Alpha Cen A candidate S1 / C1 (JWST/MIRI Aug 2025, e ~ 0.4, P ~ 2-3 yr, ~1.5-2 AU, ~225 K gas giant)
  const s1Plane = new T.Group();
  s1Plane.rotation.set(0.22, 0.4, 0.08);
  anchorA.add(s1Plane);
  const aS1 = 1.62, eS1 = 0.40;
  const orbS1 = makeEllipseLine({ a: aS1, e: eS1, color: 0xf4cf86, opacity: 0.58, dashed: true, dashSize: 0.13, gapSize: 0.10, track });
  s1Plane.add(orbS1.line);
  const exoNoiseTex = buildNoiseLut3D(track);
  const planetS1 = makeExoplanetMesh({ radius: 0.145, style: 'gas', opacity: 0.92, lean, track, name: 'Alpha Cen A S1 candidate', noiseTex: exoNoiseTex });
  // Delicate translucent banded ring around the cold gas-giant candidate (illustrative)
  const s1RingGeo = track(new T.RingGeometry(0.185, 0.315, lean ? 48 : 80));
  s1RingGeo.rotateX(-Math.PI / 2);
  const s1RingMat = track(new T.ShaderMaterial({
    name: 'Alpha Cen A S1 ring',
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { uIn: { value: 0.185 }, uOut: { value: 0.315 } },
    vertexShader: `
      varying vec2 vXZ;
      void main() {
        vXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uIn; uniform float uOut;
      varying vec2 vXZ;
      void main() {
        float u = (length(vXZ) - uIn) / max(1e-4, uOut - uIn);
        if (u < 0.0 || u > 1.0) discard;
        float env = smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.86, 1.0, u));
        float gap = 1.0 - 0.80 * smoothstep(0.04, 0.0, abs(u - 0.61));
        float fine = 0.68 + 0.20 * sin(u * 68.0) + 0.12 * cos(u * 145.0);
        vec3 col = mix(vec3(0.76, 0.66, 0.52), vec3(0.95, 0.88, 0.76), smoothstep(0.15, 0.85, u));
        float a = env * gap * fine * 0.42;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const s1Ring = new T.Mesh(s1RingGeo, s1RingMat);
  s1Ring.rotation.set(0.32, 0, 0.18);
  s1Ring.renderOrder = 3;
  planetS1.mesh.add(s1Ring);
  s1Plane.add(planetS1.mesh);

  // 2. Alpha Centauri B (Toliman, K1V, 5,260 K, 0.91 Msun, 0.86 Rsun)
  const anchorB = new T.Group();
  abPlane.add(anchorB);
  const starB = makeStarAsset({
    radius: 0.52, bpRp: 1.04, absG: 5.71, archetype: 'solar-g', lean,
    name: 'Alpha Centauri B', seed: 5260, starOrder: 2, coronaOrder: 3, track
  });
  anchorB.add(starB.root);
  if (starB.loops) starB.loops.visible = false;
  const suB = starB.bodyMat?.uniforms;
  if (suB) {
    if (suB.uRadiative) suB.uRadiative.value = 0.08;
    if (suB.uContrast) suB.uContrast.value = 1.08;
    if (suB.uSpotActivity) suB.uSpotActivity.value = 0.42;
    suB.uColorLow?.value.setRGB(0.72, 0.32, 0.08);
    suB.uColorMid?.value.setRGB(1.65, 1.04, 0.48);
    suB.uColorHigh?.value.setRGB(2.65, 2.02, 1.32);
    suB.uColorPeak?.value.setRGB(3.55, 2.95, 2.24);
    suB.uColorLimb?.value.setRGB(0.78, 0.30, 0.06);
    suB.uColorRim?.value.setRGB(1.55, 0.78, 0.26);
  }
  const hzB = makeHabitableZoneRing({ rIn: 0.92, rOut: 1.36, color: '#38c896', opacity: 0.075, lean, track, name: 'Alpha Cen B HZ' });
  anchorB.add(hzB);

  // 3. Proxima Centauri (Alpha Cen C, M5.5Ve red dwarf flare star, compressed outer inclined orbit ~13,000 AU -> 13.8 u)
  const proxOrbitPlane = new T.Group();
  proxOrbitPlane.rotation.set(0.36, -0.45, 0.14);
  group.add(proxOrbitPlane);
  const aProx = 11.2, eProx = 0.16;
  const orbProxOuter = makeEllipseLine({ a: aProx, e: eProx, segs: 200, color: 0xff8c66, opacity: 0.20, dashed: true, dashSize: 0.45, gapSize: 0.35, track });
  proxOrbitPlane.add(orbProxOuter.line);

  const anchorProx = new T.Group();
  proxOrbitPlane.add(anchorProx);
  // Keep Proxima's planetary plane neatly tilted for clear viewing
  const proxSys = new T.Group();
  proxSys.rotation.set(-0.22, 0.30, -0.08);
  anchorProx.add(proxSys);

  const starP = makeStarAsset({
    radius: 0.36, bpRp: 3.15, absG: 15.5, archetype: 'm-dwarf', lean,
    name: 'Proxima Centauri', seed: 3050, starOrder: 2, coronaOrder: 3, track
  });
  proxSys.add(starP.root);
  const suP = starP.bodyMat?.uniforms;
  if (suP) {
    if (suP.uRadiative) suP.uRadiative.value = 0.02;
    if (suP.uContrast) suP.uContrast.value = 1.24;
    if (suP.uSpotActivity) suP.uSpotActivity.value = 0.72;
    suP.uColorLow?.value.setRGB(0.42, 0.06, 0.02);
    suP.uColorMid?.value.setRGB(1.38, 0.32, 0.10);
    suP.uColorHigh?.value.setRGB(2.45, 0.82, 0.36);
    suP.uColorPeak?.value.setRGB(3.65, 2.05, 1.45);
    suP.uColorLimb?.value.setRGB(0.55, 0.08, 0.02);
    suP.uColorRim?.value.setRGB(1.85, 0.42, 0.18);
  }
  if (starP.coronaMat?.uniforms?.uColorInner) {
    starP.coronaMat.uniforms.uColorInner.value.setRGB(1.0, 0.48, 0.28);
    starP.coronaMat.uniforms.uColorOuter?.value.setRGB(0.95, 0.22, 0.16);
  }
  // Subtle flare flash ring billboard on Proxima (periodic crisp M-dwarf superflare pulse)
  const flareGeo = track(new T.PlaneGeometry(2.6, 2.6));
  const flareMat = track(new T.ShaderMaterial({
    name: 'Proxima flare burst',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uGain: { value: 0 }, uAngle: { value: 0.6 } },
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
      uniform float uGain;
      uniform float uAngle;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0 || uGain < 0.002) discard;
        float a = atan(vUv.y, vUv.x) - uAngle;
        float jet = pow(max(0.0, cos(a)), 8.0) * smoothstep(0.18, 0.36, r) * exp(-pow((r - 0.34) * 3.8, 2.0));
        float halo = exp(-r * r * 6.5) * 0.45;
        vec3 col = mix(vec3(1.0, 0.42, 0.28), vec3(1.0, 0.88, 0.96), clamp(jet * 2.0, 0.0, 1.0));
        float al = (jet * 1.15 + halo) * uGain;
        gl_FragColor = vec4(col * al, al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const flareMesh = new T.Mesh(flareGeo, flareMat);
  flareMesh.renderOrder = 4;
  proxSys.add(flareMesh);

  // Proxima Habitable Zone (contains Proxima b!)
  const hzP = makeHabitableZoneRing({ rIn: 1.14, rOut: 1.66, color: '#38e09e', opacity: 0.16, lean, track, name: 'Proxima HZ' });
  proxSys.add(hzP);

  // Proxima d (CONFIRMED, 0.26 Mearth, 5.12 d, 0.0289 AU) - solid warm amber orbit
  const aPd = 0.82;
  const orbPd = makeEllipseLine({ a: aPd, e: 0.04, color: 0xffa874, opacity: 0.56, track });
  proxSys.add(orbPd.line);
  const planetD = makeExoplanetMesh({ radius: 0.056, style: 'rock', lean, track, name: 'Proxima d', noiseTex: exoNoiseTex, craterMap: buildCraterTexture(track) });
  proxSys.add(planetD.mesh);

  // Proxima b (CONFIRMED, >=1.07 Mearth, 11.18 d, 0.0485 AU, habitable zone!) - solid emerald-cyan orbit
  const aPb = 1.40;
  const orbPb = makeEllipseLine({ a: aPb, e: 0.02, color: 0x58f0b8, opacity: 0.72, track });
  proxSys.add(orbPb.line);
  const planetB = makeExoplanetMesh({ radius: 0.092, style: 'eyeball', lean, track, name: 'Proxima b', noiseTex: exoNoiseTex });
  proxSys.add(planetB.mesh);

  // Proxima c? (DISPUTED CANDIDATE, ~5.8-7 Mearth, 5.2 yr, 1.49 AU) - dashed pale-blue orbit
  const aPc = 2.85;
  const orbPc = makeEllipseLine({ a: aPc, e: 0.04, color: 0x8cc2ff, opacity: 0.42, dashed: true, dashSize: 0.18, gapSize: 0.14, track });
  proxSys.add(orbPc.line);
  const planetC = makeExoplanetMesh({ radius: 0.132, style: 'ice', opacity: 0.78, lean, track, name: 'Proxima c candidate', noiseTex: exoNoiseTex });
  proxSys.add(planetC.mesh);

  // Smooth interactive camera focus modes: overview ('full', 'ab') + every individual star & exoplanet
  let focusMode = 'full';
  let orbitsPaused = false;
  let simAcc = 0;
  const curAim = new T.Vector3(0, 0, 0);
  const tgtAim = new T.Vector3(0, 0, 0);
  const prevTgt = new T.Vector3(0, 0, 0);
  let hasPrevTgt = false;
  let curDist = 26.5;
  let lastT = null;
  const _wpA = new T.Vector3(), _wpB = new T.Vector3(), _wpP = new T.Vector3();
  const _wpS1 = new T.Vector3(), _wpD = new T.Vector3(), _wpPb = new T.Vector3(), _wpPc = new T.Vector3();
  const _wpTmp = new T.Vector3(), _proj = new T.Vector3();

  const cam = { dist: 26.5, fov: 40, elev: 0.42, az: 0.22, shiftX: 0.26, shiftY: 0.0, driftAz: 0.008, driftEl: 0.004 };
  const FOCUS_DIST = {
    full: 26.5, ab: 14.4,
    a: 4.8, s1: 1.48, b: 3.6,
    proxima: 7.4, pd: 0.56, pb: 0.78, pc: 1.12
  };
  const SINGLE_BODIES = new Set(['a', 's1', 'b', 'proxima', 'pd', 'pb', 'pc']);

  function setFocus(mode) {
    const next = FOCUS_DIST[mode] ? mode : 'full';
    if (next !== focusMode) hasPrevTgt = false;
    focusMode = next;
    return focusMode;
  }

  // Initial positions so frame 0 is framed cleanly
  function placeAt(time) {
    // A & B on exact Keplerian orbit (P_vis = 44 s, e = 0.519)
    const M_ab = (1.05 + time * (TAU / 44.0)) % TAU;
    const E_ab = solveKepler(M_ab, eAB);
    const bA = aA * Math.sqrt(1 - eAB * eAB);
    const bB = aB * Math.sqrt(1 - eAB * eAB);
    const rx = Math.cos(E_ab) - eAB;
    const rz = Math.sin(E_ab);
    anchorA.position.set(aA * rx, 0, bA * rz);
    anchorB.position.set(-aB * rx, 0, -bB * rz);

    // S1? candidate on eccentric orbit around A (P_vis = 20 s, e = 0.40)
    const M_s1 = (1.85 + time * (TAU / 20.0)) % TAU;
    const E_s1 = solveKepler(M_s1, eS1);
    planetS1.mesh.position.set(aS1 * (Math.cos(E_s1) - eS1), 0, aS1 * Math.sqrt(1 - eS1 * eS1) * Math.sin(E_s1));

    // Proxima very slow outer drift on front-left side of A+B (visible right away in 'full'!)
    const E_p = 2.65 + time * 0.0065;
    anchorProx.position.set(aProx * (Math.cos(E_p) - eProx), 0, aProx * Math.sqrt(1 - eProx * eProx) * Math.sin(E_p));

    // Proxima planets (real period ratios d : b = 5.12 : 11.18 = 1 : 2.18!)
    const angD = 0.65 + time * (TAU / 11.5);
    const angB = 2.15 + time * (TAU / 25.1);
    const angC = 2.85 + time * (TAU / 68.0);
    planetD.mesh.position.set(Math.cos(angD) * aPd, 0, Math.sin(angD) * aPd);
    planetB.mesh.position.set(Math.cos(angB) * aPb, 0, Math.sin(angB) * aPb);
    planetC.mesh.position.set(Math.cos(angC) * aPc, 0, Math.sin(angC) * aPc);
  }
  placeAt(0);

  return {
    group,
    cam,
    lens: { bloom: 0.30, exposure: 0.98, knee: 0.70, sky: 0.42 },
    setFocus,
    getFocus: () => focusMode,
    setPaused(p) { orbitsPaused = !!p; return orbitsPaused; },
    isPaused: () => orbitsPaused,
    getAimOffset(out) { return out.copy(curAim); },
    configure() {
      focusMode = 'full';
      orbitsPaused = false;
      curDist = FOCUS_DIST.full;
      cam.dist = curDist;
      lastT = null;
      hasPrevTgt = false;
      placeAt(simAcc);
      group.updateMatrixWorld(true);
      anchorProx.getWorldPosition(_wpP);
      curAim.copy(_wpP).multiplyScalar(0.42); // balance A+B (right) & Proxima (left) in the open left frame
    },
    pickBody(px, py, camera, width, height) {
      if (!camera || !width || !height) return null;
      const tanHalf = Math.tan(((camera.fov || 40) * 0.5) * DEG);
      const bodies = [
        ['s1', planetS1.mesh, 0.26],
        ['pd', planetD.mesh, 0.08],
        ['pb', planetB.mesh, 0.12],
        ['pc', planetC.mesh, 0.16],
        ['a', anchorA, 0.72],
        ['b', anchorB, 0.52],
        ['proxima', anchorProx, 0.36]
      ];
      let best = null, bestScore = Infinity;
      for (const [key, obj, r] of bodies) {
        if (key === focusMode) continue;
        obj.getWorldPosition(_wpTmp);
        const dist = camera.position.distanceTo(_wpTmp);
        _proj.copy(_wpTmp).project(camera);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * width;
        const sy = (-_proj.y * 0.5 + 0.5) * height;
        const sr = clamp((r / Math.max(0.05, dist * tanHalf)) * (height * 0.5), 10, 140) + 10;
        const d = Math.hypot(px - sx, py - sy);
        if (d <= sr && d < bestScore) { bestScore = d; best = key; }
      }
      return best;
    },
    projectLabels(camera, width, height) {
      if (!camera || !width || !height) return [];
      const out = [];
      const tanHalf = Math.tan(((camera.fov || 40) * 0.5) * DEG);
      const showProxDetail = focusMode === 'proxima' || focusMode === 'pd' || focusMode === 'pb' || focusMode === 'pc';
      const push = (id, name, sub, kind, obj, r, focusKey) => {
        if (SINGLE_BODIES.has(focusMode) && focusMode === focusKey) return;
        obj.getWorldPosition(_wpTmp);
        const dist = camera.position.distanceTo(_wpTmp);
        if (dist < r * 1.1) return;
        _proj.copy(_wpTmp).project(camera);
        if (_proj.z < -1 || _proj.z > 1) return;
        const sr = clamp((r / Math.max(0.08, dist * tanHalf)) * (height * 0.5), 4, 88);
        const x = (_proj.x * 0.5 + 0.5) * width;
        const y = (-_proj.y * 0.5 + 0.5) * height - (sr + 9);
        if (x < 16 || x > width - 16 || y < 58 || y > height - 56) return;
        out.push({ id, name, sub, kind, x, y, dist, stopKey: `alphacen:${focusKey}` });
      };
      push('ac_a', 'α Cen A', 'G2V · 5,790 K', 'sun', anchorA, 0.72, 'a');
      push('ac_b', 'α Cen B', 'K1V · 5,260 K', 'planet', anchorB, 0.52, 'b');
      push('ac_s1', 'S1? (candidate)', 'JWST · ~225 K', 'mission', planetS1.mesh, 0.22, 's1');
      push('ac_p', 'Proxima Cen', 'M5.5Ve · 4.24 ly', 'planet', anchorProx, 0.36, 'proxima');
      push('ac_pb', 'Proxima b', 'HZ · confirmed', 'moon', planetB.mesh, 0.14, 'pb');
      if (showProxDetail) {
        push('ac_pd', 'Proxima d', '0.26 M⊕ · confirmed', 'moon', planetD.mesh, 0.10, 'pd');
        push('ac_pc', 'Proxima c?', '~6-7 M⊕ · disputed', 'mission', planetC.mesh, 0.16, 'pc');
      }
      return out;
    },
    update(_phase, time, _flux, camera, height) {
      const dt = lastT === null ? 0 : clamp(time - lastT, 0, 0.1);
      lastT = time;
      if (!orbitsPaused) simAcc += dt * (SINGLE_BODIES.has(focusMode) && !['a', 'b', 'proxima'].includes(focusMode) ? 0.32 : 1.0);
      placeAt(simAcc);
      group.updateMatrixWorld(true);

      anchorA.getWorldPosition(_wpA);
      anchorB.getWorldPosition(_wpB);
      anchorProx.getWorldPosition(_wpP);
      planetS1.mesh.getWorldPosition(_wpS1);
      planetD.mesh.getWorldPosition(_wpD);
      planetB.mesh.getWorldPosition(_wpPb);
      planetC.mesh.getWorldPosition(_wpPc);

      planetS1.mat.uniforms.uSunPos.value.copy(_wpA);
      planetS1.mat.uniforms.uTime.value = time;
      planetD.mat.uniforms.uSunPos.value.copy(_wpP);
      planetD.mat.uniforms.uTime.value = time;
      planetB.mat.uniforms.uSunPos.value.copy(_wpP);
      planetB.mat.uniforms.uTime.value = time;
      planetC.mat.uniforms.uSunPos.value.copy(_wpP);
      planetC.mat.uniforms.uTime.value = time;

      // Update live star shaders + occasional Proxima flare pulse every ~9.5 s
      const flareCycle = (time * 0.105) % 1.0;
      const flarePulse = flareCycle < 0.14 ? Math.sin((flareCycle / 0.14) * Math.PI) : 0.0;
      flareMat.uniforms.uGain.value = flarePulse * flarePulse * 0.85;
      if (flareCycle < 0.01) flareMat.uniforms.uAngle.value = (Math.floor(time * 0.105) * 2.17) % TAU;

      starA.body.rotation.y = time * 0.04;
      starA.bodyMat.uniforms.uIntensity.value = 0.92;
      starA.coronaMat.uniforms.uIntensity.value = 0.72;
      starA.update(time, camera, height);

      starB.body.rotation.y = time * 0.032;
      starB.bodyMat.uniforms.uIntensity.value = 0.88;
      starB.coronaMat.uniforms.uIntensity.value = 0.66;
      starB.update(time, camera, height);

      starP.body.rotation.y = time * 0.055;
      starP.bodyMat.uniforms.uIntensity.value = 0.92 + flarePulse * 0.55;
      starP.coronaMat.uniforms.uIntensity.value = 0.74 + flarePulse * 0.75;
      starP.update(time, camera, height);

      // Compute smooth camera aim offset & distance for the chosen focus mode (delta-compensated so orbiting planets stay rock-steady!)
      if (focusMode === 'full') tgtAim.copy(_wpP).multiplyScalar(0.42);
      else if (focusMode === 'ab') tgtAim.copy(_wpA).add(_wpB).multiplyScalar(0.5);
      else if (focusMode === 'a') tgtAim.copy(_wpA);
      else if (focusMode === 's1') tgtAim.copy(_wpS1);
      else if (focusMode === 'b') tgtAim.copy(_wpB);
      else if (focusMode === 'proxima') tgtAim.copy(_wpP);
      else if (focusMode === 'pd') tgtAim.copy(_wpD);
      else if (focusMode === 'pb') tgtAim.copy(_wpPb);
      else if (focusMode === 'pc') tgtAim.copy(_wpPc);

      if (hasPrevTgt) {
        curAim.addScaledVector(tgtAim, 1).addScaledVector(prevTgt, -1);
      }
      prevTgt.copy(tgtAim);
      hasPrevTgt = true;
      const k = dt > 0 ? (1 - Math.exp(-dt * 5.8)) : 1.0;
      curAim.lerp(tgtAim, k);
      curDist += (FOCUS_DIST[focusMode] - curDist) * k;
      cam.dist = curDist;

      // Softly emphasize detail orbit rings when focused on that sub-system, and fade a planet's own hairline in tight close-up
      const proxBoost = smooth(18, 8, curDist);
      orbS1.mat.opacity = focusMode === 's1' ? 0.06 : 0.56;
      orbPd.mat.opacity = focusMode === 'pd' ? 0.06 : (0.34 + 0.40 * proxBoost);
      orbPb.mat.opacity = focusMode === 'pb' ? 0.06 : 0.72;
      orbPc.mat.opacity = focusMode === 'pc' ? 0.06 : (0.24 + 0.36 * proxBoost);
    }
  };
}
