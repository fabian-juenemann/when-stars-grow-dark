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

// Custom shaded exoplanet sphere (banded gas giant, tidally locked eyeball world, hot rock, or icy mini-Neptune).
function makeExoplanetMesh({ radius, style, opacity = 1.0, lean, track, name }) {
  const geo = track(new T.SphereGeometry(radius, lean ? 24 : 40, lean ? 18 : 28));
  const mode = style === 'gas' ? 1.0 : style === 'eyeball' ? 2.0 : style === 'ice' ? 3.0 : 0.0;
  const mat = track(new T.ShaderMaterial({
    name,
    transparent: opacity < 0.99,
    depthWrite: opacity >= 0.99,
    uniforms: {
      uSunPos: { value: new T.Vector3() },
      uMode: { value: mode },
      uTime: { value: 0 },
      uAlpha: { value: opacity }
    },
    vertexShader: `
      varying vec3 vWorldP;
      varying vec3 vWorldN;
      varying vec3 vLocalN;
      varying vec2 vUv;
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
      uniform vec3 uSunPos;
      uniform float uMode;
      uniform float uTime;
      uniform float uAlpha;
      varying vec3 vWorldP;
      varying vec3 vWorldN;
      varying vec3 vLocalN;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main() {
        vec3 n = normalize(vWorldN);
        vec3 v = normalize(cameraPosition - vWorldP);
        vec3 s = normalize(uSunPos - vWorldP);
        float ndl = dot(n, s);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float wrap = smoothstep(-0.14, 0.24, ndl);
        float lit = wrap * (0.14 + 1.45 * max(0.0, ndl));
        vec3 col = vec3(0.5);
        vec3 rimCol = vec3(0.6, 0.8, 1.0);
        float rimAmt = 0.25;
        if (uMode > 0.5 && uMode < 1.5) {
          // Alpha Cen A S1? cold (~225 K) Saturn/Jupiter-sized gas giant (water-cloud cream/amber/slate bands)
          float lat = vLocalN.y;
          float sw = 0.03 * sin(vUv.x * 18.0 + lat * 12.0 + uTime * 0.25);
          float b1 = 0.5 + 0.5 * sin((lat + sw) * 26.0);
          float b2 = 0.5 + 0.5 * cos((lat - sw * 0.7) * 52.0);
          col = mix(vec3(0.62, 0.54, 0.46), vec3(0.86, 0.80, 0.72), b1 * 0.72 + b2 * 0.28);
          col = mix(col, vec3(0.46, 0.54, 0.62), smoothstep(0.55, 0.95, abs(lat)) * 0.55);
          rimCol = vec3(0.95, 0.84, 0.64);
          rimAmt = 0.48;
        } else if (uMode > 1.5 && uMode < 2.5) {
          // Proxima b: illustrative tidally locked "eyeball" rocky/ocean world (warm day ocean, twilight clouds, icy night)
          float sub = ndl; // tidally locked -> substellar point is ndl = +1!
          float n1 = noise(vUv * vec2(12.0, 6.0) + vec2(uTime * 0.04, 0.0));
          float n2 = noise(vUv * vec2(26.0, 13.0) - vec2(uTime * 0.02, 1.3));
          float cl = smoothstep(0.52, 0.78, n1 * 0.65 + n2 * 0.35);
          vec3 ocean = vec3(0.10, 0.32, 0.56);
          vec3 land = vec3(0.58, 0.42, 0.28);
          vec3 ice = vec3(0.76, 0.86, 0.96);
          vec3 daySurf = mix(ocean, land, smoothstep(0.44, 0.62, n1));
          vec3 base = mix(ice, daySurf, smoothstep(0.08, 0.45, sub));
          col = mix(base, vec3(0.94, 0.96, 1.0), cl * 0.58 * smoothstep(-0.25, 0.35, sub));
          rimCol = vec3(0.44, 0.88, 0.96);
          rimAmt = 0.58;
        } else if (uMode > 2.5) {
          // Proxima c?: pale cold icy mini-Neptune candidate
          float b = 0.5 + 0.5 * sin(vLocalN.y * 18.0 + noise(vUv * 8.0) * 1.4);
          col = mix(vec3(0.42, 0.56, 0.74), vec3(0.68, 0.80, 0.92), b);
          rimCol = vec3(0.64, 0.86, 1.0);
          rimAmt = 0.45;
        } else {
          // Proxima d: hot scorched inner sub-Earth rocky world
          float cr = noise(vUv * vec2(24.0, 12.0));
          col = mix(vec3(0.32, 0.24, 0.22), vec3(0.62, 0.44, 0.34), cr);
          rimCol = vec3(1.0, 0.62, 0.38);
          rimAmt = 0.40;
        }
        float fres = pow(1.0 - ndv, 2.8) * (0.20 + 0.80 * wrap) * rimAmt;
        vec3 outCol = col * (lit + 0.14) + rimCol * fres;
        gl_FragColor = vec4(outCol, uAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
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
  const planetS1 = makeExoplanetMesh({ radius: 0.145, style: 'gas', opacity: 0.92, lean, track, name: 'Alpha Cen A S1 candidate' });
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
  const planetD = makeExoplanetMesh({ radius: 0.056, style: 'rock', lean, track, name: 'Proxima d' });
  proxSys.add(planetD.mesh);

  // Proxima b (CONFIRMED, >=1.07 Mearth, 11.18 d, 0.0485 AU, habitable zone!) - solid emerald-cyan orbit
  const aPb = 1.40;
  const orbPb = makeEllipseLine({ a: aPb, e: 0.02, color: 0x58f0b8, opacity: 0.72, track });
  proxSys.add(orbPb.line);
  const planetB = makeExoplanetMesh({ radius: 0.092, style: 'eyeball', lean, track, name: 'Proxima b' });
  proxSys.add(planetB.mesh);

  // Proxima c? (DISPUTED CANDIDATE, ~5.8-7 Mearth, 5.2 yr, 1.49 AU) - dashed pale-blue orbit
  const aPc = 2.85;
  const orbPc = makeEllipseLine({ a: aPc, e: 0.04, color: 0x8cc2ff, opacity: 0.42, dashed: true, dashSize: 0.18, gapSize: 0.14, track });
  proxSys.add(orbPc.line);
  const planetC = makeExoplanetMesh({ radius: 0.132, style: 'ice', opacity: 0.78, lean, track, name: 'Proxima c candidate' });
  proxSys.add(planetC.mesh);

  // Smooth interactive camera focus modes: 'full' | 'ab' | 'a' | 'proxima'
  let focusMode = 'full';
  const curAim = new T.Vector3(0, 0, 0);
  const tgtAim = new T.Vector3(0, 0, 0);
  let curDist = 26.5;
  let lastT = null;
  const _wpA = new T.Vector3(), _wpB = new T.Vector3(), _wpP = new T.Vector3(), _wpTmp = new T.Vector3(), _proj = new T.Vector3();

  const cam = { dist: 26.5, fov: 40, elev: 0.42, az: 0.22, shiftX: 0.26, shiftY: 0.0, driftAz: 0.008, driftEl: 0.004 };
  const FOCUS_DIST = { full: 26.5, ab: 14.4, a: 5.4, proxima: 7.4 };

  function setFocus(mode) {
    focusMode = FOCUS_DIST[mode] ? mode : 'full';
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
    getAimOffset(out) { return out.copy(curAim); },
    configure() {
      focusMode = 'full';
      curDist = FOCUS_DIST.full;
      cam.dist = curDist;
      lastT = null;
      placeAt(0);
      group.updateMatrixWorld(true);
      anchorProx.getWorldPosition(_wpP);
      curAim.copy(_wpP).multiplyScalar(0.42); // balance A+B (right) & Proxima (left) in the open left frame
    },
    projectLabels(camera, width, height) {
      if (!camera || !width || !height) return [];
      const out = [];
      const tanHalf = Math.tan(((camera.fov || 40) * 0.5) * DEG);
      const showDetail = focusMode === 'proxima' || focusMode === 'a';
      const push = (id, name, sub, kind, obj, r, focusKey) => {
        obj.getWorldPosition(_wpTmp);
        const dist = camera.position.distanceTo(_wpTmp);
        _proj.copy(_wpTmp).project(camera);
        if (_proj.z < -1 || _proj.z > 1) return;
        const sr = clamp((r / Math.max(0.1, dist * tanHalf)) * (height * 0.5), 4, 90);
        const x = (_proj.x * 0.5 + 0.5) * width;
        const y = (-_proj.y * 0.5 + 0.5) * height - (sr + 9);
        if (x < 16 || x > width - 16 || y < 58 || y > height - 56) return;
        out.push({ id, name, sub, kind, x, y, dist, stopKey: `alphacen:${focusKey}` });
      };
      push('ac_a', 'α Cen A', 'G2V · 5,790 K', 'sun', anchorA, 0.72, 'a');
      push('ac_b', 'α Cen B', 'K1V · 5,260 K', 'planet', anchorB, 0.52, 'ab');
      push('ac_s1', 'S1? (candidate)', 'JWST · ~225 K', 'mission', planetS1.mesh, 0.22, 'a');
      push('ac_p', 'Proxima Cen', 'M5.5Ve · 4.24 ly', 'planet', anchorProx, 0.36, 'proxima');
      push('ac_pb', 'Proxima b', 'HZ · confirmed', 'moon', planetB.mesh, 0.14, 'proxima');
      if (showDetail) {
        push('ac_pd', 'Proxima d', '0.26 M⊕ · confirmed', 'moon', planetD.mesh, 0.10, 'proxima');
        push('ac_pc', 'Proxima c?', '~6-7 M⊕ · disputed', 'mission', planetC.mesh, 0.16, 'proxima');
      }
      return out;
    },
    update(_phase, time, _flux, camera, height) {
      const dt = lastT === null ? 0 : clamp(time - lastT, 0, 0.1);
      lastT = time;
      placeAt(time);
      group.updateMatrixWorld(true);

      anchorA.getWorldPosition(_wpA);
      anchorB.getWorldPosition(_wpB);
      anchorProx.getWorldPosition(_wpP);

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

      // Compute smooth camera aim offset & distance for the chosen focus mode
      if (focusMode === 'full') tgtAim.copy(_wpP).multiplyScalar(0.42);
      else if (focusMode === 'ab') tgtAim.copy(_wpA).add(_wpB).multiplyScalar(0.5);
      else if (focusMode === 'a') tgtAim.copy(_wpA);
      else if (focusMode === 'proxima') tgtAim.copy(_wpP);

      const k = dt > 0 ? (1 - Math.exp(-dt * 4.8)) : 1.0;
      curAim.lerp(tgtAim, k);
      curDist += (FOCUS_DIST[focusMode] - curDist) * k;
      cam.dist = curDist;

      // Softly emphasize detail orbit rings when focused on that sub-system
      const proxBoost = smooth(18, 8, curDist);
      orbPd.mat.opacity = 0.34 + 0.40 * proxBoost;
      orbPc.mat.opacity = 0.24 + 0.36 * proxBoost;
    }
  };
}
