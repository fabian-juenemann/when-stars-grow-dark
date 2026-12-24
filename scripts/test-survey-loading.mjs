// Run node --test scripts/test-survey-loading.mjs offline.
// Responses pause inside arrayBuffer so no request, real timer or renderer
// is needed to reproduce a slow transfer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { PerspectiveCamera, Scene } from 'three';
import { matchShapes, matchKs, create2MRSReader } from '../src/survey-detail.js';
import { createSurveyField } from '../src/survey-field.js';
import { creditOf, layersIn } from '../src/picture-caption.js';
import { createRestFrame } from '../../salt-engine/engine/rest-frame.js';

const core = ['real-galaxies', 'real-clusters'];
const shape = '2mrs-shapes', ks = '2mrs-ks', desi = 'desi-bright';
const all = [...core, shape, ks, desi];
const files = new Map(all.map(name => [
  name, readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url))
]));
const baseBytes = core.reduce((sum, name) => sum + files.get(name).length - 16, 0);
const bytes = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const ordered = list => [...list].sort();

function fixture(t, invalidate = null) {
  const scene = new Scene(), requests = [], timers = new Set();
  let now = 100;
  t.mock.method(performance, 'now', () => now);
  const set = globalThis.setTimeout, clear = globalThis.clearTimeout;
  t.mock.method(globalThis, 'setTimeout', (callback, ms, ...args) => {
    if (ms !== 18000) return set(callback, ms, ...args);
    const id = { callback };
    timers.add(id);
    return id;
  });
  t.mock.method(globalThis, 'clearTimeout', id => {
    if (!timers.delete(id)) clear(id);
  });
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    const name = all.find(n => url === './sky/' + n + '.bin');
    if (!name) throw Error('Unexpected survey path');
    const body = Promise.withResolvers();
    const row = {
      name, signal, done: false,
      finish(outcome) {
        if (row.done) return;
        row.done = true;
        signal.removeEventListener('abort', abort);
        if (outcome instanceof Error) body.reject(outcome);
        else body.resolve(bytes(outcome ?? files.get(name)));
      }
    };
    const abort = () => row.finish(new Error('Aborted'));
    requests.push(row);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    return { ok: true, arrayBuffer: () => body.promise };
  });
  const layer = createSurveyField(scene, './sky/', { details: true, invalidate });
  const open = () => requests.filter(r => !r.done);
  function release(...names) {
    for (const name of names) {
      const row = open().find(r => r.name === name);
      assert.ok(row, 'Expected a pending transfer of ' + name);
      row.finish();
    }
  }
  function checkPending(names) {
    assert.deepEqual(ordered(open().map(r => r.name)), ordered(names));
  }
  t.after(async () => {
    layer.dispose();
    await flush();
    assert.equal(timers.size, 0);
    assert.equal(scene.children.length, 0);
    assert.ok(Object.values(layer.tables).every(x => x === null));
    assert.equal(open().length, 0);
  });
  return { layer, scene, requests, timers, open, release, checkPending,
    advance(ms) { now += ms; } };
}

