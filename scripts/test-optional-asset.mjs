// Run node --test scripts/test-optional-asset.mjs offline.
// A view never waits for an image or model that it can do without.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Group, Texture, TextureLoader } from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const { IMAGE_LIMIT } = await import('../src/evidence-class.js');
const { askForArrival, either, loadTexture, optionalAsset, twice, within } = await import('../src/optional-asset.js');
const { createModelLoader, readyToShow } = await import('../src/model-loader.js');
const { ensureSunMaps, setSunMapLoader, sunMaps, sunMapState, wantSunMaps } = await import('../src/sun-maps.js');
const { renewSunCorona, setSunCoronaLoader, sunCorona, sunCoronaState, sunImageState, wantSunCorona } = await import('../src/sun-corona.js');
hooks.deregister();

const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
// Each request answers when the test says so. A cancelled one rejects like fetch.
function open() {
  const jobs = [];
  const request = signal => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    jobs.push({ signal, resolve, reject });
  });
  return { jobs, request };
}
function clock(t, start = 1000) {
  let now = start;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(console, 'warn', () => {});
  return ms => { now += ms; };
}

test('an asset is requested once and takes the place of its stand-in when it arrives', async t => {
  clock(t);
  const { jobs, request } = open(), used = [];
  const asset = optionalAsset({ request, use: value => used.push(value) });
  assert.deepEqual([asset.state, asset.asked, asset.value], ['loading', false, null]);
  asset.want();
  asset.want();
  const arrival = asset.ask();
  assert.equal(jobs.length, 1);
  jobs[0].resolve('image');
  assert.equal(await arrival, 'image');
  assert.deepEqual([asset.state, asset.asked, asset.value, used], ['ready', true, 'image', ['image']]);
  assert.equal(await asset.ask(), 'image');
  asset.want();
  assert.equal(jobs.length, 1);
});

test('asking again after a long silence cancels the old request and never waits for it', async t => {
  const pass = clock(t);
  const { jobs, request } = open(), used = [], unused = [];
  const asset = optionalAsset({ request, use: value => used.push(value), discard: value => unused.push(value) });
  const first = asset.ask();
  pass(IMAGE_LIMIT - 1);
  void asset.ask();
  assert.equal(jobs.length, 1);
  assert.equal(asset.state, 'loading');
  pass(1);
  assert.equal(asset.state, 'stalled');
  // Drawing the object again leaves the request open. Only a visitor starts anew.
  asset.want();
  assert.equal(jobs.length, 1);
  const again = asset.ask();
  assert.deepEqual([jobs.length, jobs[0].signal.aborted, jobs[1].signal.aborted], [2, true, false]);
  assert.equal(asset.state, 'loading');
  await settle();
  assert.equal(asset.state, 'loading');
  jobs[1].resolve('second');
  // Whoever has been waiting since the first request gets the second image.
  assert.deepEqual(await Promise.all([first, again]), ['second', 'second']);
  assert.deepEqual([used, unused], [['second'], []]);
});

test('a late answer to a cancelled request is given back and never shown', async t => {
  const pass = clock(t), jobs = [], used = [], unused = [];
  const asset = optionalAsset({
    request: () => new Promise(resolve => jobs.push(resolve)),
    use: value => used.push(value), discard: value => unused.push(value)
  });
  const waiting = asset.ask();
  pass(IMAGE_LIMIT);
  void asset.ask();
  jobs[0]('late');
  await settle();
  assert.deepEqual([asset.state, used, unused], ['loading', [], ['late']]);
  // Leaving ends the wait at once, also while the server stays silent.
  asset.forget();
  assert.equal(await waiting, null);
  assert.equal(asset.asked, false);
  jobs[1]('later');
  await settle();
  assert.deepEqual([asset.asked, used, unused], [false, [], ['late', 'later']]);
  void asset.ask();
  jobs[2]('image');
  await settle();
  asset.forget();
  assert.deepEqual([asset.value, used, unused], [null, ['image'], ['late', 'later', 'image']]);
});

