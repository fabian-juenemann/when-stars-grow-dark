// node --test scripts/test-atlas.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { setImmediate as turn } from 'node:timers/promises';
import { PerspectiveCamera } from 'three';

// Resolve the same local engine as the preview. No renderer or server is needed.
const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice(9), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
globalThis.window = {};
const { LOCAL_GROUP_SPECS, localAtlasSize, buildLocalGroup, neighbourView } = await import('../src/local-group.js');
const { startAtlasPreload, filamentOptions } = await import('../src/atlas-preload.js');
const { createFilamentField } = await import('/saltkit/engine/filament-field.js');
const { paintGalaxy } = await import('../src/galaxy-atlas.js');
const { NEIGHBOUR_MAPS, loadNeighbourMap, neighbourAtlas, neighbourStars, readNeighbourMap } = await import('../src/neighbour-maps.js');
globalThis.self = {};
await import('../src/atlas-worker.js');
hooks.deregister();
delete globalThis.window;
after(() => {
  delete globalThis.self;
  delete globalThis.location;
  delete globalThis.Worker;
  delete globalThis.__ATLAS_WORKER_FILE__;
  globalThis.fetch = network;
});

// The worker asks for the packed maps of the neighbours. Serve the files of the app, or nothing at all.
const network = globalThis.fetch;
let online = true, asked = [], slow = null;
const read = file => readFile(new URL('../assets/' + file, import.meta.url));
globalThis.fetch = async url => {
  asked.push(url);
  if (slow?.file && url.endsWith(slow.file)) await slow.arrives;
  return online ? new Response(await read(url.split('/assets/')[1])) : new Response(null, { status: 404 });
};
const arrayBuffer = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const measured = async id => readNeighbourMap(arrayBuffer(await read(NEIGHBOUR_MAPS[id].file)));

const origin = 'https://local.test';
const file = origin + '/demo/atlas-worker.js?v=123';
globalThis.location = { origin, href: origin + '/' };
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
const points = (group, spec) => group.getObjectByName(spec.name).children.find(c => c.isPoints).geometry;

for (const [lean, connected] of [[false, true], [true, true], [true, false]]) {
  test('The field arrives first, then the measured or painted galaxies, lean=' + lean + ', online=' + connected, async () => {
    online = connected;
    asked = [];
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
      sent.set(received.id, received);
      worker.onmessage({ data: received });
    };
    await self.onmessage({ data: worker.jobs });
    assert.equal(preload.pending, false);
    assert.equal(closed, 1);
    assert.equal(worker.stops, 1);
    // One request for each galaxy, on the origin of the page.
    assert.deepEqual(asked.toSorted(), LOCAL_GROUP_SPECS.map(s => origin + '/assets/' + NEIGHBOUR_MAPS[s.id].file).toSorted());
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
        const { catalogue } = sent.get(spec.id);
        assert.equal(pixels, sent.get(spec.id).pixels);
        if (!connected) {
          assert.equal(catalogue, null);
          assert.equal(scene.measured.has(spec.id), false);
          assert.equal(Buffer.compare(pixels, paintGalaxy(spec, job.size)), 0, spec.id);
          continue;
        }
        const map = await measured(spec.id), stars = neighbourStars(map, spec, job.share);
        assert.equal(Buffer.compare(pixels, neighbourAtlas(map, job.size)), 0, spec.id);
        assert.deepEqual(catalogue, stars);
        assert.equal(scene.measured.get(spec.id), stars.light.length / 2);
        // Every drawn star is one of the catalogue. Only the named clusters of the Clouds follow behind.
        const { drawRange, attributes } = points(scene.group, spec), known = stars.position.length;
        assert.deepEqual(attributes.position.array.slice(0, known), stars.position);
        assert.equal(drawRange.count - known / 3, { LMC: 90, SMC: 54 }[spec.id] ?? 0);
      }
      assert.equal(scene.waiting.size, 0);
      assert.equal(preload.collect(), null);
      preload.dispose();
      assert.equal(worker.stops, 1);
    } finally { scene.dispose(); }
  });
}

test('Local files, remote origins, unavailable workers and blocked creation fall back safely', () => {
  for (const url of [null, 'file:///atlas-worker.js', 'https://outside.test/worker.js']) {
    assert.equal(start(false, LocalWorker, url).collect().size, 0);
    assert.equal(worker, null);
  }
  assert.equal(start(false, null).collect().size, 0);
  assert.equal(start(false, class { constructor() { throw new Error('Blocked'); } }).collect().size, 0);
  assert.equal(start(false, class extends LocalWorker { postMessage() { throw new Error('Clone'); } }).collect().size, 0);
  assert.equal(worker.stops, 1);
});