function checkReady({ layer, scene }) {
  const { status, tables } = layer;
  const [gal, clusters, deep] = scene.children;
  assert.equal(scene.children.length, 3);
  assert.deepEqual([status.loaded, status.loading, status.failed, status.partial], [true, false, false, false]);
  assert.deepEqual([status.profiles, status.photometry, status.desi], [43448, 43448, 300017]);
  const attrs = gal.geometry.attributes;
  assert.equal(attrs.position.data.array, tables.rgal);
  assert.equal(attrs.aShape.array, tables.shapes);
  assert.equal(deep.geometry.attributes.position.array, tables.desi);
  assert.equal(clusters.geometry.attributes.position.count, status.clusters);
  const bytesBound = baseBytes + tables.shapes.byteLength + tables.desi.byteLength + attrs.aKs.array.byteLength;
  assert.equal(status.bytes, bytesBound);
  assert.equal(status.measurementBytes, tables.ks.byteLength);
  assert.equal(status.measurementBytes, status.count * 3);
  assert.equal(attrs.aKs.count, status.count);
  layer.draw(720, 1, 1, true, 0);
  assert.equal(credit(scene), surveys + ' · DESI DR1 (CC BY 4.0)');
  assert.equal(credit(scene, new PerspectiveCamera()), surveys.replace(' · SDSS', ''));
  // From here the leading rows are not drawn, and these are all of Cosmicflows-4.
  layer.draw(720, 1, 1, false, 1);
  assert.equal(credit(scene), surveys.replace('Cosmicflows-4 · ', '') + ' · DESI DR1 (CC BY 4.0)');
  for (const [pure, local] of [[true, 1], [false, .9]]) {
    layer.draw(720, 1, 1, pure, local);
    assert.ok(credit(scene).startsWith(surveys));
  }
  layer.draw(720, 0, 0, true, 0);
  assert.equal(credit(scene), '');
}
// A saved picture credits each catalogue that is in it, and no other.
const surveys = 'Data in this scene: Cosmicflows-4 · 2MRS · 6dFGS · SDSS · MCXC';
// From far outside every catalogue is in the frame. A narrow view from the middle has no row of SDSS,
// which lies in another part of the sky.
const far = new PerspectiveCamera(50, 1, .1, 1e5);
far.position.z = 1e4;
far.updateMatrixWorld();
const credit = (scene, camera = far) => creditOf(layersIn(scene, camera));

test('Core positions appear before any extras and each arrival keeps the existing buffers', async t => {
  const f = fixture(t), { layer, scene, requests } = f;
  const first = layer.ensure();
  // On a queued connection both required requests must precede all extras.
  assert.deepEqual(requests.slice(0, core.length).map(r => r.name), core);
  f.checkPending(all);
  f.release(...core);
  await flush();
  const { status, tables } = layer;
  assert.ok(status.loaded && status.loading && !status.failed);
  assert.equal(status.bytes, baseBytes);
  assert.equal(scene.children.length, 2);
  const [gal, clusters] = scene.children;
  const pos = gal.geometry.attributes.position;
  assert.equal(pos.data.array, tables.rgal);
  layer.draw(720, 1, 1, true, 0);
  assert.ok(gal.visible && clusters.visible && !layer.desiVisible);
  f.advance(1000);
  assert.equal(layer.fade, 1);
  f.release(ks);
  await flush();
  const level = gal.geometry.attributes.aKs;
  assert.ok(level && !tables.shapes && !tables.desi);
  assert.equal(status.bytes, baseBytes + level.array.byteLength);
  assert.equal(status.measurementBytes, tables.ks.byteLength);
  f.release(desi);
  await flush();
  const deep = scene.children[2];
  assert.equal(deep.geometry.attributes.position.array, tables.desi);
  assert.equal(status.bytes, baseBytes + level.array.byteLength + tables.desi.byteLength);
  assert.equal(layer.fade, 1);
  for (let i = 0; i < 120; ++i) {
    assert.equal(layer.ensure(i % 2 === 0), first);
    layer.draw(720, 1, 1, i % 2 === 0, 0);
  }
  assert.equal(requests.length, all.length);
  f.checkPending([shape]);
  f.release(shape);
  await first;
  checkReady(f);
  assert.equal(scene.children[0], gal);
  assert.equal(scene.children[1], clusters);
  assert.equal(scene.children[2], deep);
  assert.equal(gal.geometry.attributes.position, pos);
  assert.equal(gal.geometry.attributes.aKs, level);
  assert.equal(layer.fade, 1);
  await layer.ensure(true);
  assert.equal(requests.length, all.length);
});

test('Early extras wait for both required tables and cannot appear as orphan layers', async t => {
  const f = fixture(t);
  const pending = f.layer.ensure();
  f.release(desi, shape, ks, core[0]);
  await flush();
  assert.equal(f.scene.children.length, 0);
  assert.equal(f.layer.status.bytes, 0);
  assert.ok(Object.values(f.layer.tables).every(x => x === null));
  f.release(core[1]);
  await pending;
  checkReady(f);
});

