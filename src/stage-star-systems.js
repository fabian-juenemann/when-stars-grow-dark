// Four hierarchical and interacting multi-star hypothesis stages:
// triple-system, quadruple-system, tilting-orbit, and hot-companion.

import * as T from 'three';

const TAU = Math.PI * 2;

function smootherstep(e0, e1, x) {
  const span = e1 - e0;
  const raw = span === 0 ? 0 : (x - e0) / span;
  const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function finiteOr(val, fallback) {
  return Number.isFinite(val) ? val : fallback;
}

function isStarImagined(scene, index) {
  return Array.isArray(scene?.imagined) && scene.imagined.includes(index);
}

function parseRadii(scene, defaults, clamp) {
  const raw = Array.isArray(scene?.radii) ? scene.radii : null;
  const ref = raw && Number.isFinite(raw[0]) && raw[0] > 0 ? raw[0] : 1.0;
  const out = new Array(defaults.length);
  for (let i = 0; i < defaults.length; i++) {
    const v = raw && Number.isFinite(raw[i]) && raw[i] > 0 ? raw[i] / ref : defaults[i];
    out[i] = clamp(v, 0.28, 1.9);
  }
  return out;
}

function parseColour(scene, index, fallback) {
  const raw = Array.isArray(scene?.colours) ? scene.colours : null;
  return raw && Number.isFinite(raw[index]) ? raw[index] : fallback;
}

// An imagined star stays dim. A white or blue one keeps more light, or its bare surface would look like a ball of ice.
const dimmed = (bpRp, clamp) => 0.78 - 0.34 * clamp((bpRp - 0.1) / 0.6, 0, 1);

function visualBrightness(bpRp, radius, imagined, clamp) {
  const bp = Number.isFinite(bpRp) ? bpRp : 0.85;
  const teff = clamp(9200 / (1 + Math.max(0, bp + 0.35) * 0.72), 2600, 22000);
  return radius * radius * Math.pow(teff / 5772, 2.6) * (imagined ? 0.32 : 1.0);
}

// Compute mutual reflected starlight for every star in a multi-star system
// without allocating per frame.
function applyMutualLighting(stars, positions, radii, cHighs, intensities, tmpVec, sumDir, sumTint) {
  const n = stars.length;
  for (let i = 0; i < n; i++) {
    sumDir.set(0, 0, 0);
    sumTint.setRGB(0, 0, 0);
    let totalW = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      tmpVec.subVectors(positions[j], positions[i]);
      const dist = tmpVec.length();
      if (dist < 1e-4) continue;
      const gap = Math.max(0.18, dist - radii[i]);
      const ratio = radii[j] / gap;
      const w = Math.min(0.48, 4.0 * ratio * ratio) * intensities[j];
      const invD = 1.0 / dist;
      const lum = Math.max(0.1, cHighs[j].r * 0.3 + cHighs[j].g * 0.6 + cHighs[j].b * 0.1);
      sumDir.x += tmpVec.x * invD * w * lum;
      sumDir.y += tmpVec.y * invD * w * lum;
      sumDir.z += tmpVec.z * invD * w * lum;
      sumTint.r += cHighs[j].r * w;
      sumTint.g += cHighs[j].g * w;
      sumTint.b += cHighs[j].b * w;
      totalW += w;
    }
    const u = stars[i].bodyMat.uniforms;
    if (totalW > 1e-5 && sumDir.lengthSq() > 1e-8) {
      sumDir.normalize();
      u.uSecondaryDir.value.copy(sumDir);
      u.uSecondaryTint.value.setRGB(
        Math.min(0.62, sumTint.r),
        Math.min(0.62, sumTint.g),
        Math.min(0.62, sumTint.b)
      );
    } else {
      u.uSecondaryTint.value.setRGB(0, 0, 0);
    }
  }
}

// Sort stars back-to-front by camera distance so nearer stars cleanly cover
// farther glares, and gently soften the corona behind an angular overlap.
function sortStarsByDepth(stars, positions, radii, baseCoronas, camera, eye, dists, order, pair) {
  const n = stars.length;
  if (camera) eye.setFromMatrixPosition(camera.matrixWorld);
  else eye.set(0, 0, 16);

  for (let i = 0; i < n; i++) {
    dists[i] = positions[i].distanceTo(eye);
    order[i] = i;
  }
  for (let i = 1; i < n; i++) {
    const idx = order[i];
    const d = dists[idx];
    let j = i - 1;
    while (j >= 0 && dists[order[j]] < d) {
      order[j + 1] = order[j];
      j--;
    }
    order[j + 1] = idx;
  }

  for (let rank = 0; rank < n; rank++) {
    const i = order[rank];
    stars[i].setRenderOrder(2 + rank * 3, 3 + rank * 3);
    let maxOv = 0;
    for (let r2 = rank + 1; r2 < n; r2++) {
      const k = order[r2];
      pair.sample(camera, stars[i].body, stars[k].body, radii[i], radii[k]);
      if (pair.front && pair.overlap > maxOv) maxOv = pair.overlap;
    }
    stars[i].coronaMat.uniforms.uIntensity.value = baseCoronas[i] * (1.0 - 0.28 * maxOv);
  }
}

// Orient a yaw/plane pair so that conjunction (theta = thetaCam) falls along
// sightDir with a given projected impact sine and screen roll.
function alignPlaneToSight(yawGroup, planeGroup, sightDir, roll, impactSin, pitchOff, clamp) {
  yawGroup.rotation.y = Math.atan2(sightDir.x, sightDir.z);
  const elC = Math.asin(clamp(sightDir.y, -1, 1));
  const cr = Math.max(Math.cos(roll), 0.5);
  const pitch = Math.asin(clamp(impactSin / cr, -0.88, 0.88)) - elC + pitchOff;
  planeGroup.rotation.set(pitch, 0, roll);
  const pe = pitch + elC;
  return Math.atan2(Math.sin(pe) * Math.sin(roll), Math.cos(pe));
}

function makeBarycentreCross(color, track, name) {
  const geo = track(new T.BufferGeometry());
  const s = 0.10;
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array([
    -s, 0, 0, s, 0, 0,
    0, 0, -s, 0, 0, s
  ]), 3));
  const mat = track(new T.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  }));
  const lines = new T.LineSegments(geo, mat);
  lines.name = name;
  lines.renderOrder = 1;
  lines.userData.isOrbitGuide = true;
  lines.userData.baseOpacity = 0.16;
  lines.visible = false;
  return lines;
}

// ===========================================================================
// Envelopes (0 at ends, exact 1 at phase 0.5)
// ===========================================================================

function eclipseBell(p, centre, halfWidth) {
  const dp = Math.abs(p - centre);
  if (dp >= halfWidth) return 0;
  const inner = halfWidth * 0.42;
  const edge = 1 - smootherstep(inner, halfWidth, dp);
  const ld = 0.94 + 0.06 * Math.max(0, 1 - (dp / Math.max(1e-4, inner)) ** 2);
  return edge * ld;
}

function tripleSystemEnvelope(p) {
  const win = smootherstep(0.0, 0.06, p) * smootherstep(1.0, 0.94, p);
  const main = eclipseBell(p, 0.50, 0.056);
  const side1 = 0.44 * Math.max(eclipseBell(p, 0.30, 0.046), eclipseBell(p, 0.70, 0.046));
  const side2 = 0.26 * Math.max(eclipseBell(p, 0.10, 0.042), eclipseBell(p, 0.90, 0.042));
  const val = Math.max(main, side1, side2) * win;
  return val < 0 ? 0 : val > 1 ? 1 : val;
}

function quadrupleSystemEnvelope(p) {
  const win = smootherstep(0.0, 0.06, p) * smootherstep(1.0, 0.94, p);
  const step = 1 / 7;
  const main = eclipseBell(p, 0.50, 0.048);
  const near = 0.50 * Math.max(eclipseBell(p, 0.50 - step, 0.040), eclipseBell(p, 0.50 + step, 0.040));
  const outer = 0.34 * Math.max(eclipseBell(p, 0.50 - 2 * step, 0.038), eclipseBell(p, 0.50 + 2 * step, 0.038));
  const farPair = 0.15 * Math.max(eclipseBell(p, 0.25, 0.036), eclipseBell(p, 0.75, 0.036));
  const val = Math.max(main, near, outer, farPair) * win;
  return val < 0 ? 0 : val > 1 ? 1 : val;
}

function tiltingOrbitEnvelope(p) {
  const win = smootherstep(0.0, 0.06, p) * smootherstep(1.0, 0.94, p);
  const align = Math.pow(Math.max(0, Math.sin(p * Math.PI)), 5.0);
  const step = 1 / 6;
  let best = eclipseBell(p, 0.50, 0.052);
  best = Math.max(best, eclipseBell(p, 0.50 - step, 0.046), eclipseBell(p, 0.50 + step, 0.046));
  best = Math.max(best, eclipseBell(p, 0.50 - 2 * step, 0.042), eclipseBell(p, 0.50 + 2 * step, 0.042));
  const val = best * align * win;
  return val < 0 ? 0 : val > 1 ? 1 : val;
}

function hotCompanionEnvelope(p) {
  const win = smootherstep(0.0, 0.06, p) * smootherstep(1.0, 0.94, p);
  const d = p - 0.50;
  // Slightly wider egress shoulder to reflect the trailing accretion stream and disc rim.
  const sigma = d < 0 ? 0.092 : 0.118;
  const core = Math.exp(-(d * d) / (2 * sigma * sigma));
  const val = core * win;
  return val < 0 ? 0 : val > 1 ? 1 : val;
}

