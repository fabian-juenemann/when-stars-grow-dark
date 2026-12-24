// Run node --test scripts/test-silent-scenes.mjs without a GPU or network.
// The real scenes open and stay usable while an image or model never answers.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createSolarScene } = await import('../src/scene-solar.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { setSunMapLoader, sunMaps } = await import('../src/sun-maps.js');
const { ARRIVAL_LIMIT } = await import('../src/optional-asset.js');
const { IMAGE_LIMIT } = await import('../src/evidence-class.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const box = () => new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()));

/** Requests whose address matches `held` answer when the test says so. All others arrive at once. */
function network(held) {
  const open = [], released = [];
  const answer = (url, signal, value) => {
    if (!held.test(url)) return Promise.resolve(value());
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      open.push({ url, signal, arrive: () => resolve(value()) });
    });
  };
  return {
    open, released,
    of: name => open.filter(job => job.url.includes(name)),
    load: async (url, srgb, width, { signal, onLease } = {}) => {
      const map = await answer(url, signal, () => new T.Texture({ width, height: width / 2 }));
      onLease?.({ release() { released.push(url.match(/([^/]+)\.webp/)[1]); }, releaseSource() {} });
      return map;
    },
    models: { load: (url, signal) => answer(url, signal, () => ({ scene: box() })), release() {} }
  };
}
/** Build the scene on a clock that the test turns. It has two seconds, far less than any time limit. */
async function opened(t, create, options) {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({}) }));
  t.mock.method(console, 'warn', () => {});
  let now = 1000, scene = null;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pass = async ms => { now += ms; t.mock.timers.tick(ms); await settle(); };
  void create(options).then(built => { scene = built; t.after(() => built.dispose()); });
  for (let i = 0; i < 200 && !scene; i++) {
    await pass(10);
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.ok(scene, 'the scene waits for an image that never comes');
  return { scene, pass };
}
/** Whether some work has ended by now. */
async function ended(work) {
  let done = false;
  void work.then(() => { done = true; });
  await settle();
  return done;
}

test('a silent map of the Sun holds up no other destination and the Sun only for a moment', async t => {
  const net = network(/photosphere/);
  setSunMapLoader(net.load);
  t.after(() => setSunMapLoader(null));
  const { scene: solar, pass } = await opened(t, createSolarScene, { lean: true, ...net });
  assert.equal(net.of('photosphere').length, 1);

  assert.equal(await ended(solar.prepareBodyView('mars')), true);
  assert.equal(solar.getImageState('mars'), 'ready');
  const sun = solar.prepareBodyView('sun');
  assert.equal(await ended(sun), false);
  assert.equal(solar.getImageState('sun'), 'loading');
  await pass(ARRIVAL_LIMIT);
  assert.equal(await ended(sun), true);
  assert.equal(sunMaps.uSunMaps.value, 0);

  // Asking again after the long silence replaces the request.
  await pass(IMAGE_LIMIT);
  assert.equal(solar.getImageState('sun'), 'stalled');
  const again = solar.prepareBodyView('sun');
  await settle();
  const [silent, fresh] = net.of('photosphere');
  assert.equal(silent.signal.aborted, true);
  assert.equal(fresh.signal.aborted, false);
  fresh.arrive();
  assert.equal(await ended(again), true);
  assert.equal(solar.getImageState('sun'), 'ready');
  assert.equal(sunMaps.uSunMaps.value, 1);
});