test('A partial retry fetches only missing tables and preserves working data across failed attempts', async t => {
  const f = fixture(t), { layer, scene } = f;
  const pending = layer.ensure();
  f.release(...core, desi);
  f.open().find(r => r.name === shape).finish(files.get(ks));
  f.open().find(r => r.name === ks).finish(new Error('Offline'));
  await pending;
  const { status, tables } = layer;
  assert.ok(status.loaded && status.partial && !status.failed && !status.loading);
  const [gal, clusters, deep] = scene.children;
  const original = tables.rgal, xyz = tables.desi;
  assert.equal(status.bytes, baseBytes + xyz.byteLength);
  assert.equal(tables.ks, null);
  assert.equal(tables.shapes, null);
  for (let i = 0; i < 120; ++i) layer.ensure();
  assert.equal(f.requests.length, all.length);
  const retry = layer.ensure(true);
  assert.equal(retry, layer.ensure(true));
  f.checkPending([shape, ks]);
  f.release(shape);
  const invalid = Buffer.from(files.get(ks));
  invalid[18] = 0;
  f.open()[0].finish(invalid);
  await retry;
  assert.ok(status.partial && !status.failed);
  assert.equal(tables.ks, null);
  const profile = gal.geometry.attributes.aShape;
  assert.ok(profile && profile.array === tables.shapes);
  assert.equal(status.bytes, baseBytes + xyz.byteLength + profile.array.byteLength);
  const last = layer.ensure(true);
  f.checkPending([ks]);
  f.release(ks);
  await last;
  checkReady(f);
  assert.equal(f.requests.length, all.length + 3);
  assert.equal(tables.rgal, original);
  assert.equal(tables.desi, xyz);
  assert.equal(scene.children[0], gal);
  assert.equal(scene.children[1], clusters);
  assert.equal(scene.children[2], deep);
  assert.equal(gal.geometry.attributes.aShape, profile);
});

test('The deadline stops a stalled transfer and the next attempt has its own signal', async t => {
  const f = fixture(t);
  const pending = f.layer.ensure();
  f.release(...core, shape, ks);
  await flush();
  const [stuck] = f.open();
  assert.equal(stuck.name, desi);
  assert.equal(f.timers.size, 1);
  f.timers.values().next().value.callback();
  await pending;
  assert.ok(stuck.signal.aborted);
  f.layer.draw(720, 1, 1, true, 0);
  assert.equal(credit(f.scene), surveys, 'DESI did not arrive');
  assert.ok(f.layer.status.partial && f.layer.status.loaded && !f.layer.status.loading);
  assert.equal(f.timers.size, 0);
  const retry = f.layer.ensure(true);
  f.checkPending([desi]);
  assert.ok(!f.open()[0].signal.aborted);
  assert.equal(f.timers.size, 1);
  f.release(desi);
  await retry;
  checkReady(f);
});

test('A required failure cancels the rest of that attempt before an explicit retry', async t => {
  t.mock.method(console, 'warn', () => {});
  const f = fixture(t);
  const pending = f.layer.ensure();
  f.open().find(r => r.name === core[1]).finish(new Error('Offline'));
  await pending;
  f.checkPending([]);
  assert.ok(f.requests.every(r => r.signal.aborted));
  assert.ok(f.layer.status.failed && !f.layer.status.loaded && !f.layer.status.loading);
  assert.equal(f.scene.children.length, 0);
  assert.equal(f.timers.size, 0);
  for (let i = 0; i < 120; ++i) f.layer.ensure();
  assert.equal(f.requests.length, all.length);
  const retry = f.layer.ensure(true);
  assert.equal(f.layer.ensure(true), retry);
  f.checkPending(all);
  assert.ok(f.open().every(r => !r.signal.aborted));
  f.release(...all);
  await retry;
  checkReady(f);
});