test('a failure is reported and the next visit tries again', async t => {
  clock(t);
  const { jobs, request } = open();
  const asset = optionalAsset({ request });
  const first = asset.ask();
  jobs[0].reject(new Error('404'));
  assert.equal(await first, null);
  assert.equal(asset.state, 'failed');
  asset.want();
  assert.equal(jobs.length, 1);
  const second = asset.ask();
  assert.equal(asset.state, 'loading');
  jobs[1].resolve('image');
  assert.equal(await second, 'image');
});

test('an arrival waits for the first request and never for a later one', async t => {
  const pass = clock(t);
  for (const miss of [job => job.reject(new Error('404')), () => pass(IMAGE_LIMIT)]) {
    const { jobs, request } = open(), asset = optionalAsset({ request });
    asset.want();
    const first = askForArrival(asset);
    assert.ok(first instanceof Promise && askForArrival(asset) === first && jobs.length === 1);
    miss(jobs[0]);
    await settle();
    // Two flights in a row: the first one starts the new request, and neither waits for it.
    assert.deepEqual([askForArrival(asset), askForArrival(asset), jobs.length, asset.missed], [null, null, 2, true]);
    jobs[1].resolve('image');
    await settle();
    assert.deepEqual([asset.missed, await askForArrival(asset), jobs.length], [false, 'image', 2]);
    asset.forget();
    assert.ok(askForArrival(asset) instanceof Promise);
  }
});

test('a request that fails at once is an ordinary failure', async t => {
  clock(t);
  let tries = 0;
  const asset = optionalAsset({ request() { if (++tries < 3) throw new Error('no loader'); return 'image'; } });
  assert.equal(await asset.ask(), null);
  assert.equal(asset.state, 'failed');
  assert.equal(await asset.ask(), null);
  assert.equal(await asset.ask(), 'image');
  assert.deepEqual([tries, asset.state], [3, 'ready']);
  const drawn = optionalAsset({ request() { throw new Error('no loader'); } });
  drawn.want();
  assert.equal(drawn.state, 'failed');
  // An asset that arrives and cannot be used is given back.
  const back = [], odd = optionalAsset({ request: async () => 'map', use() { throw new Error('no canvas'); }, discard: value => back.push(value) });
  assert.equal(await odd.ask(), null);
  assert.deepEqual([odd.state, odd.value, back], ['failed', null, ['map']]);
});

test('an arrival waits for its images only for a fixed time', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(await within(Promise.resolve('image'), 100), 'image');
  let done = false;
  const silent = within(new Promise(() => {}), 100).then(value => { done = true; return value; });
  t.mock.timers.tick(99);
  await settle();
  assert.equal(done, false);
  t.mock.timers.tick(1);
  assert.equal(await silent, undefined);
});

test('a second source and a second attempt follow a failure, never a cancel', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const small = open(), large = open();
  const load = either(large.request, small.request);
  let gate = new AbortController();
  const image = load(gate.signal);
  large.jobs[0].reject(new Error('404'));
  await settle();
  small.jobs[0].resolve('small');
  assert.equal(await image, 'small');
  const left = load(gate.signal);
  gate.abort();
  await assert.rejects(left, { name: 'AbortError' });
  assert.equal(small.jobs.length, 1);

  const film = open(), retry = twice(film.request);
  gate = new AbortController();
  const picture = retry(gate.signal);
  film.jobs[0].reject(new Error('503'));
  await settle();
  assert.equal(film.jobs.length, 1);
  t.mock.timers.tick(2500);
  await settle();
  film.jobs[1].resolve('image');
  assert.equal(await picture, 'image');
  // The pause leaves nothing behind on a signal that lives on.
  const kept = new Set(), lasting = { aborted: false, throwIfAborted() {}, addEventListener: (_, f) => kept.add(f), removeEventListener: (_, f) => kept.delete(f) };
  let tries = 0;
  const second = twice(() => { if (++tries < 2) throw new Error('at once'); return 'image'; })(lasting);
  await settle();
  assert.equal(kept.size, 1);
  t.mock.timers.tick(2500);
  assert.equal(await second, 'image');
  assert.equal(kept.size, 0);
  assert.equal(await either(() => { throw new Error('at once'); }, () => 'small')(lasting), 'small');
  // A cancel ends the pause as well.
  const stopped = retry(gate.signal);
  film.jobs[2].reject(new Error('503'));
  await settle();
  gate.abort();
  await assert.rejects(stopped, { name: 'AbortError' });
  assert.equal(film.jobs.length, 3);
});

