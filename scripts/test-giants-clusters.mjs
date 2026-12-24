// Run node --test scripts/test-giants-clusters.mjs offline.
// Add --catalogues after the script name without --test to check VizieR.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { matchShapes } from '../src/survey-detail.js';
import { createSurveyField } from '../src/survey-field.js';
import { decodeSurvey } from '../src/survey-catalogue.js';
import { QUIPU_OBSERVER, QUIPU_TRACERS, SLOAN_COUNT, SLOAN_TRACERS } from '../src/giant-tracers.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { buildScaleGiantsStage, SCALE_GIANTS_LIST } = await import('../src/stage-scale-giants.js');
const { setGlobalStarFilter } = await import('../src/star-assets.js');
const { equToGal } = await import('../src/config.js');
const { createOpeningFlight } = await import('../src/opening-flight.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;
const digest = data => createHash('sha256').update(data).digest('hex');

const asset = name => readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url));
const buffer = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const shape = asset('2mrs-shapes');
const raw = asset('real-galaxies');

test('each 2MRS shape follows the corresponding source row, including signed and missing values', () => {
  assert.equal(shape.toString('ascii', 0, 4), 'M2SH');
  assert.equal(shape.readUInt32LE(4), 1);
  assert.equal(shape.readUInt32LE(8), 43448);
  const sample = new Map([
    [871, [98, 102, 120, 4]],
    [18299, [94, 255, 255, -2]],
    [71862, [168, 78, 61, 6]],
    [72728, [137, 251, 223, -4]],
    [72744, [132, 254, 202, -5]],
    [72748, [131, 201, 0, -2]],
    [72766, [122, 244, 255, -2]],
    [73318, [90, 112, 134, 10]]
  ]);
  let h = 2166136261, pos = 16, missingPA = 0, missingRatio = 0, uninspected = 0;
  for (let p = 16; p < raw.length; p += 8) {
    if ((raw[p + 6] & 7) !== 1) continue;
    for (const x of raw.subarray(p, p + 8)) h = Math.imul(h ^ x, 16777619) >>> 0;
    const i = (p - 16) / 8;
    const t = shape.readInt8(pos + 3);
    if (sample.has(i)) {
      assert.deepEqual([...shape.subarray(pos, pos + 3), t], sample.get(i), 'RGAL ' + i);
      sample.delete(i);
    }
    if (shape[pos + 1] === 255) missingRatio++;
    if (shape[pos + 2] === 255) missingPA++;
    if (t === 98) uninspected++;
    pos += 4;
  }
  assert.equal(sample.size, 0);
  assert.equal(pos, shape.length);
  assert.equal(shape.readUInt32LE(12), h);
  assert.deepEqual([h, missingRatio, missingPA, uninspected], [0x33078326, 1, 102, 17607]);
  assert.equal(digest(shape), 'c6ddb8164b2e1c90a8dd839a9ebd64fa9d77ca36d52254b09f939d9d982005d3');
});

test('Ks aperture magnitudes and uncertainties follow the same 2MRS rows in millimagnitudes', () => {
  const photometry = asset('2mrs-ks');
  assert.equal(photometry.toString('ascii', 0, 4), 'M2KS');
  assert.deepEqual(photometry.subarray(4, 16), shape.subarray(4, 16));
  const sample = new Map([
    [871, [11028, 80]], [1484, [11754, 86]], [9021, [11520, 207]],
    [18299, [10097, 55]], [42734, [9380, 33]], [71735, [8145, 17]],
    [71862, [4471, 16]], [71915, [3948, 15]], [72728, [5896, 16]],
    [72744, [6333, 16]], [72748, [7385, 16]], [72766, [7353, 17]], [73318, [11478, 104]]
  ]);
  let offset = 16, sum = 0, errors = 0;
  for (let p = 16; p < raw.length; p += 8) {
    if ((raw[p + 6] & 7) !== 1) continue;
    const i = (p - 16) / 8;
    const m = photometry.readUInt16LE(offset), sigma = photometry[offset + 2];
    assert.ok(3948 <= m && m <= 11754);
    assert.ok(4 <= sigma && sigma <= 207);
    if (sample.has(i)) {
      assert.deepEqual([m, sigma], sample.get(i), 'RGAL ' + i);
      sample.delete(i);
    }
    // A display byte may approximate flux. The file preserves all source digits.
    const code = Math.round((12000 - m) * .031);
    const exactFlux = 10 ** ((11 - m / 1000) / 2.5);
    const displayFlux = 2 ** (1.328771238 * (code / 31 - 1));
    assert.ok(code >= 8 && code <= 250);
    assert.ok(Math.abs(displayFlux / exactFlux - 1) < .015);
    sum += m;
    errors += sigma;
    offset += 3;
  }
  assert.equal(sample.size, 0);
  assert.deepEqual([offset, sum, errors], [130360, 477908091, 2462537]);
  assert.equal(offset, photometry.length);
  assert.equal(digest(photometry), '01baf3f0380f1c30bbff1bea9a1d1eec41216ff087a1e416b81f56675f7ad7ee');
});

