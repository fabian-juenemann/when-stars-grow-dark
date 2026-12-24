// Telescope fields in the Milky Way, independent of the stellar search catalogue.
// NEBULAE.md records the image registrations, distances, uncertainties and credits.
// Each camera-facing image places the projected structure at one reference distance.

import * as T from 'three';
import { DEG2RAD, GALAXY_RADIUS_LY, LY_PER_PC, equToGal, galToGalaxyUnits, galToSunLy } from './config.js';
import { clamp, smooth } from '/saltkit/engine/math.js';
import { TELESCOPE_FIELDS, imageChanges as changes } from './telescope-fields.js';
import { imageProof } from './proof-cosmic.js';
import { OUTLINE } from './proof-sources.js';

const galacticUp = new T.Vector3(0, 1, 0);
const celestialPole = new T.Vector3(...galToSunLy(...equToGal(0, 90), 1));

// The archives give the direction of north within each photograph.
// Positive angles place north to the left of the top of the original.
// Subtract that angle from the bearing of north in the Galactic frame.
function skyTurn(spec) {
  const ray = new T.Vector3(...galToSunLy(spec.gal_l, spec.gal_b, 1));
  const right = ray.clone().cross(galacticUp).normalize();
  const up = right.clone().cross(ray);
  const north = Math.atan2(-celestialPole.dot(right), celestialPole.dot(up));
  const half = .5 * (north - spec.northLeftDeg * DEG2RAD);
  return new T.Quaternion(0, 0, Math.sin(half), Math.cos(half));
}

function makeNebula(spec) {
  const [gal_l, gal_b] = equToGal(spec.ra_deg, spec.dec_deg);
  const [x, y, z] = galToGalaxyUnits(gal_l, gal_b, spec.distLy);
  // A square WebP can show only part of the original mosaic. Scale its full
  // width before edge feathering, independently of the size of the whole nebula.
  const fieldWidthLy = 2 * spec.distLy * Math.tan(spec.angularWidthArcmin * DEG2RAD / 120);
  const roundedLy = Math.round(spec.distLy / 10) * 10;
  const headlineMetric = `${roundedLy.toLocaleString('en-GB')} ly`;
  return {
    ...spec,
    source_id: null,
    isContext: true,
    kind: 'nebula',
    gal_l, gal_b, x, y, z,
    coordsExact: true, // Use the full coordinate pair for placement.
    fieldWidthLy,
    widthUnits: fieldWidthLy / GALAXY_RADIUS_LY,
    headlineMetric,
    distLabel: `~${headlineMetric}`,
    realSizeLy: `Field width ~${fieldWidthLy.toPrecision(2)} ly`,
    archiveSource: `https://images-assets.nasa.gov/image/${spec.nasaId}/metadata.json`,
    bandSource: spec.bandSource ?? spec.source,
    bandNote: spec.bandNote ?? '',
    changes,
    positionSource: spec.positionSource ?? spec.source,
    distanceSource: spec.distanceSource ?? spec.source,
    statusBadge: 'TELESCOPE CONTEXT · NOT IN DATASET',
    classLabel: `${spec.telescope} Image · Not in Catalogue`
  };
}