test('Failures, invalid buffers and early disposal terminate exactly once', () => {
  for (const fail of [
    () => worker.onerror({ preventDefault() {} }),
    () => worker.onmessageerror(),
    () => worker.onmessage({ data: null }),
    () => worker.onmessage({ data: { id: 'M31', pixels: new Uint8Array(4), catalogue: null } }),
    ...[undefined, {}, { position: new Int16Array(6), light: new Uint8Array(2) }, { position: new Int16Array(0), light: new Uint8Array(0) }].map(catalogue => () => {
      const { spec, size } = worker.jobs[0];
      worker.onmessage({ data: { id: spec.id, pixels: new Uint8Array(4 * size * size), catalogue } });
    }),
    preload => preload.dispose()
  ]) {
    const preload = start();
    fail(preload);
    assert.equal(preload.pending, false);
    assert.equal(worker.stops, 1);
    assert.equal(preload.collect()?.size ?? 0, 0);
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
  worker.onmessage({ data: { id: spec.id, pixels, catalogue: null } });
  assert.equal(preload.collect().get(spec.id).pixels, pixels);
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
  worker.onmessage({ data: { id: spec.id, pixels, catalogue: null } });
  assert.equal(preload.collect().get(spec.id).pixels, pixels);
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
  assert.equal(offline.collect().size, 0);
});

test('A failed field generator tells the page and closes its worker', async () => {
  let closed = 0;
  const said = [];
  self.close = () => { closed++; };
  self.postMessage = data => said.push(data);
  await self.onmessage({ data: [{ filaments: { count: 0 } }] });
  assert.deepEqual(said, [null]);
  assert.equal(closed, 1);
});

const M31 = LOCAL_GROUP_SPECS.find(s => s.id === 'M31');
/** Draws the group from a close view of M31, or from the same place with the back to it. */
function look(scene, { away = false, opacity = 1, resolved } = {}) {
  const [x, y, z, ...target] = neighbourView('M31', 1, 'pole'), camera = new PerspectiveCamera(50, 1.6, .01, 400);
  camera.position.set(x, y, z);
  if (away) camera.lookAt(2 * x - target[0], 2 * y - target[1], 2 * z - target[2]); else camera.lookAt(...target);
  camera.updateMatrixWorld();
  scene.group.updateMatrixWorld(true);
  scene.update(opacity, x, y, z, Math.hypot(x, y, z), camera, 900, resolved);
}
const parts = scene => Object.fromEntries(LOCAL_GROUP_SPECS.map(s => [s.id, scene.part(s.id)]));
const discs = (scene, spec) => scene.group.children.filter(c => c.name === spec.name);
/** A scene whose four files are all on their way. The test decides when each arrives and when its upload is done. */
async function pendingScene(options) {
  const log = { changed: [], frames: 0, uploads: [], stopped: 0, clock: 1000 };
  let receive;
  const scene = buildLocalGroup({ lean: true, now: () => log.clock, invalidate: () => log.frames++, changed: id => log.changed.push(id), ...options,
    prepare: texture => new Promise(done => log.uploads.push({ texture, done })),
    atlasPreload: { pending: true, collect: r => { receive = r; return new Map(); }, dispose: () => log.stopped++ } });
  const map = await measured('M31');
  const atlas = (spec = M31) => ({ pixels: neighbourAtlas(map, localAtlasSize(spec, true)), catalogue: neighbourStars(map, M31, .46) });
  const settle = async () => { for (const { done } of log.uploads) done(); await turn(); };
  return { scene, log, atlas, settle, receive: (id, value) => receive(id, value) };
}

test('One stalled file does not hold up the other three, and takes its place when it arrives', async () => {
  online = true;
  let arrive;
  slow = { file: NEIGHBOUR_MAPS.SMC.file, arrives: new Promise(done => { arrive = done; }) };
  const preload = start(true), sent = [];
  self.close = () => {};
  self.postMessage = (data, transfer) => { sent.push(data.id); worker.onmessage({ data: structuredClone(data, { transfer }) }); };
  const all = self.onmessage({ data: worker.jobs });
  while (sent.length < 3) await turn();
  // The scene is built while the fourth file still travels.
  const changed = [], scene = buildLocalGroup({ lean: true, atlasPreload: preload, changed: id => changed.push(id) });
  try {
    const smc = LOCAL_GROUP_SPECS.find(s => s.id === 'SMC'), small = Math.round(localAtlasSize(smc, true) / 2);
    assert.deepEqual([...scene.measured.keys()].toSorted(), ['LMC', 'M31', 'M33']);
    assert.deepEqual(parts(scene), { LMC: '', SMC: 'awaited', M31: '', M33: '' });
    assert.equal(Buffer.compare(image(scene.group, smc), paintGalaxy(smc, small)), 0);
    assert.equal(preload.pending, true);
    arrive();
    await all;
    assert.equal(preload.pending, false);
    assert.equal(worker.stops, 1);
    await turn();
    look(scene);
    assert.deepEqual(changed, ['SMC']);
    assert.deepEqual(parts(scene), { LMC: '', SMC: '', M31: '', M33: '' });
    assert.equal(discs(scene, smc).length, 1);
    assert.equal(Buffer.compare(image(scene.group, smc), neighbourAtlas(await measured('SMC'), localAtlasSize(smc, true))), 0);
    assert.equal(points(scene.group, smc).drawRange.count, scene.measured.get('SMC') + 54);
  } finally { slow = null; scene.dispose(); }
});

test('A late map waits for the graphics card, changes places unseen or fades in, and then rests', async () => {
  for (const view of ['front', 'away', 'hidden']) {
    const { scene, log, atlas, settle, receive } = await pendingScene();
    try {
      const before = discs(scene, M31)[0];
      let gone = 0;
      before.children[0].material.uniforms.uDisc.value.addEventListener('dispose', () => gone++);
      const draw = () => look(scene, { away: view === 'away', opacity: view === 'hidden' ? 0 : 1 });
      draw();
      receive('M31', atlas());
      // Until the upload is done, the painted model stays and its card says so.
      draw();
      assert.deepEqual([log.uploads.length, log.frames, scene.part('M31'), scene.measured.size], [1, 0, 'awaited', 0], view);
      assert.deepEqual(discs(scene, M31), [before]);
      assert.equal(scene.fading, false, 'a map on its way lets the view rest');
      await settle();
      assert.deepEqual([log.frames, scene.fading], [1, true], 'asks for one frame');
      draw();
      if (view === 'front') {
        const light = () => discs(scene, M31).map(d => d.children[0].material.uniforms.uLight.value[0]), full = [];
        for (let i = 0; i < 6; i++) {
          assert.deepEqual([scene.part('M31'), scene.fading], ['awaited', true], 'no rest halfway');
          const [old, next] = light();
          full.push(old + next);
          assert.ok(i ? next > 0 && old < full[0] : next === 0);
          log.clock += 100;
          draw();
        }
        assert.ok(Math.max(...full) - Math.min(...full) < 1e-6, 'the two shares always make one galaxy');
        assert.equal(gone, 0);
        log.clock += 200;
        draw();
      }
      assert.deepEqual([scene.part('M31'), log.changed, gone, discs(scene, M31).length], ['', ['M31'], 1, 1], view);
      assert.equal(scene.measured.get('M31'), Math.round(.46 * NEIGHBOUR_MAPS.M31.stars));
      assert.equal(scene.fading, false);
      const { frames } = log;
      for (let i = 0; i < 5; i++) { log.clock += 1000; draw(); }
      assert.equal(log.frames, frames, 'nothing runs on');
    } finally { scene.dispose(); }
  }
});

test('With reduced motion a map changes places in one step, also when the wish comes during a fade', async () => {
  for (const midway of [false, true]) {
    let calm = !midway;
    const { scene, log, atlas, settle, receive } = await pendingScene({ reducedMotion: () => calm });
    try {
      look(scene);
      receive('M31', atlas());
      await settle();
      if (midway) { look(scene); log.clock += 200; look(scene); assert.equal(discs(scene, M31).length, 2); calm = true; }
      const [, next] = midway ? discs(scene, M31) : [];
      look(scene);
      assert.deepEqual([scene.part('M31'), discs(scene, M31).length, log.changed], ['', 1, ['M31']]);
      if (midway) assert.equal(discs(scene, M31)[0], next);
      assert.ok(discs(scene, M31)[0].children[0].material.uniforms.uLight.value[0] > 0);
    } finally { scene.dispose(); }
  }
});

test('A plate shows one model: what is ready changes places first, what still uploads waits', async () => {
  for (const state of ['uploads', 'ready', 'fades']) {
    const { scene, log, atlas, settle, receive } = await pendingScene();
    try {
      look(scene);
      receive('M31', atlas());
      if (state !== 'uploads') await settle();
      if (state === 'fades') { look(scene); log.clock += 200; look(scene); assert.equal(discs(scene, M31).length, 2); }
      const arrived = state !== 'uploads';
      scene.settle();
      assert.deepEqual([scene.part('M31'), log.changed, discs(scene, M31).length], arrived ? ['', ['M31'], 1] : ['awaited', [], 1], state);
      // The view of the plate starts no fade of its own.
      look(scene);
      assert.equal(discs(scene, M31).length, 1, state);
      assert.equal(points(scene.group, M31).drawRange.count === scene.measured.get('M31'), arrived, state);
      scene.settle();
      assert.equal(log.changed.length, +arrived, 'once is enough');
    } finally { scene.dispose(); }
  }
});

test('Beside counted stars a late map shows its light alone, also while it fades in and on a plate', async () => {
  for (const state of ['fades', 'plate']) {
    const { scene, log, atlas, settle, receive } = await pendingScene(), beside = { resolved: false };
    const dots = () => discs(scene, M31).map(d => d.children.some(c => c.isPoints && c.visible)), light = () => discs(scene, M31).at(-1).children[0].material.uniforms.uLight.value[0];
    try {
      look(scene, beside);
      receive('M31', atlas());
      await settle();
      if (state === 'fades') { look(scene, beside); log.clock += 300; look(scene, beside); assert.deepEqual(dots(), [false, false]); log.clock += 800; look(scene, beside); } else scene.settle();
      assert.deepEqual([dots(), scene.part('M31'), light() > 0], [[false], '', true], state);
      look(scene);
      assert.deepEqual(dots(), [true], 'the stars are back with the computed galaxy');
    } finally { scene.dispose(); }
  }
});

test('Four maps that change places in one hidden frame leave a user of the shader programs', async () => {
  const { scene, atlas, settle, receive } = await pendingScene(), users = new Set();
  // The volume and the points of each disc. One that is gone gives up its children.
  const old = LOCAL_GROUP_SPECS.map(spec => [...discs(scene, spec)[0].children]);
  for (const { material: m } of old.flat()) { users.add(m); m.addEventListener('dispose', () => users.delete(m)); }
  try {
    for (const spec of LOCAL_GROUP_SPECS) receive(spec.id, atlas(spec));
    await settle();
    look(scene, { opacity: 0 });
    assert.equal(scene.measured.size, 4);
    // One old disc of the four: its volume and its points. Its picture and its points leave the memory.
    assert.equal(users.size, 2);
    const kept = old.filter(([volume]) => users.has(volume.material));
    assert.equal(kept.length, 1);
    for (const o of kept[0]) assert.deepEqual(Object.keys(o.geometry.attributes), []);
    assert.equal(kept[0][0].material.uniforms.uDisc.value.image, null);
  } finally { scene.dispose(); }
  assert.equal(users.size, 0);
});

test('A failure is told at once, and a view that returns or is saved shows the finished galaxy', async () => {
  // The painted atlas of a failed file still fades in, but the words do not wait for it.
  const failed = await pendingScene(), size = localAtlasSize(M31, true);
  try {
    look(failed.scene);
    failed.receive('M31', { pixels: paintGalaxy(M31, size), catalogue: null });
    assert.deepEqual([failed.scene.part('M31'), failed.log.changed], ['painted', ['M31']]);
    await failed.settle();
    for (let i = 0; i < 12; i++) { look(failed.scene); failed.log.clock += 100; }
    assert.deepEqual([failed.scene.part('M31'), failed.log.changed, discs(failed.scene, M31).length], ['painted', ['M31'], 1]);
  } finally { failed.scene.dispose(); }
  const light = scene => discs(scene, M31).map(d => d.children[0].material.uniforms.uLight.value[0]);
  // A map that was ready while another scene had the screen is there on the return, without a fade.
  const away = await pendingScene();
  try {
    look(away.scene);
    const [full] = light(away.scene);
    away.scene.leave();
    away.receive('M31', away.atlas());
    await away.settle();
    look(away.scene);
    assert.deepEqual([away.scene.part('M31'), light(away.scene)], ['', [full]]);
  } finally { away.scene.dispose(); }
  // A picture saved in the middle of a fade shows one galaxy in its full light.
  const saved = await pendingScene();
  try {
    look(saved.scene);
    const [full] = light(saved.scene);
    saved.receive('M31', saved.atlas());
    await saved.settle();
    look(saved.scene);
    saved.log.clock += 200;
    look(saved.scene);
    assert.equal(light(saved.scene).length, 2);
    saved.scene.settle();
    assert.deepEqual([saved.scene.part('M31'), light(saved.scene)], ['', [full]]);
  } finally { saved.scene.dispose(); }
  const engine = await readFile(new URL('../src/engine.js', import.meta.url), 'utf8'), scene = await readFile(new URL('../src/scene-cosmic.js', import.meta.url), 'utf8');
  assert.match(scene, /leave\(\) \{ survey\.leave\(\); localGroup\.leave\(\); \}/);
  assert.match(engine, /function savedView\(\) \{\s+\/\/[^\n]*\s+cosmic\.settleNeighbours\(\);/);
  assert.equal(engine.match(/cosmic\.neighbourPart/g), null, 'no caller expects the scene to be there already');
});

test('After a failure the painted model stays and is called one', async () => {
  // The worker could not load the file, so it sends the painted atlas in full size.
  const { scene, log, settle, receive } = await pendingScene(), size = localAtlasSize(M31, true);
  try {
    look(scene, { away: true });
    receive('M31', { pixels: paintGalaxy(M31, size), catalogue: null });
    await settle();
    look(scene, { away: true });
    assert.equal(image(scene.group, M31).length, 4 * size * size);
    assert.deepEqual([scene.part('M31'), scene.measured.size, log.changed], ['painted', 0, ['M31']]);
    // The worker itself broke off. Nothing arrives any more.
    for (const id of ['LMC', 'SMC', 'M33']) receive(id, null);
    assert.deepEqual(parts(scene), { LMC: 'painted', SMC: 'painted', M31: 'painted', M33: 'painted' });
    receive('LMC', null);
    assert.deepEqual(log.changed, ['M31', 'LMC', 'SMC', 'M33']);
  } finally { scene.dispose(); }
  // The same through the real handle.
  const preload = start(true), changed = [], group = buildLocalGroup({ lean: true, atlasPreload: preload, changed: id => changed.push(id) });
  try {
    assert.deepEqual(new Set(Object.values(parts(group))), new Set(['awaited']));
    worker.onerror({ preventDefault() {} });
    assert.equal(changed.length, 4);
    assert.deepEqual(new Set(Object.values(parts(group))), new Set(['painted']));
  } finally { group.dispose(); }
});

test('Leaving while a map loads, uploads or fades in drops it cleanly', async () => {
  for (const stage of ['loads', 'uploads', 'fades']) {
    const { scene, log, atlas, settle, receive } = await pendingScene();
    look(scene);
    let gone = 0;
    if (stage !== 'loads') {
      receive('M31', atlas());
      log.uploads[0].texture.addEventListener('dispose', () => gone++);
    }
    if (stage === 'fades') { await settle(); look(scene); log.clock += 200; look(scene); assert.equal(discs(scene, M31).length, 2); }
    const { frames } = log;
    scene.dispose();
    assert.deepEqual([log.stopped, scene.group.children.length, gone], [1, 0, stage === 'loads' ? 0 : 1], stage);
    if (stage === 'loads') receive('M31', atlas());
    if (stage === 'uploads') await settle();
    receive('LMC', null);
    assert.deepEqual([log.uploads.length, log.frames, log.changed], [stage === 'loads' ? 0 : 1, frames, []], stage);
  }
  const preload = start(true), scene = buildLocalGroup({ lean: true, atlasPreload: preload, changed: () => assert.fail('A closed scene hears nothing') });
  scene.dispose();
  assert.equal(worker.stops, 1);
  assert.equal(preload.pending, false);
});

test('A slow line has time, a silent one ends as a failure', async () => {
  const { bytes, sha256, file } = NEIGHBOUR_MAPS.SMC, body = new Uint8Array(await read(file)), served = globalThis.fetch;
  let stopped;
  const line = (pieces, end) => (url, { signal }) => {
    let sent = 0;
    return Promise.resolve(new Response(new ReadableStream({
      async pull(control) {
        if (sent < pieces) {
          await new Promise(done => setTimeout(done, 15));
          control.enqueue(body.slice(Math.floor(sent * bytes / 12), Math.floor(++sent * bytes / 12)));
        } else if (end) control.close();
        else await new Promise((_, fail) => signal.addEventListener('abort', () => { stopped = true; fail(signal.reason); }));
      }
    })));
  };
  try {
    globalThis.fetch = line(12, true);
    assert.equal((await loadNeighbourMap({ url: 'x', bytes, sha256 }, { quiet: 120 })).size, 512);
    globalThis.fetch = line(3, false);
    await assert.rejects(loadNeighbourMap({ url: 'x', bytes, sha256 }, { quiet: 120 }), /stalled/);
    assert.equal(stopped, true);
    globalThis.fetch = (url, { signal }) => new Promise((_, fail) => signal.addEventListener('abort', () => fail(signal.reason)));
    await assert.rejects(loadNeighbourMap({ url: 'x', bytes, sha256 }, { quiet: 20 }), /stalled/);
  } finally { globalThis.fetch = served; }
});