test('the 2MRS matcher rejects reordered sources, truncated data and damaged headers', () => {
  const { data } = decodeSurvey(buffer(raw), 'RGAL');
  const bytes = buffer(shape);
  const a = 4 * 871, b = 4 * 71735;
  const swapped = data.slice();
  swapped.set(data.subarray(b, b + 4), a);
  swapped.set(data.subarray(a, a + 4), b);
  assert.throws(() => matchShapes(bytes, swapped), /order/);
  assert.throws(() => matchShapes(bytes, data.subarray(0, -1)));
  assert.throws(() => matchShapes(bytes.slice(0, -4), data));
  for (const i of [0, 4, 8, 12]) {
    const bad = bytes.slice(0);
    new Uint8Array(bad)[i] ^= 1;
    assert.throws(() => matchShapes(bad, data));
  }
});

async function survey(t, rows = shape) {
  const files = new Map([
    ['real-galaxies.bin', raw], ['real-clusters.bin', asset('real-clusters')],
    ['2mrs-shapes.bin', rows], ['2mrs-ks.bin', asset('2mrs-ks')]
  ]);
  t.mock.method(globalThis, 'fetch', async name => ({
    ok: files.has(name), arrayBuffer: async () => buffer(files.get(name))
  }));
  const scene = new T.Scene();
  const layer = createSurveyField(scene, '', { details: true });
  t.after(() => layer.dispose());
  await layer.ensure();
  assert.equal(layer.status.loaded, true);
  assert.equal(layer.status.failed, false);
  layer.draw(720, 1, 1, false, 0);
  const item = scene.getObjectByName('Survey galaxies and quasars');
  assert.ok(item?.visible);
  return { item, status: layer.status };
}

test('a stale shape table leaves the original catalogue visible without misassigned profiles', async t => {
  const stale = Buffer.from(shape);
  stale[12] ^= 1;
  const { item, status } = await survey(t, stale);
  assert.equal(status.profiles, 0);
  assert.equal(status.partial, true);
  assert.equal(item.geometry.attributes.position.count, 97319);
  assert.equal(item.geometry.attributes.aShape, undefined);
  assert.equal(item.material.defaultAttributeValues.aShape[0], 255);
});