test('the request for a texture can be cancelled and frees the copy of its file', async t => {
  const silent = open(), freed = [];
  t.mock.method(globalThis, 'fetch', (url, { signal }) => silent.request(signal));
  t.mock.method(URL, 'createObjectURL', () => 'blob:1');
  t.mock.method(URL, 'revokeObjectURL', url => freed.push(url));
  const map = new Texture();
  t.mock.method(TextureLoader.prototype, 'load', (url, ready) => ready(map));
  const gate = new AbortController();
  const first = loadTexture('condor.webp', gate.signal);
  gate.abort();
  await assert.rejects(first, { name: 'AbortError' });
  const second = loadTexture('condor.webp', new AbortController().signal);
  silent.jobs[1].resolve({ ok: true, blob: async () => new Blob() });
  assert.equal(await second, map);
  assert.deepEqual(freed, ['blob:1']);
  const third = loadTexture('condor.webp', new AbortController().signal);
  silent.jobs[2].resolve({ ok: false, status: 404 });
  await assert.rejects(third, /404/);
});

test('a second request for a model does not join a silent one', async t => {
  const { jobs, request } = open();
  t.mock.method(globalThis, 'fetch', (url, { signal }) => request(signal));
  const models = createModelLoader();
  t.after(() => models.release());
  const gate = new AbortController();
  const silent = models.load('gaia.glb', gate.signal);
  gate.abort();
  await assert.rejects(silent, { name: 'AbortError' });
  const model = models.load('gaia.glb', new AbortController().signal);
  assert.equal(jobs.length, 2);
  const file = new TextEncoder().encode('{"asset":{"version":"2.0"},"scenes":[{"name":"Gaia"}],"scene":0}');
  jobs[1].resolve({ ok: true, arrayBuffer: async () => file.buffer });
  const { scene } = await model;
  assert.ok(scene instanceof Group);
  assert.equal(scene.name, 'Gaia');
});

test('a host that never finishes preparing a model cannot hide it for good', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let finish, freed = 0;
  const shown = readyToShow(() => new Promise(resolve => { finish = resolve; }));
  t.mock.timers.tick(IMAGE_LIMIT);
  const whenFree = await shown;
  // The model must outlive the work that still uses it.
  whenFree(() => freed++);
  await settle();
  assert.equal(freed, 0);
  finish();
  await settle();
  assert.equal(freed, 1);
  (await readyToShow(() => Promise.reject(new Error('lost'))))(() => freed++);
  assert.equal(freed, 2);
});

test('the maps of the Sun load on their own and start again after a long silence', async t => {
  const pass = clock(t), jobs = [];
  const before = Object.fromEntries(Object.entries(sunMaps).map(([key, slot]) => [key, slot.value]));
  t.after(() => {
    setSunMapLoader(null);
    for (const [key, value] of Object.entries(before)) sunMaps[key].value = value;
  });
  assert.equal(await ensureSunMaps(), false);
  setSunMapLoader((path, srgb, width, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    jobs.push({ path, signal, resolve });
  }));
  for (let frame = 0; frame < 5; frame++) wantSunMaps();
  assert.equal(jobs.length, 3);
  // Two maps arrive and the photosphere stays silent. The quiet Sun remains, as the panel says.
  const [faculae, close] = [new Texture(), new Texture()];
  jobs[1].resolve(faculae);
  jobs[2].resolve(close);
  await settle();
  const quiet = [before.uSunMap, before.uSunFaculae, before.uSunClose, 0];
  const worn = () => [sunMaps.uSunMap.value, sunMaps.uSunFaculae.value, sunMaps.uSunClose.value, sunMaps.uSunMaps.value];
  const same = (a, b) => assert.ok(a.every((value, i) => value === b[i]), JSON.stringify(a.map((value, i) => value === b[i])));
  same(worn(), quiet);
  assert.equal(sunMapState(), 'loading');
  pass(IMAGE_LIMIT);
  assert.equal(sunMapState(), 'stalled');
  // Asking again repeats only the missing map.
  const again = ensureSunMaps();
  assert.equal(jobs.length, 4);
  assert.ok(jobs[0].signal.aborted && !jobs[3].signal.aborted);
  const disc = new Texture();
  jobs[3].resolve(disc);
  assert.equal(await again, true);
  assert.equal(sunMapState(), 'ready');
  same(worn(), [disc, faculae, close, 1]);
});

