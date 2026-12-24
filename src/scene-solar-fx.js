// Animated Solar System close-up atmosphere, aurora, plume, torus, and E-ring effects.
// All geometry and materials are lightweight, GPU-animated, and registered via track()
// so integrated GPUs and mobile devices stay smooth and disposal leaks nothing.

import * as T from 'three';
import { clamp, smooth } from '/saltkit/engine/math.js';
import { LOCAL_SUN_GLSL, MOON_SHADOW_GLSL, SUN_POS, SUN_RADIUS } from './solar-light.js';
import { FROM, drawn } from './proof-sources.js';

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
  const uSun = { value: new T.Vector3(1, 0, 0) };
  const uSunVisibility = { value: 1 };
  // The host supplies the uneclipsed fraction of sunlight. Test each vertex
  // separately against its moon so a high plume can emerge from the dark.
  const sunlight = `
    uniform vec3 uSun;
    uniform float uSunVisibility;
    varying float vLight;
    float directLight(vec3 p) {
      vec3 sun = normalize(uSun * mat3(modelMatrix));
      float t = min(dot(p, sun), 0.);
      return uSunVisibility * smoothstep(.994, 1.012, dot(p, p) - t * t);
    }
  `;

  if (moonId === 'io') {
    // Gazetteer centres projected onto the Io mosaic. The activity is illustrative.
    const vents = [
      { name: 'Pele',       u: 0.79089, v: 0.60394, h: 0.17, sp: 0.285, speed: 0.42, phase: 0.0, core: '#ff9638', canopy: '#9cc8ff', gain: 1.05 },
      { name: 'Tvashtar',   u: 0.15686, v: 0.15133, h: 0.20, sp: 0.305, speed: 0.36, phase: 1.9, core: '#ffaa44', canopy: '#b0dcff', gain: 1.15 },
      { name: 'Prometheus', u: 0.07239, v: 0.50844, h: 0.08, sp: 0.150, speed: 0.48, phase: 3.4, core: '#ff8a2a', canopy: '#d8e4ff', gain: 0.85 },
      { name: 'Pillan',     u: 0.82431, v: 0.56856, h: 0.09, sp: 0.160, speed: 0.39, phase: 4.8, core: '#ff7a28', canopy: '#b8d0ff', gain: 0.88 }
    ];
    const shellVert = `
      ${sunlight}
      attribute vec4 aFlow;
      attribute vec3 aCore;
      attribute vec3 aCanopy;
      varying vec3 vFlow;
      varying vec3 vCore;
      varying vec3 vCanopy;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vFlow = aFlow.xyz;
        vCore = aCore;
        vCanopy = aCanopy;
        vec3 p = (instanceMatrix * vec4(position, 1.)).xyz;
        // The narrow inner spray disperses before it reaches the canopy.
        vLight = directLight(p) * (1. - aFlow.w * smoothstep(.04, .69, uv.y));
        vec4 wp = modelMatrix * vec4(p, 1.);
        mat3 frame = mat3(instanceMatrix);
        vec3 scale2 = vec3(dot(frame[0], frame[0]), dot(frame[1], frame[1]), dot(frame[2], frame[2]));
        vN = normalize(mat3(modelMatrix) * frame * (normal / scale2));
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;
    const shellFrag = `
      varying float vLight;
      uniform float uTime;
      varying vec3 vFlow;
      varying vec3 vCore;
      varying vec3 vCanopy;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float s = vUv.y;
        float a = vUv.x * 6.2831853;
        float flow = s * 5.2 - uTime * vFlow.x * 3.1 + vFlow.y;
        float wisps = 0.78 + 0.22 * sin(a * 7.0 + sin(flow * 0.8) * 1.4) * cos(flow * 1.7 + a * 3.0);
        float pulse = 0.84 + 0.16 * sin(uTime * 1.15 + vFlow.y);
        float stalk = exp(-s * 4.6);
        float canopy = smoothstep(0.04, 0.28, s) * (1.0 - smoothstep(0.68, 1.0, s));
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float feather = .32 + .24 * (1. - wisps);
        float edge = (.90 - .58 * ndv * ndv) * smoothstep(.015, feather, ndv);
        float baseFade = smoothstep(0.0, 0.05, s);
        vec3 col = mix(vCore, vCanopy, smoothstep(0.10, 0.48, s));
        float alpha = (stalk * .55 + canopy * .42 * wisps) * edge * baseFade * pulse * vFlow.z * vLight;
        gl_FragColor = vec4(col * alpha, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
    const ptVert = `
      ${sunlight}
      attribute vec4 aOrientation;
      attribute vec4 aPath;
      attribute vec3 aCore;
      attribute vec3 aCanopy;
      uniform float uTime;
      varying float vLife;
      varying float vGain;
      varying vec3 vCore;
      varying vec3 vCanopy;
      void main() {
        vec3 aSeed = position;
        vGain = aPath.w;
        vCore = aCore;
        vCanopy = aCanopy;
        float s = fract(aSeed.y + uTime * aPath.z * aSeed.z * 0.45);
        vLife = s;
        float r = (0.04 + pow(s, 1.32)) * aPath.y * (0.78 + 0.38 * fract(aSeed.x * 3.17));
        float rise = sin(min(1.0, s * 1.18) * 1.5707963);
        float fall = s > 0.56 ? pow((s - 0.56) / 0.44, 1.85) * 0.52 : 0.0;
        float y = max(0.0, rise - fall) * aPath.x * (0.88 + 0.24 * fract(aSeed.z * 7.3));
        vec3 p = vec3(cos(aSeed.x) * r, y + .992, sin(aSeed.x) * r);
        vec3 axis = aOrientation.xyz;
        p += 2. * cross(axis, cross(axis, p) + aOrientation.w * p);
        vLight = directLight(p);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(0.25, -mv.z);
        gl_PointSize = clamp((6. + 5. * s) / dist, 1., 2.8);
        gl_Position = projectionMatrix * mv;
      }
    `;
    const ptFrag = `
      varying float vLight;
      varying vec3 vCore;
      varying vec3 vCanopy;
      varying float vGain;
      varying float vLife;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float glow = exp(-r2 * 4.2);
        float fade = smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.72, 1.0, vLife));
        vec3 col = mix(vCore, vCanopy, smoothstep(0.08, 0.44, vLife));
        float a = glow * fade * .19 * vGain * vLight;
        gl_FragColor = vec4(col * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
    // Each vent has its own pose and colours. Instance attributes leave
    // the uniform budget independent of the number of active vents.
    const shells = track(new T.ShaderMaterial({
      name: 'Io plume canopies',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
      uniforms: { uSun, uSunVisibility, uTime: { value: 0 } },
      vertexShader: shellVert, fragmentShader: shellFrag
    }));
    timeUniforms.push(shells.uniforms.uTime);
    const canopy = (geo, name) => {
      geo.setAttribute('aFlow', new T.InstancedBufferAttribute(new Float32Array(vents.length * 4), 4));
      geo.setAttribute('aCore', new T.InstancedBufferAttribute(new Float32Array(vents.length * 3), 3));
      geo.setAttribute('aCanopy', new T.InstancedBufferAttribute(new Float32Array(vents.length * 3), 3));
      const mesh = track(new T.InstancedMesh(track(geo), shells, vents.length));
      mesh.name = name;
      mesh.renderOrder = 4;
      return mesh;
    };
    const outer = canopy(makeUmbrellaGeo(lean ? 14 : 22, lean ? 18 : 28, 1, 1, .48, .06), 'Io outer plumes');
    const inner = canopy(makeUmbrellaGeo(lean ? 10 : 16, lean ? 14 : 20, 1, 1, .22, .04), 'Io inner plumes');

    // Incandescent lava remains visible during an eclipse.
    const ventGeo = track(new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2));
    const ventMat = track(new T.ShaderMaterial({
      name: 'Io vents',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
      uniforms: { uColor: { value: new T.Color('#ff9d2e') } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2. - 1.;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float r2 = dot(vUv, vUv);
          if (r2 > 1.) discard;
          float a = exp(-r2 * 5.8) * .85;
          gl_FragColor = vec4(mix(uColor, vec3(1., .92, .68), exp(-r2 * 14.)) * a, a);
        }
      `
    }));
    const lava = track(new T.InstancedMesh(ventGeo, ventMat, vents.length));
    lava.renderOrder = 3;

    // Retain every ballistic trajectory and its original seed order. The
    // position attribute holds the initial angle, age and speed multiplier.
    const rnd = makeSeededRand(40410);
    const perVent = lean ? 26 : 56;
    const count = perVent * vents.length;
    const seeds = new T.BufferAttribute(new Float32Array(count * 3), 3);
    const orientations = new T.BufferAttribute(new Float32Array(count * 4), 4);
    const paths = new T.BufferAttribute(new Float32Array(count * 4), 4);
    const cores = new T.BufferAttribute(new Float32Array(count * 3), 3);
    const colours = new T.BufferAttribute(new Float32Array(count * 3), 3);
    const pose = new T.Object3D();
    let bound = 0;
    for (let i = 0; i < vents.length; i++) {
      const v = vents[i];
      const nrm = uvToSphereNormal(v.u, v.v);
      const core = new T.Color(v.core);
      const col = new T.Color(v.canopy);
      pose.position.copy(nrm).multiplyScalar(.992);
      pose.quaternion.setFromUnitVectors(_UP, nrm);
      for (const mesh of [outer, inner]) {
        const radius = v.sp * (mesh === outer ? 1 : .56);
        pose.scale.set(radius, v.h * (mesh === outer ? 1 : .84), radius);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
        const attrs = mesh.geometry.attributes;
        attrs.aFlow.setXYZW(i, v.speed, v.phase, v.gain, mesh === inner ? 1 : 0);
        attrs.aCore.setXYZ(i, core.r, core.g, core.b);
        attrs.aCanopy.setXYZ(i, col.r, col.g, col.b);
      }
      pose.position.addScaledVector(nrm, .011);
      pose.scale.setScalar(v.sp * .14);
      pose.updateMatrix();
      lava.setMatrixAt(i, pose.matrix);
      const q = pose.quaternion;
      for (let j = i * perVent; j < (i + 1) * perVent; j++) {
        seeds.setXYZ(j, rnd() * Math.PI * 2, rnd(), .75 + rnd() * .55);
        orientations.setXYZW(j, q.x, q.y, q.z, q.w);
        paths.setXYZW(j, v.h, v.sp, v.speed, v.gain);
        cores.setXYZ(j, core.r, core.g, core.b);
        colours.setXYZ(j, col.r, col.g, col.b);
      }
      bound = Math.max(bound, Math.hypot(.992 + v.h * 1.12, v.sp * 1.21));
    }
    for (const mesh of [lava, outer, inner]) mesh.computeBoundingSphere();
    const pg = track(new T.BufferGeometry());
    pg.setAttribute('position', seeds);
    pg.setAttribute('aOrientation', orientations);
    pg.setAttribute('aPath', paths);
    pg.setAttribute('aCore', cores);
    pg.setAttribute('aCanopy', colours);
    pg.boundingSphere = new T.Sphere(new T.Vector3(), bound);
    const pm = track(new T.ShaderMaterial({
      name: 'Io ejecta',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uSun, uSunVisibility, uTime: { value: 0 } },
      vertexShader: ptVert, fragmentShader: ptFrag
    }));
    timeUniforms.push(pm.uniforms.uTime);
    const pts = new T.Points(pg, pm);
    pts.renderOrder = 5;
    group.add(lava, outer, inner, pts);
  } else if (moonId === 'enceladus' || moonId === 'europa') {
    // Overlapping fans model the ice curtains seen above the south pole.
    // Europa's candidate plume is intermittent and remains unconfirmed.
    const isEnc = moonId === 'enceladus';
    const jetCount = isEnc ? (lean ? 4 : 6) : 1;
    const rnd = makeSeededRand(isEnc ? 77101 : 55209);
    // Porco et al. (2014), Table 2. Latitude and west longitude in degrees
    // for sources 90, 21, 34, 74, 02 and 49 on the four tiger stripes.
    const sources = [
      [-74.56, 153.20], [-76.17, 183.83], [-84.42, 17.36],
      [-80.49, 283.19], [-75.93, 57.43], [-77.64, 228.12]
    ];
    const geo = track(new T.CylinderGeometry(1, .075, 1, lean ? 10 : 14, 5, true).translate(0, .5, 0));
    const flow = new Float32Array(jetCount * 3);
    geo.setAttribute('aFlow', new T.InstancedBufferAttribute(flow, 3));
    const mat = track(new T.ShaderMaterial({
      name: `${moonId} ice curtains`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
      uniforms: {
        uSun, uSunVisibility, uTime: { value: 0 },
        uContinuous: { value: isEnc ? 1 : 0 }, uColor: { value: new T.Color('#dce5ef') }
      },
      vertexShader: `
        ${sunlight}
        attribute vec3 aFlow;
        varying vec3 vFlow;
        varying vec2 vShape;
        void main() {
          vec3 p = (instanceMatrix * vec4(position, 1.)).xyz;
          vec4 wp = modelMatrix * vec4(p, 1.);
          mat3 frame = mat3(instanceMatrix);
          vec3 scale2 = vec3(dot(frame[0], frame[0]), dot(frame[1], frame[1]), dot(frame[2], frame[2]));
          vec3 n = normalize(mat3(modelMatrix) * frame * (normal / scale2));
          vec3 eye = normalize(cameraPosition - wp.xyz);
          float backlight = max(0., -dot(eye, uSun));
          vLight = directLight(p) * (.54 + .46 * backlight * backlight);
          vFlow = aFlow;
          vShape = vec2(uv.y, dot(n, eye));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uContinuous;
        uniform vec3 uColor;
        varying float vLight;
        varying vec3 vFlow;
        varying vec2 vShape;
        void main() {
          float s = vShape.x;
          float pulse = .5 + .5 * sin(uTime * .17 + vFlow.y);
          float activity = mix(smoothstep(.72, .98, pulse), .88 + .12 * pulse, uContinuous);
          float ripple = .92 + .08 * sin(s * 6. - uTime * vFlow.x + vFlow.y);
          float axial = smoothstep(.0, .06, s) * (1. - s) * (1. - s);
          float alpha = vShape.y * vShape.y * axial * vLight * vFlow.z * activity * ripple;
          gl_FragColor = vec4(uColor * alpha, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    timeUniforms.push(mat.uniforms.uTime);
    const jets = track(new T.InstancedMesh(geo, mat, jetCount));
    const jet = new T.Object3D();
    for (let i = 0; i < jetCount; i++) {
      const [lat, west] = sources[i];
      const nrm = isEnc ? uvToSphereNormal(1 - west / 360, .5 - lat / 180) : uvToSphereNormal(.03, .91);
      const h = isEnc ? .62 + rnd() * .37 : .18;
      const top = isEnc ? .16 + rnd() * .13 : .07;
      jet.position.copy(nrm).multiplyScalar(.993);
      const tilt = nrm.add(new T.Vector3((rnd() - .5) * .32, -.18, (rnd() - .5) * .32)).normalize();
      jet.quaternion.setFromUnitVectors(_UP, tilt);
      jet.scale.set(top, h, top * .72);
      jet.updateMatrix();
      jets.setMatrixAt(i, jet.matrix);
      flow[i * 3] = 1.15 + rnd() * .75;
      flow[i * 3 + 1] = rnd() * Math.PI * 2;
      flow[i * 3 + 2] = isEnc ? .34 + rnd() * .18 : .23;
    }
    jets.computeBoundingSphere();
    jets.renderOrder = 4;
    group.add(jets);

    if (isEnc) {
      // The diffuse spray loses speed as it rises out of the fractures.
      const count = lean ? 30 : 70;
      const seed = new Float32Array(count * 3);
      const origin = new T.BufferAttribute(new Float32Array(count * 3), 3);
      for (let i = 0; i < count; i++) {
        jets.getMatrixAt(i % jetCount, jet.matrix);
        origin.setXYZ(i, jet.matrix.elements[12], jet.matrix.elements[13], jet.matrix.elements[14]);
        seed[i * 3] = rnd() * Math.PI * 2;
        seed[i * 3 + 1] = rnd();
        seed[i * 3 + 2] = .65 + rnd() * .75;
      }
      const pg = track(new T.BufferGeometry());
      pg.setAttribute('position', origin);
      pg.setAttribute('aSeed', new T.BufferAttribute(seed, 3));
      pg.boundingSphere = new T.Sphere(new T.Vector3(0, -1.5, 0), 1.3);
      const pm = track(new T.ShaderMaterial({
        name: 'Enceladus ice spray',
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: { uSun, uSunVisibility, uTime: { value: 0 }, uColor: mat.uniforms.uColor },
        vertexShader: `
          ${sunlight}
          attribute vec3 aSeed;
          uniform float uTime;
          varying float vLife;
          void main() {
            float s = fract(aSeed.y + uTime * .34 * aSeed.z);
            vLife = s;
            float ang = aSeed.x + s * .13;
            float r = .012 + s * .29 * (.45 + .85 * fract(aSeed.x * 5.13));
            float h = s * (1.34 - .34 * s) * (.59 + .47 * fract(aSeed.z * 3.71));
            vec3 p = position * (1. + h) + vec3(cos(ang) * r, 0., sin(ang) * r);
            vLight = directLight(p);
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_PointSize = clamp((8. - 3. * s) / max(.25, -mv.z), 1., 2.3);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          varying float vLight;
          varying float vLife;
          void main() {
            vec2 q = gl_PointCoord * 2. - 1.;
            float r2 = dot(q, q);
            float a = exp(-r2 * 4.8) * smoothstep(0., .1, vLife) * (1. - vLife) * .16 * vLight;
            gl_FragColor = vec4(uColor * a, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
      }));
      timeUniforms.push(pm.uniforms.uTime);
      const pts = new T.Points(pg, pm);
      pts.renderOrder = 5;
      group.add(pts);
    }
  } else if (moonId === 'triton') {
    // Voyager recorded two dark columns bending west above the polar cap.
    // Triton's mosaic is centred on zero longitude with east to the right.
    const geysers = [
      { name: 'Hili', lat: -57, east: 35, h: .018, bend: .08 },
      { name: 'Mahilani', lat: -50.5, east: -.5, h: .018, bend: .11 }
    ];
    const mat = track(new T.ShaderMaterial({
      name: 'Triton dark plumes',
      transparent: true, depthWrite: false, blending: T.NormalBlending, side: T.DoubleSide, forceSinglePass: true,
      uniforms: { uSun, uSunVisibility, uTime: { value: 0 }, uColor: { value: new T.Color('#45434a') } },
      vertexShader: `
        ${sunlight}
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vLight = directLight(position + vec3(0., .994, 0.));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying float vLight;
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float s = vUv.y;
          float wisp = 0.62 + 0.38 * sin(s * 12.0 - uTime * 2.2 + vUv.x * 6.28318);
          float a = smoothstep(0.0, 0.12, s) * (1. - s) * wisp * .34 * vLight;
          gl_FragColor = vec4(uColor, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    timeUniforms.push(mat.uniforms.uTime);
    for (const g of geysers) {
      const u = .5 + g.east / 360;
      const nrm = uvToSphereNormal(u, .5 - g.lat / 180);
      const west = new T.Vector3(-Math.sin(u * Math.PI * 2), 0, -Math.cos(u * Math.PI * 2));
      const north = new T.Vector3().crossVectors(west, nrm);
      const geo = track(makeCurvedJetGeo(lean ? 10 : 16, 10, g.h, g.bend, 0.0025, 0.016));
      const mesh = new T.Mesh(geo, mat);
      mesh.name = g.name;
      mesh.position.copy(nrm).multiplyScalar(0.994);
      mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(west, nrm, north));
      mesh.renderOrder = 4;
      group.add(mesh);
    }
  } else {
    return null;
  }

  return {
    group,
    update(time) {
      const host = group.parent?.material?.uniforms;
      if (host?.uSun) uSun.value = host.uSun.value;
      uSunVisibility.value = host?.uSunVisibility?.value ?? 1;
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
        // Suppress the faint visible emission over sunlit clouds.
        float night = 1. - smoothstep(-.22, .12, dot(normalize(vDir), normalize(uSun)));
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

// The ice giants keep their clouds in the surface material.
export function makePlanetExtras({ lean, jupiter, saturn, plutoObj, sunPosition = null, track }) {
  const created = [];
  // None of these was measured. The caption of a saved picture says so.
  const addChild = (parent, obj, illustrated, from) => { obj.userData.shows = { illustrated, proof: drawn('the ' + illustrated, from) }; parent.add(obj); created.push(obj); return obj; };

  // 1. Jupiter: polar aurora ovals + whisper-subtle Io plasma torus
  const jupAurN = makeAuroraCrown({ flatten: 0.935, latDeg: 74, height: 0.082, colorLow: '#48c6ff', colorHigh: '#9866ff', tilt: 0.14, south: false, lean, track, name: 'Jupiter aurora N' });
  const jupAurS = makeAuroraCrown({ flatten: 0.935, latDeg: 74, height: 0.082, colorLow: '#48c6ff', colorHigh: '#9866ff', tilt: 0.14, south: true, lean, track, name: 'Jupiter aurora S' });
  addChild(jupiter.root, jupAurN.mesh, 'auroras');
  addChild(jupiter.root, jupAurS.mesh, 'auroras');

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
  const ioTorus = addChild(jupiter.root, new T.Mesh(torusGeo, torusMat), 'plasma torus of Io');
  ioTorus.name = 'Io plasma torus';
  ioTorus.rotation.z = 0.11; // Jupiter's magnetic equator tilt (~10 deg)
  ioTorus.renderOrder = -1;

  // 2. Saturn: polar aurorae + north-polar standing hexagon vortex + faint Enceladus-fed E-ring
  const satAurN = makeAuroraCrown({ flatten: 0.902, latDeg: 77, height: 0.072, colorLow: '#5ce0d8', colorHigh: '#a46cff', tilt: 0.01, south: false, lean, track, name: 'Saturn aurora N' });
  const satAurS = makeAuroraCrown({ flatten: 0.902, latDeg: 77, height: 0.072, colorLow: '#5ce0d8', colorHigh: '#a46cff', tilt: 0.01, south: true, lean, track, name: 'Saturn aurora S' });
  addChild(saturn.root, satAurN.mesh, 'auroras');
  addChild(saturn.root, satAurS.mesh, 'auroras');

  // Share the illuminated ellipsoid with the main cloud layer and rings.
  const uLocalSun = saturn.uniforms.uLocalSun ?? { value: new T.Vector4() };
  const flatten = saturn.uniforms.flatten ?? { value: .902 };
  const polarShadows = saturn.uniforms.uCasters ? MOON_SHADOW_GLSL
    : LOCAL_SUN_GLSL + 'float moonVisibility(vec3 p) { return 1.; }';
  const hasRings = !!saturn.uniforms.uProfile;
  const hexGeo = track(new T.SphereGeometry(1.0035, lean ? 40 : 64, 14, 0, Math.PI * 2, 0, 0.42));
  hexGeo.scale(1, 0.902, 1);
  const hexMat = track(new T.ShaderMaterial({
    name: 'Saturn north polar hexagon',
    transparent: true, depthWrite: false,
    defines: hasRings ? { HAS_RING: 1 } : {},
    uniforms: {
      uRotation: saturn.uniforms.drift ?? { value: 0 }, uLocalSun, flatten,
      ...(saturn.uniforms.uCasters && {
        uCasters: saturn.uniforms.uCasters, uCasterCount: saturn.uniforms.uCasterCount
      }),
      ...(hasRings && { uProfile: saturn.uniforms.uProfile, uRingUV: saturn.uniforms.uRingUV })
    },
    vertexShader: `
      varying vec3 vLocal;
      varying vec3 vN;
      void main() {
        vLocal = position;
        vN = normalize(position * vec3(1., 1. / (.902 * .902), 1.));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uRotation;
      ${polarShadows}
      varying vec3 vLocal;
      varying vec3 vN;
      // Regular hexagon distance function by Inigo Quilez.
      float sdHex(vec2 p) {
        const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
        p = abs(p);
        p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
        p -= vec2(clamp(p.x, -k.z, k.z), 1.0);
        return length(p) * sign(p.y);
      }
      void main() {
        float c = cos(6.2831853 * uRotation), s = sin(6.2831853 * uRotation);
        vec2 p = mat2(c, -s, s, c) * vLocal.xz;
        float r = length(p);
        // Smooth true-flat-sided Cassini hexagon at ~78 deg N (inradius ~ 0.195), softly rounded corners
        float hd = sdHex(p / 0.195) * 0.195 + 0.195;
        float cap = 1.0 - smoothstep(0.21, 0.36, hd);
        if (cap < 0.004) discard;
        // Authentic muted Cassini dusty teal-slate eye & concentric golden-ochre bands
        float core = r / .046;
        float eye = exp(-core * core);
        float band1 = .5 + .5 * sin(hd * 82.);
        float rimDist = (hd - .202) / .014;
        float rimJet = exp(-rimDist * rimDist);
        vec3 deepTeal = vec3(0.22, 0.31, 0.30);
        vec3 midSlate = vec3(0.38, 0.43, 0.37);
        vec3 warmGold = vec3(0.68, 0.62, 0.48);
        vec3 col = mix(deepTeal, midSlate, smoothstep(0.05, 0.20, hd) * 0.72 + band1 * 0.18);
        col = mix(col, vec3(0.16, 0.22, 0.23), eye * 0.45);
        col = mix(col, warmGold, smoothstep(0.185, 0.26, hd) * 0.85);
        col = mix(col, vec3(0.56, 0.58, 0.48), rimJet * 0.28);
        vec3 toSun = uLocalSun.xyz - vLocal;
        float invDist = inversesqrt(dot(toSun, toSun));
        float ndl = dot(normalize(vN), toSun) * invDist;
        float direct = solarCosine(ndl, uLocalSun.w * invDist);
        float lit = smoothstep(-.12, .22, ndl) * (.14 + 1.15 * direct);
        float light = moonVisibility(vLocal);
        #ifdef HAS_RING
          light *= ringVisibility(vLocal);
        #endif
        float a = cap * (.30 + .12 * rimJet) * smoothstep(-.18, .14, ndl) * light;
        gl_FragColor = vec4(col * (lit + 0.015), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const satHex = addChild(saturn.root, new T.Mesh(hexGeo, hexMat), 'hexagon on Saturn', FROM.hexagon);
  satHex.name = 'Saturn north polar hexagon';
  satHex.renderOrder = 2;

  // Place the diffuse E ring around the compressed orbit of Enceladus.
  const eRingGeo = track(new T.RingGeometry(2.36, 4.18, lean ? 96 : 160, 1));
  eRingGeo.rotateX(-Math.PI / 2);
  const eRingMat = track(new T.ShaderMaterial({
    name: 'Saturn E ring',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
    uniforms: { uLocalSun, flatten, uGain: { value: 0 } },
    vertexShader: `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      ${LOCAL_SUN_GLSL}
      uniform float uGain;
      varying vec3 vLocal;
      void main() {
        float r = length(vLocal.xz);
        float dR = (r - 2.68) / (r < 2.68 ? .18 : .72);
        float peak = exp(-dR * dR) * smoothstep(2.36, 2.58, r);
        float outer = 1.0 - smoothstep(3.15, 4.18, r);
        float shadow = globeVisibility(vLocal);
        vec3 col = vec3(.75, .87, 1.);
        float a = peak * outer * (0.04 + 0.96 * shadow) * .16 * uGain;
        gl_FragColor = vec4(col * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const satERing = addChild(saturn.root, new T.Mesh(eRingGeo, eRingMat), 'faint E ring of Saturn', FROM.eRing);
  satERing.name = 'Saturn E ring';
  satERing.renderOrder = -1;

  // New Horizons saw Pluto's blue haze most clearly in backlight. Project
  // only the annulus beyond the limb with a bright base and a thin veil.
  const plutoHazeGeo = track(new T.RingGeometry(1, 1.13, lean ? 64 : 96, 1));
  const plutoSun = new T.Vector3();
  const plutoSurface = plutoObj.children.find(child => child.material?.uniforms?.sun) ?? plutoObj;
  const plutoUniforms = plutoSurface.material?.uniforms;
  const plutoHazeMat = track(new T.ShaderMaterial({
    name: 'Pluto blue haze',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: {
      uSun: { value: plutoSun }, uSunVisibility: { value: 1 }
    },
    vertexShader: `
      uniform vec3 uSun;
      varying vec3 vAir;
      void main() {
        vec3 centre = modelViewMatrix[3].xyz;
        float radius = length(modelViewMatrix[0].xyz);
        float invDist = 1. / max(radius, length(centre));
        vec3 eye = -centre * invDist;
        vec3 ref = abs(eye.y) > .98 ? vec3(1., 0., 0.) : vec3(0., 1., 0.);
        vec3 right = normalize(cross(ref, eye));
        vec3 up = cross(eye, right);
        vec3 radial = right * position.x + up * position.y;
        vec3 sun = mat3(viewMatrix) * uSun;
        float s = min(.999, radius * invDist);
        vec3 limb = s * eye + sqrt(1. - s * s) * radial;
        float forward = max(0., -dot(eye, sun));
        forward *= forward;
        vAir = vec3(length(position.xy) - 1., dot(normalize(limb), sun), forward * forward * forward);
        gl_Position = projectionMatrix * vec4(centre + radius * limb, 1.);
      }
    `,
    fragmentShader: `
      uniform float uSunVisibility;
      varying vec3 vAir;
      void main() {
        float h = max(0., vAir.x);
        float sunlit = smoothstep(-.16, .19, vAir.y);
        float base = exp2(-98. * h);
        float veil = exp2(-27. * h) * (1. - smoothstep(.074, .13, h));
        float a = base * (.045 + .17 * sunlit)
          + vAir.z * (.29 * base + .45 * veil) * (.65 + .35 * sunlit);
        a *= uSunVisibility;
        gl_FragColor = vec4(vec3(.29, .52, 1.) * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const plutoHaze = addChild(plutoObj, new T.Mesh(plutoHazeGeo, plutoHazeMat), 'haze of Pluto', FROM.plutoHaze);
  plutoHaze.name = 'Pluto blue haze';
  plutoHaze.renderOrder = 2;

  return {
    update(time, isFree, camera, ioMesh) {
      if (plutoObj.visible) {
        const localSun = plutoUniforms?.sun;
        plutoHazeMat.uniforms.uSunVisibility.value = plutoUniforms?.uSunVisibility?.value ?? 1;
        if (sunPosition) plutoSun.subVectors(sunPosition, plutoObj.position).normalize();
        else if (localSun) plutoSun.copy(localSun.value).applyQuaternion(plutoObj.quaternion).normalize();
        else plutoSun.copy(plutoObj.position).negate().normalize();
      }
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

      // A sheet cannot represent the diffuse dust from inside the torus.
      // Fade as the camera enters it and favour views towards the Sun.
      const eye = saturn.uniforms.eye.value;
      const sun = saturn.uniforms.sun.value;
      if (!saturn.uniforms.uLocalSun) {
        const scale = saturn.root.scale.x;
        const d = saturn.root.position.distanceTo(sunPosition ?? SUN_POS) / scale;
        uLocalSun.value.set(sun.x * d, sun.y * d, sun.z * d, SUN_RADIUS / scale);
      }
      const distance = Math.max(.001, eye.length());
      const outside = smooth(3.05, 4.82, distance) * (1 - smooth(48, 122, distance));
      const forward = Math.max(0, -eye.dot(sun) / distance);
      const scatter = .56 - .17 * Math.abs(eye.y) / distance + .54 * forward ** 4;
      const gain = outside * scatter * (isFree ? 1 : .45);
      satERing.visible = gain > .005;
      satERing.material.uniforms.uGain.value = gain;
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
        // The lobes are stretched independently along all three axes.
        vN = transpose(mat3(viewMatrix)) * (normalMatrix * normal);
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