function discFlareEnvelope(p) {
  let raw = 0;
  if (p < 0.495) {
    raw = smootherstep(0.35, 0.495, p);
  } else {
    const u = (p - 0.495) / 0.46;
    raw = Math.exp(-u * 3.1);
  }
  const win = smootherstep(0.0, 0.06, p) * smootherstep(1.0, 0.94, p);
  const val = raw * win;
  return val < 0 ? 0 : val > 1 ? 1 : val;
}

// ===========================================================================
// 1. triple-system ("Three stars")
// ===========================================================================

function buildTripleSystemStage(kit, lean, track) {
  const { makeStarMesh, makeOrbitRing, makeDiscPair, PALETTE, clamp, lerp, mulberry32, hashString } = kit;
  const group = new T.Group();
  group.name = 'Stage: triple-system';

  const outerYaw = new T.Group();
  outerYaw.name = 'Triple Outer Azimuth';
  group.add(outerYaw);

  const outerPlane = new T.Group();
  outerPlane.name = 'Triple Outer Plane';
  outerYaw.add(outerPlane);

  // Pair anchor lives directly under group so the inner binary keeps a fixed
  // inertial orientation in space as it rides along the outer orbit.
  const pairAnchor = new T.Group();
  pairAnchor.name = 'Triple Inner Pair Anchor';
  group.add(pairAnchor);

  const innerYaw = new T.Group();
  innerYaw.name = 'Triple Inner Azimuth';
  pairAnchor.add(innerYaw);

  const innerPlane = new T.Group();
  innerPlane.name = 'Triple Inner Plane';
  innerYaw.add(innerPlane);

  const starA = makeStarMesh({ radius: 0.92, bpRp: 0.78, lean, name: 'Triple Primary', seed: 9101, track });
  const starB = makeStarMesh({ radius: 0.60, bpRp: 1.24, lean, name: 'Triple Close Companion', seed: 9102, track });
  const starC = makeStarMesh({ radius: 0.78, bpRp: 1.62, lean, name: 'Triple Outer Star', seed: 9103, track });

  innerPlane.add(starA.root, starB.root);
  outerPlane.add(starC.root);

  const innerRingA = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 108 : 160,
    color: PALETTE.gold,
    opacity: 0.09,
    dashed: true,
    dashCount: 36,
    dashDuty: 0.36,
    name: 'Triple Inner Primary Orbit',
    track
  });
  const innerRingB = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 128 : 192,
    color: PALETTE.ivory,
    opacity: 0.14,
    name: 'Triple Inner Companion Orbit',
    track
  });
  innerPlane.add(innerRingA, innerRingB);

  const outerRingPair = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 120 : 180,
    color: PALETTE.gold,
    opacity: 0.08,
    dashed: true,
    dashCount: 44,
    dashDuty: 0.36,
    name: 'Triple Pair Outer Orbit',
    track
  });
  const outerRingC = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 144 : 220,
    color: PALETTE.ivory,
    opacity: 0.15,
    dashCount: 56,
    dashDuty: 0.42,
    name: 'Triple Third Star Orbit',
    track
  });
  const baryCross = makeBarycentreCross(PALETTE.ivory, track, 'Triple Barycentre');
  outerPlane.add(outerRingPair, outerRingC, baryCross);

  const stars = [starA, starB, starC];
  const positions = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const radii = [0.92, 0.60, 0.78];
  const cHighs = [new T.Color(1, 1, 1), new T.Color(1, 1, 1), new T.Color(1, 1, 1)];
  const baseIntensities = [1.0, 0.94, 0.94];
  const baseCoronas = [1.0, 0.94, 0.94];
  const dists = [0, 0, 0];
  const order = [0, 1, 2];
  const pair = makeDiscPair();

  const eye = new T.Vector3();
  const invGroupQ = new T.Quaternion();
  const canonLocal = new T.Vector3();
  const sightLocal = new T.Vector3();
  const pairPosLocal = new T.Vector3();
  const pairPosAtHalf = new T.Vector3();
  const tmpVec = new T.Vector3();
  const sumDir = new T.Vector3();
  const sumTint = new T.Color();
  const outerQuat = new T.Quaternion();

  let brightestStar = starA;
  let isGiant = false;
  let thirdImagined = false;
  let pairSwap = false;
  let aInA = 0.9, aInB = 1.5;
  let aOutPair = 2.0, aOutC = 4.6;
  let innerRoll = -0.14;
  let outerRoll = 0.16;
  let outerImpactSin = 0.24;
  let innerImpactSin = 0.12;
  let outerPhaseZero = 0.25;

  const cam = { dist: 19.6, fov: 38, elev: 0.14, az: 0.20, shiftX: 0.21, shiftY: 0.0, driftAz: 0.036, driftEl: 0.012 };

  return {
    group,
    cam,
    stars,
    placesCamera: true,
    minScaleZoom: 0.92,
    maxScaleZoom: 1.24,
    lens: { bloom: 0.27, exposure: 0.98, knee: 0.74, sky: 0.42 },

    configure(rc) {
      const scene = rc.raw?.scene || null;
      const rnd = mulberry32(hashString(rc.raw?.source_id || rc.id || 'triple-system'));
      isGiant = Boolean(scene?.giant);
      thirdImagined = isStarImagined(scene, 2);
      const im0 = isStarImagined(scene, 0);
      const im1 = isStarImagined(scene, 1);

      const defaultsR = isGiant
        ? [1.0, 0.74 + rnd() * 0.14, 1.90]
        : [1.0, 0.56 + rnd() * 0.22, 0.72 + rnd() * 0.34];
      const rel = parseRadii(scene, defaultsR, clamp);

      const maxRel = Math.max(rel[0], rel[1], rel[2]);
      const baseScale = isGiant
        ? Math.min(0.76, 1.56 / maxRel)
        : Math.min(0.94, 1.38 / maxRel);
      radii[0] = rel[0] * baseScale;
      radii[1] = rel[1] * baseScale;
      radii[2] = rel[2] * baseScale;

      const baseBp = finiteOr(rc.bp_rp, 0.78);
      const bp0 = parseColour(scene, 0, isGiant ? Math.min(baseBp, 0.30 + rnd() * 0.24) : null);
      const bp1Default = isGiant
        ? Math.min(0.62, (bp0 ?? baseBp) + 0.14 + rnd() * 0.22)
        : (baseBp > 1.3 ? baseBp - 0.52 - rnd() * 0.24 : baseBp + 0.40 + rnd() * 0.28);
      const bp1 = parseColour(scene, 1, bp1Default);
      const bp2Default = isGiant
        ? 1.90 + rnd() * 0.55
        : (baseBp < 0.7 ? 1.55 + rnd() * 0.48 : 0.18 + rnd() * 0.36);
      const bp2 = parseColour(scene, 2, bp2Default);

      const p0 = starA.applyCase(rc, { bpRpOverride: bp0, seedSalt: 0 });
      const p1 = starB.applyCase(rc, { isCompanion: true, bpRpOverride: bp1, seedSalt: 1 });
      const p2 = starC.applyCase(rc, {
        isCompanion: true,
        bpRpOverride: bp2,
        forceArchetype: isGiant && bp2 >= 0.95 ? 'red-giant' : null,
        giantMix: isGiant && bp2 >= 0.95 ? 0.88 : undefined,
        bulgeAmp: isGiant && bp2 >= 0.95 ? 0.008 : undefined,
        seedSalt: 2
      });

      cHighs[0].copy(p0.cHigh);
      cHighs[1].copy(p1.cHigh);
      cHighs[2].copy(p2.cHigh);

      starA.setRadius(radii[0]);
      starB.setRadius(radii[1]);
      starC.setRadius(radii[2]);

      const imagFlags = [im0, im1, thirdImagined];
      for (let i = 0; i < 3; i++) {
        baseIntensities[i] = imagFlags[i] ? dimmed([bp0 ?? baseBp, bp1, bp2][i], clamp) : (i === 0 ? 1.0 : 0.94);
        baseCoronas[i] = imagFlags[i] ? 0.38 : (i === 0 ? 1.0 : 0.92);
        stars[i].bodyMat.uniforms.uIntensity.value = baseIntensities[i];
      }

      // Ensure the brightest star is getStar(); in normal mode it is the one covered at 0.5.
      const lum0 = visualBrightness(bp0 ?? baseBp, radii[0], im0, clamp);
      const lum1 = visualBrightness(bp1, radii[1], im1, clamp);
      const lum2 = visualBrightness(bp2, radii[2], thirdImagined, clamp);
      pairSwap = !isGiant && lum1 > lum0;
      if (isGiant) {
        brightestStar = lum2 >= Math.max(lum0, lum1) ? starC : (lum1 > lum0 ? starB : starA);
      } else {
        brightestStar = lum2 > Math.max(lum0, lum1) ? starC : (pairSwap ? starB : starA);
      }

      // Separation budgets guarantee zero collisions at every phase; in giant mode the
      // inner pair stays compact enough to vanish completely behind the giant at phase 0.5.
      const innerSep = isGiant
        ? Math.max((radii[0] + radii[1]) * 1.42, 1.62)
        : Math.max((radii[0] + radii[1]) * 2.25, 2.45);
      const qIn = clamp(Math.pow(radii[1] / Math.max(0.1, radii[0]), 1.35), 0.32, 0.92);
      aInA = (innerSep * qIn) / (1 + qIn);
      aInB = innerSep - aInA;

      const pairSweep = Math.max(aInA + radii[0], aInB + radii[1]);
      const outerSep = isGiant
        ? Math.max(pairSweep + radii[2] + 2.35, 6.2)
        : Math.max(pairSweep + radii[2] + 2.15, 6.4);
      const qOut = isGiant
        ? 0.30
        : clamp(radii[2] / Math.max(0.2, radii[0] + radii[1]), 0.28, 0.60);
      if (isGiant) {
        aOutC = outerSep * qOut;
        aOutPair = outerSep - aOutC;
      } else {
        aOutPair = (outerSep * qOut) / (1 + qOut);
        aOutC = outerSep - aOutPair;
      }

      innerRingA.scale.setScalar(aInA);
      innerRingB.scale.setScalar(aInB);
      outerRingPair.scale.setScalar(aOutPair);
      outerRingC.scale.setScalar(aOutC);
      outerRingC.material.uniforms.uDashed.value = thirdImagined ? 1.0 : 0.0;
      innerRingB.material.uniforms.uDashed.value = im1 ? 1.0 : 0.0;

      const depth = clamp(rc.gDepth || 0.22, 0.05, 0.90);
      const eclImpact = lerp(0.42, 0.08, clamp((depth - 0.06) / 0.52, 0, 1));
      innerRoll = (rnd() < 0.5 ? -1 : 1) * lerp(0.10, 0.22, rnd());
      outerRoll = -innerRoll * 0.85;
      outerPhaseZero = isGiant ? 0.50 : 0.25;

      cam.dist = isGiant ? 11.4 + outerSep * 1.45 : 10.6 + outerSep * 1.42;
      cam.shiftX = 0.21;

      const D = Math.max(cam.dist, outerSep * 1.6);
      if (isGiant) {
        // Giant passes directly in front of the small hot pair at phase 0.5.
        const nearG = (D + aOutPair) / Math.max(D - aOutC, 1.0);
        outerImpactSin = clamp(0.05 * (radii[2] * nearG) / Math.max(1.0, aOutPair + aOutC * nearG), 0.0, 0.08);
        innerImpactSin = 0.34;
      } else {
        // Third star sweeps cleanly behind and in front on a tilted outer path; inner pair eclipses at 0.5.
        outerImpactSin = lerp(0.19, 0.27, rnd());
        const nearI = (D + aInA) / Math.max(D - aInB, 1.0);
        innerImpactSin = clamp(eclImpact * (radii[0] + radii[1] * nearI) / Math.max(0.8, aInA + aInB * nearI), 0.02, 0.42);
      }
    },

    getStar: () => brightestStar,

    update(phase, time, _flux, camera, height, _w, _ws, orbit) {
      const p = Number.isFinite(phase) ? clamp(phase, 0, 1) : 0.5;
      const animT = orbit?.still ? 0 : (Number.isFinite(time) ? time : 0);
      const hPx = Math.max(1, height || 914);
      const pitchOff = orbit && Number.isFinite(orbit.precessOff) ? orbit.precessOff * 0.22 : 0;

      if (orbit?.canonDir) {
        group.getWorldQuaternion(invGroupQ).invert();
        canonLocal.copy(orbit.canonDir).applyQuaternion(invGroupQ).normalize();
      } else {
        canonLocal.set(0, 0.14, 0.99).normalize();
      }

      const outerThetaCam = alignPlaneToSight(outerYaw, outerPlane, canonLocal, outerRoll, outerImpactSin, pitchOff, clamp);

      // Compute outer orbit orientation in group space so pairAnchor rides smoothly on the plane.
      outerYaw.updateMatrix();
      outerPlane.updateMatrix();
      outerQuat.setFromRotationMatrix(outerYaw.matrix).multiply(outerPlane.quaternion);

      const outerTheta = (p - outerPhaseZero) * TAU + outerThetaCam;
      const sOut = Math.sin(outerTheta);
      const cOut = Math.cos(outerTheta);
      starC.root.position.set(sOut * aOutC, 0, cOut * aOutC);
      pairPosLocal.set(-sOut * aOutPair, 0, -cOut * aOutPair).applyQuaternion(outerQuat);
      pairAnchor.position.copy(pairPosLocal);

      // Fix the inner pair's inertial plane to the exact authored sightline at phase 0.5.
      const halfOutTheta = (0.5 - outerPhaseZero) * TAU + outerThetaCam;
      pairPosAtHalf.set(-Math.sin(halfOutTheta) * aOutPair, 0, -Math.cos(halfOutTheta) * aOutPair).applyQuaternion(outerQuat);
      sightLocal.copy(canonLocal).multiplyScalar(Math.max(cam.dist, 12.0)).sub(pairPosAtHalf).normalize();
      const innerThetaCam = alignPlaneToSight(innerYaw, innerPlane, sightLocal, innerRoll, innerImpactSin, pitchOff, clamp);

      // Close pair completes 5 exact turns over the phase (seamless at 0 and 1).
      const innerTheta = (p - 0.5) * TAU * 5.0 + innerThetaCam + (pairSwap ? Math.PI : 0);
      const sIn = Math.sin(innerTheta);
      const cIn = Math.cos(innerTheta);
      starB.root.position.set(sIn * aInB, 0, cIn * aInB);
      starA.root.position.set(-sIn * aInA, 0, -cIn * aInA);

      starA.body.rotation.y = animT * starA.profile.rotSpeed;
      starB.body.rotation.y = animT * starB.profile.rotSpeed;
      starC.body.rotation.y = animT * starC.profile.rotSpeed;

      group.updateMatrixWorld(true);
      orbit?.approach?.(camera);

      for (let i = 0; i < 3; i++) stars[i].body.getWorldPosition(positions[i]);
      applyMutualLighting(stars, positions, radii, cHighs, baseIntensities, tmpVec, sumDir, sumTint);
      sortStarsByDepth(stars, positions, radii, baseCoronas, camera, eye, dists, order, pair);

      // Keep the dashed orbit line of an imagined third star gently visible even at rest.
      if (thirdImagined) {
        outerRingC.visible = true;
        const curOp = outerRingC.material.uniforms.uOpacity.value;
        outerRingC.material.uniforms.uOpacity.value = Math.max(curOp, 0.12);
      }

      starA.update(animT, camera, hPx);
      starB.update(animT, camera, hPx);
      starC.update(animT, camera, hPx);
    }
  };
}