test('a missing map of the Sun holds back neither of the others', async t => {
  clock(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const before = Object.fromEntries(Object.entries(sunMaps).map(([key, slot]) => [key, slot.value]));
  const reset = () => { for (const [key, value] of Object.entries(before)) sunMaps[key].value = value; };
  t.after(() => { setSunMapLoader(null); reset(); });
  for (const [missing, key] of [['faculae', 'uSunFaculae'], ['ar13664', 'uSunClose']]) for (const silent of [true, false]) {
    reset();
    sunMaps.uSunMaps.value = 0;
    setSunMapLoader((path, srgb, width, { signal }) => {
      if (!path.includes(missing)) return Promise.resolve(Object.assign(new Texture(), { name: path }));
      return silent ? new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })) : Promise.reject(new Error('404'));
    });
    wantSunMaps();
    await settle();
    assert.equal(sunMapState(), 'ready', missing);
    assert.match(sunMaps.uSunMap.value.name, /photosphere/);
    assert.equal(sunMaps[key].value, before[key]);
    const [other, name] = key === 'uSunClose' ? ['uSunFaculae', /faculae/] : ['uSunClose', /ar13664/];
    assert.match(sunMaps[other].value.name, name);
    // The shader blends the close view in only when it is there.
    assert.equal(sunMaps.uSunMaps.value, key === 'uSunClose' ? 0 : 1);
  }
});

test('the photograph of the corona follows the same rule', async t => {
  const pass = clock(t), jobs = [];
  const before = Object.fromEntries(Object.entries(sunCorona).map(([key, slot]) => [key, slot.value]));
  t.after(() => {
    setSunCoronaLoader(null);
    for (const [key, value] of Object.entries(before)) sunCorona[key].value = value;
  });
  let redrawn = 0;
  setSunCoronaLoader((path, srgb, width, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    jobs.push({ signal, resolve, reject });
  }), { changed: () => redrawn++ });
  for (let frame = 0; frame < 5; frame++) wantSunCorona();
  assert.equal(jobs.length, 2);
  // Choosing the filter again keeps a request that is still under way.
  renewSunCorona();
  wantSunCorona();
  assert.deepEqual([jobs.length, sunCoronaState()], [2, 'loading']);
  pass(IMAGE_LIMIT);
  assert.deepEqual([sunCoronaState(), sunCorona.uCoronaMaps.value, redrawn], ['stalled', 0, 0]);
  // After a long silence it starts anew, and the late answer to the old request changes nothing.
  renewSunCorona();
  wantSunCorona();
  assert.deepEqual([jobs.length, jobs[0].signal.aborted, jobs[2].signal.aborted, sunCoronaState()], [4, true, false, 'loading']);
  const corona = new Texture();
  jobs[2].resolve(corona);
  jobs[3].resolve(new Texture());
  await settle();
  assert.deepEqual([sunCoronaState(), sunCorona.uCoronaMaps.value, sunCorona.uCoronaMap.value, redrawn], ['ready', 1, corona, 1]);
  renewSunCorona();
  wantSunCorona();
  assert.deepEqual([jobs.length, sunCoronaState()], [4, 'ready']);
  // Each filter of the Sun reports its own images.
  assert.deepEqual([sunImageState('coronagraph'), sunImageState('true'), sunImageState('halpha')], ['ready', sunMapState(), sunMapState()]);
  assert.notEqual(sunMapState(), 'ready');
});
