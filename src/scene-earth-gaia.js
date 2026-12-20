// Act 2B: Earth, Moon & ESA Gaia spacecraft at Sun-Earth L2 (Salt 2.0).
// Sweeps from Earth's sunlit Atlantic/European terminator past the cratered Moon,
// along the L2 transfer axis to a hero orbit around the spinning ESA Gaia
// spacecraft with its exact 106.5-degree twin-FOV optical scanning beams.
//
// gaia.glb (MIT, Space Radar contributors) measured node-transformed bounds:
//   min: [-4.8446, -4.8446, -3.6198], max: [4.8446, 4.8446, 0.1548]
//   size: [9.6892, 9.6892, 3.7746], center: [0, 0, -1.7325]
//   +Z = deployable sunshield & solar array, -Z = payload tent & apertures.
//   Two optical telescope apertures lie at z = -2.55, azimuths 36.75 & 143.25 deg
//   (exact 106.50 deg separation). Rotating model by +PI/2 around X maps:
//   +Z -> -Y (sunshield facing Sun), -Z -> +Y (payload dome toward deep space),
//   +Y -> +Z (bisector of the two apertures along +Z in the XZ scan plane).

import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Globe, MoonMaterial } from '/saltkit/engine/globe.js';
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { clamp, lerp, random, smooth } from '/saltkit/engine/math.js';
import { DEG2RAD, PALETTE, SITE, STATS } from './config.js';
import { buildEuropeOverlay } from './esa-tribute.js';
import { GAIA_EXIT, marsEntry } from './outward.js';
import { OUTWARD_START } from './solar-clock.js';
import { EARTH_DOT_POS, LUNAR_FRAME, MOON_DOT_OFFSET, SOLAR_EUROPE_FRAME, europeFrame } from './solar-light.js';

const L2_DISTANCE_KM = 1_500_000;

// The light stays fixed in the world through both the tribute and the
// transfer. Reorient only the cameras and displayed bodies at the cut.
const EARTH_POS = new T.Vector3(0, 0, 0);
const SUN_DIR = new T.Vector3(-.88, .18, .44).normalize();
const EUROPE_FRAME = europeFrame(SUN_DIR);
const CHAPTER_FRAME = EUROPE_FRAME.clone().multiply(SOLAR_EUROPE_FRAME.clone().invert());
// Keep the lunar distance in Earth radii continuous across the cut.
const MOON_POS = MOON_DOT_OFFSET.clone().applyQuaternion(CHAPTER_FRAME);
const MOON_RADIUS = .2724;

// The observing mission is shown at one phase of a schematic orbit.
// L2 is on the antisolar axis. Gaia is beside it, clear of Earth's shadow.
const L2_POS = SUN_DIR.clone().multiplyScalar(-10.5);
const MOON_ALTITUDE = MOON_POS.length() - 1;
const L2_ALTITUDE = L2_POS.length() - 1;
const L2_SIDE = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), L2_POS).normalize();
const L2_WIDTH = 1.60;
const GAIA_POS = L2_POS.clone().addScaledVector(L2_SIDE, -L2_WIDTH);
const GAIA_SCALE = 0.54; // Hero sunshield diameter in scene units (normalized disk = 1.0)
const GAIA_PRECESS_TILT_RAD = 45 * DEG2RAD; // Real ESA Gaia solar aspect angle
const TWIN_FOV_HALF_RAD = (STATS.twinFovDeg * DEG2RAD) * 0.5; // 53.25 deg each side = 106.5 deg
const BEAM_LENGTH = 6.5; // Local Gaia units (~6.5 sunshield diameters)

// Let Mars move in from the right while Gaia stays in view on the lit
// side of its shield. In the Solar System the orientation of the sky
// changes by CHAPTER_FRAME. Apply the same turn to the outgoing camera.
const departureEnd = (OUTWARD_START - 44) / 26;
const marsView = new T.Euler().setFromQuaternion(new T.Quaternion()
  .setFromEuler(new T.Euler(GAIA_EXIT.pitch * DEG2RAD, GAIA_EXIT.yaw * DEG2RAD, 0, 'YXZ'))
  .premultiply(CHAPTER_FRAME), 'YXZ');
const exitYaw = marsView.y / DEG2RAD;
const exitPitch = marsView.x / DEG2RAD;
const exitRoll = marsView.z / DEG2RAD;
const solarSide = new T.Vector3(0, 1, 0).applyQuaternion(CHAPTER_FRAME).cross(L2_POS).normalize();
const originShift = L2_SIDE.clone().sub(solarSide).multiplyScalar(L2_WIDTH);
// Time, yaw, pitch and roll in degrees, eye distance along the optical
// axis, lateral clearance in Earth radii and field of view.
const DEPARTURE = new ScaleTrack([
  [.770,   29.0, -13.3, .15, 1.30,   0, 40.9],
  [.781,   22.8, -15.1, .03, 1.21,   0, 40.7],
  [.795,    8.3, -18.4, -.1, 1.10,   0, 40.4],
  [.810,  -10.0, -21.2, -.3, 1.03,   0, 40.1],
  [.823,  -25.7, -23.6, -.4, 1.04,   0, 40],
  [.840,  -43.2, -25.6, -.5, 1.09,   0, 40.4],
  [.865,  -63.8, -23.6,   .5, 1.16,    0, 42],
  [.890,  -78.8, -19.8,  1.8, 1.22,    0, 44],
  [.915,  -90.1, -14.9,  4.3, 1.22, .075, 43],
  [.935,  -97.5, -10.6,  6.7, 1.18,  .22, 41],
  [.948, -101.8,  -7.9,  8.3, 1.14, .333, 39.6],
  [.960, -104.8,  -6.2,  9.0, 1.04,  .43, 38],
  [.970, exitYaw, exitPitch, exitRoll, .90, .52, 36.55],
  [.977, exitYaw, exitPitch, exitRoll, .69, .626, GAIA_EXIT.field],
  [.982, exitYaw, exitPitch, exitRoll, .475, GAIA_EXIT.side, GAIA_EXIT.field],
  [departureEnd, exitYaw, exitPitch, exitRoll, GAIA_EXIT.depth, GAIA_EXIT.side, GAIA_EXIT.field]
], { rest:true });

// Reusable scratch space keeps playback and random seeks allocation-free.
function makeDeparture() {
  const values = new Float64Array(DEPARTURE.size);
  const pose = new T.Euler(), turn = new T.Quaternion(), eye = new T.Vector3();
  return function apply(camera, u) {
    const weight = smooth(.779, .808, u);
    const [yaw,pitch,roll,depth,side,field] = DEPARTURE.sample(u, values);
    turn.setFromEuler(pose.set(pitch * DEG2RAD, yaw * DEG2RAD, roll * DEG2RAD, 'YXZ'));
    eye.set(side, 0, depth).applyQuaternion(turn).add(GAIA_POS)
      .addScaledVector(originShift, smooth(.927, .977, u));
    camera.position.lerp(eye, weight);
    camera.quaternion.slerp(turn, weight);
    camera.fov = lerp(camera.fov, field, weight);
  };
}

// The planet is already in the solar scene. Keep one map and one set of
// vertices. The preview has its own camera and light uniforms so a seek,
// a rehearsal or disposal can never change the other scene's state.
function makeMarsPreview(scene) {
  const entry = marsEntry();
  const root = new T.Group();
  root.name = 'Mars seen from Gaia';
  root.visible = false;
  root.position.copy(entry.position).sub(EARTH_DOT_POS).multiplyScalar(1 / 1.3).applyQuaternion(CHAPTER_FRAME);
  root.scale.setScalar(entry.radius / 1.3);
  const inverse = new T.Quaternion();
  let material = null, shell = null, owner = null;
  scene.add(root);

  function release() {
    shell?.removeFromParent();
    material?.dispose();
    shell = material = owner = null;
  }

  function bind(source) {
    release();
    const planet = source.shell, original = planet.material;
    // The solar actor may still be in Explore or the inbound layout.
    // Undo its radial frame before applying the frame of the departure.
    const axis = source.root.position.clone().sub(entry.sun);
    const frame = new T.Quaternion().setFromEuler(new T.Euler(
      -Math.atan2(axis.y, Math.hypot(axis.x, axis.z)), Math.atan2(axis.x, axis.z), 0, 'YXZ'));
    root.quaternion.copy(CHAPTER_FRAME).multiply(entry.frame).multiply(frame.invert())
      .multiply(source.root.quaternion);
    inverse.copy(root.quaternion).invert();
    const sun = entry.sun.clone().sub(entry.position).applyQuaternion(CHAPTER_FRAME)
      .applyQuaternion(inverse).normalize();
    const { distance, radius } = source.storyLight;
    const localSun = new T.Vector4(sun.x * distance, sun.y * distance, sun.z * distance, radius);
    material = new T.ShaderMaterial({
      name: 'Mars from Gaia',
      defines: { ...original.defines },
      vertexShader: original.vertexShader,
      fragmentShader: original.fragmentShader,
      uniforms: {
        ...original.uniforms,
        eye: { value: new T.Vector3() }, sun: { value: sun },
        drift: { value: 0 }, uLocalSun: { value: localSun }, uCasterCount: { value: 0 }
      }
    });
    shell = new T.Mesh(planet.geometry, material);
    shell.scale.copy(planet.scale);
    root.add(shell);
    owner = source;
  }

  function update(active, source, camera, time) {
    root.visible = Boolean(active && source && camera);
    if (!root.visible) return;
    if (owner !== source) bind(source);
    const u = material.uniforms;
    u.eye.value.subVectors(camera.position, root.position).applyQuaternion(inverse).divideScalar(root.scale.x);
    u.drift.value = time * .15 * .002;
  }

  function dispose() {
    release();
    root.removeFromParent();
  }

  return { root, update, dispose };
}

