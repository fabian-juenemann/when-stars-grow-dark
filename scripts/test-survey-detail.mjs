// Run node --test scripts/test-survey-detail.mjs offline.
// DESI.md describes the interleaved caps and the overlap with RGAL.
// test-giants-clusters.mjs checks the individual 2MRS measurements.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { decodeSurvey } from '../src/survey-catalogue.js';
import { readDesi } from '../src/survey-detail.js';
import { createSurveyField } from '../src/survey-field.js';
import { journeyLight } from '../src/journey-light.js';
import { createVirgoField, VIRGO_ELLIPTICAL } from '../src/virgo-field.js';
import { attachPointTriangles } from '../../salt-engine/engine/point-triangles.js';

const core = ['real-galaxies', 'real-clusters'];
const optional = ['2mrs-shapes', 'desi-bright'];
const root = './offline/sky/cosmos/';
const files = new Map([...core, ...optional, '2mrs-ks'].map(name => [
  root + name + '.bin', readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url))
]));
const asset = name => files.get(root + name + '.bin');
const bytes = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const bright = asset('desi-bright');
const north = 217600, south = 82417, count = north + south;

test('DESI preserves the complete selection, cap balance in every prefix and display radius', () => {
  assert.equal(createHash('sha256').update(bright).digest('hex'),
    'a02c529bd666c1f63c1884f8e808628f57f0eb14fc880611a41994a9026fc579');
  const buffer = bytes(bright), xyz = readDesi(buffer);
  assert.ok(xyz instanceof Int16Array);
  assert.equal(xyz.buffer, buffer);
  assert.equal(xyz.byteOffset, 16);
  assert.equal(xyz.length, count * 3);
  assert.equal(bright.readUInt32LE(12), north);
  let seen = 0, near = Infinity, far = 0;
  for (let i = 0; i < count; ++i) {
    const k = 3 * i, x = xyz[k], y = xyz[k + 1], z = xyz[k + 2];
    if (y > 0) ++seen;
    assert.notEqual(y, 0);
    assert.equal(seen, Math.round((i + 1) * north / count));
    const radius = Math.sqrt(x*x + y*y + z*z) * 600 / 32767;
    near = Math.min(near, radius);
    far = Math.max(far, radius);
  }
  assert.equal(seen, north);
  assert.equal(count - seen, south);
  assert.ok(near > 301 && near < 302 && far > 398 && far < 399);
});

test('DESI rejects missing data, wrong tables, invalid lengths and different selections', () => {
  for (const bad of [null, bright, bytes(asset('2mrs-shapes')), ...[0, 15, 16, -1].map(n => bytes(bright.subarray(0, n)))]) {
    assert.throws(() => readDesi(bad), /survey extension/);
  }
  for (const offset of [0, 4, 8, 12]) {
    const changed = bytes(bright);
    new Uint8Array(changed)[offset] ^= 1;
    assert.throws(() => readDesi(changed), /survey extension|DESI selection/);
  }
  const short = bytes(bright.subarray(0, -6));
  new DataView(short).setUint32(8, count - 1, true);
  assert.throws(() => readDesi(short), /DESI selection/);
});

// The full signed triple fits in 48 bits. Equality here concerns the
// rounded positions only and cannot establish the identity of a galaxy.
const key = (v, i) => ((v[i] + 32768) * 65536 + v[i + 1] + 32768) * 65536 + v[i + 2] + 32768;

function checkOverlap(galaxies, desi) {
  const nearby = new Map(), deep = new Set(), common = new Set();
  const pairs = {};
  const matches = [0, 0, 0, 0, 0];
  for (let i = 0; i < desi.length; i += 3) deep.add(key(desi, i));
  for (let i = 0; i < galaxies.length; i += 4) {
    const k = key(galaxies, i), kind = galaxies[i + 3] & 7;
    const first = nearby.get(k);
    if (first === undefined) nearby.set(k, kind);
    else {
      const pair = Math.min(first, kind) + '/' + Math.max(first, kind);
      pairs[pair] = (pairs[pair] ?? 0) + 1;
    }
    if (deep.has(k)) {
      common.add(k);
      ++matches[kind];
    }
  }
  assert.equal(galaxies.length / 4 + desi.length / 3, 397336);
  assert.deepEqual([nearby.size, deep.size, common.size], [95496, 300016, 118]);
  // The three pairs are 2MRS with 6dFGS, 2MRS with SDSS and 6dFGS with SDSS.
  assert.deepEqual(pairs, { '1/2': 1769, '1/3': 53, '2/3': 1 });
  assert.deepEqual(matches, [0, 0, 4, 114, 0]);
  assert.equal(nearby.size + deep.size - common.size, 395394);
}

