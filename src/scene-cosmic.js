// Cosmic Web, Warped Volumetric Milky Way, Visual Sky-Tile Sweep (20-shard parallel VM beams),
// 46,337-Star Double-Single (RTE) 64-bit Precision GPU Filter Cascade, and Interactive 3D Star Map.

import * as T from 'three';
import { LAST_SCATTER_RADIUS as R_CMB } from './cosmic-scale.js';
import { CLUSTER_POSITIONS, NGC6505 } from './cluster-positions.js';
import { discoveryPick } from './discovery.js';
import { buildGalaxy, warpHeight } from './galaxy-warped.js';
import { ESA_CONTEXT, SUN_LANDMARK, buildEsaContextGroup } from './esa-context.js';
import { filamentOptions } from './atlas-preload.js';
import { createFilamentField } from '/saltkit/engine/filament-field.js';
import { createVirgoField } from './virgo-field.js';
import { renderPlate } from './plate-camera.js';
import { createChartedGalaxies } from './charted-galaxies.js';
import { setRelativeEye } from '/saltkit/engine/relative-eye.js';
import { attachPointVisibility } from '/saltkit/engine/point-visibility.js';
import { createSurveyField } from './survey-field.js';
import { buildLocalGroup, DWARFS } from './local-group.js';
import { buildNebulaeGroup } from './scene-nebulae.js';
import { GIANT_WORLD_LANDMARKS } from './stage-scale-giants.js';
import { clamp, lerp, smooth, random } from '/saltkit/engine/math.js';
import {
  SITE, GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z, STATS, DEG2RAD,
  galToGalaxyUnits, bpRpToRgb
} from './config.js';

// Split JS Float64 into double-single (hi + lo) Float32 pair for ~14-digit GPU RTE precision
function splitDS(v) {
  const hi = Math.fround(v);
  const lo = Math.fround(v - hi);
  return [hi, lo];
}

// Keep catalogue order for equal-distance pointer hits. A slot belongs to a
// visible point for this frame only. Its index identifies the original star.
export function projectVisibleStars(list, frame, pool, out, point) {
  const { x: camX, y: camY, z: camZ, width, height, near, projection } = frame;
  const e = frame.view.elements;
  let count = 0;
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    const rx = h.x - camX, ry = h.y - camY, rz = h.z - camZ;
    // Rotate relative vector into camera view space using upper 3x3 of viewMatrix
    const vz = e[2] * rx + e[6] * ry + e[10] * rz;
    if (vz >= -near) continue;
    const vx = e[0] * rx + e[4] * ry + e[8] * rz;
    const vy = e[1] * rx + e[5] * ry + e[9] * rz;
    point.set(vx, vy, vz).applyMatrix4(projection);
    const sx = (point.x * 0.5 + 0.5) * width;
    const sy = (-point.y * 0.5 + 0.5) * height;
    if (!(sx >= -40 && sx <= width + 40 && sy >= -40 && sy <= height + 40 && point.z >= -1 && point.z <= 1)) continue;
    let slot = pool[count];
    if (!slot) {
      slot = { id: '', visible: true, x: 0, y: 0, depth: 0, caseObj: null, index: 0, isFilm: 0,
        isShowcase: false, in_417_clean: false };
      pool[count] = slot;
    }
    // Older catalogue highlights only carry these fields on the source.
    const flags = h.id == null ? h.caseObj : h;
    slot.id = flags.id;
    slot.caseObj = h.caseObj;
    slot.isFilm = h.isFilm;
    slot.isShowcase = !!flags.isShowcase;
    slot.in_417_clean = !!flags.in_417_clean;
    slot.index = h.index;
    slot.x = sx;
    slot.y = sy;
    slot.depth = -vz;
    out[count++] = slot;
  }
  out.length = count;
  return out;
}

// Deterministic preview-mode star cloud generator matching EVERY exact verified catalogue count
// and a realistic Gaia DR4 Galactic thin-disk + bulge spatial distribution, anchored by the real
// blinded highlight stars. Replaced 1:1 whenever data/catalog.bin (from import-catalog.mjs) exists.
function buildPreviewCatalog(cases) {
  const N = STATS.runlist ?? STATS.runList ?? 46337;
  const rnd = random(20261216);
  const posX = new Float64Array(N);
  const posY = new Float64Array(N);
  const posZ = new Float64Array(N);
  const lDeg = new Float32Array(N);
  const bDeg = new Float32Array(N);
  const distLy = new Float32Array(N);
  const bpRp = new Float32Array(N);
  const gMag = new Float32Array(N);
  // classCode: 0=S (27032), 1=ND (4300), 2=UNCL (663), 3=B (13628), 4=A_P (104), 5=A_C (610)
  const cls = new Uint8Array(N);
  // knownCode: 0=unknown, 1=Gaia binary, 2=VSX, 3=other/rotation/pulsator
  const known = new Uint8Array(N);
  // flags: bit0=followCore(1535), bit1=followStay(1066), bit2=worthCloser(609), bit3=highlight, bit4=ref, bit5=artefact
  const flags = new Uint16Array(N);
  const uncertain = new Uint8Array(N);

  const gauss = () => {
    const u = Math.max(1e-7, rnd());
    const v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v);
  };

  // Sample a realistic Gaia DR4 magnitude-limited (9.5 <= G <= 16.5) star position around the Sun
  const sampleStarPos = (biasBulge = false) => {
    let l, b, d;
    if (biasBulge || rnd() < 0.28) {
      // Galactic bulge & inner plane (strongest Gaia density toward l ~ 0)
      l = ((gauss() * 28) % 360 + 360) % 360;
      b = clamp(gauss() * 7.5, -75, 75);
      d = clamp(12000 + gauss() * 6500 + rnd() * 6000, 1800, 34000);
    } else if (rnd() < 0.80) {
      // Galactic thin disk (concentrated near |b| < 18 deg)
      l = rnd() * 360;
      // Mild preference toward inner galaxy (cos l > 0)
      if (Math.cos(l * DEG2RAD) < -0.2 && rnd() < 0.45) l = (l + 180) % 360;
      const scaleH = 950 + rnd() * 1400; // ly
      d = clamp(450 + Math.pow(rnd(), 0.72) * 18500, 120, 26000);
      const zLy = gauss() * scaleH;
      b = clamp(Math.atan2(zLy, d) / DEG2RAD, -84, 84);
    } else {
      // Thick disk / local halo
      l = rnd() * 360;
      b = Math.asin(clamp(gauss() * 0.48, -0.99, 0.99)) / DEG2RAD;
      d = clamp(180 + Math.pow(rnd(), 1.15) * 9500, 80, 18000);
    }
    return [l, b, d];
  };

  // Place class blocks with exact counts (sum = 46,337)
  let idx = 0;
  const assign = (count, c, knownFn, flagFn, bulgeProb = 0) => {
    for (let k = 0; k < count && idx < N; k++, idx++) {
      const [l, b, d] = sampleStarPos(rnd() < bulgeProb);
      lDeg[idx] = l;
      bDeg[idx] = b;
      distLy[idx] = d;
      const p = galToGalaxyUnits(l, b, d);
      posX[idx] = p[0]; posY[idx] = p[1]; posZ[idx] = p[2];
      gMag[idx] = clamp(9.6 + Math.pow(rnd(), 0.62) * 6.85, 9.5, 16.5);
      bpRp[idx] = clamp(1.05 + gauss() * 0.58 + (Math.abs(b) < 6 ? 0.35 : 0), -0.2, 3.1);
      cls[idx] = c;
      known[idx] = knownFn(k);
      flags[idx] = flagFn(k);
      uncertain[idx] = d > 19000 && rnd() < 0.35 ? 1 : 0;
    }
  };

  // Exact Stage 1 classes:
  assign(STATS.singleEvent, 0, k => (k < 15124 ? 1 : k < 18200 ? 3 : 0), () => 0, 0.12);
  assign(STATS.notADip, 1, k => (k < 2100 ? 3 : 0), () => 0, 0.25);
  assign(STATS.unclassified, 2, () => 0, () => 32, 0.15);
  assign(STATS.tierB, 3, k => (k < 5945 ? 1 : k < 7579 ? 3 : 0), () => 0, 0.18);
  assign(STATS.tierAPartial, 4, k => (k < 96 ? 1 : 0), () => 0, 0.12);
  assign(STATS.tierAComplete, 5, k => (k < 579 ? 1 : k < 591 ? 2 : 0), () => 0, 0.10);

  // Stamp exact exploratory follow-up core / stay / worth_closer_look counts onto eligible preview stars
  let coreLeft = STATS.followCore ?? STATS.tiefCore ?? 1535;
  let stayLeft = STATS.followStay ?? 1066;
  let worthLeft = STATS.followWorthCloser ?? STATS.shortlist575 ?? 575;
  const stride = 29;
  for (let pass = 0; pass < 2 && coreLeft > 0; pass++) {
    for (let s = 0; s < N && coreLeft > 0; s++) {
      const i = (s * stride + pass * 13) % N;
      if (flags[i] & 1) continue;
      const eligible = pass === 0
        ? (cls[i] === 3 && known[i] === 0 && rnd() < 0.22) || (cls[i] >= 4 && known[i] === 0 && rnd() < 0.45)
        : (cls[i] !== 2 && rnd() < 0.15);
      if (!eligible) continue;
      flags[i] |= 1;
      coreLeft--;
      if (stayLeft > 0 && rnd() < 0.72) {
        flags[i] |= 2;
        stayLeft--;
        if (worthLeft > 0 && rnd() < 0.60) {
          flags[i] |= 4;
          worthLeft--;
        }
      }
    }
  }
  // Top off exact stay/worth counts if random draw ran slightly short
  for (let i = 0; i < N && (stayLeft > 0 || worthLeft > 0); i++) {
    if (!(flags[i] & 1)) continue;
    if (stayLeft > 0 && !(flags[i] & 2)) { flags[i] |= 2; stayLeft--; }
    if (worthLeft > 0 && (flags[i] & 2) && !(flags[i] & 4)) { flags[i] |= 4; worthLeft--; }
  }

  // Anchor the exact curated highlight cases onto the last slots (with their real binned gal_l5, gal_b1, distLy!)
  const classMap = { S: 0, ND: 1, UNCL: 2, B: 3, A_P: 4, A_C: 5 };
  const highlightIndices = [];
  for (let c = 0; c < cases.length; c++) {
    const cs = cases[c];
    const i = N - 1 - c;
    // Slight deterministic sub-bin jitter within the 5-deg l / 1-deg b privacy bin only if two cases share exact bin
    const l = cs.gal_l5 + (c === 6 ? -0.9 : c === 5 ? 0.9 : 0);
    const b = cs.gal_b1;
    const d = cs.distLy || 24000;
    lDeg[i] = l; bDeg[i] = b; distLy[i] = d;
    const p = galToGalaxyUnits(l, b, d);
    posX[i] = p[0]; posY[i] = p[1]; posZ[i] = p[2];
    gMag[i] = cs.g_mag ?? 14.5;
    bpRp[i] = cs.bp_rp ?? 1.0;
    cls[i] = classMap[cs.class] ?? 3;
    known[i] = cs.known ? 1 : 0;
    flags[i] = 8 | (cs.inTiefCore ? 1 : 0) | (cs.inTiefStay ? 2 : 0) | (cs.stageType === 'exoplanet-transit' ? 16 : 0) | (cs.stageType === 'artefact-epsl' ? 32 : 0);
    uncertain[i] = cs.distUncertain ? 1 : 0;
    highlightIndices.push({ index: i, caseObj: cs, x: p[0], y: p[1], z: p[2] });
  }

  return {
    mode: 'preview',
    count: N,
    posX, posY, posZ, lDeg, bDeg, distLy, bpRp, gMag, cls, known, flags, uncertain,
    highlightIndices,
    pickableIndices: [...highlightIndices]
  };
}

// Parse binary catalog produced by scripts/import-catalog.mjs
function parseBinaryCatalog(buf, meta, cases, shortlist = []) {
  const N = meta.count;
  const view = new DataView(buf);
  let off = 0;
  const posX = new Float64Array(N);
  const posY = new Float64Array(N);
  const posZ = new Float64Array(N);
  const bpRp = new Float32Array(N);
  const gMag = new Float32Array(N);
  const cls = new Uint8Array(N);
  const known = new Uint8Array(N);
  const flags = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    const l = view.getFloat32(off, true);
    const b = view.getFloat32(off + 4, true);
    const d = view.getFloat32(off + 8, true);
    gMag[i] = view.getFloat32(off + 12, true);
    bpRp[i] = view.getFloat32(off + 16, true);
    cls[i] = view.getUint8(off + 20);
    known[i] = view.getUint8(off + 21);
    flags[i] = view.getUint16(off + 22, true);
    const p = galToGalaxyUnits(l, b, d);
    posX[i] = p[0]; posY[i] = p[1]; posZ[i] = p[2];
    off += 32;
  }
  const highlightIndices = [];
  const pickableIndices = [];
  const byId = new Map((meta.highlights || []).map(h => [h.id, h]));
  for (const cs of cases) {
    const h = byId.get(cs.id);
    if (h && h.index >= 0 && h.index < N) {
      const i = h.index;
      flags[i] |= 8 | (cs.inShortlist ? 64 : 0);
      const entry = { index: i, caseObj: { ...cs, ...h }, x: posX[i], y: posY[i], z: posZ[i], isShowcase: true };
      highlightIndices.push(entry);
      pickableIndices.push(entry);
    } else {
      const d = cs.distLy || 24000;
      const p = galToGalaxyUnits(cs.coordsExact ? cs.gal_l : cs.gal_l5, cs.coordsExact ? cs.gal_b : cs.gal_b1, d);
      const entry = { index: -1, caseObj: cs, x: p[0], y: p[1], z: p[2], isShowcase: true };
      highlightIndices.push(entry);
      pickableIndices.push(entry);
    }
  }
  const slIdxBySid = new Map((meta.shortlistIndices || []).map(s => [s.sid, s.index]));
  for (const s of shortlist) {
    const i = slIdxBySid.get(s.source_id);
    if (i != null && i >= 0 && i < N) {
      flags[i] |= 64;
      pickableIndices.push({ index: i, caseObj: s, x: posX[i], y: posY[i], z: posZ[i], isShowcase: false });
    } else {
      const p = galToGalaxyUnits(s.gal_l, s.gal_b, s.distLy || 24000);
      pickableIndices.push({ index: -1, caseObj: s, x: p[0], y: p[1], z: p[2], isShowcase: false });
    }
  }
  return { mode: meta.mode || 'release', count: N, posX, posY, posZ, bpRp, gMag, cls, known, flags, highlightIndices, pickableIndices };
}

