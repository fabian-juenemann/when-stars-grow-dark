// Four procedural 3D dust-event stages for the Gaia DR4 star view.
// Calm documentary framing: physically grounded star-side lighting, torn filamentary
// dust that dims and reddens the star behind it, and zero per-frame allocations.

import * as T from 'three';

const TAU = Math.PI * 2;
const SCRATCH_QUAT = new T.Quaternion();
const SCRATCH_SIGHT = new T.Vector3();

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function sstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

// Align local +Z with the authored line of sight so phase 0.5 crosses cleanly in front of the star.
function orientCrossing(frame, orbit, roll = 0, inclination = 0) {
  if (!orbit?.canonDir || !frame.parent) return;
  frame.parent.getWorldQuaternion(SCRATCH_QUAT).invert();
  const d = SCRATCH_SIGHT.copy(orbit.canonDir).applyQuaternion(SCRATCH_QUAT);
  const cy = Math.max(-1, Math.min(1, d.y));
  frame.rotation.set(-Math.asin(cy), Math.atan2(d.x, d.z), roll, 'YXZ');
  if (inclination) frame.rotateX(inclination);
}

function safePhase(phase) {
  return Number.isFinite(phase) ? clamp01(phase) : 0.5;
}

function safeTime(time, orbit) {
  if (orbit?.still) return 0;
  return Number.isFinite(time) ? time : 0;
}

function safeHeight(height) {
  return Math.max(1, Number.isFinite(height) ? height : 900);
}

// Derive dust optical thickness gain and reddened scattering hue purely from measured flux.
// The star itself is never altered; only the foreground dust responds to depth and colour.
function updateDustFromFlux(flux, baseDepth, outScatter, outTint) {
  const g = Number.isFinite(flux?.g) ? flux.g : 1.0;
  const dipG = Math.max(0, Math.min(0.95, 1.0 - g));
  const dipBp = Number.isFinite(flux?.bp) ? Math.max(0, Math.min(0.98, 1.0 - flux.bp)) : dipG;
  const dipRp = Number.isFinite(flux?.rp) ? Math.max(0, Math.min(0.98, 1.0 - flux.rp)) : dipG;

  const effDepth = Math.max(dipG, baseDepth * 0.55);
  const redness = Math.max(-0.4, Math.min(1.0, (dipBp - dipRp) / Math.max(0.045, dipG + 0.045)));

  // Thin dust in front of the star scatters warm brownish-amber; stronger reddening shifts deeper rust.
  const redMix = clamp01((redness + 0.12) / 0.85);
  const blueShift = clamp01((-redness - 0.08) / 0.45);
  outScatter.setRGB(
    1.02 + 0.24 * redMix - 0.36 * blueShift,
    0.58 - 0.20 * redMix + 0.14 * blueShift,
    0.26 - 0.15 * redMix + 0.52 * blueShift
  );
  // Dark absorbing dust body colour (subtle rust-umber when reddened, charcoal-taupe when neutral).
  outTint.setRGB(
    0.045 + 0.065 * redMix,
    0.022 + 0.016 * (1.0 - redMix) + 0.012 * blueShift,
    0.012 + 0.014 * (1.0 - redMix) + 0.032 * blueShift
  );

  // Smooth density multiplier scaled by measured dip depth.
  const densityGain = 0.62 + 0.92 * sstep(0.02, 0.45, effDepth);
  return { dipG, effDepth, redness, densityGain };
}

function makeSeededRng(kit, rc, salt) {
  const id = rc?.raw?.source_id || rc?.id || 'gaia-star';
  const h = kit.hashString(String(id));
  return kit.mulberry32((h ^ salt) >>> 0);
}

// ===========================================================================
// 1. worlds-collide: Rocky bodies collide
// ===========================================================================