// ===========================================================================
// 2. quadruple-system ("Four stars")
// ===========================================================================

function buildQuadrupleSystemStage(kit, lean, track) {
  const { makeStarMesh, makeOrbitRing, makeDiscPair, PALETTE, clamp, lerp, mulberry32, hashString } = kit;
  const group = new T.Group();
  group.name = 'Stage: quadruple-system';

  const outerYaw = new T.Group();
  outerYaw.name = 'Quadruple Outer Azimuth';
  group.add(outerYaw);

  const outerPlane = new T.Group();
  outerPlane.name = 'Quadruple Outer Plane';
  outerYaw.add(outerPlane);

  const pairAAnchor = new T.Group();
  pairAAnchor.name = 'Quadruple Focus Pair Anchor';
  group.add(pairAAnchor);

  const pairAYaw = new T.Group();
  pairAYaw.name = 'Quadruple Focus Pair Azimuth';
  pairAAnchor.add(pairAYaw);

  const pairAPlane = new T.Group();
  pairAPlane.name = 'Quadruple Focus Pair Plane';
  pairAYaw.add(pairAPlane);

  const pairBAnchor = new T.Group();
  pairBAnchor.name = 'Quadruple Distant Pair Anchor';
  group.add(pairBAnchor);

  const pairBYaw = new T.Group();
  pairBYaw.name = 'Quadruple Distant Pair Azimuth';
  pairBAnchor.add(pairBYaw);

  const pairBPlane = new T.Group();
  pairBPlane.name = 'Quadruple Distant Pair Plane';
  pairBYaw.add(pairBPlane);

  const star0 = makeStarMesh({ radius: 0.86, bpRp: 0.48, lean, name: 'Quadruple Pair A Primary', seed: 9201, track });
  const star1 = makeStarMesh({ radius: 0.56, bpRp: 1.32, lean, name: 'Quadruple Pair A Companion', seed: 9202, track });
  const star2 = makeStarMesh({ radius: 0.74, bpRp: 0.08, lean, name: 'Quadruple Pair B Primary', seed: 9203, track });
  const star3 = makeStarMesh({ radius: 0.46, bpRp: 1.88, lean, name: 'Quadruple Pair B Companion', seed: 9204, track });

  pairAPlane.add(star0.root, star1.root);
  pairBPlane.add(star2.root, star3.root);

  const outerRingA = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 144 : 220,
    color: PALETTE.ivory,
    opacity: 0.13,
    name: 'Quadruple Outer Orbit A',
    track
  });
  const outerRingB = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 144 : 220,
    color: PALETTE.gold,
    opacity: 0.10,
    dashed: true,
    dashCount: 52,
    dashDuty: 0.38,
    name: 'Quadruple Outer Orbit B',
    track
  });
  const baryCross = makeBarycentreCross(PALETTE.ivory, track, 'Quadruple Barycentre');
  outerPlane.add(outerRingA, outerRingB, baryCross);

  const innerRingA = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 96 : 160,
    color: PALETTE.ivory,
    opacity: 0.15,
    name: 'Quadruple Pair A Orbit',
    track
  });
  const innerRingB = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 96 : 160,
    color: PALETTE.ice,
    opacity: 0.13,
    name: 'Quadruple Pair B Orbit',
    track
  });
  pairAPlane.add(innerRingA);
  pairBPlane.add(innerRingB);

  const stars = [star0, star1, star2, star3];
  const positions = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const radii = [0.86, 0.56, 0.74, 0.46];
  const cHighs = [new T.Color(1, 1, 1), new T.Color(1, 1, 1), new T.Color(1, 1, 1), new T.Color(1, 1, 1)];
  const baseIntensities = [1.0, 0.94, 0.96, 0.90];
  const baseCoronas = [1.0, 0.92, 0.96, 0.88];
  const dists = [0, 0, 0, 0];
  const order = [0, 1, 2, 3];
  const pair = makeDiscPair();

  const eye = new T.Vector3();
  const invGroupQ = new T.Quaternion();
  const canonLocal = new T.Vector3();
  const sightLocal = new T.Vector3();
  const outerQuat = new T.Quaternion();
  const posA = new T.Vector3();
  const posB = new T.Vector3();
  const posAHalf = new T.Vector3();
  const tmpVec = new T.Vector3();
  const sumDir = new T.Vector3();
  const sumTint = new T.Color();

  let brightestStar = star0;
  let pairASwap = false;
  let a0 = 0.85, a1 = 1.45;
  let a2 = 0.78, a3 = 1.32;
  let aOutA = 5.0, aOutB = 6.0;
  let outerRoll = -0.18;
  let outerImpactSin = 0.34;
  let innerARoll = 0.14;
  let innerAImpactSin = 0.10;
  let innerBPitch = 0.62;
  let innerBYawOff = 0.55;
  let innerBRoll = -0.28;
  let phaseOffB = 0.18;

  const cam = { dist: 21.8, fov: 38, elev: 0.15, az: 0.18, shiftX: 0.21, shiftY: 0.0, driftAz: 0.032, driftEl: 0.010 };

  return {
    group,
    cam,
    stars,
    placesCamera: true,
    minScaleZoom: 0.90,
    maxScaleZoom: 1.24,
    lens: { bloom: 0.27, exposure: 0.98, knee: 0.74, sky: 0.43 },

    configure(rc) {
      const scene = rc.raw?.scene || null;
      const rnd = mulberry32(hashString(rc.raw?.source_id || rc.id || 'quadruple-system'));

      const baseBp = finiteOr(rc.bp_rp, 0.56);
      const bp0 = parseColour(scene, 0, null);
      const effBp0 = bp0 ?? baseBp;
      let bp1Def, bp2Def, bp3Def, r2Def;
      if (effBp0 < 0.45) {
        bp1Def = 1.18 + rnd() * 0.22;
        bp2Def = 0.68 + rnd() * 0.18;
        bp3Def = 1.85 + rnd() * 0.40;
        r2Def = 0.78 + rnd() * 0.16;
      } else if (effBp0 < 1.15) {
        bp1Def = 1.38 + rnd() * 0.24;
        bp2Def = 0.22 + rnd() * 0.18;
        bp3Def = 1.92 + rnd() * 0.42;
        r2Def = 0.62 + rnd() * 0.12;
      } else {
        bp1Def = 0.85 + rnd() * 0.18;
        bp2Def = 0.32 + rnd() * 0.18;
        bp3Def = 2.05 + rnd() * 0.40;
        r2Def = 0.50 + rnd() * 0.10;
      }
      const bp1 = parseColour(scene, 1, bp1Def);
      const bp2 = parseColour(scene, 2, bp2Def);
      const bp3 = parseColour(scene, 3, bp3Def);

      const rel = parseRadii(scene, [1.0, 0.62 + rnd() * 0.16, r2Def, 0.44 + rnd() * 0.14], clamp);
      const maxRel = Math.max(rel[0], rel[1], rel[2], rel[3]);
      const baseScale = Math.min(0.88, 1.26 / maxRel);
      for (let i = 0; i < 4; i++) radii[i] = rel[i] * baseScale;

      const p0 = star0.applyCase(rc, { bpRpOverride: bp0, seedSalt: 0 });
      const p1 = star1.applyCase(rc, { isCompanion: true, bpRpOverride: bp1, seedSalt: 1 });
      const p2 = star2.applyCase(rc, { isCompanion: true, bpRpOverride: bp2, seedSalt: 2 });
      const p3 = star3.applyCase(rc, { isCompanion: true, bpRpOverride: bp3, seedSalt: 3 });

      cHighs[0].copy(p0.cHigh);
      cHighs[1].copy(p1.cHigh);
      cHighs[2].copy(p2.cHigh);
      cHighs[3].copy(p3.cHigh);

      const bps = [effBp0, bp1, bp2, bp3];
      let bestLum = -1;
      let bestIdx = 0;
      const lums = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        stars[i].setRadius(radii[i]);
        const im = isStarImagined(scene, i);
        baseIntensities[i] = im ? dimmed(bps[i], clamp) : (i === 0 ? 1.0 : 0.94);
        baseCoronas[i] = im ? 0.38 : (i === 0 ? 1.0 : 0.92);
        stars[i].bodyMat.uniforms.uIntensity.value = baseIntensities[i];
        lums[i] = visualBrightness(bps[i], radii[i], im, clamp);
        if (lums[i] > bestLum) {
          bestLum = lums[i];
          bestIdx = i;
        }
      }
      pairASwap = lums[1] > lums[0];
      brightestStar = stars[bestIdx];

      const sepA = Math.max((radii[0] + radii[1]) * 2.15, 2.35);
      const qA = clamp(Math.pow(radii[1] / Math.max(0.1, radii[0]), 1.35), 0.32, 0.92);
      a0 = (sepA * qA) / (1 + qA);
      a1 = sepA - a0;

      const sepB = Math.max((radii[2] + radii[3]) * 2.15, 2.15);
      const qB = clamp(Math.pow(radii[3] / Math.max(0.1, radii[2]), 1.35), 0.32, 0.92);
      a2 = (sepB * qB) / (1 + qB);
      a3 = sepB - a2;

      const sweepA = Math.max(a0 + radii[0], a1 + radii[1]);
      const sweepB = Math.max(a2 + radii[2], a3 + radii[3]);
      const outerSep = Math.max(sweepA + sweepB + 5.8, 10.8);
      const massA = radii[0] + radii[1];
      const massB = radii[2] + radii[3];
      const qOut = clamp(massB / Math.max(0.2, massA), 0.55, 1.35);
      aOutA = (outerSep * qOut) / (1 + qOut);
      aOutB = outerSep - aOutA;

      outerRingA.scale.setScalar(aOutA);
      outerRingB.scale.setScalar(aOutB);
      innerRingA.scale.setScalar(a1);
      innerRingB.scale.setScalar(a3);
      innerRingA.material.uniforms.uDashed.value = isStarImagined(scene, 1) ? 1.0 : 0.0;
      innerRingB.material.uniforms.uDashed.value = (isStarImagined(scene, 2) || isStarImagined(scene, 3)) ? 1.0 : 0.0;

      const depth = clamp(rc.gDepth || 0.20, 0.05, 0.90);
      const eclImpact = lerp(0.40, 0.08, clamp((depth - 0.05) / 0.52, 0, 1));
      outerRoll = (rnd() < 0.5 ? -1 : 1) * lerp(0.16, 0.26, rnd());
      outerImpactSin = lerp(0.30, 0.38, rnd());
      innerARoll = -outerRoll * 0.72;
      innerBPitch = lerp(0.48, 0.78, rnd());
      innerBYawOff = lerp(-0.65, 0.65, rnd());
      innerBRoll = lerp(-0.34, 0.34, rnd());
      phaseOffB = rnd() * TAU;

      // The wide orbit keeps clear of the panel at the right.
      cam.dist = 14.6 + outerSep * 1.36;
      cam.shiftX = 0.21;

      const dNear = Math.max(cam.dist - aOutA, 6.5);
      const nearA = (dNear + a0) / Math.max(dNear - a1, 1.0);
      innerAImpactSin = clamp(eclImpact * (radii[0] + radii[1] * nearA) / Math.max(0.8, a0 + a1 * nearA), 0.02, 0.40);
    },

    getStar: () => brightestStar,

    update(phase, time, _flux, camera, height, _w, _ws, orbit) {
      const p = Number.isFinite(phase) ? clamp(phase, 0, 1) : 0.5;
      const animT = orbit?.still ? 0 : (Number.isFinite(time) ? time : 0);
      const hPx = Math.max(1, height || 914);
      const pitchOff = orbit && Number.isFinite(orbit.precessOff) ? orbit.precessOff * 0.20 : 0;

      if (orbit?.canonDir) {
        group.getWorldQuaternion(invGroupQ).invert();
        canonLocal.copy(orbit.canonDir).applyQuaternion(invGroupQ).normalize();
      } else {
        canonLocal.set(0, 0.15, 0.99).normalize();
      }

      // Pair A passes through the near side (+Z) at phase 0.5 while Pair B shines in deep background.
      const outerThetaCam = alignPlaneToSight(outerYaw, outerPlane, canonLocal, outerRoll, outerImpactSin, pitchOff, clamp);
      outerYaw.updateMatrix();
      outerPlane.updateMatrix();
      outerQuat.setFromRotationMatrix(outerYaw.matrix).multiply(outerPlane.quaternion);

      const outerTheta = (p - 0.5) * TAU + outerThetaCam;
      const sOut = Math.sin(outerTheta);
      const cOut = Math.cos(outerTheta);
      posA.set(sOut * aOutA, 0, cOut * aOutA).applyQuaternion(outerQuat);
      posB.set(-sOut * aOutB, 0, -cOut * aOutB).applyQuaternion(outerQuat);
      pairAAnchor.position.copy(posA);
      pairBAnchor.position.copy(posB);

      // Pair A inertial plane aligned to exact sightline at phase 0.5 (near side).
      posAHalf.set(Math.sin(outerThetaCam) * aOutA, 0, Math.cos(outerThetaCam) * aOutA).applyQuaternion(outerQuat);
      sightLocal.copy(canonLocal).multiplyScalar(Math.max(cam.dist, 14.0)).sub(posAHalf).normalize();
      const innerACam = alignPlaneToSight(pairAYaw, pairAPlane, sightLocal, innerARoll, innerAImpactSin, pitchOff, clamp);

      // Pair B keeps its own contrasting inclined plane in space.
      pairBYaw.rotation.y = outerYaw.rotation.y + innerBYawOff;
      pairBPlane.rotation.set(innerBPitch, 0, innerBRoll);

      // Pair A completes 7 exact turns; Pair B completes 4 exact turns (seamless loop).
      // The Story film turns both pairs at their measured rates and brings in the second pair on its cue.
      const film = orbit?.pairs, shown = film ? film.shown : 1;
      pairBAnchor.visible = shown > 0.001;
      pairBAnchor.scale.setScalar(Math.max(0.001, shown));
      const thetaA = (film ? film.first : (p - 0.5) * 7.0) * TAU + innerACam + (pairASwap ? Math.PI : 0);
      const sA = Math.sin(thetaA);
      const cA = Math.cos(thetaA);
      star1.root.position.set(sA * a1, 0, cA * a1);
      star0.root.position.set(-sA * a0, 0, -cA * a0);

      const thetaB = (film ? film.second : (p - 0.5) * 4.0) * TAU + phaseOffB;
      const sB = Math.sin(thetaB);
      const cB = Math.cos(thetaB);
      star3.root.position.set(sB * a3, 0, cB * a3);
      star2.root.position.set(-sB * a2, 0, -cB * a2);

      for (let i = 0; i < 4; i++) {
        stars[i].body.rotation.y = animT * stars[i].profile.rotSpeed;
      }

      group.updateMatrixWorld(true);
      orbit?.approach?.(camera);

      for (let i = 0; i < 4; i++) stars[i].body.getWorldPosition(positions[i]);
      applyMutualLighting(stars, positions, radii, cHighs, baseIntensities, tmpVec, sumDir, sumTint);
      sortStarsByDepth(stars, positions, radii, baseCoronas, camera, eye, dists, order, pair);

      for (let i = 0; i < 4; i++) stars[i].update(animT, camera, hPx);
    }
  };
}