// Build ESA-Gaia-inspired 3D full-sky spherical dome of 1,788 adaptive all-sky HEALPix sky regions
// (levels 2 to 6, 12/12 = 100% sky coverage around the entire Milky Way),
// swept by Gaia's real 106.5-deg twin-FoV beams spinning inside a precessing 45-deg tilted
// scanning plane, radiating straight out from Sol (SOLAR_X, SOLAR_Y, SOLAR_Z) onto the dome
// interior, plus 20 delicate parallel cloud-shard worker tracers across both hemispheres.
function buildSkyTileMosaic(sphereR = 1.18) {
  const N = 1788;                            // 1,788 adaptive all-sky HEALPix sky regions (levels 2 to 6)
  const SERVERS = STATS.cloudShardsParallel || 20; // 20 parallel cloud shards
  const BASIC_ANGLE = 106.5 * DEG2RAD;       // Gaia's real twin-telescope separation (106.5 deg)
  const SPIN_TILT = 45.0 * DEG2RAD;          // Gaia's real spin-axis tilt to the Sun (45 deg)
  const group = new T.Group();
  group.name = 'Sky tile mosaic (1,788 adaptive all-sky HEALPix sky regions)';

  const solVec = new T.Vector3(SOLAR_X, SOLAR_Y, SOLAR_Z);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const rnd = random(106545);
  const cells = [];

  for (let i = 0; i < N; i++) {
    const ny = 1 - (2 * (i + 0.5)) / N;
    const rr = Math.sqrt(Math.max(0, 1 - ny * ny));
    const phi = i * golden;
    const nx = Math.cos(phi) * rr;
    const nz = Math.sin(phi) * rr;
    const x = nx * sphereR;
    const y = ny * sphereR;
    const z = nz * sphereR;
    const angWrap = ((Math.atan2(nz, -nx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
    // Interlocking helical full-sky scan order sweeping symmetrically from the galactic belt over both poles
    const absLat = Math.abs(ny);
    const helix = (angWrap + absLat * 1.45) % 1;
    const order = clamp(absLat * 0.68 + helix * 0.22 + (rnd() - 0.5) * 0.08 + 0.04, 0, 1);
    const server = Math.min(SERVERS - 1, Math.floor(angWrap * SERVERS));
    // Direction vector from Sol to this dome tile (for exact 106.5-deg twin-FoV beam illumination)
    const sx = x - SOLAR_X, sy = y - SOLAR_Y, sz = z - SOLAR_Z;
    const sl = Math.hypot(sx, sy, sz) || 1;
    cells.push({
      x, y, z, nx, ny, nz,
      dx: sx / sl, dy: sy / sl, dz: sz / sl,
      order, server, seed: rnd()
    });
  }

  // Group into 20 shard buckets sorted along their helical scan order across north & south hemispheres
  const serverBuckets = Array.from({ length: SERVERS }, () => []);
  for (let i = 0; i < N; i++) serverBuckets[cells[i].server].push(i);
  for (let s = 0; s < SERVERS; s++) serverBuckets[s].sort((a, b) => cells[a].order - cells[b].order);

  // Equal-area hexagon circumradius matching 4*pi*R^2 / 1788 with crisp hairline seam
  const tileR = sphereR * 0.0526;
  const geo = new T.CircleGeometry(tileR, 6);
  const centers = new Float32Array(N * 3);
  const orderAttr = new Float32Array(N);
  const seedAttr = new Float32Array(N);
  const dirAttr = new Float32Array(N * 3);
  const normAttr = new Float32Array(N * 3);

  const mat = new T.ShaderMaterial({
    name: 'Gaia 3D full-sky tile dome',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0 },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uBeam1: { value: new T.Vector3(1, 0, 0) },
      uBeam2: { value: new T.Vector3(0, 0, 1) },
      uSpinAxis: { value: new T.Vector3(0, 1, 0) }
    },
    vertexShader: `
      attribute float aOrder;
      attribute float aSeed;
      attribute vec3 aSolDir;
      attribute vec3 aSphNorm;
      varying vec2 vUv;
      varying float vOrder;
      varying float vSeed;
      varying vec3 vSolDir;
      varying vec3 vSphNorm;
      varying vec3 vWorldP;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vOrder = aOrder;
        vSeed = aSeed;
        vSolDir = aSolDir;
        vSphNorm = aSphNorm;
        vec4 wp = instanceMatrix * vec4(position, 1.0);
        vWorldP = (modelMatrix * wp).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uProgress;
      uniform float uTime;
      uniform vec3 uBeam1;
      uniform vec3 uBeam2;
      uniform vec3 uSpinAxis;
      varying vec2 vUv;
      varying float vOrder;
      varying float vSeed;
      varying vec3 vSolDir;
      varying vec3 vSphNorm;
      varying vec3 vWorldP;

      float hexDist(vec2 p) {
        p = abs(p);
        return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
      }

      void main() {
        if (uOpacity <= 0.001) discard;
        float hd = hexDist(vUv);
        if (hd > 0.87) discard;
        // Razor-thin hairline hex border with soft glass cell fill
        float edge = smoothstep(0.75, 0.86, hd);
        float inner = 1.0 - smoothstep(0.0, 0.84, hd);

        // Fresnel transparency: center facing camera stays airy so the Milky Way shines through,
        // while curved dome edges glow crisply so the 3D sphere reads unmistakably!
        vec3 toCam = normalize(cameraPosition - vWorldP);
        vec3 sn = normalize(vSphNorm);
        float ndvRaw = dot(sn, toCam);
        float ndv = abs(ndvRaw);
        float rim = mix(0.20, 1.00, pow(1.0 - ndv, 1.18));
        float rimActive = mix(0.62, 1.00, pow(1.0 - ndv, 0.90));
        float hemi = mix(0.62, 1.00, smoothstep(-0.25, 0.25, ndvRaw));

        float front = clamp(uProgress * 1.14, 0.0, 1.14);
        float delta = front - vOrder;
        float done = smoothstep(-0.02, 0.055, delta);
        float waveOffset = delta * 16.0;
        float waveHit = exp(-waveOffset * waveOffset) * (1.0 - smoothstep(1.00, 1.12, front));
        float pending = 1.0 - done;

        // Exact 3D twin-FoV (106.5 deg) beam footprint & trailing great-circle scan ribbon
        vec3 sd = normalize(vSolDir);
        float c1 = max(0.0, dot(sd, normalize(uBeam1)));
        float c2 = max(0.0, dot(sd, normalize(uBeam2)));
        float spot = pow(c1, 56.0) + pow(c2, 56.0);
        // Active precessing scan-plane great circle where Gaia sweeps this rotation
        float planeDist = abs(dot(sd, normalize(uSpinAxis)));
        float bandOffset = planeDist * 14.0;
        float band = exp(-bandOffset * bandOffset);
        // Soft directional trail behind beam1 & beam2 inside the scan plane
        vec3 t1 = normalize(cross(uSpinAxis, uBeam1));
        vec3 t2 = normalize(cross(uSpinAxis, uBeam2));
        float trailOffset = planeDist * 12.0;
        float trailWeight = exp(-trailOffset * trailOffset);
        float tr1 = trailWeight * smoothstep(0.20, 0.98, c1) * (0.45 + 0.55 * smoothstep(-0.15, 0.35, -dot(sd, t1)));
        float tr2 = trailWeight * smoothstep(0.20, 0.98, c2) * (0.45 + 0.55 * smoothstep(-0.15, 0.35, -dot(sd, t2)));
        float sweepOn = smoothstep(0.0, 0.06, uProgress) * (1.0 - smoothstep(0.92, 1.04, uProgress));
        float revisit = (spot * 1.35 + (tr1 + tr2) * 0.72 + band * 0.16) * sweepOn;

        float shimmer = 0.80 + 0.20 * sin(uTime * 2.1 + vSeed * 31.4);

        vec3 colPending = vec3(0.24, 0.44, 0.72);
        vec3 colDone    = vec3(0.94, 0.78, 0.46);
        vec3 colSweep   = vec3(0.42, 0.86, 1.00);
        vec3 colFlash   = vec3(0.94, 0.99, 1.00);

        vec3 col = colPending * pending * (edge * 0.24 + inner * 0.008) * rim * hemi
                 + colDone * done * (edge * 0.46 + inner * 0.026) * shimmer * rim * hemi
                 + colSweep * revisit * (edge * 1.15 + inner * 0.28) * rimActive
                 + colFlash * (waveHit + spot * 0.85 * sweepOn) * (edge * 1.55 + inner * 0.48) * rimActive;

        float a = (pending * (edge * 0.22 + inner * 0.008) * rim * hemi
                 + done * (edge * 0.42 + inner * 0.028) * rim * hemi
                 + revisit * (edge * 0.82 + inner * 0.24) * rimActive
                 + (waveHit + spot * 0.75 * sweepOn) * (edge * 0.95 + inner * 0.42) * rimActive) * uOpacity;
        if (a <= 0.002) discard;
        gl_FragColor = vec4(col * uOpacity, clamp(a, 0.0, 0.95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });

  const mesh = new T.InstancedMesh(geo, mat, N);
  mesh.name = 'Sky tile 3D dome hex mesh (1,728 tiles)';
  mesh.frustumCulled = false;

  const dummy = new T.Object3D();
  const baseNormal = new T.Vector3(0, 0, 1);
  const surfNormal = new T.Vector3();

  for (let i = 0; i < N; i++) {
    const c = cells[i];
    centers[i * 3] = c.x;
    centers[i * 3 + 1] = c.y;
    centers[i * 3 + 2] = c.z;
    surfNormal.set(c.nx, c.ny, c.nz);
    dummy.position.set(c.x, c.y, c.z);
    dummy.quaternion.setFromUnitVectors(baseNormal, surfNormal);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    orderAttr[i] = c.order;
    seedAttr[i] = c.seed;
    dirAttr[i * 3] = c.dx; dirAttr[i * 3 + 1] = c.dy; dirAttr[i * 3 + 2] = c.dz;
    normAttr[i * 3] = c.nx; normAttr[i * 3 + 1] = c.ny; normAttr[i * 3 + 2] = c.nz;
  }
  mesh.instanceMatrix.needsUpdate = true;
  geo.setAttribute('aOrder', new T.InstancedBufferAttribute(orderAttr, 1));
  geo.setAttribute('aSeed', new T.InstancedBufferAttribute(seedAttr, 1));
  geo.setAttribute('aSolDir', new T.InstancedBufferAttribute(dirAttr, 3));
  geo.setAttribute('aSphNorm', new T.InstancedBufferAttribute(normAttr, 3));
  group.add(mesh);

  // Delicate celestial coordinate meridian & equator wireframe framing the 3D sphere
  const wirePts = [];
  const wSegs = 128;
  for (const bDeg of [-45, 0, 45]) {
    const b = bDeg * DEG2RAD;
    const rr = Math.cos(b) * (sphereR + 0.005);
    const yy = Math.sin(b) * (sphereR + 0.005);
    for (let i = 0; i < wSegs; i++) {
      const a0 = (i / wSegs) * Math.PI * 2;
      const a1 = ((i + 1) / wSegs) * Math.PI * 2;
      wirePts.push(Math.cos(a0) * rr, yy, Math.sin(a0) * rr, Math.cos(a1) * rr, yy, Math.sin(a1) * rr);
    }
  }
  for (let m = 0; m < 6; m++) {
    const lon = (m / 6) * Math.PI;
    const cl = Math.cos(lon), sl = Math.sin(lon);
    for (let i = 0; i < wSegs; i++) {
      const a0 = (i / wSegs) * Math.PI * 2;
      const a1 = ((i + 1) / wSegs) * Math.PI * 2;
      const R = sphereR + 0.005;
      wirePts.push(Math.cos(a0) * cl * R, Math.sin(a0) * R, Math.cos(a0) * sl * R, Math.cos(a1) * cl * R, Math.sin(a1) * R, Math.cos(a1) * sl * R);
    }
  }
  const wireGeo = new T.BufferGeometry();
  wireGeo.setAttribute('position', new T.Float32BufferAttribute(wirePts, 3));
  const wireMat = new T.LineBasicMaterial({
    color: 0x7cb8e8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const wireLines = new T.LineSegments(wireGeo, wireMat);
  wireLines.frustumCulled = false;
  group.add(wireLines);

  // Subtle warped Milky Way footprint perimeter ring inside the 3D dome
  const rimPts = [];
  const rimSegs = 144;
  for (let i = 0; i <= rimSegs; i++) {
    const a = (i / rimSegs) * Math.PI * 2;
    const rx = Math.cos(a) * 1.02;
    const rz = Math.sin(a) * 1.02;
    rimPts.push(rx, warpHeight(rx, rz) + 0.006, rz);
  }
  const rimGeo = new T.BufferGeometry();
  rimGeo.setAttribute('position', new T.Float32BufferAttribute(rimPts, 3));
  const rimMat = new T.LineBasicMaterial({
    color: 0xe8c47a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const rimLine = new T.Line(rimGeo, rimMat);
  rimLine.frustumCulled = false;
  group.add(rimLine);

  // 2 luminous 3D twin-FoV trailing fan ribbons slicing from Sol out to the 3D dome interior
  const FAN_SEGS = 28;
  const makeBeamFan = (name) => {
    const pos = new Float32Array((FAN_SEGS + 2) * 3);
    const uv = new Float32Array((FAN_SEGS + 2) * 2); // x=trailU (0=head, 1=tail), y=radV (0=Sol, 1=dome)
    const idx = [];
    for (let i = 0; i < FAN_SEGS; i++) idx.push(0, i + 1, i + 2);
    uv[0] = 0; uv[1] = 0;
    for (let i = 0; i <= FAN_SEGS; i++) {
      uv[(i + 1) * 2] = i / FAN_SEGS;
      uv[(i + 1) * 2 + 1] = 1;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new T.ShaderMaterial({
      name,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          if (uOpacity <= 0.002) discard;
          float trail = exp(-vUv.x * 4.2);
          float leadOffset = vUv.x * 26.0;
          float lead = exp(-leadOffset * leadOffset);
          float rad = smoothstep(0.0, 0.06, vUv.y) * mix(1.0, 0.55, vUv.y);
          float rimOffset = (1.0 - vUv.y) * 16.0;
          float rimGlow = exp(-rimOffset * rimOffset) * 0.65;
          vec3 col = vec3(0.38, 0.84, 1.0) * (trail * 0.24 + rimGlow * trail) + vec3(0.92, 0.98, 1.0) * lead * 0.72;
          float a = (trail * 0.19 + lead * 0.52 + rimGlow * trail * 0.45) * rad * uOpacity;
          if (a <= 0.002) discard;
          gl_FragColor = vec4(col * rad * uOpacity, clamp(a, 0.0, 0.68));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    const fan = new T.Mesh(g, m);
    fan.frustumCulled = false;
    fan.renderOrder = 3;
    group.add(fan);
    return { fan, g, m, pos };
  };
  const fan1 = makeBeamFan('Gaia FoV-1 3D scan ribbon');
  const fan2 = makeBeamFan('Gaia FoV-2 3D scan ribbon');

  // 2 blazing aperture hit flares where the 106.5-deg beams pierce the 3D dome wall + 2 core ray lines
  const corePos = new Float32Array(2 * 2 * 3);
  const coreGeo = new T.BufferGeometry();
  coreGeo.setAttribute('position', new T.BufferAttribute(corePos, 3));
  const coreMat = new T.LineBasicMaterial({
    color: 0xdcf6ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const coreLines = new T.LineSegments(coreGeo, coreMat);
  coreLines.frustumCulled = false;
  group.add(coreLines);

  const flarePos = new Float32Array(2 * 3);
  const flareGeo = new T.BufferGeometry();
  flareGeo.setAttribute('position', new T.BufferAttribute(flarePos, 3));
  const flareMat = new T.ShaderMaterial({
    name: 'Gaia twin-FoV dome hit flares',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uOpacity: { value: 0 }, uH: { value: 914 } },
    vertexShader: `
      uniform float uH;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(0.055 * uH / max(0.08, -mv.z), 10.0, 32.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.2);
        float core = exp(-r2 * 18.0);
        vec3 col = vec3(0.55, 0.90, 1.0) * g + vec3(1.0) * core * 1.4;
        gl_FragColor = vec4(col * uOpacity, clamp((g * 0.75 + core) * uOpacity, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const flares = new T.Points(flareGeo, flareMat);
  flares.frustumCulled = false;
  flares.renderOrder = 4;
  group.add(flares);

  // Active great-circle scanning band tracing the full 360-deg plane of the two beams
  const bandSegs = 160;
  const bandPos = new Float32Array((bandSegs + 1) * 3);
  const bandGeo = new T.BufferGeometry();
  bandGeo.setAttribute('position', new T.BufferAttribute(bandPos, 3));
  const bandMat = new T.LineBasicMaterial({
    color: 0x86d8ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const bandLine = new T.Line(bandGeo, bandMat);
  bandLine.frustumCulled = false;
  group.add(bandLine);

  // 20 delicate parallel cloud-shard worker tracer rays + tip nodes spanning both hemispheres
  const beamPos = new Float32Array(SERVERS * 2 * 3);
  const beamCol = new Float32Array(SERVERS * 2 * 3);
  const beamGeo = new T.BufferGeometry();
  beamGeo.setAttribute('position', new T.BufferAttribute(beamPos, 3));
  beamGeo.setAttribute('color', new T.BufferAttribute(beamCol, 3));
  const beamMat = new T.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const beams = new T.LineSegments(beamGeo, beamMat);
  beams.name = '20-shard parallel cloud-VM 3D dome tracers';
  beams.frustumCulled = false;
  group.add(beams);

  const tipPos = new Float32Array(SERVERS * 3);
  const tipGeo = new T.BufferGeometry();
  tipGeo.setAttribute('position', new T.BufferAttribute(tipPos, 3));
  const tipMat = new T.ShaderMaterial({
    name: '20-shard beam tips',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uOpacity: { value: 0 }, uH: { value: 914 } },
    vertexShader: `
      uniform float uH;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(0.016 * uH / max(0.05, -mv.z), 3.0, 11.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.2);
        gl_FragColor = vec4(vec3(0.84, 0.96, 1.0) * g * 1.4, g * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const tips = new T.Points(tipGeo, tipMat);
  tips.frustumCulled = false;
  group.add(tips);

  const _spin = new T.Vector3();
  const _u = new T.Vector3();
  const _v = new T.Vector3();
  const _ref = new T.Vector3(0, 1, 0);
  const _b1 = new T.Vector3();
  const _b2 = new T.Vector3();
  const _ray = new T.Vector3();

  // Exact ray-sphere intersection from Sol inside sphereR -> outward hit point (x, y, z)
  const hitDome = (dx, dy, dz, out, off) => {
    const b = SOLAR_X * dx + SOLAR_Y * dy + SOLAR_Z * dz;
    const c = SOLAR_X * SOLAR_X + SOLAR_Y * SOLAR_Y + SOLAR_Z * SOLAR_Z - sphereR * sphereR;
    const t = -b + Math.sqrt(Math.max(0, b * b - c));
    out[off] = SOLAR_X + dx * t;
    out[off + 1] = SOLAR_Y + dy * t;
    out[off + 2] = SOLAR_Z + dz * t;
  };

  return {
    group,
    tileCount: N,
    update(opacity, progress, time, viewH) {
      group.visible = opacity > 0.002;
      if (!group.visible) return;

      // Precessing 45-deg Gaia spin axis + twin 106.5-deg spinning telescope beams in 3D
      const prec = time * 0.14 + progress * Math.PI * 1.85;
      _spin.set(Math.sin(SPIN_TILT) * Math.cos(prec), Math.cos(SPIN_TILT), Math.sin(SPIN_TILT) * Math.sin(prec)).normalize();
      _u.crossVectors(_ref, _spin);
      if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
      else _u.normalize();
      _v.crossVectors(_spin, _u).normalize();

      const theta = progress * Math.PI * 8.4 + time * 0.72;
      _b1.copy(_u).multiplyScalar(Math.cos(theta)).addScaledVector(_v, Math.sin(theta)).normalize();
      _b2.copy(_u).multiplyScalar(Math.cos(theta + BASIC_ANGLE)).addScaledVector(_v, Math.sin(theta + BASIC_ANGLE)).normalize();

      mat.uniforms.uOpacity.value = opacity;
      mat.uniforms.uProgress.value = progress;
      mat.uniforms.uTime.value = time;
      mat.uniforms.uBeam1.value.copy(_b1);
      mat.uniforms.uBeam2.value.copy(_b2);
      mat.uniforms.uSpinAxis.value.copy(_spin);

      wireMat.opacity = opacity * 0.10;
      wireLines.visible = wireMat.opacity > 0.002;
      rimMat.opacity = opacity * 0.24;
      rimLine.visible = rimMat.opacity > 0.002;

      const sweepAlpha = opacity * smooth(0.0, 0.06, progress) * (1 - smooth(0.92, 1.04, progress));
      fan1.m.uniforms.uOpacity.value = sweepAlpha * 0.92;
      fan2.m.uniforms.uOpacity.value = sweepAlpha * 0.92;
      coreMat.opacity = sweepAlpha * 0.78;
      flareMat.uniforms.uOpacity.value = sweepAlpha * 1.0;
      flareMat.uniforms.uH.value = viewH;
      bandMat.opacity = sweepAlpha * 0.28;
      fan1.fan.visible = fan2.fan.visible = coreLines.visible = flares.visible = bandLine.visible = sweepAlpha > 0.003;

      if (sweepAlpha > 0.003) {
        const trailArc = 0.78; // ~45 deg luminous trailing scan wedge
        const fillFan = (f, headAng) => {
          f.pos[0] = SOLAR_X; f.pos[1] = SOLAR_Y; f.pos[2] = SOLAR_Z;
          for (let i = 0; i <= FAN_SEGS; i++) {
            const a = headAng - (i / FAN_SEGS) * trailArc;
            _ray.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_v, Math.sin(a));
            hitDome(_ray.x, _ray.y, _ray.z, f.pos, (i + 1) * 3);
          }
          f.g.attributes.position.needsUpdate = true;
        };
        fillFan(fan1, theta);
        fillFan(fan2, theta + BASIC_ANGLE);

        corePos[0] = SOLAR_X; corePos[1] = SOLAR_Y; corePos[2] = SOLAR_Z;
        hitDome(_b1.x, _b1.y, _b1.z, corePos, 3);
        corePos[6] = SOLAR_X; corePos[7] = SOLAR_Y; corePos[8] = SOLAR_Z;
        hitDome(_b2.x, _b2.y, _b2.z, corePos, 9);
        coreGeo.attributes.position.needsUpdate = true;

        flarePos[0] = corePos[3]; flarePos[1] = corePos[4]; flarePos[2] = corePos[5];
        flarePos[3] = corePos[9]; flarePos[4] = corePos[10]; flarePos[5] = corePos[11];
        flareGeo.attributes.position.needsUpdate = true;

        for (let i = 0; i <= bandSegs; i++) {
          const a = (i / bandSegs) * Math.PI * 2;
          _ray.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_v, Math.sin(a));
          hitDome(_ray.x, _ray.y, _ray.z, bandPos, i * 3);
        }
        bandGeo.attributes.position.needsUpdate = true;
      }

      beamMat.opacity = sweepAlpha * 0.22;
      tipMat.uniforms.uOpacity.value = sweepAlpha * 0.90;
      tipMat.uniforms.uH.value = viewH;
      beams.visible = tips.visible = sweepAlpha > 0.005;

      if (beams.visible) {
        const bp = beamGeo.attributes.position.array;
        const bc = beamGeo.attributes.color.array;
        const tp = tipGeo.attributes.position.array;
        for (let s = 0; s < SERVERS; s++) {
          const bucket = serverBuckets[s];
          if (!bucket.length) continue;
          const localP = clamp(progress * 1.12 - ((s * 0.37) % 1) * 0.09, 0, 1);
          const fIdx = localP * (bucket.length - 1);
          const i0 = Math.floor(fIdx);
          const i1 = Math.min(bucket.length - 1, i0 + 1);
          const w = fIdx - i0;
          const k0 = bucket[i0] * 3, k1 = bucket[i1] * 3;
          const tx = centers[k0] + (centers[k1] - centers[k0]) * w;
          const ty = centers[k0 + 1] + (centers[k1 + 1] - centers[k0 + 1]) * w;
          const tz = centers[k0 + 2] + (centers[k1 + 2] - centers[k0 + 2]) * w;
          const o = s * 6;
          const tail = 0.62;
          bp[o] = SOLAR_X + (tx - SOLAR_X) * tail;
          bp[o + 1] = SOLAR_Y + (ty - SOLAR_Y) * tail;
          bp[o + 2] = SOLAR_Z + (tz - SOLAR_Z) * tail;
          bp[o + 3] = tx; bp[o + 4] = ty; bp[o + 5] = tz;
          bc[o] = 0.20; bc[o + 1] = 0.44; bc[o + 2] = 0.68;
          bc[o + 3] = 0.80; bc[o + 4] = 0.96; bc[o + 5] = 1.00;
          tp[s * 3] = tx; tp[s * 3 + 1] = ty; tp[s * 3 + 2] = tz;
        }
        beamGeo.attributes.position.needsUpdate = true;
        beamGeo.attributes.color.needsUpdate = true;
        tipGeo.attributes.position.needsUpdate = true;
      }
      void solVec;
    },
    dispose() {
      geo.dispose(); mat.dispose();
      wireGeo.dispose(); wireMat.dispose();
      rimGeo.dispose(); rimMat.dispose();
      fan1.g.dispose(); fan1.m.dispose();
      fan2.g.dispose(); fan2.m.dispose();
      coreGeo.dispose(); coreMat.dispose();
      flareGeo.dispose(); flareMat.dispose();
      bandGeo.dispose(); bandMat.dispose();
      beamGeo.dispose(); beamMat.dispose();
      tipGeo.dispose(); tipMat.dispose();
    }
  };
}

// Build explicit ESA-Gaia-style 3D Milky Way warp visualization reusing warpHeight(x, z):
// flat y=0 galactic midplane reference, cyan (+Y North) / amber (-Y South) warped contour
// surface + ribs, and vertical displacement needles + tip dots for instant edge-on clarity.
function buildWarpOverlay(discRadius = 1.04) {
  const group = new T.Group();
  group.name = 'Milky Way Gaia S-warp overlay';
  const geos = [];
  const mats = [];

  const warpColor = (y) => {
    const t = clamp(y / 0.115, -1, 1);
    if (t >= 0) {
      return [lerp(0.88, 0.34, t), lerp(0.90, 0.80, t), lerp(0.92, 1.00, t)];
    }
    const u = -t;
    return [lerp(0.88, 1.00, u), lerp(0.86, 0.54, u), lerp(0.82, 0.28, u)];
  };

  // 1. Flat y=0 reference midplane rings + outer crosshair
  const flatPts = [];
  const flatSegs = 128;
  for (const r of [0.30, 0.55, 0.80, discRadius]) {
    for (let i = 0; i < flatSegs; i++) {
      if (r === discRadius && i % 2 === 1) continue; // crisp dashed outer baseline
      const a0 = (i / flatSegs) * Math.PI * 2;
      const a1 = ((i + 1) / flatSegs) * Math.PI * 2;
      flatPts.push(Math.cos(a0) * r, 0, Math.sin(a0) * r, Math.cos(a1) * r, 0, Math.sin(a1) * r);
    }
  }
  flatPts.push(-discRadius, 0, 0, discRadius, 0, 0, 0, 0, -discRadius, 0, 0, discRadius);
  const flatGeo = new T.BufferGeometry();
  flatGeo.setAttribute('position', new T.Float32BufferAttribute(flatPts, 3));
  const flatMat = new T.LineBasicMaterial({
    color: 0xd8dce4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  group.add(new T.LineSegments(flatGeo, flatMat));
  geos.push(flatGeo); mats.push(flatMat);

  // 2. Translucent elevation-tinted warped polar ribbon surface
  const rSteps = 32;
  const aSteps = 120;
  const sPos = new Float32Array((rSteps + 1) * (aSteps + 1) * 3);
  const sElev = new Float32Array((rSteps + 1) * (aSteps + 1));
  const sRad = new Float32Array((rSteps + 1) * (aSteps + 1));
  const sIdx = [];
  for (let ir = 0; ir <= rSteps; ir++) {
    const r = lerp(0.22, discRadius, ir / rSteps);
    for (let ia = 0; ia <= aSteps; ia++) {
      const a = (ia / aSteps) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = warpHeight(x, z);
      const vi = ir * (aSteps + 1) + ia;
      sPos[vi * 3] = x; sPos[vi * 3 + 1] = y; sPos[vi * 3 + 2] = z;
      sElev[vi] = y;
      sRad[vi] = r;
    }
  }
  for (let ir = 0; ir < rSteps; ir++) {
    for (let ia = 0; ia < aSteps; ia++) {
      const a = ir * (aSteps + 1) + ia;
      const b = a + 1;
      const c = a + (aSteps + 1);
      const d = c + 1;
      sIdx.push(a, c, b, b, c, d);
    }
  }
  const surfGeo = new T.BufferGeometry();
  surfGeo.setAttribute('position', new T.BufferAttribute(sPos, 3));
  surfGeo.setAttribute('aElev', new T.BufferAttribute(sElev, 1));
  surfGeo.setAttribute('aRad', new T.BufferAttribute(sRad, 1));
  surfGeo.setIndex(sIdx);
  const surfMat = new T.ShaderMaterial({
    name: 'Milky Way warp elevation surface',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `
      attribute float aElev;
      attribute float aRad;
      varying float vElev;
      varying float vRad;
      void main() {
        vElev = aElev;
        vRad = aRad;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uTime;
      varying float vElev;
      varying float vRad;
      void main() {
        float mag = clamp(abs(vElev) / 0.11, 0.0, 1.0);
        if (mag < 0.015 || uOpacity <= 0.002) discard;
        vec3 colUp = vec3(0.32, 0.80, 1.00);
        vec3 colDn = vec3(1.00, 0.52, 0.26);
        vec3 col = vElev >= 0.0 ? colUp : colDn;
        float wave = 0.75 + 0.25 * sin(vRad * 26.0 - uTime * 1.4);
        float contourOffset = fract(abs(vElev) * 42.0) - 0.5;
        float contour = exp(-contourOffset * contourOffset * 60.0) * 0.35;
        float rimFade = smoothstep(0.24, 0.38, vRad) * smoothstep(-1.06, -0.94, -vRad);
        float a = (pow(mag, 0.85) * 0.22 * wave + contour * mag) * rimFade * uOpacity;
        gl_FragColor = vec4(col * a, clamp(a, 0.0, 0.44));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const surfMesh = new T.Mesh(surfGeo, surfMat);
  surfMesh.frustumCulled = false;
  surfMesh.renderOrder = 3;
  group.add(surfMesh);
  geos.push(surfGeo); mats.push(surfMat);

  // 3. Warped concentric contour rings + 24 radial warped meridian ribs
  const ribPts = [];
  const ribCols = [];
  const pushRib = (x0, z0, x1, z1, gain = 1) => {
    const y0 = warpHeight(x0, z0);
    const y1 = warpHeight(x1, z1);
    const c0 = warpColor(y0);
    const c1 = warpColor(y1);
    ribPts.push(x0, y0, z0, x1, y1, z1);
    ribCols.push(c0[0] * gain, c0[1] * gain, c0[2] * gain, c1[0] * gain, c1[1] * gain, c1[2] * gain);
  };
  for (const r of [0.32, 0.48, 0.64, 0.80, 0.94, discRadius]) {
    const segs = 144;
    const g = r === discRadius ? 1.0 : 0.72;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      pushRib(Math.cos(a0) * r, Math.sin(a0) * r, Math.cos(a1) * r, Math.sin(a1) * r, g);
    }
  }
  const nSpokes = 24;
  for (let m = 0; m < nSpokes; m++) {
    const a = (m / nSpokes) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const r0 = lerp(0.24, discRadius, i / steps);
      const r1 = lerp(0.24, discRadius, (i + 1) / steps);
      pushRib(ca * r0, sa * r0, ca * r1, sa * r1, m % 3 === 0 ? 0.82 : 0.46);
    }
  }
  const ribGeo = new T.BufferGeometry();
  ribGeo.setAttribute('position', new T.Float32BufferAttribute(ribPts, 3));
  ribGeo.setAttribute('color', new T.Float32BufferAttribute(ribCols, 3));
  const ribMat = new T.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  group.add(new T.LineSegments(ribGeo, ribMat));
  geos.push(ribGeo); mats.push(ribMat);

  // 4. Vertical displacement needles from flat y=0 midplane to y=warpHeight(x, z) + glowing tips
  const ndPts = [];
  const ndCols = [];
  const tipPts = [];
  const tipCols = [];
  for (const [r, count] of [[0.52, 20], [0.74, 28], [0.94, 36]]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = warpHeight(x, z);
      if (Math.abs(y) < 0.008) continue;
      const c = warpColor(y);
      ndPts.push(x, 0, z, x, y, z);
      ndCols.push(0.52, 0.56, 0.62, c[0], c[1], c[2]);
      tipPts.push(x, y, z);
      tipCols.push(c[0], c[1], c[2]);
    }
  }
  const ndGeo = new T.BufferGeometry();
  ndGeo.setAttribute('position', new T.Float32BufferAttribute(ndPts, 3));
  ndGeo.setAttribute('color', new T.Float32BufferAttribute(ndCols, 3));
  const ndMat = new T.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  group.add(new T.LineSegments(ndGeo, ndMat));
  geos.push(ndGeo); mats.push(ndMat);

  const tipGeo = new T.BufferGeometry();
  tipGeo.setAttribute('position', new T.Float32BufferAttribute(tipPts, 3));
  tipGeo.setAttribute('aCol', new T.Float32BufferAttribute(tipCols, 3));
  const tipMat = new T.ShaderMaterial({
    name: 'Warp needle tips',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uOpacity: { value: 0 }, uH: { value: 914 } },
    vertexShader: `
      attribute vec3 aCol;
      uniform float uH;
      varying vec3 vCol;
      void main() {
        vCol = aCol;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(0.014 * uH / max(0.08, -mv.z), 3.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vCol;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.0);
        gl_FragColor = vec4(vCol * g * 1.4, g * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const tipPtsMesh = new T.Points(tipGeo, tipMat);
  tipPtsMesh.frustumCulled = false;
  group.add(tipPtsMesh);
  geos.push(tipGeo); mats.push(tipMat);

  group.visible = false;
  return {
    group,
    update(opacity, time, viewH) {
      const op = clamp(opacity, 0, 1);
      group.visible = op > 0.002;
      if (!group.visible) return;
      flatMat.opacity = op * 0.24;
      surfMat.uniforms.uOpacity.value = op * 0.92;
      surfMat.uniforms.uTime.value = time;
      ribMat.opacity = op * 0.56;
      ndMat.opacity = op * 0.54;
      tipMat.uniforms.uOpacity.value = op * 0.90;
      tipMat.uniforms.uH.value = viewH || 914;
    },
    dispose() {
      geos.forEach(g => g.dispose());
      mats.forEach(m => m.dispose());
    }
  };
}

// Build subtle ESA-style galactocentric distance rings & Sun origin marker
function buildGalacticGrid() {
  const group = new T.Group();
  group.name = 'Galactic reference rings';
  const mat = new T.LineBasicMaterial({
    color: 0xe8e2d5,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const radii = [0.2, 0.4, 0.53, 0.6, 0.8, 1.0]; // 10, 20, 26.5 (Sun), 30, 40, 50 kly
  const geos = [];
  for (const r of radii) {
    const segs = 128;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new T.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    const g = new T.BufferGeometry().setFromPoints(pts);
    geos.push(g);
    const line = new T.Line(g, mat);
    group.add(line);
  }
  // Subtle radial galactic-longitude spokes from Sun
  const spokeMat = new T.LineBasicMaterial({
    color: 0x8ec8f6,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const spokePts = [];
  for (let l = 0; l < 360; l += 45) {
    const rad = l * DEG2RAD;
    spokePts.push(
      new T.Vector3(SOLAR_X, SOLAR_Y, SOLAR_Z),
      new T.Vector3(SOLAR_X - Math.cos(rad) * 0.55, SOLAR_Y, SOLAR_Z + Math.sin(rad) * 0.55)
    );
  }
  const spokeGeo = new T.BufferGeometry().setFromPoints(spokePts);
  geos.push(spokeGeo);
  group.add(new T.LineSegments(spokeGeo, spokeMat));

  // Subtle Sun-centered Gaia neighbourhood concentric rings (5, 10, 20 kly: where most of Gaia's ~2B stars lie)
  const gaiaRingMat = new T.LineBasicMaterial({
    color: 0xf4dca0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  for (const r of [0.10, 0.20, 0.40]) {
    const segs = 112;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new T.Vector3(SOLAR_X + Math.cos(a) * r, SOLAR_Y + 0.0005, SOLAR_Z + Math.sin(a) * r));
    }
    const g = new T.BufferGeometry().setFromPoints(pts);
    geos.push(g);
    group.add(new T.Line(g, gaiaRingMat));
  }

  // Crisp ESA-style double-ring golden-white Sun reticle + bright core dot
  const sunRingGeo = new T.RingGeometry(0.011, 0.0145, 48);
  sunRingGeo.rotateX(-Math.PI / 2);
  const sunRingMat = new T.MeshBasicMaterial({
    color: 0xffe8a6,
    transparent: true,
    opacity: 0,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  geos.push(sunRingGeo);
  const sunRing = new T.Mesh(sunRingGeo, sunRingMat);
  sunRing.position.set(SOLAR_X, SOLAR_Y + 0.001, SOLAR_Z);
  group.add(sunRing);

  const sunDotGeo = new T.BufferGeometry();
  sunDotGeo.setAttribute('position', new T.BufferAttribute(new Float32Array([SOLAR_X, SOLAR_Y + 0.0014, SOLAR_Z]), 3));
  const sunDotMat = new T.ShaderMaterial({
    name: 'Sun galactic beacon star',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uOpacity: { value: 0 }, uSize: { value: 26 } },
    vertexShader: `
      uniform float uSize;
      void main() {
        gl_PointSize = uSize;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = length(q);
        if (r > 1.0) discard;
        float core = exp(-r * r * 28.0);
        float inner = exp(-r * r * 7.5) * 0.68;
        float halo = exp(-r * 3.4) * 0.30;
        float spike = (exp(-abs(q.x) * 28.0) * exp(-abs(q.y) * 4.2) + exp(-abs(q.y) * 28.0) * exp(-abs(q.x) * 4.2)) * 0.22;
        vec3 col = vec3(1.0, 0.97, 0.88) * core + vec3(1.0, 0.84, 0.54) * (inner + spike) + vec3(0.95, 0.62, 0.24) * halo;
        float a = clamp((core + inner + halo + spike) * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  geos.push(sunDotGeo);
  const sunDot = new T.Points(sunDotGeo, sunDotMat);
  sunDot.frustumCulled = false;
  sunDot.renderOrder = 15;
  sunDot.visible = false;
  return {
    group, sunDot,
    update(opacity, camDistToSun, approach = 0, diameter = 0) {
      group.visible = opacity > 0.002;
      sunDot.visible = group.visible || approach > .002;
      sunDot.position.y = group.visible ? 0 : -.0014;
      if (!group.visible && sunDot.visible) {
        sunDotMat.uniforms.uOpacity.value = approach;
        sunDotMat.uniforms.uSize.value = Math.max(9, diameter);
      }
      if (!group.visible) return;
      mat.opacity = opacity * 0.068;
      spokeMat.opacity = opacity * 0.042;
      gaiaRingMat.opacity = opacity * 0.13 * smooth(4.5, 0.85, camDistToSun);
      const sunCloseFade = smooth(0.018, 0.15, camDistToSun);
      sunRingMat.opacity = opacity * 0.90 * sunCloseFade;
      sunDotMat.uniforms.uOpacity.value = opacity * 0.98 * (0.45 + 0.55 * sunCloseFade);
      sunDotMat.uniforms.uSize.value = clamp(18 + (1.0 - smooth(0.08, 1.8, camDistToSun)) * 22, 16, 40);
      const sc = clamp(camDistToSun * 0.92, 0.08, 2.0);
      sunRing.scale.setScalar(sc);
    },
    dispose() {
      geos.forEach(g => g.dispose());
      mat.dispose(); spokeMat.dispose(); gaiaRingMat.dispose(); sunRingMat.dispose(); sunDotMat.dispose();
    }
  };
}

// Build subtle faint curved arcs representing the MPCORB / ESA SPICE moving-object sweep in Act 4
function buildAsteroidSweep() {
  const group = new T.Group();
  group.name = 'MPCORB moving-object sweep arcs';
  const rnd = random(7731);
  const mat = new T.LineBasicMaterial({
    color: 0xd98a4e,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const geos = [];
  for (let i = 0; i < 20; i++) {
    const r = 0.06 + rnd() * 0.28;
    const tiltX = (rnd() - 0.5) * 0.9;
    const tiltZ = (rnd() - 0.5) * 0.9;
    const yaw = rnd() * Math.PI * 2;
    const arcLen = 0.45 + rnd() * 0.85;
    const pts = [];
    for (let s = 0; s <= 24; s++) {
      const a = yaw + (s / 24) * arcLen;
      pts.push(new T.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    const g = new T.BufferGeometry().setFromPoints(pts);
    geos.push(g);
    const l = new T.Line(g, mat);
    l.rotation.set(tiltX, 0, tiltZ);
    group.add(l);
  }
  return {
    group,
    update(opacity, time) {
      group.visible = opacity > 0.002;
      if (!group.visible) return;
      mat.opacity = opacity * 0.28;
      group.rotation.y = time * 0.35;
    },
    dispose() { geos.forEach(g => g.dispose()); mat.dispose(); }
  };
}

export async function createCosmicScene({ lean = false, cases = [], deferCatalog = false, atlasPreload = null, maxTextureSize = 4096, invalidate = null } = {}) {
  const scene = new T.Scene();
  scene.background = new T.Color(0.0, 0.0, 0.0);

  // Anchors for navigation. Only the recorded survey samples are drawn.
  // Some markers denote a region or a flow model, not an individual galaxy.
  const COSMIC_LANDMARKS = [
    { id: 'LOCAL_GRP',   label: 'Local Group',            ...CLUSTER_POSITIONS.LOCAL_GRP, minD:  12, maxD: 120, rad: 28 },
    { id: 'VIRGO',       label: 'Virgo Cluster',          ...CLUSTER_POSITIONS.VIRGO, minD:  22, maxD: 240, rad: 14 },
    { id: 'FORNAX',      label: 'Fornax Cluster',         ...CLUSTER_POSITIONS.FORNAX, minD:  26, maxD: 240, rad: 11 },
    { id: 'CENTAURUS',   label: 'Centaurus Cluster',      ...CLUSTER_POSITIONS.CENTAURUS, minD:  55, maxD: 260, rad: 12 },
    { id: 'HYDRA',       label: 'Hydra Cluster',          ...CLUSTER_POSITIONS.HYDRA, minD:  60, maxD: 260, rad: 11 },
    { id: 'LANIAKEA',    label: 'Laniakea Basin',         ...CLUSTER_POSITIONS.LANIAKEA, minD:  58, maxD: 360, rad: 26 },
    { id: 'NORMA',       label: 'Norma Cluster',          ...CLUSTER_POSITIONS.NORMA, minD:  72, maxD: 290, rad: 12 },
    { id: 'PERSEUS',     label: 'Perseus-Pisces',         ...CLUSTER_POSITIONS.PERSEUS, minD:  68, maxD: 380, rad: 26 },
    { id: 'LEO',         label: 'Leo Cluster',            ...CLUSTER_POSITIONS.LEO, minD:  88, maxD: 320, rad: 11 },
    { id: 'COMA',        label: 'Coma Cluster',           ...CLUSTER_POSITIONS.COMA, minD:  72, maxD: 400, rad: 15 },
    { id: 'HERCULES',    label: 'Hercules Supercluster',  ...CLUSTER_POSITIONS.HERCULES, minD: 105, maxD: 420, rad: 18 },
    { id: 'SHAPLEY',     label: 'Shapley Supercluster',   ...CLUSTER_POSITIONS.SHAPLEY, minD: 105, maxD: 500, rad: 26 },
    { id: 'BOOTES_VOID', label: 'Boötes Void',            ...CLUSTER_POSITIONS.BOOTES_VOID, minD: 110, maxD: 430, rad: 22 },
    { id: 'HOROLOGIUM',  label: 'Horologium-Reticulum',   ...CLUSTER_POSITIONS.HOROLOGIUM, minD: 120, maxD: 480, rad: 22 },
    { id: 'SLOAN',       label: 'Sloan Great Wall',       ...CLUSTER_POSITIONS.SLOAN, minD: 125, maxD: 560, rad: 38 },
    { id: 'CORONA_BOR',  label: 'Corona Borealis',        ...CLUSTER_POSITIONS.CORONA_BOR, minD: 135, maxD: 480, rad: 16 },
    { id: 'NGC6505',     label: 'NGC 6505',              ...NGC6505, minD:  96, maxD: 460, rad: 1.4 },
    { id: 'BULLET',      label: 'Bullet Cluster',         ...CLUSTER_POSITIONS.BULLET, minD: 190, maxD: 640, rad: 14 },
    { id: 'PANDORA',     label: "Pandora's Cluster",      ...CLUSTER_POSITIONS.PANDORA, minD: 195, maxD: 640, rad: 14 },
    { id: 'MACS0717',    label: 'MACS J0717.5+3745',      ...CLUSTER_POSITIONS.MACS0717, minD: 220, maxD: 680, rad: 16 }
  ];
  // The last scattering surface sits just inside the particle horizon.
  const obsGroup = new T.Group();
  obsGroup.name = 'Observable universe (compressed scale, Planck 2018 CMB)';
  obsGroup.visible = false;
  scene.add(obsGroup);

  // Real ESA Planck 2018 CMB equirectangular shell (lazy-loaded once camera enters deep cosmic web)
  let cmbTex = null;
  let cmbPromise = null;
  const cmbGeo = new T.SphereGeometry(R_CMB, lean ? 64 : 96, lean ? 36 : 56);
  // Real ESA Planck 2018 CMB: rendered strictly in linear HDR (NO #include <colorspace_fragment> inside
  // LensPass, which would double-gamma-encode dark wisps into harsh bright blotches!).
  // BackSide keeps the 3D Cosmic Web crisp and unobstructed in the foreground against silky primordial velvet.
  const cmbMat = new T.ShaderMaterial({
    name: 'ESA Planck 2018 CMB Horizon',
    side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: {
      uCmb: { value: null },
      uHasTex: { value: 0 },
      uAlpha: { value: 0 },
      uOutside: { value: 0 },
      uExplore: { value: 0 }
    },
    vertexShader: `
      varying vec3 vLocal;
      varying vec3 vWorldP;
      varying vec3 vWorldN;
      void main() {
        vLocal = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uCmb;
      uniform float uHasTex;
      uniform float uAlpha;
      uniform float uOutside;
      uniform float uExplore;
      varying vec3 vLocal;
      varying vec3 vWorldP;
      varying vec3 vWorldN;
      const float INV_2PI = 0.15915494;
      const float INV_PI  = 0.31830989;
      void main() {
        if (uAlpha <= 0.002 || uHasTex < 0.5) discard;
        // Exact Galactic equirectangular projection (l=0 at -X, b=+90 at +Y, l increasing left -> +Z)
        vec3 d = normalize(vLocal);
        float b = asin(clamp(d.y, -1.0, 1.0));
        float l = atan(d.z, -d.x);
        vec2 uv = vec2(fract(0.5 - l * INV_2PI), 0.5 + b * INV_PI);
        // Seam-safe u derivatives (Tarini 2012): take the smaller of the wrapped / half-shifted u gradient.
        float uA = uv.x, uB = fract(uv.x + 0.5);
        float dxA = dFdx(uA), dxB = dFdx(uB), dyA = dFdy(uA), dyB = dFdy(uB);
        vec2 gx = vec2(abs(dxA) <= abs(dxB) ? dxA : dxB, dFdx(uv.y));
        vec2 gy = vec2(abs(dyA) <= abs(dyB) ? dyA : dyB, dFdy(uv.y));
        // Use the contrast of the ESA false-colour image. The sampled
        // signal here is a display index. Only the separate SMICA window
        // reports calibrated temperature differences.
        vec3 raw=textureGrad(uCmb,uv,gx,gy).rgb;
        vec3 rgb=sqrt(max(raw,vec3(0.)));
        float contrast=(rgb.r-rgb.b-.027)/(.46+rgb.g);
        float heat=clamp(contrast*1.41,-1.,1.);
        vec3 ray=normalize(cameraPosition-vWorldP);
        float angle=clamp(abs(dot(normalize(vWorldN),ray)),0.,1.);
        float edge=smoothstep(.01,.27,angle);
        float limb=1.-smoothstep(.06,.68,angle);
        vec3 cool=vec3(.015,.048,.095);
        vec3 silver=vec3(.033,.039,.046);
        vec3 warm=vec3(.128,.070,.027);
        vec3 ink=mix(silver,heat>0.?warm:cool,smoothstep(.0,.91,abs(heat)));
        float veil=mix(.185+.75*limb,.54+.52*limb,uExplore);
        float gain=mix(mix(.033,.11,uExplore),veil*edge,uOutside);
        gl_FragColor=vec4(ink*gain*uAlpha,1.);
      }
    `
  });
  const cmbMesh = new T.Mesh(cmbGeo, cmbMat);
  cmbMesh.frustumCulled = false;
  cmbMesh.renderOrder = -22;
  obsGroup.add(cmbMesh);

  // Broad, ultra-soft outer primordial mist halo (linear HDR) dissolving the horizon smoothly into pitch-black space
  const cmbHaloGeo = new T.SphereGeometry(R_CMB * 1.24, lean ? 48 : 72, lean ? 28 : 44);
  const cmbHaloMat = new T.ShaderMaterial({
    name: 'CMB Soft Outer Halo',
    side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uAlpha: { value: 0 }, uOutside: { value: 0 } },
    vertexShader: `
      varying vec3 vWorldP;
      varying vec3 vWorldN;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      uniform float uOutside;
      varying vec3 vWorldP;
      varying vec3 vWorldN;
      void main() {
        float vis = uAlpha * uOutside;
        if (vis <= 0.002) discard;
        vec3 v = normalize(cameraPosition - vWorldP);
        float ndv = clamp(dot(normalize(-vWorldN), v), 0.0, 1.0);
        float halo = pow(ndv, 5.2) * smoothstep(0.0, 0.25, ndv);
        vec3 col = mix(vec3(0.014, 0.024, 0.052), vec3(0.090, 0.050, 0.022), pow(ndv, 1.8));
        gl_FragColor = vec4(col * halo * 0.085 * vis, 1.0);
      }
    `
  });
  const cmbHaloMesh = new T.Mesh(cmbHaloGeo, cmbHaloMat);
  cmbHaloMesh.frustumCulled = false;
  cmbHaloMesh.renderOrder = -24;
  obsGroup.add(cmbHaloMesh);

  // A statistical illustration outside our past light cone, never used
  // inside it. The same seed gives both budgets identical junctions.
  const extent = 5700;
  const beyondGeo = new T.BufferGeometry();
  const beyondMat=new T.ShaderMaterial({
    name:'A possible continuation beyond the observable universe',
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{
      uGain:{value:0},uWave:{value:0},uH:{value:720},
      uCamGC:{value:new T.Vector3()},uExtent:{value:extent},
      uWeight:{value:lean?1.67:1.0}
    },
    vertexShader:`
      attribute vec4 aLight;
      uniform float uGain,uWave,uH,uExtent,uWeight;
      uniform vec3 uCamGC;
      varying vec3 vEnergy;
      varying float vSoft;
      void main(){
        vec3 p=position*uExtent;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float d=-mv.z;
        gl_Position=projectionMatrix*mv;
        float r=length(position);
        float wave=1.-smoothstep(uWave*1.14-.055,uWave*1.14+.078,r);
        if(d<=400.||wave<=.001||r>=.999){
          gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
        }
        // Exclude the solid angle of the observed volume at every
        // distance. A fixed angular threshold clips too much as we recede.
        vec3 ray=p-uCamGC;
        vec3 impact=cross(uCamGC,p);
        float impact2=dot(impact,impact)/(560.*560.*dot(ray,ray));
        float outside=smoothstep(.991,1.18,impact2);
        float soft=1.-step(.50,aLight.w);
        float width=fract(aLight.w*(255./128.));
        float footprint=.5*projectionMatrix[1][1]*uH/d;
        float psf=clamp(sqrt(uH/720.),.85,1.56);
        float size=mix(clamp((2.3+width*6.2)*footprint,2.14*psf,4.0*psf),
                       clamp((42.+width*99.)*footprint,5.5*psf,28.*psf),soft);
        float fade=smoothstep(485.+soft*320.,1110.+soft*370.,d)
                    *(1.-smoothstep(.76,1.,r));
        float glow=mix(.81,.021,soft);
        vEnergy=aLight.rgb*(uGain*uWeight*wave*fade*outside*glow);
        vSoft=soft;
        gl_PointSize=size;
      }
    `,
    fragmentShader:`
      varying vec3 vEnergy;
      varying float vSoft;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float r2=dot(q,q);
        float light=exp2(mix(-7.3,-4.1,vSoft)*r2)*max(0.,1.-r2*r2);
        gl_FragColor=vec4(vEnergy*light,1.);
      }
    `
  });
  const beyondPts = new T.Points(beyondGeo, beyondMat);
  beyondPts.name = 'Hypothetical outer galaxy web (beyond CMB horizon)';
  beyondPts.frustumCulled = false;
  beyondPts.visible = false;
  beyondPts.renderOrder = -26;
  obsGroup.add(beyondPts);

  const _mwBeaconOut = { x: 0, y: 0, onScreen: false, angle: 0, distUnits: 0 };

  let cosmosDisposed=false;
  function ensureCmbTexture() {
    if(cosmosDisposed)return Promise.resolve(null);
    if (cmbTex) return Promise.resolve(cmbTex);
    if (!cmbPromise) {
      cmbPromise = new Promise(resolve => {
        const tl = new T.TextureLoader();
        const full=!lean && maxTextureSize>=4096;
        const fetchMap = hi => tl.load(SITE.assetRoot+'cosmos/planck-'+(hi?'4k':'2k')+'.webp', tex => {
          if(cosmosDisposed){tex.dispose();resolve(null);return}
          tex.colorSpace = T.SRGBColorSpace;
          tex.wrapS = T.RepeatWrapping;
          tex.wrapT = T.ClampToEdgeWrapping;
          tex.anisotropy = 4;
          cmbTex = tex;
          cmbMat.uniforms.uCmb.value = tex;
          cmbMat.uniforms.uHasTex.value = 1;
          resolve(tex);
        }, undefined, () => {
          if(hi&&!cosmosDisposed)fetchMap(false);
          else resolve(null);
        });
        fetchMap(full);
      });
    }
    return cmbPromise;
  }

  let realGalVisible=false;
  const surveyFrame=new T.Group();
  scene.add(surveyFrame);
  const virgo=createVirgoField(surveyFrame);
  const survey=createSurveyField(surveyFrame,SITE.assetRoot+'cosmos/',{details:true,virgo,invalidate,pointVisibility:attachPointVisibility});
  const chart=createChartedGalaxies(scene,survey,lean);

  // Volumetric Milky Way (radius 1.0 = 50,000 ly; Sun at +0.53, +0.0013, 0)
  const galaxy = buildGalaxy({ scene, lean });

  // Reference rings & Sun marker (shifted into camera-relative RTE frame!)
  const overlayRoot = new T.Group();
  overlayRoot.name = 'Galactic overlay root (RTE)';
  scene.add(overlayRoot);

  const grid = buildGalacticGrid();
  overlayRoot.add(grid.group, grid.sunDot);

  // Explicit ESA-style 3D Milky Way S-warp overlay (cyan +Y North / amber -Y South vs flat midplane)
  const warpOverlay = buildWarpOverlay(1.04);
  overlayRoot.add(warpOverlay.group);

  // Full-sky 3D 1,788 adaptive HEALPix sky-region dome enclosing the Milky Way; twin 106.5-deg beams radiate from Sol.
  const tileMosaic = buildSkyTileMosaic(1.18);
  overlayRoot.add(tileMosaic.group);

  const asteroidSweep = buildAsteroidSweep();
  asteroidSweep.group.position.set(SOLAR_X, SOLAR_Y, SOLAR_Z);
  overlayRoot.add(asteroidSweep.group);

  // Always-visible realistic 3D Local Group neighbor galaxies (LMC, SMC, Sgr dSph, M31, M33).
  // Deliver transfers queued while the main thread built the Milky Way.
  // Never wait on a worker. Missing discs are finished before rehearsal.
  if (atlasPreload?.pending) await new Promise(resolve => setTimeout(resolve, 0));
  // A slow or unavailable worker never blocks first paint indefinitely.
  await atlasPreload?.waitForField?.(40);
  const fog = atlasPreload?.takeField?.() ?? createFilamentField(filamentOptions(lean));
  beyondGeo.setAttribute('position',new T.BufferAttribute(fog.position,3,true));
  beyondGeo.setAttribute('aLight',new T.BufferAttribute(fog.light,4,true));
  const localGroup = buildLocalGroup({ lean, atlasPreload });
  overlayRoot.add(localGroup.group);

  const esaContext = buildEsaContextGroup();
  overlayRoot.add(esaContext.group);

  // Subtle glowing 4-point diamond beacons marking the Top 20 Cosmic Giants at their true 3D locations
  const gCount = GIANT_WORLD_LANDMARKS.length;
  const gPos = new Float32Array(gCount * 3);
  const gCol = new Float32Array(gCount * 3);
  const gMeta = new Float32Array(gCount * 2); // minD, maxD
  GIANT_WORLD_LANDMARKS.forEach((g, i) => {
    gPos[i * 3] = g.x; gPos[i * 3 + 1] = g.y; gPos[i * 3 + 2] = g.z;
    gCol[i * 3] = g.col[0]; gCol[i * 3 + 1] = g.col[1]; gCol[i * 3 + 2] = g.col[2];
    gMeta[i * 2] = g.minD; gMeta[i * 2 + 1] = g.maxD;
  });
  const giantGeo = new T.BufferGeometry();
  giantGeo.setAttribute('position', new T.BufferAttribute(gPos, 3));
  giantGeo.setAttribute('aCol', new T.BufferAttribute(gCol, 3));
  giantGeo.setAttribute('aRange', new T.BufferAttribute(gMeta, 2));
  const giantMat = new T.ShaderMaterial({
    name: 'Top 20 Cosmic Giants 3D beacons',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uH: { value: 720 }, uCamR: { value: 2 }, uGain: { value: 1 } },
    vertexShader: `
      attribute vec3 aCol; attribute vec2 aRange;
      uniform float uTime, uH, uCamR, uGain;
      varying vec3 vCol; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float vis = smoothstep(aRange.x * 0.65, aRange.x * 1.15, uCamR) * (1.0 - smoothstep(aRange.y * 0.85, aRange.y * 1.25, uCamR));
        if (mv.z >= -0.005 || vis * uGain <= 0.01) { vA = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
        float pulse = 0.88 + 0.12 * sin(uTime * 2.2 + position.x * 7.0 + position.z * 5.0);
        vCol = aCol; vA = vis * uGain * pulse;
        gl_PointSize = clamp((uH * 0.022), 11.0, 20.0) * pulse;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vCol; varying float vA;
      void main() {
        if (vA <= 0.01) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float man = abs(q.x) + abs(q.y);
        float ringOffset = (man - 0.56) * 9.5;
        float ring = exp(-ringOffset * ringOffset);
        float core = exp(-dot(q, q) * 18.0);
        float spike = exp(-abs(q.x) * 18.0) * exp(-abs(q.y) * 3.8) + exp(-abs(q.y) * 18.0) * exp(-abs(q.x) * 3.8);
        float g = ring * 0.95 + core * 1.15 + spike * 0.35;
        if (g < 0.03) discard;
        gl_FragColor = vec4(mix(vCol, vec3(1.0), core * 0.65) * g * vA * 0.88, 1.0);
      }
    `
  });
  const giantPts = new T.Points(giantGeo, giantMat);
  giantPts.frustumCulled = false;
  giantPts.renderOrder = 15;
  giantPts.visible = false;
  let giantsVisible = false;
  overlayRoot.add(giantPts);

  // Real lazy-loaded NASA/ESA/Hubble/JWST/Spitzer deep-sky nebulae at true Galactic coordinates.
  const nebulae = buildNebulaeGroup({ assetRoot: SITE.assetRoot });
  overlayRoot.add(nebulae.group);

  // Secondary faint candidate-pool swarm (visually bridges detector sweep -> 46,337 run list)
  const swarmN = lean ? 10000 : 26000;
  const swarmGeo = new T.BufferGeometry();
  const sPos = new Float32Array(swarmN * 3);
  const sSeed = new Float32Array(swarmN);
  const srnd = random(4633721);
  for (let i = 0; i < swarmN; i++) {
    const a = srnd() * Math.PI * 2;
    const rad = Math.pow(srnd(), 0.78) * 0.78;
    const y = (srnd() + srnd() + srnd() - 1.5) * 0.08 * (1.2 - rad * 0.6);
    sPos[i * 3] = SOLAR_X + Math.cos(a) * rad * (0.85 + 0.35 * Math.cos(a + Math.PI)) - 0.16 * rad;
    sPos[i * 3 + 1] = SOLAR_Y + y;
    sPos[i * 3 + 2] = SOLAR_Z + Math.sin(a) * rad * 0.88;
    sSeed[i] = srnd();
  }
  swarmGeo.setAttribute('position', new T.BufferAttribute(sPos, 3));
  swarmGeo.setAttribute('aSeed', new T.BufferAttribute(sSeed, 1));
  const swarmMat = new T.ShaderMaterial({
    name: 'Detector sweep star swarm',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uAlpha: { value: 0 }, uH: { value: 914 } },
    vertexShader: `
      attribute float aSeed;
      uniform float uAlpha;
      uniform float uH;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = max(0.02, -mv.z);
        gl_PointSize = clamp((0.0018 + aSeed * 0.0022) * uH / d, 1.0, 2.8);
        vA = uAlpha * (0.35 + 0.65 * aSeed);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vA;
      void main() {
        if (vA <= 0.002) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 5.0);
        gl_FragColor = vec4(vec3(0.76, 0.86, 0.98) * g, g * vA * 0.45);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const swarmPts = new T.Points(swarmGeo, swarmMat);
  swarmPts.frustumCulled = false;
  overlayRoot.add(swarmPts);

  // 46,337-star Double-Single (RTE) precision GPU cloud
  const starMat = new T.ShaderMaterial({
    name: '46,337 checked Gaia DR4 stars (RTE)',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uCamHi: { value: new T.Vector3() },
      uCamLo: { value: new T.Vector3() },
      uH: { value: 914 },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uFilterArtefacts: { value: 0 },
      uFilterKnown: { value: 0 },
      uFilterTierA: { value: 0 },
      uFilterTierAUnknown: { value: 0 },
      uFilterDeep: { value: 0 },
      uFilterExo: { value: 0 },
      uFilterHighlights: { value: 0 },
      uDocReopen: { value: 0 },
      uDocDim: { value: 0 },
      uBucketFocus: { value: new T.Vector3(0, 0, 0) },
      uScanWave: { value: new T.Vector2(-10, 0) },
      uSunPos: { value: new T.Vector3(SOLAR_X, SOLAR_Y, SOLAR_Z) },
      uMapMode: { value: -1 }, // -1 = documentary cascade; 0..6 = interactive star map filter
      uWalkableActive: { value: 0 }, // 1 = dim 46k backdrop so 1,915 walkable stars pop
      uSelectedIdx: { value: -1 },
      uHoveredIdx: { value: -1 }
    },
    vertexShader: `
      attribute vec3 aPosHi;
      attribute vec3 aPosLo;
      attribute vec3 aCol;
      attribute vec4 aMeta; // x=cls(0..5), y=known(0..3), z=flags, w=seed
      attribute vec2 aMagIdx; // x=gMag, y=index
      uniform vec3 uCamHi;
      uniform vec3 uCamLo;
      uniform float uH;
      uniform float uTime;
      uniform float uReveal;
      uniform float uFilterArtefacts;
      uniform float uFilterKnown;
      uniform float uFilterTierA;
      uniform float uFilterTierAUnknown;
      uniform float uFilterDeep;
      uniform float uFilterExo;
      uniform float uFilterHighlights;
      uniform float uDocReopen;
      uniform float uDocDim;
      uniform vec3 uBucketFocus;
      uniform vec2 uScanWave;
      uniform vec3 uSunPos;
      uniform float uMapMode;
      uniform float uWalkableActive;
      uniform float uSelectedIdx;
      uniform float uHoveredIdx;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vBeacon;
      varying float vDoc;

      bool hasFlag(float f, float bitVal) {
        return mod(floor(f / bitVal), 2.0) >= 0.5;
      }

      void main() {
        vBeacon = 0.0;
        if (uReveal <= 0.001) {
          vAlpha = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          return;
        }
        float cls = aMeta.x;
        float knw = aMeta.y;
        float flg = aMeta.z;
        float seed = aMeta.w;
        float gMag = aMagIdx.x;
        float sIdx = aMagIdx.y;

        bool isSingle = cls < 0.5;
        bool isND     = cls >= 0.5 && cls < 1.5;
        bool isUncl   = cls >= 1.5 && cls < 2.5;
        bool isTierB  = cls >= 2.5 && cls < 3.5;
        bool isTierA  = cls >= 3.5;
        bool isAC     = cls >= 4.5;
        bool isKnown  = knw >= 0.5;
        bool isTiefCore = hasFlag(flg, 1.0);
        bool isTiefStay = hasFlag(flg, 2.0);
        bool isWorth    = hasFlag(flg, 4.0);
        bool isHero     = hasFlag(flg, 8.0);
        bool isExo      = hasFlag(flg, 16.0);
        bool isArt      = hasFlag(flg, 32.0);
        bool isShort    = hasFlag(flg, 64.0);
        bool isSel      = abs(sIdx - uSelectedIdx) < 0.4;
        bool isHov      = abs(sIdx - uHoveredIdx) < 0.4;

        // Staggered reveal
        bool isDoc = uMapMode < -0.5;
        vDoc = isDoc ? 1.0 : 0.0;
        float rev = smoothstep(seed * 0.55, seed * 0.55 + 0.35, uReveal);
        float alpha = rev * (isDoc ? 0.92 : 0.72);
        float sizeMul = mix(isDoc ? 1.85 : 1.45, isDoc ? 0.98 : 0.72, clamp((gMag - 9.5) / 7.0, 0.0, 1.0));
        vec3 col = mix(aCol, vec3(0.98, 0.96, 0.92), isDoc ? 0.42 : 0.25);
        float baseAlpha = alpha;
        float baseSize = sizeMul;
        vec3 baseCol = col;
        vec3 drift = vec3(0.0);

        if (isDoc) {
          // Documentary animated 3D filter cascade (high-contrast against dimmed Milky Way)
          // Step 1: Artefact & unclassified flash vivid coral-rose, then drop; single-event fade cleanly
          if (isUncl || isArt || isND) {
            float flash = sin(clamp((uFilterArtefacts - seed * 0.25) * 3.14159 * 1.4, 0.0, 3.14159));
            float drop = smoothstep(seed * 0.3, seed * 0.3 + 0.5, uFilterArtefacts);
            col = mix(col, vec3(1.00, 0.38, 0.32), flash * 0.96);
            alpha *= mix(1.0, 0.012, drop);
            sizeMul *= mix(1.0, 0.35, drop) + flash * 1.35;
          }
          if (isSingle) {
            float drop = smoothstep(seed * 0.35 + 0.15, seed * 0.35 + 0.75, uFilterArtefacts);
            col = mix(col, vec3(0.72, 0.74, 0.84), drop * 0.55);
            alpha *= mix(1.0, 0.025, drop);
            sizeMul *= mix(1.0, 0.48, drop);
          }

          // Step 2: Known binaries / rotation / pulsators glow electric ice-blue and lift clearly out
          if (isKnown) {
            float w = smoothstep(seed * 0.25, seed * 0.25 + 0.55, uFilterKnown);
            float pulse = sin(w * 3.14159);
            col = mix(col, vec3(0.32, 0.78, 1.00), min(1.0, pulse * 1.25 + w * 0.55));
            drift.y += w * (seed > 0.5 ? 1.0 : -1.0) * 0.062;
            alpha = max(alpha * mix(1.0, 0.032, w), pulse * 0.82 * rev * (isTierA || isTierB ? 0.68 : 0.22));
            sizeMul *= mix(1.0, 0.55, w) + pulse * 1.25;
          }

          // Step 3: Tier A 714 ignite radiant warm gold
          if (uFilterTierA > 0.001) {
            if (isTierA) {
              col = mix(col, vec3(0.961, 0.769, 0.318), uFilterTierA * 0.96); // Kapton core #f5c451
              alpha = mix(alpha, 1.0, uFilterTierA);
              sizeMul *= mix(1.0, isAC ? 3.1 : 2.6, uFilterTierA);
              vBeacon = max(vBeacon, uFilterTierA * 0.52);
            } else {
              alpha *= mix(1.0, isTierB ? 0.14 : 0.02, uFilterTierA);
            }
          }

          // Step 4: 27 unknown Tier A beacons burst into golden-white landmarks
          if (uFilterTierAUnknown > 0.001) {
            if (isTierA && !isKnown) {
              col = mix(col, vec3(0.984, 0.890, 0.600), uFilterTierAUnknown); // Kapton champagne glint
              alpha = 1.0;
              sizeMul *= mix(1.0, 4.8, uFilterTierAUnknown);
              vBeacon = max(vBeacon, uFilterTierAUnknown * 1.0);
            } else {
              alpha *= mix(1.0, isTierA ? 0.10 : 0.025, uFilterTierAUnknown);
            }
          }

          // Softly reopen the wider 46,337-star pool in natural starlight (without replaying rejection flashes)
          if (uDocReopen > 0.001) {
            float rWave = smoothstep(seed * 0.42, seed * 0.42 + 0.58, uDocReopen);
            if (!(isTierA && !isKnown)) {
              col = mix(col, baseCol, rWave);
              alpha = mix(alpha, baseAlpha * 0.88, rWave);
              sizeMul = mix(sizeMul, baseSize * 1.08, rWave);
              drift *= (1.0 - rWave);
            }
          }

          // Optional real-cohort spotlighting: x=singleEvent, y=notADip, z=unclassified+tierB
          float focusMax = max(uBucketFocus.x, max(uBucketFocus.y, uBucketFocus.z));
          if (focusMax > 0.001) {
            float inS = isSingle ? uBucketFocus.x : 0.0;
            float inN = isND ? uBucketFocus.y : 0.0;
            float inG = (isUncl || isTierB) ? uBucketFocus.z : 0.0;
            float f = max(inS, max(inN, inG));
            vec3 fCol = (inS >= inN && inS >= inG) ? vec3(0.62, 0.86, 1.00)
                      : (inN >= inG)               ? vec3(1.00, 0.78, 0.42)
                                                   : vec3(0.64, 0.90, 0.80);
            float isDense = (inS >= inN || inG >= inN) ? 1.0 : 0.0;
            col = mix(col, fCol, f * 0.94);
            alpha = mix(alpha * mix(1.0, 0.20, focusMax), mix(0.90, 0.58, isDense), f);
            sizeMul = mix(sizeMul * mix(1.0, 0.72, focusMax), sizeMul * mix(1.24, 0.94, isDense), f);
            if (inN > 0.1) vBeacon = max(vBeacon, f * 0.24);
          }

          // Step 5: Exploratory Deep Search (1,535 core -> 1,066 stay -> 609 worth closer look)
          if (uFilterDeep > 0.001) {
            float dPhase = uFilterDeep; // 0..0.5 core, 0.5..1.0 stay/worth
            if (isWorth) {
              col = mix(col, vec3(1.00, 0.78, 0.40), min(1.0, dPhase * 1.4));
              alpha = mix(alpha, 1.0, min(1.0, dPhase * 1.5));
              sizeMul = max(sizeMul, mix(1.2, 2.95, dPhase));
              vBeacon = max(vBeacon, dPhase * 0.46);
            } else if (isTiefStay) {
              col = mix(col, vec3(0.48, 0.84, 1.00), min(1.0, dPhase * 1.2));
              alpha = mix(alpha, 0.92, min(1.0, dPhase * 1.3));
              sizeMul = max(sizeMul, mix(1.1, 2.25, dPhase));
              vBeacon = max(vBeacon, dPhase * 0.24);
            } else if (isTiefCore) {
              float drop = smoothstep(0.45, 0.95, dPhase);
              col = mix(col, vec3(0.72, 0.76, 0.84), drop);
              alpha = mix(alpha, mix(0.84, 0.05, drop), min(1.0, dPhase * 2.0));
            } else if (!(isTierA && !isKnown) && !isHero) {
              alpha *= mix(1.0, 0.025, dPhase);
            }
          }

          // Optional pulse for highlighted comparison stars
          if (uFilterExo > 0.001 && isExo) {
            col = mix(col, vec3(0.52, 0.92, 0.74), uFilterExo);
            alpha = mix(alpha, 1.0, uFilterExo);
            sizeMul = max(sizeMul, mix(1.4, 4.4, uFilterExo));
            vBeacon = max(vBeacon, uFilterExo * 0.92);
          }

          // Highlight cases
          if (isHero && uFilterHighlights > 0.001) {
            float p = 0.88 + 0.12 * sin(uTime * 2.4 + seed * 12.0);
            col = mix(col, isArt ? vec3(0.62, 0.82, 1.0) : isExo ? vec3(0.56, 0.94, 0.76) : vec3(0.984, 0.890, 0.600), uFilterHighlights);
            alpha = mix(alpha, 1.0, uFilterHighlights);
            sizeMul = max(sizeMul, 6.2 * p * uFilterHighlights);
            vBeacon = max(vBeacon, uFilterHighlights);
          }

          // Calm outward radial champagne ripple from the Sun (used during Story Act 5 screening pass)
          if (uScanWave.y > 0.001) {
            float rSun = length(aPosHi.xz - uSunPos.xz);
            float ringOffset = (rSun - uScanWave.x) / 0.15;
            float ring = exp(-ringOffset * ringOffset) * uScanWave.y;
            col = mix(col, vec3(0.99, 0.90, 0.66), ring * 0.80);
            alpha = max(alpha, ring * 0.92);
            sizeMul *= 1.0 + ring * 0.95;
            vBeacon = max(vBeacon, ring * 0.38);
          }

          // Smooth crossfade out into the 1,914 walkable stars without snapping out of documentary mode
          if (uDocDim > 0.001) {
            alpha *= mix(1.0, 0.06, uDocDim);
            sizeMul *= mix(1.0, 0.62, uDocDim);
            vBeacon *= (1.0 - uDocDim);
          }
        } else {
          // Interactive 3D Star Map filter modes
          // 0=all46k, 1=tierA714, 2=unknown27, 3=follow1066, 4=shortlist311, 5=showcase33, 6=known
          bool match = false;
          if (uMapMode < 0.5) { match = true; }
          else if (uMapMode < 1.5) { match = isTierA; }
          else if (uMapMode < 2.5) { match = isTierA && !isKnown; }
          else if (uMapMode < 3.5) { match = isTiefStay; }
          else if (uMapMode < 4.5) { match = isShort; }
          else if (uMapMode < 5.5) { match = isHero; }
          else { match = isKnown; }

          bool showShortlistMode = (uMapMode >= 3.5 && uMapMode < 4.5);
          if (match) {
            if (isShort && showShortlistMode) {
              float ps2 = 0.92 + 0.08 * sin(uTime * 1.9 + seed * 14.0);
              col = isND ? vec3(0.95, 0.50, 0.36) : isWorth ? vec3(0.98, 0.84, 0.48) : vec3(0.56, 0.82, 0.98);
              sizeMul = max(sizeMul * 2.4, 3.2 * ps2);
              alpha = 0.96;
              vBeacon = isHero ? 0.95 : 0.42;
            } else if (isTierA && !isKnown) { col = vec3(0.984, 0.890, 0.600); sizeMul *= 2.8; alpha = 0.98; vBeacon = 0.5; }
            else if (isTierA) { col = vec3(0.961, 0.769, 0.318); sizeMul *= 1.9; alpha = 0.88; }
            else if (isShort) { col = isND ? vec3(1.0, 0.56, 0.38) : isWorth ? vec3(1.0, 0.86, 0.48) : vec3(0.58, 0.86, 1.0); sizeMul = max(sizeMul * 1.65, 2.5); alpha = 0.94; vBeacon = 0.42; }
            else if (isWorth) { col = vec3(0.94, 0.70, 0.40); sizeMul *= 1.35; alpha = 0.78; }
            else if (isTiefStay) { col = vec3(0.58, 0.82, 0.98); sizeMul *= 1.15; alpha = 0.62; }
            else if (isKnown) { col = vec3(0.52, 0.78, 0.96); sizeMul *= 0.64; alpha = 0.17; }
            else { sizeMul *= 0.56; alpha = (uMapMode < 0.5) ? 0.14 : 0.48; }
          } else {
            alpha = 0.03;
            sizeMul *= 0.55;
            col *= 0.55;
          }
          if (isHero && (!showShortlistMode || isShort)) {
            float p = 0.92 + 0.08 * sin(uTime * 2.2 + seed * 10.0);
            col = isArt ? vec3(0.64, 0.84, 1.0) : isExo ? vec3(0.56, 0.94, 0.76) : vec3(0.984, 0.890, 0.600);
            alpha = 1.0;
            sizeMul = max(sizeMul, 5.8 * p);
            vBeacon = 1.0;
          }
          if (uWalkableActive > 0.5) {
            alpha = isTierA ? 0.095 : 0.045;
            sizeMul = isTierA ? 0.92 : 0.52;
            vBeacon = 0.0;
          }
        }

        if (isHov || isSel) {
          col = vec3(1.0, 0.97, 0.86);
          alpha = 1.0;
          sizeMul = max(sizeMul, isSel ? 7.5 : 6.4);
          vBeacon = 1.0;
        }

        if (alpha <= 0.004 || uReveal <= 0.001) {
          vAlpha = 0.0;
          gl_PointSize = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        // Exact Double-Single Relative-To-Eye position (camera sits at origin in RTE space!)
        vec3 rel = (aPosHi - uCamHi) + (aPosLo - uCamLo) + drift;
        vec4 mv = vec4(mat3(viewMatrix) * rel, 1.0);
        float d = max(0.0005, -mv.z);
        float basePx = isDoc ? (0.0036 * uH / pow(d, 0.66)) : (0.0024 * uH / pow(d, 0.72));
        // Keep Star Map background 46k dots crisp & delicate while documentary sieve cascade pops vividly.
        float minPx = vBeacon > 0.7 ? (isDoc ? 11.5 : 9.0) : (vBeacon > 0.3 ? (isDoc ? 6.0 : 4.8) : (isDoc ? (alpha > 0.28 ? 1.3 : 0.9) : 1.0));
        float maxPx = vBeacon > 0.7 ? (isDoc ? 38.0 : 32.0) : (vBeacon > 0.3 ? (isDoc ? 17.5 : 13.0) : (isDoc ? 14.0 : (uMapMode < 0.5 ? 2.8 : 8.5)));
        float ps = clamp(basePx * sizeMul, minPx, maxPx);

        vColor = col;
        vAlpha = alpha * uReveal;
        gl_PointSize = ps;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vBeacon;
      varying float vDoc;
      void main() {
        if (vAlpha <= 0.003) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = length(q);
        if (r > 1.0) discard;
        float isB = smoothstep(0.25, 0.55, vBeacon);
        float core = exp(-r * r * mix(vDoc > 0.5 ? 6.8 : 9.0, 13.0, isB));
        float halo = exp(-r * r * 2.6) * mix(vDoc > 0.5 ? 0.18 : 0.08, 0.34, isB);
        float ring = 0.0;
        if (vBeacon > 0.38) {
          float ringOffset = (r - 0.68) * 14.0;
          ring = exp(-ringOffset * ringOffset) * 0.76 * vBeacon;
        }
        float intensity = core * mix(vDoc > 0.5 ? 0.96 : 0.62, 1.42, isB) + halo + ring;
        gl_FragColor = vec4(vColor * intensity, clamp(intensity * vAlpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });

  let starGeo = null;
  let starPoints = null;
  let catalog = null;
  let raysGroup = new T.Group();
  raysGroup.name = 'Parallax uncertainty rays';
  overlayRoot.add(raysGroup);

  // Dedicated single-draw-call RTE layer for all 1,915 walkable pk1895 stars (1,914 AI-screened + 1 benchmark)
  let walkableGeo = null;
  let walkablePoints = null;
  let walkableVisAttr = null;
  const walkableEntries = [];
  const highlights=[];
  const visibleWalkableEntries = [];
  // Star positions are fixed. Reuse projections only for an identical camera,
  // viewport and selection. The HUD still checks panels and labels every frame.
  const projectedView = {
    valid: false, view: new T.Matrix4(), projection: new T.Matrix4(),
    width: 0, height: 0, x: 0, y: 0, z: 0
  };
  const walkableMat = new T.ShaderMaterial({
    name: '1,915 walkable Gaia DR4 stars (RTE)',
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uCamHi: { value: new T.Vector3() },
      uCamLo: { value: new T.Vector3() },
      uH: { value: 914 },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uSizeScale: { value: 1 },
      uExplore: { value: 0 },
      uSelectedIdx: { value: -1 },
      uHoveredIdx: { value: -1 }
    },
    vertexShader: `
      attribute vec3 aPosHi;
      attribute vec3 aPosLo;
      attribute vec3 aCol;
      attribute vec4 aMeta; // x=0 regular, 1 showcase, 2 film. y=uncertainty, z=seed, w=entry
      attribute vec3 aStarColour;
      uniform float uExplore;
      attribute float aSize;
      attribute float aVis;
      uniform vec3 uCamHi;
      uniform vec3 uCamLo;
      uniform float uH;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uSizeScale;
      uniform float uSelectedIdx;
      uniform float uHoveredIdx;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vRing;
      varying float vUnc;
      void main() {
        if (aVis < 0.5 || uOpacity <= 0.002) {
          vAlpha = 0.0;
          gl_PointSize = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        bool isShow = aMeta.x > 0.5;
        bool isSel = abs(aMeta.w - uSelectedIdx) < 0.5;
        bool isHov = abs(aMeta.w - uHoveredIdx) < 0.5;
        if(uExplore>.5){
          vec3 rel=(aPosHi-uCamHi)+(aPosLo-uCamLo);
          float d2=dot(rel,rel);
          bool anchor=aMeta.x>1.5||isSel||isHov;
          float fade=anchor?1.-smoothstep(8.7,15.2,d2)
             :isShow?1.-smoothstep(.85,5.6,d2):1.-smoothstep(.15,.83,d2);
          vec3 mv=mat3(viewMatrix)*rel;
          if(mv.z>=0.||fade<=0.){
            gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
          }
          // Gaia's BP and RP bands guide the tint. A soft point spread
          // function makes the interactive sample readable, even at rest.
          float nearby=1.-smoothstep(.006,.89,d2);
          float farField=smoothstep(.22,2.1,d2);
          float size=isSel?22.:isHov?18.:aMeta.x>1.5?mix(11.,8.5,farField):isShow?mix(7.,3.3,farField):4.1;
          gl_PointSize=clamp(sqrt(uH/720.),.88,1.8)*(size+nearby*(isShow?3.:1.1));
          vColor=mix(aStarColour,vec3(1.),.29);
          vAlpha=uOpacity*fade*(isSel?4.7:isHov?3.3:aMeta.x>1.5?mix(2.58,1.9,farField)
            :isShow?mix(1.13,.104,farField):.046+.21*nearby);
          vRing=-1.;vUnc=0.;
          gl_Position=projectionMatrix*vec4(mv,1.);
          return;
        }
        float pulse = isShow ? (0.92 + 0.08 * sin(uTime * 2.1 + aMeta.z * 12.0)) : 1.0;
        vec3 col = aCol;
        float sz = aSize * pulse;
        float ring = isShow ? 0.92 : 0.22;
        if (isHov || isSel) {
          col = vec3(1.0, 0.97, 0.88);
          sz = max(sz, isSel ? 19.0 : 16.5);
          ring = 1.15;
        }
        vec3 rel = (aPosHi - uCamHi) + (aPosLo - uCamLo);
        vec4 mv = vec4(mat3(viewMatrix) * rel, 1.0);
        float d = max(0.015, -mv.z);
        float distScale = clamp(1.35 / pow(d, 0.34), 0.72, 2.15);
        float szScale = (isSel || isHov) ? 1.0 : uSizeScale;
        gl_PointSize = clamp(sz * szScale * distScale * (uH / 760.0), isShow ? (6.0 * szScale) : 3.2, isSel ? 34.0 : (28.0 * szScale));
        vColor = col;
        vAlpha = uOpacity * (isShow || isSel || isHov ? 1.0 : 0.88);
        vRing = ring;
        vUnc = aMeta.y;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vRing;
      varying float vUnc;
      void main() {
        if (vAlpha <= 0.003) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = length(q);
        if (r > 1.0) discard;
        if(vRing<0.){
          float r2=r*r;
          // Spread a little more light onto adjacent pixels in Explore.
          // Keep the halo quiet and the point footprint unchanged.
          float flux=exp2(-24.7*r2)+.16*exp2(-6.1*r2)*(1.-r2);
          gl_FragColor=vec4(vColor*(flux*vAlpha),1.);
          return;
        }
        float core = exp(-r * r * 12.5) * 1.45;
        float halo = exp(-r * r * 2.8) * 0.34;
        float ringOffset = (r - 0.66) * 14.5;
        float ring = vRing > 0.35 ? exp(-ringOffset * ringOffset) * 0.72 * vRing : 0.0;
        if (vUnc > 0.5 && vRing <= 0.35) {
          float ang = atan(q.y, q.x);
          float dash = step(0.0, sin(ang * 8.0));
          ringOffset = (r - 0.78) * 15.0;
          ring = exp(-ringOffset * ringOffset) * 0.42 * dash;
        }
        float intensity = core + halo + ring;
        gl_FragColor = vec4(vColor * intensity, clamp(intensity * vAlpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });

  function colorForWalkable(s) {
    if (s.is_artefact || s.showcase_group === 'artefact_lesson') return [0.88, 0.42, 0.42];
    if (s.is_known_633 || s.showcase_group === 'known_ref') return [0.37, 0.90, 0.72];
    if (s.event_sign === 'brightening') return [0.49, 0.78, 1.00];
    if (s.showcase_group === 'unconfirmed_corner') return [0.95, 0.68, 0.42];
    // Kapton MLI gold for dip candidates: showcase beacons in champagne glint #fbe399,
    // default clean candidates in Kapton core #f5c451.
    if (s.isShowcase) return [0.984, 0.890, 0.600];
    if (s.in_417_clean) return [0.961, 0.769, 0.318];
    return [0.76, 0.80, 0.90];
  }

  function rebuildUncertaintyRaysFromList(entries) {
    while (raysGroup.children.length) {
      const ch = raysGroup.children.pop();
      ch.geometry?.dispose?.();
      ch.material?.dispose?.();
    }
    for (const h of entries) {
      if (!h.caseObj?.distUncertain || !h.isShowcase) continue;
      const l = (h.caseObj.gal_l ?? h.caseObj.gal_l5 ?? 0) * DEG2RAD;
      const b = (h.caseObj.gal_b ?? h.caseObj.gal_b1 ?? 0) * DEG2RAD;
      const dx = -Math.cos(b) * Math.cos(l);
      const dy = Math.sin(b);
      const dz = Math.cos(b) * Math.sin(l);
      const rNear = 9000 / GALAXY_RADIUS_LY;
      const rFar = 28000 / GALAXY_RADIUS_LY;
      const pts = [];
      const cols = [];
      const segs = 24;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const r = rNear + (rFar - rNear) * u;
        pts.push(SOLAR_X + dx * r, SOLAR_Y + dy * r, SOLAR_Z + dz * r);
        const fade = Math.sin(u * Math.PI);
        cols.push(0.95 * fade, 0.78 * fade, 0.45 * fade);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
      const m = new T.LineDashedMaterial({
        vertexColors: true, dashSize: 0.014, gapSize: 0.010,
        transparent: true, opacity: 0.50, depthWrite: false, blending: T.AdditiveBlending
      });
      const line = new T.Line(g, m);
      line.computeLineDistances();
      raysGroup.add(line);
    }
  }

  function setWalkableStars(stars,film=[]) {
    const featured=new Map(film.map((s,i)=>[String(s.source_id),i+1]));
    highlights.length=0;
    projectedView.valid = false;
    walkableEntries.length = 0;
    visibleWalkableEntries.length = 0;
    if (walkablePoints) {
      scene.remove(walkablePoints);
      walkableGeo?.dispose?.();
      walkablePoints = null;
      walkableGeo = null;
      walkableVisAttr = null;
    }
    if (!Array.isArray(stars) || !stars.length) return;
    const M = stars.length;
    const hi = new Float32Array(M * 3);
    const lo = new Float32Array(M * 3);
    const col = new Float32Array(M * 3);
    const colours=new Uint8Array(M*3);
    const meta = new Float32Array(M * 4);
    const size = new Float32Array(M);
    const vis = new Float32Array(M);
    const rnd = random(191550);
    for (let i = 0; i < M; i++) {
      const s = stars[i];
      const l = Number.isFinite(s.gal_l) ? s.gal_l : (s.gal_l5 ?? 0);
      const b = Number.isFinite(s.gal_b) ? s.gal_b : (s.gal_b1 ?? 0);
      const d = Number.isFinite(s.distLy) ? s.distLy : 12000;
      const p = galToGalaxyUnits(l, b, d);
      const [hx, lx] = splitDS(p[0]);
      const [hy, ly] = splitDS(p[1]);
      const [hz, lz] = splitDS(p[2]);
      hi[i * 3] = hx; hi[i * 3 + 1] = hy; hi[i * 3 + 2] = hz;
      lo[i * 3] = lx; lo[i * 3 + 1] = ly; lo[i * 3 + 2] = lz;
      const rgb = colorForWalkable(s);
      col[i * 3] = rgb[0]; col[i * 3 + 1] = rgb[1]; col[i * 3 + 2] = rgb[2];
      const eIdx = 100000 + i;
      const isFilm=featured.get(String(s.source_id))||0;
      meta[i * 4] = isFilm||discoveryPick(s)?2:s.isShowcase?1:0;
      const tint=Number.isFinite(s.bp_rp)?bpRpToRgb(s.bp_rp):[1,1,1];
      for(let j=0;j<3;j++)colours[3*i+j]=Math.round(255*clamp(tint[j]));
      meta[i * 4 + 1] = (s.distUncertain || s.has_acc) ? 1 : 0;
      meta[i * 4 + 2] = rnd();
      meta[i * 4 + 3] = eIdx;
      size[i] = s.isShowcase ? 12.2 : s.in_417_clean ? 6.4 : 4.8;
      vis[i] = 1;
      // Keep immutable identifiers and label flags beside the coordinates.
      // Measurements can arrive later and are always read from caseObj.
      const entry = {
        index: eIdx, caseObj: s, x: p[0], y: p[1], z: p[2],
        id: s.id, isShowcase: !!s.isShowcase, in_417_clean: !!s.in_417_clean, isFilm
      };
      if(s.isShowcase||isFilm)highlights.push(entry);
      walkableEntries.push(entry);
      visibleWalkableEntries.push(entry);
    }
    walkableGeo = new T.BufferGeometry();
    walkableGeo.setAttribute('position', new T.BufferAttribute(hi, 3));
    walkableGeo.setAttribute('aPosHi', walkableGeo.getAttribute('position'));
    walkableGeo.setAttribute('aPosLo', new T.BufferAttribute(lo, 3));
    walkableGeo.setAttribute('aCol', new T.BufferAttribute(col, 3));
    walkableGeo.setAttribute('aStarColour',new T.BufferAttribute(colours,3,true));
    walkableGeo.setAttribute('aMeta', new T.BufferAttribute(meta, 4));
    walkableGeo.setAttribute('aSize', new T.BufferAttribute(size, 1));
    walkableVisAttr = new T.BufferAttribute(vis, 1);
    walkableGeo.setAttribute('aVis', walkableVisAttr);
    walkablePoints = new T.Points(walkableGeo, walkableMat);
    walkablePoints.name = `Walkable Gaia DR4 stars (${M})`;
    walkablePoints.frustumCulled = false;
    walkablePoints.renderOrder = 14;
    walkablePoints.visible = false;
    scene.add(walkablePoints);
    rebuildUncertaintyRaysFromList(walkableEntries);
  }

  function setWalkableFilter(predicateFn) {
    projectedView.valid = false;
    visibleWalkableEntries.length = 0;
    if (!walkableEntries.length || !walkableVisAttr) return 0;
    const arr = walkableVisAttr.array;
    for (let i = 0; i < walkableEntries.length; i++) {
      const e = walkableEntries[i];
      const ok = !predicateFn || !!predicateFn(e.caseObj);
      arr[i] = ok ? 1 : 0;
      if (ok) visibleWalkableEntries.push(e);
    }
    walkableVisAttr.needsUpdate = true;
    return visibleWalkableEntries.length;
  }

  function rebuildUncertaintyRays(cat) {
    while (raysGroup.children.length) {
      const ch = raysGroup.children.pop();
      ch.geometry?.dispose?.();
      ch.material?.dispose?.();
    }
    for (const h of cat.highlightIndices) {
      if (!h.caseObj.distUncertain) continue;
      const l = (h.caseObj.gal_l ?? h.caseObj.gal_l5) * DEG2RAD;
      const b = (h.caseObj.gal_b ?? h.caseObj.gal_b1) * DEG2RAD;
      const dx = -Math.cos(b) * Math.cos(l);
      const dy = Math.sin(b);
      const dz = Math.cos(b) * Math.sin(l);
      const rNear = 10000 / GALAXY_RADIUS_LY;
      const rFar = 40000 / GALAXY_RADIUS_LY;
      const pts = [];
      const cols = [];
      const segs = 28;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const r = rNear + (rFar - rNear) * u;
        pts.push(SOLAR_X + dx * r, SOLAR_Y + dy * r, SOLAR_Z + dz * r);
        const fade = Math.sin(u * Math.PI);
        cols.push(0.95 * fade, 0.78 * fade, 0.45 * fade);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
      const m = new T.LineDashedMaterial({
        vertexColors: true,
        dashSize: 0.014,
        gapSize: 0.010,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      const line = new T.Line(g, m);
      line.computeLineDistances();
      raysGroup.add(line);
    }
  }

  function applyCatalog(cat) {
    projectedView.valid = false;
    const N = cat.count;
    const hi = new Float32Array(N * 3);
    const lo = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const meta = new Float32Array(N * 4);
    const magIdx = new Float32Array(N * 2);
    const rnd = random(99173);

    for (let i = 0; i < N; i++) {
      const [hx, lx] = splitDS(cat.posX[i]);
      const [hy, ly] = splitDS(cat.posY[i]);
      const [hz, lz] = splitDS(cat.posZ[i]);
      hi[i * 3] = hx; hi[i * 3 + 1] = hy; hi[i * 3 + 2] = hz;
      lo[i * 3] = lx; lo[i * 3 + 1] = ly; lo[i * 3 + 2] = lz;
      const rgb = bpRpToRgb(cat.bpRp[i]);
      col[i * 3] = rgb[0]; col[i * 3 + 1] = rgb[1]; col[i * 3 + 2] = rgb[2];
      meta[i * 4] = cat.cls[i];
      meta[i * 4 + 1] = cat.known[i];
      meta[i * 4 + 2] = cat.flags[i];
      meta[i * 4 + 3] = rnd();
      magIdx[i * 2] = cat.gMag[i];
      magIdx[i * 2 + 1] = i;
    }

    if (starPoints) {
      scene.remove(starPoints);
      starGeo.dispose();
    }
    starGeo = new T.BufferGeometry();
    // Three.js uses position for the count. The shader reads the same GPU buffer.
    starGeo.setAttribute('position', new T.BufferAttribute(hi, 3));
    starGeo.setAttribute('aPosHi', starGeo.getAttribute('position'));
    starGeo.setAttribute('aPosLo', new T.BufferAttribute(lo, 3));
    starGeo.setAttribute('aCol', new T.BufferAttribute(col, 3));
    starGeo.setAttribute('aMeta', new T.BufferAttribute(meta, 4));
    starGeo.setAttribute('aMagIdx', new T.BufferAttribute(magIdx, 2));
    starPoints = new T.Points(starGeo, starMat);
    starPoints.name = `Gaia DR4 runlist (${N} stars)`;
    starPoints.frustumCulled = false;
    starPoints.renderOrder = 10;
    starPoints.visible = starMat.uniforms.uReveal.value > 0.001;
    scene.add(starPoints);

    // setWalkableStars has already prepared the rays for the interactive layer.
    if (!walkableEntries.length) rebuildUncertaintyRays(cat);
    // Picking and projections use the indexed entries. The source columns can
    // now be collected, whilst the geometry keeps its attributes for restoration.
    const { mode, count, highlightIndices, pickableIndices } = cat;
    catalog = { mode, count, highlightIndices, pickableIndices };
  }

  // The release waits for the real catalogue before its first draw. Build the
  // deterministic preview only if there is no release catalogue or loading fails.
  if (!deferCatalog) applyCatalog(buildPreviewCatalog(cases));

  // Optional async upgrade to real exported catalog.bin + catalog-meta.json (zero 404 via config flag)
  async function tryLoadRealCatalog(dataRoot, hasReleaseCatalog, updatedCases, shortlist = []) {
    if (!hasReleaseCatalog) return false;
    try {
      const metaRes = await fetch(dataRoot + 'catalog-meta.json');
      if (!metaRes.ok) return false;
      const meta = await metaRes.json();
      const binRes = await fetch(dataRoot + 'catalog.bin');
      if (!binRes.ok) return false;
      const buf = await binRes.arrayBuffer();
      applyCatalog(parseBinaryCatalog(buf, meta, updatedCases || cases, shortlist));
      return true;
    } catch {
      return false;
    } finally {
      if (!catalog) applyCatalog(buildPreviewCatalog(cases));
    }
  }

  const _proj = new T.Vector3();
  const _camHi = [0, 0];
  const _camLo = [0, 0];
  let galaxyScale = 1;
  // Frames in a row that ray-marched the galaxy. GPU timer results describe earlier frames (the timer ring
  // holds 8 and the last reading stays until a new one arrives), so readings count only after this many
  // marched frames in a row: a reused frame is cheaper than the march it stands for.
  let galaxyMarchRun = 0;
  const GALAXY_READING_LAG = 10;
  let galaxyReadingsStale = false;
  // After a move with the factor below 1, a view at rest keeps marching every frame while the governor
  // looks for room to raise it, as every frame did before rest reuse existed. Reuse starts once the factor
  // is 1, two windows in a row show no room, or no readings come (a locked cadence, a hidden tab). A pause in
  // measuring (a governor lock, a locked cadence) resumes once it ends; only the two-window stop lasts until
  // the next move.
  let galaxyRestMeasure = false;
  let galaxyRestTight = 0;
  let galaxyRestDone = false;
  // Galaxy volume load governor. The warped Milky Way volume is ray-marched into an offscreen target of
  // ~720 lines and costs 9-13 ms per frame on mid-range GPUs (R9 200 class at 1080p). During the long
  // galaxy flights that pushes the frame past one vsync, so playback alternates between 60 and 30 fps.
  // The stage's resolution budget only reacts below 30 fps and never sees this judder. The governor
  // lowers only this soft volume target in small steps while frames keep missing (GPU timer when the
  // browser exposes one, otherwise the share of frames that took longer than 22 ms) and raises it
  // again with hysteresis once there is headroom. Fast GPUs never leave factor 1. `fixed` pins the
  // factor for diagnostics.
  const galaxyGov = {
    factor: 1, min: 0.72, fixed: 0, steps: 0, active: false,
    clock: 0, winT: 0, winN: 0, winSlow: 0, winGpu: 0, winGpuN: 0,
    calm: 0, holdUntil: 0, probeAt: -1, lockUntil: 0, lockMs: 20000
  };
  // listen = false: the readings describe frames that did not march the volume. Such a frame only
  // advances the clock (holds and locks run in wall time) and drops the open window and the calm count,
  // which would otherwise mix in readings of an earlier view.
  // Returns the verdict of a window that closed: true room to raise, false no room; otherwise undefined.
  function governGalaxy(frameMs, gpuMs, listen = true) {
    const g = galaxyGov;
    if (g.fixed > 0) { g.factor = clamp(g.fixed, 0.5, 1); return; }
    // Long gaps are stalls, seeks or hidden tabs, not GPU load.
    if (!(frameMs > 0) || frameMs > 120) return;
    g.clock += frameMs;
    if (!listen) {
      g.winT = g.winN = g.winSlow = g.winGpu = g.winGpuN = g.calm = 0;
      return;
    }
    g.winT += frameMs;
    g.winN++;
    if (frameMs > 22) g.winSlow++;
    if (gpuMs > 0) { g.winGpu += gpuMs; g.winGpuN++; }
    if (g.winT < 1000) return;
    const slow = g.winSlow / g.winN;
    const gpu = g.winGpuN * 2 >= g.winN ? g.winGpu / g.winGpuN : 0;
    g.winT = g.winN = g.winSlow = g.winGpu = g.winGpuN = 0;
    const over = gpu > 0 ? gpu > 14.8 : slow >= 0.12;
    if (over) {
      g.calm = 0;
      // Inside the hold after a step the window has no verdict yet.
      if (g.clock < g.holdUntil) return;
      if (g.factor <= g.min) return false;
      // A raise that brought the judder back within 4 s means the last step is out of reach for a while.
      if (g.probeAt >= 0 && g.clock - g.probeAt < 4000) {
        g.lockUntil = g.clock + g.lockMs;
        g.lockMs = Math.min(g.lockMs * 2, 120000);
      }
      g.probeAt = -1;
      g.factor = Math.max(g.min, g.factor * 0.9);
      g.steps++;
      g.holdUntil = g.clock + 1000;
      return false;
    }
    if (g.factor >= 1) return false;
    const roomy = gpu > 0 ? gpu < 11.0 : slow < 0.02;
    g.calm = roomy ? g.calm + 1 : 0;
    if (g.calm >= (gpu > 0 ? 3 : 8) && g.clock >= g.lockUntil) {
      g.factor = Math.min(1, g.factor / 0.9);
      if (g.factor > 0.995) g.factor = 1;
      g.steps++;
      g.calm = 0;
      g.probeAt = gpu > 0 ? -1 : g.clock;
      g.holdUntil = g.clock + 1500;
    }
    return roomy;
  }
  let galaxyOpacity = 0;
  let galaxyVol = 1;
  let galaxyStars = 1;
  let nebulaeOpacity = 0;
  const _hlPool = [];
  const _hlOut = [];
  // A non-enumerable revision lets the map reuse its labels without
  // changing the list of projected points or comparing each star twice.
  Object.defineProperty(_hlOut, 'mapLayoutVersion', {value:0, writable:true});
  const _ctxPool = [];
  const neighbours = [...ESA_CONTEXT,...DWARFS.map(item=>({...item,kind:'dwarf'}))];
  const homePin = {id:'HOME',lm:{kind:'home'},visible:true,x:0,y:0,depth:0};
  const skyPin = {id:'CMB',lm:{kind:'sky'},visible:true,x:0,y:0,depth:0};
  const _ctxOut = [];
  const _clusterPool = [];
  const _clusterOut = [];
  const _giantPool = [];
  const _giantOut = [];
  const _sunProj = { visible: false, x: 0, y: 0 };

  function syncCameraRTE(camX, camY, camZ, camera) {
    // The survey camera can be hundreds of units from the origin while a
    // resolved nucleus is less than a millionth of a unit from the eye.
    // Keep the full position for view transforms, ray casting and nearby
    // objects. Only the star shaders need two single precision vectors.
    const hi = starMat.uniforms.uCamHi.value;
    const lo = starMat.uniforms.uCamLo.value;
    setRelativeEye(camera, hi, lo, camX, camY, camZ);
    walkableMat.uniforms.uCamHi.value.copy(hi);
    walkableMat.uniforms.uCamLo.value.copy(lo);
  }

  return {
    scene,
    get catalog() { return catalog; },
    get walkableEntries() { return walkableEntries; },
    get visibleWalkableCount() { return visibleWalkableEntries.length; },
    setWalkableStars,
    setWalkableFilter,
    applyCatalog,
    tryLoadRealCatalog,
    prefetchNebulae(upload) { nebulae.prefetch(upload); },
    setState(params) {
      const u = starMat.uniforms;
      if (params.reveal !== undefined) {
        u.uReveal.value = params.reveal;
        if (starPoints) starPoints.visible = params.reveal > 0.001;
      }
      if (params.filterArtefacts !== undefined) u.uFilterArtefacts.value = params.filterArtefacts;
      if (params.filterKnown !== undefined) u.uFilterKnown.value = params.filterKnown;
      if (params.filterTierA !== undefined) u.uFilterTierA.value = params.filterTierA;
      if (params.filterTierAUnknown !== undefined) u.uFilterTierAUnknown.value = params.filterTierAUnknown;
      if (params.filterDeep !== undefined) u.uFilterDeep.value = params.filterDeep;
      if (params.filterExo !== undefined) u.uFilterExo.value = params.filterExo;
      if (params.filterHighlights !== undefined) u.uFilterHighlights.value = params.filterHighlights;
      if (params.docReopen !== undefined) u.uDocReopen.value = params.docReopen;
      if (params.docDim !== undefined) u.uDocDim.value = params.docDim;
      if (params.bucketFocus !== undefined) u.uBucketFocus.value.set(params.bucketFocus[0], params.bucketFocus[1], params.bucketFocus[2]);
      if (params.scanWave !== undefined) u.uScanWave.value.set(params.scanWave[0], params.scanWave[1]);
      if (params.mapMode !== undefined) {
        u.uMapMode.value = params.mapMode;
        const wOn = walkableEntries.length > 0 && params.mapMode >= 0;
        u.uWalkableActive.value = wOn ? 1 : 0;
        if (walkablePoints) {
          walkableMat.uniforms.uOpacity.value = wOn ? (params.walkableOpacity ?? 1.0) : 0.0;
          walkableMat.uniforms.uSizeScale.value = params.walkableSizeScale ?? 1.0;
          walkablePoints.visible = walkableMat.uniforms.uOpacity.value > 0.002;
        }
      }
      if (params.walkableOpacity !== undefined && walkablePoints) {
        walkableMat.uniforms.uOpacity.value = params.walkableOpacity;
        walkablePoints.visible = params.walkableOpacity > 0.002;
      }
      if (params.walkableSizeScale !== undefined) {
        walkableMat.uniforms.uSizeScale.value = params.walkableSizeScale;
      }
      if (params.selectedIdx !== undefined) {
        u.uSelectedIdx.value = params.selectedIdx;
        walkableMat.uniforms.uSelectedIdx.value = params.selectedIdx;
      }
      if (params.hoveredIdx !== undefined) {
        u.uHoveredIdx.value = params.hoveredIdx;
        walkableMat.uniforms.uHoveredIdx.value = params.hoveredIdx;
      }
      if (params.swarmAlpha !== undefined) {
        swarmMat.uniforms.uAlpha.value = params.swarmAlpha;
        swarmPts.visible = params.swarmAlpha > 0.002;
      }
      if (params.raysAlpha !== undefined) {
        raysGroup.visible = params.raysAlpha > 0.005;
        for (const ch of raysGroup.children) ch.material.opacity = params.raysAlpha * 0.58;
      }
      if (params.galaxyOpacity !== undefined) galaxyOpacity = params.galaxyOpacity;
      if (params.tileOpacity !== undefined) tileMosaic.update(params.tileOpacity, params.tileProgress || 0, params.time || 0, params.viewH || 914);
      if (params.gridOpacity !== undefined) grid.update(params.gridOpacity, params.camDistToSun ?? 1, params.solarApproach, params.solarDiameter);
      if (params.warpOpacity !== undefined) warpOverlay.update(params.warpOpacity, params.time || 0, params.viewH || 914);
      if (params.asteroidOpacity !== undefined) asteroidSweep.update(params.asteroidOpacity, params.time || 0);
      if (params.contextVisible !== undefined) esaContext.update(params.contextVisible, params.time || 0, params.viewH || 914);
      if (params.giantsVisible !== undefined) giantsVisible = !!params.giantsVisible;
      if (params.realGalaxiesVisible !== undefined) {
        const on=!!params.realGalaxiesVisible;
        if(on&&!realGalVisible)survey.ensure(true);
        realGalVisible=on;
      }
      if (params.nebulaeOpacity !== undefined) {
        nebulaeOpacity = params.nebulaeOpacity;
        if (nebulaeOpacity <= 0.002) nebulae.group.visible = false;
      }
    },
    update({ camX, camY, camZ, time, camera, dimensions, explore = false, cssHeight, localView=false, opening=null, story=false, deepFieldGain = 0, galaxyOp = 1, galaxyVolume = 1, galaxyStarGain = 1, localGroupOp = null, nebulaeOp = null, beyondGain = 0, beyondWave = 1 }) {
      syncCameraRTE(camX, camY, camZ, camera);
      starMat.uniforms.uH.value = dimensions.y;
      starMat.uniforms.uTime.value = time;
      walkableMat.uniforms.uH.value = dimensions.y;
      walkableMat.uniforms.uTime.value = time;
      walkableMat.uniforms.uExplore.value=explore?1:0;
      swarmMat.uniforms.uH.value = dimensions.y;
      const camDistGC = Math.hypot(camX, camY, camZ);
      giantMat.uniforms.uTime.value = time;
      giantMat.uniforms.uH.value = dimensions.y;
      giantMat.uniforms.uCamR.value = camDistGC;
      giantMat.uniforms.uGain.value = (giantsVisible && (galaxyOp > 0.05 || deepFieldGain > 0.05)) ? 1.0 : 0.0;
      giantPts.visible = giantMat.uniforms.uGain.value > 0.01;
      // Only observational catalogue glyphs remain in Survey Only. This is
      // an Explore choice, never a global filter on the film or Star Map.
      const pure=explore&&realGalVisible;
      const charted=explore&&!!(chart.current||chart.aim.model||chart.aim.current?.aligned)&&!pure;
      const showDeep=deepFieldGain>.002||charted;
      if(pure||(showDeep&&(camDistGC>18||explore)))survey.ensure();
      const loadFade=survey.fade;
      // At cosmic distances every light belongs to a catalogue entry.
      // Keep the angular gaps and the different radial selection functions.
      if(opening)surveyFrame.position.copy(opening.origin);
      else surveyFrame.position.set(0,0,0);
      const overview=smooth(R_CMB+4,R_CMB+790,camDistGC);
      const compression=survey.compression(!localView,explore&&showDeep&&!pure);
      const local=charted?0:explore?1-compression*smooth(24,76,camDistGC):opening?.local||0;
      const sceneGain=explore?smooth(.61,1.8,camDistGC)*(.32+.48*smooth(5,55,camDistGC)+.42*smooth(52,127,camDistGC)):smooth(6,23,camDistGC)*1.38;
      const gain=loadFade*(pure?1:showDeep?Math.max(charted?.42:0,sceneGain*(1-.53*local)):0);
      const clusterGain=gain*(pure?1:explore?(1-local)*smooth(24,56,camDistGC)*1.24:smooth(20,48,camDistGC));
      const farWeight=(1-local)*smooth(47,126,camDistGC)*(.42-.27*smooth(360,650,camDistGC))*(1-smooth(700,1420,camDistGC));
      // The navigation symbols live only in the interactive survey.
      // Use CSS pixels to keep them steady across resolution changes.
      const guide=explore&&showDeep&&!pure?(1-local)*(1-smooth(445,560,camDistGC)):0;
      survey.draw(dimensions.y,gain,clusterGain*(pure?1:1-.89*overview),pure,local,
        pure?0:overview,farWeight,story&&!!opening&&!explore,guide,cssHeight);
      const resolved=chart.sample(camera,dimensions.y,charted);
      virgo.update(camera,dimensions.y,pure?0:clusterGain*(opening?.virgo??1)*(1-resolved));
      // The false-colour Planck horizon belongs to the wide view. Fade
      // only that backdrop as the selected catalogue source resolves.
      const obsVis = showDeep && !pure && camDistGC > 36 && resolved < 1;
      obsGroup.visible = obsVis;
      if (obsVis) {
        if (!cmbTex && !cmbPromise) void ensureCmbTexture();
        const cmbAlpha=explore?(1-resolved)*smooth(229,428,camDistGC)*(1-.55*smooth(2500,4000,camDistGC))
          :smooth(210,470,camDistGC)*(1-.15*smooth(2700,4600,camDistGC));
        const cmbOut = smooth(R_CMB - 28, R_CMB + 716, camDistGC);
        cmbMesh.visible=cmbAlpha>.0001;
        cmbHaloMesh.visible=!explore&&cmbAlpha>.0001&&cmbOut>.0001;
        cmbMat.uniforms.uAlpha.value = cmbAlpha;
        cmbMat.uniforms.uOutside.value = cmbOut;
        cmbMat.uniforms.uExplore.value = explore?1:0;
        cmbHaloMat.uniforms.uAlpha.value = cmbAlpha;
        cmbHaloMat.uniforms.uOutside.value = cmbOut;
        const bVis = !explore && beyondGain > 0.002 && cmbOut > 0.05;
        beyondPts.visible = bVis;
        if (bVis) {
          beyondMat.uniforms.uGain.value = beyondGain * cmbOut;
          beyondMat.uniforms.uWave.value = clamp(beyondWave, 0, 1);
          beyondMat.uniforms.uH.value = dimensions.y;
          beyondMat.uniforms.uCamGC.value.set(camX, camY, camZ);
        }
      }
      // Linear neighbourhood landmarks cannot share the same scale as a
      // close view on the compressed chart.
      galaxyOp*=1-resolved;
      galaxyOpacity = galaxyOp;
      galaxyVol = galaxyVolume;
      galaxyStars = galaxyStarGain;
      galaxy.root.visible = !pure && galaxyOp > 0.005 && camDistGC < 190;
      const govF = galaxyGov.factor;
      galaxyScale = clamp((lean ? 460 : 720) * govF / dimensions.y, Math.max(0.25, 0.44 * govF), 0.86);
      // Hide distracting neighbour galaxies whenever the camera is focused on the Milky Way (unless overridden).
      const autoLgOp = smooth(2.6, 4.8, camDistGC) * clamp(galaxyOp * 1.05, 0, 1);
      localGroup.update(pure?0:(localGroupOp ?? autoLgOp)*(1-resolved), camX, camY, camZ, camDistGC, camera, dimensions.y);
      if (nebulaeOp !== null) nebulaeOpacity = nebulaeOp;
      nebulae.update(pure?0:nebulaeOpacity*(1-resolved), camera, camX, camY, camZ, explore);
    },
    // reuse = false: the caller needs every frame marched (see the resolution budget in engine.js).
    get pendingVisuals(){return nebulae.loading||survey.changingScale||(survey.status.loaded&&survey.fade<1)},
    before(time, { renderer, camera, dimensions, frameMs = 0, gpuMs = 0, reuse = true, settled = false }) {
      galaxyGov.active = galaxy.root.visible && galaxy.volume.visible;
      if (!galaxy.root.visible) { galaxyMarchRun = 0; galaxyReadingsStale = false; return; }
      const d = camera.position.length();
      const q = lean ? 0.78 : (d < 6.0 ? 1.0 : 0.88);
      galaxy.sample(time, camera, { opacity: galaxyOpacity, volume: galaxyVol, stars: galaxyStars, quality: q });
      // Keep the full device profile at rest, independently of the last
      // flight's timing. A diagnostic fixed resolution always takes priority.
      const precise=settled&&galaxyGov.fixed<=0;
      if(precise){
        galaxyScale=clamp((lean?460:720)/dimensions.y,.44,.86);
        galaxyRestMeasure=false;
        frameMs=0;
      }
      galaxy.prepare(renderer, camera, dimensions.x, dimensions.y, galaxyScale, reuse && !galaxyRestMeasure);
      // Only readings of marched frames steer the governor. It only sets next frame's galaxyScale, so it
      // may run after prepare; a pinned factor applies on every frame.
      const g = galaxyGov;
      const visible = galaxy.volume.visible;
      const marched = visible && galaxy.marched;
      g.active = marched;
      const verdict = visible ? governGalaxy(frameMs, gpuMs, galaxyMarchRun >= GALAXY_READING_LAG) : undefined;
      galaxyMarchRun = marched ? galaxyMarchRun + 1 : 0;
      galaxyReadingsStale = visible && galaxyMarchRun < GALAXY_READING_LAG;
      if (!galaxy.resting) galaxyRestDone = false;
      if (!visible || !(frameMs > 0) || g.fixed > 0 || g.factor >= 1 || g.clock < g.lockUntil) galaxyRestMeasure = false;
      else if (!galaxy.resting) { galaxyRestMeasure = true; galaxyRestTight = 0; }
      else if (!galaxyRestMeasure) { if (!galaxyRestDone) { galaxyRestMeasure = true; galaxyRestTight = 0; } }
      else if (verdict === true) galaxyRestTight = 0;
      else if (verdict === false && ++galaxyRestTight >= 2) { galaxyRestMeasure = false; galaxyRestDone = true; }
    },
    // A return to this scene: the GPU readings of the next frames describe the scene before it.
    resetGalaxyReadings() { galaxyMarchRun = 0; galaxyReadingsStale = galaxy.root.visible && galaxy.volume.visible; },
    get galaxyGovernor() { return galaxyGov; },
    // True while GPU readings may still describe frames that reused the galaxy march (cheaper than playback).
    get galaxyReadingsStale() { return galaxyReadingsStale; },
    projectHighlights(camera, width, height, camX, camY, camZ,featuredOnly=false) {
      const last = projectedView;
      if (last.valid && last.featuredOnly===featuredOnly && width === last.width && height === last.height &&
          camX === last.x && camY === last.y && camZ === last.z && camera.near === last.near &&
          last.view.equals(camera.matrixWorldInverse) && last.projection.equals(camera.projectionMatrix)) {
        return _hlOut;
      }
      if (!catalog) { _hlOut.length = 0; _hlOut.mapLayoutVersion = 0; return _hlOut; }
      last.near = camera.near;
      last.view.copy(camera.matrixWorldInverse);
      last.projection.copy(camera.projectionMatrix);
      last.width = width; last.height = height;
      last.x = camX; last.y = camY; last.z = camZ;
      last.valid = true;
      last.featuredOnly=featuredOnly;
      const list = featuredOnly ? highlights : walkableEntries.length ? visibleWalkableEntries : (catalog.highlightIndices || []);
      _hlOut.mapLayoutVersion++;
      return projectVisibleStars(list, last, _hlPool, _hlOut, _proj);
    },
    projectSun(camera, width, height, camX, camY, camZ) {
      const rx = SOLAR_X - camX, ry = SOLAR_Y - camY, rz = SOLAR_Z - camZ;
      const e = camera.matrixWorldInverse.elements;
      const vx = e[0] * rx + e[4] * ry + e[8] * rz;
      const vy = e[1] * rx + e[5] * ry + e[9] * rz;
      const vz = e[2] * rx + e[6] * ry + e[10] * rz;
      if (vz >= -0.0001) {
        _sunProj.visible = false;
        _sunProj.x = 0;
        _sunProj.y = 0;
        return _sunProj;
      }
      _proj.set(vx, vy, vz).applyMatrix4(camera.projectionMatrix);
      _sunProj.visible = Math.abs(_proj.x) < 1.05 && Math.abs(_proj.y) < 1.05;
      _sunProj.x = (_proj.x * 0.5 + 0.5) * width;
      _sunProj.y = (-_proj.y * 0.5 + 0.5) * height;
      return _sunProj;
    },
    projectContext(camera, width, height, camX, camY, camZ, { galaxiesOnly = false, satellitesOnly = false, includeGalaxies = true, explore = false } = {}) {
      _ctxOut.length = 0;
      const e = camera.matrixWorldInverse.elements;
      const projMat = camera.projectionMatrix;
      let outIdx = 0;
      const items=explore?neighbours:ESA_CONTEXT;
      for (let i = 0; i < items.length; i++) {
        const lm = items[i];
        if (satellitesOnly) {
          if (lm.id !== 'LMC' && lm.id !== 'SMC') continue;
        } else if (galaxiesOnly) {
          if (lm.kind !== 'galaxy') continue;
        } else if (!includeGalaxies && lm.kind === 'galaxy') {
          continue;
        }
        let slot = _ctxPool[outIdx];
        if (!slot) {
          slot = { id: '', visible: false, x: 0, y: 0, depth: 0, lm: null };
          _ctxPool[outIdx] = slot;
        }
        outIdx++;
        slot.id = lm.id;
        slot.lm = lm;
        const rx = lm.x - camX, ry = lm.y - camY, rz = lm.z - camZ;
        const vx = e[0] * rx + e[4] * ry + e[8] * rz;
        const vy = e[1] * rx + e[5] * ry + e[9] * rz;
        const vz = e[2] * rx + e[6] * ry + e[10] * rz;
        if (vz >= -camera.near) { slot.visible = false; _ctxOut.push(slot); continue; }
        _proj.set(vx, vy, vz).applyMatrix4(projMat);
        const sx = (_proj.x * 0.5 + 0.5) * width;
        const sy = (-_proj.y * 0.5 + 0.5) * height;
        slot.visible = sx >= -40 && sx <= width + 40 && sy >= -40 && sy <= height + 40 && _proj.z >= -1 && _proj.z <= 1;
        slot.x = sx;
        slot.y = sy;
        slot.depth = -vz;
        _ctxOut.push(slot);
      }
      return _ctxOut;
    },
    projectHome(camera, width, height, camX, camY, camZ, padding) {
      const beacon = this.projectMilkyWayBeacon(camera, width, height, camX, camY, camZ, padding);
      if (!beacon.onScreen) return null;
      const outside = beacon.distUnits>R_CMB*1.1;
      const item=outside?skyPin:homePin;
      const offset=outside?Math.min(.23*height,.19*width,.25*height*camera.projectionMatrix.elements[5]*R_CMB/beacon.distUnits):0;
      item.x=beacon.x-offset;item.y=beacon.y+offset*.55;item.depth=beacon.distUnits;
      return item;
    },
    projectCosmicLandmarks(camera, width, height, camX, camY, camZ) {
      _clusterOut.length = 0;
      const camDistGC = Math.hypot(camX, camY, camZ);
      const e = camera.matrixWorldInverse.elements;
      const projMat = camera.projectionMatrix;
      let outIdx = 0;
      for (let i = 0; i < COSMIC_LANDMARKS.length; i++) {
        const lm = COSMIC_LANDMARKS[i];
        if (camDistGC < lm.minD || camDistGC > lm.maxD) continue;
        const rx = lm.x - camX, ry = lm.y - camY, rz = lm.z - camZ;
        const distLm = Math.hypot(rx, ry, rz);
        if (distLm < 6) continue;
        const vx = e[0] * rx + e[4] * ry + e[8] * rz;
        const vy = e[1] * rx + e[5] * ry + e[9] * rz;
        const vz = e[2] * rx + e[6] * ry + e[10] * rz;
        if (vz >= -0.01) continue;
        _proj.set(vx, vy, vz).applyMatrix4(projMat);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * width;
        const sy = (-_proj.y * 0.5 + 0.5) * height;
        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;
        let slot = _clusterPool[outIdx];
        if (!slot) {
          slot = { id: '', visible: true, x: 0, y: 0, depth: 0, lm: null };
          _clusterPool[outIdx] = slot;
        }
        outIdx++;
        slot.id = `CL_${lm.id}`;
        slot.visible = true;
        slot.x = sx;
        slot.y = sy;
        slot.depth = -vz;
        if (slot.lm?.id !== slot.id) slot.lm = {
          id: `CL_${lm.id}`,
          kind: 'cluster',
          nonClickable: false,
          shortId: lm.label,
          publicId: lm.label,
          headlineMetric: lm.sub.split(' · ')[0] || '',
          shortName: lm.sub
        };
        _clusterOut.push(slot);
      }
      return _clusterOut;
    },
    projectGiantLandmarks(camera, width, height, camX, camY, camZ, { maxDomain = 'all' } = {}) {
      _giantOut.length = 0;
      const camDistGC = Math.hypot(camX, camY, camZ);
      const e = camera.matrixWorldInverse.elements;
      const projMat = camera.projectionMatrix;
      let outIdx = 0;
      for (let i = 0; i < GIANT_WORLD_LANDMARKS.length; i++) {
        const g = GIANT_WORLD_LANDMARKS[i];
        if (maxDomain === 'mw' && g.domain === 'cosmic' && camDistGC < 18) continue;
        if (camDistGC < g.minD || camDistGC > g.maxD) continue;
        const rx = g.x - camX, ry = g.y - camY, rz = g.z - camZ;
        const distG = Math.hypot(rx, ry, rz);
        if (g.domain === 'cosmic' && distG < 8) continue;
        const vx = e[0] * rx + e[4] * ry + e[8] * rz;
        const vy = e[1] * rx + e[5] * ry + e[9] * rz;
        const vz = e[2] * rx + e[6] * ry + e[10] * rz;
        if (vz >= -0.005) continue;
        _proj.set(vx, vy, vz).applyMatrix4(projMat);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * width;
        const sy = (-_proj.y * 0.5 + 0.5) * height;
        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;
        let slot = _giantPool[outIdx];
        if (!slot) {
          slot = { id: '', visible: true, x: 0, y: 0, depth: 0, lm: null };
          _giantPool[outIdx] = slot;
        }
        outIdx++;
        slot.id = g.id;
        slot.visible = true;
        slot.x = sx;
        slot.y = sy;
        slot.depth = -vz;
        if (slot.lm?.id !== slot.id) slot.lm = {
          id: g.id,
          kind: 'giant',
          giantId: g.giantId,
          nonClickable: false,
          shortId: `★ ${g.name}`,
          publicId: g.name,
          headlineMetric: `${g.diamLabel.replace(/\s*\(.*/, '')} · #${g.rank}`,
          shortName: `${g.locLabel} · ${g.distLabel}`
        };
        _giantOut.push(slot);
      }
      return _giantOut;
    },
    getGiantLandmark(id) {
      return GIANT_WORLD_LANDMARKS.find(g => g.id === id) || null;
    },
    pickHighlight(clientX, clientY, camera, width, height, camX, camY, camZ, maxPx = 22, includeContext = false) {
      // Keep the full reach previously available to featured stars for
      // every source. The nearest projected centre wins within that radius.
      let best = null, bestScore = (maxPx + 4) ** 2;
      const camDistGC = Math.hypot(camX, camY, camZ);
      const e = camera.matrixWorldInverse.elements;
      const projMat = camera.projectionMatrix;
      const list = camDistGC > 10 ? [] : (walkableEntries.length ? visibleWalkableEntries : (catalog?.pickableIndices || catalog?.highlightIndices || []));
      for (const h of list) {
        const rx = h.x - camX, ry = h.y - camY, rz = h.z - camZ;
        const vx = e[0] * rx + e[4] * ry + e[8] * rz;
        const vy = e[1] * rx + e[5] * ry + e[9] * rz;
        const vz = e[2] * rx + e[6] * ry + e[10] * rz;
        if (vz >= -0.0001) continue;
        _proj.set(vx, vy, vz).applyMatrix4(projMat);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * width;
        const sy = (-_proj.y * 0.5 + 0.5) * height;
        const d2 = (sx-clientX)**2 + (sy-clientY)**2;
        if (d2 < bestScore) {
          bestScore = d2;
          best = { id: h.caseObj.id, x: sx, y: sy, caseObj: h.caseObj, index: h.index };
        }
      }
      // Our Sun (Sol) is ALWAYS clickable inside/near the Milky Way.
      if (camDistGC <= 10) {
        const rx = SUN_LANDMARK.x - camX, ry = SUN_LANDMARK.y - camY, rz = SUN_LANDMARK.z - camZ;
        const vx = e[0] * rx + e[4] * ry + e[8] * rz;
        const vy = e[1] * rx + e[5] * ry + e[9] * rz;
        const vz = e[2] * rx + e[6] * ry + e[10] * rz;
        if (vz < -0.0001) {
          _proj.set(vx, vy, vz).applyMatrix4(projMat);
          if (_proj.z >= -1 && _proj.z <= 1) {
            const sx = (_proj.x * 0.5 + 0.5) * width;
            const sy = (-_proj.y * 0.5 + 0.5) * height;
            const d2 = (sx-clientX)**2 + (sy-clientY)**2;
            if (d2 < Math.max(28, maxPx * 0.75)**2 && d2 < bestScore) {
              bestScore = d2;
              best = { id: SUN_LANDMARK.id, x: sx, y: sy, caseObj: SUN_LANDMARK, index: -2, isContext: true, isHome: true };
            }
          }
        }
      }
      if (includeContext && camDistGC <= 18) {
        for (const lm of ESA_CONTEXT) {
          if (lm.nonClickable) continue;
          const rx = lm.x - camX, ry = lm.y - camY, rz = lm.z - camZ;
          const vx = e[0] * rx + e[4] * ry + e[8] * rz;
          const vy = e[1] * rx + e[5] * ry + e[9] * rz;
          const vz = e[2] * rx + e[6] * ry + e[10] * rz;
          if (vz >= -0.0001) continue;
          _proj.set(vx, vy, vz).applyMatrix4(projMat);
          const sx = (_proj.x * 0.5 + 0.5) * width;
          const sy = (-_proj.y * 0.5 + 0.5) * height;
          const d2 = (sx-clientX)**2 + (sy-clientY)**2;
          if (d2 < 22*22 && d2 < bestScore) {
            bestScore = d2;
            best = { id: lm.id, x: sx, y: sy, caseObj: lm, index: -1, isContext: true };
          }
        }
      }
      return best;
    },
    projectMilkyWayBeacon(camera, width, height, camX, camY, camZ, padBottom = 118) {
      const e = camera.matrixWorldInverse.elements;
      const rx = -camX, ry = -camY, rz = -camZ;
      const distUnits = Math.hypot(rx, ry, rz);
      const vx = e[0] * rx + e[4] * ry + e[8] * rz;
      const vy = e[1] * rx + e[5] * ry + e[9] * rz;
      const vz = e[2] * rx + e[6] * ry + e[10] * rz;
      const inFront = vz < -0.001;
      _proj.set(vx, vy, inFront ? vz : -Math.abs(vz) - 0.001).applyMatrix4(camera.projectionMatrix);
      let nx = _proj.x, ny = _proj.y;
      // A target to the right of the rear pole is still reached by
      // turning right. At the exact pole either direction is equivalent.
      if(!inFront&&Math.abs(nx)+Math.abs(ny)<1e-10)nx=2;
      const padX = 72, padTop = 92;
      const sx = (nx * 0.5 + 0.5) * width;
      const sy = (-ny * 0.5 + 0.5) * height;
      const onScreen = inFront && sx >= padX && sx <= width - padX && sy >= padTop && sy <= height - padBottom;
      const cx = width * 0.5, cy = height * 0.5;
      const dx = sx - cx, dy = sy - cy;
      const angle = Math.atan2(dy, dx);
      if (onScreen) {
        _mwBeaconOut.x = sx; _mwBeaconOut.y = sy;
      } else {
        const hw = Math.max(40, width * 0.5 - padX);
        const hh = Math.max(40, (dy > 0 ? (height - padBottom - cy) : (cy - padTop)));
        const s = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh, 1e-4);
        _mwBeaconOut.x = clamp(cx + dx * s, padX, width - padX);
        _mwBeaconOut.y = clamp(cy + dy * s, padTop, height - padBottom);
      }
      _mwBeaconOut.onScreen = onScreen;
      _mwBeaconOut.angle = angle;
      _mwBeaconOut.distUnits = distUnits;
      return _mwBeaconOut;
    },
    getCosmicLandmark(id) {
      const clean = String(id || '').replace(/^CL_/, '');
      return COSMIC_LANDMARKS.find(l => l.id === clean) || null;
    },
    chart,
    renderPlate:(renderer,field,canvas,signal)=>renderPlate(renderer,localGroup,field,canvas,signal),
    get realGalaxiesInfo() { return survey.status; },
    preloadCmb: ensureCmbTexture,
    dispose() {
      if(cosmosDisposed)return;
      cosmosDisposed=true;
      giantGeo.dispose(); giantMat.dispose();
      virgo.dispose();
      chart.dispose();
      survey.dispose();
      cmbGeo.dispose(); cmbMat.dispose();
      cmbHaloGeo.dispose(); cmbHaloMat.dispose();
      beyondGeo.dispose(); beyondMat.dispose();
      if (cmbTex) cmbTex.dispose();
      cmbTex=cmbPromise=cmbMat.uniforms.uCmb.value=null;
      galaxy.dispose();
      tileMosaic.dispose();
      grid.dispose();
      warpOverlay.dispose();
      asteroidSweep.dispose();
      localGroup.dispose();
      esaContext.dispose();
      nebulae.dispose();
      swarmGeo.dispose(); swarmMat.dispose();
      if (starGeo) starGeo.dispose();
      starMat.dispose();
      if (walkableGeo) walkableGeo.dispose();
      walkableMat.dispose();
      while (raysGroup.children.length) {
        const ch = raysGroup.children.pop();
        ch.geometry?.dispose?.();
        ch.material?.dispose?.();
      }
    }
  };
}