test('the Solar System opens without a single image and each globe changes when its image arrives', async t => {
  const net = network(/./);
  const { scene: solar, pass } = await opened(t, createSolarScene, { lean: true, ...net });
  const globe = solar.scene.getObjectByName('Mars') ?? find(solar.scene, 'Mars atmosphere');
  const plain = globe.material.uniforms.globe.value;
  assert.equal(plain.image.width, 1);
  const visits = ['mars', 'earth_solar', 'triton', 'jwst', 'ceres'].map(key => solar.prepareBodyView(key));
  await pass(ARRIVAL_LIMIT - 1);
  for (const visit of visits) assert.equal(await ended(visit), false);
  await pass(1);
  for (const visit of visits) assert.equal(await ended(visit), true);
  for (const key of ['mars', 'earth_solar', 'triton', 'jwst', 'ceres']) assert.equal(solar.getImageState(key), 'loading');

  net.of('mars-4k')[0].arrive();
  await settle();
  assert.notEqual(globe.material.uniforms.globe.value, plain);
  assert.equal(solar.getImageState('mars'), 'ready');
  assert.equal(solar.getImageState('earth_solar'), 'loading');
  // After the long silence every stand-in stays, and the card can say so. Nothing else was invented meanwhile.
  await pass(IMAGE_LIMIT);
  assert.equal(await ended(solar.pictures), true);
  const colour = name => find(solar.scene, name).material.uniforms.globe.value.image;
  assert.deepEqual(['Uranus atmosphere', 'Neptune atmosphere'].map(name => colour(name).width), [1, 1]);
  assert.equal(solar.getImageState('earth_solar'), 'stalled');
});
function find(scene, material) {
  let found = null;
  scene.traverse(obj => { if (obj.material?.name === material) found = obj; });
  return found;
}

test('a simple shape stands in for every spacecraft and for Bennu until the model arrives', async t => {
  const net = network(/spacecraft/);
  const { scene: solar, pass } = await opened(t, createSolarScene, { lean: true, ...net });
  const camera = new T.PerspectiveCamera(54, 16 / 9, .001, 5600);
  const names = { bennu: '101955 Bennu', parker: 'Parker Solar Probe', iss: 'ISS', tess: 'TESS', jwst: 'James Webb (JWST)',
    roman: 'Nancy Grace Roman', rosetta: 'ESA Rosetta', juno: 'Juno', cassini: 'Cassini-Huygens', voyager: 'Voyager 1' };
  const look = key => {
    const { pos, target } = solar.getBodyView(key);
    camera.position.fromArray(pos);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    solar.update(.5, 0, { camera, free: true, dimensions: new T.Vector2(1280, 720) });
    solar.scene.updateMatrixWorld(true);
    const anchor = solar.scene.getObjectByName(names[key]), shown = [];
    let there = true;
    for (let p = anchor; p; p = p.parent) there &&= p.visible;
    if (there) anchor.traverseVisible(o => { if (o.isMesh) shown.push(o); });
    return { shown, anchor };
  };
  const shapes = new Map();
  for (const key of Object.keys(names)) {
    void solar.prepareBodyView(key);
    const { shown } = look(key);
    assert.deepEqual(shown.map(mesh => mesh.name), ['Stand-in for ' + names[key]], key);
    const size = new T.Box3().setFromObject(shown[0]).getSize(new T.Vector3());
    // As large as the model that will take its place, and in the middle of the view.
    shapes.set(key, shown[0].scale.x);
    assert.ok(Math.max(size.x, size.y, size.z) > .7 * shown[0].scale.x && Math.max(size.x, size.y, size.z) < 1.1 * shown[0].scale.x, key);
    const centre = shown[0].getWorldPosition(new T.Vector3()).project(camera);
    assert.ok(Math.abs(centre.x) < .35 && Math.abs(centre.y) < .35 && centre.z < 1, key + ' ' + centre.toArray());
  }
  await pass(IMAGE_LIMIT);
  assert.equal(solar.getImageState('bennu'), 'stalled');
  assert.equal(look('bennu').shown.length, 1);
  void solar.prepareBodyView('bennu');
  await settle();
  net.of('bennu').at(-1).arrive();
  await settle();
  assert.equal(solar.getImageState('bennu'), 'ready');
  const { shown, anchor } = look('bennu');
  assert.deepEqual([shown.length, shown[0].name], [1, '']);
  assert.equal(anchor.getObjectByName('Stand-in for ' + names.bennu).visible, false);
  // A model that the parked scene has given back leaves its place to the shape again.
  solar.setParked(true);
  await pass(60000);
  solar.setParked(false);
  assert.deepEqual(look('bennu').shown.map(mesh => mesh.name), ['Stand-in for ' + names.bennu]);
  let freed = 0;
  const [stand] = look('juno').shown;
  stand.geometry.addEventListener('dispose', () => freed++);
  stand.material.addEventListener('dispose', () => freed++);
  solar.dispose();
  assert.equal(freed, 2);
});