function fixture(t, { details = true, withVirgo = false, change, ...options } = {}) {
  const scene = new Scene(), frame = new Group();
  scene.add(frame);
  const virgo = withVirgo ? createVirgoField(frame) : null;
  const layer = createSurveyField(frame, root, { details, virgo, ...options });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    calls.push({ url, signal });
    const data = files.get(url);
    if (!data) throw Error('Unknown local survey path');
    const name = url.slice(root.length, -4);
    const response = change ? await change(name, data) : data;
    if (!response) return { ok: false, status: 404 };
    return { ok: true, arrayBuffer: async () => bytes(response) };
  });
  t.after(() => {
    layer.dispose();
    virgo?.dispose();
    assert.equal(frame.children.length, 0);
  });
  function checkPaths() {
    const requested = calls.map(c => c.url);
    const expected = [...core, ...(details ? optional : [])].map(n => root + n + '.bin');
    const ks = root + '2mrs-ks.bin';
    if (details && requested.includes(ks)) expected.push(ks);
    assert.deepEqual(requested.sort(), expected.sort());
    assert.ok(calls.every(c => c.signal instanceof AbortSignal));
  }
  return { scene, frame, layer, virgo, calls, checkPaths };
}

function checkLoaded({ layer, frame }, shapes, desi, partial) {
  const s = layer.status, points = frame.children.filter(p => p.isPoints);
  assert.deepEqual([s.loaded, s.loading, s.failed, s.partial], [true, false, false, partial]);
  assert.deepEqual([s.count, s.clusters, s.profiles, s.desi], [97319, 1743, shapes ? 43448 : 0, desi ? count : 0]);
  assert.equal(points.length, desi ? 3 : 2);
  const [gal, clusters, deep] = points;
  assert.equal(gal.geometry.attributes.position.count, s.count);
  assert.equal(clusters.geometry.attributes.position.count, s.clusters);
  const shape = gal.geometry.attributes.aShape;
  if (shapes) {
    assert.equal(shape.itemSize, 4);
    assert.equal(shape.count, s.count);
    assert.ok(shape.array instanceof Uint8Array);
    assert.equal(shape.normalized, false);
  } else {
    assert.equal(shape, undefined);
    assert.equal(gal.material.defaultAttributeValues.aShape[0], 255);
  }
  if (desi) {
    const pos = deep.geometry.attributes.position;
    assert.ok(pos.array instanceof Int16Array);
    assert.deepEqual([pos.itemSize, pos.count, pos.normalized], [3, count, true]);
  }
  // An interleaved position and flag share their backing array. Count
  // each uploaded array once, including any extra photometry attribute.
  const arrays = new Set();
  for (const p of points) {
    for (const a of Object.values(p.geometry.attributes)) arrays.add(a.isInterleavedBufferAttribute ? a.data.array : a.array);
  }
  assert.equal(s.bytes, Array.from(arrays).reduce((sum, a) => sum + a.byteLength, 0));
  return { gal, clusters, deep };
}

test('The base layer works without requesting optional files', async t => {
  const f = fixture(t, { details: false });
  await f.layer.ensure();
  f.checkPaths();
  checkLoaded(f, false, false, false);
});