export const DEEP_SKY_NEBULAE = TELESCOPE_FIELDS.map(field=>makeNebula(field.distPc?{...field,distLy:field.distPc*LY_PER_PC}:field));

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    // Textures arrive top row first for ImageBitmap upload. Flip the sample here.
    vUv = vec2(uv.x, 1.0 - uv.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uGain;
  uniform float uBlackFloor;
  uniform vec3 uTint;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p);
    if (r >= 0.495) discard;
    vec3 raw = texture2D(uMap, vUv).rgb;
    vec3 col = max(raw - vec3(uBlackFloor), vec3(0.0)) / (1.0 - uBlackFloor);
    // Double-layered circular feather guarantees zero visible quad boundary against black space or Milky Way glow.
    float vig = 1.0 - smoothstep(0.24, 0.495, r);
    vig *= vig;
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float softCut = smoothstep(0.0008, 0.014, luma);
    float a = uOpacity * vig * softCut;
    if (a <= 0.001) discard;
    vec3 outCol = col * uTint * uGain * a;
    gl_FragColor = vec4(outCol, clamp(a, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function buildNebulaeGroup({ assetRoot = './assets/', invalidate = null } = {}) {
  const group = new T.Group();
  group.name = 'Deep-sky telescope nebulae (context, lazy)';
  group.visible = false;

  const sharedGeo = new T.PlaneGeometry(1, 1);
  // In free flight a ring marks the edge of an image that has not arrived.
  const ringGeo = new T.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) =>
    new T.Vector3(0.45 * Math.cos(i * Math.PI / 48), 0.45 * Math.sin(i * Math.PI / 48), 0)));
  const items = [];
  const loader = new T.TextureLoader();
  const eye = new T.Vector3(), gaze = new T.Vector3();
  const tangent = new T.Matrix4();
  const cameraInverse = new T.Quaternion(), turn = new T.Quaternion();
  let exploring = false;
  let pending = 0;
  let disposed = false;

  for (const spec of DEEP_SKY_NEBULAE) {
    const anchor = new T.Group();
    anchor.name = spec.publicId;
    anchor.position.set(spec.x, spec.y, spec.z);
    anchor.visible = false;

    const makeLayer = (scale, zOff, rotZ, tint, blackFloor) => {
      const mat = new T.ShaderMaterial({
        name: `${spec.shortId} nebula layer`,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        uniforms: {
          uMap: { value: null },
          uOpacity: { value: 0 },
          uGain: { value: spec.gain },
          uBlackFloor: { value: blackFloor },
          uTint: { value: new T.Color(tint[0], tint[1], tint[2]) }
        },
        vertexShader: VERT,
        fragmentShader: FRAG
      });
      const mesh = new T.Mesh(sharedGeo, mat);
      mesh.scale.setScalar(spec.size * scale);
      mesh.position.z = zOff;
      mesh.rotation.z = rotZ;
      mesh.renderOrder = 8;
      anchor.add(mesh);
      return { mesh, mat };
    };

    // Keep the original framing and faint extra layer for Story and Star Map.
    const front = makeLayer(1.0, 0, spec.roll, [1.0, 1.0, 1.0], 0.008);
    const back = makeLayer(1.04, -spec.size * 0.14, spec.roll + 0.05, [0.84, 0.90, 1.08], 0.014);
    back.mesh.renderOrder = 7;
    // For the caption of a saved picture. The radius ends inside the soft edge.
    const { id: key, publicId: name, credit, licence, source, telescope } = spec, proof = imageProof(name, source);
    anchor.userData.shows = () => ({ album: true, telescope, key, name, radius: .4 * spec.size * anchor.scale.x, open: true, light: front.mesh.visible ? front.mat.uniforms.uOpacity.value : 0, proof,
      data: licence?.startsWith('CC') ? credit + ', ' + licence : credit });

    const ring = new T.LineLoop(ringGeo, new T.LineBasicMaterial({
      name: 'Nebula ring', color: 0xf0cf88, transparent: true, opacity: 0, depthWrite: false
    }));
    ring.scale.setScalar(spec.size);
    ring.visible = false;
    ring.userData.proof = () => ({ ...OUTLINE, at: { ...OUTLINE.at, light: ring.material.opacity } });
    anchor.add(ring);

    group.add(anchor);
    items.push({ spec, anchor, front, back, ring, skyTurn: skyTurn(spec), ready: false, settled: true, failed: false, tex: null, tried: null, limit: 0 });
  }

  // Keep the frame loop awake until each image has either been attached to
  // both layers or failed. Download completion alone leaves GPU work queued.
  let uploader = null;
  const uploadQueue = [];
  let pumping = false;
  let uploadTimer;
  function begin(it) {
    if (!it.settled) return;
    it.settled = false;
    pending++;
  }
  function settle(it) {
    if (disposed || it.settled) return;
    it.settled = true;
    pending--;
    invalidate?.();
  }
  const attach = (it, tex) => {
    if (disposed || it.settled) return;
    it.front.mat.uniforms.uMap.value = tex;
    it.back.mat.uniforms.uMap.value = tex;
    it.ready = true;
    it.failed = false;
    settle(it);
  };
  function pumpUploads() {
    if (pumping) return;
    pumping = true;
    const step = async () => {
      const job = uploadQueue.shift();
      if (!job || disposed) { pumping = false; return; }
      try { await uploader(job.tex); } catch { /* fall back to the regular upload on first use */ }
      attach(job.it, job.tex);
      if (pending) uploadTimer = setTimeout(step, 34);
      else pumping = false;
    };
    void step();
  }

  // One try. An image without an answer counts as failed after 30 s, so the
  // renderer may rest. That request cannot be ended, and an image that still
  // arrives is used if no other one came first. The next visit asks again.
  function ask(it) {
    if (disposed || it.tex || it.tried) return;
    const mine = it.tried = {};
    begin(it);
    const fail = () => {
      if (disposed || it.tried !== mine) return;
      it.tried = null;
      it.failed = true;
      clearTimeout(it.limit);
      settle(it);
      console.warn('Could not load nebula image', it.spec.file);
    };
    const receive = (tex) => {
      if (disposed || it.tex) { tex.dispose(); return; }
      it.tex = tex;
      it.tried = null;
      clearTimeout(it.limit);
      begin(it);
      tex.colorSpace = T.SRGBColorSpace;
      tex.flipY = false;
      tex.wrapS = T.ClampToEdgeWrapping;
      tex.wrapT = T.ClampToEdgeWrapping;
      tex.minFilter = T.LinearMipmapLinearFilter;
      tex.magFilter = T.LinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      if (uploader) {
        uploadQueue.push({ it, tex });
        pumpUploads();
      } else {
        attach(it, tex);
      }
    };
    it.limit = setTimeout(fail, 30000);
    try { loader.load(assetRoot + 'nebulae/' + it.spec.file, receive, undefined, fail); }
    catch { fail(); }
  }
  const askAll = () => { for (const it of items) ask(it); };
  const named = id => items.find(it => it.spec.id === id);

  /** Start loading now (e.g. behind the loader) and upload each texture via `upload(tex)`. */
  function prefetch(upload) {
    if (typeof upload === 'function' && items.every(it => !it.tex && !it.tried)) uploader = upload;
    askAll();
  }

  function update(opacity, camera, camX, camY, camZ, explore = false) {
    const op = clamp(opacity || 0, 0, 1.5);
    if (disposed || op <= 0.002) {
      group.visible = false;
      return;
    }
    // Each return to the images also asks for the ones that are missing.
    if (!group.visible) askAll();
    group.visible = true;
    const q = camera?.quaternion;
    if (exploring !== explore) {
      exploring = explore;
      for (const it of items) {
        it.back.mesh.visible = !explore;
        if (explore) it.front.mesh.quaternion.copy(it.skyTurn);
        else it.front.mesh.rotation.set(0, 0, it.spec.roll);
      }
    }
    if (explore && q) {
      eye.set(camX, camY, camZ);
      gaze.set(0, 0, -1).applyQuaternion(q);
      cameraInverse.copy(q).invert();
    }
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      it.ring.visible = explore && !it.ready;
      if (!it.ready && !explore) { it.anchor.visible = false; continue; }
      const s = it.spec;
      const dx = s.x - camX;
      const dy = s.y - camY;
      const dz = s.z - camZ;
      // The entire camera-facing image shares its centre's view depth.
      if (explore && q && dx * gaze.x + dy * gaze.y + dz * gaze.z <= 0) {
        it.anchor.visible = false;
        continue;
      }
      const dist = Math.hypot(dx, dy, dz);
      // In flight the telescope images subtend their approximate physical width.
      // Star Map retains the enlarged, inspectable cutouts.
      const extent = explore ? s.widthUnits : s.size;
      const angular = explore ? smooth(.00035,.0016,extent/Math.max(1e-8,dist)) * smooth(.18,.58,dist/extent) : 1;
      if (dist > 4.2 || dist < extent * 0.18 || angular <= .001) {
        it.anchor.visible = false;
        continue;
      }
      it.anchor.visible = true;
      it.anchor.scale.setScalar(extent/s.size);
      if (q) it.anchor.quaternion.copy(q);
      it.front.mesh.visible = it.ready;
      it.ring.material.opacity = 0.6 * angular * Math.min(1, op);
      if (explore && q) {
        // Keep only the rotation about the viewing axis as the field moves
        // across the screen. Tilting the square itself would squash it.
        tangent.lookAt(eye, it.anchor.position, galacticUp);
        turn.setFromRotationMatrix(tangent).premultiply(cameraInverse);
        turn.set(0, 0, turn.z, turn.w).normalize().multiply(it.skyTurn);
        it.front.mesh.quaternion.copy(turn);
      }
      // Bring out more detail as the camera approaches.
      const nearBoost = 0.58 + 0.54 * smooth(1.6, 0.14, dist);
      const farFade = smooth(4.2, 2.2, dist);
      const a = op * nearBoost * farFade * angular;
      const backMul = 0.10 + 0.08 * smooth(0.55, 0.08, dist);
      // Explore uses one sharp image. Both the shader and additive blending
      // weight colour by opacity. Approximate the old central light in one
      // pass using the faint layer's luminance, without a displaced copy.
      const frontMul = explore ? Math.sqrt(.94 * .94 + .90 * backMul * backMul) : .94;
      it.front.mat.uniforms.uOpacity.value = a * frontMul;
      it.back.mat.uniforms.uOpacity.value = explore ? 0 : a * backMul;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.visible = false;
    pending = 0;
    clearTimeout(uploadTimer);
    uploadQueue.length = 0;
    uploader = null;
    sharedGeo.dispose();
    ringGeo.dispose();
    for (const it of items) {
      it.ring.material.dispose();
      clearTimeout(it.limit);
      it.front.mat.uniforms.uMap.value = null;
      it.back.mat.uniforms.uMap.value = null;
      it.front.mat.dispose();
      it.back.mat.dispose();
      it.tex?.dispose();
    }
  }

  return {
    group, items, update, prefetch, dispose,
    // The choice of one image asks for it again. Missing holds until it is there.
    retry(id) { const it = named(id); if (it) ask(it); },
    missing: id => !!named(id)?.failed,
    ready: id => !!named(id)?.ready,
    get loading() { return pending > 0; }
  };
}