// Frame the final approach relative to the spacecraft. The same offsets
// work at every drawing scale used for the Earth to L2 overview.
function gaiaShot(u, x, y, z, tx, ty, tz, fov, roll) {
  const p = GAIA_POS;
  return [u, x + p.x, y + p.y, z + p.z, tx + p.x, ty + p.y, tz + p.z, fov, roll];
}

// Normalized progress u in [0, 1] -> [u, camX, camY, camZ, lookX, lookY, lookZ, fov, roll]
// Frames sunlit Europe cleanly on the left (clear of the right-side ESA Tribute card),
// lingers calmly for ~10 s, then glides past the cratered Moon to ESA Gaia at L2.
const ROUTE = new ScaleTrack([
  // Approach toward sunlit Earth & Europe
  [0.00,  0.22,  0.16,  3.15,  0.18,  0.00, 0.00, 42, -0.008],
  [0.07,  0.38,  0.06,  2.26,  0.36, -0.02, 0.00, 39, -0.004],
  // Calm tribute hold hovering over sunlit Europe (Portugal to Finland, UK to Greece)
  [0.24,  0.40,  0.02,  2.10,  0.38, -0.03, 0.00, 38,  0.000],
  [0.40,  0.34, -0.02,  2.14,  0.33, -0.03, 0.00, 38,  0.004],
  // A single pullback reveals Earth, the Moon and the orbit about L2.
  [0.48, -.55, .78, 5.60, .55, .22, 1.80, 44, .006],
  [0.56, 2.00, 2.1, 12.7, 3.9, -.1, -.90, 52, .000],
  gaiaShot(.64, -2.35, .83, 2.70, -.75, -.07, -1.30, 46, -.004),
  gaiaShot(.71,  -.35, .51, 1.32, -.10, -.02,  -.25, 42,  .006),
  gaiaShot(.76,   .72, .29, 1.12, -.12, -.03,  -.18, 41,  .004),
  gaiaShot(.83,  -.56, .43,  .82, -.02,    0,     0, 40, -.008),
  // Carry the eye round the payload at a safe distance. A straight
  // chord across this turn would pass almost directly over the pole.
  gaiaShot(.865,  .26, .57,  .90,    0,    0,     0, 41.5, -.003),
  gaiaShot(.90,   .94, .77,  .23,    0,  .01,     0, 43,  .000),
  gaiaShot(.95,  2.80,2.15, 3.20,    0,    0,     0, 49,  .000),
  gaiaShot(1,    6.60,4.15, 8.40,    0,    0,     0, 53,  .000)
]);

// Smooth logarithmic physical telemetry: [u, distToEarthKm, speedHintKmS]
const TELEMETRY = new ScaleTrack([
  [0.00,     4_800,   6.2],
  [0.08,     1_200,   0.9], // Calm pause over sunlit Europe
  [0.40,     1_200,   0.8],
  [0.56,   384_400,  32.0], // Moon
  [0.64,   940_000,  72.0], // L2 transfer
  [0.74, 1_500_000,   1.6], // Sun-Earth L2 halo orbit
  [0.90, 1_500_000,   1.2],
  [1.00, 4_200_000, 140.0]  // Departing toward the Milky Way
], { log: [0, 1] });

const _look = new T.Vector3();
const _upY = new T.Vector3(0, 1, 0);
const _downY = new T.Vector3(0, -1, 0);
const _tmpV = new T.Vector3();
const _tmpN = new T.Vector3();
const _qPrecess = new T.Quaternion();

// Rule 15 cleanup: convert any quantized/normalized/interleaved attribute into an
// unnormalized Float32Array, normalize normals, compute missing normals, generate
// clean box-projected UVs (gaia.glb ships without UVs), and refresh bounds.
function sanitizeAndUnwrapGeometry(mesh, uvScale) {
  const geom = mesh.geometry;
  if (!geom || !geom.isBufferGeometry) return;

  for (const name of Object.keys(geom.attributes)) {
    const attr = geom.attributes[name];
    if (!attr) continue;
    const isFloat32 = attr.array instanceof Float32Array;
    if (!isFloat32 || attr.normalized || attr.isInterleavedBufferAttribute) {
      const itemSize = attr.itemSize;
      const count = attr.count;
      const out = new Float32Array(count * itemSize);
      for (let i = 0; i < count; i++) {
        const base = i * itemSize;
        if (itemSize >= 1) {
          const v = attr.getX(i);
          out[base] = Number.isFinite(v) ? v : 0;
        }
        if (itemSize >= 2) {
          const v = attr.getY(i);
          out[base + 1] = Number.isFinite(v) ? v : 0;
        }
        if (itemSize >= 3) {
          const v = attr.getZ(i);
          out[base + 2] = Number.isFinite(v) ? v : 0;
        }
        if (itemSize >= 4) {
          const v = attr.getW(i);
          out[base + 3] = Number.isFinite(v) ? v : 0;
        }
      }
      if (name === 'normal' && itemSize === 3) {
        for (let i = 0; i < count; i++) {
          const base = i * 3;
          const len = Math.hypot(out[base], out[base + 1], out[base + 2]);
          if (len > 1e-6) {
            out[base] /= len;
            out[base + 1] /= len;
            out[base + 2] /= len;
          } else {
            out[base] = 0;
            out[base + 1] = 0;
            out[base + 2] = 1;
          }
        }
      }
      geom.setAttribute(name, new T.BufferAttribute(out, itemSize, false));
    }
  }

  if (!geom.getAttribute('normal')) {
    geom.computeVertexNormals();
  }

  if (!geom.getAttribute('uv')) {
    const pos = geom.getAttribute('position');
    const norm = geom.getAttribute('normal');
    if (pos) {
      const uv = new Float32Array(pos.count * 2);
      const wm = mesh.matrixWorld;
      for (let i = 0; i < pos.count; i++) {
        _tmpV.fromBufferAttribute(pos, i).applyMatrix4(wm);
        if (norm) {
          _tmpN.fromBufferAttribute(norm, i).transformDirection(wm);
        } else {
          _tmpN.set(0, 0, 1);
        }
        const ax = Math.abs(_tmpN.x);
        const ay = Math.abs(_tmpN.y);
        const az = Math.abs(_tmpN.z);
        if (az >= ax && az >= ay) {
          // Sunshield & solar array plane (XY)
          uv[i * 2] = _tmpV.x * uvScale;
          uv[i * 2 + 1] = _tmpV.y * uvScale;
        } else if (ax >= ay) {
          uv[i * 2] = _tmpV.z * uvScale;
          uv[i * 2 + 1] = _tmpV.y * uvScale;
        } else {
          uv[i * 2] = _tmpV.x * uvScale;
          uv[i * 2 + 1] = _tmpV.z * uvScale;
        }
      }
      geom.setAttribute('uv', new T.BufferAttribute(uv, 2, false));
    }
  }

  geom.computeBoundingBox();
  geom.computeBoundingSphere();
}