test('Concurrent loads retain every row, bind each layer once and release all buffers', async t => {
  const f = fixture(t), { layer, frame } = f;
  const first = layer.ensure();
  assert.equal(layer.ensure(), first);
  assert.equal(layer.ensure(true), first);
  assert.equal(layer.status.loading, true);
  await first;
  await layer.ensure();
  f.checkPaths();
  const { gal, deep } = checkLoaded(f, true, true, false);
  const a = gal.geometry.attributes, packed = a.position.data.array;
  const xyz = deep.geometry.attributes.position.array;
  const original = decodeSurvey(bytes(asset('real-galaxies')), 'RGAL').data;
  assert.ok(packed.every((v, i) => original[i] === v));
  assert.ok(xyz.every((v, i) => bright.readInt16LE(16 + 2 * i) === v));
  for (let i = 0; i < packed.length; i += 4) {
    assert.equal(a.aShape.array[i] !== 255, (packed[i + 3] & 7) === 1);
  }
  checkOverlap(packed, xyz);
  assert.ok(deep.geometry.boundingSphere.radius >= 399);
  const u = deep.material.uniforms;
  for (const [pure, weight, expected] of [[false, 0, 0], [false, .25, .125], [true, 0, .5]]) {
    layer.draw(720, .5, 1, pure, 1, 0, weight);
    assert.equal(u.uPure.value, Number(pure));
    assert.equal(u.uGain.value, expected);
    assert.equal(deep.visible, expected > 0);
    assert.equal(deep.geometry.attributes.position.array, xyz);
  }
  const released = [];
  for (const p of frame.children) {
    for (const resource of [p.geometry, p.material]) {
      const i = released.push(0) - 1;
      resource.addEventListener('dispose', () => ++released[i]);
    }
  }
  layer.dispose();
  layer.dispose();
  await layer.ensure(true);
  f.checkPaths();
  assert.deepEqual(released, [1, 1, 1, 1, 1, 1]);
  assert.equal(frame.children.length, 0);
});

// What one draw of the triangles sends: the place in the textures of every row that the vertex shader keeps.
function sent(points, camera) {
  const [mesh] = points.children, { uniforms } = points.material, at = new Map();
  camera.updateMatrixWorld(); points.updateWorldMatrix(true, true);
  mesh.onBeforeRender({ getCurrentViewport: v => v.set(0, 0, 1280, 720) }, null, camera);
  const { uSaltBlocks: { value: blocks }, uSaltRows: { value: rows }, uSaltRange: { value: [from, to] } } = uniforms;
  for (let k = 0, block = 512; k < mesh.geometry.drawRange.count / 3; k++) {
    const place = blocks[k / block | 0] * block + k % block, row = rows.image.data[place] | 0;
    if (row >= from && row < to) { assert.ok(!at.has(row)); at.set(row, place); }
  }
  mesh.onAfterRender();
  return at;
}

test('Drawn as triangles, every galaxy of both layers keeps its row, place and measurements', async t => {
  let asked = 0;
  const f = fixture(t, { withVirgo: true, pointTriangles: attachPointTriangles, invalidate: () => { asked++; } }), { layer } = f;
  await layer.ensure();
  const { gal, deep } = checkLoaded(f, true, true, false), before = asked;
  const filled = p => p.children[0].geometry.drawRange.count > 0;
  // A layer that is still sorting its rows draws nothing. Nobody can point at it, and no picture is finished.
  layer.draw(720, .5, 1, false, 0);
  assert.ok(deep.visible && !filled(deep));
  assert.deepEqual([layer.desiVisible, layer.sorting], [false, true]);
  assert.equal(layer.catalogueVisible, filled(gal));
  while (!filled(gal) || !filled(deep)) await new Promise(done => setTimeout(done, 5));
  assert.deepEqual([layer.desiVisible, layer.catalogueVisible], [true, true]);
  while (layer.sorting) await new Promise(done => setTimeout(done, 5));
  assert.match(readFileSync(new URL('../src/scene-cosmic.js', import.meta.url), 'utf8'), /get pendingVisuals\(\)\{return [^}]*survey\.sorting/);
  assert.ok(asked > 0 && asked >= before);
  const camera = new PerspectiveCamera(55, 16 / 9, .001, 4000);
  camera.position.set(0, 0, 1700);
  for (const [p, total, items] of [[gal, 97319, 4], [deep, count, 3]]) {
    const at = sent(p, camera), from = p.geometry.attributes.position, words = from.data?.array ?? from.array, { data } = p.material.uniforms.uSaltData0.value.image;
    assert.equal(at.size, total);
    for (const [row, place] of at) for (let k = 0; k < items; k++) if (data[4 * place + k] !== words[items * row + k]) assert.fail('row ' + row);
    assert.equal(p.layers.mask, 0);
    assert.equal(p.children[0].renderOrder, p.renderOrder);
  }
  const rows = sent(gal, camera), { aShape, aKs } = gal.geometry.attributes, u = gal.material.uniforms;
  for (const row of [871, 72682, 97318]) {
    assert.deepEqual([...u.uSaltData1.value.image.data.subarray(4 * rows.get(row), 4 * rows.get(row) + 4)], [...aShape.array.subarray(4 * row, 4 * row + 4)]);
    assert.equal(u.uSaltData2.value.image.data[rows.get(row)], aKs.array[row]);
  }
  // The photographs come last. Until then no row names one.
  assert.deepEqual([[...u.uSaltData3.value.image.data], u.uSaltOn3.value], [[0, 0, 0, 0], 0]);
  // From the Milky Way half of the sky lies behind the camera and is never sent.
  camera.position.set(0, 0, 0);
  assert.ok(sent(deep, camera).size < count / 3);
  // The local film shot leaves out the first catalogue. A chosen galaxy of DESI can stand alone.
  layer.draw(720, .5, 1, false, 1);
  camera.position.set(0, 0, 1700);
  assert.deepEqual([sent(gal, camera).size, sent(gal, camera).has(870), sent(gal, camera).has(871)], [97319 - 871, false, true]);
  layer.select({ catalogue: 'DESI', index: 123456 });
  layer.draw(720, .5, 1, false, 1, 0, 0);
  assert.deepEqual([...sent(deep, camera).keys()], [123456]);
  assert.match(gal.material.vertexShader, /saltRow==72682/);
  assert.match(gal.material.vertexShader, /equal\(ivec4\(saltRow\),uVirgoRows\)/);
});