// ===========================================================================
// 3. tilting-orbit ("An orbit that tips")
// ===========================================================================

function buildTiltingOrbitStage(kit, lean, track) {
  const { makeStarMesh, makeOrbitRing, makeDiscPair, PALETTE, clamp, lerp, mulberry32, hashString } = kit;
  const group = new T.Group();
  group.name = 'Stage: tilting-orbit';

  const orbitYaw = new T.Group();
  orbitYaw.name = 'Tilting Binary Azimuth';
  group.add(orbitYaw);

  const activePlane = new T.Group();
  activePlane.name = 'Tilting Binary Active Plane';
  orbitYaw.add(activePlane);

  const starA = makeStarMesh({ radius: 0.96, bpRp: 0.86, lean, name: 'Tilting Binary Primary', seed: 9301, track });
  const starB = makeStarMesh({ radius: 0.86, bpRp: 0.98, lean, name: 'Tilting Binary Companion', seed: 9302, track });
  activePlane.add(starA.root, starB.root);

  // Active orbit line stays faintly visible so the current tilt reads clearly against the past fan.
  const activeRing = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 112 : 180,
    color: PALETTE.gold,
    opacity: 0.16,
    isReticle: true,
    renderOrder: 1,
    name: 'Tilting Active Orbit',
    track
  });
  activePlane.add(activeRing);

  // Past orbits fan out as delicate thin lines trailing the tipping plane.
  const fanCount = lean ? 4 : 6;
  const fanRings = [];
  for (let k = 0; k < fanCount; k++) {
    const fade = lerp(0.115, 0.026, k / Math.max(1, fanCount - 1));
    const ring = makeOrbitRing(1.0, 1.0, {
      segments: lean ? 96 : 156,
      color: PALETTE.ivory,
      opacity: fade,
      isReticle: true,
      renderOrder: 0,
      name: `Tilting Past Orbit ${k + 1}`,
      track
    });
    orbitYaw.add(ring);
    fanRings.push(ring);
  }

  // Distant imagined perturber on an inclined dashed outer orbit.
  const outerPlane = new T.Group();
  outerPlane.name = 'Tilting Perturber Plane';
  orbitYaw.add(outerPlane);

  const starC = makeStarMesh({ radius: 0.36, bpRp: 1.85, lean, name: 'Tilting Imagined Third Star', seed: 9303, track });
  outerPlane.add(starC.root);

  const outerRing = makeOrbitRing(1.0, 0.92, {
    segments: lean ? 120 : 196,
    color: PALETTE.ivory,
    opacity: 0.125,
    dashed: true,
    dashCount: 64,
    dashDuty: 0.42,
    isReticle: true,
    renderOrder: 0,
    name: 'Tilting Perturber Dashed Orbit',
    track
  });
  outerPlane.add(outerRing);

  const stars = [starA, starB, starC];
  const positions = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const radii = [0.96, 0.86, 0.36];
  const cHighs = [new T.Color(1, 1, 1), new T.Color(1, 1, 1), new T.Color(1, 1, 1)];
  const baseIntensities = [1.0, 0.95, 0.42];
  const baseCoronas = [1.0, 0.94, 0.36];
  const dists = [0, 0, 0];
  const order = [0, 1, 2];
  const pair = makeDiscPair();

  const eye = new T.Vector3();
  const invGroupQ = new T.Quaternion();
  const canonLocal = new T.Vector3();
  const tmpVec = new T.Vector3();
  const sumDir = new T.Vector3();
  const sumTint = new T.Color();

  let brightestStar = starA;
  let pairSwap = false;
  let a1 = 1.65, a2 = 1.85;
  let outerRx = 7.4, outerRz = 6.8;
  let baseRoll = -0.14;
  let maxTilt = 0.56;
  let drawn = stars;
  let outerPhaseOff = 0.455;
  let outerIncl = 0.86;
  let outerRoll = 0.34;

  const cam = { dist: 19.2, fov: 38, elev: 0.12, az: 0.20, shiftX: 0.21, shiftY: 0.0, driftAz: 0.032, driftEl: 0.010 };

  function tiltAtPhase(ph) {
    // Symmetric cosine tipping: tilted away at 0 and 1, exact edge-on at 0.5.
    const w = ((ph % 1) + 1) % 1;
    return maxTilt * 0.5 * (1.0 + Math.cos(w * TAU));
  }

  return {
    group,
    cam,
    stars,
    placesCamera: true,
    minScaleZoom: 0.92,
    maxScaleZoom: 1.24,
    lens: { bloom: 0.27, exposure: 0.98, knee: 0.74, sky: 0.42 },

    configure(rc) {
      const scene = rc.raw?.scene || null;
      const rnd = mulberry32(hashString(rc.raw?.source_id || rc.id || 'tilting-orbit'));

      const rel = parseRadii(scene, [1.0, 0.84 + rnd() * 0.14, 0.36 + rnd() * 0.09], clamp);
      const maxInner = Math.max(rel[0], rel[1]);
      const baseScale = Math.min(0.96, 1.18 / maxInner);
      radii[0] = rel[0] * baseScale;
      radii[1] = rel[1] * baseScale;
      radii[2] = Math.min(0.46, rel[2] * baseScale);

      const baseBp = finiteOr(rc.bp_rp, 0.88);
      const bp0 = parseColour(scene, 0, null);
      const effBp0 = bp0 ?? baseBp;
      const bp1 = parseColour(scene, 1, effBp0 + 0.08 + rnd() * 0.14);
      const bp2 = parseColour(scene, 2, 1.65 + rnd() * 0.55);

      const p0 = starA.applyCase(rc, { bpRpOverride: bp0, seedSalt: 0 });
      const p1 = starB.applyCase(rc, { isCompanion: true, bpRpOverride: bp1, seedSalt: 1 });
      const p2 = starC.applyCase(rc, { isCompanion: true, bpRpOverride: bp2, seedSalt: 2 });

      cHighs[0].copy(p0.cHigh);
      cHighs[1].copy(p1.cHigh);
      cHighs[2].copy(p2.cHigh);

      for (let i = 0; i < 3; i++) stars[i].setRadius(radii[i]);
      const im0 = isStarImagined(scene, 0);
      const im1 = isStarImagined(scene, 1);
      // Third outer star is always imagined as the possible driver of the tipping.
      baseIntensities[0] = im0 ? dimmed(effBp0, clamp) : 1.0;
      baseIntensities[1] = im1 ? dimmed(bp1, clamp) : 0.95;
      baseIntensities[2] = 0.42;
      baseCoronas[0] = im0 ? 0.38 : 1.0;
      baseCoronas[1] = im1 ? 0.38 : 0.94;
      baseCoronas[2] = 0.36;
      for (let i = 0; i < 3; i++) stars[i].bodyMat.uniforms.uIntensity.value = baseIntensities[i];

      const lum0 = visualBrightness(effBp0, radii[0], im0, clamp);
      const lum1 = visualBrightness(bp1, radii[1], im1, clamp);
      // At the dip the brighter star is covered, unless the report says that the smaller one hides.
      pairSwap = typeof scene?.hides === 'boolean' ? scene.hides : lum1 > lum0;
      brightestStar = lum1 > lum0 ? starB : starA;
      // Without a word about a third body none is drawn.
      outerPlane.visible = scene?.third !== false;

      const sep = Math.max((radii[0] + radii[1]) * 2.28, 3.95);
      const q = clamp(Math.pow(radii[1] / Math.max(0.1, radii[0]), 1.25), 0.40, 0.98);
      a1 = (sep * q) / (1 + q);
      a2 = sep - a1;

      const ringR = Math.max(a1, a2);
      activeRing.scale.setScalar(ringR);
      for (let k = 0; k < fanRings.length; k++) fanRings[k].scale.setScalar(ringR);

      outerRx = Math.max(sep * 1.95, 7.6);
      outerRz = outerRx * 0.92;
      outerRing.scale.set(outerRx, 1.0, outerRx);

      baseRoll = (rnd() < 0.5 ? -1 : 1) * lerp(0.10, 0.20, rnd());
      maxTilt = lerp(0.62, 0.74, rnd());
      outerIncl = lerp(0.76, 0.96, rnd());
      outerRoll = -baseRoll * 2.1;
      // At phase 0.5 the dim outer star stands behind the pair and above it. The near half of its wide path lies below the picture.
      outerPhaseOff = 0.455 + (rnd() - 0.5) * 0.03;

      // A third star that is not drawn lights nothing, hides nothing and needs no room.
      drawn = outerPlane.visible ? stars : stars.slice(0, 2);
      cam.dist = outerPlane.visible ? 11.2 + outerRx * 1.12 : 8.6 + sep * 1.9;
      cam.shiftX = 0.21;
    },

    getStar: () => brightestStar,

    update(phase, time, _flux, camera, height, _w, _ws, orbit) {
      const p = Number.isFinite(phase) ? clamp(phase, 0, 1) : 0.5;
      const animT = orbit?.still ? 0 : (Number.isFinite(time) ? time : 0);
      const hPx = Math.max(1, height || 914);
      const pitchOff = orbit && Number.isFinite(orbit.precessOff) ? orbit.precessOff * 0.18 : 0;

      if (orbit?.canonDir) {
        group.getWorldQuaternion(invGroupQ).invert();
        canonLocal.copy(orbit.canonDir).applyQuaternion(invGroupQ).normalize();
      } else {
        canonLocal.set(0, 0.12, 0.99).normalize();
      }

      orbitYaw.rotation.y = Math.atan2(canonLocal.x, canonLocal.z);
      const elC = Math.asin(clamp(canonLocal.y, -1, 1));
      const curTilt = tiltAtPhase(p);
      const pitch = curTilt - elC + pitchOff;
      activePlane.rotation.set(pitch, 0, baseRoll);

      const pe = pitch + elC;
      const thetaCam = Math.atan2(Math.sin(pe) * Math.sin(baseRoll), Math.cos(pe));

      // Two similar stars complete 6 exact turns over the phase (full eclipse at 0.5).
      const theta = (p - 0.5) * TAU * 6.0 + thetaCam + (pairSwap ? Math.PI : 0);
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      starB.root.position.set(st * a2, 0, ct * a2);
      starA.root.position.set(-st * a1, 0, -ct * a1);

      // Fan of past orbits trails behind the current phase so the tipping reads at a glance.
      const stepBack = 0.34 / fanRings.length;
      for (let k = 0; k < fanRings.length; k++) {
        const pastTilt = tiltAtPhase(p - (k + 1) * stepBack);
        fanRings[k].rotation.set(pastTilt - elC + pitchOff, 0, baseRoll);
      }

      outerPlane.rotation.set(outerIncl - elC, 0.18, outerRoll);
      const outAng = (p - 0.5 + outerPhaseOff) * TAU;
      starC.root.position.set(Math.sin(outAng) * outerRx, 0, Math.cos(outAng) * outerRz);
      // The Story film says "something unseen": there only its supposed path fades in, and nothing shines on it.
      const unseen = Number.isFinite(orbit?.unseen), lit = unseen ? drawn.slice(0, 2) : drawn;
      starC.root.visible = !unseen;
      outerRing.visible = !unseen || orbit.unseen > .002;
      outerRing.material.uniforms.uOpacity.value = unseen ? .30 * orbit.unseen : .125;

      starA.body.rotation.y = animT * starA.profile.rotSpeed;
      starB.body.rotation.y = animT * starB.profile.rotSpeed;
      starC.body.rotation.y = animT * starC.profile.rotSpeed;

      group.updateMatrixWorld(true);
      orbit?.approach?.(camera);

      for (let i = 0; i < lit.length; i++) stars[i].body.getWorldPosition(positions[i]);
      applyMutualLighting(lit, positions, radii, cHighs, baseIntensities, tmpVec, sumDir, sumTint);
      sortStarsByDepth(lit, positions, radii, baseCoronas, camera, eye, dists, order, pair);

      for (const star of lit) star.update(animT, camera, hPx);
    }
  };
}