// Tileable 256x256 faceted Voronoi + crease crinkled Kapton MLI bump & roughness maps.
function makeMliTextures(maxAniso) {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  roughCanvas.width = roughCanvas.height = size;
  const bg = bumpCanvas.getContext('2d');
  const rg = roughCanvas.getContext('2d');
  if (!bg || !rg) return null;

  const rnd = random(73109);
  const makeCells = (n) => {
    const pts = new Float32Array(n * n * 2);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 2;
        pts[i] = x + 0.12 + rnd() * 0.76;
        pts[i + 1] = y + 0.12 + rnd() * 0.76;
      }
    }
    return { n, pts };
  };
  const coarse = makeCells(10);
  const fine = makeCells(22);

  const worleyEdge = (u, v, layer) => {
    const { n, pts } = layer;
    const gx = u * n;
    const gy = v * n;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    let d1 = 9;
    let d2 = 9;
    let tilt = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const cy = ((iy + oy) % n + n) % n;
      for (let ox = -1; ox <= 1; ox++) {
        const cx = ((ix + ox) % n + n) % n;
        const idx = (cy * n + cx) * 2;
        const px = pts[idx] + (ix + ox - cx);
        const py = pts[idx + 1] + (iy + oy - cy);
        const dx = px - gx;
        const dy = py - gy;
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          tilt = 0.5 + 0.35 * (dx * Math.cos(idx) + dy * Math.sin(idx));
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    const edge = clamp(Math.sqrt(d2) - Math.sqrt(d1), 0, 0.85) / 0.85;
    return [edge, tilt];
  };

  const bImg = bg.createImageData(size, size);
  const rImg = rg.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const [e0, t0] = worleyEdge(u, v, coarse);
      const [e1] = worleyEdge(u, v, fine);
      const crinkle = 0.56 * e0 + 0.28 * e1 + 0.16 * t0;
      const grain = (rnd() - 0.5) * 0.05;
      const h = clamp(crinkle + grain, 0, 1);
      // Crease valleys are slightly rougher (0.98), flat facets catch sharper glints (0.52).
      const rVal = clamp(0.98 - 0.46 * smooth(0.12, 0.72, e0), 0.45, 1.0);
      const o = (y * size + x) * 4;
      const hb = Math.round(h * 255);
      const rb = Math.round(rVal * 255);
      bImg.data[o] = bImg.data[o + 1] = bImg.data[o + 2] = hb;
      bImg.data[o + 3] = 255;
      rImg.data[o] = rImg.data[o + 1] = rImg.data[o + 2] = rb;
      rImg.data[o + 3] = 255;
    }
  }
  bg.putImageData(bImg, 0, 0);
  rg.putImageData(rImg, 0, 0);

  const setup = (canvas, name) => {
    const tex = new T.CanvasTexture(canvas);
    tex.name = name;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = Math.min(4, maxAniso);
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    bumpMap: setup(bumpCanvas, 'Gaia MLI bump'),
    roughnessMap: setup(roughCanvas, 'Gaia MLI roughness')
  };
}

// Tileable 256x256 sapphire triple-junction photovoltaic solar-cell grid textures.
function makeSolarTextures(maxAniso) {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const cols = 4;
  const rows = 8;
  const cw = size / cols;
  const ch = size / rows;

  const mapCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  mapCanvas.width = mapCanvas.height = size;
  bumpCanvas.width = bumpCanvas.height = size;
  const mg = mapCanvas.getContext('2d');
  const bg = bumpCanvas.getContext('2d');
  if (!mg || !bg) return null;

  mg.fillStyle = '#0c1018';
  mg.fillRect(0, 0, size, size);
  bg.fillStyle = '#383838';
  bg.fillRect(0, 0, size, size);

  const rnd = random(55103);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 2;
      const y = r * ch + 2;
      const w = cw - 4;
      const h = ch - 4;
      const shade = 0.86 + rnd() * 0.28;
      const cr = Math.round(24 * shade);
      const cg = Math.round(48 * shade);
      const cb = Math.round(104 * shade);
      mg.fillStyle = `rgb(${cr},${cg},${cb})`;
      mg.fillRect(x, y, w, h);

      bg.fillStyle = '#d4d4d4';
      bg.fillRect(x, y, w, h);

      // Subtle cropped-corner silver interconnects typical of GaAs space solar wafers.
      mg.fillStyle = '#8fa0b8';
      mg.fillRect(x, y, 3, 3);
      mg.fillRect(x + w - 3, y, 3, 3);

      // Ultra-fine collector fingers.
      mg.fillStyle = 'rgba(175, 200, 232, 0.24)';
      bg.fillStyle = '#b4b4b4';
      for (let fy = y + 4; fy < y + h - 2; fy += 4) {
        mg.fillRect(x + 1, fy, w - 2, 1);
        bg.fillRect(x + 1, fy, w - 2, 1);
      }
      // Vertical busbars.
      mg.fillStyle = 'rgba(205, 220, 240, 0.36)';
      mg.fillRect(x + w * 0.33, y, 1, h);
      mg.fillRect(x + w * 0.67, y, 1, h);
    }
  }

  const map = new T.CanvasTexture(mapCanvas);
  map.name = 'Gaia solar-cell albedo';
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = Math.min(4, maxAniso);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;

  const bumpMap = new T.CanvasTexture(bumpCanvas);
  bumpMap.name = 'Gaia solar-cell bump';
  bumpMap.wrapS = bumpMap.wrapT = T.RepeatWrapping;
  bumpMap.anisotropy = Math.min(4, maxAniso);
  bumpMap.generateMipmaps = true;
  bumpMap.minFilter = T.LinearMipmapLinearFilter;
  bumpMap.magFilter = T.LinearFilter;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

// Upgrade each glTF material to realistic PBR spaceflight finishes.
function upgradeGaiaMaterial(origMat, mli, solar, created) {
  const col = origMat?.color ? origMat.color.clone() : new T.Color(0x88909c);
  const { r, g, b } = col; // Linear RGB in Three.js
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const label = origMat?.name || 'gaia-part';

  let next;
  if (r > g && g > b * 1.4 && r > 0.20) {
    // Kapton gold MLI (#b8863b, #c9a24a)
    const goldTint = col.clone().multiply(new T.Color(1.08, 1.02, 0.88));
    next = new T.MeshStandardMaterial({
      name: `Gaia Kapton gold (${label})`,
      color: goldTint,
      metalness: 0.90,
      roughness: mli ? 0.34 : 0.30,
      bumpMap: mli?.bumpMap || null,
      bumpScale: 0.0075,
      roughnessMap: mli?.roughnessMap || null,
      emissive: new T.Color(0x523508),
      emissiveIntensity: 0.025,
      envMapIntensity: 1.35,
      side: T.DoubleSide
    });
  } else if (b > r * 1.8 && b > 0.10) {
    // Sapphire photovoltaic solar panels (#2e4e8c, #3a4a6e) - keeps silver aperture bezel untouched
    next = new T.MeshStandardMaterial({
      name: `Gaia solar panel (${label})`,
      color: solar ? new T.Color(0xcde0ff) : col,
      map: solar?.map || null,
      bumpMap: solar?.bumpMap || null,
      bumpScale: 0.0035,
      metalness: 0.55,
      roughness: 0.18,
      envMapIntensity: 1.45,
      side: T.DoubleSide
    });
  } else if (lum > 0.35) {
    // Light silver-grey deployable sunshield foil & white MLI (#bbbfd6, #a9aecb, #b3b9c2, #e3e7ed)
    next = new T.MeshStandardMaterial({
      name: `Gaia thermal foil (${label})`,
      color: col,
      metalness: 0.72,
      roughness: mli ? 0.38 : 0.34,
      bumpMap: mli?.bumpMap || null,
      bumpScale: 0.0045,
      roughnessMap: mli?.roughnessMap || null,
      envMapIntensity: 1.25,
      side: T.DoubleSide
    });
  } else if (lum < 0.045) {
    // Matte-black carbon-composite optical baffles (#191b1f, #22252b, #2b2f37, #343842)
    next = new T.MeshStandardMaterial({
      name: `Gaia optical baffle (${label})`,
      color: col,
      metalness: 0.20,
      roughness: 0.68,
      envMapIntensity: 0.75,
      side: T.DoubleSide
    });
  } else {
    // Mid-grey brushed aerospace aluminum (#7f858f, #4e545e, #6e747e, #5a606a, #8f97a3)
    next = new T.MeshStandardMaterial({
      name: `Gaia aluminum (${label})`,
      color: col,
      metalness: 0.82,
      roughness: 0.36,
      bumpMap: mli?.bumpMap || null,
      bumpScale: 0.0020,
      envMapIntensity: 1.20,
      side: T.DoubleSide
    });
  }
  created.push(next);
  return next;
}