function buildWorldsCollideStage(kit, lean, track) {
  const { makeStarMesh, makeOrbitRing, makeDiscPair, makeRockGeometry, GLSL_NOISE, PALETTE, clamp, lerp, smoothstep, mulberry32 } = kit;
  const fbm = lean ? 'fbm3' : 'fbm4';
  const group = new T.Group();
  group.name = 'Stage: worlds-collide';

  const star = makeStarMesh({
    radius: 1.38,
    bpRp: 0.88,
    lean,
    name: 'Collision Host Star',
    seed: 5101,
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  group.add(star.root);

  const crossing = new T.Group();
  crossing.name = 'Collision Crossing Frame';
  group.add(crossing);

  const ORBIT_R = 3.45;
  const IMPACT_PHASE = 0.26;
  const IMPACT_THETA = 0.58; // Foreground right of star, clear against dark sky
  const OMEGA0 = -IMPACT_THETA / (0.50 - IMPACT_PHASE); // Sweeps thick core across theta = 0 at phase 0.50

  const orbitGuide = makeOrbitRing(ORBIT_R, ORBIT_R, {
    segments: 192,
    color: PALETTE.ivory,
    opacity: 0.11,
    dashed: true,
    dashCount: 56,
    dashDuty: 0.42,
    renderOrder: 1,
    name: 'Collision Debris Orbit',
    track
  });
  crossing.add(orbitGuide);

  const pair = makeDiscPair();
  const starPosU = { value: new T.Vector3() };
  const starColU = { value: new T.Color('#FFE6BE') };
  const scatterColU = { value: new T.Color(1.12, 0.46, 0.16) };
  const veilTintU = { value: new T.Color(0.06, 0.025, 0.014) };
  const animTimeU = { value: 0 };

  // Sculpted rocky bodies (cratered dark silicates, or pale icy cores when comets = true).
  const bodyAGeo = makeRockGeometry(lean ? 2 : 3, 5117, 9, track);
  const bodyBGeo = makeRockGeometry(lean ? 2 : 3, 5141, 7, track);

  function makeBodyMat(name, crackScale) {
    return track(new T.ShaderMaterial({
      name,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uStarPos: starPosU,
        uStarCol: starColU,
        uTime: animTimeU,
        uCrackGlow: { value: 0 },
        uIcy: { value: 0 },
        uFade: { value: 1 },
        uCrackScale: { value: crackScale }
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
        uniform vec3 uStarCol;
        uniform float uTime;
        uniform float uCrackGlow;
        uniform float uIcy;
        uniform float uFade;
        uniform float uCrackScale;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalPos;

        ${GLSL_NOISE}

        void main() {
          if (uFade < 0.01) discard;
          vec3 wn = normalize(vWorldNormal);
          vec3 toStar = normalize(uStarPos - vWorldPos);
          vec3 toCam = normalize(cameraPosition - vWorldPos);

          float ndl = dot(wn, toStar);
          float lit = smoothstep(-0.08, 0.92, ndl);
          float diff = pow(max(ndl, 0.0001), 0.85) * step(0.0, ndl);
          float rim = pow(max(1.0 - clamp(dot(wn, toCam), 0.0, 1.0), 0.0001), 3.2);
          float starRim = rim * smoothstep(-0.25, 0.55, ndl);

          float n1 = snoise(vLocalPos * 4.8);
          float n2 = snoise(vLocalPos * 11.5 + vec3(3.1, -2.4, 5.2));
          float grain = clamp(0.76 + 0.24 * n1 + 0.12 * n2, 0.45, 1.2);

          vec3 rockAlbedo = mix(vec3(0.095, 0.082, 0.072), vec3(0.18, 0.145, 0.12), clamp(n1 * 0.5 + 0.5, 0.0, 1.0)) * grain;
          vec3 iceAlbedo = mix(vec3(0.46, 0.54, 0.64), vec3(0.76, 0.84, 0.92), clamp(n1 * 0.5 + 0.5, 0.0, 1.0)) * grain;
          vec3 albedo = mix(rockAlbedo, iceAlbedo, uIcy);

          // Crisp star-lit day side, velvety dark night side.
          // The dust around the rocks sends some light back to their dark side.
          vec3 night = albedo * mix(vec3(0.10), uStarCol, 0.5) * (0.30 + 0.55 * rim);
          vec3 day = albedo * uStarCol * (0.28 + 1.95 * diff) + mix(uStarCol, vec3(0.75, 0.88, 1.05), uIcy) * starRim * (0.24 + 0.26 * uIcy);
          vec3 col = mix(night, day, lit);

          // Faint molten cracks on the larger rocky body near impact (off for icy comets).
          if (uCrackGlow > 0.005 && uIcy < 0.5) {
            float ridge = 1.0 - abs(snoise(vLocalPos * uCrackScale + vec3(1.3, -0.7, 2.1)));
            float crack = pow(clamp(ridge, 0.0001, 1.0), 14.0);
            float pulse = 0.86 + 0.14 * sin(uTime * 2.2 + vLocalPos.x * 5.0);
            vec3 lava = mix(vec3(0.92, 0.22, 0.04), vec3(1.45, 0.72, 0.20), crack) * crack * uCrackGlow * pulse;
            col += lava;
          }

          gl_FragColor = vec4(min(col, vec3(2.2)), uFade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
  }

  const bodyAMat = makeBodyMat('Collision Larger Body', 3.4);
  const bodyBMat = makeBodyMat('Collision Smaller Body', 4.6);
  const bodyA = new T.Mesh(bodyAGeo, bodyAMat);
  const bodyB = new T.Mesh(bodyBGeo, bodyBMat);
  bodyA.name = 'Collision World A';
  bodyB.name = 'Collision World B';
  crossing.add(bodyA, bodyB);

  // Short bluish-white tails pointing away from the star when comets = true.
  const cometTailGeo = track(new T.PlaneGeometry(1, 1, 12, 1));
  cometTailGeo.translate(0.5, 0, 0); // Origin at comet head, +X extends away from star
  function makePreCometTailMat(name) {
    return track(new T.ShaderMaterial({
      name,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { uOpacity: { value: 0 }, uTime: animTimeU },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          float flare = mix(0.22, 1.0, uv.x);
          vec3 p = vec3(position.x, position.y * flare, position.z);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vUv;
        ${GLSL_NOISE}
        void main() {
          if (uOpacity < 0.004) discard;
          float s = vUv.x;
          float v = (vUv.y - 0.5) * 2.0;
          float across = exp(-v * v * 4.8) * (1.0 - smoothstep(0.65, 1.0, abs(v)));
          float along = smoothstep(0.0, 0.07, s) * pow(max(1.0 - s, 0.0001), 1.65);
          float wisp = 0.72 + 0.28 * snoise(vec3(s * 7.5 - uTime * 0.45, v * 4.2, 2.3));
          float alpha = across * along * wisp * uOpacity;
          if (alpha < 0.004) discard;
          vec3 col = mix(vec3(0.86, 0.94, 1.15), vec3(0.46, 0.68, 0.96), smoothstep(0.0, 0.75, s));
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.75));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
  }
  const tailAGroup = new T.Group();
  const tailBGroup = new T.Group();
  const tailAMat = makePreCometTailMat('Pre-Impact Comet Tail A');
  const tailBMat = makePreCometTailMat('Pre-Impact Comet Tail B');
  const tailAMesh1 = new T.Mesh(cometTailGeo, tailAMat);
  const tailAMesh2 = new T.Mesh(cometTailGeo, tailAMat);
  tailAMesh1.renderOrder = 5;
  tailAMesh2.renderOrder = 5;
  tailAMesh2.rotation.x = Math.PI * 0.5;
  tailAGroup.add(tailAMesh1, tailAMesh2);
  const tailBMesh1 = new T.Mesh(cometTailGeo, tailBMat);
  const tailBMesh2 = new T.Mesh(cometTailGeo, tailBMat);
  tailBMesh1.renderOrder = 5;
  tailBMesh2.renderOrder = 5;
  tailBMesh2.rotation.x = Math.PI * 0.5;
  tailBGroup.add(tailBMesh1, tailBMesh2);
  crossing.add(tailAGroup, tailBGroup);

  // Brief localised white-orange impact flash (0.03 phase long, capped below 2x star limb brightness).
  const flashGeo = track(new T.PlaneGeometry(1, 1, 1, 1));
  const flashMat = track(new T.ShaderMaterial({
    name: 'Impact Flash Core',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uStrength: { value: 0 }, uIcy: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStrength;
      uniform float uIcy;
      varying vec2 vUv;
      void main() {
        if (uStrength < 0.004) discard;
        vec2 q = vUv * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 12.0);
        float halo = exp(-r2 * 3.4) * (1.0 - smoothstep(0.65, 1.0, sqrt(r2)));
        vec3 hotCore = mix(vec3(1.75, 1.38, 0.92), vec3(1.55, 1.65, 1.80), uIcy);
        vec3 outerTint = mix(vec3(1.18, 0.44, 0.12), vec3(0.62, 0.84, 1.12), uIcy);
        vec3 col = hotCore * core + outerTint * halo * 0.55;
        float alpha = clamp((core * 0.95 + halo * 0.48) * uStrength, 0.0, 0.95);
        gl_FragColor = vec4(min(col, vec3(1.95)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const flashMesh = new T.Mesh(flashGeo, flashMat);
  flashMesh.name = 'Impact Flash';
  flashMesh.renderOrder = 8;
  crossing.add(flashMesh);

  // Expanding bright ring of molten drops emitted right at phase 0.26.
  const dropCount = lean ? 220 : 480;
  const dropRnd = mulberry32(5173);
  const dropPos = new Float32Array(dropCount * 3);
  const dropSeed = new Float32Array(dropCount * 4); // (ringAngle, speedMul, outOfPlane, size)
  for (let i = 0; i < dropCount; i++) {
    dropSeed[i * 4] = dropRnd() * TAU;
    dropSeed[i * 4 + 1] = 0.78 + dropRnd() * 0.46;
    dropSeed[i * 4 + 2] = (dropRnd() - 0.5) * 0.36;
    dropSeed[i * 4 + 3] = 0.024 + Math.pow(dropRnd(), 2.2) * 0.052;
  }
  const dropGeo = track(new T.BufferGeometry());
  dropGeo.setAttribute('position', new T.BufferAttribute(dropPos, 3));
  dropGeo.setAttribute('aSeed', new T.BufferAttribute(dropSeed, 4));
  dropGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 6.0);
  const dropMat = track(new T.ShaderMaterial({
    name: 'Impact Molten Drop Ring',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uOrigin: { value: new T.Vector3() },
      uAge: { value: 0 },
      uH: { value: 900 },
      uIcy: { value: 0 },
      uOmega: { value: OMEGA0 }
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform vec3 uOrigin;
      uniform float uAge;
      uniform float uH;
      uniform float uIcy;
      uniform float uOmega;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float ang = aSeed.x;
        float spd = aSeed.y;
        float spread = aSeed.z;
        float age = max(uAge, 0.0);
        // Fast radial expansion decelerating gently into orbital drift.
        float rad = (1.0 - exp(-age * 16.0)) * 1.45 * spd;
        vec3 ringU = normalize(vec3(0.42, 0.84, -0.34));
        vec3 ringV = normalize(vec3(-0.78, 0.48, 0.40));
        vec3 ringN = cross(ringU, ringV);
        vec3 p = uOrigin + (ringU * cos(ang) + ringV * sin(ang)) * rad + ringN * (spread * rad * 0.65);

        // Mild orbital advection as the ring opens.
        float adv = uOmega * age * 0.85;
        float ca = cos(adv), sa = sin(adv);
        p = vec3(p.x * ca + p.z * sa, p.y, -p.x * sa + p.z * ca);

        float cool = smoothstep(0.0, 0.14, age);
        vec3 hot = mix(vec3(1.85, 1.45, 0.95), vec3(1.55, 1.72, 1.95), uIcy);
        vec3 warm = mix(vec3(1.28, 0.48, 0.10), vec3(0.64, 0.86, 1.15), uIcy);
        vec3 ember = mix(vec3(0.68, 0.14, 0.03), vec3(0.28, 0.42, 0.64), uIcy);
        vColor = mix(mix(hot, warm, smoothstep(0.0, 0.055, age)), ember, smoothstep(0.055, 0.15, age));
        vAlpha = smoothstep(0.0, 0.008, age) * (1.0 - smoothstep(0.075, 0.17, age)) * (1.0 - 0.35 * cool);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSeed.w * uH / max(1.0, -mv.z), 1.0, 4.2);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.006) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.2);
        gl_FragColor = vec4(min(vColor, vec3(1.95)), clamp(g * vAlpha, 0.0, 0.92));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const dropPts = new T.Points(dropGeo, dropMat);
  dropPts.name = 'Molten Drop Ring';
  dropPts.renderOrder = 7;
  dropPts.frustumCulled = false;
  dropPts.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  crossing.add(dropPts);

  // Curved sheared filamentary dust arc: two layered curved shells (inner dense belt + taller outer haze)
  // displaced dynamically in the vertex shader along the orbit with true Keplerian shear.
  function makeShearedArcGeo(segS, segV) {
    const geo = track(new T.BufferGeometry());
    const verts = (segS + 1) * (segV + 1);
    const pos = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    const idx = [];
    let vi = 0;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let is = 0; is <= segS; is++) {
        const s = is / segS;
        uv[vi * 2] = s;
        uv[vi * 2 + 1] = v;
        vi++;
      }
    }
    const stride = segS + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let is = 0; is < segS; is++) {
        const a = iv * stride + is;
        const b = a + stride;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 7.5);
    return geo;
  }

  const arcGeo = makeShearedArcGeo(lean ? 48 : 88, lean ? 10 : 18);
  function makeArcMat(name, halfSign, radiusShift, heightScale, densityScale, seedOff) {
    return track(new T.ShaderMaterial({
      name,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.NormalBlending,
      uniforms: {
        uAge: { value: 0 },
        uEndFade: { value: 1 }, uHot: { value: 1 },
        uTime: animTimeU,
        uHalf: { value: halfSign },
        uStarPos: starPosU,
        uStarCol: starColU,
        uScatterCol: scatterColU,
        uVeilTint: veilTintU,
        uDensityGain: { value: 1.0 },
        uIcy: { value: 0 },
        uRadShift: { value: radiusShift },
        uHeightScale: { value: heightScale },
        uDensityScale: { value: densityScale },
        uSeed: { value: seedOff }
      },
      vertexShader: /* glsl */ `
        uniform float uAge;
        uniform float uRadShift;
        uniform float uHeightScale;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vLocalArc;
        void main() {
          vUv = uv;
          float s = uv.x * 2.0 - 1.0; // -1 (leading inner tip) .. +1 (trailing outer tail)
          float v = uv.y * 2.0 - 1.0; // -1 .. +1 vertical across the belt

          float age = max(uAge, 0.0);
          float grow = smoothstep(0.0, 0.16, age);
          // Shear stretches the arc over time; inner radius (s < 0) advances faster than outer radius (s > 0).
          float halfSpan = 0.14 + age * 2.55;
          float radSpread = (0.16 + age * 1.15) * s;
          float r = ${ORBIT_R.toFixed(3)} + uRadShift + radSpread * 0.52;
          float shearRate = pow(${ORBIT_R.toFixed(3)} / max(r, 1.8), 1.5);
          float centerTheta = ${IMPACT_THETA.toFixed(4)} + (${OMEGA0.toFixed(5)}) * age;
          float theta = centerTheta + s * halfSpan * (0.82 + 0.18 * shearRate);

          // Flared vertical thickness, tallest near core and tapering toward sheared tips.
          float taper = 1.0 - 0.45 * s * s;
          float h = v * (0.28 + 1.38 * grow) * uHeightScale * taper;
          vec3 p = vec3(sin(theta) * r, h + 0.08 * sin(theta * 2.0 + s * 3.0) * grow, cos(theta) * r);

          vLocalArc = vec3(s, v, r);
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAge;
        uniform float uEndFade;
        uniform float uHot;
        uniform float uTime;
        uniform float uHalf;
        uniform vec3 uStarPos;
        uniform vec3 uStarCol;
        uniform vec3 uScatterCol;
        uniform vec3 uVeilTint;
        uniform float uDensityGain;
        uniform float uIcy;
        uniform float uDensityScale;
        uniform float uSeed;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vLocalArc;

        ${GLSL_NOISE}

        void main() {
          if (uAge < 0.004 || uEndFade < 0.004) discard;
          vec3 toCam = normalize(cameraPosition - uStarPos);
          float side = dot(vWorldPos - uStarPos, toCam);
          float splitW = smoothstep(-0.35, 0.35, side * uHalf);
          if (splitW < 0.005) discard;

          float s = vLocalArc.x;
          float v = vLocalArc.y;

          // Torn sheared dust filaments stretched along s by differential orbital velocity.
          float shearStretch = mix(2.6, 5.2, clamp(uAge * 1.4, 0.0, 1.0));
          vec3 np = vec3(s * shearStretch + uSeed, v * 3.1 - s * 1.4, uSeed * 0.7 + uTime * 0.015);
          float warp = fbm3(np * 0.85);
          float n1 = ${fbm}(np + vec3(warp * 0.72, warp * 0.42, -warp * 0.35));
          float n2 = snoise(np * 2.6 + vec3(4.1, -2.7, 1.8));

          // Noise-eroded outer boundaries so zero ribbon border ever appears.
          float sDist = abs(s) + n1 * 0.24;
          float vDist = abs(v) + n1 * 0.28;
          float envS = (1.0 - smoothstep(0.18, 0.96, sDist)) * (1.0 - smoothstep(0.80, 1.0, abs(s)));
          float envV = (1.0 - smoothstep(0.10, 0.94, vDist)) * (1.0 - smoothstep(0.76, 1.0, abs(v)));
          float env = envS * envV;
          if (env < 0.004) discard;

          // Dense clumps embedded in thin wispy haze.
          float filaments = clamp(0.46 + 0.62 * n1 + 0.26 * n2, 0.0, 1.45);
          float clumps = pow(clamp(0.48 + 0.68 * n1, 0.0001, 1.25), 2.1);
          float thinOut = 1.0 - 0.56 * smoothstep(0.32, 0.72, uAge);
          float appear = smoothstep(0.01, 0.08, uAge);
          float tau = env * (filaments * 0.68 + clumps * 1.25) * uDensityGain * uDensityScale * thinOut * appear * 2.25;
          float alpha = clamp((1.0 - exp(-tau)) * uEndFade * splitW, 0.0, 0.92);
          // Where the belt turns away from the eye it would end in a straight edge.
          vec2 outward = vWorldPos.xz - uStarPos.xz, toEye = cameraPosition.xz - vWorldPos.xz;
          alpha *= smoothstep(0.10, 0.78, abs(dot(outward, toEye)) / max(length(outward) * length(toEye), 1e-6));
          if (alpha < 0.006) discard;

          // Star-side illumination and forward-scattered reddish-brown haze where thin in front of star.
          vec3 starToP = normalize(vWorldPos - uStarPos);
          vec3 pToCam = normalize(cameraPosition - vWorldPos);
          float cosTheta = dot(starToP, pToCam);
          float fwd = pow(clamp(cosTheta * 0.5 + 0.5, 0.0001, 1.0), 5.5);
          float graze = pow(max(cosTheta, 0.0001), 9.0) * step(0.0, cosTheta);
          float thinEdge = tau * exp(-tau * 1.35) * 2.35;

          // Directional shadow relief inside clumps toward the star.
          float nToward = snoise(np + vec3(0.18, 0.06, 0.0));
          float litRelief = clamp((n1 - nToward) * 2.2 + 0.35, 0.0, 1.0);

          vec3 iceHaze = vec3(0.06, 0.075, 0.10);
          vec3 soot = mix(vec3(0.006, 0.004, 0.004), vec3(0.014, 0.018, 0.024), uIcy * 0.55);
          vec3 veilBase = mix(uVeilTint, iceHaze, uIcy * 0.45);
          vec3 litCol = mix(uScatterCol, vec3(0.72, 0.84, 1.02), uIcy * 0.55);

          vec3 col = mix(veilBase, soot, clamp(tau * 0.78, 0.0, 0.96));
          col += litCol * thinEdge * (0.20 + 0.88 * fwd) * (0.45 + 0.65 * litRelief);
          col += mix(uScatterCol, uStarCol, 0.30) * exp(-tau * 1.6) * graze * 0.24;

          // Cooling incandescent glow inside dense newly ejected knots (0.26..0.44).
          float hotPhase = (1.0 - smoothstep(0.03, 0.19, uAge)) * smoothstep(0.0, 0.02, uAge) * uHot;
          if (hotPhase > 0.005) {
            vec3 emberCol = mix(vec3(1.15, 0.34, 0.06), vec3(1.55, 0.92, 0.42), 1.0 - smoothstep(0.0, 0.08, uAge));
            emberCol = mix(emberCol, vec3(0.68, 0.86, 1.12), uIcy * 0.65);
            col += emberCol * clumps * hotPhase * (0.65 + 0.45 * filaments);
          }

          gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(1.95)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
  }

  const arcCoreBackMat = makeArcMat('Sheared Dust Core Back', -1.0, 0.0, 0.95, 1.12, 3.1);
  const arcCoreFrontMat = makeArcMat('Sheared Dust Core Front', 1.0, 0.0, 0.95, 1.12, 3.1);
  const arcHazeFrontMat = makeArcMat('Sheared Dust Haze Front', 1.0, 0.24, 1.42, 0.62, 11.7);
  const arcCoreBack = new T.Mesh(arcGeo, arcCoreBackMat);
  const arcCoreFront = new T.Mesh(arcGeo, arcCoreFrontMat);
  const arcHazeFront = new T.Mesh(arcGeo, arcHazeFrontMat);
  arcCoreBack.renderOrder = 1;
  arcCoreFront.renderOrder = 5;
  arcHazeFront.renderOrder = 6;
  arcCoreBack.frustumCulled = false;
  arcCoreBack.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  arcCoreFront.frustumCulled = false;
  arcCoreFront.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  arcHazeFront.frustumCulled = false;
  arcHazeFront.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  crossing.add(arcCoreBack, arcCoreFront, arcHazeFront);

  // GPU Particle Layer 1: Cooling glowing fragments (white -> orange -> dark ember) sheared along orbit.
  const sparkCount = lean ? 650 : 1450;
  const spRnd = mulberry32(5209);
  const spPos = new Float32Array(sparkCount * 3);
  const spSeed = new Float32Array(sparkCount * 4); // (radialSpread, vertSpread, speedJitter, size)
  const spExtra = new Float32Array(sparkCount * 2); // (coolRate, phaseSeed)
  for (let i = 0; i < sparkCount; i++) {
    const radSpread = (spRnd() + spRnd() + spRnd() - 1.5) * 0.98; // Thins out towards the rim.
    const vertSpread = (spRnd() + spRnd() + spRnd() - 1.5) * 0.74;
    spSeed[i * 4] = radSpread;
    spSeed[i * 4 + 1] = vertSpread;
    spSeed[i * 4 + 2] = (spRnd() - 0.5) * 0.35;
    spSeed[i * 4 + 3] = 0.018 + Math.pow(spRnd(), 2.8) * 0.056;
    spExtra[i * 2] = 0.72 + spRnd() * 0.75;
    spExtra[i * 2 + 1] = spRnd() * TAU;
  }
  const sparkGeo = track(new T.BufferGeometry());
  sparkGeo.setAttribute('position', new T.BufferAttribute(spPos, 3));
  sparkGeo.setAttribute('aSeed', new T.BufferAttribute(spSeed, 4));
  sparkGeo.setAttribute('aExtra', new T.BufferAttribute(spExtra, 2));
  sparkGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 7.5);

  const sparkMat = track(new T.ShaderMaterial({
    name: 'Sheared Cooling Fragments',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uAge: { value: 0 },
      uEndFade: { value: 1 },
      uTime: animTimeU,
      uH: { value: 900 },
      uIcy: { value: 0 }
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute vec2 aExtra;
      uniform float uAge;
      uniform float uEndFade;
      uniform float uTime;
      uniform float uH;
      uniform float uIcy;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float age = max(uAge, 0.0);
        float expand = 1.0 - exp(-age * 9.5);
        float r = ${ORBIT_R.toFixed(3)} + aSeed.x * expand * (0.75 + 0.55 * age);
        // Inner fragments orbit faster than outer ones (Keplerian shear).
        float omega = (${OMEGA0.toFixed(5)}) * pow(${ORBIT_R.toFixed(3)} / max(r, 1.75), 1.5);
        float theta = ${IMPACT_THETA.toFixed(4)} + omega * age + aSeed.z * expand * 0.36;
        float y = aSeed.y * expand * (0.65 + 0.75 * age) * cos(age * 2.2 + aExtra.y * 0.25);

        vec3 p = vec3(sin(theta) * r, y, cos(theta) * r);
        float coolT = age * aExtra.x;
        vec3 cWhite = mix(vec3(1.85, 1.58, 1.18), vec3(1.55, 1.72, 1.95), uIcy);
        vec3 cOrange = mix(vec3(1.25, 0.44, 0.09), vec3(0.62, 0.84, 1.12), uIcy);
        vec3 cRed = mix(vec3(0.58, 0.12, 0.025), vec3(0.24, 0.38, 0.58), uIcy);
        vColor = mix(mix(cWhite, cOrange, smoothstep(0.0, 0.075, coolT)), cRed, smoothstep(0.075, 0.20, coolT));

        float shimmer = 0.76 + 0.24 * sin(uTime * 3.2 + aExtra.y * 5.0);
        vAlpha = smoothstep(0.0, 0.012, age) * (1.0 - smoothstep(0.11, 0.25, coolT)) * uEndFade * shimmer;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSeed.w * uH / max(1.0, -mv.z), 1.0, 3.8);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.006) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.6);
        gl_FragColor = vec4(min(vColor, vec3(1.95)), clamp(g * vAlpha * 0.85, 0.0, 0.92));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const sparkPts = new T.Points(sparkGeo, sparkMat);
  sparkPts.name = 'Cooling Fragments';
  sparkPts.renderOrder = 7;
  sparkPts.frustumCulled = false;
  sparkPts.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  crossing.add(sparkPts);

  // GPU Particle Layer 2: Dark granular dust puffs sheared along the orbit (NormalBlending).
  const dustCount = lean ? 800 : 1800;
  const dRnd = mulberry32(5261);
  const dPos = new Float32Array(dustCount * 3);
  const dSeed = new Float32Array(dustCount * 4); // (radialSpread, vertSpread, angJitter, size)
  const dTone = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dSeed[i * 4] = (dRnd() + dRnd() + dRnd() - 1.5) * 1.08;
    dSeed[i * 4 + 1] = (dRnd() + dRnd() + dRnd() - 1.5) * 0.92;
    dSeed[i * 4 + 2] = (dRnd() - 0.5) * 0.42;
    dSeed[i * 4 + 3] = 0.055 + Math.pow(dRnd(), 2.1) * 0.16;
    dTone[i] = dRnd();
  }
  const dustGeo = track(new T.BufferGeometry());
  dustGeo.setAttribute('position', new T.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('aSeed', new T.BufferAttribute(dSeed, 4));
  dustGeo.setAttribute('aTone', new T.BufferAttribute(dTone, 1));
  dustGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 7.5);

  const dustPtsMat = track(new T.ShaderMaterial({
    name: 'Sheared Dust Grains',
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uAge: { value: 0 },
      uEndFade: { value: 1 },
      uH: { value: 900 },
      uStarPos: starPosU,
      uScatterCol: scatterColU,
      uVeilTint: veilTintU,
      uDensityGain: { value: 1.0 },
      uIcy: { value: 0 }
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute float aTone;
      uniform float uAge;
      uniform float uEndFade;
      uniform float uH;
      uniform vec3 uStarPos;
      uniform vec3 uScatterCol;
      uniform vec3 uVeilTint;
      uniform float uDensityGain;
      uniform float uIcy;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float age = max(uAge, 0.0);
        float expand = 1.0 - exp(-age * 7.5);
        float r = ${ORBIT_R.toFixed(3)} + aSeed.x * expand * (0.72 + 0.65 * age);
        float omega = (${OMEGA0.toFixed(5)}) * pow(${ORBIT_R.toFixed(3)} / max(r, 1.75), 1.5);
        float theta = ${IMPACT_THETA.toFixed(4)} + omega * age + aSeed.z * expand * 0.44;
        float y = aSeed.y * expand * (0.62 + 0.85 * age);
        vec3 p = vec3(sin(theta) * r, y, cos(theta) * r);

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec3 starToP = normalize(wp.xyz - uStarPos);
        vec3 pToCam = normalize(cameraPosition - wp.xyz);
        float fwd = pow(clamp(dot(starToP, pToCam) * 0.5 + 0.5, 0.0001, 1.0), 4.5);

        vec3 soot = mix(uVeilTint * 0.45, vec3(0.03, 0.04, 0.055), uIcy * 0.5);
        vec3 lit = mix(uScatterCol, vec3(0.70, 0.82, 1.00), uIcy * 0.5) * (0.14 + 0.36 * fwd) * aTone;
        vColor = soot + lit;

        float appear = smoothstep(0.025, 0.12, age);
        float thinOut = 1.0 - 0.55 * smoothstep(0.32, 0.72, age);
        vAlpha = appear * thinOut * uEndFade * clamp(0.28 + 0.24 * uDensityGain, 0.18, 0.62);

        vec4 mv = viewMatrix * wp;
        gl_PointSize = clamp(aSeed.w * uH / max(1.0, -mv.z), 1.5, 12.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.006) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float soft = exp(-r2 * 3.8) * (1.0 - smoothstep(0.62, 1.0, sqrt(r2)));
        gl_FragColor = vec4(vColor, clamp(soft * vAlpha, 0.0, 0.72));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const dustPts = new T.Points(dustGeo, dustPtsMat);
  dustPts.name = 'Sheared Dust Puffs';
  dustPts.renderOrder = 6;
  dustPts.frustumCulled = false;
  dustPts.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  crossing.add(dustPts);

  // Six large surviving fragments tumbling slowly along the sheared orbit after impact.
  const fragSpecs = [
    { dr: -0.34, dy: 0.18, dAng: -0.09, scale: 0.088, spin: [0.55, 0.82, 0.36], seed: 5301 },
    { dr: -0.14, dy: -0.16, dAng: 0.04, scale: 0.072, spin: [-0.62, 0.44, 0.71], seed: 5309 },
    { dr: 0.12, dy: 0.24, dAng: 0.08, scale: 0.064, spin: [0.48, -0.75, 0.29], seed: 5317 },
    { dr: 0.36, dy: -0.09, dAng: 0.15, scale: 0.078, spin: [-0.39, -0.58, 0.64], seed: 5323 },
    { dr: -0.46, dy: -0.22, dAng: -0.16, scale: 0.056, spin: [0.74, 0.32, -0.51], seed: 5331 },
    { dr: 0.25, dy: 0.05, dAng: -0.03, scale: 0.060, spin: [0.33, 0.69, -0.45], seed: 5347 }
  ];
  const fragMat = makeBodyMat('Surviving Rock Fragments', 4.2);
  const fragments = fragSpecs.map((spec, idx) => {
    const geo = makeRockGeometry(lean ? 1 : 2, spec.seed, 5, track);
    const mesh = new T.Mesh(geo, fragMat);
    mesh.name = `Collision Fragment ${idx}`;
    mesh.visible = false;
    crossing.add(mesh);
    return { mesh, spec };
  });

  // Scratch vectors for zero-allocation update.
  const impactLocal = new T.Vector3(Math.sin(IMPACT_THETA) * ORBIT_R, 0.06, Math.cos(IMPACT_THETA) * ORBIT_R);
  const startA = new T.Vector3(2.96, 0.56, 2.32);
  const startB = new T.Vector3(1.38, -0.66, 3.68);
  const tmpDir = new T.Vector3();
  const unitX = new T.Vector3(1, 0, 0);
  const qInv = new T.Quaternion();

  let isComets = false;
  let baseDepth = 0.28;
  let stageRoll = -0.08;

  return {
    group,
    cam: { dist: 11.4, fov: 38, elev: 0.06, az: 0.02, shiftX: 0.22, shiftY: -0.03, driftAz: 0.025, driftEl: 0.008 },
    minScaleZoom: 0.88,
    maxScaleZoom: 1.40,
    lens: { bloom: 0.26, exposure: 0.98, knee: 0.74, sky: 0.42 },
    configure(rc) {
      const rnd = makeSeededRng(kit, rc, 0x1a2b3c4d);
      const sceneCfg = rc?.raw?.scene;
      isComets = typeof sceneCfg?.comets === 'boolean' ? sceneCfg.comets : false;
      baseDepth = clamp(rc?.gDepth ?? 0.28, 0.03, 0.92);

      const pal = star.applyCase(rc);
      star.setRenderOrder(2, 3);
      star.setRadius(1.36 * clamp(pal.radiusMul, 0.82, 1.15));
      starColU.value.copy(pal.cHigh || pal.mid);

      stageRoll = (rnd() - 0.5) * 0.22 - 0.06;
      const icyVal = isComets ? 1.0 : 0.0;
      bodyAMat.uniforms.uIcy.value = icyVal;
      bodyBMat.uniforms.uIcy.value = icyVal;
      fragMat.uniforms.uIcy.value = icyVal;
      flashMat.uniforms.uIcy.value = icyVal;
      dropMat.uniforms.uIcy.value = icyVal;
      arcCoreBackMat.uniforms.uIcy.value = icyVal;
      arcCoreFrontMat.uniforms.uIcy.value = icyVal;
      arcHazeFrontMat.uniforms.uIcy.value = icyVal;
      sparkMat.uniforms.uIcy.value = icyVal;
      dustPtsMat.uniforms.uIcy.value = icyVal;
    },
    getStar: () => star,
    update(phase, time, flux, camera, height, _width, _widescreen, orbit) {
      const p = safePhase(phase);
      const t = safeTime(time, orbit);
      const h = safeHeight(height);
      animTimeU.value = t;

      star.body.rotation.y = t * star.profile.rotSpeed;
      star.update(t, camera, h);
      star.body.getWorldPosition(starPosU.value);

      orientCrossing(crossing, orbit, stageRoll, 0.055);
      const { densityGain } = updateDustFromFlux(flux, baseDepth, scatterColU.value, veilTintU.value);

      // Calm fade-in/fade-out inside first and last 6% so phase 1 meets phase 0 seamlessly.
      const enterFade = smoothstep(0.0, 0.06, p);
      // The film lets the dust come up slowly, and leaves out the rocks as long as only fine dust is told: dust = { shown, rocks }, 0 to 1.
      const { shown = 1, rocks = 1 } = orbit?.dust ?? {}, exitFade = smoothstep(1.0, 0.94, p) * shown;

      // Phase 0..0.26: Two bodies approach along crossing foreground paths.
      const preImpact = p < IMPACT_PHASE;
      const approachU = clamp(p / IMPACT_PHASE, 0, 1);
      const sizeMul = isComets ? 0.62 : 1.0;

      bodyA.visible = preImpact && enterFade > 0.005;
      bodyB.visible = preImpact && enterFade > 0.005;
      if (preImpact) {
        const easeA = approachU * (0.86 + 0.14 * approachU);
        const easeB = approachU * (0.80 + 0.20 * approachU);
        bodyA.position.lerpVectors(startA, impactLocal, easeA);
        bodyA.position.y += Math.sin(approachU * Math.PI) * 0.14;
        bodyB.position.lerpVectors(startB, impactLocal, easeB);
        bodyB.position.y -= Math.sin(approachU * Math.PI) * 0.10;

        bodyA.scale.setScalar(0.24 * sizeMul);
        bodyB.scale.setScalar(0.155 * sizeMul);
        bodyA.rotation.set(0.35 + p * 2.1 + t * 0.14, 0.8 + p * 3.0 + t * 0.22, 0.15);
        bodyB.rotation.set(-0.5 + p * 3.4 + t * 0.26, 1.4 - p * 2.6 - t * 0.18, 0.4);

        // Faint molten cracks awaken on the larger rocky body as it nears impact.
        bodyAMat.uniforms.uCrackGlow.value = isComets ? 0 : smoothstep(0.12, 0.25, p) * 0.72;
        bodyBMat.uniforms.uCrackGlow.value = 0;
        bodyAMat.uniforms.uFade.value = enterFade;
        bodyBMat.uniforms.uFade.value = enterFade;

        pair.sample(camera, star.body, bodyA, star.body.scale.x, 0.24);
        bodyA.renderOrder = pair.front ? 5 : 1;
        pair.sample(camera, star.body, bodyB, star.body.scale.x, 0.16);
        bodyB.renderOrder = pair.front ? 5 : 1;
      }

      // Short bluish-white tails away from the star before meeting when comets = true.
      const showPreTails = isComets && preImpact && enterFade > 0.005;
      tailAGroup.visible = showPreTails;
      tailBGroup.visible = showPreTails;
      if (showPreTails) {
        const tailOp = enterFade * (1.0 - smoothstep(0.24, 0.26, p)) * 0.56;
        tailAMat.uniforms.uOpacity.value = tailOp;
        tailBMat.uniforms.uOpacity.value = tailOp * 0.84;

        tailAGroup.position.copy(bodyA.position);
        tmpDir.copy(bodyA.position).normalize();
        tailAGroup.quaternion.setFromUnitVectors(unitX, tmpDir);
        tailAGroup.scale.set(1.25, 0.22, 0.22);

        tailBGroup.position.copy(bodyB.position);
        tmpDir.copy(bodyB.position).normalize();
        tailBGroup.quaternion.setFromUnitVectors(unitX, tmpDir);
        tailBGroup.scale.set(0.95, 0.17, 0.17);
      }

      // Brief 0.03-long white-orange flash at phase 0.26.
      const flashU = (p - 0.254) / 0.030;
      const flashStrength = (flashU > 0 && flashU < 1)
        ? Math.sin(flashU * Math.PI) * Math.pow(Math.max(1.0 - flashU * 0.45, 0.001), 1.4)
        : 0;
      flashMesh.visible = flashStrength > 0.004;
      if (flashMesh.visible) {
        flashMesh.position.copy(impactLocal);
        const flashSz = (0.65 + 0.85 * Math.sin(flashU * Math.PI)) * (isComets ? 0.78 : 1.0);
        flashMesh.scale.setScalar(flashSz);
        if (camera) {
          crossing.getWorldQuaternion(qInv).invert();
          flashMesh.quaternion.copy(qInv).multiply(camera.quaternion);
        }
        flashMat.uniforms.uStrength.value = flashStrength;
      }

      // Post-impact expanding molten ring, sheared dust arc, particles, and tumbling fragments.
      const age = Math.max(0, p - IMPACT_PHASE);
      dropPts.visible = age > 0 && age < 0.18 && rocks * exitFade > 0.004;
      dropMat.uniforms.uOrigin.value.copy(impactLocal);
      dropMat.uniforms.uAge.value = age;
      dropMat.uniforms.uH.value = h;

      const postVis = age > 0.002 && exitFade > 0.004;
      arcCoreBack.visible = postVis;
      arcCoreFront.visible = postVis;
      arcHazeFront.visible = postVis;
      sparkPts.visible = postVis && age < 0.34 && rocks > 0.004;
      dustPts.visible = postVis;

      arcCoreBackMat.uniforms.uAge.value = age;
      arcCoreFrontMat.uniforms.uAge.value = age;
      arcHazeFrontMat.uniforms.uAge.value = age;
      arcCoreBackMat.uniforms.uHot.value = arcCoreFrontMat.uniforms.uHot.value = arcHazeFrontMat.uniforms.uHot.value = rocks;
      arcCoreBackMat.uniforms.uEndFade.value = exitFade;
      arcCoreFrontMat.uniforms.uEndFade.value = exitFade;
      arcHazeFrontMat.uniforms.uEndFade.value = exitFade;
      arcCoreBackMat.uniforms.uDensityGain.value = densityGain;
      arcCoreFrontMat.uniforms.uDensityGain.value = densityGain;
      arcHazeFrontMat.uniforms.uDensityGain.value = densityGain;

      sparkMat.uniforms.uAge.value = age;
      sparkMat.uniforms.uEndFade.value = exitFade;
      sparkMat.uniforms.uH.value = h;

      dustPtsMat.uniforms.uAge.value = age;
      dustPtsMat.uniforms.uEndFade.value = exitFade;
      dustPtsMat.uniforms.uH.value = h;
      dustPtsMat.uniforms.uDensityGain.value = densityGain;

      // Surviving large tumbling rocks sheared out along the orbit.
      const fragFade = smoothstep(0.015, 0.06, age) * exitFade * rocks;
      fragMat.uniforms.uFade.value = fragFade;
      fragMat.uniforms.uCrackGlow.value = isComets ? 0 : (1.0 - smoothstep(0.02, 0.16, age)) * 0.95;
      for (let i = 0; i < fragments.length; i++) {
        const { mesh, spec } = fragments[i];
        mesh.visible = postVis && fragFade > 0.01;
        if (!mesh.visible) continue;
        const spread = 1.0 - Math.exp(-age * 6.5);
        const r = ORBIT_R + spec.dr * spread * (0.85 + 0.55 * age);
        const omega = OMEGA0 * Math.pow(ORBIT_R / Math.max(r, 1.8), 1.5);
        const theta = IMPACT_THETA + omega * age + spec.dAng * spread;
        const y = impactLocal.y * (1.0 - spread * 0.5) + spec.dy * spread * (0.7 + 0.6 * age);
        mesh.position.set(Math.sin(theta) * r, y, Math.cos(theta) * r);
        mesh.scale.setScalar(spec.scale * sizeMul * (0.55 + 0.45 * spread));
        mesh.rotation.set(
          spec.seed * 0.1 + age * 4.5 * spec.spin[0] + t * 0.18 * spec.spin[0],
          spec.seed * 0.2 + age * 4.5 * spec.spin[1] + t * 0.18 * spec.spin[1],
          age * 4.5 * spec.spin[2] + t * 0.18 * spec.spin[2]
        );
        pair.sample(camera, star.body, mesh, star.body.scale.x, spec.scale);
        mesh.renderOrder = pair.front ? 6 : 1;
      }
    }
  };
}

// ===========================================================================
// 2. breaking-planet: A planet falling apart
// ===========================================================================

function buildBreakingPlanetStage(kit, lean, track) {
  const { makeStarMesh, makeOrbitRing, makeDiscPair, makeRockGeometry, GLSL_NOISE, PALETTE, clamp, lerp, smoothstep, mulberry32 } = kit;
  const fbm = lean ? 'fbm3' : 'fbm4';
  const group = new T.Group();
  group.name = 'Stage: breaking-planet';

  const star = makeStarMesh({
    radius: 1.32,
    bpRp: 1.22,
    lean,
    name: 'Breaking-Planet Host Star',
    seed: 6103,
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  group.add(star.root);

  const crossing = new T.Group();
  crossing.name = 'Breaking-Planet Crossing Frame';
  group.add(crossing);

  const ORBIT_R = 2.68;
  const PLANET_R = 0.25;

  crossing.add(makeOrbitRing(ORBIT_R, ORBIT_R, {
    segments: 200,
    color: PALETTE.ivory,
    opacity: 0.13,
    dashed: true,
    dashCount: 52,
    dashDuty: 0.42,
    renderOrder: 1,
    name: 'Breaking-Planet Orbit',
    track
  }));

  const pair = makeDiscPair();
  const starPosU = { value: new T.Vector3() };
  const starColU = { value: new T.Color('#FFC884') };
  const scatterColU = { value: new T.Color(1.16, 0.44, 0.14) };
  const veilTintU = { value: new T.Color(0.06, 0.024, 0.013) };
  const animTimeU = { value: 0 };
  const crumbleU = { value: 0.2 };
  const headAngleU = { value: 0 };

  // Spherical rocky world with subtle geological relief (keeps a true planetary silhouette).
  const planetGeo = track(new T.IcosahedronGeometry(PLANET_R, lean ? 3 : 4));
  {
    const pAttr = planetGeo.getAttribute('position');
    const rnd = mulberry32(6127);
    const p1 = rnd() * TAU, p2 = rnd() * TAU;
    for (let i = 0; i < pAttr.count; i++) {
      const x = pAttr.getX(i), y = pAttr.getY(i), z = pAttr.getZ(i);
      const len = Math.hypot(x, y, z) || 1;
      const nx = x / len, ny = y / len, nz = z / len;
      const disp = 1.0
        + 0.032 * Math.sin(3.4 * nx - 2.6 * ny + 2.9 * nz + p1)
        + 0.020 * Math.cos(7.2 * nz + 5.1 * nx - 6.3 * ny + p2);
      pAttr.setXYZ(i, nx * PLANET_R * disp, ny * PLANET_R * disp, nz * PLANET_R * disp);
    }
    planetGeo.computeVertexNormals();
  }

  const planetMat = track(new T.ShaderMaterial({
    name: 'Crumbling Rocky Planet',
    uniforms: {
      uStarPos: starPosU,
      uStarCol: starColU,
      uTime: animTimeU,
      uCrumble: crumbleU
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uStarPos;
      uniform vec3 uStarCol;
      uniform float uTime;
      uniform float uCrumble;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;

      ${GLSL_NOISE}

      void main() {
        vec3 wn = normalize(vWorldNormal);
        vec3 toStar = normalize(uStarPos - vWorldPos);
        vec3 toCam = normalize(cameraPosition - vWorldPos);

        float ndl = dot(wn, toStar);
        float ndv = clamp(dot(wn, toCam), 0.0, 1.0);
        float dayMask = smoothstep(-0.12, 0.85, ndl);
        float subSolar = pow(max(ndl, 0.0001), 1.45) * step(0.0, ndl);

        // Cracked rocky crust: sharp glowing magma rifts widen as the planet crumbles.
        vec3 sp = vLocalDir * 4.4;
        float warp = fbm3(sp * 0.9 + vec3(2.1, -1.7, 3.4));
        float r1 = 1.0 - abs(snoise(sp + vec3(warp * 0.55)));
        float r2 = 1.0 - abs(snoise(sp * 2.15 + vec3(5.4, -3.2, 1.9)));
        float crackSharp = mix(11.5, 6.2, uCrumble);
        float crackMain = pow(clamp(r1, 0.0001, 1.0), crackSharp);
        float crackFine = pow(clamp(r2, 0.0001, 1.0), 13.0) * (0.45 + 0.55 * uCrumble);
        float cracks = clamp(crackMain + crackFine * 0.72, 0.0, 1.0);

        float rockTex = 0.78 + 0.22 * snoise(vLocalDir * 11.0);
        vec3 basalt = vec3(0.022, 0.018, 0.019) * rockTex;
        vec3 litRock = vec3(0.18, 0.12, 0.085) * rockTex * uStarCol * (0.25 + 1.55 * dayMask);

        // Blazing molten silicate day side cooling across the terminator.
        vec3 magmaCore = vec3(1.58, 0.78, 0.24);
        vec3 magmaMid = vec3(1.08, 0.28, 0.045);
        vec3 magmaCool = vec3(0.56, 0.10, 0.018);

        float dayLava = smoothstep(0.18, 0.88, ndl) * clamp(0.45 + 0.65 * warp, 0.0, 1.0);
        vec3 dayGlow = mix(magmaMid, magmaCore, subSolar) * dayLava * 1.15;

        // Cracks glow brightest on the day side and remain visibly ember-lit into the dark night side.
        float crackVis = mix(0.28 + 0.44 * uCrumble, 1.35, dayMask);
        vec3 crackCol = mix(magmaCool, mix(magmaMid, magmaCore, subSolar), clamp(dayMask * 0.85 + uCrumble * 0.22, 0.0, 1.0));
        float pulse = 0.90 + 0.10 * sin(uTime * 1.6 + vLocalDir.y * 6.0);

        // Subtle backlit sublimating dust rim around the planet's limb.
        float rim = pow(max(1.0 - ndv, 0.0001), 4.4);
        float backRim = rim * smoothstep(-0.35, 0.45, ndl);
        vec3 rimGlow = vec3(1.08, 0.50, 0.16) * backRim * (0.55 + 0.45 * uCrumble);

        vec3 col = mix(basalt, litRock, dayMask) + dayGlow + crackCol * cracks * crackVis * pulse + rimGlow;
        gl_FragColor = vec4(min(col, vec3(2.1)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const planet = new T.Mesh(planetGeo, planetMat);
  planet.name = 'Crumbling Planet Body';
  crossing.add(planet);

  // Sculpted jagged chunks lifting off the crumbling world (more and larger after phase 0.4).
  const chunkSpecs = [
    // Early small spalls
    { onset: 0.10, scale: 0.032, lag: 0.24, out: 0.11, vy: 0.07, spin: [0.6, 0.8, 0.4], seed: 6201 },
    { onset: 0.18, scale: 0.036, lag: 0.36, out: 0.16, vy: -0.09, spin: [-0.5, 0.7, 0.5], seed: 6211 },
    { onset: 0.28, scale: 0.042, lag: 0.28, out: 0.14, vy: 0.12, spin: [0.8, -0.4, 0.6], seed: 6219 },
    // Larger post-0.4 crumbling pieces
    { onset: 0.40, scale: 0.068, lag: 0.16, out: 0.09, vy: 0.13, spin: [0.45, 0.72, -0.38], seed: 6229 },
    { onset: 0.42, scale: 0.074, lag: 0.22, out: 0.15, vy: -0.11, spin: [-0.62, 0.38, 0.55], seed: 6247 },
    { onset: 0.45, scale: 0.058, lag: 0.32, out: 0.20, vy: 0.05, spin: [0.54, -0.68, 0.41], seed: 6257 },
    { onset: 0.48, scale: 0.064, lag: 0.26, out: 0.18, vy: -0.15, spin: [-0.36, -0.64, 0.70], seed: 6263 },
    { onset: 0.52, scale: 0.080, lag: 0.19, out: 0.12, vy: 0.16, spin: [0.68, 0.35, -0.52], seed: 6271 },
    { onset: 0.56, scale: 0.056, lag: 0.40, out: 0.26, vy: -0.06, spin: [-0.58, 0.62, -0.34], seed: 6287 },
    { onset: 0.62, scale: 0.066, lag: 0.34, out: 0.22, vy: 0.11, spin: [0.42, -0.55, 0.66], seed: 6299 }
  ];

  const chunkMat = track(new T.ShaderMaterial({
    name: 'Lifted Planet Fragments',
    uniforms: {
      uStarPos: starPosU,
      uStarCol: starColU,
      uCrumble: crumbleU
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
      uniform vec3 uStarCol;
      uniform float uCrumble;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vec3 wn = normalize(vWorldNormal);
        vec3 toStar = normalize(uStarPos - vWorldPos);
        vec3 toCam = normalize(cameraPosition - vWorldPos);
        float ndl = dot(wn, toStar);
        float diff = pow(max(ndl, 0.0001), 0.9) * step(0.0, ndl);
        float rim = pow(max(1.0 - clamp(dot(wn, toCam), 0.0, 1.0), 0.0001), 3.0) * smoothstep(-0.2, 0.5, ndl);
        vec3 dark = vec3(0.015, 0.012, 0.013);
        vec3 lit = vec3(0.22, 0.15, 0.11) * uStarCol * diff + vec3(1.15, 0.42, 0.10) * pow(max(ndl, 0.0001), 2.4) * step(0.0, ndl) * 0.65;
        vec3 glow = vec3(1.05, 0.46, 0.14) * rim * (0.45 + 0.35 * uCrumble);
        gl_FragColor = vec4(min(dark + lit + glow, vec3(2.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));

  const chunks = chunkSpecs.map((spec, idx) => {
    const geo = makeRockGeometry(lean ? 1 : 2, spec.seed, 4, track);
    const mesh = new T.Mesh(geo, chunkMat);
    mesh.name = `Lifted Piece ${idx}`;
    crossing.add(mesh);
    return { mesh, spec };
  });

  // Long sweeping curved dust tail behind the planet along the orbit and slightly outward.
  // Split into back (-1) and front (+1) passes so the curved tail sorts cleanly behind and in front of the star.
  function makeTailGeo(segs) {
    const geo = track(new T.BufferGeometry());
    const verts = (segs + 1) * 2;
    const pos = new Float32Array(verts * 3);
    const param = new Float32Array(verts * 3); // (s in 0..1, side -1..1, width)
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      const w = lerp(0.15, 0.78, Math.pow(s, 0.76));
      for (let j = 0; j < 2; j++) {
        const vi = i * 2 + j;
        param[vi * 3] = s;
        param[vi * 3 + 1] = j === 0 ? -1 : 1;
        param[vi * 3 + 2] = w;
      }
      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aParam', new T.BufferAttribute(param, 3));
    geo.setIndex(idx);
    geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 6.0);
    return geo;
  }

  const tailGeo = makeTailGeo(lean ? 56 : 104);
  const tailMats = [];

  function addTailLayer(label, halfSign, tiltRad, lengthRad, densityMul, seedOff, renderOrder) {
    const mat = track(new T.ShaderMaterial({
      name: `Breaking-Planet Tail ${label}`,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.NormalBlending,
      uniforms: {
        uHeadAngle: headAngleU,
        uTime: animTimeU,
        uHalf: { value: halfSign },
        uTilt: { value: tiltRad },
        uLength: { value: lengthRad },
        uCrumble: crumbleU,
        uStarPos: starPosU,
        uStarCol: starColU,
        uScatterCol: scatterColU,
        uVeilTint: veilTintU,
        uDensityGain: { value: 1.0 },
        uDensityMul: { value: densityMul },
        uSeed: { value: seedOff }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aParam;
        uniform float uHeadAngle;
        uniform float uTilt;
        uniform float uLength;
        uniform float uCrumble;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          float s = aParam.x;
          float side = aParam.y;
          float w = aParam.z * (0.88 + 0.34 * uCrumble);
          // Trailing behind the planet (decreasing theta) and curving gently outward via radiation pressure.
          float len = uLength * (0.86 + 0.24 * uCrumble);
          float ang = uHeadAngle - s * len;
          float r = ${ORBIT_R.toFixed(3)} * (1.0 + 0.18 * pow(max(s, 0.0001), 1.35));
          vec3 pt = vec3(sin(ang) * r, 0.0, cos(ang) * r);
          vec3 radDir = vec3(sin(ang), 0.0, cos(ang));
          vec3 vertDir = vec3(0.0, 1.0, 0.0);
          vec3 crossDir = radDir * cos(uTilt) + vertDir * sin(uTilt);
          pt += crossDir * (side * w);

          vUv = vec2(s, side * 0.5 + 0.5);
          vec4 wp = modelMatrix * vec4(pt, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uHalf;
        uniform float uCrumble;
        uniform vec3 uStarPos;
        uniform vec3 uStarCol;
        uniform vec3 uScatterCol;
        uniform vec3 uVeilTint;
        uniform float uDensityGain;
        uniform float uDensityMul;
        uniform float uSeed;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        ${GLSL_NOISE}

        void main() {
          vec3 toCam = normalize(cameraPosition - uStarPos);
          float sideZ = dot(vWorldPos - uStarPos, toCam);
          float splitW = smoothstep(-0.30, 0.30, sideZ * uHalf);
          if (splitW < 0.005) discard;

          float s = vUv.x;
          float v = (vUv.y - 0.5) * 2.0;

          // Torn filamentary dust streamers blown away from the crumbling crust.
          vec3 np = vec3(s * 7.5 - uTime * 0.14 + uSeed, v * 3.8, s * 2.2 + uSeed * 0.5);
          float warp = fbm3(np * 0.8);
          float f1 = ${fbm}(np + vec3(warp * 0.55, warp * 0.35, 0.0));
          float f2 = snoise(np * 2.5 + vec3(3.7, -4.1, 1.4));

          // Sharp dense front right behind the planet, soft frayed wispy end.
          float front = smoothstep(0.0, 0.028, s);
          float tailFade = pow(max(1.0 - s, 0.0001), 1.42);
          float vEroded = abs(v) + f1 * 0.26 * smoothstep(0.04, 0.55, s);
          float across = exp(-vEroded * vEroded * 3.4) * (1.0 - smoothstep(0.70, 1.0, abs(v)));

          float strand = clamp(0.50 + 0.56 * f1 + 0.24 * f2, 0.04, 1.45);
          float headDense = exp(-s * 7.5) * exp(-v * v * 2.8) * 1.15;
          float tau = (front * tailFade * across * strand * 1.35 + headDense) * uDensityGain * uDensityMul * (0.78 + 0.44 * uCrumble);
          float alpha = clamp((1.0 - exp(-tau)) * splitW, 0.0, 0.90);
          if (alpha < 0.005) discard;

          vec3 starToP = normalize(vWorldPos - uStarPos);
          vec3 pToCam = normalize(cameraPosition - vWorldPos);
          float cosTheta = dot(starToP, pToCam);
          float fwd = pow(clamp(cosTheta * 0.5 + 0.5, 0.0001, 1.0), 5.2);
          float graze = pow(max(cosTheta, 0.0001), 9.0) * step(0.0, cosTheta);
          float rim = tau * exp(-tau * 1.35) * 2.4;

          vec3 soot = vec3(0.007, 0.005, 0.005);
          vec3 col = mix(uVeilTint, soot, clamp(tau * 0.82, 0.0, 0.96));
          col += uScatterCol * rim * (0.18 + 0.92 * fwd);
          col += mix(uScatterCol, uStarCol, 0.35) * exp(-tau * 1.7) * graze * 0.22;
          // Warm glowing mineral vapour right near the hot planet head.
          col += vec3(1.05, 0.44, 0.14) * exp(-s * 14.0) * exp(-v * v * 3.2) * (0.28 + 0.26 * uCrumble);

          gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(1.85)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    const mesh = new T.Mesh(tailGeo, mat);
    mesh.name = `Breaking-Planet Tail ${label}`;
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    mesh.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
    crossing.add(mesh);
    tailMats.push(mat);
  }

  addTailLayer('Plane Back', -1.0, 0.14, 2.35, 1.05, 1.4, 1);
  addTailLayer('Vert Back', -1.0, Math.PI * 0.5 + 0.14, 2.20, 0.85, 6.8, 1);
  addTailLayer('Plane Front', 1.0, 0.14, 2.35, 1.05, 1.4, 5);
  addTailLayer('Vert Front', 1.0, Math.PI * 0.5 + 0.14, 2.20, 0.85, 6.8, 6);

  // GPU Particle Layer: Crumbling rock dust and mineral debris streaming along the tail.
  const debrisCount = lean ? 1000 : 2200;
  const dRnd = mulberry32(6311);
  const dPos = new Float32Array(debrisCount * 3);
  const dSeed = new Float32Array(debrisCount * 4); // (s0, radJ, vertJ, size)
  const dMeta = new Float32Array(debrisCount * 2); // (post04Weight, phaseSeed)
  for (let i = 0; i < debrisCount; i++) {
    const s0 = Math.pow(dRnd(), 1.65);
    const spread = 0.06 + s0 * 0.54;
    dSeed[i * 4] = s0;
    dSeed[i * 4 + 1] = (dRnd() - 0.5) * 2.0 * spread;
    dSeed[i * 4 + 2] = (dRnd() - 0.5) * 1.65 * spread;
    const isLate = dRnd() > 0.45 ? 1.0 : 0.0;
    dSeed[i * 4 + 3] = (0.022 + Math.pow(dRnd(), 2.6) * 0.065) * (isLate > 0.5 ? 1.45 : 0.85);
    dMeta[i * 2] = isLate;
    dMeta[i * 2 + 1] = dRnd() * TAU;
  }
  const debrisGeo = track(new T.BufferGeometry());
  debrisGeo.setAttribute('position', new T.BufferAttribute(dPos, 3));
  debrisGeo.setAttribute('aSeed', new T.BufferAttribute(dSeed, 4));
  debrisGeo.setAttribute('aMeta', new T.BufferAttribute(dMeta, 2));
  debrisGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 6.0);

  const debrisMat = track(new T.ShaderMaterial({
    name: 'Breaking-Planet Debris Grains',
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uHeadAngle: headAngleU,
      uTime: animTimeU,
      uCrumble: crumbleU,
      uH: { value: 900 },
      uStarPos: starPosU,
      uScatterCol: scatterColU,
      uVeilTint: veilTintU
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute vec2 aMeta;
      uniform float uHeadAngle;
      uniform float uTime;
      uniform float uCrumble;
      uniform float uH;
      uniform vec3 uStarPos;
      uniform vec3 uScatterCol;
      uniform vec3 uVeilTint;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float s = fract(aSeed.x + uTime * 0.022);
        float len = 2.45 * (0.86 + 0.24 * uCrumble);
        float ang = uHeadAngle - s * len;
        float r = ${ORBIT_R.toFixed(3)} * (1.0 + 0.19 * pow(max(s, 0.0001), 1.35)) + aSeed.y * (0.65 + 0.55 * s);
        float y = aSeed.z * (0.65 + 0.55 * s) + 0.025 * sin(uTime * 0.6 + aMeta.y);
        vec3 p = vec3(sin(ang) * r, y, cos(ang) * r);

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec3 starToP = normalize(wp.xyz - uStarPos);
        vec3 pToCam = normalize(cameraPosition - wp.xyz);
        float fwd = pow(clamp(dot(starToP, pToCam) * 0.5 + 0.5, 0.0001, 1.0), 4.0);

        float hot = exp(-s * 11.0);
        vColor = mix(uVeilTint * 0.5 + uScatterCol * (0.16 + 0.34 * fwd), vec3(1.18, 0.52, 0.16), hot * 0.65);

        float lateVis = mix(1.0, smoothstep(0.22, 0.78, uCrumble), aMeta.x);
        float fade = smoothstep(0.0, 0.03, s) * pow(max(1.0 - s, 0.0001), 1.15);
        vAlpha = fade * lateVis * 0.66;

        vec4 mv = viewMatrix * wp;
        float sz = aSeed.w * (1.0 + 0.35 * uCrumble * aMeta.x);
        gl_PointSize = clamp(sz * uH / max(0.8, -mv.z), 1.2, 6.8);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.006) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 4.4) * (1.0 - smoothstep(0.65, 1.0, sqrt(r2)));
        gl_FragColor = vec4(vColor, clamp(g * vAlpha, 0.0, 0.78));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const debrisPts = new T.Points(debrisGeo, debrisMat);
  debrisPts.name = 'Breaking-Planet Dust Grains';
  debrisPts.renderOrder = 6;
  debrisPts.frustumCulled = false;
  debrisPts.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  crossing.add(debrisPts);

  let baseDepth = 0.08;
  let stageRoll = -0.11;

  return {
    group,
    cam: { dist: 9.2, fov: 38, elev: 0.09, az: 0.03, shiftX: 0.21, shiftY: -0.02, driftAz: 0.028, driftEl: 0.010 },
    minScaleZoom: 0.88,
    maxScaleZoom: 1.38,
    lens: { bloom: 0.27, exposure: 0.98, knee: 0.74, sky: 0.42 },
    configure(rc) {
      const rnd = makeSeededRng(kit, rc, 0x2b4c6d8e);
      baseDepth = clamp(rc?.gDepth ?? 0.08, 0.02, 0.88);
      const pal = star.applyCase(rc);
      star.setRenderOrder(2, 3);
      star.setRadius(1.30 * clamp(pal.radiusMul, 0.85, 1.12));
      starColU.value.copy(pal.cHigh || pal.mid);
      stageRoll = (rnd() - 0.5) * 0.24 - 0.08;
    },
    getStar: () => star,
    update(phase, time, flux, camera, height, _width, _widescreen, orbit) {
      const p = safePhase(phase);
      const t = safeTime(time, orbit);
      const h = safeHeight(height);
      animTimeU.value = t;

      star.body.rotation.y = t * star.profile.rotSpeed;
      star.update(t, camera, h);
      star.body.getWorldPosition(starPosU.value);

      // Slight inclination keeps the whole planet clearly inside the stellar disc at phase 0.5.
      orientCrossing(crossing, orbit, stageRoll, 0.052);
      const { densityGain } = updateDustFromFlux(flux, baseDepth, scatterColU.value, veilTintU.value);

      // Full 360-deg periodic orbit: behind star at phase 0/1, crossing front centre at phase 0.5.
      const theta = (p - 0.5) * TAU;
      headAngleU.value = theta;

      // Crumbling intensifies strongly after phase 0.4, then settles smoothly while behind the star near 1.0.
      const rampUp = smoothstep(0.36, 0.56, p);
      const settleBack = 1.0 - smoothstep(0.91, 0.99, p);
      const crumble = 0.20 + 0.80 * rampUp * settleBack;
      crumbleU.value = crumble;

      planet.position.set(Math.sin(theta) * ORBIT_R, 0, Math.cos(theta) * ORBIT_R);
      // Tidally locked world keeping its molten day side facing the star.
      planet.rotation.set(0, theta, 0);
      pair.sample(camera, star.body, planet, star.body.scale.x, PLANET_R);
      planet.renderOrder = pair.front ? 5 : 1;

      // Crumbling chunks peel off the surface and drift backward and slightly outward into the tail.
      for (let i = 0; i < chunks.length; i++) {
        const { mesh, spec } = chunks[i];
        const age = Math.max(0, p - spec.onset);
        const lift = smoothstep(0.0, 0.14, age) * settleBack;
        mesh.visible = lift > 0.015;
        if (!mesh.visible) continue;
        const drift = lift * (0.45 + 0.55 * smoothstep(0.0, 0.35, age));
        const cTheta = theta - spec.lag * (0.28 + 1.15 * drift);
        const cR = ORBIT_R + PLANET_R * 0.65 + spec.out * (0.35 + 1.45 * drift);
        const cY = spec.vy * (0.3 + 1.2 * drift);
        mesh.position.set(Math.sin(cTheta) * cR, cY, Math.cos(cTheta) * cR);
        mesh.scale.setScalar(spec.scale * (0.35 + 0.65 * lift));
        mesh.rotation.set(
          spec.seed * 0.1 + p * 5.2 * spec.spin[0] + t * 0.25 * spec.spin[0],
          spec.seed * 0.2 + p * 5.2 * spec.spin[1] + t * 0.25 * spec.spin[1],
          p * 5.2 * spec.spin[2] + t * 0.25 * spec.spin[2]
        );
        pair.sample(camera, star.body, mesh, star.body.scale.x, spec.scale);
        mesh.renderOrder = pair.front ? 5 : 1;
      }

      for (let i = 0; i < tailMats.length; i++) {
        tailMats[i].uniforms.uDensityGain.value = densityGain;
      }
      debrisMat.uniforms.uH.value = h;
    }
  };
}

// ===========================================================================
// 3. comet-swarm: A swarm of comets
// ===========================================================================

function buildCometSwarmStage(kit, lean, track) {
  const { makeStarMesh, makeDiscPair, GLSL_NOISE, clamp, lerp, smoothstep, mulberry32 } = kit;
  const fbm = lean ? 'fbm3' : 'fbm4';
  const group = new T.Group();
  group.name = 'Stage: comet-swarm';

  const star = makeStarMesh({
    radius: 1.28,
    bpRp: 0.56,
    lean,
    name: 'Comet-Swarm Host Star',
    seed: 7109,
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  group.add(star.root);

  const crossing = new T.Group();
  crossing.name = 'Comet-Swarm Crossing Frame';
  group.add(crossing);

  const MAX_COMETS = 11;
  const pair = makeDiscPair();
  const starPosU = { value: new T.Vector3() };
  const starColU = { value: new T.Color('#FFF2DC') };
  const scatterColU = { value: new T.Color(1.08, 0.46, 0.18) };
  const veilTintU = { value: new T.Color(0.065, 0.025, 0.015) };
  const starRadiusU = { value: 1.28 };
  const animTimeU = { value: 0 };

  // Shared curved dust-tail mesh (parameterized by s in 0..1 along tail, side in -1..1).
  function makeCometTailGeo(segs) {
    const geo = track(new T.BufferGeometry());
    const verts = (segs + 1) * 2;
    const pos = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      for (let j = 0; j < 2; j++) {
        const vi = i * 2 + j;
        uv[vi * 2] = s;
        uv[vi * 2 + 1] = j;
      }
      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 8.5);
    return geo;
  }

  const dustTailGeo = makeCometTailGeo(lean ? 18 : 30);
  const gasTailGeo = makeCometTailGeo(lean ? 12 : 20);
  const comaGeo = track(new T.PlaneGeometry(1, 1, 1, 1));

  // Analytical Barker equation solver for stretched near-parabolic Keplerian motion:
  // t + t^3 / 3 = M, giving natural acceleration near periapsis and slower travel far out.
  function solveBarker(M) {
    const w = 1.5 * M + Math.sqrt(1.0 + 2.25 * M * M);
    const a = Math.cbrt(w);
    return a - 1.0 / a;
  }

  const comets = [];
  for (let i = 0; i < MAX_COMETS; i++) {
    const cRoot = new T.Group();
    cRoot.name = `Swarm Comet ${i}`;
    crossing.add(cRoot);

    const headLocalU = { value: new T.Vector3() };
    const antiSunU = { value: new T.Vector3(0, 0, 1) };
    const trailDirU = { value: new T.Vector3(-1, 0, 0) };
    const tailLenU = { value: 2.5 };
    const opacityU = { value: 0.8 };
    const densityGainU = { value: 1.0 };

    // 1. Broad curved dust tail: sunlit dusty ochre against dark space, fine dark reddish veil in front of star.
    const dustMat = track(new T.ShaderMaterial({
      name: `Comet Dust Tail ${i}`,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.NormalBlending,
      uniforms: {
        uHead: headLocalU,
        uAntiSun: antiSunU,
        uTrailDir: trailDirU,
        uTailLen: tailLenU,
        uWidthStart: { value: 0.065 },
        uWidthEnd: { value: 0.72 },
        uOpacity: opacityU,
        uDensityGain: densityGainU,
        uTime: animTimeU,
        uSeed: { value: 3.7 + i * 7.13 },
        uStarPos: starPosU,
        uStarRadius: starRadiusU,
        uStarCol: starColU,
        uScatterCol: scatterColU,
        uVeilTint: veilTintU
      },
      vertexShader: /* glsl */ `
        uniform vec3 uHead;
        uniform vec3 uAntiSun;
        uniform vec3 uTrailDir;
        uniform float uTailLen;
        uniform float uWidthStart;
        uniform float uWidthEnd;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          float s = uv.x;
          float side = uv.y * 2.0 - 1.0;
          // Curves smoothly from anti-solar radiation push at head toward trailing orbital path.
          vec3 dir = normalize(mix(uAntiSun, uTrailDir, clamp(s * 0.62, 0.0, 0.75)));
          vec3 spine = uHead + uAntiSun * (s * uTailLen * (1.0 - 0.28 * s)) + uTrailDir * (s * s * uTailLen * 0.56);

          // Billboard cross axis in local space so the broad dust fan reads richly from every angle.
          vec3 wpSpine = (modelMatrix * vec4(spine, 1.0)).xyz;
          vec3 viewDirWorld = normalize(cameraPosition - wpSpine);
          vec3 dirWorld = normalize(mat3(modelMatrix) * dir);
          vec3 rightW = cross(dirWorld, viewDirWorld);
          float rl = length(rightW);
          rightW = rl > 0.001 ? rightW / rl : vec3(0.0, 1.0, 0.0);

          float w = mix(uWidthStart, uWidthEnd, pow(max(s, 0.0001), 0.72)) * (0.7 + 0.3 * clamp(uTailLen / 3.0, 0.4, 1.3));
          vec3 wp = wpSpine + rightW * (side * w);
          vWorldPos = wp;
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform float uDensityGain;
        uniform float uTime;
        uniform float uSeed;
        uniform vec3 uStarPos;
        uniform float uStarRadius;
        uniform vec3 uStarCol;
        uniform vec3 uScatterCol;
        uniform vec3 uVeilTint;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        ${GLSL_NOISE}

        void main() {
          if (uOpacity < 0.004) discard;
          float s = vUv.x;
          float v = (vUv.y - 0.5) * 2.0;

          vec3 np = vec3(s * 5.2 - uTime * 0.16 + uSeed, v * 2.6, uSeed * 0.4);
          float n1 = ${fbm}(np);
          float n2 = snoise(np * 2.4 + vec3(2.3, -1.9, 4.1));
          float wisp = clamp(0.56 + 0.48 * n1 + 0.20 * n2, 0.08, 1.35);

          float vDist = abs(v) + n1 * 0.22 * smoothstep(0.05, 0.65, s);
          float across = exp(-vDist * vDist * 3.8) * (1.0 - smoothstep(0.70, 1.0, abs(v)));
          float along = smoothstep(0.0, 0.045, s) * pow(max(1.0 - s, 0.0001), 1.38);

          // Check whether this dust fragment lies along the sightline in front of the star disc.
          vec3 camToP = vWorldPos - cameraPosition;
          vec3 camToS = uStarPos - cameraPosition;
          float dP = length(camToP);
          float dS = max(length(camToS), 0.001);
          vec3 rayP = camToP / max(dP, 0.001);
          vec3 rayS = camToS / dS;
          float sinAng = length(cross(rayP, rayS));
          float starSin = clamp(uStarRadius / dS, 0.01, 0.95);
          float inFront = smoothstep(0.0, 0.45, dS - dP);
          float onStar = inFront * (1.0 - smoothstep(starSin * 0.78, starSin * 1.18, sinAng));

          float baseTau = across * along * wisp * uOpacity * (0.44 + 1.90 * onStar * uDensityGain);
          float alpha = clamp(1.0 - exp(-baseTau * 1.45), 0.0, 0.80);
          if (alpha < 0.005) discard;

          // Sunlit warm-ochre dust against dark space; fine dark slightly reddish veil across the star.
          vec3 sunlit = mix(vec3(0.30, 0.23, 0.16), uStarCol * 0.42, 0.35) * (0.45 + 0.55 * (1.0 - s)) * wisp;
          vec3 darkVeil = mix(uVeilTint * 1.15, uScatterCol * 0.20, clamp(exp(-baseTau * 1.4), 0.0, 1.0));
          vec3 col = mix(sunlit, darkVeil, onStar * 0.92);

          gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(1.4)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    const dustMesh = new T.Mesh(dustTailGeo, dustMat);
    dustMesh.name = `Comet Dust Tail ${i}`;
    dustMesh.frustumCulled = false;
    dustMesh.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
    cRoot.add(dustMesh);

    // 2. Thin straight bluish-white gas (ion) tail strictly anti-solar.
    const gasMat = track(new T.ShaderMaterial({
      name: `Comet Gas Tail ${i}`,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        uHead: headLocalU,
        uAntiSun: antiSunU,
        uTailLen: tailLenU,
        uOpacity: opacityU,
        uTime: animTimeU,
        uSeed: { value: 19.1 + i * 5.3 }
      },
      vertexShader: /* glsl */ `
        uniform vec3 uHead;
        uniform vec3 uAntiSun;
        uniform float uTailLen;
        varying vec2 vUv;
        void main() {
          float s = uv.x;
          float side = uv.y * 2.0 - 1.0;
          vec3 spine = uHead + uAntiSun * (s * uTailLen * 1.18);
          vec3 wpSpine = (modelMatrix * vec4(spine, 1.0)).xyz;
          vec3 viewDirW = normalize(cameraPosition - wpSpine);
          vec3 dirW = normalize(mat3(modelMatrix) * uAntiSun);
          vec3 rightW = cross(dirW, viewDirW);
          float rl = length(rightW);
          rightW = rl > 0.001 ? rightW / rl : vec3(0.0, 1.0, 0.0);

          float w = mix(0.022, 0.095, pow(max(s, 0.0001), 0.85));
          vec3 wp = wpSpine + rightW * (side * w);
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform float uTime;
        uniform float uSeed;
        varying vec2 vUv;
        ${GLSL_NOISE}
        void main() {
          if (uOpacity < 0.004) discard;
          float s = vUv.x;
          float v = (vUv.y - 0.5) * 2.0;
          float core = exp(-v * v * 9.5) * (1.0 - smoothstep(0.60, 1.0, abs(v)));
          float along = smoothstep(0.0, 0.03, s) * pow(max(1.0 - s, 0.0001), 1.55);
          float ray = 0.72 + 0.28 * snoise(vec3(s * 9.5 - uTime * 0.55 + uSeed, v * 5.0, uSeed * 0.3));
          float alpha = core * along * ray * uOpacity * 0.34;
          if (alpha < 0.004) discard;
          vec3 col = mix(vec3(0.84, 0.94, 1.18), vec3(0.42, 0.66, 0.98), smoothstep(0.0, 0.72, s));
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.65));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    const gasMesh = new T.Mesh(gasTailGeo, gasMat);
    gasMesh.name = `Comet Gas Tail ${i}`;
    gasMesh.frustumCulled = false;
    gasMesh.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
    cRoot.add(gasMesh);

    // 3. Small bright coma billboard at the comet head.
    const comaMat = track(new T.ShaderMaterial({
      name: `Comet Coma ${i}`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        uOpacity: opacityU,
        uBright: { value: 1.0 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform float uBright;
        varying vec2 vUv;
        void main() {
          if (uOpacity < 0.004) discard;
          vec2 q = vUv * 2.0 - 1.0;
          float r2 = dot(q, q);
          if (r2 > 1.0) discard;
          float nucleus = exp(-r2 * 22.0);
          float halo = exp(-r2 * 4.5) * (1.0 - smoothstep(0.65, 1.0, sqrt(r2)));
          vec3 col = vec3(1.18, 1.16, 1.12) * nucleus + vec3(0.68, 0.84, 1.02) * halo * 0.42;
          float alpha = clamp((nucleus * 0.95 + halo * 0.42) * uOpacity * uBright, 0.0, 0.92);
          gl_FragColor = vec4(min(col * uBright, vec3(1.65)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
    const comaMesh = new T.Mesh(comaGeo, comaMat);
    comaMesh.name = `Comet Coma ${i}`;
    cRoot.add(comaMesh);

    comets.push({
      root: cRoot,
      dustMesh,
      gasMesh,
      comaMesh,
      dustMat,
      gasMat,
      comaMat,
      headLocalU,
      antiSunU,
      trailDirU,
      tailLenU,
      opacityU,
      densityGainU,
      // Per-comet orbital parameters populated in configure()
      pTransit: 0.5,
      q: 2.35,
      yOff: 0,
      tiltZ: 0,
      speed: 2.8,
      scale: 1.0
    });
  }

  // Fine drifting cometary dust stream grains across the swarm (single GPU draw call).
  const grainCount = lean ? 420 : 950;
  const gRnd = mulberry32(7211);
  const gPos = new Float32Array(grainCount * 3);
  const gSeed = new Float32Array(grainCount * 4); // (tOff, qOff, yOff, size)
  for (let i = 0; i < grainCount; i++) {
    gSeed[i * 4] = (gRnd() - 0.5) * 0.34;
    gSeed[i * 4 + 1] = 2.05 + gRnd() * 1.15;
    gSeed[i * 4 + 2] = (gRnd() - 0.5) * 1.55;
    gSeed[i * 4 + 3] = 0.020 + Math.pow(gRnd(), 2.6) * 0.044;
  }
  const grainGeo = track(new T.BufferGeometry());
  grainGeo.setAttribute('position', new T.BufferAttribute(gPos, 3));
  grainGeo.setAttribute('aSeed', new T.BufferAttribute(gSeed, 4));
  grainGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 9.0);

  const grainMat = track(new T.ShaderMaterial({
    name: 'Comet Swarm Dust Grains',
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uPhase: { value: 0.5 },
      uFade: { value: 1.0 },
      uH: { value: 900 },
      uScatterCol: scatterColU,
      uVeilTint: veilTintU
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uPhase;
      uniform float uFade;
      uniform float uH;
      uniform vec3 uScatterCol;
      uniform vec3 uVeilTint;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float M = (uPhase - (0.5 + aSeed.x)) * 3.1;
        float w = 1.5 * M + sqrt(1.0 + 2.25 * M * M);
        float a = pow(max(w, 0.0001), 0.3333333);
        float t = a - 1.0 / max(a, 0.0001);
        float q = aSeed.y;
        vec3 p = vec3(2.0 * q * t, aSeed.z, q * (1.0 - t * t));
        float dist = length(p);
        vColor = mix(uVeilTint * 0.8 + uScatterCol * 0.22, vec3(0.32, 0.26, 0.20), smoothstep(2.0, 5.5, dist));
        vAlpha = uFade * (1.0 - smoothstep(4.5, 9.5, dist)) * 0.52;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSeed.w * uH / max(1.0, -mv.z), 1.0, 4.2);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.006) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 4.6);
        gl_FragColor = vec4(vColor, clamp(g * vAlpha, 0.0, 0.65));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const grainPts = new T.Points(grainGeo, grainMat);
  grainPts.name = 'Comet Swarm Dust Stream';
  grainPts.renderOrder = 4;
  grainPts.frustumCulled = false;
  grainPts.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  crossing.add(grainPts);

  const qInv = new T.Quaternion();
  const tmpHead = new T.Vector3();
  const tmpVel = new T.Vector3();

  let cometCount = 9;
  let baseDepth = 0.12;
  let swarmRoll = -0.52; // Upper-left entry to lower-right passage

  return {
    group,
    cam: { dist: 11.4, fov: 38, elev: 0.05, az: 0.02, shiftX: 0.21, shiftY: -0.02, driftAz: 0.024, driftEl: 0.008 },
    minScaleZoom: 0.88,
    maxScaleZoom: 1.40,
    lens: { bloom: 0.26, exposure: 0.98, knee: 0.74, sky: 0.42 },
    configure(rc) {
      const rnd = makeSeededRng(kit, rc, 0x3c5d7e9f);
      const sceneCfg = rc?.raw?.scene;
      const reqCount = Number(sceneCfg?.count);
      cometCount = Number.isFinite(reqCount) ? clamp(Math.round(reqCount), 7, 11) : (7 + Math.floor(rnd() * 5));
      baseDepth = clamp(rc?.gDepth ?? 0.12, 0.02, 0.85);

      const pal = star.applyCase(rc);
      star.setRenderOrder(2, 3);
      const rStar = 1.26 * clamp(pal.radiusMul, 0.84, 1.12);
      star.setRadius(rStar);
      starRadiusU.value = rStar;
      starColU.value.copy(pal.cHigh || pal.mid);

      swarmRoll = -0.46 - rnd() * 0.16;

      // Distribute comets along staggered similar stretched orbits peaking around phase 0.50.
      const midIdx = Math.floor(cometCount * 0.5);
      for (let i = 0; i < MAX_COMETS; i++) {
        const c = comets[i];
        c.root.visible = i < cometCount;
        if (i >= cometCount) continue;
        const frac = cometCount > 1 ? (i / (cometCount - 1)) * 2.0 - 1.0 : 0; // -1 .. +1
        // Central comet hits directly at phase 0.50; neighbours follow closely one after another.
        c.pTransit = i === midIdx ? 0.50 : clamp(0.50 + frac * 0.145 + (rnd() - 0.5) * 0.022, 0.34, 0.66);
        c.q = 2.05 + rnd() * 0.78;
        c.yOff = (i === midIdx ? (rnd() - 0.5) * 0.26 : (rnd() - 0.5) * 1.28);
        c.tiltZ = (rnd() - 0.5) * 0.16;
        c.speed = 3.05 + rnd() * 0.55;
        c.scale = (i === midIdx ? 1.15 : 0.72 + rnd() * 0.48);
        c.dustMat.uniforms.uWidthEnd.value = 0.52 + rnd() * 0.36;
      }
    },
    getStar: () => star,
    update(phase, time, flux, camera, height, _width, _widescreen, orbit) {
      const p = safePhase(phase);
      const t = safeTime(time, orbit);
      const h = safeHeight(height);
      animTimeU.value = t;

      star.body.rotation.y = t * star.profile.rotSpeed;
      star.update(t, camera, h);
      star.body.getWorldPosition(starPosU.value);

      // Roll the frame so -X is upper left and +X is lower right; slight pitch adds real 3D depth.
      orientCrossing(crossing, orbit, swarmRoll, 0.11);
      const { densityGain } = updateDustFromFlux(flux, baseDepth, scatterColU.value, veilTintU.value);

      const endFade = smoothstep(0.0, 0.06, p) * smoothstep(1.0, 0.94, p);
      if (camera) crossing.getWorldQuaternion(qInv).invert();

      const starR = star.body.scale.x;
      for (let i = 0; i < cometCount; i++) {
        const c = comets[i];
        const M = (p - c.pTransit) * c.speed;
        const u = solveBarker(M);
        // Stretched parabolic orbit with periapsis directly in front of the star (+Z).
        const px = 2.0 * c.q * u;
        const pz = c.q * (1.0 - u * u);
        const py = c.yOff + px * Math.sin(c.tiltZ);
        tmpHead.set(px, py, pz);

        const dist = Math.max(tmpHead.length(), 0.5);
        // Velocity tangent along the parabolic orbit: dx/du = 2q, dz/du = -2qu.
        tmpVel.set(2.0 * c.q, 2.0 * c.q * Math.sin(c.tiltZ), -2.0 * c.q * u).normalize();

        // Both tails point away from the star and grow longest near periapsis.
        c.headLocalU.value.copy(tmpHead);
        c.antiSunU.value.copy(tmpHead).normalize();
        c.trailDirU.value.copy(tmpVel).negate();

        const prox = Math.pow(clamp(c.q / dist, 0.12, 1.15), 1.35);
        c.tailLenU.value = (0.75 + 2.75 * prox) * c.scale;
        const distFade = 1.0 - smoothstep(7.2, 12.5, dist);
        const visOp = endFade * distFade * (0.35 + 0.65 * prox);
        c.opacityU.value = visOp;
        c.densityGainU.value = densityGain;

        c.comaMesh.position.copy(tmpHead);
        c.comaMesh.scale.setScalar((0.18 + 0.14 * prox) * c.scale);
        c.comaMat.uniforms.uBright.value = 0.72 + 0.68 * prox;
        if (camera) c.comaMesh.quaternion.copy(qInv).multiply(camera.quaternion);

        // Accurate front/back sorting per comet relative to the star.
        pair.sample(camera, star.body, c.comaMesh, starR, 0.22);
        c.dustMesh.renderOrder = pair.front ? 5 : 1;
        c.gasMesh.renderOrder = pair.front ? 6 : 1;
        c.comaMesh.renderOrder = pair.front ? 7 : 1;
        c.root.visible = visOp > 0.005;
      }

      grainMat.uniforms.uPhase.value = p;
      grainMat.uniforms.uFade.value = endFade;
      grainMat.uniforms.uH.value = h;
    }
  };
}

// ===========================================================================
// 4. dust-ring: Hidden by a ring of dust
// ===========================================================================

function buildDustRingStage(kit, lean, track) {
  const { makeStarMesh, makeOrbitRing, makeDiscPair, makeAnnulusXZ, GLSL_NOISE, PALETTE, clamp, lerp, smoothstep, mulberry32 } = kit;
  const fbm = lean ? 'fbm3' : 'fbm4';
  const group = new T.Group();
  group.name = 'Stage: dust-ring';

  // Root crossing frame aligns +Z with orbit.canonDir.
  const crossing = new T.Group();
  crossing.name = 'Dust-Ring Crossing Frame';
  group.add(crossing);

  // Two evolved stars circling inside the wide dust ring cavity (single mode hides companion).
  const primary = makeStarMesh({
    radius: 0.90,
    bpRp: 1.48,
    lean,
    name: 'Dust-Ring Primary Star',
    seed: 8101,
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  const companion = makeStarMesh({
    radius: 0.58,
    bpRp: 1.78,
    lean,
    name: 'Dust-Ring Companion Star',
    seed: 8117,
    starOrder: 2,
    coronaOrder: 3,
    track
  });
  crossing.add(primary.root, companion.root);

  const ringGroup = new T.Group();
  ringGroup.name = 'Warped Dust Ring Assembly';
  crossing.add(ringGroup);

  const R_IN = 3.10;
  const R_OUT = 7.40;
  const A1 = 1.06;
  const A2 = 1.42;

  const orbitGuide = makeOrbitRing(A1, A1, {
    segments: 160,
    color: PALETTE.gold,
    opacity: 0.11,
    dashed: true,
    dashCount: 40,
    dashDuty: 0.40,
    renderOrder: 1,
    name: 'Dust-Ring Inner Orbit',
    track
  });
  orbitGuide.rotation.x = -Math.atan2(0.58, 0.80);
  orbitGuide.position.y = 0.14;
  crossing.add(orbitGuide);

  const pair = makeDiscPair();
  const originU = { value: new T.Vector3() };
  const starAPosU = { value: new T.Vector3() };
  const starBPosU = { value: new T.Vector3() };
  const starAColU = { value: new T.Color('#FFB66E') };
  const starBColU = { value: new T.Color('#FF9654') };
  const scatterColU = { value: new T.Color(1.20, 0.42, 0.13) };
  const veilTintU = { value: new T.Color(0.055, 0.022, 0.012) };
  const animTimeU = { value: 0 };
  const singleModeU = { value: 0 };
  const ringSeedU = { value: 0 };
  const densityGainU = { value: 1.0 };

  // Shared GLSL warp function so top/bottom flared surfaces, dark mid-plane belt,
  // glowing inner wall, and dust particles all share one seamless 3D warped shape.
  const GLSL_RING_WARP = /* glsl */ `
    float ringWarpY(float ang, float v, float singleMode) {
      float m1 = sin(ang) * (0.34 - 0.14 * singleMode) * pow(max(v, 0.0001), 0.75);
      float m2 = sin(ang * 2.0 + 0.55) * 0.24 * pow(max(v, 0.0001), 1.35);
      return m1 + m2;
    }
  `;

  // 1. Flared upper & lower dusty disc sheets with gaps, spiral clumps, and real two-star lighting.
  const discGeo = makeAnnulusXZ(R_IN, R_OUT, lean ? 96 : 168, lean ? 12 : 22, 0, track);
  function makeDiscFaceMat(name, halfSign, faceSign) {
    return track(new T.ShaderMaterial({
      name,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.NormalBlending,
      uniforms: {
        uHalf: { value: halfSign },
        uFace: { value: faceSign },
        uTime: animTimeU,
        uOrigin: originU,
        uStarA: starAPosU,
        uStarB: starBPosU,
        uColA: starAColU,
        uColB: starBColU,
        uScatterCol: scatterColU,
        uVeilTint: veilTintU,
        uSingle: singleModeU,
        uSeed: ringSeedU,
        uDensityGain: densityGainU
      },
      vertexShader: /* glsl */ `
        uniform float uFace;
        uniform float uSingle;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        ${GLSL_RING_WARP}
        void main() {
          vUv = uv;
          float r = length(position.xz);
          float v = uv.y;
          float ang = atan(position.z, position.x);
          float flareH = (0.20 + 0.62 * pow(max(v, 0.0001), 1.25)) * uFace;
          float wy = ringWarpY(ang, v, uSingle);
          vec3 p = vec3(position.x, wy + flareH, position.z);
          vLocalPos = p;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform mat4 modelMatrix; // three.js declares it for the vertex shader only
        uniform float uHalf;
        uniform float uFace;
        uniform float uTime;
        uniform vec3 uOrigin;
        uniform vec3 uStarA;
        uniform vec3 uStarB;
        uniform vec3 uColA;
        uniform vec3 uColB;
        uniform vec3 uScatterCol;
        uniform vec3 uVeilTint;
        uniform float uSingle;
        uniform float uSeed;
        uniform float uDensityGain;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;

        ${GLSL_NOISE}

        void main() {
          vec3 toCam = normalize(cameraPosition - uOrigin);
          float side = dot(vWorldPos - uOrigin, toCam);
          float splitW = smoothstep(-0.42, 0.42, side * uHalf);
          if (splitW < 0.005) discard;

          float v = vUv.y;
          float r = length(vLocalPos.xz);
          float ang = atan(vLocalPos.z, vLocalPos.x);

          // Keplerian sheared clumpy dust lanes and concentric carved gaps.
          float swirl = ang - uTime * (0.032 / sqrt(max(r, 1.0))) + log(max(r, 0.5)) * 1.85;
          vec3 np = vec3(cos(swirl) * r * 0.58 + uSeed, r * 1.15, sin(swirl) * r * 0.58 - uSeed * 0.6);
          float warp = fbm3(np * 0.72);
          float n1 = ${fbm}(np + vec3(warp * 0.55, -warp * 0.3, warp * 0.45));
          float n2 = snoise(np * 2.4 + vec3(4.2, -3.1, 1.7));

          // Two concentric gaps carved cleanly into the wide ring.
          float gap1 = 1.0 - 0.78 * gaussian((v - 0.30 + n1 * 0.03) / 0.042);
          float gap2 = 1.0 - 0.64 * gaussian((v - 0.64 + n2 * 0.025) / 0.050);
          float gaps = gap1 * gap2;

          // Pronounced thick clump at +Z (ang = PI/2) in single-star mode.
          float dClump = atan(sin(ang - 1.5707963), cos(ang - 1.5707963));
          float clumpBoost = 1.0 + uSingle * 1.15 * gaussian(dClump / 0.62);

          float radEnv = smoothstep(0.0, 0.09, v) * (1.0 - smoothstep(0.54, 1.0, v));
          float dustTex = clamp(0.48 + 0.52 * n1 + 0.22 * n2, 0.06, 1.45);
          float tau = radEnv * gaps * dustTex * clumpBoost * uDensityGain * 1.75;
          float alpha = clamp((1.0 - exp(-tau)) * splitW, 0.0, 0.92);
          if (alpha < 0.006) discard;

          // Starlight falling from both stars (or single star) onto the flared dust surface.
          vec3 toA = uStarA - vWorldPos;
          float dA2 = max(dot(toA, toA), 1.0);
          vec3 dirA = toA * inversesqrt(dA2);
          float illumA = clamp(12.5 / dA2, 0.0, 1.6);

          vec3 toB = uStarB - vWorldPos;
          float dB2 = max(dot(toB, toB), 1.0);
          vec3 dirB = toB * inversesqrt(dB2);
          float illumB = (1.0 - uSingle) * clamp(6.5 / dB2, 0.0, 1.1);

          // Grazing surface slope faces slightly inward toward the central cavity.
          vec3 radOut = normalize(vec3(vLocalPos.x, 0.0, vLocalPos.z));
          vec3 approxN = normalize(mat3(modelMatrix) * normalize(vec3(0.0, uFace, 0.0) - radOut * 0.36));
          float litA = clamp(dot(approxN, dirA) * 0.55 + 0.45, 0.0, 1.0) * illumA;
          float litB = clamp(dot(approxN, dirB) * 0.55 + 0.45, 0.0, 1.0) * illumB;

          vec3 pToCam = normalize(cameraPosition - vWorldPos);
          float fwd = pow(clamp(dot(-dirA, pToCam) * 0.5 + 0.5, 0.0001, 1.0), 5.5);
          float rim = tau * exp(-tau * 1.45) * 2.2;

          // Dark dense middle & near outer slope, warm dusty ochre on the illuminated inner slope.
          vec3 soot = vec3(0.005, 0.004, 0.004);
          vec3 warmDust = mix(uVeilTint, uScatterCol * 0.32, clamp(dustTex * 0.65, 0.0, 1.0));
          vec3 starLight = uColA * litA + uColB * litB;
          vec3 col = mix(warmDust * (0.28 + 0.72 * (1.0 - v)), soot, clamp(tau * 0.75 + (uHalf > 0.0 ? 0.28 : 0.0), 0.0, 0.96));
          col += starLight * uScatterCol * (0.14 + 0.24 * (1.0 - v)) * (0.42 + 0.58 * dustTex) * (uHalf > 0.0 ? 0.38 : 1.0);
          col += uScatterCol * rim * (0.18 + 0.88 * fwd) * (0.45 + 0.55 * (1.0 - v));

          // Glowing warm inner edge right at v -> 0.
          float innerGlow = exp(-v * 11.0) * (0.55 + 0.45 * dustTex);
          col += starLight * mix(vec3(1.15, 0.56, 0.20), uColA, 0.45) * innerGlow * (uHalf > 0.0 ? 0.25 : 0.78);

          gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(1.85)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
  }

  const topBackMat = makeDiscFaceMat('Dust Ring Top Back', -1.0, 1.0);
  const botBackMat = makeDiscFaceMat('Dust Ring Bottom Back', -1.0, -1.0);
  const topFrontMat = makeDiscFaceMat('Dust Ring Top Front', 1.0, 1.0);
  const botFrontMat = makeDiscFaceMat('Dust Ring Bottom Front', 1.0, -1.0);
  const topBack = new T.Mesh(discGeo, topBackMat);
  const botBack = new T.Mesh(discGeo, botBackMat);
  const topFront = new T.Mesh(discGeo, topFrontMat);
  const botFront = new T.Mesh(discGeo, botFrontMat);
  topBack.renderOrder = 1;
  botBack.renderOrder = 1;
  topFront.renderOrder = 6;
  botFront.renderOrder = 6;
  ringGroup.add(topBack, botBack, topFront, botFront);

  // 2. Dark dense middle-plane dust wall (two nested warped vertical belts) that hides and reddens the star.
  const beltInnerGeo = track(new T.CylinderGeometry(R_IN + 0.28, R_IN + 0.28, 1.75, lean ? 72 : 128, 8, true));
  const beltOuterGeo = track(new T.CylinderGeometry(R_IN + 1.55, R_IN + 1.55, 2.35, lean ? 64 : 112, 8, true));

  function makeMidplaneBeltMat(name, halfSign, rBelt, densityMul, seedOff) {
    const vFrac = clamp((rBelt - R_IN) / (R_OUT - R_IN), 0, 1);
    return track(new T.ShaderMaterial({
      name,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.NormalBlending,
      uniforms: {
        uHalf: { value: halfSign },
        uVFrac: { value: vFrac },
        uTime: animTimeU,
        uOrigin: originU,
        uStarA: starAPosU,
        uStarB: starBPosU,
        uColA: starAColU,
        uScatterCol: scatterColU,
        uVeilTint: veilTintU,
        uSingle: singleModeU,
        uSeed: ringSeedU,
        uSeedOff: { value: seedOff },
        uDensityGain: densityGainU,
        uDensityMul: { value: densityMul }
      },
      vertexShader: /* glsl */ `
        uniform float uVFrac;
        uniform float uSingle;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;
        ${GLSL_RING_WARP}
        void main() {
          vUv = uv;
          float ang = atan(position.z, position.x);
          float wy = ringWarpY(ang, uVFrac, uSingle);
          // Single-star mode thickens the near dust clump vertically around +Z.
          float dClump = atan(sin(ang - 1.5707963), cos(ang - 1.5707963));
          float clumpH = 1.0 + uSingle * 0.58 * exp(-dClump * dClump * 2.4);
          vec3 p = vec3(position.x, wy + position.y * clumpH, position.z);
          vLocalPos = p;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uHalf;
        uniform float uTime;
        uniform vec3 uOrigin;
        uniform vec3 uStarA;
        uniform vec3 uStarB;
        uniform vec3 uColA;
        uniform vec3 uScatterCol;
        uniform vec3 uVeilTint;
        uniform float uSingle;
        uniform float uSeed;
        uniform float uSeedOff;
        uniform float uDensityGain;
        uniform float uDensityMul;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;

        ${GLSL_NOISE}

        void main() {
          vec3 toCam = normalize(cameraPosition - uOrigin);
          float side = dot(vWorldPos - uOrigin, toCam);
          float splitW = smoothstep(-0.38, 0.38, side * uHalf);
          if (splitW < 0.005) discard;

          float ang = atan(vLocalPos.z, vLocalPos.x);
          float vy = (vUv.y - 0.5) * 2.0;

          vec3 np = vec3(cos(ang) * 2.4 + uSeed + uSeedOff, vy * 2.6, sin(ang) * 2.4 - uSeed * 0.5) + vec3(uTime * 0.018, 0.0, -uTime * 0.014);
          float warp = fbm3(np * 0.85);
          float n1 = ${fbm}(np + vec3(warp * 0.62, warp * 0.34, -warp * 0.42));
          float n2 = snoise(np * 2.7 + vec3(3.4, -2.2, 5.1));

          // Torn clumpy silhouette along top and bottom rim; pitch-dense core in middle plane.
          float dClump = atan(sin(ang - 1.5707963), cos(ang - 1.5707963));
          float clumpGain = 1.0 + uSingle * 1.45 * gaussian(dClump / 0.52);
          float vDist = abs(vy) + n1 * 0.28;
          float midCore = exp(-vDist * vDist * 3.2) * (1.0 - smoothstep(0.68, 1.0, abs(vy)));
          float wisps = clamp(0.46 + 0.58 * n1 + 0.24 * n2, 0.05, 1.45);

          // Softly feather cylinder silhouette limbs so no hard vertical edge appears.
          float cylNdv = abs(dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos)));
          float cylFade = smoothstep(0.06, 0.42, cylNdv);

          float tau = midCore * wisps * clumpGain * uDensityGain * uDensityMul * 3.1;
          float alpha = clamp((1.0 - exp(-tau)) * splitW * cylFade, 0.0, 0.96);
          if (alpha < 0.006) discard;

          // Backlit reddish-amber grazing light along thin upper/lower crest over the dark middle plane.
          vec3 starToP = normalize(vWorldPos - uStarA);
          vec3 pToCam = normalize(cameraPosition - vWorldPos);
          float cosTheta = dot(starToP, pToCam);
          float fwd = pow(clamp(cosTheta * 0.5 + 0.5, 0.0001, 1.0), 6.5);
          float graze = pow(max(cosTheta, 0.0001), 10.5) * step(0.0, cosTheta);
          float thinCrest = tau * exp(-tau * 1.65) * 2.5;

          vec3 soot = vec3(0.003, 0.0025, 0.0028);
          vec3 col = mix(uVeilTint * 0.85, soot, clamp(tau * 0.85, 0.0, 0.985));
          col += uScatterCol * thinCrest * (0.20 + 0.98 * fwd);
          col += mix(uScatterCol, uColA, 0.25) * exp(-tau * 1.8) * graze * 0.28;

          gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(1.85)), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }));
  }

  const beltBackMat = makeMidplaneBeltMat('Dust Ring Midplane Back', -1.0, R_IN + 0.28, 1.0, 2.3);
  const beltFrontInnerMat = makeMidplaneBeltMat('Dust Ring Midplane Front Inner', 1.0, R_IN + 0.28, 1.18, 2.3);
  const beltFrontOuterMat = makeMidplaneBeltMat('Dust Ring Midplane Front Outer', 1.0, R_IN + 1.55, 0.78, 9.1);
  const beltBack = new T.Mesh(beltInnerGeo, beltBackMat);
  const beltFrontInner = new T.Mesh(beltInnerGeo, beltFrontInnerMat);
  const beltFrontOuter = new T.Mesh(beltOuterGeo, beltFrontOuterMat);
  beltBack.renderOrder = 1;
  beltFrontInner.renderOrder = 7;
  beltFrontOuter.renderOrder = 8;
  ringGroup.add(beltBack, beltFrontInner, beltFrontOuter);

  // 3. Glowing inner edge (sublimation wall at R_IN) lit directly by the central star(s).
  // Far inner wall faces the camera and glows warmly; near inner wall faces away and stays dark.
  const rimWallGeo = track(new T.CylinderGeometry(R_IN, R_IN, 0.64, lean ? 72 : 128, 4, true));
  const rimWallMat = track(new T.ShaderMaterial({
    name: 'Dust Ring Glowing Inner Edge',
    side: T.BackSide, // Inside face of the cylinder sees the central stars and is visible on the far rim
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: animTimeU,
      uStarA: starAPosU,
      uStarB: starBPosU,
      uColA: starAColU,
      uColB: starBColU,
      uSingle: singleModeU,
      uSeed: ringSeedU
    },
    vertexShader: /* glsl */ `
      uniform float uSingle;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      ${GLSL_RING_WARP}
      void main() {
        vUv = uv;
        float ang = atan(position.z, position.x);
        float wy = ringWarpY(ang, 0.02, uSingle);
        vec3 p = vec3(position.x, wy + position.y, position.z);
        vLocalPos = p;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        // Inward-facing normal toward the stars inside the cavity.
        vWorldNormal = normalize(mat3(modelMatrix) * (-normal));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uStarA;
      uniform vec3 uStarB;
      uniform vec3 uColA;
      uniform vec3 uColB;
      uniform float uSingle;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;

      ${GLSL_NOISE}

      void main() {
        float vy = (vUv.y - 0.5) * 2.0;
        float vEnv = exp(-vy * vy * 3.8) * (1.0 - smoothstep(0.72, 1.0, abs(vy)));
        if (vEnv < 0.005) discard;

        vec3 wn = normalize(vWorldNormal);
        vec3 toCam = normalize(cameraPosition - vWorldPos);
        float facingCam = smoothstep(0.04, 0.45, dot(wn, toCam));
        if (facingCam < 0.005) discard;

        vec3 toA = uStarA - vWorldPos;
        float dA2 = max(dot(toA, toA), 1.0);
        float litA = max(dot(wn, toA * inversesqrt(dA2)), 0.0) * clamp(10.5 / dA2, 0.0, 1.8);

        vec3 toB = uStarB - vWorldPos;
        float dB2 = max(dot(toB, toB), 1.0);
        float litB = (1.0 - uSingle) * max(dot(wn, toB * inversesqrt(dB2)), 0.0) * clamp(5.8 / dB2, 0.0, 1.2);

        float ang = atan(vLocalPos.z, vLocalPos.x);
        float tex = 0.65 + 0.35 * fbm3(vec3(cos(ang) * 3.2 + uSeed, vy * 3.0, sin(ang) * 3.2 - uTime * 0.02));
        vec3 glowA = mix(vec3(1.18, 0.56, 0.18), uColA, 0.38) * litA;
        vec3 glowB = mix(vec3(1.08, 0.46, 0.14), uColB, 0.38) * litB;
        vec3 col = (glowA + glowB) * tex * 0.62;
        float alpha = clamp(vEnv * facingCam * tex * 0.64, 0.0, 0.78);
        gl_FragColor = vec4(min(col, vec3(1.55)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const rimWall = new T.Mesh(rimWallGeo, rimWallMat);
  rimWall.name = 'Dust Ring Inner Sublimation Wall';
  rimWall.renderOrder = 1;
  ringGroup.add(rimWall);

  // 4. GPU volumetric dust clumps and fine grains orbiting slowly inside the warped ring.
  const moteCount = lean ? 550 : 1250;
  const mRnd = mulberry32(8219);
  const mPos = new Float32Array(moteCount * 3);
  const mSeed = new Float32Array(moteCount * 4); // (ang, r, yOff, size)
  for (let i = 0; i < moteCount; i++) {
    const v = Math.pow(mRnd(), 0.85);
    const r = lerp(R_IN + 0.08, R_OUT - 0.35, v);
    const hMax = 0.22 + 0.58 * Math.pow(v, 1.2);
    mSeed[i * 4] = mRnd() * TAU;
    mSeed[i * 4 + 1] = r;
    mSeed[i * 4 + 2] = (mRnd() - 0.5) * 2.0 * hMax;
    mSeed[i * 4 + 3] = 0.032 + Math.pow(mRnd(), 2.6) * 0.082;
  }
  const moteGeo = track(new T.BufferGeometry());
  moteGeo.setAttribute('position', new T.BufferAttribute(mPos, 3));
  moteGeo.setAttribute('aSeed', new T.BufferAttribute(mSeed, 4));
  moteGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 8.2);

  const moteMat = track(new T.ShaderMaterial({
    name: 'Dust Ring Clump Motes',
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending,
    uniforms: {
      uTime: animTimeU,
      uH: { value: 900 },
      uSingle: singleModeU,
      uStarA: starAPosU,
      uScatterCol: scatterColU,
      uVeilTint: veilTintU
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uH;
      uniform float uSingle;
      uniform vec3 uStarA;
      uniform vec3 uScatterCol;
      uniform vec3 uVeilTint;
      varying vec3 vColor;
      varying float vAlpha;
      ${GLSL_RING_WARP}
      void main() {
        float r = aSeed.y;
        float v = clamp((r - ${R_IN.toFixed(2)}) / ${(R_OUT - R_IN).toFixed(2)}, 0.0, 1.0);
        float ang = aSeed.x + uTime * (0.030 / sqrt(max(r, 1.0)));
        float wy = ringWarpY(ang, v, uSingle);
        vec3 p = vec3(cos(ang) * r, wy + aSeed.z, sin(ang) * r);

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec3 starToP = normalize(wp.xyz - uStarA);
        vec3 pToCam = normalize(cameraPosition - wp.xyz);
        float fwd = pow(clamp(dot(starToP, pToCam) * 0.5 + 0.5, 0.0001, 1.0), 4.5);

        float inner = 1.0 - smoothstep(0.0, 0.45, v);
        vColor = uVeilTint * 0.45 + uScatterCol * (0.14 + 0.36 * fwd + 0.25 * inner);
        vAlpha = (1.0 - smoothstep(0.55, 1.0, v)) * 0.46;

        vec4 mv = viewMatrix * wp;
        gl_PointSize = clamp(aSeed.w * uH / max(1.0, -mv.z), 1.2, 5.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.006) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 4.2);
        gl_FragColor = vec4(vColor, clamp(g * vAlpha, 0.0, 0.62));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const motePts = new T.Points(moteGeo, moteMat);
  motePts.name = 'Dust Ring Motes';
  motePts.renderOrder = 7;
  motePts.frustumCulled = false;
  motePts.userData.still = true; // the sphere of its geometry holds every place that the shader gives it
  ringGroup.add(motePts);

  const dir12 = new T.Vector3();
  const dir21 = new T.Vector3();

  let isSingle = false;
  let baseDepth = 0.42;
  let stageRoll = -0.14;
  let rPrim = 0.90;
  let rComp = 0.58;

  return {
    group,
    cam: { dist: 14.8, fov: 38, elev: 0.045, az: 0.02, shiftX: 0.22, shiftY: -0.02, driftAz: 0.024, driftEl: 0.008 },
    minScaleZoom: 0.94,
    maxScaleZoom: 1.32,
    lens: { bloom: 0.27, exposure: 0.98, knee: 0.74, sky: 0.42 },
    get placesCamera() {
      return !isSingle;
    },
    stars: [primary, companion],
    configure(rc) {
      const rnd = makeSeededRng(kit, rc, 0x4d6e8fa1);
      const sceneCfg = rc?.raw?.scene;
      isSingle = typeof sceneCfg?.single === 'boolean' ? sceneCfg.single : false;
      baseDepth = clamp(rc?.gDepth ?? 0.42, 0.04, 0.94);

      const bp = Number.isFinite(rc?.bp_rp) ? rc.bp_rp : 1.48;
      const primArch = bp >= 1.35 ? 'red-giant' : null;
      const p1 = primary.applyCase(rc, { forceArchetype: primArch });
      rPrim = (isSingle ? 1.08 : 0.88) * clamp(p1.radiusMul, 0.85, 1.12);
      primary.setRadius(rPrim);
      primary.setRenderOrder(2, 3);
      starAColU.value.copy(p1.cHigh || p1.mid);

      const compBp = clamp(bp + 0.34, 0.75, 2.45);
      const p2 = companion.applyCase(rc, { isCompanion: true, bpRpOverride: compBp, forceArchetype: compBp >= 1.65 ? 'red-giant' : 'orange-k' });
      rComp = 0.56 * clamp(p2.radiusMul, 0.82, 1.08);
      companion.setRadius(rComp);
      companion.setRenderOrder(2, 3);
      companion.root.visible = !isSingle;
      starBColU.value.copy(p2.cHigh || p2.mid);

      if (primary.bodyMat?.uniforms?.uSecondaryTint) {
        primary.bodyMat.uniforms.uSecondaryTint.value.copy(p2.cHigh || p2.mid).multiplyScalar(isSingle ? 0 : 0.14);
      }
      if (companion.bodyMat?.uniforms?.uSecondaryTint) {
        companion.bodyMat.uniforms.uSecondaryTint.value.copy(p1.cHigh || p1.mid).multiplyScalar(0.24);
      }

      singleModeU.value = isSingle ? 1.0 : 0.0;
      ringSeedU.value = rnd() * 25.0;
      stageRoll = (rnd() - 0.5) * 0.20 - 0.12;
      if (isSingle) orbitGuide.visible = false;
    },
    getStar: () => primary,
    update(phase, time, flux, camera, height, _width, _widescreen, orbit) {
      const p = safePhase(phase);
      const t = safeTime(time, orbit);
      const h = safeHeight(height);
      animTimeU.value = t;

      orientCrossing(crossing, orbit, stageRoll, 0.0);
      const { densityGain } = updateDustFromFlux(flux, baseDepth, scatterColU.value, veilTintU.value);
      densityGainU.value = densityGain;

      const theta = (p - 0.5) * TAU;

      if (isSingle) {
        primary.root.position.set(0, 0, 0);
        companion.root.visible = false;
        orbitGuide.visible = false;
        // Nearly edge-on clumpy ring turning slowly so its thick clump crosses directly in front at phase 0.5.
        ringGroup.rotation.set(0.055, -theta, 0);
        primary.setRenderOrder(3, 4);
      } else {
        companion.root.visible = true;
        // Wide nearly edge-on warped ring tilted slightly so its near rim lies below centre.
        ringGroup.rotation.set(0.145, 0, 0);

        // Inclined inner binary orbit: at phase 0.5 (theta = 0), primary dips low and back behind
        // the thick near rim of the ring, dimming and reddening, then rises clear again at phase 0 / 1.
        const sx = Math.sin(theta);
        const cx = Math.cos(theta);
        primary.root.position.set(-sx * A1, -cx * A1 * 0.58 + 0.14, -cx * A1 * 0.80);
        companion.root.position.set(sx * A2, cx * A2 * 0.58 - 0.14, cx * A2 * 0.80);

        // Allow smooth surface approach to follow the moving primary star.
        orbit?.approach?.(camera);

        pair.sample(camera, primary.body, companion.body, rPrim, rComp);
        if (pair.front) {
          primary.setRenderOrder(2, 3);
          companion.setRenderOrder(4, 5);
        } else {
          companion.setRenderOrder(2, 3);
          primary.setRenderOrder(4, 5);
        }

        // Mutual starlight reflection between the two evolved stars.
        dir12.subVectors(pair.b, pair.a).normalize();
        dir21.copy(dir12).negate();
        if (primary.bodyMat?.uniforms?.uSecondaryDir) primary.bodyMat.uniforms.uSecondaryDir.value.copy(dir12);
        if (companion.bodyMat?.uniforms?.uSecondaryDir) companion.bodyMat.uniforms.uSecondaryDir.value.copy(dir21);
      }

      primary.body.rotation.y = t * primary.profile.rotSpeed;
      primary.update(t, camera, h);
      if (!isSingle) {
        companion.body.rotation.y = t * companion.profile.rotSpeed;
        companion.update(t, camera, h);
      }

      crossing.getWorldPosition(originU.value);
      primary.body.getWorldPosition(starAPosU.value);
      if (isSingle) {
        starBPosU.value.copy(starAPosU.value);
      } else {
        companion.body.getWorldPosition(starBPosU.value);
      }

      moteMat.uniforms.uH.value = h;
    }
  };
}

// ===========================================================================
// Phase Envelopes (0 at both ends, 1 at p = 0.5)
// ===========================================================================

function worldsCollideRaw(p) {
  const main = p < 0.50
    ? Math.exp(-Math.pow((0.50 - p) / 0.045, 2))
    : Math.exp(-Math.pow((p - 0.50) / 0.118, 1.32));
  const clump = 0.16 * Math.exp(-Math.pow((p - 0.61) / 0.038, 2));
  return main + clump;
}
const WORLDS_COLLIDE_PEAK = worldsCollideRaw(0.50);

function worldsCollideEnvelope(phase) {
  if (!Number.isFinite(phase)) return 0;
  const p = clamp01(phase);
  const win = sstep(0.36, 0.43, p) * sstep(0.92, 0.78, p);
  return clamp01((worldsCollideRaw(p) / WORLDS_COLLIDE_PEAK) * win);
}

function breakingPlanetRaw(p) {
  const core = p < 0.50
    ? Math.exp(-Math.pow((0.50 - p) / 0.048, 2) * 1.2)
    : Math.exp(-Math.pow((p - 0.50) / 0.135, 1.28));
  const frag1 = 0.14 * Math.exp(-Math.pow((p - 0.62) / 0.026, 2));
  const frag2 = 0.08 * Math.exp(-Math.pow((p - 0.71) / 0.028, 2));
  return core + frag1 + frag2;
}
const BREAKING_PLANET_PEAK = breakingPlanetRaw(0.50);

function breakingPlanetEnvelope(phase) {
  if (!Number.isFinite(phase)) return 0;
  const p = clamp01(phase);
  const win = sstep(0.28, 0.38, p) * sstep(0.92, 0.80, p);
  return clamp01((breakingPlanetRaw(p) / BREAKING_PLANET_PEAK) * win);
}

function cometDipWave(p, t0, wIn, wOut) {
  return p < t0
    ? Math.exp(-Math.pow((t0 - p) / wIn, 2))
    : Math.exp(-Math.pow((p - t0) / wOut, 1.25));
}

function cometSwarmRaw(p) {
  return 0.36 * cometDipWave(p, 0.38, 0.022, 0.048)
    + 0.54 * cometDipWave(p, 0.445, 0.020, 0.046)
    + 0.94 * cometDipWave(p, 0.50, 0.024, 0.056)
    + 0.48 * cometDipWave(p, 0.565, 0.022, 0.052)
    + 0.28 * cometDipWave(p, 0.64, 0.024, 0.058);
}
const COMET_SWARM_PEAK = cometSwarmRaw(0.50);

function cometSwarmEnvelope(phase) {
  if (!Number.isFinite(phase)) return 0;
  const p = clamp01(phase);
  const win = sstep(0.14, 0.24, p) * sstep(0.90, 0.78, p);
  return clamp01((cometSwarmRaw(p) / COMET_SWARM_PEAK) * win);
}

function dustRingRaw(p) {
  const d = p - 0.50;
  const core = Math.exp(-Math.pow(d / 0.115, 2));
  const shoulderL = 0.18 * Math.exp(-Math.pow((p - 0.37) / 0.055, 2));
  const shoulderR = 0.16 * Math.exp(-Math.pow((p - 0.63) / 0.058, 2));
  const clump = 0.04 * Math.cos(d * 28.0) * Math.exp(-Math.pow(d / 0.10, 2));
  return core + shoulderL + shoulderR + clump;
}
const DUST_RING_PEAK = dustRingRaw(0.50);

function dustRingEnvelope(phase) {
  if (!Number.isFinite(phase)) return 0;
  const p = clamp01(phase);
  const win = sstep(0.06, 0.20, p) * sstep(0.94, 0.80, p);
  return clamp01((dustRingRaw(p) / DUST_RING_PEAK) * win);
}

// ===========================================================================
// Exported Stage Registry
// ===========================================================================

export const DUST_EVENT_STAGES = {
  'worlds-collide': {
    label: 'Rocky bodies collide',
    fallback: { stageType: 'worlds-collide', bp_rp: 0.88, g: 0.28, bp: 0.35, rp: 0.21, tint: '#FFE6BE' },
    envelope: worldsCollideEnvelope,
    build: buildWorldsCollideStage,
    proof: {
      seen: 'Two rocky bodies meet beside the star, throw out hot debris, and draw a dark dust arc across its face.',
      measured: 'Gaia measured the star growing dimmer and redder, together with the times of the drop and recovery.',
      imagined: 'Nobody has seen the two bodies, the impact, or the sheared cloud of dust.'
    }
  },
  'breaking-planet': {
    label: 'A planet falling apart',
    fallback: { stageType: 'breaking-planet', bp_rp: 1.22, g: 0.08, bp: 0.10, rp: 0.06, tint: '#FFC884' },
    envelope: breakingPlanetEnvelope,
    build: buildBreakingPlanetStage,
    proof: {
      seen: 'A cracked rocky world passes close in front of the star, shedding fragments and a long tail of dust.',
      measured: 'Gaia measured the sharp drop in light, the slower recovery, and the times between visits.',
      imagined: 'Nobody has seen the planet, its glowing day side, or the pieces lifting off it.'
    }
  },
  'comet-swarm': {
    label: 'A swarm of comets',
    fallback: { stageType: 'comet-swarm', bp_rp: 0.56, g: 0.12, bp: 0.15, rp: 0.09, tint: '#FFF2DC' },
    envelope: cometSwarmEnvelope,
    build: buildCometSwarmStage,
    proof: {
      seen: 'A group of comets sweeps past the star, drawing thin gas tails and dark dusty veils across its disc.',
      measured: 'Gaia measured the repeated, irregular dimming of the star and the times when it grew fainter.',
      imagined: 'Nobody has seen the comets, their icy cores, or the tails trailing behind them.'
    }
  },
  'dust-ring': {
    label: 'Hidden by a ring of dust',
    fallback: { stageType: 'dust-ring', bp_rp: 1.48, g: 0.42, bp: 0.50, rp: 0.34, tint: '#FFB66E' },
    envelope: dustRingEnvelope,
    build: buildDustRingStage,
    proof: {
      seen: 'A wide, warped ring of dust surrounds the centre so the bright star dips behind its near rim and rises again.',
      measured: 'Gaia measured the deep reddened dimming of the star and how long the fade lasted.',
      imagined: 'Nobody has seen the ring of dust, its clumps and gaps, or a hidden companion star inside it.'
    }
  }
};