// ===========================================================================
// 4. hot-companion ("A hot dwarf with a gas disc")
// ===========================================================================

function buildHotCompanionStage(kit, lean, track) {
  const { makeStarMesh, makeOrbitRing, makeDiscPair, makeAnnulusXZ, GLSL_NOISE, PALETTE, clamp, lerp, mulberry32, hashString } = kit;
  const group = new T.Group();
  group.name = 'Stage: hot-companion';

  const orbitYaw = new T.Group();
  orbitYaw.name = 'Hot Companion Azimuth';
  group.add(orbitYaw);

  const orbitPlane = new T.Group();
  orbitPlane.name = 'Hot Companion Orbit Plane';
  orbitYaw.add(orbitPlane);

  // Co-rotating frame keeps donor on -Z and dwarf+disc on +Z so the curved stream
  // needs zero CPU vertex updates per frame.
  const binaryFrame = new T.Group();
  binaryFrame.name = 'Hot Companion Binary Frame';
  orbitPlane.add(binaryFrame);

  const donor = makeStarMesh({
    radius: 1.24,
    bpRp: 1.18,
    lean,
    name: 'Hot Companion Donor Star',
    seed: 9401,
    track
  });
  const dwarf = makeStarMesh({
    radius: 0.34,
    bpRp: -0.22,
    archetype: 'white-dwarf',
    diffraction: 0.36,
    lean,
    name: 'Hot Companion White Dwarf',
    seed: 9402,
    track
  });
  binaryFrame.add(donor.root, dwarf.root);

  const ringDonor = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 108 : 168,
    color: PALETTE.gold,
    opacity: 0.08,
    dashed: true,
    dashCount: 40,
    dashDuty: 0.36,
    name: 'Hot Companion Donor Orbit',
    track
  });
  const ringDwarf = makeOrbitRing(1.0, 1.0, {
    segments: lean ? 128 : 200,
    color: PALETTE.ivory,
    opacity: 0.13,
    name: 'Hot Companion Dwarf Orbit',
    track
  });
  orbitPlane.add(ringDonor, ringDwarf);

  // Flat turbulent spinning gas disc around the white dwarf: one draw call.
  const DISC_RIN = 0.42;
  const DISC_ROUT = 1.92;
  const discGeo = makeAnnulusXZ(DISC_RIN, DISC_ROUT, lean ? 72 : 128, lean ? 10 : 18, 0.0, track);
  const discFbm = lean ? 'fbm3' : 'fbm4';
  const discFine = lean ? 'snoise' : 'fbm3';
  const discMat = track(new T.ShaderMaterial({
    name: 'Hot Companion Accretion Disc',
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uRIn: { value: DISC_RIN },
      uROut: { value: DISC_ROUT },
      uFlare: { value: 0 },
      uHotspotAng: { value: -Math.PI * 0.72 },
      uDipDensity: { value: 1.0 },
      uRedden: { value: 0.0 },
      uSeed: { value: 3.1 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRIn;
      uniform float uROut;
      uniform float uFlare;
      uniform float uHotspotAng;
      uniform float uDipDensity;
      uniform float uRedden;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vLocalPos;

      ${GLSL_NOISE}

      void main() {
        float r = length(vLocalPos.xz);
        float span = max(0.001, uROut - uRIn);
        float rf = clamp((r - uRIn) / span, 0.0, 1.0);
        float ang = atan(vLocalPos.z, vLocalPos.x);

        // Prograde Keplerian shear (decreasing azimuth) with trailing spirals.
        // Blend two sheared rings so no seam ever forms across -pi / +pi.
        float rNorm = max(0.25, r / max(0.1, uRIn));
        float kepler = pow(rNorm, -1.15);
        float rotA = ang + uTime * (0.28 + 0.52 * kepler) - log(rNorm) * 3.6;
        float rotB = ang + uTime * (0.16 + 0.24 * kepler) - log(rNorm) * 2.1;

        vec3 pA = vec3(cos(rotA) * r * 1.45, sin(rotA) * r * 1.45, r * 2.15 + uSeed);
        vec3 pB = vec3(cos(rotB) * r * 2.55, sin(rotB) * r * 2.55, r * 3.40 - uTime * 0.09 + uSeed * 1.7);
        float n1 = ${discFbm}(pA);
        float n2 = ${discFine}(pB);

        // Two-armed trailing tidal spiral shocks anchored in the co-rotating binary frame.
        float spiralPhase = 2.0 * (ang - uHotspotAng) - log(rNorm) * 5.2 + n1 * 0.95;
        float shockWave = 0.5 + 0.5 * cos(spiralPhase + uTime * 0.22);
        float shock = pow(max(shockWave, 0.0001), 4.5) * smoothstep(0.06, 0.34, rf) * (1.0 - smoothstep(0.70, 1.0, rf));

        // Concentric sheared gas filaments and soft noisy outer rim.
        float rings = 0.5 + 0.5 * sin(r * 13.0 + n1 * 4.2 + n2 * 1.8);
        float turb = clamp(0.54 + 0.34 * n1 + 0.22 * n2 + 0.14 * (rings - 0.5), 0.10, 1.35);

        float innerEdge = smoothstep(0.0, 0.10, rf);
        float outerEdge = 1.0 - smoothstep(0.62, 1.0, rf + n1 * 0.10);
        float radialEnv = innerEdge * outerEdge;
        if (radialEnv < 0.004) discard;

        // Stream impact hot spot on the trailing outer edge.
        float dHot = atan(sin(ang - uHotspotAng), cos(ang - uHotspotAng));
        float hotArc = gaussian(dHot / 0.28) * gaussian((rf - 0.80) / 0.14);

        // Radial temperature gradient: hot white-blue inner boundary -> warm gold mid -> cool orange rim.
        // Outburst flare pushes hot gas outward across the disc.
        float heatShift = clamp(rf - uFlare * 0.26 * (1.0 - rf * 0.4), 0.0, 1.0);
        vec3 colInner = vec3(1.25, 1.42, 1.82);
        vec3 colMid = vec3(1.18, 0.92, 0.62);
        vec3 colOuter = mix(vec3(0.84, 0.36, 0.11), vec3(0.70, 0.22, 0.07), uRedden);
        vec3 colRim = vec3(0.16, 0.055, 0.022);

        vec3 gasCol = mix(colInner, colMid, smoothstep(0.04, 0.42, heatShift));
        gasCol = mix(gasCol, colOuter, smoothstep(0.36, 0.78, heatShift));
        gasCol = mix(gasCol, colRim, smoothstep(0.74, 1.0, rf));

        // Inner boundary layer glow, spiral shock heating, and stream impact arc.
        float innerGlow = exp(-rf * 8.5) * (0.65 + 0.95 * uFlare);
        vec3 shockCol = mix(vec3(1.05, 0.72, 0.38), vec3(1.15, 1.32, 1.75), 1.0 - heatShift);
        vec3 col = gasCol * (0.42 + 0.72 * turb);
        col += colInner * innerGlow * 0.78;
        col += shockCol * shock * (0.48 + 0.78 * uFlare);
        col += vec3(1.22, 1.38, 1.72) * hotArc * (0.58 + 0.45 * uFlare);
        col *= (1.0 + uFlare * (0.72 * (1.0 - rf * 0.45) + 0.30 * shock));

        // Optical thickness increases slightly with measured dip depth while staying wispy at the rim.
        float tau = radialEnv * (0.58 + 0.75 * turb + 0.45 * shock + 0.35 * innerGlow) * uDipDensity;
        float alpha = clamp(1.0 - exp(-tau * 1.18), 0.0, 0.92) * (1.0 - smoothstep(0.86, 1.0, rf + n1 * 0.06));
        if (alpha < 0.006) discard;

        gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(2.35)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const discMesh = new T.Mesh(discGeo, discMat);
  discMesh.name = 'Hot Companion Gas Disc';
  discMesh.renderOrder = 4;
  binaryFrame.add(discMesh);

  // GPU-evaluated quadratic Bezier accretion stream ribbon from donor L1 nose to disc rim: one draw call.
  const streamSegs = lean ? 28 : 52;
  const sVerts = (streamSegs + 1) * 2;
  const sPos = new Float32Array(sVerts * 3);
  const sParam = new Float32Array(sVerts * 2);
  const sIdx = [];
  for (let i = 0; i <= streamSegs; i++) {
    const t = i / streamSegs;
    sParam[i * 4] = t;
    sParam[i * 4 + 1] = -1;
    sParam[i * 4 + 2] = t;
    sParam[i * 4 + 3] = 1;
    if (i < streamSegs) {
      const a = i * 2;
      sIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const streamGeo = track(new T.BufferGeometry());
  streamGeo.setAttribute('position', new T.BufferAttribute(sPos, 3));
  streamGeo.setAttribute('aParam', new T.BufferAttribute(sParam, 2));
  streamGeo.setIndex(sIdx);
  streamGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 8.0);

  const streamMat = track(new T.ShaderMaterial({
    name: 'Hot Companion Gas Stream',
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    uniforms: {
      uP0: { value: new T.Vector3(0, 0, -0.2) },
      uP1: { value: new T.Vector3(-0.7, 0, 0.8) },
      uP2: { value: new T.Vector3(-0.9, 0, 1.8) },
      uWidth: { value: 0.14 },
      uTime: { value: 0 },
      uOpacity: { value: 0.58 },
      uFlare: { value: 0 },
      uColDonor: { value: new T.Color(1.05, 0.56, 0.22) },
      uColImpact: { value: new T.Color(0.95, 1.28, 1.85) }
    },
    vertexShader: /* glsl */ `
      attribute vec2 aParam;
      uniform vec3 uP0;
      uniform vec3 uP1;
      uniform vec3 uP2;
      uniform float uWidth;
      varying vec2 vSt;
      void main() {
        float t = aParam.x;
        float side = aParam.y;
        float it = 1.0 - t;
        vec3 pt = it * it * uP0 + 2.0 * it * t * uP1 + t * t * uP2;
        vec3 tang = 2.0 * it * (uP1 - uP0) + 2.0 * t * (uP2 - uP1);

        vec4 mvPt = modelViewMatrix * vec4(pt, 1.0);
        vec3 mvTan = mat3(modelViewMatrix) * tang;
        float tanLen = max(1e-4, length(mvTan));
        mvTan /= tanLen;
        float camLen = max(1e-4, length(mvPt.xyz));
        vec3 toCam = -mvPt.xyz / camLen;
        vec3 perp = cross(mvTan, toCam);
        float pLen = length(perp);
        perp = pLen > 1e-4 ? perp / pLen : vec3(0.0, 1.0, 0.0);

        // Stream leaves the L1 neck wider, narrows in free fall, then fans gently at impact.
        float w = uWidth * (0.45 + 0.55 * (1.0 - t) * (1.0 - t) + 0.42 * t * t * t);
        mvPt.xyz += perp * (side * w);
        vSt = vec2(t, side);
        gl_Position = projectionMatrix * mvPt;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uFlare;
      uniform vec3 uColDonor;
      uniform vec3 uColImpact;
      varying vec2 vSt;

      ${GLSL_NOISE}

      void main() {
        float t = vSt.x;
        float q = vSt.y;
        float core = exp(-q * q * 7.5) * (1.0 - smoothstep(0.75, 1.0, abs(q)));
        float ends = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.90, 1.0, t));
        float flow = ${discFine}(vec3(t * 7.5 - uTime * 1.15, q * 2.4, t * 2.0 + 1.3));
        float strand = clamp(0.55 + 0.45 * flow, 0.15, 1.25);
        float impact = gaussian((t - 0.94) / 0.09) * (0.55 + 0.55 * uFlare);
        float alpha = (core * ends * strand + impact * core * 0.65) * uOpacity;
        if (alpha < 0.004) discard;

        vec3 col = mix(uColDonor, uColImpact, smoothstep(0.35, 0.96, t));
        col *= (0.72 + 0.42 * strand + 0.35 * uFlare);
        col += uColImpact * impact * 0.95;
        gl_FragColor = vec4(min(col, vec3(2.2)), clamp(alpha, 0.0, 0.95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const streamMesh = new T.Mesh(streamGeo, streamMat);
  streamMesh.name = 'Hot Companion Gas Stream';
  streamMesh.renderOrder = 4;
  streamMesh.frustumCulled = false;
  streamMesh.userData.still = true; // its sphere above holds the whole curve
  binaryFrame.add(streamMesh);

  const stars = [donor, dwarf];
  const positions = [new T.Vector3(), new T.Vector3()];
  const radii = [1.24, 0.34];
  const cHighs = [new T.Color(1, 1, 1), new T.Color(1, 1, 1)];
  const baseIntensities = [1.0, 1.0];
  const baseCoronas = [1.0, 1.0];
  const pair = makeDiscPair();

  const invGroupQ = new T.Quaternion();
  const canonLocal = new T.Vector3();
  const dirToDwarf = new T.Vector3();
  const tmpVec = new T.Vector3();
  const sumDir = new T.Vector3();
  const sumTint = new T.Color();

  let a1 = 1.40, a2 = 3.25;
  let baseRoll = -0.16;
  let orbitImpactSin = 0.21;
  let flareAmp = 0.55;
  let discScale = 0.86;
  const HOTSPOT_ANG = -Math.PI * 0.72;

  const cam = { dist: 14.6, fov: 38, elev: 0.14, az: 0.22, shiftX: 0.21, shiftY: 0.0, driftAz: 0.034, driftEl: 0.012 };

  return {
    group,
    cam,
    stars,
    placesCamera: true,
    minScaleZoom: 0.94,
    maxScaleZoom: 1.24,
    lens: { bloom: 0.27, exposure: 0.98, knee: 0.74, sky: 0.42 },

    configure(rc) {
      const scene = rc.raw?.scene || null;
      const rnd = mulberry32(hashString(rc.raw?.source_id || rc.id || 'hot-companion'));

      const rel = parseRadii(scene, [1.0, 0.28], clamp);
      const donorBase = Math.min(1.24, 1.34 / Math.max(1.0, rel[0]));
      radii[0] = rel[0] * donorBase;
      // Keep the white dwarf compact inside the gas disc even if radii[1] is larger.
      radii[1] = clamp(rel[1] * donorBase, 0.26, radii[0] * 0.42);

      const bp0 = parseColour(scene, 0, null);
      const bp1 = parseColour(scene, 1, -0.22 + rnd() * 0.14);

      const p0 = donor.applyCase(rc, { bpRpOverride: bp0, seedSalt: 0 });
      const p1 = dwarf.applyCase(rc, {
        isCompanion: true,
        bpRpOverride: bp1,
        forceArchetype: 'white-dwarf',
        diffraction: 0.36,
        seedSalt: 1
      });

      cHighs[0].copy(p0.cHigh);
      cHighs[1].copy(p1.cHigh);
      donor.setRadius(radii[0]);
      dwarf.setRadius(radii[1]);

      const im0 = isStarImagined(scene, 0);
      const im1 = isStarImagined(scene, 1);
      baseIntensities[0] = im0 ? dimmed(bp0 ?? finiteOr(rc.bp_rp, 1.18), clamp) : 1.0;
      baseIntensities[1] = im1 ? dimmed(bp1, clamp) : 1.0;
      baseCoronas[0] = im0 ? 0.40 : 1.0;
      baseCoronas[1] = im1 ? 0.40 : 0.92;
      donor.bodyMat.uniforms.uIntensity.value = baseIntensities[0];
      dwarf.bodyMat.uniforms.uIntensity.value = baseIntensities[1];

      // Fit the disc cleanly inside the dwarf's Roche lobe with clear separation from the donor nose.
      discScale = clamp(radii[1] / 0.34, 0.76, 1.05);
      const rDiscOut = DISC_ROUT * discScale;
      const sep = Math.max(radii[0] * 1.45 + rDiscOut * 1.38, 4.65);
      const q = 0.30;
      a1 = sep * q;
      a2 = sep - a1;

      donor.root.position.set(0, 0, -a1);
      dwarf.root.position.set(0, 0, a2);
      discMesh.position.set(0, 0, a2);
      discMesh.scale.setScalar(discScale);

      ringDonor.scale.setScalar(a1);
      ringDwarf.scale.setScalar(a2);
      ringDwarf.material.uniforms.uDashed.value = im1 ? 1.0 : 0.0;

      // Ballistic stream from donor L1 nose curving towards the trailing (-X) disc rim.
      const p0z = -a1 + radii[0] * 1.08;
      const p2x = Math.cos(HOTSPOT_ANG) * rDiscOut * 0.90;
      const p2z = a2 + Math.sin(HOTSPOT_ANG) * rDiscOut * 0.90;
      streamMat.uniforms.uP0.value.set(0, 0, p0z);
      streamMat.uniforms.uP1.value.set(-rDiscOut * 0.42, 0.02, lerp(p0z, p2z, 0.56));
      streamMat.uniforms.uP2.value.set(p2x, 0, p2z);
      streamMat.uniforms.uWidth.value = clamp(radii[0] * 0.115, 0.10, 0.17);
      streamMat.uniforms.uColDonor.value.copy(p0.cHigh).multiplyScalar(0.72);
      streamMat.uniforms.uColImpact.value.setRGB(1.02, 1.34, 1.88);
      discMat.uniforms.uHotspotAng.value = HOTSPOT_ANG;
      discMat.uniforms.uSeed.value = 1.5 + rnd() * 24.0;

      flareAmp = Number.isFinite(scene?.flare) ? clamp(scene.flare, 0, 1) : lerp(0.35, 0.85, rnd());
      baseRoll = (rnd() < 0.5 ? -1 : 1) * lerp(0.12, 0.20, rnd());
      // Tilt ~12-15 deg so the disc crosses the calm star at 0.5 while displaying its spiral structure.
      orbitImpactSin = lerp(0.20, 0.25, rnd());

      cam.dist = 7.4 + sep * 1.55;
      cam.shiftX = 0.21;
    },

    getStar: () => donor,

    update(phase, time, flux, camera, height, _w, _ws, orbit) {
      const p = Number.isFinite(phase) ? clamp(phase, 0, 1) : 0.5;
      const animT = orbit?.still ? 0 : (Number.isFinite(time) ? time : 0);
      const hPx = Math.max(1, height || 914);
      const pitchOff = orbit && Number.isFinite(orbit.precessOff) ? orbit.precessOff * 0.22 : 0;

      if (orbit?.canonDir) {
        group.getWorldQuaternion(invGroupQ).invert();
        canonLocal.copy(orbit.canonDir).applyQuaternion(invGroupQ).normalize();
      } else {
        canonLocal.set(0, 0.14, 0.99).normalize();
      }

      const thetaCam = alignPlaneToSight(orbitYaw, orbitPlane, canonLocal, baseRoll, orbitImpactSin, pitchOff, clamp);

      // Single full binary orbit over phase 0..1; dwarf + disc stand in front of donor at phase 0.5.
      const theta = (p - 0.5) * TAU + thetaCam;
      binaryFrame.rotation.y = theta;

      // Donor stays tidally locked towards the dwarf while the tiny dwarf spins calmly.
      donor.body.rotation.y = 0;
      dwarf.body.rotation.y = animT * dwarf.profile.rotSpeed;

      group.updateMatrixWorld(true);
      donor.body.getWorldPosition(positions[0]);
      dwarf.body.getWorldPosition(positions[1]);
      dirToDwarf.subVectors(positions[1], positions[0]).normalize();
      donor.setTidalWorldDir(0.24, dirToDwarf);

      orbit?.approach?.(camera);

      // Refresh world positions after approach and resolve depth sorting + mutual light.
      donor.body.getWorldPosition(positions[0]);
      dwarf.body.getWorldPosition(positions[1]);
      applyMutualLighting(stars, positions, radii, cHighs, baseIntensities, tmpVec, sumDir, sumTint);

      pair.sample(camera, donor.body, dwarf.body, radii[0], radii[1]);
      if (pair.front) {
        donor.setRenderOrder(2, 3);
        discMesh.renderOrder = 4;
        streamMesh.renderOrder = 4;
        dwarf.setRenderOrder(5, 6);
      } else {
        dwarf.setRenderOrder(2, 3);
        discMesh.renderOrder = 4;
        streamMesh.renderOrder = 4;
        donor.setRenderOrder(5, 6);
      }

      // Flux modulates disc opacity and outer rim reddening only, never the stars themselves.
      const gFlux = Number.isFinite(flux?.g) ? clamp(flux.g, 0.05, 1.5) : 1.0;
      const bpFlux = Number.isFinite(flux?.bp) ? clamp(flux.bp, 0.05, 1.5) : gFlux;
      const rpFlux = Number.isFinite(flux?.rp) ? clamp(flux.rp, 0.05, 1.5) : gFlux;
      const dip = clamp(1.0 - gFlux, 0, 0.85);
      const redden = clamp((rpFlux - bpFlux) * 3.5, 0, 1);
      const flare = flareAmp * discFlareEnvelope(p);
      const outside = orbit?.outside ?? 1.0;

      discMat.uniforms.uTime.value = animT;
      discMat.uniforms.uFlare.value = flare;
      discMat.uniforms.uDipDensity.value = lerp(0.88, 1.48, clamp(dip / 0.45, 0, 1)) * outside;
      discMat.uniforms.uRedden.value = redden;
      discMesh.visible = outside > 0.005;

      streamMat.uniforms.uTime.value = animT;
      streamMat.uniforms.uFlare.value = flare;
      streamMat.uniforms.uOpacity.value = 0.56 * outside;
      streamMesh.visible = outside > 0.005;

      donor.coronaMat.uniforms.uIntensity.value = baseCoronas[0] * (pair.front ? 1.0 - 0.24 * pair.overlap : 1.0);
      dwarf.coronaMat.uniforms.uIntensity.value = baseCoronas[1] * (pair.front ? 1.0 + 0.22 * flare : 1.0 - 0.28 * pair.overlap);

      donor.update(animT, camera, hPx);
      dwarf.update(animT, camera, hPx);
    }
  };
}

// ===========================================================================
// Exported stage registry
// ===========================================================================

export const STAR_SYSTEM_STAGES = {
  'triple-system': {
    label: 'Three stars',
    fallback: { stageType: 'triple-system', bp_rp: 0.78, g: 0.24, bp: 0.25, rp: 0.23, tint: '#FFF0D6' },
    envelope: tripleSystemEnvelope,
    build: buildTripleSystemStage,
    proof: {
      seen: 'A close pair of stars turns quickly while a third star moves on a wider path around them.',
      measured: 'Gaia recorded the dips in brightness and their timing, not the separate stars.',
      imagined: 'The separate stars, their sizes, and the wider orbit are imagined to match the changing light.'
    }
  },
  'quadruple-system': {
    label: 'Four stars',
    fallback: { stageType: 'quadruple-system', bp_rp: 0.56, g: 0.20, bp: 0.21, rp: 0.19, tint: '#F6F4EA' },
    envelope: quadrupleSystemEnvelope,
    build: buildQuadrupleSystemStage,
    proof: {
      seen: 'Two close pairs of stars turn at different paces while they circle a shared centre.',
      measured: 'Gaia measured only the combined light of the system and when it grew dim.',
      imagined: 'Four separate suns and their nested orbits are imagined; no telescope has split this system into four.'
    }
  },
  'tilting-orbit': {
    label: 'An orbit that tips',
    fallback: { stageType: 'tilting-orbit', bp_rp: 0.88, g: 0.34, bp: 0.35, rp: 0.33, tint: '#FFEAC8' },
    envelope: tiltingOrbitEnvelope,
    build: buildTiltingOrbitStage,
    proof: {
      seen: 'Two stars circle each other while their orbital plane tips in and out of our line of sight. A faint outer star, where one is drawn, moves on a dashed path.',
      measured: 'Gaia recorded dips that change in depth over time, not the tilt of an orbit.',
      imagined: 'The tipping plane, the faint past paths, and any small outer star are imagined as one way to shift the eclipses.'
    }
  },
  'hot-companion': {
    label: 'A hot dwarf with a gas disc',
    fallback: { stageType: 'hot-companion', bp_rp: 1.18, g: 0.22, bp: 0.26, rp: 0.18, tint: '#FFD49B' },
    envelope: hotCompanionEnvelope,
    build: buildHotCompanionStage,
    proof: {
      seen: 'A calm star feeds a thin stream of gas into a spinning disc around a small blue white dwarf.',
      measured: 'Gaia measured the fades and brightenings in the starlight, not a disc or a stream.',
      imagined: 'The white dwarf, the swirling gas disc, the stream, and the flare are imagined.'
    }
  }
};
