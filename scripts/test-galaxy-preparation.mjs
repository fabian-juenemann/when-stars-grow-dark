// node --test scripts/test-galaxy-preparation.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice(9), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
const { createGalaxyPreparation } = await import('../src/galaxy-preparation.js');
const { buildGalaxyField } = await import('/saltkit/engine/galaxy-field.js');
globalThis.self = {};
await import('../src/galaxy-worker.js');
hooks.deregister();
after(() => {
  delete globalThis.self;
  delete globalThis.Worker;
  delete globalThis.location;
  delete globalThis.__GALAXY_WORKER_FILE__;
});

class LocalWorker {
  jobs = [];
  stops = 0;
  postMessage(data) { this.jobs.push(structuredClone(data)); }
  run(index, edit = value => value) {
    self.postMessage = (data, transfer) => {
      assert.equal(transfer.length, 3);
      const received = structuredClone(data, {transfer});
      for (const buffer of transfer) assert.equal(buffer.byteLength, 0);
      this.onmessage({data: edit(received)});
    };
    self.onmessage({data: this.jobs[index]});
  }
  terminate() { this.stops++; }
}

const options = {lean: true, count: 1000};
const spiral = {seed: 9, type: 20, family: 'spiral', early: false, thickness: .16};
const dwarf = {seed: 33, type: 11};
const nextTurn = () => Promise.resolve();

test('the hashed worker transfers the same three buffers as the local generator', async t => {
  const origin = 'https://local.test';
  const file = origin + '/demo/galaxy-worker.2026.js';
  let worker;
  globalThis.location = { origin };
  globalThis.__GALAXY_WORKER_FILE__ = file;
  globalThis.Worker = class extends LocalWorker {
    constructor(url, settings) {
      super();
      assert.equal(url.href, file);
      assert.equal(settings.type, 'module');
      worker = this;
    }
  };
  const queue = createGalaxyPreparation(options);
  t.after(() => queue.dispose());
  const record = {...spiral, extra: () => {}};
  const result = queue.prepare(record);
  record.seed++;
  await nextTurn();
  assert.equal(queue.pending, true);
  assert.deepEqual(worker.jobs[0].record, spiral);
  worker.run(0);
  assert.deepEqual(await result, buildGalaxyField(spiral, options));
  assert.equal(queue.pending, false);
  queue.dispose();
  queue.dispose();
  assert.equal(worker.stops, 1);
  assert.equal(await queue.prepare(dwarf), null);
});

test('one running job yields to the latest selection and ignores stale replies', async t => {
  const worker = new LocalWorker();
  const queue = createGalaxyPreparation({...options, workerFactory: () => worker});
  t.after(() => queue.dispose());
  const first = queue.prepare(spiral);
  await nextTurn();
  const second = queue.prepare({seed: 45});
  const third = queue.prepare(dwarf);
  assert.equal(await first, null);
  assert.equal(await second, null);
  assert.equal(worker.jobs.length, 1);
  worker.run(0);
  assert.equal(worker.jobs.length, 2);
  assert.equal(worker.jobs[1].record.seed, dwarf.seed);
  worker.onmessage({data: {id: worker.jobs[0].id}});
  assert.equal(queue.pending, true);
  worker.run(1);
  assert.deepEqual(await third, buildGalaxyField(dwarf, options));
  assert.equal(worker.stops, 0);
});

test('signal, cancel and dispose suppress queued or in-flight results', async () => {
  const worker = new LocalWorker();
  const queue = createGalaxyPreparation({...options, workerFactory: () => worker});
  const controller = new AbortController();
  const result = queue.prepare(spiral, {signal: controller.signal});
  await nextTurn();
  controller.abort();
  assert.equal(await result, null);
  assert.equal(await queue.prepare(dwarf, {signal: controller.signal}), null);
  const queued = queue.prepare(dwarf);
  queue.cancel();
  assert.equal(await queued, null);
  assert.equal(queue.pending, false);
  const latest = queue.prepare(spiral);
  const lateReply = worker.onmessage;
  queue.dispose();
  lateReply({data: {id: worker.jobs[0].id}});
  assert.equal(await latest, null);
  assert.equal(worker.stops, 1);
});