// Neat procedural hat-shaped Gaia silhouette used only if gaia.glb fails to load/decode.
function buildFallbackGaia(mli, solar, disposables) {
  const group = new T.Group();
  group.name = 'Gaia fallback silhouette';
  const shieldGeo = new T.CylinderGeometry(0.50, 0.50, 0.022, 48);
  const solarGeo = new T.RingGeometry(0.08, 0.44, 48);
  solarGeo.rotateX(Math.PI / 2);
  const tentGeo = new T.CylinderGeometry(0.16, 0.19, 0.34, 12);
  const capGeo = new T.CylinderGeometry(0.155, 0.16, 0.015, 12);
  const shieldMat = new T.MeshStandardMaterial({
    name: 'Gaia fallback shield', color: 0xbec4d6, metalness: 0.72, roughness: 0.34,
    bumpMap: mli?.bumpMap || null, bumpScale: 0.004, side: T.DoubleSide
  });
  const solarMat = new T.MeshStandardMaterial({
    name: 'Gaia fallback solar', color: 0xcde0ff, map: solar?.map || null,
    metalness: 0.55, roughness: 0.18, side: T.DoubleSide
  });
  const goldMat = new T.MeshStandardMaterial({
    name: 'Gaia fallback gold', color: 0xd0a24a, metalness: 0.90, roughness: 0.30,
    bumpMap: mli?.bumpMap || null, bumpScale: 0.007, side: T.DoubleSide
  });
  const shield = new T.Mesh(shieldGeo, shieldMat);
  shield.position.y = -0.175;
  const cells = new T.Mesh(solarGeo, solarMat);
  cells.position.y = -0.188;
  const tent = new T.Mesh(tentGeo, goldMat);
  tent.position.y = 0.01;
  const cap = new T.Mesh(capGeo, shieldMat);
  cap.position.y = 0.185;
  group.add(shield, cells, tent, cap);
  disposables.push(shieldGeo, solarGeo, tentGeo, capGeo, shieldMat, solarMat, goldMat);
  return { root: group, apertureY: 0.084, apertureR: 0.172, isFallback: true };
}

async function loadGaiaModel(assetRoot, mli, solar, disposables) {
  const base = assetRoot.endsWith('/') ? assetRoot : assetRoot + '/';
  try {
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(base + 'gaia.glb');
    const gltfRoot = gltf.scene;
    gltfRoot.name = 'ESA Gaia glTF';
    gltfRoot.updateMatrixWorld(true);

    const seenGeoms = new Set();
    const matMap = new Map();
    const oldMats = new Set();
    const createdMats = [];

    gltfRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.geometry && !seenGeoms.has(obj.geometry)) {
        seenGeoms.add(obj.geometry);
        sanitizeAndUnwrapGeometry(obj, 0.55);
      }
      const replace = (m) => {
        if (!m) return m;
        let upgraded = matMap.get(m);
        if (!upgraded) {
          upgraded = upgradeGaiaMaterial(m, mli, solar, createdMats);
          matMap.set(m, upgraded);
          oldMats.add(m);
        }
        return upgraded;
      };
      obj.material = Array.isArray(obj.material) ? obj.material.map(replace) : replace(obj.material);
    });

    for (const m of oldMats) m.dispose?.();
    for (const g of seenGeoms) disposables.push(g);
    for (const m of createdMats) disposables.push(m);

    gltfRoot.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(gltfRoot);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    const diskDiameter = Math.max(size.x, size.y, 1e-4);
    const invScale = 1.0 / diskDiameter;

    gltfRoot.scale.setScalar(invScale);
    gltfRoot.position.set(-center.x * invScale, -center.y * invScale, -center.z * invScale);

    // Rotate +PI/2 around X: +Z (sunshield + solar panels) -> -Y, -Z (payload) -> +Y, +Y -> +Z.
    const wrapper = new T.Group();
    wrapper.name = 'ESA Gaia normalized';
    wrapper.rotation.x = Math.PI / 2;
    wrapper.add(gltfRoot);

    // Verified aperture plane sits at raw z = -2.55, radial distance 1.662m in gaia.glb.
    const apertureY = -(-2.55 - center.z) * invScale;
    const apertureR = 1.63 * invScale;
    return { root: wrapper, apertureY, apertureR, isFallback: false };
  } catch (err) {
    console.warn('[scene-earth-gaia] Failed to load gaia.glb, using procedural fallback:', err);
    return buildFallbackGaia(mli, solar, disposables);
  }
}