test('both 2MRS blocks retain their scale, orientation and signed types through the survey loader', async t => {
  const { item, status } = await survey(t);
  const attr = item.geometry.attributes.aShape;
  assert.equal(attr.itemSize, 4);
  assert.equal(attr.normalized, false);
  assert.equal(status.profiles, 43448);
  const shader = item.material.vertexShader.replace(/\s+/g, '');
  const scale = Number(shader.match(/exp2\(aShape\.x\*([\d.]+)\)/)?.[1]);
  const arcsec = Number(shader.match(/range\*\(a\/([\d.]+)\)\/d/)?.[1]);
  assert.match(shader, /aShape\.w>127\.\?aShape\.w-256\.:aShape\.w/);
  assert.match(shader, /type>=1\.&&type<=9\.\|\|type==20\./);
  assert.match(shader, /aShape\.y<254\.5&&aShape\.z<254\.5/);
  assert.match(shader, /\.5\*uH\*projectionMatrix\[1\]\[1\]\*range/);
  const floor = Number(shader.match(/max\(([\d.]+),axialRatio\)/)?.[1]);
  assert.equal(floor, .1);
  const types = {}, ranges = [];
  let pos = 16, last = -2, north = 0, spirals = 0, narrow = 0;
  for (let i = 0; i < attr.count; i++) {
    const packed = attr.array.subarray(i * 4, i * 4 + 4);
    if ((raw[16 + i * 8 + 6] & 7) !== 1) {
      assert.ok(packed.every(x => x === 255));
      continue;
    }
    if (i !== last + 1) ranges.push([i, i]);
    ranges.at(-1)[1] = last = i;
    assert.equal(Buffer.compare(packed, shape.subarray(pos, pos + 4)), 0);
    const [x, ratio, angle, code] = packed;
    const type = code > 127 ? code - 256 : code;
    assert.equal(type, shape.readInt8(pos + 3));
    types[type] = (types[type] ?? 0) + 1;
    if ((type >= 1 && type <= 9) || type === 20) spirals++;
    if (angle === 0) north++;
    if (angle < 255 && ratio < 255) {
      const q = Math.max(.1, ratio / 254);
      const q0 = Math.min(q, type >= -7 && type <= -4 ? .57 : type >= -3 && type <= 0 ? .25 : .16);
      const inc = Math.sqrt((q * q - q0 * q0) / (1 - q0 * q0));
      const projected = Math.sqrt(q0 * q0 + (1 - q0 * q0) * inc * inc);
      assert.ok(Math.abs(Math.max(projected, floor) - q) < 1e-12);
      if (q === .1) narrow++;
    }
    // At the survey origin the compressed distance cancels. Compare
    // the small-angle estimate with a perspective projection in radians.
    const radians = 10 ** (x / 64) * deg / 3600;
    assert.ok(Math.abs((2 ** (x * scale) / arcsec) / Math.tan(radians) - 1) < 1.6e-6);
    pos += 4;
  }
  assert.deepEqual(ranges, [[871, 42734], [71735, 73318]]);
  assert.deepEqual([pos, north, spirals, narrow], [shape.length, 1294, 13131, 8]);
  assert.deepEqual(types, {
    '-9': 23, '-7': 31, '-6': 46, '-5': 4356, '-4': 1047, '-3': 886, '-2': 3353, '-1': 948,
    0: 1490, 1: 2332, 2: 1679, 3: 2772, 4: 1942, 5: 2847, 6: 686, 7: 216, 8: 133,
    9: 95, 10: 99, 11: 12, 15: 225, 16: 4, 19: 176, 20: 429, 98: 17607, 99: 14
  });
});

function sky(ra, dec) {
  const [l, b] = equToGal(ra, dec).map(v => v * deg);
  return new T.Vector3(-Math.cos(l) * Math.cos(b), Math.sin(b), Math.sin(l) * Math.cos(b));
}

test('catalogue position angles run east from celestial north, including the polar field', async t => {
  const { item } = await survey(t);
  const shader = item.material.vertexShader.replace(/\s+/g, '');
  const pole = shader.match(/east=normalize\(cross\(vec3\(([\d.,]+)\),dir\)\)/);
  assert.ok(pole);
  const p = new T.Vector3(...pole[1].split(',').map(Number));
  assert.ok(p.distanceTo(sky(0, 90)) < 1e-8);
  assert.match(shader, /north=cross\(dir,east\)/);
  assert.match(shader, /major=north\*cos\(angle\)\+east\*sin\(angle\)/);
  const step = shader.match(/angle=([\d.]+)\*aShape\.z\/([\d.]+)/);
  assert.ok(step);
  const { position, aShape } = item.geometry.attributes;
  // HEASARC J2000 coordinates and XSC sup_phi in degrees. The packed
  // position is less precise than the source direction near either pole.
  const entries = [
    [871, 25.40555, -89.33452, 85],
    [2583, 231.89603, -64.17095, 107],
    [71862, 196.36366, -49.4679, 43],
    [72728, 187.70593, 12.3911, -22],
    [72744, 186.26575, 12.88696, -37],
    [72748, 186.91875, 13.079, 0]
  ];
  for (const [i, ra, dec, pa] of entries) {
    const dir = new T.Vector3().fromBufferAttribute(position, i).normalize();
    assert.ok(dir.angleTo(sky(ra, dec)) < .01 * deg);
    const east = p.clone().cross(dir).normalize();
    const north = dir.clone().cross(east);
    const angle = aShape.getZ(i) * Number(step[1]) / Number(step[2]);
    const axis = north.multiplyScalar(Math.cos(angle)).addScaledVector(east, Math.sin(angle));
    // Obtain an independent basis by differentiating the sky coordinates.
    const e = sky(ra + .001, dec).sub(sky(ra - .001, dec)).normalize();
    const n = sky(ra, dec + .001).sub(sky(ra, dec - .001)).normalize();
    const ref = n.multiplyScalar(Math.cos(pa * deg)).addScaledVector(e, Math.sin(pa * deg));
    assert.ok(Math.abs(ref.dot(axis)) > Math.cos(.36 * deg), 'RGAL ' + i);
  }
});

