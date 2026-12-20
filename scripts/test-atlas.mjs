// node --test scripts/test-atlas.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Resolve the same local engine as the preview. No renderer or server is needed.
const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice(9), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
globalThis.window = {};
const { LOCAL_GROUP_SPECS, localAtlasSize, buildLocalGroup } = await import('../src/local-group.js');
const { startAtlasPreload, filamentOptions } = await import('../src/atlas-preload.js');
const { createFilamentField } = await import('/saltkit/engine/filament-field.js');
const { paintGalaxy } = await import('../src/galaxy-atlas.js');
globalThis.self = {};
await import('../src/atlas-worker.js');
hooks.deregister();
delete globalThis.window;
after(() => {
  delete globalThis.self;
  delete globalThis.location;
  delete globalThis.Worker;
  delete globalThis.__ATLAS_WORKER_FILE__;
});

const origin = 'https://local.test';
const file = origin + '/demo/atlas-worker.js?v=123';
globalThis.location = { origin };
let worker;
class LocalWorker {
  constructor(url, options) {
    this.url = url.href;
    this.type = options.type;
    this.stops = 0;
    worker = this;
  }
  postMessage(jobs) { this.jobs = structuredClone(jobs); }
  terminate() { this.stops++; }
}
function start(lean = false, Worker = LocalWorker, url = file, filaments = false) {
  worker = null;
  globalThis.Worker = Worker;
  globalThis.__ATLAS_WORKER_FILE__ = url;
  return startAtlasPreload({ lean, filaments });
}
const image = (group, spec) => group.getObjectByName(spec.name).children[0].material.uniforms.uDisc.value.image.data;

for (const lean of [false, true]) {
  test('The field arrives first and all buffers match both synchronous generators, lean=' + lean, async () => {
    const preload = start(lean, LocalWorker, file, true);
    assert.equal(preload.pending, true);
    assert.equal(worker.url, file);
    assert.equal(worker.type, 'module');
    const expected = { count: lean ? 151000 : 432000, junctions: 2380, innerRadius: 560 / 5700, seed: 20261219 };
    const [first, ...jobs] = worker.jobs;
    assert.deepEqual(first, { filaments: expected });
    assert.deepEqual(filamentOptions(lean), expected);
    assert.equal(jobs.length, LOCAL_GROUP_SPECS.length);
    const waiting = preload.waitForField(1000);
    let closed = 0, field;
    const sent = new Map();
    self.close = () => { closed++; };
    self.postMessage = (data, transfer) => {
      const received = structuredClone(data, { transfer });
      if (received.field) {
        assert.equal(sent.size, 0);
        assert.equal(field, undefined);
        assert.equal(transfer.length, 2);
        assert.equal(data.field.position.byteLength, 0);
        assert.equal(data.field.light.byteLength, 0);
        field = received.field;
        worker.onmessage({ data: received });
        assert.equal(preload.pending, true);
        return;
      }
      assert.ok(field);
      assert.equal(data.pixels.byteLength, 0);
      sent.set(received.id, received.pixels);
      worker.onmessage({ data: received });
    };
    self.onmessage({ data: worker.jobs });
    assert.equal(preload.pending, false);
    assert.equal(closed, 1);
    assert.equal(worker.stops, 1);
    assert.equal(sent.size, LOCAL_GROUP_SPECS.length);
    assert.equal(await waiting, true);
    assert.equal(await preload.waitForField(), true);
    const fog = preload.takeField();
    assert.equal(fog, field);
    assert.equal(preload.takeField(), null);
    assert.equal(await preload.waitForField(), false);
    const reference = createFilamentField(expected);
    assert.equal(Buffer.compare(new Uint8Array(fog.position.buffer), new Uint8Array(reference.position.buffer)), 0);
    assert.equal(Buffer.compare(fog.light, reference.light), 0);
    const scene = buildLocalGroup({ lean, atlasPreload: preload });
    try {
      for (const spec of LOCAL_GROUP_SPECS) {
        const job = jobs.find(j => j.spec.id === spec.id);
        assert.deepEqual(job.spec.complex, spec.complex);
        assert.equal(job.spec.size, spec.size);
        assert.equal(job.size, lean ? Math.round(spec.size * .625) : spec.size);
        const pixels = image(scene.group, spec);
        assert.equal(pixels, sent.get(spec.id));
        assert.equal(Buffer.compare(pixels, paintGalaxy(spec, job.size)), 0, spec.id);
      }
      assert.equal(preload.finish(), null);
      preload.dispose();
      assert.equal(worker.stops, 1);
    } finally { scene.dispose(); }
  });
}

test('A partial set is used immediately and all missing atlases are painted before return', () => {
  const preload = start(true);
  assert.equal(worker.jobs.length, LOCAL_GROUP_SPECS.length);
  assert.ok(worker.jobs.every(job => job.spec && !job.filaments));
  assert.equal(preload.takeField(), null);
  assert.equal(preload.pending, true);
  const { spec } = worker.jobs[0];
  const late = worker.onmessage;
  let pixels, closed = 0;
  self.close = () => { closed++; };
  self.postMessage = (data, transfer) => {
    const received = structuredClone(data, { transfer });
    assert.equal(received.id, spec.id);
    assert.equal(data.pixels.byteLength, 0);
    pixels = received.pixels;
    worker.onmessage({ data: received });
  };
  self.onmessage({ data: worker.jobs.slice(0, 1) });
  assert.equal(closed, 1);
  const scene = buildLocalGroup({ lean: true, atlasPreload: preload });
  try {
    assert.equal(worker.stops, 1);
    late({ data: { id: spec.id, pixels } });
    for (const host of LOCAL_GROUP_SPECS) {
      const actual = image(scene.group, host);
      if (host.id === spec.id) assert.equal(actual, pixels);
      else assert.equal(Buffer.compare(actual, paintGalaxy(host, localAtlasSize(host, true))), 0);
    }
  } finally { scene.dispose(); }
});