test('From outside Explore dims the near half of DESI and never takes it away', async t => {
  const f = fixture(t), { layer } = f;
  await layer.ensure();
  f.checkPaths();
  const { near } = { near: checkLoaded(f, true, true, false).deep.material.uniforms.uNear };
  const journey = journeyLight({ c: 1632, sun: 1632, compression: 1, focal: 1107, height: 1080 });
  for (const overview of [0, .25, .5, 1]) {
    layer.draw(720, 1, 1, false, 0, overview, 1, false, 0, 720, journey);
    assert.ok(Math.abs(near.value - (1 - .7 * overview)) < 1e-12 && near.value > .25);
    // Neither the film nor Survey Only changes.
    layer.draw(720, 1, 1, false, 0, overview, 1, false);
    assert.equal(near.value, 1);
    layer.draw(720, 1, 1, true, 0, overview, 1, false, 0, 720, journey);
    assert.equal(near.value, 1);
  }
});

for (const [label, shape, desi] of [
  ['a missing DESI file', 'ok', 'missing'],
  ['an offline 2MRS file', 'offline', 'ok'],
  ['DESI and 2MRS shapes offline', 'offline', 'offline'],
  ['interchanged DESI and shape files', 'swap', 'swap']
]) {
  test('The base catalogue survives ' + label, async t => {
    const f = fixture(t, { change(name, data) {
      const result = name === '2mrs-shapes' ? shape : name === 'desi-bright' ? desi : 'ok';
      if (result === 'offline') throw TypeError('Offline');
      if (result === 'missing') return null;
      if (result === 'swap') return asset(name === '2mrs-shapes' ? 'desi-bright' : '2mrs-shapes');
      return data;
    } });
    await f.layer.ensure();
    f.checkPaths();
    const { gal, clusters } = checkLoaded(f, shape === 'ok', desi === 'ok', true);
    f.layer.draw(720, 1, 1, true, 0);
    assert.ok(gal.visible && clusters.visible);
  });
}

test('A missing required file leaves no orphan detail and permits an explicit retry', async t => {
  let offline = true;
  t.mock.method(console, 'warn', () => {});
  const f = fixture(t, { change: (name, data) => offline && name === 'real-clusters' ? null : data });
  const { layer, frame } = f;
  await layer.ensure();
  assert.ok(layer.status.failed && !layer.status.loaded);
  assert.equal(frame.children.length, 0);
  assert.equal(layer.status.bytes, 0);
  offline = false;
  await layer.ensure();
  f.checkPaths();
  f.calls.length = 0;
  await layer.ensure(true);
  f.checkPaths();
  checkLoaded(f, true, true, false);
});