test('projected major axes stay aligned with the two ends of the disc off the camera axis', async t => {
  const { item } = await survey(t);
  const shader = item.material.vertexShader.replace(/\s+/g, '');
  assert.match(shader, /normal-viewDir\*cosine/);
  assert.match(shader, /vec3\(n\.x,-n\.y,/);
  const v = (x, y, z) => new T.Vector3(x, y, z);
  // Screen coordinates increase downwards in the fragment's point frame.
  const project = p => new T.Vector2(-p.x / p.z, p.y / p.z);
  for (const offset of [0, 5, 10, 20, 30, 40, 50, 60]) {
    const d = v(Math.sin(offset * deg), 0, -Math.cos(offset * deg));
    const y = v(0, 1, 0), x = d.clone().cross(y);
    for (let pa = 0; pa < 180; pa++) {
      const m = x.clone().multiplyScalar(Math.sin(pa * deg)).addScaledVector(y, Math.cos(pa * deg));
      const a = project(d.clone().addScaledVector(m, .002));
      const b = project(d.clone().addScaledVector(m, -.002));
      const screen = a.sub(b).normalize();
      const minor = m.clone().cross(d);
      for (const inc of [0, .45, .98]) {
        const normal = minor.clone().multiplyScalar(Math.sqrt(1 - inc ** 2)).addScaledVector(d, inc);
        const n = normal.addScaledVector(d, -normal.dot(d));
        const perpendicular = new T.Vector2(n.x, -n.y).normalize();
        assert.ok(Math.abs(perpendicular.dot(screen)) < 1e-12);
      }
    }
  }
});

test('galaxy orientation uses the moving survey origin during the Virgo handover', async t => {
  const { item } = await survey(t);
  const shader = item.material.vertexShader.replace(/\s+/g, '');
  assert.match(shader, /viewDir=normalize\(-mv\.xyz\*mat3\(modelViewMatrix\)\)/);
  const camera = new T.PerspectiveCamera(54, 16 / 9, .002, 19000);
  const flight = createOpeningFlight();
  const g = item.geometry.attributes;
  const entries = [72326, 72355, 72596, 72608, 72615, 72629, 72728];
  let maxTranslation = 0;
  for (let k = 0; k <= 60; k++) {
    const opening = flight(camera, 8.62 + k * .02, 0, 0, 1, 0, []);
    camera.updateMatrixWorld(true);
    assert.ok(Number.isFinite(opening.d) && opening.d > 0);
    assert.ok(camera.near > 0 && camera.near < camera.far);
    maxTranslation = Math.max(maxTranslation, opening.origin.length());
    const mv = new T.Matrix4().makeTranslation(opening.origin).premultiply(camera.matrixWorldInverse);
    const inverse = new T.Matrix3().setFromMatrix4(mv).transpose();
    for (const i of entries) {
      assert.ok(g.aShape.getZ(i) < 255);
      const r = new T.Vector3().fromBufferAttribute(g.position, i).multiplyScalar(600);
      const ray = r.clone().applyMatrix4(mv).negate().applyMatrix3(inverse).normalize();
      const expected = camera.position.clone().sub(opening.origin).sub(r).normalize();
      assert.ok(ray.distanceTo(expected) < 1e-11);
    }
  }
  assert.ok(maxTranslation > 1);
});

function fixture(t, lean) {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const resources = [];
  const stage = buildScaleGiantsStage(lean, item => { resources.push(item); return item; });
  t.after(() => {
    stage.dispose();
    for (const r of resources.reverse()) r.dispose();
  });
  return id => {
    stage.configure({ initialGiantId: id });
    const field = stage.group.getObjectByName('Giant scale field');
    const g = field.geometry;
    const n = g.drawRange.count;
    assert.equal(g.drawRange.start, 0);
    assert.equal(g.attributes.position.updateRanges[0].count, n * 3);
    assert.equal(g.attributes.aLight.updateRanges[0].count, n * 4);
    const xyz = g.attributes.position.array.slice(0, n * 3);
    const data = g.attributes.aLight.array.slice(0, n * 4);
    const attr = Array.from({ length: n }, (_, j) => [Math.max(data[4 * j], data[4 * j + 2]), data[4 * j + 3]]);
    return { n, xyz: [...xyz], attr, cluster: field.material.uniforms.uCluster.value, g };
  };
}

test('with reduced motion every giant stands still, and moves again without it', t => {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const kept = [], stage = buildScaleGiantsStage(true, item => { kept.push(item); return item; }), camera = new T.PerspectiveCamera(50, 16 / 9, .01, 200);
  t.after(() => { setGlobalStarFilter('true'); stage.dispose(); kept.reverse().forEach(item => item.dispose()); });
  camera.position.set(0, 1, 9); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  let time = 100;
  const frame = (step, still) => stage.update(0, time += step, 1, camera, 720, 1280, 1, { still });
  // Every place, turn and number that a shader receives.
  const look = () => {
    const all = [];
    stage.group.traverseVisible(o => {
      all.push(...o.position, ...o.quaternion);
      for (const { value } of Object.values(o.material?.uniforms ?? {})) if (typeof value === 'number') all.push(value);
    });
    return all;
  };
  const moves = (a, b) => a.length !== b.length || a.some((x, i) => Math.abs(x - b[i]) > 1e-9);
  for (const filter of ['true', 'coronagraph']) for (const { id } of SCALE_GIANTS_LIST) {
    setGlobalStarFilter(filter);
    stage.configure({ initialGiantId: id });
    frame(1, true); frame(.1, true);
    const first = look();
    // Long enough for an outburst of the corona. A long break changes nothing either.
    for (let k = 0; k < 60; k++) frame(k === 30 ? 40 : .5, true);
    assert.ok(!moves(first, look()), id + ' ' + filter);
    frame(.1, false);
    const start = look();
    let moved = false;
    for (let k = 0; k < 60; k++) { frame(.5, false); moved ||= moves(start, look()); }
    if (['jupiter', 'sun', 'betelgeuse'].includes(id)) assert.ok(moved, id + ' moves');
  }
});

const deg = Math.PI / 180;
const packed = value => Math.round(Math.round(value * 10000) * .0001 * 26213.6);
const colour = weight => Math.round(255 * Math.sqrt(.5 * (.64 + 1.14 * weight)));

function fromTable(rows) {
  // CLASSIX Table A.1 uses H0 = 70 and Om = 0.3. Integrate along the line of sight.
  const xyz = rows.map(([ra, dec, z]) => {
    let path = 0;
    for (let i = 0; i < 2048; i++) path += 1 / Math.sqrt(.3 * (1 + z * (i + .5) / 2048) ** 3 + .7);
    const d = 299792.458 / 70 * z * path / 2048;
    const c = d * Math.cos(dec * deg);
    return new T.Vector3(c * Math.cos(ra * deg), c * Math.sin(ra * deg), d * Math.sin(dec * deg));
  });
  const a = xyz[12], b = xyz[38];
  const half = a.distanceTo(b) / 2;
  for (const p of xyz) for (const q of xyz) assert.ok(p.distanceTo(q) <= 2 * half);
  const mid = a.clone().lerp(b, .5);
  const mean = xyz.reduce((s, p) => s.add(p), new T.Vector3());
  const x = b.clone().sub(a).normalize();
  const y = x.clone().cross(mean).normalize();
  const z = x.clone().cross(y).normalize();
  let yz = 0, delta = 0;
  const local = xyz.map(position => {
    const p = position.clone().sub(mid).divideScalar(half);
    const s = p.dot(y), t = p.dot(z);
    yz += 2 * s * t;
    delta += s * s - t * t;
    return [p.dot(x), s, t];
  });
  const w = .5 * Math.atan2(yz, delta);
  const projected = local.flatMap(([p, s, t]) => [p, s * Math.cos(w) + t * Math.sin(w),
    -s * Math.sin(w) + t * Math.cos(w)].map(packed));
  const attr = rows.map(([, , z, lx, mass]) => {
    const h2 = 70 ** 2 * (.3 * (1 + z) ** 3 + .7);
    const radius = Math.round(1000 * (1 + z) * Math.cbrt(4.30091727e5 * mass / (100 * h2)));
    const light = Math.log(lx / .052) / Math.log(2.392 / .052);
    return [colour(light), Math.round(800 * (2 * radius / 213840 * 16))];
  });
  const home = mid.clone().divideScalar(-half);
  const a0 = home.dot(y), b0 = home.dot(z);
  const observer = [home.dot(x), a0 * Math.cos(w) + b0 * Math.sin(w), -a0 * Math.sin(w) + b0 * Math.cos(w)];
  return { projected, attr, observer };
}

// Einasto et al. (2010), Table 1, columns 4 to 6 and 9.
const sloan = [
  [206.6, 159.8, 5.2, 78], [228.4, 168.6, 2.3, 105], [226.0, 179.3, 5.1, 78],
  [230.3, 184.4, 3.7, 104], [249.8, 194.7, -1.7, 48], [253.4, 195.3, -3.5, 29],
  [246.7, 195.6, -2.6, 78], [256.4, 202.7, -1.9, 117], [230.6, 205.6, 2.3, 74],
  [236.5, 208.3, 5.2, 90]
];
for (const lean of [false, true]) {
  test('Quipu and Sloan preserve cluster centres and measured galaxy positions, lean ' + lean, t => {
    const field = fixture(t, lean);
    const first = field('quipu');
    assert.equal(first.cluster, true);
    assert.equal(first.n, 68 + 1752);
    const bytes = Buffer.alloc(68 * 6);
    first.xyz.slice(0, 68 * 3).forEach((v, i) => bytes.writeInt16LE(v, 2 * i));
    assert.equal(digest(bytes), '0cc4f1fc0eb50f57c4ebbff901c91209a10d7e7af31417867d7c676ac927aefc');
    const q = Buffer.from(QUIPU_TRACERS, 'base64');
    assert.equal(q.length, 1752 * 7);
    assert.equal(digest(q), '1ef21cf7205f8e6b04c17fc4d6add3ca4f11fcc0b73cb0a56a339af17dfa8c8b');
    const seen = new Set();
    const centres = Array.from({ length: 68 }, (_, i) =>
      new T.Vector3().fromArray(first.xyz, i * 3).divideScalar(26213.6));
    const observer = new T.Vector3(...QUIPU_OBSERVER);
    assert.ok(first.attr.slice(0, 68).every(([, diameter]) => diameter > 51));
    for (let i = 0; i < 1752; i++) {
      const row = 68 + i;
      const coords = first.xyz.slice(3 * row, 3 * row + 3);
      assert.deepEqual(coords, [0, 2, 4].map(k => q.readInt16LE(7 * i + k)));
      seen.add(coords.join(','));
      const p = new T.Vector3(...coords).divideScalar(26213.6);
      const d = p.distanceTo(observer) * 213.84;
      assert.ok(d > 127.5 && d < 253.5);
      assert.ok(centres.some(c => c.distanceTo(p) * 213.84 < 20.04));
      const code = q[7 * i + 6];
      assert.ok(code >= 8 && code <= 80);
      const weight = (code - 8) / 72;
      assert.deepEqual(first.attr[row], [Math.round(255 * Math.sqrt(.5 * (.27 + .65 * weight))),
        Math.round(800 * (.006 + .006 * weight))]);
    }
    assert.equal(seen.size, 1752);
    const radio = field('porphyrion');
    assert.equal(radio.cluster, false);
    assert.ok(radio.n > 1000);
    const wall = field('sloan');
    assert.equal(wall.cluster, true);
    assert.equal(SLOAN_COUNT, 5482);
    assert.equal(wall.n, sloan.length + SLOAN_COUNT);
    assert.equal(wall.g, first.g);
    const points = sloan.flatMap(([distance, ra, dec]) => {
      const d = distance / .674, a = (ra - 170) * deg, c = d * Math.cos(dec * deg);
      return [c * Math.sin(a), c * Math.cos(a) - 310, d * Math.sin(dec * deg)].map(v => packed(v / 225));
    });
    assert.deepEqual(wall.xyz.slice(0, points.length), points);
    assert.deepEqual(wall.attr.slice(0, sloan.length), sloan.map(([, , , n]) => {
      const w = Math.log(n / 29) / Math.log(117 / 29);
      return [colour(w), Math.round(800 * 16 * (.010 + .006 * w))];
    }));
    const desi = Buffer.from(SLOAN_TRACERS, 'base64');
    assert.equal(desi.length, 6 * SLOAN_COUNT);
    assert.equal(digest(desi), '3f72417fc8dc92169dfc4c55c289b9615e4999f6fc1fb39bba93846b84bf61d8');
    // Recover each sightline in the equatorial frame independently of the
    // build script. The squared chord gives its distance to each anchor.
    const windows = sloan.map(() => 0);
    const searchCentres = sloan.map(([h, a, b]) => {
      const d = h / .674, r = d * Math.cos(b * deg);
      return new T.Vector3(r * Math.sin((a - 170) * deg), r * Math.cos((a - 170) * deg) - 310, d * Math.sin(b * deg))
        .multiplyScalar(10000 / 225).round().multiplyScalar(225 / 10000);
    });
    let dimmest = Infinity, brightest = 0;
    const targets = new Set();
    for (let i = 0; i < SLOAN_COUNT; i++) {
      const row = sloan.length + i;
      const coords = wall.xyz.slice(3 * row, 3 * row + 3);
      assert.deepEqual(coords, [0, 2, 4].map(k => desi.readInt16LE(6 * i + k)));
      targets.add(coords.join(','));
      const [x, y, z] = coords.map(n => n * 225 / 26213.6);
      const d = Math.hypot(x, y + 310, z);
      const ra = Math.atan2(x, y + 310) + 170 * deg, dec = Math.asin(z / d);
      assert.ok(d >= 294.5 && d <= 392.2);
      let matched = 0;
      for (let j = 0; j < sloan.length; j++) {
        const [h, a, b] = sloan[j];
        const radius = h / .674;
        const cos = Math.sin(dec) * Math.sin(b * deg) + Math.cos(dec) * Math.cos(b * deg) * Math.cos(ra - a * deg);
        if (d * d + radius * radius - 2 * d * radius * cos < 12.01 ** 2) {
          windows[j]++;
          matched++;
        }
      }
      assert.ok(matched > 0);
      const point = new T.Vector3(x, y, z);
      const nearest = Math.min(...searchCentres.map(c => c.distanceTo(point)));
      const t = T.MathUtils.smoothstep(nearest, 8, 12);
      const light = Math.round(255 * Math.sqrt(.5 * .18 * (1 - .8 * t)));
      dimmest = Math.min(dimmest, light);
      brightest = Math.max(brightest, light);
      assert.deepEqual(wall.attr[row], [light, 4]);
    }
    assert.deepEqual([dimmest, brightest], [34, 77]);
    assert.equal(targets.size, SLOAN_COUNT);
    assert.deepEqual(windows, [408, 469, 352, 542, 729, 799, 1008, 541, 826, 672]);
    const last = field('quipu');
    assert.deepEqual(last.xyz, first.xyz);
    assert.deepEqual(last.attr, first.attr);
  });
}

if (process.argv.includes('--catalogues')) {
  test('CLASSIX sky positions, redshifts, masses and luminosities reproduce all 68 profiles', async t => {
    const url = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=J/A%2BA/695/A59/clusters&SSID=1&-out=RAJ2000,DEJ2000,z,LX500,M200&-out.max=200';
    const response = await fetch(url, { signal: AbortSignal.timeout(60000), redirect: 'error' });
    assert.equal(response.status, 200);
    const rows = (await response.text()).split(/\r?\n/).filter(line => /^\s*\d+\.\d+\t/.test(line))
      .map(line => line.split('\t').map(Number));
    assert.equal(rows.length, 68);
    const { projected, attr, observer } = fromTable(rows);
    const actual = fixture(t, false)('quipu');
    assert.deepEqual(actual.xyz.slice(0, 68 * 3), projected);
    assert.deepEqual(actual.attr.slice(0, 68), attr);
    assert.ok(observer.every((x, i) => Math.abs(x - QUIPU_OBSERVER[i]) < 1e-7));
  });
}