test('Local files, remote origins, unavailable workers and blocked creation fall back safely', () => {
  for (const url of [null, 'file:///atlas-worker.js', 'https://outside.test/worker.js']) {
    assert.equal(start(false, LocalWorker, url).finish().size, 0);
    assert.equal(worker, null);
  }
  assert.equal(start(false, null).finish().size, 0);
  assert.equal(start(false, class { constructor() { throw new Error('Blocked'); } }).finish().size, 0);
  assert.equal(start(false, class extends LocalWorker { postMessage() { throw new Error('Clone'); } }).finish().size, 0);
  assert.equal(worker.stops, 1);
});

test('Failures, invalid buffers and early disposal terminate exactly once', () => {
  for (const fail of [
    () => worker.onerror({ preventDefault() {} }),
    () => worker.onmessageerror(),
    () => worker.onmessage({ data: null }),
    () => worker.onmessage({ data: { id: 'M31', pixels: new Uint8Array(4) } }),
    preload => preload.dispose()
  ]) {
    const preload = start();
    fail(preload);
    assert.equal(preload.pending, false);
    assert.equal(worker.stops, 1);
    assert.equal(preload.finish()?.size ?? 0, 0);
    assert.equal(worker.stops, 1);
  }
});

function leanField() {
  const { count } = filamentOptions(true);
  return { position: new Int16Array(3 * count), light: new Uint8Array(4 * count) };
}

test('Taking the field before the first atlas leaves the remaining jobs intact', async () => {
  const preload = start(true, LocalWorker, file, true);
  const field = leanField();
  const waiting = preload.waitForField(1000);
  worker.onmessage({ data: { field } });
  assert.equal(await waiting, true);
  assert.equal(preload.takeField(), field);
  assert.equal(preload.pending, true);
  const { spec, size } = worker.jobs[1];
  const pixels = new Uint8Array(4 * size * size);
  worker.onmessage({ data: { id: spec.id, pixels } });
  assert.equal(preload.finish().get(spec.id), pixels);
  assert.equal(preload.takeField(), null);
  assert.equal(worker.stops, 1);
});

test('A missed field deadline leaves the worker running for subsequent atlases', async () => {
  const preload = start(true, LocalWorker, file, true);
  assert.equal(await preload.waitForField(1), false);
  for (const ms of [0, -1, Infinity, NaN]) assert.equal(await preload.waitForField(ms), false);
  const waiting = preload.waitForField(1000);
  assert.equal(preload.takeField(), null);
  assert.equal(await waiting, false);
  assert.equal(preload.pending, true);
  worker.onmessage({ data: { field: leanField() } });
  assert.equal(preload.takeField(), null);
  const { spec, size } = worker.jobs[1];
  const pixels = new Uint8Array(4 * size * size);
  worker.onmessage({ data: { id: spec.id, pixels } });
  assert.equal(preload.finish().get(spec.id), pixels);
  assert.equal(worker.stops, 1);
});

test('Missing, invalid or out-of-order field replies unblock every caller and cannot revive the worker', async () => {
  const field = leanField();
  for (const fail of [
    () => worker.onmessage({ data: { field: { position: field.position } } }),
    () => worker.onmessage({ data: { field: { ...field, position: new Uint16Array(field.position.buffer) } } }),
    () => worker.onmessage({ data: { field: { ...field, light: field.light.subarray(1) } } }),
    () => worker.onmessage({ data: { field: { ...field, light: new Uint8Array(field.light.length + 1).subarray(1) } } }),
    () => worker.onmessage({ data: { id: worker.jobs[1].spec.id, pixels: new Uint8Array(4 * worker.jobs[1].size ** 2) } }),
    () => worker.onerror({ preventDefault() {} }),
    () => worker.onmessageerror(),
    preload => preload.dispose()
  ]) {
    const preload = start(true, LocalWorker, file, true);
    const late = worker.onmessage;
    const waiting = [preload.waitForField(1000), preload.waitForField(1000)];
    fail(preload);
    assert.deepEqual(await Promise.all(waiting), [false, false]);
    late({ data: { field } });
    assert.equal(preload.takeField(), null);
    assert.equal(preload.pending, false);
    preload.dispose();
    assert.equal(worker.stops, 1);
  }
});

test('A valid field survives a later atlas error, but disposal drops unclaimed buffers', async () => {
  const field = leanField();
  for (const dispose of [false, true]) {
    const preload = start(true, LocalWorker, file, true);
    worker.onmessage({ data: { field } });
    if (dispose) preload.dispose();
    else worker.onmessageerror();
    assert.equal(await preload.waitForField(1000), !dispose);
    assert.equal(preload.takeField(), dispose ? null : field);
    preload.dispose();
    assert.equal(worker.stops, 1);
  }
  const offline = start(true, null, file, true);
  assert.equal(await offline.waitForField(1000), false);
  assert.equal(offline.takeField(), null);
  assert.equal(offline.finish().size, 0);
});

test('A failed field generator closes its worker before any partial response', () => {
  let closed = 0;
  self.close = () => { closed++; };
  self.postMessage = () => assert.fail('Unexpected field transfer');
  assert.throws(() => self.onmessage({ data: [{ filaments: { count: 0 } }] }), RangeError);
  assert.equal(closed, 1);
});