test('A stationary view can rest during transfers and wakes when each layer arrives', async t => {
  const source = readFileSync(new URL('../src/scene-cosmic.js', import.meta.url), 'utf8');
  const getter = source.match(/get\s+pendingVisuals\s*\(\)\s*\{([^}]+)\}/);
  assert.ok(getter);
  assert.doesNotMatch(getter[1], /survey\.status\.loading/);
  assert.match(getter[1], /localGroup\.fading/);
  // Another scene never waits for the map: nothing in it would draw a hidden map.
  assert.match(readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8'), /&&\s*!\(activeSceneKey==='cosmic'&&\(cosmic\.pendingVisuals\|\|cosmic\.storyStars\.fading\|\|guidesFading\|\|hud\.namesComing\)\)&&/);
  let wakes = 0;
  const stage = { continuous: true, request() {} };
  const f = fixture(t, () => { if (!stage.continuous) ++wakes; });
  const { layer } = f;
  const rest = createRestFrame(stage);
  t.after(() => rest.dispose());
  function park() {
    const before = wakes;
    for (let i = 0; i < 150; ++i) {
      f.advance(1000 / 60);
      layer.ensure();
      const moving = layer.changingScale || (layer.status.loaded && layer.fade < 1);
      stage.continuous = !rest.update(!moving);
      if (!stage.continuous) break;
    }
    assert.ok(rest.idle);
    assert.equal(wakes, before);
    assert.equal(f.requests.length, all.length);
  }
  const pending = layer.ensure();
  park();
  for (const names of [core, [ks], [shape], [desi]]) {
    const before = wakes;
    f.release(...names);
    await flush();
    assert.ok(wakes > before && wakes <= before + 2);
    park();
  }
  await pending;
  checkReady(f);
});

test('Disposing an incomplete survey frees existing buffers and never wakes the view again', async t => {
  let changes = 0;
  const f = fixture(t, () => ++changes);
  const pending = f.layer.ensure();
  f.release(...core, desi);
  await flush();
  const released = [];
  for (const p of f.scene.children) {
    for (const resource of [p.geometry, p.material]) {
      const i = released.push(0) - 1;
      resource.addEventListener('dispose', () => ++released[i]);
    }
  }
  f.checkPending([shape, ks]);
  const before = changes;
  f.layer.dispose();
  await pending;
  f.layer.dispose();
  await f.layer.ensure(true);
  assert.deepEqual(released, [1, 1, 1, 1, 1, 1]);
  assert.equal(f.requests.length, all.length);
  assert.equal(changes, before);
  assert.equal(f.layer.status.loading, false);
});

test('The shared source index checks both tags and reproduces all three arrays in either order', async () => {
  const source = new Int16Array(bytes(files.get(core[0])), 16);
  const a = bytes(files.get(shape)), b = bytes(files.get(ks));
  const baseline = matchShapes(a, source), photometry = matchKs(b, source);
  for (const order of [['shapes', 'ks'], ['ks', 'shapes']]) {
    const reader = create2MRSReader(source, new AbortController().signal);
    const input = { shapes: a, ks: b };
    for (const kind of order) {
      const wrong = input[kind].slice(0);
      new Uint8Array(wrong)[12] ^= 1;
      await assert.rejects(reader[kind](wrong), /order/);
      const result = await reader[kind](input[kind]);
      if (kind === 'shapes') assert.equal(Buffer.compare(result, baseline), 0);
      else {
        assert.equal(Buffer.compare(result.table, photometry.table), 0);
        assert.equal(Buffer.compare(result.levels, photometry.levels), 0);
      }
    }
  }
});

test('Deferred decoding lets DESI appear and a cancelled Ks task cannot reattach data', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'scheduler');
  const waits = [];
  Object.defineProperty(globalThis, 'scheduler', { configurable: true, value: {
    yield() {
      const gate = Promise.withResolvers();
      waits.push(gate);
      return gate.promise;
    }
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'scheduler', original);
    else Reflect.deleteProperty(globalThis, 'scheduler');
  });
  const f = fixture(t);
  const pending = f.layer.ensure();
  f.release(...core, shape, desi);
  await flush();
  const [gal, , deep] = f.scene.children;
  assert.ok(deep && f.layer.tables.desi);
  assert.equal(waits.length, 1);
  assert.equal(gal.geometry.attributes.aShape, undefined);
  waits[0].resolve();
  await flush();
  assert.ok(gal.geometry.attributes.aShape);
  f.release(ks);
  await flush();
  assert.equal(waits.length, 2);
  assert.equal(gal.geometry.attributes.aKs, undefined);
  f.layer.dispose();
  waits[1].resolve();
  await pending;
  assert.equal(gal.geometry.attributes.aKs, undefined);
  assert.equal(f.scene.children.length, 0);
});