test('a model stays hidden behind its shape until the host has prepared it', async t => {
  const net = network(/nothing/), ready = Promise.withResolvers();
  const { scene: solar } = await opened(t, createSolarScene, { lean: true, ...net, prepareModel: () => ready.promise });
  const camera = new T.PerspectiveCamera(54, 16 / 9, .001, 5600);
  camera.position.fromArray(solar.getBodyView('bennu').pos);
  const shown = () => {
    solar.update(.5, 0, { camera, free: true, dimensions: new T.Vector2(1280, 720) });
    const names = [];
    solar.scene.getObjectByName('101955 Bennu').traverseVisible(o => { if (o.isMesh) names.push(o.name); });
    return names;
  };
  await settle();
  assert.deepEqual(shown(), ['Stand-in for 101955 Bennu']);
  ready.resolve();
  await settle();
  assert.deepEqual(shown(), ['']);
});

test('a silent map of a moon does not keep the scene of a visitor who has left', async t => {
  const net = network(/charon|titan\.|voyager/);
  const { scene: solar, pass } = await opened(t, createSolarScene, { lean: false, ...net });
  const arrival = solar.prepareBodyView('pluto');
  void solar.prepareBodyView('voyager');
  void solar.prepareBodyView('titan');
  await settle();
  assert.deepEqual(['charon', 'titan', 'voyager'].map(name => net.of(name).length), [1, 1, 1]);
  solar.setParked(true);
  await pass(ARRIVAL_LIMIT);
  assert.equal(await ended(arrival), true);
  assert.deepEqual(net.released, []);

  // The loans go back a minute later, and the open requests end.
  await pass(60000);
  assert.ok(net.released.includes('pluto'), net.released.join());
  assert.deepEqual(net.open.map(job => job.signal.aborted), net.open.map(() => true));

  // The next visit starts anew and does not wait for the old request.
  solar.setParked(false);
  const back = solar.prepareBodyView('pluto');
  await settle();
  assert.equal(net.of('charon').length, 2);
  net.of('charon')[1].arrive();
  assert.equal(await ended(back), true);
  assert.equal(solar.getImageState('charon'), 'ready');
  assert.equal((await back).length, 2);
});

test('Gaia is there from the start and needs no file, while the image of Earth is silent', async t => {
  const net = network(/earth-day/);
  const { scene: gaia, pass } = await opened(t, createEarthGaiaScene, { lean: true, ...net });
  assert.ok(gaia.gaiaGroup.getObjectByName('Gaia spacecraft') && gaia.report().gaiaTriangles[0] > 1000);
  assert.equal(await ended(gaia.prepareView('gaia')), true);
  assert.deepEqual(['gaia', 'earth'].map(gaia.getImageState), ['ready', 'loading']);
  assert.equal(net.open.length, 1);

  // An arrival at Earth waits only a moment.
  const arrival = gaia.prepareView('earth');
  assert.equal(await ended(arrival), false);
  await pass(ARRIVAL_LIMIT);
  assert.equal(await ended(arrival), true);
  await pass(IMAGE_LIMIT);
  assert.equal(gaia.getImageState('earth'), 'stalled');

  // Trying again cancels the silent request, and the image takes its place late.
  void gaia.prepareView('earth');
  await settle();
  assert.deepEqual(net.open.map(job => job.signal.aborted), [true, false]);
  net.open[1].arrive();
  await settle();
  assert.equal(gaia.getImageState('earth'), 'ready');
});

test('closing a scene ends every open request', async t => {
  const net = network(/./);
  setSunMapLoader(net.load);
  t.after(() => setSunMapLoader(null));
  const { scene: solar } = await opened(t, createSolarScene, { lean: true, ...net });
  void solar.prepareBodyView('triton');
  void solar.prepareBodyView('juno');
  await settle();
  const own = net.open.filter(job => !/sun/.test(job.url));
  assert.ok(own.length > 10);
  solar.dispose();
  // Every drawn Sun shares its maps, so they outlive this scene.
  assert.deepEqual(own.filter(job => !job.signal.aborted).map(job => job.url), []);
});
