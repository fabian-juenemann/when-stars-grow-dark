// Animated Solar System close-up atmosphere, aurora, plume, torus, and E-ring effects.
// All geometry and materials are lightweight, GPU-animated, and registered via track()
// so integrated GPUs and mobile devices stay smooth and disposal leaks nothing.

import * as T from 'three';
import { clamp, smooth } from '/saltkit/engine/math.js';

const _UP = new T.Vector3(0, 1, 0);
const _Q = new T.Quaternion();
const _WP = new T.Vector3();

// Exact Three.js SphereGeometry UV-to-unit-normal mapping (vImg = 0 north pole, 1 south pole).
export function uvToSphereNormal(u, vImg, out = new T.Vector3()) {
  const phi = u * Math.PI * 2;
  const theta = vImg * Math.PI;
  const st = Math.sin(theta);
  return out.set(-Math.cos(phi) * st, Math.cos(theta), Math.sin(phi) * st).normalize();
}

// Revolved parabolic fountain/umbrella shell (y = 0 at vent, rises to height, arcs gracefully outward).
function makeUmbrellaGeo(rSegs, tSegs, height, spread, droop = 0.44, innerRatio = 0.08) {
  const verts = [];
  const uvs = [];
  const idx = [];
  for (let iy = 0; iy <= rSegs; iy++) {
    const s = iy / rSegs; // 0 = vent throat, 1 = outer umbrella rim
    // Ballistic arc profile: tight rising stalk, blooming canopy near s = 0.62, soft downward drape
    const r = (innerRatio * (1 - s) + Math.pow(s, 1.38)) * spread;
    const rise = Math.sin(Math.min(1, s * 1.18) * Math.PI * 0.5);
    const fall = s > 0.58 ? Math.pow((s - 0.58) / 0.42, 1.85) * droop : 0;
    const y = Math.max(0.0, (rise - fall)) * height;
    for (let ix = 0; ix <= tSegs; ix++) {
      const a = (ix / tSegs) * Math.PI * 2;
      verts.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uvs.push(ix / tSegs, s);
    }
  }
  const stride = tSegs + 1;
  for (let iy = 0; iy < rSegs; iy++) {
    for (let ix = 0; ix < tSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Curved, tapered wind-sheared jet tube (for Triton's nitrogen geysers bending in thin wind).
function makeCurvedJetGeo(rSegs, tSegs, height, bend, baseR, tipR) {
  const verts = [];
  const uvs = [];
  const idx = [];
  const pts = [];
  for (let iy = 0; iy <= rSegs; iy++) {
    const s = iy / rSegs;
    const y = Math.sin(Math.min(1, s * 1.25) * Math.PI * 0.5) * height;
    const x = Math.pow(s, 2.2) * bend;
    pts.push(new T.Vector3(x, y, 0));
  }
  const tan = new T.Vector3(), nrm = new T.Vector3(), bin = new T.Vector3(0, 0, 1);
  for (let iy = 0; iy <= rSegs; iy++) {
    const s = iy / rSegs;
    const p0 = pts[Math.max(0, iy - 1)], p1 = pts[Math.min(rSegs, iy + 1)];
    tan.subVectors(p1, p0).normalize();
    nrm.crossVectors(bin, tan).normalize();
    const rad = baseR + (tipR - baseR) * Math.pow(s, 0.82);
    for (let ix = 0; ix <= tSegs; ix++) {
      const a = (ix / tSegs) * Math.PI * 2;
      const ca = Math.cos(a) * rad, sa = Math.sin(a) * rad;
      verts.push(pts[iy].x + nrm.x * ca, pts[iy].y + nrm.y * ca, sa);
      uvs.push(ix / tSegs, s);
    }
  }
  const stride = tSegs + 1;
  for (let iy = 0; iy < rSegs; iy++) {
    for (let ix = 0; ix < tSegs; ix++) {
      const a = iy * stride + ix;
      idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeSeededRand(seed) {
  let s = (seed | 0) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Build animated volcanic / cryovolcanic plume assemblies mounted in unit-sphere moon space.
export function makePlumeSystem(moonId, lean, track) {
  const group = new T.Group();
  group.name = `${moonId} plumes`;
  const timeUniforms = [];

  if (moonId === 'io') {
    // Real pixel-verified coordinates on io.webp (USGS 1km Galileo+Voyager mosaic):
    // Pele (giant red fallout ring), Tvashtar (iconic north-limb blue umbrella), Prometheus, Pillan.
    const vents = [
      { name: 'Pele',       u: 0.790, v: 0.604, h: 0.30, sp: 0.38, speed: 0.42, phase: 0.0, core: '#ff9638', canopy: '#9cc8ff', gain: 1.05 },
      { name: 'Tvashtar',   u: 0.165, v: 0.155, h: 0.35, sp: 0.42, speed: 0.36, phase: 1.9, core: '#ffaa44', canopy: '#b0dcff', gain: 1.15 },
      { name: 'Prometheus', u: 0.075, v: 0.510, h: 0.18, sp: 0.24, speed: 0.48, phase: 3.4, core: '#ff8a2a', canopy: '#d8e4ff', gain: 0.85 },
      { name: 'Pillan',     u: 0.755, v: 0.768, h: 0.20, sp: 0.26, speed: 0.39, phase: 4.8, core: '#ff7a28', canopy: '#b8d0ff', gain: 0.88 }
    ];
    const shellVert = `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;
    const shellFrag = `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uPhase;
      uniform float uGain;
      uniform vec3 uCore;
      uniform vec3 uCanopy;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float s = vUv.y;
        float a = vUv.x * 6.2831853;
        float flow = s * 5.2 - uTime * uSpeed * 3.1 + uPhase;
        float wisps = 0.58 + 0.42 * sin(a * 7.0 + sin(flow * 0.8) * 1.4) * cos(flow * 1.7 + a * 3.0);
        float fine = 0.72 + 0.28 * sin(a * 17.0 - uTime * uSpeed * 2.2 + s * 9.0);
        float pulse = 0.84 + 0.16 * sin(uTime * 1.15 + uPhase);
        // Strong hot throat -> delicate backlit canopy -> soft feathered outer edge
        float stalk = exp(-s * 4.6);
        float canopy = smoothstep(0.04, 0.28, s) * (1.0 - smoothstep(0.68, 1.0, s));
        // Double-sided edge softening: bright at grazing silhouette (limb-brightened umbrella!)
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float edge = mix(0.32, 1.0, pow(1.0 - ndv, 0.65)) * smoothstep(0.0, 0.14, ndv);
        float baseFade = smoothstep(0.0, 0.05, s);
        vec3 col = mix(uCore, uCanopy, smoothstep(0.10, 0.48, s));
        float alpha = (stalk * 0.68 + canopy * 0.34 * wisps * fine) * edge * baseFade * pulse * uGain;
        gl_FragColor = vec4(col * alpha, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
    const ptVert = `
      attribute vec3 aSeed; // x=angle, y=phase, z=speedMul
      uniform float uTime;
      uniform float uH;
      uniform float uSp;
      uniform float uSpeed;
      varying float vLife;
      void main() {
        float s = fract(aSeed.y + uTime * uSpeed * aSeed.z * 0.45);
        vLife = s;
        float r = (0.04 + pow(s, 1.32)) * uSp * (0.78 + 0.38 * fract(aSeed.x * 3.17));
        float rise = sin(min(1.0, s * 1.18) * 1.5707963);
        float fall = s > 0.56 ? pow((s - 0.56) / 0.44, 1.85) * 0.52 : 0.0;
        float y = max(0.0, rise - fall) * uH * (0.88 + 0.24 * fract(aSeed.z * 7.3));
        vec3 p = vec3(cos(aSeed.x) * r, y, sin(aSeed.x) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(0.25, -mv.z);
        gl_PointSize = clamp((16.0 + 18.0 * s) / dist, 1.2, 6.5);
        gl_Position = projectionMatrix * mv;
      }
    `;
    const ptFrag = `
      uniform vec3 uCore;
      uniform vec3 uCanopy;
      uniform float uGain;
      varying float vLife;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float glow = exp(-r2 * 4.2);
        float fade = smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.72, 1.0, vLife));
        vec3 col = mix(uCore, uCanopy, smoothstep(0.08, 0.44, vLife));
        float a = glow * fade * 0.62 * uGain;
        gl_FragColor = vec4(col * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
    const rnd = makeSeededRand(40410);
    for (const v of vents) {
      const nrm = uvToSphereNormal(v.u, v.v);
      const anchor = new T.Group();
      anchor.position.copy(nrm).multiplyScalar(0.992);
      anchor.quaternion.setFromUnitVectors(_UP, nrm);

      const outerGeo = track(makeUmbrellaGeo(lean ? 14 : 22, lean ? 18 : 28, v.h, v.sp, 0.48, 0.06));
      const innerGeo = track(makeUmbrellaGeo(lean ? 10 : 16, lean ? 14 : 20, v.h * 0.84, v.sp * 0.56, 0.22, 0.04));
      const mat = track(new T.ShaderMaterial({
        name: `Io plume ${v.name}`,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
        uniforms: {
          uTime: { value: 0 }, uSpeed: { value: v.speed }, uPhase: { value: v.phase }, uGain: { value: v.gain },
          uCore: { value: new T.Color(v.core) }, uCanopy: { value: new T.Color(v.canopy) }
        },
        vertexShader: shellVert, fragmentShader: shellFrag
      }));
      timeUniforms.push(mat.uniforms.uTime);
      const mOut = new T.Mesh(outerGeo, mat);
      const mIn = new T.Mesh(innerGeo, mat);
      mOut.renderOrder = mIn.renderOrder = 4;
      anchor.add(mOut, mIn);

      // Soft radial glowing ember spot on the caldera floor (no hard circular edge!)
      const ventGeo = track(new T.CircleGeometry(v.sp * 0.14, 20).rotateX(-Math.PI / 2));
      const ventMat = track(new T.ShaderMaterial({
        name: `Io vent ${v.name}`,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
        uniforms: { uColor: { value: new T.Color('#ff9d2e') } },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uColor; varying vec2 vUv; void main() { float r2 = dot(vUv, vUv); if (r2 > 1.0) discard; float a = exp(-r2 * 5.8) * 0.85; gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.92, 0.68), exp(-r2 * 14.0)) * a, a); }`
      }));
      const ventDisc = new T.Mesh(ventGeo, ventMat);
      ventDisc.position.y = 0.011;
      ventDisc.renderOrder = 3;
      anchor.add(ventDisc);

      // GPU-animated ballistic ejecta particles
      const count = lean ? 26 : 56;
      const pos = new Float32Array(count * 3);
      const seed = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        seed[i * 3] = rnd() * Math.PI * 2;
        seed[i * 3 + 1] = rnd();
        seed[i * 3 + 2] = 0.75 + rnd() * 0.55;
      }
      const pg = track(new T.BufferGeometry());
      pg.setAttribute('position', new T.BufferAttribute(pos, 3));
      pg.setAttribute('aSeed', new T.BufferAttribute(seed, 3));
      const pm = track(new T.ShaderMaterial({
        name: `Io ejecta ${v.name}`,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 }, uH: { value: v.h }, uSp: { value: v.sp }, uSpeed: { value: v.speed },
          uGain: { value: v.gain }, uCore: { value: new T.Color(v.core) }, uCanopy: { value: new T.Color(v.canopy) }
        },
        vertexShader: ptVert, fragmentShader: ptFrag
      }));
      timeUniforms.push(pm.uniforms.uTime);
      const pts = new T.Points(pg, pm);
      pts.frustumCulled = false;
      pts.renderOrder = 5;
      anchor.add(pts);

      group.add(anchor);
    }
  } else if (moonId === 'enceladus' || moonId === 'europa') {
    const isEnc = moonId === 'enceladus';
    const jetCount = isEnc ? (lean ? 5 : 8) : (lean ? 2 : 3);
    const rnd = makeSeededRand(isEnc ? 77101 : 55209);
    const jetVert = `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;
    const jetFrag = `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uPhase;
      uniform float uGain;
      uniform float uPulseFloor;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float s = vUv.y; // 0 = base fissure, 1 = tip
        float a = vUv.x * 6.2831853;
        float streak = 0.52 + 0.48 * sin(a * 9.0 + sin(s * 6.0 - uTime * uSpeed * 3.0 + uPhase));
        float rush = 0.72 + 0.28 * cos(s * 14.0 - uTime * uSpeed * 6.2 + uPhase);
        float pulse = mix(uPulseFloor, 1.0, 0.5 + 0.5 * sin(uTime * 0.62 + uPhase));
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float edge = pow(ndv, 0.85) * smoothstep(0.0, 0.22, ndv);
        float axial = smoothstep(0.0, 0.08, s) * pow(1.0 - s, 1.55);
        float alpha = axial * edge * streak * rush * pulse * uGain;
        gl_FragColor = vec4(uColor * alpha, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
    for (let i = 0; i < jetCount; i++) {
      const u = (i / jetCount) + (rnd() - 0.5) * 0.14;
      const vImg = isEnc ? (0.90 + rnd() * 0.08) : (0.87 + rnd() * 0.09);
      const nrm = uvToSphereNormal(u, vImg);
      const h = isEnc ? (0.62 + rnd() * 0.44) : (0.36 + rnd() * 0.22);
      const rTop = isEnc ? (0.14 + rnd() * 0.12) : (0.18 + rnd() * 0.12);
      const rBot = isEnc ? 0.018 : 0.026;
      // Cone geometry opens downward by default; use CylinderGeometry(rTop, rBot, h, segs, 8, true) translated +h/2
      const geo = track(new T.CylinderGeometry(rTop, rBot, h, lean ? 12 : 18, 6, true));
      geo.translate(0, h * 0.5, 0);
      const mat = track(new T.ShaderMaterial({
        name: `${moonId} jet ${i}`,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uSpeed: { value: isEnc ? (0.55 + rnd() * 0.28) : (0.28 + rnd() * 0.14) },
          uPhase: { value: rnd() * Math.PI * 2 },
          uGain: { value: isEnc ? (0.60 + rnd() * 0.20) : (0.44 + rnd() * 0.14) },
          uPulseFloor: { value: isEnc ? 0.80 : 0.52 }, // Europa plumes pulse gently/intermittently
          uColor: { value: new T.Color(isEnc ? '#d0f0ff' : '#a8dcff') }
        },
        vertexShader: jetVert, fragmentShader: jetFrag
      }));
      timeUniforms.push(mat.uniforms.uTime);
      const mesh = new T.Mesh(geo, mat);
      mesh.position.copy(nrm).multiplyScalar(0.99);
      // Slight natural fanning angle around south pole
      const tiltDir = nrm.clone().add(new T.Vector3((rnd() - 0.5) * 0.28, -0.18, (rnd() - 0.5) * 0.28)).normalize();
      mesh.quaternion.setFromUnitVectors(_UP, tiltDir);
      mesh.renderOrder = 4;
      group.add(mesh);
    }

    // Sparkling streaming ice-crystal spray escaping south pole
    const count = isEnc ? (lean ? 70 : 160) : (lean ? 28 : 64);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      seed[i * 3] = rnd() * Math.PI * 2;
      seed[i * 3 + 1] = rnd();
      seed[i * 3 + 2] = 0.65 + rnd() * 0.75;
    }
    const pg = track(new T.BufferGeometry());
    pg.setAttribute('position', new T.BufferAttribute(pos, 3));
    pg.setAttribute('aSeed', new T.BufferAttribute(seed, 3));
    const pm = track(new T.ShaderMaterial({
      name: `${moonId} ice spray`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMaxH: { value: isEnc ? 1.45 : 0.68 },
        uSpread: { value: isEnc ? 0.58 : 0.38 },
        uSpeed: { value: isEnc ? 0.34 : 0.22 },
        uGain: { value: isEnc ? 0.72 : 0.48 },
        uColor: { value: new T.Color(isEnc ? '#dcf4ff' : '#b8e2ff') }
      },
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uMaxH;
        uniform float uSpread;
        uniform float uSpeed;
        varying float vLife;
        void main() {
          float s = fract(aSeed.y + uTime * uSpeed * aSeed.z);
          vLife = s;
          float ang = aSeed.x + s * 0.25;
          float r = 0.06 + s * uSpread * (0.45 + 0.85 * fract(aSeed.x * 5.13));
          float y = -0.97 - s * uMaxH * (0.65 + 0.55 * fract(aSeed.z * 3.71));
          vec3 p = vec3(cos(ang) * r, y, sin(ang) * r);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp((14.0 + 10.0 * (1.0 - s)) / max(0.25, -mv.z), 1.1, 5.2);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uGain;
        varying float vLife;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(q, q);
          if (r2 > 1.0) discard;
          float a = exp(-r2 * 4.8) * smoothstep(0.0, 0.10, vLife) * pow(1.0 - vLife, 1.35) * uGain;
          gl_FragColor = vec4(uColor * a, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    timeUniforms.push(pm.uniforms.uTime);
    const pts = new T.Points(pg, pm);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    group.add(pts);
  } else if (moonId === 'triton') {
    const geysers = [
      { u: 0.28, v: 0.80, h: 0.18, bend: 0.28, phase: 0.4 },
      { u: 0.56, v: 0.85, h: 0.15, bend: 0.24, phase: 2.3 },
      { u: 0.78, v: 0.79, h: 0.20, bend: 0.30, phase: 4.1 }
    ].slice(0, lean ? 2 : 3);
    const mat = track(new T.ShaderMaterial({
      name: 'Triton nitrogen geysers',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { uTime: { value: 0 }, uColor: { value: new T.Color('#d2e4ee') } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float s = vUv.y;
          float wisp = 0.62 + 0.38 * sin(s * 12.0 - uTime * 2.2 + vUv.x * 6.28318);
          float a = smoothstep(0.0, 0.12, s) * pow(1.0 - s, 1.45) * wisp * 0.46;
          gl_FragColor = vec4(uColor * a, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    timeUniforms.push(mat.uniforms.uTime);
    for (const g of geysers) {
      const nrm = uvToSphereNormal(g.u, g.v);
      const geo = track(makeCurvedJetGeo(lean ? 10 : 16, 10, g.h, g.bend, 0.012, 0.055));
      const mesh = new T.Mesh(geo, mat);
      mesh.position.copy(nrm).multiplyScalar(0.994);
      mesh.quaternion.setFromUnitVectors(_UP, nrm);
      mesh.rotateY(g.phase * 0.3);
      mesh.renderOrder = 4;
      group.add(mesh);
    }
  } else {
    return null;
  }

  return {
    group,
    update(time) {
      for (let i = 0; i < timeUniforms.length; i++) timeUniforms[i].value = time;
    }
  };
}

// Shimmering polar auroral oval curtain crown mounted on an oblate gas giant.
const _AUR_Z = new T.Vector3(0, 0, 1);
function makeAuroraCrown({ flatten, latDeg = 76, height = 0.085, colorLow, colorHigh, tilt = 0.0, south = false, lean, track, name }) {
  const segs = lean ? 48 : 84;
  const lat = latDeg * (Math.PI / 180);
  const rBase = Math.cos(lat) * 1.006;
  const yBase = Math.sin(lat) * flatten * 1.006 * (south ? -1 : 1);
  const sign = south ? -1 : 1;
  const rTop = rBase * 1.12;
  const yTop = yBase + sign * height;

  const verts = [];
  const uvs = [];
  const idx = [];
  const rings = 5;
  for (let iy = 0; iy <= rings; iy++) {
    const s = iy / rings;
    const r = rBase + (rTop - rBase) * s;
    const y = yBase + (yTop - yBase) * s;
    for (let ix = 0; ix <= segs; ix++) {
      const a = (ix / segs) * Math.PI * 2;
      // Subtle organic oval eccentricity matching Jupiter/Saturn magnetospheric ovals
      const wob = 1.0 + 0.08 * Math.sin(a * 2.0 + 0.4) + 0.04 * Math.cos(a * 3.0 - 0.8);
      verts.push(Math.cos(a) * r * wob, y, Math.sin(a) * r * wob);
      uvs.push(ix / segs, s);
    }
  }
  const stride = segs + 1;
  for (let iy = 0; iy < rings; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * stride + ix;
      idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const geo = track(new T.BufferGeometry());
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  const mat = track(new T.ShaderMaterial({
    name,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uGain: { value: 1.0 },
      uSun: { value: new T.Vector3(0, 0, 1) },
      uLow: { value: new T.Color(colorLow) },
      uHigh: { value: new T.Color(colorHigh) }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vDir;
      void main() {
        vUv = uv;
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uGain;
      uniform vec3 uSun;
      uniform vec3 uLow;
      uniform vec3 uHigh;
      varying vec2 vUv;
      varying vec3 vDir;
      void main() {
        // Visible-band auroral emission (~1e10-1e11 W) is swamped by sunlit cloud tops; Galileo SSI
        // imaged it on the night side (Vasavada et al. 1999, JGR 104, 27133). Fade out across the
        // terminator so no blue/violet curtain sits on the sunlit limb.
        float night = smoothstep(0.12, -0.22, dot(normalize(vDir), normalize(uSun)));
        if (night < 0.002) discard;
        float a = vUv.x * 6.2831853;
        float s = vUv.y;
        float r1 = sin(a * 9.0 + uTime * 0.52);
        float r2 = cos(a * 17.0 - uTime * 0.34 + sin(a * 4.0) * 1.6);
        float r3 = sin(a * 29.0 + uTime * 0.85);
        float curtain = clamp(0.42 + 0.32 * r1 + 0.18 * r2 + 0.12 * r3, 0.0, 1.0);
        // Bright discrete arc + faint glowing veil
        float arc = smoothstep(0.25, 0.85, curtain);
        float vert = smoothstep(0.0, 0.18, s) * pow(1.0 - s, 1.75);
        vec3 col = mix(uLow, uHigh, smoothstep(0.12, 0.78, s));
        float alpha = vert * (0.24 + 0.76 * arc) * 0.68 * uGain * night;
        gl_FragColor = vec4(col * alpha, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const mesh = new T.Mesh(geo, mat);
  mesh.name = name;
  mesh.rotation.z = tilt;
  mesh.renderOrder = 3;
  // uSun arrives in the planet root frame; undo this mesh's own z tilt so the gate is exact.
  const setSun = (rootSun) => mat.uniforms.uSun.value.copy(rootSun).applyAxisAngle(_AUR_Z, -tilt).normalize();
  return { mesh, mat, setSun };
}

// Planetary close-up showstoppers: polar aurorae, Io plasma torus, Saturn hexagon & E-ring,
// Pluto backlit blue haze dome, and Neptune drifting high-altitude methane cirrus wisps.
export function makePlanetExtras({ lean, jupiter, saturn, plutoObj, neptune, uranus, track }) {
  const created = [];
  const addChild = (parent, obj) => { parent.add(obj); created.push(obj); return obj; };

  // 1. Jupiter: polar aurora ovals + whisper-subtle Io plasma torus
  const jupAurN = makeAuroraCrown({ flatten: 0.935, latDeg: 74, height: 0.082, colorLow: '#48c6ff', colorHigh: '#9866ff', tilt: 0.14, south: false, lean, track, name: 'Jupiter aurora N' });
  const jupAurS = makeAuroraCrown({ flatten: 0.935, latDeg: 74, height: 0.082, colorLow: '#48c6ff', colorHigh: '#9866ff', tilt: 0.14, south: true, lean, track, name: 'Jupiter aurora S' });
  addChild(jupiter.root, jupAurN.mesh);
  addChild(jupiter.root, jupAurS.mesh);

  const torusGeo = track(new T.TorusGeometry(1.48, 0.25, 16, lean ? 64 : 112));
  torusGeo.rotateX(Math.PI / 2);
  const torusMat = track(new T.ShaderMaterial({
    name: 'Io plasma torus',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uGain: { value: 0.0 },
      uInner: { value: new T.Color('#ff9d42') }, // warm ionized sulfur
      uOuter: { value: new T.Color('#6b7cff') }  // cool violet-blue oxygen/sulfur
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uGain;
      uniform vec3 uInner;
      uniform vec3 uOuter;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        // Volumetric Gaussian tube falloff (zero hard outer cylinder edge)
        float vol = pow(ndv, 1.85);
        float a = vUv.x * 6.2831853;
        float b = vUv.y * 6.2831853;
        float fil = 0.68 + 0.32 * sin(a * 5.0 - uTime * 0.22 + sin(b * 2.0) * 1.4);
        vec3 col = mix(uOuter, uInner, 0.35 + 0.35 * sin(a * 2.0 - uTime * 0.11));
        float alpha = vol * fil * 0.165 * uGain;
        gl_FragColor = vec4(col * alpha, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const ioTorus = addChild(jupiter.root, new T.Mesh(torusGeo, torusMat));
  ioTorus.name = 'Io plasma torus';
  ioTorus.rotation.z = 0.11; // Jupiter's magnetic equator tilt (~10 deg)
  ioTorus.renderOrder = -1;

  // 2. Saturn: polar aurorae + north-polar standing hexagon vortex + faint Enceladus-fed E-ring
  const satAurN = makeAuroraCrown({ flatten: 0.902, latDeg: 77, height: 0.072, colorLow: '#5ce0d8', colorHigh: '#a46cff', tilt: 0.01, south: false, lean, track, name: 'Saturn aurora N' });
  const satAurS = makeAuroraCrown({ flatten: 0.902, latDeg: 77, height: 0.072, colorLow: '#5ce0d8', colorHigh: '#a46cff', tilt: 0.01, south: true, lean, track, name: 'Saturn aurora S' });
  addChild(saturn.root, satAurN.mesh);
  addChild(saturn.root, satAurS.mesh);

  // North-polar hexagon spherical cap hugging Saturn's oblate sphere (theta = 0..24 deg)
  const hexGeo = track(new T.SphereGeometry(1.0035, lean ? 40 : 64, 14, 0, Math.PI * 2, 0, 0.42));
  hexGeo.scale(1, 0.902, 1);
  const hexMat = track(new T.ShaderMaterial({
    name: 'Saturn north polar hexagon',
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: new T.Vector3(0.9, 0.3, 0.2).normalize() }
    },
    vertexShader: `
      varying vec3 vLocal;
      varying vec3 vN;
      void main() {
        vLocal = position;
        vN = normalize(position * vec3(1.0, 1.0 / 0.902, 1.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSun;
      varying vec3 vLocal;
      varying vec3 vN;
      // Exact signed-distance regular flat-sided hexagon (Inigo Quilez), not a wavy 6-petal flower!
      float sdHex(vec2 p) {
        const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
        p = abs(p);
        p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
        p -= vec2(clamp(p.x, -k.z, k.z), 1.0);
        return length(p) * sign(p.y);
      }
      void main() {
        float c = cos(-uTime * 0.018), s = sin(-uTime * 0.018);
        vec2 p = vec2(c * vLocal.x - s * vLocal.z, s * vLocal.x + c * vLocal.z);
        float r = length(p);
        // Smooth true-flat-sided Cassini hexagon at ~78 deg N (inradius ~ 0.195), softly rounded corners
        float hd = sdHex(p / 0.195) * 0.195 + 0.195;
        float cap = 1.0 - smoothstep(0.21, 0.36, hd);
        if (cap < 0.004) discard;
        // Authentic muted Cassini dusty teal-slate eye & concentric golden-ochre bands
        float eye = exp(-pow(r / 0.046, 2.0));
        float band1 = 0.5 + 0.5 * sin(hd * 82.0);
        float rimJet = exp(-pow((hd - 0.202) / 0.014, 2.0));
        vec3 deepTeal = vec3(0.22, 0.31, 0.30);
        vec3 midSlate = vec3(0.38, 0.43, 0.37);
        vec3 warmGold = vec3(0.68, 0.62, 0.48);
        vec3 col = mix(deepTeal, midSlate, smoothstep(0.05, 0.20, hd) * 0.72 + band1 * 0.18);
        col = mix(col, vec3(0.16, 0.22, 0.23), eye * 0.45);
        col = mix(col, warmGold, smoothstep(0.185, 0.26, hd) * 0.85);
        col = mix(col, vec3(0.56, 0.58, 0.48), rimJet * 0.28);
        float ndl = dot(normalize(vN), normalize(uSun));
        float lit = smoothstep(-0.12, 0.22, ndl) * (0.14 + 1.15 * max(0.0, ndl));
        // Cassini shows the hexagon as a subtle hue/albedo boundary, not an opaque decal.
        float a = cap * (0.30 + 0.12 * rimJet) * smoothstep(-0.18, 0.14, ndl);
        gl_FragColor = vec4(col * (lit + 0.015), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const satHex = addChild(saturn.root, new T.Mesh(hexGeo, hexMat));
  satHex.name = 'Saturn north polar hexagon';
  satHex.renderOrder = 2;

  // Saturn's faint diffuse E ring (peaking at Enceladus orbit r = 2.68)
  const eRingGeo = track(new T.RingGeometry(2.36, 4.18, lean ? 96 : 160, 1));
  eRingGeo.rotateX(-Math.PI / 2);
  const eRingMat = track(new T.ShaderMaterial({
    name: 'Saturn E ring',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: {
      uSun: { value: new T.Vector3(0.9, 0.3, 0.2).normalize() },
      uGain: { value: 0.0 }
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
      uniform float uGain;
      varying vec3 vLocal;
      void main() {
        float r = length(vLocal.xz);
        float peak = exp(-pow((r - 2.68) / (r < 2.68 ? 0.18 : 0.72), 2.0));
        float outer = 1.0 - smoothstep(3.65, 4.18, r);
        // Oblate Saturn shadow cone cutout matching Giant
        vec3 d = normalize(uSun * vec3(1.0, 1.0 / 0.902, 1.0));
        float t = -dot(vLocal, d);
        float edge = length(vLocal + d * max(0.0, t));
        float shadow = smoothstep(0.96, 1.05, edge);
        vec3 col = vec3(0.62, 0.84, 1.0);
        float a = peak * outer * (0.04 + 0.96 * shadow) * 0.18 * uGain;
        gl_FragColor = vec4(col * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const satERing = addChild(saturn.root, new T.Mesh(eRingGeo, eRingMat));
  satERing.name = 'Saturn E ring';
  satERing.renderOrder = -1;

  // 3. Pluto: iconic New Horizons tenuous layered pale-blue atmospheric haze shell
  const plutoHazeGeo = track(new T.SphereGeometry(1.13, 36, 24));
  const plutoHazeMat = track(new T.ShaderMaterial({
    name: 'Pluto blue haze',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
    uniforms: {
      uSun: { value: new T.Vector3(-0.88, 0.20, 0.34).normalize() }
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSun;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float ndv = clamp(dot(-vN, vV), 0.0, 1.0);
        // Solid Pluto limb sits at sin(theta) = 1.0 / 1.13 -> ndv ~ 0.466; peak sharply right at the horizon.
        float rim = pow(clamp(ndv / 0.466, 0.0, 1.0), 3.4);
        float ndl = dot(vN, uSun);
        float fwd = pow(max(0.0, dot(-vV, uSun)), 2.2);
        float lit = 0.24 + 0.62 * smoothstep(-0.35, 0.35, ndl) + 1.10 * fwd;
        vec3 col = vec3(0.48, 0.80, 1.0);
        float a = rim * lit * 0.68;
        gl_FragColor = vec4(col * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const plutoHaze = addChild(plutoObj, new T.Mesh(plutoHazeGeo, plutoHazeMat));
  plutoHaze.name = 'Pluto blue haze';
  plutoHaze.renderOrder = 2;

  // 4. Neptune: delicate drifting high-altitude white-cyan methane cirrus streaks
  const nepWispGeo = track(new T.SphereGeometry(1.006, lean ? 40 : 64, lean ? 28 : 44));
  nepWispGeo.scale(1, 0.983, 1);
  const nepWispMat = track(new T.ShaderMaterial({
    name: 'Neptune methane wisps',
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: new T.Vector3(0.9, 0.22, 0.28).normalize() }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      void main() {
        vUv = uv;
        vN = normalize(position * vec3(1.0, 1.0 / 0.983, 1.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSun;
      varying vec2 vUv;
      varying vec3 vN;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main() {
        float lat = (vUv.y - 0.5) * 2.0;
        float belt = exp(-pow((abs(lat) - 0.34) / 0.16, 2.0)) + 0.55 * exp(-pow((lat + 0.62) / 0.12, 2.0));
        vec2 p = vec2(vUv.x * 13.0 - uTime * 0.010 * (1.0 - 0.3 * abs(lat)), vUv.y * 58.0);
        float n = noise(p) * 0.55 + noise(p * 2.7 + vec2(4.1, 1.7)) * 0.30 + noise(p * 5.9 + vec2(1.3, 6.4)) * 0.15;
        float patchMask = smoothstep(0.38, 0.72, noise(vec2(vUv.x * 4.5 - uTime * 0.005, vUv.y * 10.0)));
        float streak = smoothstep(0.68, 0.90, n) * patchMask * belt;
        float ndl = dot(normalize(vN), normalize(uSun));
        float lit = smoothstep(-0.10, 0.25, ndl) * (0.25 + 0.95 * max(0.0, ndl));
        float a = streak * 0.26 * smoothstep(-0.14, 0.18, ndl);
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.84, 0.95, 1.0) * lit, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const nepWisp = addChild(neptune.root, new T.Mesh(nepWispGeo, nepWispMat));
  nepWisp.name = 'Neptune methane wisps';
  nepWisp.renderOrder = 2;

  // 5. Uranus: subtle pale methane polar hood + delicate faint northern/southern aurora whisper
  const uraHoodGeo = track(new T.SphereGeometry(1.005, lean ? 36 : 56, lean ? 24 : 36));
  uraHoodGeo.scale(1, 0.977, 1);
  const uraHoodMat = track(new T.ShaderMaterial({
    name: 'Uranus polar hood',
    transparent: true, depthWrite: false,
    uniforms: { uSun: { value: new T.Vector3(-0.9, 0.2, 0.2).normalize() } },
    vertexShader: `
      varying vec3 vN;
      void main() {
        vN = normalize(position * vec3(1.0, 1.0 / 0.977, 1.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSun;
      varying vec3 vN;
      void main() {
        float hood = smoothstep(0.72, 0.98, abs(vN.y));
        float band = 0.06 * sin(vN.y * 28.0);
        float ndl = dot(normalize(vN), normalize(uSun));
        float a = (hood * 0.22 + max(0.0, band)) * smoothstep(-0.10, 0.30, ndl);
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.84, 0.97, 0.98) * (0.4 + 0.8 * max(0.0, ndl)), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const uraHood = addChild(uranus.root, new T.Mesh(uraHoodGeo, uraHoodMat));
  uraHood.name = 'Uranus polar hood';
  uraHood.renderOrder = 2;

  return {
    update(time, isFree, camera, ioMesh) {
      // Night-side only now; overall gain trimmed so the ovals read as a faint glow, not neon.
      const aurGain = isFree ? 0.70 : 0.32;
      jupAurN.setSun(jupiter.uniforms.sun.value);
      jupAurS.setSun(jupiter.uniforms.sun.value);
      satAurN.setSun(saturn.uniforms.sun.value);
      satAurS.setSun(saturn.uniforms.sun.value);
      jupAurN.mat.uniforms.uTime.value = time;
      jupAurS.mat.uniforms.uTime.value = time + 2.1;
      jupAurN.mat.uniforms.uGain.value = aurGain;
      jupAurS.mat.uniforms.uGain.value = aurGain;
      satAurN.mat.uniforms.uTime.value = time * 0.9;
      satAurS.mat.uniforms.uTime.value = time * 0.9 + 1.7;
      satAurN.mat.uniforms.uGain.value = aurGain;
      satAurS.mat.uniforms.uGain.value = aurGain;

      satHex.material.uniforms.uTime.value = time;
      satHex.material.uniforms.uSun.value.copy(saturn.uniforms.sun.value);
      satERing.material.uniforms.uSun.value.copy(saturn.uniforms.sun.value);
      satERing.material.uniforms.uGain.value = isFree ? 1.0 : 0.22;

      nepWispMat.uniforms.uTime.value = time;
      nepWispMat.uniforms.uSun.value.copy(neptune.uniforms.sun.value);
      uraHoodMat.uniforms.uSun.value.copy(uranus.uniforms.sun.value);

      if (isFree && camera && jupiter.root.visible) {
        const dJup = camera.position.distanceTo(jupiter.root.position);
        let dIo = 999;
        if (ioMesh) { ioMesh.getWorldPosition(_WP); dIo = camera.position.distanceTo(_WP); }
        const g = smooth(260, 110, dJup) * smooth(1.6, 5.8, dIo);
        torusMat.uniforms.uTime.value = time;
        torusMat.uniforms.uGain.value = clamp(g, 0, 1);
        ioTorus.visible = g > 0.01;
      } else {
        ioTorus.visible = false;
      }
      void _Q;
    },
    dispose() {
      for (const o of created) o.removeFromParent();
    }
  };
}

// Comet 67P/Churyumov-Gerasimenko (bilobed "rubber duck") and Comet 1P/Halley (elongated Giotto dark
// nucleus + sunward outgassing jets): glowing coma, straight pale-blue ion tail strictly away from
// the Sun, curved golden dust tail, and streaming sunlit ice-grain particles (0 KB extra download).
export function makeComet67P({ pos, sunPos, scale = 0.72, variant = '67p', lean, track, makeRockGeo }) {
  const isHalley = variant === 'halley';
  const root = new T.Group();
  root.name = isHalley ? 'Comet 1P/Halley' : 'Comet 67P/Churyumov-Gerasimenko';
  root.position.copy(pos);
  root.scale.setScalar(scale);

  const nucGroup = new T.Group();
  const lobeBigGeo = track(makeRockGeo ? makeRockGeo(lean ? 2 : 3, isHalley ? 1986 : 6701, 6) : new T.IcosahedronGeometry(0.62, 2));
  const lobeSmallGeo = track(makeRockGeo ? makeRockGeo(lean ? 2 : 3, isHalley ? 2061 : 6702, 5) : new T.IcosahedronGeometry(0.42, 2));
  const antiSun = new T.Vector3().subVectors(pos, sunPos).normalize();
  const sunDir = antiSun.clone().negate();
  const nucMat = track(new T.ShaderMaterial({
    name: isHalley ? 'Comet Halley nucleus' : 'Comet 67P nucleus',
    uniforms: {
      uSun: { value: sunDir.clone() },
      // Charcoal-dark, slightly red-sloped regolith: Halley geometric albedo < 0.04 (Keller et al.
      // 1986, Nature 321, 320), 67P 0.065 at 649 nm (Fornasier et al. 2015, A&A 583, A30).
      uBase: { value: new T.Color(isHalley ? '#1f1c1a' : '#3a3430') },
      // Close-up exposure for the nucleus (a flyby camera exposes for it, as Giotto HMC did), so
      // the sunlit relief still reads although the surface itself stays charcoal-dark.
      uExpo: { value: isHalley ? 2.6 : 1.25 }
    },
    vertexShader: `
      varying vec3 vN; varying vec3 vP; varying vec3 vL;
      void main() {
        vL = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vP = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSun;
      uniform vec3 uBase;
      uniform float uExpo;
      varying vec3 vN; varying vec3 vP; varying vec3 vL;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(cameraPosition - vP);
        float ndl = dot(n, uSun);
        float lit = smoothstep(-0.12, 0.18, ndl) * (0.14 + 1.55 * max(0.0, ndl));
        float gr = 0.70 + 0.60 * hash(floor(vL * 44.0));
        vec3 rock = uBase * gr;
        // Faint sunlit limb from near-nucleus dust (neutral-warm, not a glossy cyan sheen)
        float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.8) * smoothstep(-0.1, 0.4, ndl);
        vec3 col = rock * (lit * uExpo + 0.04) + vec3(0.80, 0.76, 0.70) * rim * 0.12;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  if (isHalley) {
    // Elongated charcoal-black potato nucleus (~15 x 8 km, inspired by ESA Giotto 1986 imagery)
    const body = new T.Mesh(lobeBigGeo, nucMat);
    body.scale.set(0.98, 0.46, 0.54);
    body.position.set(0.14, 0.0, 0.0);
    const bulge = new T.Mesh(lobeSmallGeo, nucMat);
    bulge.scale.set(0.62, 0.42, 0.46);
    bulge.position.set(-0.56, 0.10, 0.06);
    nucGroup.add(body, bulge);
  } else {
    // Bilobed nucleus (larger body lobe + smaller head lobe joined by narrow neck)
    const lobeBig = new T.Mesh(lobeBigGeo, nucMat);
    lobeBig.scale.set(0.68, 0.48, 0.54);
    lobeBig.position.set(-0.34, -0.06, 0);
    const lobeSmall = new T.Mesh(lobeSmallGeo, nucMat);
    lobeSmall.scale.set(0.48, 0.38, 0.42);
    lobeSmall.position.set(0.38, 0.16, 0.06);
    const neck = new T.Mesh(lobeSmallGeo, nucMat);
    neck.scale.set(0.28, 0.22, 0.24);
    neck.position.set(0.04, 0.05, 0.02);
    nucGroup.add(lobeBig, lobeSmall, neck);
  }
  root.add(nucGroup);

  // Soft glowing spherical coma (Halley leans cyan-teal from CN/C2 gas with brighter core)
  const comaGeo = track(new T.SphereGeometry(isHalley ? 3.8 : 2.8, 32, 22));
  const comaMat = track(new T.ShaderMaterial({
    name: isHalley ? 'Comet Halley coma' : 'Comet 67P coma',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
    uniforms: {
      uTime: { value: 0 },
      uOuter: { value: new T.Color(isHalley ? '#48dcd2' : '#57b8ff') },
      uGain: { value: isHalley ? 0.56 : 0.46 }
    },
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
      uniform float uTime; uniform vec3 uOuter; uniform float uGain;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float ndv = clamp(dot(-vN, vV), 0.0, 1.0);
        float pulse = 0.92 + 0.08 * sin(uTime * 0.9);
        float a = pow(ndv, 3.1) * uGain * pulse;
        vec3 col = mix(uOuter, vec3(0.92, 0.98, 1.0), pow(ndv, 1.9));
        gl_FragColor = vec4(col * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const coma = new T.Mesh(comaGeo, comaMat);
  coma.renderOrder = 3;
  root.add(coma);

  // Tail frame oriented strictly along anti-solar vector (+Y = away from Sun!)
  const tailFrame = new T.Group();
  tailFrame.quaternion.setFromUnitVectors(_UP, antiSun);
  root.add(tailFrame);

  const tailVert = `
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
      vV = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const makeTailMat = (name, colA, colB, speed, gain, streakFreq) => track(new T.ShaderMaterial({
    name, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uSpeed: { value: speed }, uGain: { value: gain }, uFreq: { value: streakFreq },
      uColA: { value: new T.Color(colA) }, uColB: { value: new T.Color(colB) }
    },
    vertexShader: tailVert,
    fragmentShader: `
      uniform float uTime; uniform float uSpeed; uniform float uGain; uniform float uFreq;
      uniform vec3 uColA; uniform vec3 uColB;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float s = vUv.y;
        float a = vUv.x * 6.2831853;
        float str = 0.62 + 0.38 * sin(a * uFreq + sin(s * 6.0 - uTime * uSpeed) * 0.9);
        float flow = 0.78 + 0.22 * cos(s * 11.0 - uTime * uSpeed * 2.4);
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float edge = pow(ndv, 1.15);
        float axial = smoothstep(0.0, 0.06, s) * pow(1.0 - s, 1.75);
        vec3 col = mix(uColA, uColB, smoothstep(0.0, 0.65, s));
        float al = axial * edge * str * flow * uGain;
        gl_FragColor = vec4(col * al, al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));

  // 1. Straight pale-blue ion (plasma) tail
  const ionLen = isHalley ? 84.0 : 58.0;
  const ionGeo = track(new T.CylinderGeometry(isHalley ? 4.4 : 3.2, isHalley ? 0.80 : 0.65, ionLen, lean ? 14 : 22, 10, true));
  ionGeo.translate(0, ionLen * 0.5, 0);
  const ionMat = makeTailMat(isHalley ? 'Halley ion tail' : 'Comet ion tail', isHalley ? '#9cf2ff' : '#92e6ff', isHalley ? '#2c78ff' : '#3680ff', 2.4, isHalley ? 0.48 : 0.44, 7.0);
  const ionTail = new T.Mesh(ionGeo, ionMat);
  ionTail.renderOrder = 2;
  tailFrame.add(ionTail);

  // 2. Wide gracefully curved warm golden-cream dust tail (clearly forked from straight ion tail)
  const dustLen = isHalley ? 66.0 : 46.0;
  const dustGeo = track(makeCurvedJetGeo(lean ? 14 : 22, lean ? 14 : 20, dustLen, isHalley ? 34.0 : 24.0, isHalley ? 1.05 : 0.90, isHalley ? 9.8 : 7.0));
  const dustMat = makeTailMat(isHalley ? 'Halley dust tail' : 'Comet dust tail', isHalley ? '#ffebc0' : '#ffe6b8', isHalley ? '#f2a44c' : '#eca04e', 0.85, isHalley ? 0.58 : 0.52, 4.0);
  const dustTail = new T.Mesh(dustGeo, dustMat);
  dustTail.rotation.y = isHalley ? Math.PI * 0.44 : Math.PI * 0.42;
  dustTail.renderOrder = 1;
  tailFrame.add(dustTail);

  // Halley bonus: 3 bright sunward-facing active dust/gas jets erupting from the dark dayside (like Giotto 1986)
  const jetMats = [];
  if (isHalley) {
    const sunJets = [
      { pos: [0.32, 0.14, -0.36], dir: [0.18, 0.36, -0.91], h: 3.6, r: 1.05 },
      { pos: [-0.26, -0.06, -0.38], dir: [-0.22, -0.22, -0.95], h: 3.1, r: 0.90 },
      { pos: [0.04, 0.24, -0.32], dir: [-0.06, 0.58, -0.81], h: 2.6, r: 0.74 }
    ];
    for (let i = 0; i < sunJets.length; i++) {
      const sj = sunJets[i];
      const jg = track(new T.CylinderGeometry(sj.r, 0.10, sj.h, 12, 4, true));
      jg.translate(0, sj.h * 0.5, 0);
      const jm = makeTailMat(`Halley sunward jet ${i}`, '#fff8ea', '#8eeaff', 1.6 + i * 0.3, 0.85, 3.0);
      jetMats.push(jm);
      const jmesh = new T.Mesh(jg, jm);
      jmesh.position.set(sj.pos[0], sj.pos[1], sj.pos[2]);
      const dVec = new T.Vector3(sj.dir[0], sj.dir[1], sj.dir[2]).normalize();
      jmesh.quaternion.setFromUnitVectors(_UP, dVec);
      jmesh.renderOrder = 4;
      root.add(jmesh);
    }
  }

  // 3. Sparkling sunlit ice/dust grains streaming into the tail
  const count = lean ? (isHalley ? 60 : 48) : (isHalley ? 150 : 115);
  const rnd = makeSeededRand(isHalley ? 1986 : 6799);
  const pArr = new Float32Array(count * 3);
  const sArr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    sArr[i * 3] = rnd() * Math.PI * 2;
    sArr[i * 3 + 1] = rnd();
    sArr[i * 3 + 2] = 0.55 + rnd() * 0.9;
  }
  const pg = track(new T.BufferGeometry());
  pg.setAttribute('position', new T.BufferAttribute(pArr, 3));
  pg.setAttribute('aSeed', new T.BufferAttribute(sArr, 3));
  const pm = track(new T.ShaderMaterial({
    name: 'Comet dust grains',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute vec3 aSeed; uniform float uTime; varying float vL;
      void main() {
        float s = fract(aSeed.y + uTime * 0.14 * aSeed.z);
        vL = s;
        float r = (0.35 + s * 4.4) * (0.4 + 0.8 * fract(aSeed.x * 4.1));
        float y = 0.4 + s * 48.0;
        float bend = pow(s, 2.0) * 8.5 * step(0.45, fract(aSeed.z * 3.7));
        vec3 p = vec3(cos(aSeed.x) * r + bend, y, sin(aSeed.x) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(24.0 / max(0.5, -mv.z), 1.1, 4.8);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vL;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float a = exp(-r2 * 4.6) * smoothstep(0.0, 0.08, vL) * pow(1.0 - vL, 1.5) * 0.52;
        gl_FragColor = vec4(vec3(0.86, 0.94, 1.0) * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const pts = new T.Points(pg, pm);
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  tailFrame.add(pts);

  return {
    root,
    update(time, isFree) {
      root.visible = !!isFree;
      if (!isFree) return;
      nucGroup.rotation.y = time * 0.085;
      nucGroup.rotation.x = Math.sin(time * 0.04) * 0.18;
      comaMat.uniforms.uTime.value = time;
      ionMat.uniforms.uTime.value = time;
      dustMat.uniforms.uTime.value = time;
      for (const jm of jetMats) jm.uniforms.uTime.value = time;
      pm.uniforms.uTime.value = time;
    },
    dispose() { root.removeFromParent(); }
  };
}