// Create a crossed-pair tapered optical fan quad along +Z starting at r0 to r0 + length.
function makeBeamGeometry(r0, length, w0, w1, h0, h1) {
  const r1 = r0 + length;
  const hw0 = w0 * 0.5;
  const hw1 = w1 * 0.5;
  const hh0 = h0 * 0.5;
  const hh1 = h1 * 0.5;
  const positions = new Float32Array([
    // Horizontal wedge (XZ scan plane)
    -hw0, 0, r0,   hw0, 0, r0,   hw1, 0, r1,  -hw1, 0, r1,
    // Vertical orthogonal wedge (YZ)
     0, -hh0, r0,  0,  hh0, r0,  0,  hh1, r1,  0, -hh1, r1
  ]);
  const uvs = new Float32Array([
    0, 0,  0, 1,  1, 1,  1, 0,
    0, 0,  0, 1,  1, 1,  1, 0
  ]);
  const indices = new Uint16Array([
    0, 1, 2,  0, 2, 3,
    4, 5, 6,  4, 6, 7
  ]);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  geo.setIndex(new T.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

// Build Gaia's exact 106.5-degree twin-FOV scanning beams and fine hairline scan-plane arc.
function makeTwinFovBeams(apertureY, apertureR, disposables) {
  const group = new T.Group();
  group.name = 'Gaia 106.5-deg twin-FOV beams';
  group.position.y = apertureY;

  const beamGeo = makeBeamGeometry(apertureR, BEAM_LENGTH, 0.048, 0.64, 0.036, 0.34);
  disposables.push(beamGeo);

  const sharedFade = { value: 0 };
  const sharedTime = { value: 0 };

  // FOV-1 wears Kapton MLI gold (core #f5c451) with a thin champagne glint (#fbe399) along the beam
  // axis; FOV-2 stays ice (its glint equals its colour, so both beams share one program).
  const makeBeamMat = (hex, label, glintHex = hex) => {
    const mat = new T.ShaderMaterial({
      name: `Gaia FOV beam (${label})`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: {
        uColor: { value: new T.Color(hex) },
        uGlint: { value: new T.Color(glintHex) },
        uFade: sharedFade,
        uTime: sharedTime
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uGlint;
        uniform float uFade;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float s = vUv.x;
          float across = abs(vUv.y * 2.0 - 1.0);
          float along = pow(max(0.0, 1.0 - s), 1.35) * smoothstep(0.0, 0.02, s);
          float body = exp(-across * across * 3.4) * 0.78;
          float core = exp(-across * across * 42.0) * 0.55;
          float rim = smoothstep(0.88, 0.985, across) * (1.0 - smoothstep(0.985, 1.0, across)) * 0.78;
          float pulse = 0.93 + 0.07 * sin(s * 14.0 - uTime * 2.2);
          float alpha = (body + core + rim) * along * 0.56 * pulse * uFade;
          if (alpha < 0.0005) discard;
          vec3 tint = mix(uColor, uGlint, 0.45 * core / max(body + core + rim, 1e-4));
          gl_FragColor = vec4(tint * alpha * 2.35, clamp(alpha, 0.0, 0.95));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    disposables.push(mat);
    return mat;
  };

  const beamGold = new T.Mesh(beamGeo, makeBeamMat(PALETTE.kaptonCore, 'FOV-1 Kapton gold', PALETTE.kaptonGlint));
  beamGold.name = 'Gaia FOV-1 beam';
  beamGold.rotation.y = TWIN_FOV_HALF_RAD; // +53.25 deg from +Z
  beamGold.renderOrder = 20;
  beamGold.frustumCulled = false;

  const beamIce = new T.Mesh(beamGeo, makeBeamMat(PALETTE.ice, 'FOV-2 ice'));
  beamIce.name = 'Gaia FOV-2 beam';
  beamIce.rotation.y = -TWIN_FOV_HALF_RAD; // -53.25 deg from +Z (106.5 deg apart)
  beamIce.renderOrder = 20;
  beamIce.frustumCulled = false;

  group.add(beamGold, beamIce);

  // Shared hairline line shader for the scan-plane ring and 106.5-deg separator arc/ticks.
  const makeLineMat = (hex, baseOpacity, label) => {
    const mat = new T.ShaderMaterial({
      name: `Gaia scan hairline (${label})`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        uColor: { value: new T.Color(hex) },
        uFade: sharedFade,
        uOpacity: { value: baseOpacity }
      },
      vertexShader: `
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uFade;
        uniform float uOpacity;
        void main() {
          float a = uOpacity * uFade;
          if (a < 0.0005) discard;
          gl_FragColor = vec4(uColor * a, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    disposables.push(mat);
    return mat;
  };

  // Full 360-deg faint scan-plane reference circle.
  const ringSegs = 128;
  const ringR = 1.65;
  const ringPts = new Float32Array(ringSegs * 3);
  for (let i = 0; i < ringSegs; i++) {
    const a = (i / ringSegs) * Math.PI * 2;
    ringPts[i * 3] = Math.sin(a) * ringR;
    ringPts[i * 3 + 1] = 0;
    ringPts[i * 3 + 2] = Math.cos(a) * ringR;
  }
  const ringGeo = new T.BufferGeometry();
  ringGeo.setAttribute('position', new T.BufferAttribute(ringPts, 3));
  const ringLoop = new T.LineLoop(ringGeo, makeLineMat(PALETTE.ivory, 0.06, 'scan plane'));
  ringLoop.name = 'Gaia scan-plane hairline';
  ringLoop.renderOrder = 20;
  group.add(ringLoop);
  disposables.push(ringGeo);

  // Highlighted 106.5-deg arc spanning between the two FOV centerlines.
  const arcSegs = 64;
  const arcR = 1.24;
  const arcPts = new Float32Array((arcSegs + 1) * 3);
  for (let i = 0; i <= arcSegs; i++) {
    const a = lerp(-TWIN_FOV_HALF_RAD, TWIN_FOV_HALF_RAD, i / arcSegs);
    arcPts[i * 3] = Math.sin(a) * arcR;
    arcPts[i * 3 + 1] = 0;
    arcPts[i * 3 + 2] = Math.cos(a) * arcR;
  }
  const arcGeo = new T.BufferGeometry();
  arcGeo.setAttribute('position', new T.BufferAttribute(arcPts, 3));
  const arcLine = new T.Line(arcGeo, makeLineMat(PALETTE.ivory, 0.24, '106.5 deg arc'));
  arcLine.name = 'Gaia 106.5-deg arc';
  arcLine.renderOrder = 20;
  group.add(arcLine);
  disposables.push(arcGeo);

  // Thin radial separator ticks at -53.25 deg, 0 deg bisector, and +53.25 deg.
  const tickAngles = [
    [-TWIN_FOV_HALF_RAD, arcR - 0.10, arcR + 0.10],
    [0, arcR - 0.055, arcR + 0.055],
    [TWIN_FOV_HALF_RAD, arcR - 0.10, arcR + 0.10]
  ];
  const tickPts = new Float32Array(tickAngles.length * 6);
  for (let i = 0; i < tickAngles.length; i++) {
    const [a, rIn, rOut] = tickAngles[i];
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    tickPts[i * 6] = sa * rIn;
    tickPts[i * 6 + 1] = 0;
    tickPts[i * 6 + 2] = ca * rIn;
    tickPts[i * 6 + 3] = sa * rOut;
    tickPts[i * 6 + 4] = 0;
    tickPts[i * 6 + 5] = ca * rOut;
  }
  const tickGeo = new T.BufferGeometry();
  tickGeo.setAttribute('position', new T.BufferAttribute(tickPts, 3));
  const ticks = new T.LineSegments(tickGeo, makeLineMat(PALETTE.ivory, 0.32, '106.5 deg ticks'));
  ticks.name = 'Gaia 106.5-deg ticks';
  ticks.renderOrder = 20;
  group.add(ticks);
  disposables.push(tickGeo);

  return {
    group,
    set(fade, time) {
      const f = clamp(fade, 0, 1);
      group.visible = f > 0.001;
      sharedFade.value = f;
      sharedTime.value = time;
    }
  };
}

// A PMREM only has pixels on the GPU. Keep the target and texture identities
// stable when rebuilding the six faces and all roughness levels after a loss.
function bakeSpaceEnv(renderer, target = null) {
  // Three's PMREM needs renderable half floats even with a byte input.
  // The scene retains its direct Sun, hemisphere and rim lighting without it.
  if (!renderer || renderer.getContext?.()?.isContextLost?.() ||
      !(renderer.extensions?.has?.('EXT_color_buffer_float') ||
        renderer.extensions?.has?.('EXT_color_buffer_half_float'))) return null;
  const w = 128;
  const h = 64;
  const isWebGL2 = !!renderer.capabilities?.isWebGL2;
  const data = isWebGL2 ? new Uint16Array(w * h * 4) : new Uint8Array(w * h * 4);
  const earthDir = EARTH_POS.clone().sub(GAIA_POS).normalize();
  const rnd = random(19307);

  const pack = (idx, r, g, b) => {
    if (isWebGL2) {
      data[idx] = T.DataUtils.toHalfFloat(r);
      data[idx + 1] = T.DataUtils.toHalfFloat(g);
      data[idx + 2] = T.DataUtils.toHalfFloat(b);
      data[idx + 3] = T.DataUtils.toHalfFloat(1);
    } else {
      data[idx] = Math.round(clamp(Math.pow(r / (1 + r), 1 / 2.2), 0, 1) * 255);
      data[idx + 1] = Math.round(clamp(Math.pow(g / (1 + g), 1 / 2.2), 0, 1) * 255);
      data[idx + 2] = Math.round(clamp(Math.pow(b / (1 + b), 1 / 2.2), 0, 1) * 255);
      data[idx + 3] = 255;
    }
  };

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const phi = (1 - v) * Math.PI;
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const theta = (u - 0.5) * Math.PI * 2;
      const dx = -sp * Math.cos(theta);
      const dy = cp;
      const dz = sp * Math.sin(theta);

      // Deep space base + gentle galactic plane glow.
      const band = Math.exp(-Math.pow((dy * 0.72 + dx * 0.55 - dz * 0.42) * 3.2, 2));
      let r = 0.012 + 0.028 * band;
      let g = 0.016 + 0.036 * band;
      let b = 0.028 + 0.056 * band;

      // Crisp warm solar specular lobe aligned to SUN_DIR.
      const ds = Math.max(0, dx * SUN_DIR.x + dy * SUN_DIR.y + dz * SUN_DIR.z);
      const sunCore = Math.pow(ds, 140) * 10.5;
      const sunHalo = Math.pow(ds, 14) * 0.85;
      r += sunCore * 1.00 + sunHalo * 1.00;
      g += sunCore * 0.90 + sunHalo * 0.88;
      b += sunCore * 0.74 + sunHalo * 0.72;

      // Broad cool sapphire Earthshine lobe from Earth's direction.
      const de = Math.max(0, dx * earthDir.x + dy * earthDir.y + dz * earthDir.z);
      const bounce = Math.pow(de, 5.0) * 0.55;
      r += bounce * 0.34;
      g += bounce * 0.60;
      b += bounce * 1.05;

      // Sparse sharp star pinpoints.
      if (rnd() > 0.992) {
        const star = 0.4 + rnd() * 1.4;
        r += star * 0.92;
        g += star * 0.96;
        b += star * 1.04;
      }

      pack((y * w + x) * 4, r, g, b);
    }
  }

  const src = new T.DataTexture(data, w, h, T.RGBAFormat, isWebGL2 ? T.HalfFloatType : T.UnsignedByteType);
  src.mapping = T.EquirectangularReflectionMapping;
  src.colorSpace = isWebGL2 ? T.LinearSRGBColorSpace : T.SRGBColorSpace;
  src.magFilter = T.LinearFilter;
  src.minFilter = T.LinearFilter;
  src.needsUpdate = true;

  const previous = renderer.getRenderTarget?.();
  const face = renderer.getActiveCubeFace?.() ?? 0;
  const mip = renderer.getActiveMipmapLevel?.() ?? 0;
  const xr = renderer.xr?.enabled;
  let pmrem;
  try {
    pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    return pmrem.fromEquirectangular(src, target);
  } catch (error) {
    // A failed cube face can interrupt Three before the camera restores these.
    const interrupted = renderer.getRenderTarget?.();
    if (renderer.xr) renderer.xr.enabled = xr;
    if (previous !== undefined) renderer.setRenderTarget(previous, face, mip);
    // The generator does not own its output. Release an unfinished first
    // allocation, but leave a borrowed target intact for the next restore.
    if (interrupted?.texture?.isPMREMTexture && interrupted !== previous && interrupted !== target) {
      interrupted.dispose();
    }
    throw error;
  } finally {
    src.dispose();
    pmrem?.dispose();
  }
}

// The loading screen can own the target long before a Gaia scene exists.
// Register once per target so an early loss and several borrowers cost one bake.
const spaceEnvironments = new WeakMap();
export function createSpaceEnv(renderer) {
  const target = bakeSpaceEnv(renderer);
  if (!target) return null;
  // Three r187 replaces the original render target texture with a CubeTexture.
  // Restore the owner link so Salt can reach the target from scene.environment
  // and detach the lost WebGL context's disposal listener.
  target.texture.renderTarget = target;
  const canvas = renderer.domElement;
  const state = { ready: true, scenes: new Set() };
  spaceEnvironments.set(target, state);
  const publish = ready => {
    state.ready = ready;
    for (const apply of state.scenes) apply(ready);
  };
  const lost = () => publish(false);
  const restored = () => {
    if (state.ready) return;
    try {
      if (bakeSpaceEnv(renderer, target)) publish(true);
    } catch (error) {
      // Direct lighting stays available. A later restore can try again.
      console.warn('Gaia reflections could not be restored', error);
    }
  };
  const dispose = () => {
    canvas?.removeEventListener('webglcontextlost', lost);
    canvas?.removeEventListener('webglcontextrestored', restored);
    target.removeEventListener('dispose', dispose);
    publish(false);
    state.scenes.clear();
  };
  canvas?.addEventListener('webglcontextlost', lost);
  canvas?.addEventListener('webglcontextrestored', restored);
  target.addEventListener('dispose', dispose);
  return target;
}

function bindSpaceEnv(scene, target) {
  const state = spaceEnvironments.get(target);
  const previous = scene.environment === target.texture ? null : scene.environment;
  const apply = ready => {
    if (ready && scene.environment === previous) scene.environment = target.texture;
    if (!ready && scene.environment === target.texture) scene.environment = previous;
  };
  state?.scenes.add(apply);
  apply(state?.ready ?? true);
  return () => {
    state?.scenes.delete(apply);
    apply(false);
  };
}

// Subtle orbital arc passing through Moon's position around Earth.
function makeLunarOrbitArc(disposables) {
  const r = MOON_POS.length();
  const segs = 192;
  const uAxis = MOON_POS.clone().normalize();
  const vAxis = new T.Vector3().crossVectors(_upY, uAxis).normalize();
  const pts = new Float32Array(segs * 3);
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a) * r;
    const sa = Math.sin(a) * r;
    pts[i * 3] = uAxis.x * ca + vAxis.x * sa;
    pts[i * 3 + 1] = uAxis.y * ca + vAxis.y * sa;
    pts[i * 3 + 2] = uAxis.z * ca + vAxis.z * sa;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pts, 3));
  const mat = new T.ShaderMaterial({
    name: 'Lunar orbit arc',
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new T.Color(PALETTE.ivory) },
      uOpacity: { value: 0.06 }
    },
    vertexShader: `
      varying float vDist;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vDist;
      void main() {
        float a = uOpacity * smoothstep(0.6, 2.2, vDist);
        if (a < 0.001) discard;
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const loop = new T.LineLoop(geo, mat);
  loop.name = 'Lunar orbit arc';
  loop.renderOrder = -8;
  disposables.push(geo, mat);
  return { loop, mat };
}

// Whisper-thin dotted Earth -> L2 Gaia reference line fading in during the L2 transfer.
function makeL2DottedLine(disposables) {
  const dir = L2_POS.clone().sub(EARTH_POS).normalize();
  const totalDist = L2_POS.distanceTo(EARTH_POS);
  const start = EARTH_POS.clone().addScaledVector(dir, 1.18);
  const end = EARTH_POS.clone().addScaledVector(dir, totalDist);
  const segLen = start.distanceTo(end);
  const steps = 128;
  const pts = new Float32Array((steps + 1) * 3);
  const dist = new Float32Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    pts[i * 3] = lerp(start.x, end.x, f);
    pts[i * 3 + 1] = lerp(start.y, end.y, f);
    pts[i * 3 + 2] = lerp(start.z, end.z, f);
    dist[i] = f * segLen;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pts, 3));
  geo.setAttribute('aDist', new T.BufferAttribute(dist, 1));
  const mat = new T.ShaderMaterial({
    name: 'L2 reference dotted line',
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new T.Color(PALETTE.gold) },
      uFade: { value: 0 },
      uLen: { value: segLen }
    },
    vertexShader: `
      attribute float aDist;
      varying float vDist;
      void main() {
        vDist = aDist;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uFade;
      uniform float uLen;
      varying float vDist;
      void main() {
        float cell = fract(vDist * 4.8);
        float dash = smoothstep(0.15, 0.28, cell) * (1.0 - smoothstep(0.56, 0.69, cell));
        float ends = smoothstep(0.0, 0.65, vDist) * (1. - smoothstep(uLen - .65, uLen, vDist));
        float a = dash * ends * uFade * 0.40;
        if (a < 0.001) discard;
        gl_FragColor = vec4(uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const line = new T.Line(geo, mat);
  line.name = 'L2 1.5M km reference line';
  line.renderOrder = -6;
  line.visible = false;
  disposables.push(geo, mat);
  return {
    line,
    setFade(f) {
      const a = clamp(f, 0, 1);
      line.visible = a > 0.001;
      mat.uniforms.uFade.value = a;
    }
  };
}

// Keep the full illustrative orbit outside the displayed Earth shadow.
// The selected phase passes through GAIA_POS. This is a closed guide,
// with exaggerated transverse dimensions for the compressed Earth scale.
function makeL2LissajousOrbit(disposables) {
  const n = L2_POS.clone().sub(EARTH_POS).normalize();
  const uAxis = L2_SIDE;
  const vAxis = new T.Vector3().crossVectors(n, uAxis).normalize();
  const segs = 192;
  const pts = new Float32Array(segs * 3);
  const phaseAttr = new Float32Array(segs);
  const ay = 1.36;
  const az = .42;
  const p = new T.Vector3();
  for (let i = 0; i < segs; i++) {
    const f = i / segs;
    const a = f * Math.PI * 2;
    const lx = -Math.cos(a) * L2_WIDTH;
    const ly = Math.sin(a) * ay;
    const lz = Math.sin(2 * a) * az;
    p.copy(L2_POS)
      .addScaledVector(uAxis, lx)
      .addScaledVector(vAxis, ly)
      .addScaledVector(n, lz);
    pts[i * 3] = p.x;
    pts[i * 3 + 1] = p.y;
    pts[i * 3 + 2] = p.z;
    phaseAttr[i] = f;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pts, 3));
  geo.setAttribute('aPhase', new T.BufferAttribute(phaseAttr, 1));
  const mat = new T.ShaderMaterial({
    name: 'Gaia L2 Lissajous orbit loop',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uColBase: { value: new T.Color('#8ec8f6') },
      uColGold: { value: new T.Color(PALETTE.gold) },
      uFade: { value: 0 },
      uTime: { value: 0 }
    },
    vertexShader: `
      attribute float aPhase;
      varying float vPhase;
      void main() {
        vPhase = aPhase;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColBase;
      uniform vec3 uColGold;
      uniform float uFade;
      uniform float uTime;
      varying float vPhase;
      void main() {
        float dGaia = min(vPhase, 1.0 - vPhase);
        float nearGaia = exp(-dGaia * 16.0);
        float pulsePos = fract(uTime * 0.055);
        float dPulse = abs(vPhase - pulsePos);
        dPulse = min(dPulse, 1.0 - dPulse);
        float pulse = exp(-dPulse * 24.0) * 0.35;
        vec3 col = mix(uColBase, uColGold, nearGaia * 0.72 + pulse * 0.35);
        float a = (0.30 + nearGaia * 0.48 + pulse) * uFade;
        if (a < 0.002) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const loop = new T.LineLoop(geo, mat);
  loop.name = 'Gaia L2 Lissajous orbit';
  loop.renderOrder = -5;
  loop.visible = false;
  disposables.push(geo, mat);
  return {
    loop,
    set(f, t) {
      const a = clamp(f, 0, 1);
      loop.visible = a > 0.002;
      mat.uniforms.uFade.value = a;
      mat.uniforms.uTime.value = t;
    }
  };
}

function phaseLabel(u) {
  if (u < 0.44) return 'Europe · ESA Gaia Tribute';
  if (u < 0.60) return 'Moon · 384,400 km';
  if (u < 0.72) return 'Transfer to Sun-Earth L2';
  if (u < 0.94) return 'ESA Gaia · L2 orbit model';
  return 'Departing to the Milky Way';
}

export async function createEarthGaiaScene({
  lean = false,
  load,
  maxAniso = 4,
  assetRoot = SITE.assetRoot || './assets/',
  renderer: initialRenderer = null,
  sharedEnvRT = null,
  scene: providedScene = null
} = {}) {
  const scene = providedScene || new T.Scene();
  if (!scene.name) scene.name = 'Earth Moon and Gaia';
  scene.background = new T.Color(0.00061, 0.00092, 0.0025);

  const hi = !lean;
  const yieldTick = () => new Promise(r => setTimeout(r, 12));
  const disposables = [];
  const mli = makeMliTextures(maxAniso);
  await yieldTick();
  const solar = makeSolarTextures(maxAniso);
  if (mli) disposables.push(mli.bumpMap, mli.roughnessMap);
  if (solar) disposables.push(solar.map, solar.bumpMap);
  await yieldTick();

  // GLOBE_LEAN samples night lights in red and water in green. Only the
  // full shader uses blue for relief. RG8 is a core WebGL 2 upload format.
  const gl = lean && initialRenderer?.capabilities?.isWebGL2 ? initialRenderer.getContext?.() : null;
  const surfaceOptions = {
    anisotropy: maxAniso,
    rgOnly: gl?.RG8 != null && gl.RG != null && !gl.isContextLost?.()
  };
  const [day, surface, clouds, lunar, moonHeight, gaiaAsset] = await Promise.all([
    hi
      ? load('space/earth-day.webp', true, 4096, { anisotropy: maxAniso })
      : load('space/earth-day-2k.webp', true, 2048, { anisotropy: maxAniso })
          .catch(() => load('space/earth-day.webp', true, 2048, { anisotropy: maxAniso })),
    hi
      ? load('space/earth-surface.webp', false, 4096, surfaceOptions)
      : load('space/earth-surface-2k.webp', false, 2048, surfaceOptions)
          .catch(() => load('space/earth-surface.webp', false, 2048, surfaceOptions)),
    load('space/earth-clouds.webp', false, lean ? 1024 : 2048, { anisotropy: maxAniso }),
    load('space/moon.webp', true, lean ? 1024 : 2048, { anisotropy: maxAniso }),
    load('space/moon-height.webp', false, lean ? 1024 : 2048, { anisotropy: maxAniso }),
    loadGaiaModel(assetRoot, mli, solar, disposables)
  ]);

  // Earth (zero ground tiles, renderOrder = -200 set inside Globe).
  // Centered on Central Europe (50.5 N, 11.5 E) so east -> +X, north -> +Y, up -> +Z.
  const globe = new Globe({
    day,
    surface,
    clouds,
    projection: { latitude: 50.5, longitude: 11.5 },
    tiles: [],
    sun: SUN_DIR,
    lean,
    wind: 4.5,
    nightPower: 1.75,
    sunPower: 2.35,
    airPower: 1.12,
    cloudOpacity: 0.0,
    groundMix: 0
  });
  const { east, south, up } = globe.frame;
  const north = south.clone().negate();
  const basis = new T.Matrix4().makeBasis(east, north, up);
  globe.quaternion.setFromRotationMatrix(basis).invert();
  const baseGlobeQuat = globe.quaternion.clone();
  globe.quaternion.copy(baseGlobeQuat);

  // Attach the 23 ESA Member State beacons + Gaia hub arcs directly to the Globe
  // so every marker rotates in exact pixel lock with the Earth texture.
  const europeOverlay = buildEuropeOverlay();
  await europeOverlay.ready;
  globe.add(europeOverlay.group);
  scene.add(globe);

  // Moon (physically scaled radius 0.2724 relative to Earth = 1.0).
  const moonGeo = new T.SphereGeometry(MOON_RADIUS, lean ? 72 : 160, lean ? 48 : 112);
  const moonMat = new MoonMaterial({
    day: lunar,
    height: moonHeight,
    sun: SUN_DIR,
    sunPower: 3.4,
    earthshine: .12 * (.5 + .5 * SUN_DIR.dot(MOON_POS) / MOON_POS.length()),
    relief: 1.26
  });
  const moon = new T.Mesh(moonGeo, moonMat);
  moon.name = 'Moon';
  moon.position.copy(MOON_POS);
  moon.quaternion.multiplyQuaternions(CHAPTER_FRAME, LUNAR_FRAME);
  // The lunar prime meridian stays towards Earth. Restrict its faint
  // reflected fill to the hemisphere that can see the planet.
  const earthDistance = (MOON_POS.length() / MOON_RADIUS).toFixed(6);
  moonMat.fragmentShader = moonMat.fragmentShader.replace('lunarLight.y*',
    `lunarLight.y * max(0., dot(normalize(localNormal), normalize(vec3(${earthDistance}, 0., 0.) - localNormal))) *`);
  scene.add(moon);
  disposables.push(moonGeo, moonMat);

  // Faint orbital arc, dotted L2 reference line & 3D Lissajous halo loop at L2.
  const lunarArc = makeLunarOrbitArc(disposables);
  const l2Line = makeL2DottedLine(disposables);
  const l2Lissajous = makeL2LissajousOrbit(disposables);
  scene.add(lunarArc.loop, l2Line.line, l2Lissajous.loop);

  // ESA Gaia spacecraft assembly at L2.
  const gaiaGroup = new T.Group();
  gaiaGroup.name = 'ESA Gaia at L2';
  gaiaGroup.position.copy(GAIA_POS);
  gaiaGroup.scale.setScalar(GAIA_SCALE);

  // Precession group aligns local -Y (sunshield underside) toward SUN_DIR, tilted 45 deg
  // to match Gaia's real scanning law while catching dramatic raking light on the payload.
  const gaiaPrecessGroup = new T.Group();
  gaiaPrecessGroup.name = 'Gaia precession frame';
  const qSunAlign = new T.Quaternion().setFromUnitVectors(_downY, SUN_DIR);
  const tiltAxis = new T.Vector3().crossVectors(_upY, SUN_DIR).normalize();
  const qTilt45 = new T.Quaternion().setFromAxisAngle(tiltAxis, GAIA_PRECESS_TILT_RAD);
  const basePrecessQuat = new T.Quaternion().multiplyQuaternions(qTilt45, qSunAlign);
  gaiaPrecessGroup.quaternion.copy(basePrecessQuat);

  const gaiaSpinGroup = new T.Group();
  gaiaSpinGroup.name = 'Gaia spin frame';
  const beams = makeTwinFovBeams(gaiaAsset.apertureY, gaiaAsset.apertureR, disposables);
  gaiaSpinGroup.add(gaiaAsset.root, beams.group);
  gaiaPrecessGroup.add(gaiaSpinGroup);
  gaiaGroup.add(gaiaPrecessGroup);
  scene.add(gaiaGroup);

  // Harsh solar lighting + crisp cool Earthshine & starlight rim (used only by Gaia PBR meshes).
  const sunLight = new T.DirectionalLight(0xfff3df, 6.4);
  sunLight.name = 'Solar key light';
  sunLight.position.copy(SUN_DIR).multiplyScalar(40);
  const hemi = new T.HemisphereLight(0x88b0e2, 0x1a202c, 0.78);
  hemi.name = 'Earthshine and starlight fill';
  const rimLight = new T.DirectionalLight(0xb2d2fa, 1.75);
  rimLight.name = 'Earthshine rim light';
  rimLight.position.copy(EARTH_POS).sub(GAIA_POS).normalize().multiplyScalar(24);
  scene.add(sunLight, hemi, rimLight);

  // Lazy HDR procedural PMREM so metallic Kapton gold MLI & solar panels glint realistically.
  let envRT = sharedEnvRT || null;
  let envInitialized = !!sharedEnvRT;
  let unbindEnv = envRT ? bindSpaceEnv(scene, envRT) : null;
  let disposed = false;
  const ensureEnv = (renderer) => {
    if (disposed || envInitialized || !renderer) return;
    envInitialized = true;
    try {
      envRT = createSpaceEnv(renderer);
    } catch (err) {
      console.warn('Gaia reflections could not be prepared', err);
    }
    if (envRT) {
      unbindEnv = bindSpaceEnv(scene, envRT);
    } else {
      // Initialisation may coincide with a lost context. Retry only when
      // the context returns, including a change in half-float support.
      const retry = () => {
        envInitialized = false;
        ensureEnv(renderer);
      };
      renderer.domElement?.addEventListener('webglcontextrestored', retry, { once: true });
      unbindEnv = () => renderer.domElement?.removeEventListener('webglcontextrestored', retry);
    }
  };
  if (initialRenderer && !envInitialized) {
    await yieldTick();
    ensureEnv(initialRenderer);
  }

  const bodies = [
    { c: EARTH_POS.clone(), r: 1.03 },
    { c: MOON_POS.clone(), r: MOON_RADIUS + 0.03 },
    { c: GAIA_POS.clone(), r: GAIA_SCALE * 0.58 }
  ];

  const depart = makeDeparture();
  const marsPreview = makeMarsPreview(scene);
  disposables.push(marsPreview);
  const routeRow = new Float64Array(ROUTE.size);
  const telRow = new Float64Array(TELEMETRY.size);
  const qEarthSpin = new T.Quaternion();
  const qShot = new T.Quaternion();
  const europeView = {
    p: new T.Vector3(.28, .04, 2.18).applyQuaternion(EUROPE_FRAME).toArray(),
    t: new T.Vector3(.20, -.02, 0).applyQuaternion(EUROPE_FRAME).toArray()
  };
  let lastU = 0;

  function update(uRaw, timeRaw, ctx = {}) {
    const u = clamp(Number.isFinite(uRaw) ? uRaw : 0, 0, 1);
    const time = Number.isFinite(timeRaw) ? timeRaw : 0;
    lastU = u;

    const { camera, lens, glare, sky, renderer, portrait = 0, free = false } = ctx;
    const leaving = !free && ctx.journey === 'outward';
    const join = leaving ? smooth(.960, .982, u) : 0;
    const isFree = !!free;
    if (renderer && !envInitialized) ensureEnv(renderer);

    if (!isFree && camera) {
      const smoothStep = 0.008 * smooth(0, 0.04, u) * smooth(1, 0.96, u);
      const [cx, cy, cz, lx, ly, lz, fov, roll] = ROUTE.sample(u, routeRow, smoothStep);
      camera.position.set(cx, cy, cz);
      camera.lookAt(_look.set(lx, ly, lz));
      camera.rotateZ(roll);
      qShot.identity().slerp(EUROPE_FRAME, 1 - smooth(.40, .56, u));
      camera.position.applyQuaternion(qShot);
      camera.quaternion.premultiply(qShot);
      camera.fov = fov + portrait * 12;
      if (leaving && u > .779) depart(camera, u);

      const dEarth = Math.max(0.05, camera.position.distanceTo(EARTH_POS) - 1.0);
      const dMoon = Math.max(0.05, camera.position.distanceTo(MOON_POS) - MOON_RADIUS);
      const dGaia = Math.max(0.05, camera.position.distanceTo(GAIA_POS) - GAIA_SCALE * 0.5);
      const nearest = Math.min(dEarth, dMoon, dGaia);
      camera.near = clamp(nearest * 0.035, 0.012, 0.14);
      camera.far = Math.max(90, camera.position.length() * 4.5 + 40);
    }

    marsPreview.update(leaving && u > .810, ctx.departureMars, camera, time);

    // Deterministic subtle drift over Europe so seeking always frames Europe cleanly.
    globe.time = time;
    const spinAngle = isFree ? time * 0.0008 : (u - 0.24) * 0.085;
    qEarthSpin.setFromAxisAngle(_upY, spinAngle);
    globe.quaternion.copy(baseGlobeQuat).multiply(qEarthSpin).premultiply(EUROPE_FRAME);

    // Thin the clouds near Europe for the tribute map. The Sun stays fixed.
    const dEarthCam = camera ? camera.position.distanceTo(EARTH_POS) : 3.0;
    const cloudGap = isFree ? smooth(4.6, 2.6, dEarthCam) : 1 - smooth(.42, .56, u);
    globe.cloudOpacity = lerp(.72, 0, cloudGap);

    const europeFade = isFree
      ? smooth(4.2, 2.7, dEarthCam)
      : smooth(0.015, 0.085, u) * (1 - smooth(0.38, 0.45, u));
    europeOverlay.set(europeFade, time);

    // Gaia spins around its true symmetry axis (+Y) while slowly precessing at 45 deg around Sun
    // (real Gaia spins every 6 h and precesses every 63 days, so precession stays gentle).
    // Introduce the enlarged spacecraft with its guide, clear of the
    // Europe map. In free flight its inspection scale remains fixed.
    const magnification = isFree ? 1 : smooth(.40, .52, u);
    gaiaGroup.visible = magnification > .001;
    gaiaGroup.scale.setScalar(GAIA_SCALE * Math.max(.001, magnification));
    const precessAngle = -0.18 + time * 0.004;
    _qPrecess.setFromAxisAngle(SUN_DIR, precessAngle);
    gaiaPrecessGroup.quaternion.multiplyQuaternions(_qPrecess, basePrecessQuat);
    gaiaSpinGroup.rotation.y = 0.65 + time * 0.24;

    // Fade 106.5-deg twin beams in smoothly during Gaia's approach & hero orbit.
    const beamFade = isFree ? 0.96 : smooth(0.60, 0.72, u) * (1 - 0.25 * smooth(0.95, 1.0, u));
    beams.set(beamFade * (1 - join), time);

    // Keep the map clear until the pullback reveals the Moon and L2.
    const lunarFade = isFree ? 1 : smooth(.38, .48, u) * (1 - smooth(.92, .98, u));
    lunarArc.loop.visible = lunarFade > .001;
    lunarArc.mat.uniforms.uOpacity.value = .06 * lunarFade;
    const l2Fade = isFree
      ? 0.56
      : smooth(0.38, 0.48, u) * lerp(1.0, 0.42, smooth(0.70, 0.78, u)) * (1 - smooth(0.92, 0.98, u));
    l2Line.setFade(l2Fade);
    const lissFade = isFree
      ? 0.80
      : smooth(0.44, 0.54, u) * lerp(0.95, 0.66, smooth(0.76, 0.88, u)) * (1 - smooth(0.94, 0.99, u));
    l2Lissajous.set(lissFade, time);

    // Atmosphere & post-processing polish.
    if (sky?.set) {
      sky.set(lerp(0.68 + 0.18 * smooth(0.45, 0.88, u), .72, join));
    }
    if (lens) {
      lens.exposure = lerp(0.98, 1.03, smooth(0.0, 0.55, u));
      lens.bloom = lerp(0.18, 0.14, smooth(0.0, 0.50, u)) + 0.05 * smooth(0.56, 0.72, u);
      if (lens.uniforms?.knee) lens.uniforms.knee.value = lerp(1.10, 0.88, smooth(0.0, 0.60, u));
      lens.sharpness = 0.25;
      lens.grade?.set?.(1.02, 1.04 + .01 * join, 0, 0.10);
      if (join > 0) {
        lens.exposure = lerp(lens.exposure, 1.02, join);
        lens.sharpness = lerp(lens.sharpness, .24, join);
        if (lens.uniforms?.knee) lens.uniforms.knee.value = lerp(.88, .56, join);
      }
    }
    if (glare) glare.strength = 0;
    ctx.lights = [];

    if (isFree && camera) {
      const dE = camera.position.distanceTo(EARTH_POS);
      const dM = camera.position.distanceTo(MOON_POS);
      const dG = camera.position.distanceTo(GAIA_POS);
      const alt = Math.max(0, dE - 1.0);
      // Interpolate between the displayed lunar orbit and the L2 marker.
      const distToEarthKm = alt < MOON_ALTITUDE
        ? lerp(400, 384_400, Math.pow(alt / MOON_ALTITUDE, 1.85))
        : lerp(384_400, L2_DISTANCE_KM, (alt - MOON_ALTITUDE) / (L2_ALTITUDE - MOON_ALTITUDE));
      let label = 'Earth-Moon System';
      if (dG < 3.5) label = 'ESA Gaia · L2 orbit model';
      else if (dM < 1.8) label = 'Moon · 384,400 km';
      else if (dE < 3.0) label = 'Earth · Europe';
      return { label, distToEarthKm, speedHintKmS: clamp(alt * 14, 1.2, 320), europeFade };
    }

    const [distToEarthKm, speedHintKmS] = TELEMETRY.sample(u, telRow);
    if (leaving && u > .90) {
      return { label:u < .971 ? 'ESA Gaia · L2 orbit model' : 'Departing towards Mars',
        distToEarthKm:L2_DISTANCE_KM, speedHintKmS, europeFade };
    }
    return { label: phaseLabel(u), distToEarthKm, speedHintKmS, europeFade };
  }

  function before(uRaw, timeRaw, ctx = {}) {
    const u = clamp(Number.isFinite(uRaw) ? uRaw : lastU, 0, 1);
    const time = Number.isFinite(timeRaw) ? timeRaw : 0;
    if (ctx?.renderer && !envInitialized) ensureEnv(ctx.renderer);
    globe.time = time;
    gaiaGroup.updateMatrixWorld();
    void u;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    unbindEnv?.();
    unbindEnv = null;
    if (!sharedEnvRT) envRT?.dispose();
    envRT = null;
    europeOverlay.dispose();
    globe.removeFromParent();
    globe.dispose();
    moon.removeFromParent();
    lunarArc.loop.removeFromParent();
    l2Line.line.removeFromParent();
    l2Lissajous.loop.removeFromParent();
    gaiaGroup.removeFromParent();
    sunLight.removeFromParent();
    hemi.removeFromParent();
    rimLight.removeFromParent();
    for (const item of disposables) {
      item?.dispose?.();
    }
    if (!providedScene) {
      scene.clear();
    }
  }

  return {
    scene,
    update,
    before,
    bodies,
    gaiaGroup,
    frame: CHAPTER_FRAME,
    departureMars: marsPreview.root,
    europeView,
    projectEuropePins: (camera, width, height) => europeOverlay.projectPins(globe, camera, width, height),
    europeAnchor: (out) => europeOverlay.anchorWorld(globe, out),
    dispose,
    report: () => ({
      gaiaFallback: gaiaAsset.isFallback,
      cloud: globe.cloudOpacity,
      l2DistanceKm: L2_DISTANCE_KM
    })
  };
}