test('disabled, foreign, failing and timed out workers use the synchronous fallback', async () => {
  const expected = buildGalaxyField(spiral, options);
  for (const file of ['', 'https://other.invalid/worker.js', 'file:///local/worker.js']) {
    globalThis.__GALAXY_WORKER_FILE__ = file;
    const queue = createGalaxyPreparation(options);
    assert.deepEqual(await queue.prepare(spiral), expected);
    queue.dispose();
  }
  for (const reason of ['start', 'posting', 'error', 'message', 'timeout', 'seed', 'family', 'lean']) {
    const worker = new LocalWorker();
    let starts = 0;
    if (reason === 'posting') worker.postMessage = () => { throw new Error('Blocked'); };
    const queue = createGalaxyPreparation({...options, timeoutMs: reason === 'timeout' ? 5 : 800,
      workerFactory: () => {
        starts++;
        if (reason === 'start') throw new Error('Unavailable');
        return worker;
      }});
    const result = queue.prepare(spiral);
    await nextTurn();
    if (reason === 'error') worker.onerror({});
    if (reason === 'message') worker.onmessageerror({});
    if (['seed', 'family', 'lean'].includes(reason)) {
      worker.run(0, data => {
        data.field[reason] = null;
        return data;
      });
    }
    assert.deepEqual(await result, expected, reason);
    assert.equal(worker.stops, reason === 'start' ? 0 : 1);
    if (reason !== 'timeout') {
      queue.release();
      assert.deepEqual(await queue.prepare(spiral), expected);
      assert.equal(starts, 1, reason);
    }
    queue.dispose();
  }
});

function timedQueue(t) {
  t.mock.timers.enable({apis: ['setTimeout']});
  const workers = [];
  const queue = createGalaxyPreparation({...options, workerFactory() {
    const worker = new LocalWorker();
    workers.push(worker);
    return worker;
  }});
  t.after(() => queue.dispose());
  return {queue, workers};
}

test('one stalled worker can recover on a later visit without delaying the current selection', async t => {
  const {queue, workers} = timedQueue(t);
  const first = queue.prepare(spiral);
  await nextTurn();
  const late = workers[0].onmessage;
  t.mock.timers.tick(3199);
  assert.equal(queue.pending, true);
  assert.equal(workers[0].stops, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(await first, buildGalaxyField(spiral, options));
  assert.equal(workers[0].stops, 1);
  assert.deepEqual(await queue.prepare(dwarf), buildGalaxyField(dwarf, options));
  queue.release();
  queue.release();
  assert.equal(workers.length, 1);
  const next = queue.prepare(dwarf);
  await nextTurn();
  assert.equal(workers.length, 2);
  late({data: {id: workers[0].jobs[0].id}});
  assert.equal(queue.pending, true);
  workers[1].run(0);
  assert.deepEqual(await next, buildGalaxyField(dwarf, options));
  assert.equal(queue.pending, false);
});

test('only the latest request survives a timeout, with no third attempt on a slow device', async t => {
  const {queue, workers} = timedQueue(t);
  const first = queue.prepare(spiral);
  await nextTurn();
  const superseded = queue.prepare({seed: 47});
  const last = queue.prepare(dwarf);
  assert.equal(await first, null);
  assert.equal(await superseded, null);
  t.mock.timers.tick(3200);
  assert.deepEqual(await last, buildGalaxyField(dwarf, options));
  queue.release();
  const next = queue.prepare(spiral);
  await nextTurn();
  t.mock.timers.tick(3200);
  assert.deepEqual(await next, buildGalaxyField(spiral, options));
  queue.release();
  assert.deepEqual(await queue.prepare(dwarf), buildGalaxyField(dwarf, options));
  assert.deepEqual(workers.map(w => w.stops), [1, 1]);
});

test('dispose after a timeout prevents any later worker start', async t => {
  const {queue, workers} = timedQueue(t);
  const result = queue.prepare(spiral);
  await nextTurn();
  t.mock.timers.tick(3200);
  await result;
  queue.dispose();
  queue.release();
  assert.equal(await queue.prepare(dwarf), null);
  assert.equal(workers.length, 1);
});