test('Disposal cancels every request and late DESI data cannot recreate the layer', async t => {
  let finish;
  const wait = new Promise(resolve => { finish = resolve; });
  const f = fixture(t, { async change(name, data) {
    if (name === 'desi-bright') await wait;
    return data;
  } });
  const pending = f.layer.ensure();
  f.checkPaths();
  f.layer.dispose();
  assert.ok(f.calls.every(c => c.signal.aborted));
  finish();
  await pending;
  assert.equal(f.frame.children.length, 0);
  assert.equal(f.layer.status.bytes, 0);
  assert.ok(!f.layer.status.loaded && !f.layer.status.loading && !f.layer.status.failed);
});

test('Only Explore enlarges known profiles and its screen size follows CSS pixels', async t => {
  const f = fixture(t, { withVirgo: true });
  const { layer } = f;
  await layer.ensure();
  f.checkPaths();
  const { gal } = checkLoaded(f, true, true, false);
  const u = gal.material.uniforms;
  for (const [pure, passage, gain] of [[false,false,1],[true,false,0],[false,true,0]]) {
    layer.draw(1704, 1, 1, pure, 0, 0, 1, passage, 1, 852);
    assert.equal(u.uGuide.value, gain);
    assert.equal(layer.guideGain, gain);
    assert.equal(layer.guideScale, 2);
    assert.equal(u.uPixelScale.value, 2);
  }
  layer.draw(720, 1, 1, false, 1);
  assert.equal(layer.guideScale, 1);
  assert.equal(layer.guideGain, 0);
});

test('Virgo and the survey share one set of light weights in the translated frame', async t => {
  const f = fixture(t, { withVirgo: true });
  const { layer, frame, scene, virgo } = f;
  await layer.ensure();
  f.checkPaths();
  const { gal } = checkLoaded(f, true, true, false);
  const u = gal.material.uniforms;
  assert.deepEqual(Array.from(u.uVirgoRows.value), [72728, 72744, 72748, 72766]);
  assert.equal(u.uVirgoWeights.value, virgo.weights);
  const camera = new PerspectiveCamera(42, 16 / 9, .002, 19000);
  scene.position.set(125, 84, -77);
  frame.position.set(-20, -2, 5);
  const c = VIRGO_ELLIPTICAL.clone().add(scene.position).add(frame.position);
  function show(distance, gain = 1, height = 720) {
    camera.position.copy(c).add(new Vector3(0, 0, distance));
    camera.lookAt(c);
    layer.draw(height, 1, 1, gain === 0, 0);
    virgo.update(camera, height, gain);
    return u.uVirgoWeights.value.toArray();
  }
  assert.deepEqual(show(35), [1, 1, 1, 1]);
  assert.deepEqual(show(.309), [1, 0, 0, 0]);
  assert.equal(show(53.5, .8)[0], .4);
  assert.deepEqual(show(35, 0), [0, 0, 0, 0]);
  assert.equal(u.uSurvey.value, 1);
  assert.deepEqual(show(35, 1, 0), [0, 0, 0, 0]);
  show(35);
  scene.position.set(0, 0, 0);
  virgo.update(camera, 720, 1);
  assert.deepEqual(virgo.weights.toArray(), [0, 0, 0, 0]);
  scene.position.set(125, 84, -77);
  show(35);
  virgo.dispose();
  assert.deepEqual(u.uVirgoWeights.value.toArray(), [0, 0, 0, 0]);
});

test('Only verified Virgo positions and source flags can suppress a catalogue point', async t => {
  const f = fixture(t, { withVirgo: true, change(name, data) {
    if (name !== 'real-galaxies') return data;
    const modified = Buffer.from(data);
    modified[16 + 72728 * 8] ^= 1;
    modified[16 + 72744 * 8 + 6] = 0;
    return modified;
  } });
  await f.layer.ensure();
  f.checkPaths();
  const { gal } = checkLoaded(f, false, true, true);
  const u = gal.material.uniforms;
  assert.deepEqual(Array.from(u.uVirgoRows.value), [-1, -1, 72748, 72766]);
  const camera = new PerspectiveCamera(42, 16 / 9, .002, 19000);
  camera.position.copy(VIRGO_ELLIPTICAL).add(new Vector3(0, 0, 35));
  camera.lookAt(VIRGO_ELLIPTICAL);
  f.virgo.update(camera, 720, 1);
  assert.deepEqual(u.uVirgoWeights.value.toArray(), [0, 0, 1, 1]);
});
