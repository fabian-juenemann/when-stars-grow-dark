// Run with node --test scripts/test-solar-light.mjs without a GPU or network.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { journeyLabel, OUTWARD_PEAKS, OUTWARD_SECONDS } from '../src/solar-clock.js';
import { storyOrbit } from '../src/solar-moons.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { EARTH_DOT_MAPS, EARTH_WIND, earthClouds, waveVariance } from '../src/earth-clouds.js';
import { captionOf, CHANGED, creditOf, layersIn } from '../src/picture-caption.js';
import { sunMaps } from '../src/sun-maps.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { sunLatitude } from '../src/planet-relief.js';
import { ROWS, WIDTH } from '../src/relief-format.js';
import { EARTH_DOT_POS, EARTH_SUNLIGHT, MOON_EARTHSHINE, MOON_EXPOSURE, MOON_SUNLIGHT, SUN_POS, SUN_RADIUS, sunlightFraction, makeSolarLight } from '../src/solar-light.js';
import { ARRIVAL_LIMIT } from '../src/optional-asset.js';
import { IMAGE_LIMIT } from '../src/evidence-class.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createSolarScene, MARS_POS, SOLAR_WAYPOINTS } = await import('../src/scene-solar.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { buildScaleGiantsStage, SCALE_GIANTS_LIST } = await import('../src/stage-scale-giants.js');
const { createHypothesisStage } = await import('../src/scene-hypotheses.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const settle = () => new Promise(resolve => setImmediate(resolve));
const vec = (x, y, z) => new T.Vector3(x, y, z);
function close(a, b, tol = 1e-9) {
  assert.ok(a.distanceTo(b) < tol, a.toArray() + ' vs ' + b.toArray());
}

const box = map => new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ map })));
const models = { load: async () => ({ scene: box() }), release() {} };
const silent = { load: () => new Promise(() => {}), release() {} };

async function setup(t, lean = true, load = async () => new T.Texture(), more = {}) {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  const solar = await createSolarScene({ lean, load, models: silent, ...more });
  t.after(() => solar.dispose());
  await solar.pictures;
  const camera = new T.PerspectiveCamera(50, 16 / 9, .001, 5600);
  const dimensions = new T.Vector2(1920, 1080);
  function frame(scene, u, time, free = false, paused = false) {
    const ctx = { camera, dimensions, free, paused };
    scene.update(u, time, ctx);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.before(u, time, ctx);
    scene.scene.updateMatrixWorld(true);
  }
  return { solar, load, camera, frame, get: name => solar.scene.getObjectByName(name) };
}
// What a visit asks for again arrives behind the flight.
const settled = async (turns = 4) => { while (turns--) await new Promise(setImmediate); };
// The same scene with a slow or broken connection. The test turns the clock, so nobody waits for real seconds.
async function badLine(t, lean, load, craft = models) {
  let now = 1000, scene = null;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pass = async ms => { now += ms; t.mock.timers.tick(ms); await settled(); };
  void setup(t, lean, load, { models: craft }).then(built => { scene = built; });
  for (let i = 0; i < 2000 && !scene; i++) await pass(20);
  assert.ok(scene !== null, 'the scene waits for an image');
  return { ...scene, pass };
}

test('The radar map of Venus does not need the one of its clouds', async t => {
  const { solar, camera } = await setup(t, true, async path => path.includes('venus-') && !path.includes('magellan') ? null : new T.Texture());
  await solar.prepareBodyView('venus');
  assert.equal(solar.missingPart('venus'), 'map');
  const { pos, target } = solar.getBodyView('venus');
  camera.position.set(...pos);
  camera.lookAt(...target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const label = () => { const { sub, missing } = solar.projectLabels(camera, 1280, 720).find(o => o.id === 'venus'); return [sub, missing]; };
  assert.deepEqual(label(), ['Illustration, map missing', 'map']);
  assert.equal(await solar.setVenusView('radar'), 'radar');
  assert.equal(label()[1], '');
  assert.doesNotMatch(label()[0], /Illustration/);
  await solar.setVenusView('natural');
  assert.deepEqual(label(), ['Illustration, map missing', 'map']);
});

test('Venus loads its radar map on request, keeps the latest choice and lets the map go', async t => {
  let radar = [], released = 0, venusClouds = null;
  const load = async (path, srgb, width, opts) => {
    if (path.endsWith('venus-uvi-1k.webp')) return venusClouds = new T.Texture();
    if (!path.endsWith('venus-magellan-4k.webp')) return new T.Texture();
    const reply = Promise.withResolvers();
    radar.push({ width, blocks: opts.blocks, ...reply });
    const map = await reply.promise;
    opts.onLease({ release() { released++; } });
    return map;
  };
  const { solar } = await setup(t, false, load);
  let shell = null;
  solar.scene.traverse(o => { if (o.material?.uniforms?.globe?.value === venusClouds) shell = o; });
  const { globe, uBase, uGrade, uTint, uMinnaert, uSide } = shell.material.uniforms, look = () => [uBase, uTint, uGrade, uMinnaert, uSide].map(u => u.value.toArray());
  const shows = map => assert.ok(globe.value === map);
  assert.equal(solar.venusView, 'natural');
  assert.equal(radar.length, 0, 'nothing loads before the choice');
  const natural = look();
  assert.ok(uMinnaert.value.x > 1 && uSide.value.equals(uMinnaert.value), 'the natural view darkens towards the limb');

  // The ultraviolet view shares the cloud map and needs no request.
  assert.equal(await solar.setVenusView('ultraviolet'), 'ultraviolet');
  shows(venusClouds);
  assert.equal(radar.length, 0);
  assert.equal(new Set(uTint.value.toArray()).size, 1, 'ultraviolet is shown in grey');
  assert.equal(uMinnaert.value.length() + uSide.value.length(), 0, 'the law for visible light stays with the natural view');

  // A failed request keeps the view and reports it. The next try may succeed.
  let answer = solar.setVenusView('radar');
  radar[0].reject(Error('offline'));
  assert.equal(await answer, null);
  assert.equal(solar.venusView, 'ultraviolet');
  shows(venusClouds);

  assert.equal(radar[0].blocks, false, 'too grainy for blocks, so the app does not try');

  // Two quick presses share one request, and the later one hears of its failure.
  const presses = [solar.setVenusView('radar'), solar.setVenusView('radar')];
  assert.equal(radar.length, 2);
  radar[1].reject(Error('offline'));
  assert.deepEqual(await Promise.all(presses), ['ultraviolet', null]);
  shows(venusClouds);
  radar.shift();

  // A later choice wins over a map that arrives afterwards.
  answer = solar.setVenusView('radar');
  assert.equal(radar[1].width, 4096);
  assert.equal(await solar.setVenusView('natural'), 'natural');
  const ground = new T.Texture();
  radar[1].resolve(ground);
  assert.equal(await answer, 'natural');
  shows(venusClouds);
  assert.deepEqual(look(), natural);

  // The map stays for a quick return and as long as somebody looks at it.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(await solar.setVenusView('radar'), 'radar');
  assert.equal(radar.length, 2);
  shows(ground);
  assert.equal(await solar.setVenusView('unknown'), 'radar');
  t.mock.timers.tick(600000);
  assert.equal(released, 0);
  shows(ground);
  await solar.setVenusView('natural');
  t.mock.timers.tick(19000);
  assert.equal(released, 0);
  assert.equal(await solar.setVenusView('radar'), 'radar');
  assert.equal(radar.length, 2, 'a quick return needs no request');
  t.mock.timers.tick(600000);
  assert.equal(released, 0);

  // It leaves 20 seconds after the last look. Changing between the other two
  // views does not hold it any longer. The next choice asks again.
  await solar.setVenusView('natural');
  for (const id of ['ultraviolet', 'natural', 'ultraviolet']) {
    t.mock.timers.tick(6000);
    await solar.setVenusView(id);
  }
  t.mock.timers.tick(1999);
  assert.equal(released, 0);
  t.mock.timers.tick(1);
  assert.equal(released, 1);
  assert.equal(solar.venusView, 'ultraviolet', 'the view on screen stays');
  await solar.setVenusView('natural');
  assert.deepEqual(look(), natural);
  answer = solar.setVenusView('radar');
  assert.equal(radar.length, 3);
  radar[2].resolve(ground);
  assert.equal(await answer, 'radar');
  shows(ground);

  // The parked scene lets it go too, even if the radar view was left on.
  solar.setParked(true);
  t.mock.timers.tick(60000);
  assert.equal(solar.venusView, 'natural');
  shows(venusClouds);
  assert.equal(released, 2);
  t.mock.timers.tick(600000);
  assert.equal(released, 2);

  // A map that arrives after another choice does not stay either.
  solar.setParked(false);
  answer = solar.setVenusView('radar');
  await solar.setVenusView('natural');
  radar[3].resolve(ground);
  assert.equal(await answer, 'natural');
  t.mock.timers.tick(20000);
  assert.equal(released, 3);
});

test('Jupiter changes to its second map on request, and the caption, the storm and the memory follow', async t => {
  const asked = [], released = [];
  const load = async (path, srgb, width, opts) => {
    const map = new T.Texture(), file = path.split('/').at(-1);
    if (/^jupiter-/.test(file)) { asked.push([file, width]); opts.onLease?.({ release: () => released.push(file) }); }
    return map;
  };
  const scene = await setup(t, false, load), { solar, camera, frame } = scene;
  assert.deepEqual([asked, solar.jupiterView], [[['jupiter-4k.webp', 2048]], 'hubble']);
  const { pos, target } = solar.getBodyView('jupiter');
  const visit = () => { camera.position.fromArray(pos); camera.lookAt(...target); frame(solar, .5, 0, true); return caption(scene, 'jupiter'); };
  assert.match(visit().subject, /by Hubble/);
  // Whoever comes close gets the full map.
  assert.deepEqual(asked[1], ['jupiter-4k.webp', 4096]);
  await Promise.resolve();
  assert.match(visit().credit, /^Data in this scene: .*Reconstructed: Jupiter/);
  assert.equal(await solar.setJupiterView('cassini'), 'cassini');
  assert.deepEqual(asked[2], ['jupiter-cassini-4k.webp', 4096]);
  assert.match(visit().subject, /by Cassini in 2000/);
  assert.match(visit().credit, /Björn Jónsson, CC BY 3\.0.*licenses\/by\/3\.0/);
  // Without a graphics card there are no heights, and nothing claims them.
  assert.deepEqual(solar.reliefs.map(r => [r.key, r.asked, r.share]), [['mars', false, 0], ['moon', false, 0]]);
  // A parked scene keeps the map at half size only.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  solar.setParked(true);
  t.mock.timers.tick(60000);
  assert.deepEqual([solar.jupiterView, released.sort()], ['hubble', ['jupiter-4k.webp', 'jupiter-cassini-4k.webp']]);
  solar.setParked(false);
  assert.equal(await solar.setJupiterView('cassini'), 'cassini');
  assert.equal(asked.length, 4);
});

test('A planet wears its map at half size until somebody goes there, and the full one leaves some time after the visit', async t => {
  const asked = [], released = [], maps = new Map(), missing = new Set();
  const load = async (path, srgb, width, opts) => {
    const file = path.split('/').at(-1), planet = file.match(/^(jupiter|mars|saturn|mercury)-4k/)?.[1];
    if (!planet) return new T.Texture();
    asked.push([planet, width]);
    if (missing.has(planet + width)) return null;
    const map = new T.Texture(); maps.set(planet + width, map);
    if (width > 2048) opts.onLease?.({ release: () => released.push(planet) });
    return map;
  };
  const { solar } = await setup(t, false, load), globe = {};
  solar.scene.traverse(o => { const id = o.material?.name?.match(/^(Jupiter|Mars|Saturn|Mercury) (?:atmosphere|surface)$/)?.[1]; if (id) globe[id.toLowerCase()] = o.material.uniforms.globe; });
  const wears = id => [...maps].find(([, map]) => map === globe[id].value)?.[0];
  assert.deepEqual(asked.toSorted(), [['jupiter', 2048], ['mars', 2048], ['mercury', 2048], ['saturn', 2048]]);
  assert.deepEqual(['jupiter', 'mars', 'saturn', 'mercury'].map(wears), ['jupiter2048', 'mars2048', 'saturn2048', 'mercury2048']);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  // The spacecraft of this test never arrive, so every visit ends with its time limit.
  const visit = async id => {
    let there = false;
    void solar.prepareBodyView(id).then(() => { there = true; });
    for (let i = 0; i < 100 && !there; i++) { t.mock.timers.tick(100); await settled(2); }
    assert.ok(there, id + ' holds nobody up for long');
  };
  // A moon shares the view with its planet.
  await visit('io');
  assert.deepEqual([wears('jupiter'), wears('saturn')], ['jupiter4096', 'saturn2048']);
  t.mock.timers.tick(60000);
  assert.deepEqual(released, [], 'the planet of the visit keeps its map');
  await visit('mars');
  assert.deepEqual([wears('mars'), wears('jupiter')], ['mars4096', 'jupiter4096'], 'a look back finds the last planet as it was');
  t.mock.timers.tick(30000);
  assert.deepEqual([released, wears('jupiter'), wears('mars')], [['jupiter'], 'jupiter2048', 'mars4096']);
  missing.add('saturn4096');
  await visit('saturn');
  assert.equal(wears('saturn'), 'saturn2048', 'without the full map the first one stays');
  solar.setParked(true);
  t.mock.timers.tick(60000);
  assert.deepEqual([released, wears('mars')], [['jupiter', 'mars'], 'mars2048']);
});

test('The map by Cassini does not need the one by Hubble, which keeps its place when it arrives late', async t => {
  for (const comes of [true, false]) await t.test(comes ? 'late' : 'missing', async t => {
    const replies = [], maps = {}, load = async path => {
      const file = path.split('/').at(-1);
      if (file === 'jupiter-4k.webp' || path.includes('space/jupiter')) { const reply = Promise.withResolvers(); replies.push(reply); await reply.promise; if (!comes) return null; }
      return maps[file] = new T.Texture();
    };
    const { solar, camera, pass } = await badLine(t, false, load);
    let globe;
    solar.scene.traverse(o => { if (o.material?.name === 'Jupiter atmosphere') globe = o.material.uniforms.globe; });
    const { pos, target } = solar.getBodyView('jupiter');
    const label = () => {
      camera.position.fromArray(pos); camera.lookAt(...target); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const { sub, missing } = solar.projectLabels(camera, 1280, 720).find(o => o.id === 'jupiter');
      return [/Illustration/.test(sub), missing];
    };
    const plain = globe.value;
    assert.equal(await solar.setJupiterView('cassini'), 'cassini');
    assert.equal(globe.value, maps['jupiter-cassini-4k.webp']);
    for (let i = 0; i < 6; i++) { for (const reply of replies) reply.resolve(); await pass(3000); }
    // The view on screen has its own map. The card still knows what the first view lacks.
    assert.deepEqual([globe.value, solar.getImageState('jupiter')], [maps['jupiter-cassini-4k.webp'], 'ready']);
    assert.equal(solar.missingPart('jupiter'), comes ? '' : 'map');
    assert.deepEqual(label(), [false, '']);
    assert.equal(await solar.setJupiterView('hubble'), 'hubble');
    if (comes) assert.ok(globe.value !== plain && globe.value !== maps['jupiter-cassini-4k.webp']);
    else assert.equal(globe.value, plain);
    assert.deepEqual([solar.getImageState('jupiter') === 'ready', label()], [comes, comes ? [false, ''] : [true, 'map']]);
  });
});

test('A radar map that comes after its deadline does not stay', async t => {
  const radar = [], released = [];
  const load = async (path, srgb, width, opts) => {
    if (!path.endsWith('venus-magellan-4k.webp')) return new T.Texture();
    const reply = Promise.withResolvers(), n = radar.push(reply) - 1, map = await reply.promise;
    opts.onLease({ release() { released.push(n); } });
    return map;
  };
  const { solar, pass } = await badLine(t, false, load);
  let answer;
  void solar.setVenusView('radar').then(got => { answer = got; });
  await pass(IMAGE_LIMIT);
  assert.equal(answer, null);
  radar[0].resolve(new T.Texture());
  await settled();
  assert.deepEqual([released, solar.venusView], [[0], 'natural']);
});

test('A device that holds no large maps gets the small file of the second Jupiter, any other the large one', async t => {
  const engine = await readFile(new URL('../src/engine.js', import.meta.url), 'utf8');
  // The same limit shrinks every larger picture to 2048 columns after its download.
  assert.match(engine, /const cap = tiny \? 1024 : small \? 2048 : 4096;/);
  assert.match(engine, /createSolarScene\(\{ lean, small, /);
  for (const [small, file] of [[true, 'jupiter-cassini-2k.webp'], [false, 'jupiter-cassini-4k.webp']]) {
    const asked = [], load = async (path, srgb, width) => { if (path.includes('cassini')) asked.push([path.split('/').at(-1), width]); return new T.Texture(); };
    const { solar } = await setup(t, false, load, { small });
    assert.equal(await solar.setJupiterView('cassini'), 'cassini');
    assert.deepEqual(asked, [[file, small ? 2048 : 4096]]);
  }
});

// Stands in for the graphics card and notes the latitude of the Sun in every strip of a horizon pass, in degrees.
async function heightsScene(t, load) {
  const baked = [], before = globalThis.createImageBitmap;
  // The scene asks once, when it is made, whether the browser can decode the heights.
  globalThis.createImageBitmap = async () => ({ width: WIDTH, height: ROWS, close() {} });
  t.after(() => { globalThis.createImageBitmap = before; });
  let target = null, clock = 0;
  const renderer = { autoClear: true, extensions: { has: () => true }, getRenderTarget: () => target, setRenderTarget(to) { target = to; }, initTexture() {}, initRenderTarget() {},
    render(scene) { const at = scene.children[0].material.uniforms.uSunLatitude; if (at) baked.push(at.value * 180 / Math.PI); } };
  const scene = await setup(t, true, load, { renderer }), asked = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const heights = String(url).match(/(\w+)-relief\.webp$/)?.[1];
    if (heights) asked.push(heights);
    return { ok: !!heights, blob: async () => 'heights' };
  });
  t.mock.method(performance, 'now', () => clock += 40);
  const visit = key => {
    const { pos, target } = scene.solar.getBodyView(key);
    scene.camera.position.fromArray(pos);
    scene.camera.lookAt(...target);
    scene.frame(scene.solar, .5, 0, true);
  };
  return { ...scene, baked, asked, visit, share: key => scene.solar.reliefs.find(r => r.key === key).share };
}

test('The shadows on Mars keep the latitude of its Sun, even when the film has just turned the globe', async t => {
  const { solar, frame, baked, visit, share } = await heightsScene(t);
  const latitude = () => sunLatitude(SUN_POS.clone().sub(MARS_POS), vec(0, 1, 0).applyQuaternion(solar.departureMars.root.quaternion)) * 180 / Math.PI;
  const home = latitude();
  frame(solar, .5, 0);
  assert.ok(Math.abs(latitude() - home) > 1, `the film shows ${latitude()}, free flight ${home}`);
  // From another scene the visit is prepared before the first frame of free flight. The heights may come from the cache.
  await solar.prepareBodyView('mars');
  await settle();
  for (let i = 0; i < 80 && share('mars') < 1; i++) visit('mars');
  assert.equal(share('mars'), 1);
  assert.ok(baked.length > 1 && baked.every(v => Math.abs(v - home) < 1e-9), `${baked[0]} instead of ${home}`);
  assert.ok(Math.abs(home + 9) < .05);
});

test('The film and the view from Gaia show Mars without the heights of free flight and name no source for them', async t => {
  const scene = await heightsScene(t), { solar, camera, frame, load, visit, share } = scene, credit = () => caption(scene, 'mars').credit;
  await solar.prepareBodyView('mars');
  await settle();
  for (let i = 0; i < 80 && share('mars') < 1; i++) visit('mars');
  assert.match(credit(), /Heights: NASA\/JPL\/GSFC, MOLA/);
  // Mars leaves the picture of Gaia before the solar scene draws its next frame, so its own share still stands at 1.
  const chapter = await createEarthGaiaScene({ lean: true, load });
  t.after(() => chapter.dispose());
  chapter.update(.9, 67.4, { camera, journey: 'outward', departureMars: solar.departureMars });
  const { material } = chapter.departureMars.children[0], own = solar.departureMars.shell.material;
  assert.deepEqual([own.uniforms.uReliefShare.value, material.uniforms.uReliefShare.value, material.uniforms.uRelief.value], [1, 0, null]);
  // Both globes keep one shader, so the film links no second program.
  assert.deepEqual([material.defines, material.fragmentShader === own.fragmentShader], [own.defines, true]);
  frame(solar, .5, 0);
  assert.equal(share('mars'), 0);
  assert.doesNotMatch(credit(), /MOLA/);
  visit('mars');
  assert.ok(share('mars') > 0 && share('mars') < .05);
  // A saved picture names every source it shows, however faint. The words on the card change halfway.
  assert.match(credit(), /MOLA/);
  assert.equal(solar.measured('mars'), false);
  for (let i = 0; i < 80 && share('mars') < 1; i++) visit('mars');
  assert.deepEqual([solar.measured('mars'), solar.measured('moon'), solar.measured('jupiter')], [true, false, false]);
});

test('Mars gets its measured shadows only over its real map', async t => {
  let online = false;
  // Without its map Mars is painted on a canvas.
  const paint = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createRadialGradient: () => ({ addColorStop() {} }) },
    { get: (known, name) => known[name] ?? (() => {}) });
  const page = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => paint }) };
  t.after(() => { if (page === undefined) delete globalThis.document; else globalThis.document = page; });
  const { solar, asked, visit, share } = await heightsScene(t, async path => { if (path.includes('mars-') && !online) throw Error('offline'); return new T.Texture(); });
  await solar.prepareBodyView('mars');
  for (let i = 0; i < 60; i++) visit('mars');
  await settle();
  // The visit has asked again, so a request may be on its way. The map is still missing.
  assert.deepEqual([solar.missingPart('mars', true), asked, share('mars')], ['map', [], 0]);
  // The map arrives with the next visit. Its heights follow while the visitor stays.
  online = true;
  await solar.prepareBodyView('mars');
  for (let i = 0; i < 40 && solar.missingPart('mars', true); i++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(solar.missingPart('mars', true), '');
  for (let i = 0; i < 40; i++) visit('mars');
  await settle();
  for (let i = 0; i < 80 && share('mars') < 1; i++) visit('mars');
  assert.deepEqual([asked, share('mars')], [['mars'], 1]);
});

test('A radar map that stalls gives up, and the next choice asks for it anew', async t => {
  const radar = [], released = [];
  const load = async (path, srgb, width, opts) => {
    if (!path.endsWith('venus-magellan-4k.webp')) return new T.Texture();
    const reply = Promise.withResolvers(), n = radar.push({ signal: opts.signal, ...reply }) - 1;
    const map = await reply.promise;
    opts.onLease({ release() { released.push(n); } });
    return map;
  };
  const { solar, pass } = await badLine(t, false, load);
  let shell;
  solar.scene.traverse(o => { if (o.material?.name === 'Venus atmosphere') shell = o; });
  let answers = null;
  void Promise.all([solar.setVenusView('radar'), solar.setVenusView('radar')]).then(got => { answers = got; });
  assert.equal(radar.length, 1);
  await pass(IMAGE_LIMIT - 1);
  assert.equal(answers, null);
  await pass(1);
  assert.deepEqual(answers, ['natural', null]);

  // The next choice ends the silent request. The late map of it goes away and does not end the second one.
  const again = solar.setVenusView('radar'), map = new T.Texture();
  assert.deepEqual(radar.map(o => o.signal.aborted), [true, false]);
  radar[0].resolve(new T.Texture());
  await settled();
  assert.deepEqual([released, solar.venusView, radar[1].signal.aborted], [[0], 'natural', false]);
  radar[1].resolve(map);
  assert.equal(await again, 'radar');
  assert.ok(shell.material.uniforms.globe.value === map);
  await pass(600000);
  assert.deepEqual(released, [0], 'the deadline ends with the answer');

  // A scene that closes ends the request that is still open.
  await solar.setVenusView('natural');
  await pass(20000);
  assert.deepEqual(released, [0, 1]);
  const open = solar.setVenusView('radar');
  solar.dispose();
  assert.equal(await open, 'natural');
  assert.equal(radar[2].signal.aborted, true);
  radar[2].resolve(new T.Texture());
  await settled();
  assert.deepEqual(released, [0, 1, 2]);
});

test('A stalled map of a moon or a planet does not hold up the flight to it', async t => {
  let online = false;
  const asked = [];
  const load = (path, srgb, width, { signal } = {}) => {
    if (!/(?:titan|neptune-opal-1k)\.webp$/.test(path)) return Promise.resolve(new T.Texture());
    asked.push({ path, signal });
    return online ? Promise.resolve(new T.Texture()) : new Promise(() => {});
  };
  const { solar, pass } = await badLine(t, true, load);
  const visit = key => {
    const state = { ready: false, request: null };
    void solar.prepareBodyView(key).then(() => { state.ready = true; });
    state.request = asked.findLast(o => o.path.includes(key));
    return state;
  };
  // Neptune was already asked for during the film. Its stand-in is there, so no time passes before the flight.
  assert.equal(solar.missingPart('neptune'), 'map');
  const neptune = visit('neptune');
  await settled();
  assert.deepEqual([neptune.ready, neptune.request.signal.aborted, asked.length], [true, false, 2]);
  assert.deepEqual([solar.missingPart('neptune'), solar.missingPart('neptune', true)], ['', 'map']);
  // Titan was never asked for. The flight gives its map a moment, and the card then says what is on screen.
  const titan = visit('titan');
  await pass(ARRIVAL_LIMIT - 1);
  assert.equal(titan.ready, false);
  await pass(1);
  assert.deepEqual([titan.ready, titan.request.signal.aborted, solar.missingPart('titan'), solar.missingPart('titan', true)], [true, false, '', 'map']);
  // A long silence counts as missing. The next visit sends a new request without waiting for it.
  await pass(60000);
  for (const [key, before] of Object.entries({ neptune, titan })) {
    assert.equal(solar.missingPart(key), 'map', key);
    const stalled = visit(key);
    await settled();
    assert.deepEqual([stalled.ready, before.request.signal.aborted, stalled.request.signal.aborted], [true, true, false], key);
    await pass(60000);
    online = true;
    assert.ok(visit(key).request !== stalled.request);
    await settled();
    assert.deepEqual([solar.missingPart(key), solar.missingPart(key, true)], ['', ''], key);
    online = false;
  }
});

test('The radar view needs no sunlight, the views of the clouds do', async t => {
  const { solar } = await setup(t);
  let shell;
  solar.scene.traverse(o => { if (o.material?.name === 'Venus atmosphere') shell = o; });
  const { uniforms, fragmentShader } = shell.material;
  assert.equal(uniforms.uOwnLight.value, 0);
  assert.ok(uniforms.haze.value.getHex() > 0);
  await solar.setVenusView('radar');
  assert.equal(uniforms.uOwnLight.value, 1);
  // The haze follows the Sun. It would draw a day side over the radar map.
  assert.equal(uniforms.haze.value.getHex(), 0);
  for (const view of ['ultraviolet', 'natural']) {
    await solar.setVenusView(view);
    assert.equal(uniforms.uOwnLight.value, 0, view);
  }
  // Its share of the shader knows the angle to the camera and nothing else.
  const [, own, sunlit] = fragmentShader.match(/c \*= uOwnLight > \.5 \? ([^:]+) : ([^;]+);/);
  assert.match(sunlit, /light \* day \* shade/);
  assert.doesNotMatch(own, /light|day|shade|lit|nl/);
  const [, floor, slope] = own.match(/^vec3\(([\d.]+) \+ ([\d.]+) \* mu\)$/).map(Number);
  assert.ok(Math.abs(floor + slope - 1) < 1e-9, 'the centre keeps the value of the map');
  assert.ok(floor >= .5 && floor < .8, 'a soft limb, and never a dark side');
});

test('A cloud map that fails is reported, blocks the ultraviolet view and loads on a later visit', async t => {
  let online = false;
  const asked = [], arrived = new T.Texture();
  const load = async path => {
    if (!/(?:opal|uvi)-1k\.webp$/.test(path)) return new T.Texture();
    asked.push(path);
    if (!online) throw Error('offline');
    return arrived;
  };
  const { solar, pass } = await badLine(t, true, load);
  const shell = name => { let found; solar.scene.traverse(o => { if (o.material?.name === name) found = o; }); return found; };
  const globe = name => shell(name).material.uniforms.globe.value;
  for (const key of ['uranus', 'neptune', 'venus']) assert.equal(solar.missingPart(key), 'map');
  assert.equal(solar.missingPart('jupiter'), '');
  assert.equal(globe('Neptune atmosphere').image.width, 1, 'a plain disc stands in');
  assert.equal(await solar.setVenusView('ultraviolet'), null);
  assert.equal(solar.venusView, 'natural');
  assert.equal(await solar.setVenusView('radar'), 'radar', 'the radar map does not depend on the clouds');

  // Offline visits change nothing. A visit with a connection repairs one planet.
  await solar.prepareBodyView('neptune');
  await pass(3000);
  assert.equal(solar.missingPart('neptune'), 'map');
  online = true;
  await solar.prepareBodyView('neptune');
  await settled();
  assert.equal(solar.missingPart('neptune'), '');
  assert.ok(globe('Neptune atmosphere') === arrived);
  assert.equal(solar.missingPart('uranus'), 'map');
  await solar.prepareBodyView('venus');
  await settled();
  assert.ok(globe('Venus atmosphere') !== arrived, 'the radar view stays on screen');
  assert.equal(await solar.setVenusView('ultraviolet'), 'ultraviolet');
  assert.ok(globe('Venus atmosphere') === arrived);
  const before = asked.length;
  await solar.prepareBodyView('neptune');
  assert.equal(asked.length, before, 'a map that is there is not requested again');
});

test('Two visits share one request for a missing planet, and only the last request counts', async t => {
  const asked = [], late = new T.Texture(), fresh = new T.Texture();
  let online = false;
  const load = async (path, srgb, width, { signal } = {}) => {
    if (!path.endsWith('uranus-opal-1k.webp')) return new T.Texture();
    if (!online) throw Error('offline');
    const reply = Promise.withResolvers();
    asked.push({ signal, width, ...reply });
    return reply.promise;
  };
  const { solar, pass } = await badLine(t, true, load);
  let shell;
  solar.scene.traverse(o => { if (o.material?.name === 'Uranus atmosphere') shell = o; });
  const { globe } = shell.material.uniforms, plain = globe.value;
  online = true;
  // The planet and one of its moons, one straight after the other.
  await Promise.all([solar.prepareBodyView('uranus'), solar.prepareBodyView('miranda')]);
  assert.deepEqual(asked.map(o => o.width), [512]);
  await pass(IMAGE_LIMIT);
  assert.equal(solar.missingPart('uranus'), 'map');
  // A new visit asks anew. The late map of the first request is not used.
  await solar.prepareBodyView('uranus');
  asked[0].resolve(late);
  await settled();
  assert.deepEqual([asked.map(o => o.signal.aborted), solar.missingPart('uranus', true), globe.value === plain], [[true, false], 'map', true]);
  asked[1].resolve(fresh);
  await settled();
  assert.deepEqual([solar.missingPart('uranus', true), globe.value === fresh], ['', true]);
  // A scene that closes ends what is still open.
  solar.dispose();
  assert.equal(asked.length, 2);
});

test('A limb darkening law with an exponent above one runs to the limb, one below one is held', async () => {
  const source = await readFile(new URL('../src/scene-solar.js', import.meta.url), 'utf8');
  const [, floor] = source.match(/pow\(max\((.+?), vec3\(mu\)\), k - 1\.\);/);
  const held = (k, full) => Function('k', 'full', 'step', 'vec3', 'return ' + floor)(k, full, (edge, x) => x < edge ? 0 : 1, v => v);
  const limb = (k, mu, full = 1) => Math.max(held(k, full), mu) ** (k - 1);
  // Venus at full phase, halfway out and close to the edge of its disc.
  for (const mu of [.6, .3, .1]) assert.ok(Math.abs(limb(1.36, mu) - mu ** .36) < 1e-9, 'Venus at ' + mu);
  // The exponents of Hubble's red light would brighten the last pixels without end.
  assert.ok(Math.abs(limb(.5, .1) - .45 ** -.5) < 1e-9);
  assert.ok(Math.abs(limb(.5, .1, 0) - .1 ** -.5) < 1e-9);
});

// The stand-in for Mars is painted on a canvas. This one takes the colours and
// keeps nothing.
function fakeCanvas(t) {
  const before = globalThis.document;
  const context = new Proxy({}, { get: (_, name) => name === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(4 * w * h) }) : () => context });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => context }) };
  t.after(() => { globalThis.document = before; });
}
// What the caption says about this camera, and what one body in it says.
const caption = ({ solar, camera }, held = null) => captionOf(solar.scene, camera, { held, place: 'Solar System', slug: 'solar-system' });
const layerOf = ({ solar, camera }, key) => layersIn(solar.scene, camera).find(o => o.key === key && !o.illustrated?.startsWith?.('rings'));

test('The Sun takes the bloom away from an upright picture as soon as it fills it', async t => {
  const { solar } = await setup(t), dimensions = new T.Vector2(1080, 1080);
  const bloom = (aspect, distance) => {
    const camera = new T.PerspectiveCamera(50, aspect, .001, 5600), lens = {};
    camera.position.copy(SUN_POS).add(vec(0, 0, distance));
    camera.updateMatrixWorld();
    solar.update(.5, 0, { camera, dimensions, free: true, lens });
    return lens.bloom;
  };
  for (const distance of [30, 45, 60, 300]) {
    assert.equal(bloom(16 / 9, distance), bloom(1, distance), 'a wide picture stays as it was');
    assert.ok(Math.abs(bloom(390 / 844, distance * 844 / 390) - bloom(1, distance)) < 1e-9);
  }
  assert.ok(bloom(1, 30) < .1 * bloom(1, 300));
});

test('Every moon opens on its sunlit side, and those of Uranus from just south of the equator', async t => {
  const { solar, frame, get } = await setup(t), elevation = {};
  const moons = Object.keys(SOLAR_INFO).filter(key => key === 'moon' || /moon/i.test(SOLAR_INFO[key].badge) && solar.getBodyView(key));
  assert.equal(moons.length, 21);
  const host = get('Uranus atmosphere')?.parent ?? get('Miranda').parent;
  for (let step = 0; step < 24; step++) {
    // Every moon runs all the way round its planet in these steps.
    for (const key of moons) {
      const mesh = key === 'moon' ? null : get(SOLAR_INFO[key].name), { pos, target } = solar.getBodyView(key);
      const eye = vec(...pos).sub(vec(...target)), distance = eye.length(), sun = SUN_POS.clone().sub(vec(...target)).normalize();
      eye.normalize();
      elevation[key] = Math.min(elevation[key] ?? 1, eye.dot(sun));
      if (SOLAR_INFO[key].parent === 'uranus') {
        const north = vec().setFromMatrixColumn(mesh.matrixWorld, 1).normalize(), centre = host.getWorldPosition(vec());
        assert.ok(north.dot(sun) > .8, 'the Sun stands over the north');
        assert.ok(eye.dot(north) < 0 && eye.dot(north) > -.35, key + ' is seen from just south of its equator');
        const along = centre.clone().sub(vec(...target)).dot(eye), beside = Math.sqrt(centre.distanceToSquared(vec(...target)) - along ** 2);
        assert.ok(along < 0 || beside > host.getWorldScale(vec()).x || along - host.getWorldScale(vec()).x > distance, key + ' is not behind Uranus');
      }
    }
    for (const key of moons) {
      const mesh = key === 'moon' ? null : get(SOLAR_INFO[key].name);
      if (!mesh) continue;
      const { x, y, z } = mesh.position, turn = Math.PI / 12, [c, s] = [Math.cos(turn), Math.sin(turn)];
      mesh.position.set(x * c - z * s, y, x * s + z * c);
      mesh.rotation.y -= turn;
      mesh.updateMatrixWorld(true);
    }
  }
  // Earth's Moon opens a little past half phase, where the crater rims throw their longest shadows.
  for (const key of moons) assert.ok(elevation[key] > (key === 'moon' ? .1 : .2), `${key}: the Sun stands ${Math.round(Math.asin(elevation[key]) * 180 / Math.PI)} degrees high at the centre of the picture`);
  for (const key of moons.filter(key => SOLAR_INFO[key].parent === 'uranus')) assert.match(SOLAR_INFO[key].highlight, /Voyager 2 mapped the sunlit south\..*one plain tone/);
});

test('The caption of every visited body names it and its source', async t => {
  const scene = await setup(t, true, undefined, { models }), { solar, camera, frame } = scene;
  const visit = key => {
    const { pos, target } = solar.getBodyView(key);
    camera.position.fromArray(pos);
    camera.lookAt(...target);
    frame(solar, .5, 0, true);
    return { pos, target };
  };
  sunMaps.uSunMaps.value = 1;
  t.after(() => { sunMaps.uSunMaps.value = 0; });
  for (const key of ['sun', 'mercury', 'venus', 'earth_solar', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'ceres', 'phobos', 'io', 'titan', 'miranda', 'triton', 'charon']) {
    await solar.prepareBodyView(key);
    const { pos, target } = visit(key);
    const { subject, credit, slug } = caption(scene, key), own = layerOf(scene, key);
    assert.equal(slug, key);
    assert.equal(subject, own.name);
    assert.ok(own.data && [own.data].flat().every(source => credit.includes(source)), credit);
    // Seen from the same place in the other direction it is not in the picture.
    camera.lookAt(vec(...pos).multiplyScalar(2).sub(vec(...target)));
    camera.updateMatrixWorld();
    assert.notEqual(caption(scene, key).slug, key, key + ' is behind the camera');
  }
  // From the outer edge no planet can be recognised.
  camera.position.set(0, 9000, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const { credit, ...far } = caption(scene);
  assert.deepEqual(far, { slug: 'solar-system', subject: 'Solar System' });
  assert.match(credit, /^Illustrated: .*Kuiper Belt/);
});

test('A picture of Saturn credits Titan only while Titan is not hidden behind it', async t => {
  const scene = await setup(t), { solar, camera, frame, get } = scene;
  frame(solar, .5, 0, true);
  const [saturn, titan] = [get('Saturn rings').parent, get('Titan')], r = saturn.scale.x;
  const [centre, far] = [saturn, titan].map(o => o.getWorldPosition(vec())), back = centre.clone().sub(far).normalize();
  const aside = vec(0, 1, 0).cross(back).normalize();
  // From here Saturn stands exactly in front of Titan. Sideways it comes out behind the limb.
  const look = shift => {
    camera.position.copy(centre).addScaledVector(back, 7 * r).addScaledVector(aside, shift * r);
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    return { keys: layersIn(solar.scene, camera).map(o => o.key), ...caption(scene, 'titan') };
  };
  const covered = look(0), beside = look(5);
  assert.ok(covered.keys.includes('saturn') && !covered.keys.includes('titan'));
  assert.doesNotMatch(covered.credit, /haze of Titan/);
  assert.match(covered.subject, /^Saturn/);
  assert.ok(beside.keys.includes('titan'), 'beside Saturn');
  assert.match(beside.credit, /haze of Titan/);
  assert.equal(beside.subject, 'Titan');
});

test('The rings of Saturn are illustrated and name no picture', async t => {
  const scene = await setup(t), { solar, camera, frame, get } = scene;
  frame(solar, .5, 0, true);
  const root = get('Saturn rings').parent, r = root.scale.x;
  // A narrow window beside the globe, square to the plane of the rings.
  const place = vec(1.75, 0, 0).multiplyScalar(r).applyQuaternion(root.quaternion).add(root.position);
  camera.position.copy(vec(0, 2, 0).multiplyScalar(r).applyQuaternion(root.quaternion).add(place));
  camera.up.copy(vec(0, 0, 1).applyQuaternion(root.quaternion));
  camera.aspect = 390 / 844;
  camera.fov = 40;
  camera.lookAt(place);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const { subject, slug, credit } = caption(scene, 'saturn');
  assert.deepEqual([subject, slug], ['Solar System', 'solar-system']);
  assert.match(credit, /Illustrated: .*rings of Saturn/);
  assert.ok(!layersIn(solar.scene, camera).some(o => o.key === 'saturn'), 'the globe is outside the picture');
  // A moon in front of them keeps its name, although they are far wider.
  const moon = get('Rhea');
  moon.position.copy(moon.parent.worldToLocal(place.clone().lerp(camera.position, .5)));
  moon.updateMatrixWorld();
  assert.equal(caption(scene).subject, 'Rhea');
});

test('On the way from Neptune to Venus the caption follows the frame', async t => {
  const scene = await setup(t), { solar, camera, frame } = scene;
  const [from, to] = ['neptune', 'venus'].map(key => solar.getBodyView(key));
  const look = view => new T.Matrix4().lookAt(vec(...view.pos), vec(...view.target), camera.up);
  const [a, b] = [from, to].map(view => new T.Quaternion().setFromRotationMatrix(look(view)));
  const names = [];
  for (let i = 0; i <= 40; i++) {
    camera.position.lerpVectors(vec(...from.pos), vec(...to.pos), i / 40);
    camera.quaternion.slerpQuaternions(a, b, i / 40);
    camera.updateMatrixWorld();
    frame(solar, .5, 0, true);
    // The flight already belongs to Venus, as the panel says.
    names.push(caption(scene, 'venus').subject);
  }
  assert.match(names[0], /^Neptune 2019/);
  assert.match(names.at(-1), /^Venus in natural colour/);
  const lost = names.findLastIndex(name => name.includes('Neptune')), found = names.findIndex(name => name.includes('Venus'));
  assert.ok(found > 0 && lost < found, `Neptune until ${lost}, Venus from ${found}`);
  assert.ok(names.slice(0, found).every(name => !name.includes('Venus')));
});

test('Every map that fails turns its body into an illustration until a visit loads it', async t => {
  const files = { mercury: 'mercury', mars: 'mars', saturn: 'saturn', uranus: 'uranus-opal-1k', neptune: 'neptune-opal-1k', venus: 'venus-uvi-1k',
    ceres: 'ceres', io: 'io', europa: 'europa', titan: 'titan', miranda: 'miranda', triton: 'triton', pluto: 'pluto', charon: 'charon', phobos: 'phobos' };
  let online = false;
  const gone = [];
  t.mock.method(T.Texture.prototype, 'dispose', function() { gone.push(this); });
  fakeCanvas(t);
  const load = async path => {
    if (!online && Object.values(files).some(name => path.includes('/' + name) || path.endsWith(name + '.webp'))) throw Error('offline');
    return new T.Texture();
  };
  const scene = await badLine(t, false, load), { solar, camera, frame, pass } = scene;
  const visit = async key => {
    const { pos, target } = solar.getBodyView(key);
    void solar.prepareBodyView(key);
    await settled(); // The first answer comes before the pause of the retry.
    await pass(3000);
    camera.position.fromArray(pos);
    camera.lookAt(...target);
    frame(solar, .5, 0, true);
    return layerOf(scene, key);
  };
  const shell = key => { let found; solar.scene.traverse(o => { if (o.material?.name?.toLowerCase() === key + ' atmosphere') found = o; }); return found.material; };
  const turn = () => { const { drift } = shell('saturn').uniforms, [a, b] = [0, 1].map(time => { frame(solar, .5, time, true); return drift.value; }); return b - a; };
  for (const key of Object.keys(files)) {
    const body = await visit(key);
    assert.equal(solar.missingPart(key), 'map', key);
    assert.equal(creditOf([body]), 'Illustrated: ' + body.name, key);
    assert.equal(caption(scene, key).subject, body.name);
  }
  assert.equal(shell('saturn').uniforms.globe.value.image.width, 1, 'no invented bands');
  online = true;
  const mars = shell('mars').uniforms.globe.value;
  for (const key of Object.keys(files)) {
    const body = await visit(key);
    assert.equal(solar.missingPart(key), '', key);
    assert.ok(body.data && body.illustrated !== body.name, key);
  }
  // The late map of Saturn turns eastwards with its clouds.
  assert.ok(turn() < 0 && shell('saturn').uniforms.uWindTurns);
  assert.ok(shell('mars').uniforms.globe.value !== mars);
  assert.deepEqual([mars.isCanvasTexture, gone.filter(map => map === mars).length], [true, 1], 'the drawn surface leaves the graphics card with the first real map');
  for (const key of ['earth_solar', 'moon', 'jupiter', 'comet67p', 'LMC', 'asteroid belt', '']) assert.equal(solar.missingPart(key), '', key);
  solar.dispose();
  assert.equal(gone.filter(map => map === mars).length, 1, 'the scene gives its stand-ins back');
});

test('The film names Earth and the Moon an illustration while a map of either is missing', async t => {
  const camera = new T.PerspectiveCamera(50, 16 / 9, .001, 5600), dimensions = new T.Vector2(1920, 1080);
  const steps = Array.from({ length: 201 }, (_, i) => i / 200), places = ['earth and moon', 'earth & moon'];
  // A map that is missing ends as null, so nobody waits for the pause before a second request.
  for (const lost of ['space/earth-day-2k.webp', 'space/moon.webp', null]) {
    const { solar } = await setup(t, true, async path => path === lost ? null : new T.Texture(), { models });
    const said = journey => new Set(steps.map(u => solar.update(u, 1, { camera, dimensions, journey }).waypointLabel).filter(name => name.startsWith('EARTH')));
    const end = lost ? ' · ILLUSTRATION' : '';
    assert.deepEqual([...said(null), ...said('home')], ['EARTH & MOON' + end, 'EARTH AND MOON' + end], lost);
    for (const key of places) assert.equal(solar.missingPart(key), lost ? 'map' : '', `${key} without ${lost}`);
    // The caption in the film asks with the words of its label.
    const captions = new Set(['home', 'outward'].flatMap(journey => steps.map(u => journeyLabel(journey, u)?.scale)).filter(Boolean));
    assert.equal(captions.size, 10);
    const keys = [...[...captions, ...SOLAR_WAYPOINTS.map(stop => stop.label), 'SOLAR'].map(name => name.replace('THE ', '').toLowerCase()), 'overview', 'GIANT_POS_sun', ...Object.keys(SOLAR_INFO)];
    // The Sun has its own maps, and the globe of Earth and Gaia belong to another scene.
    const missing = keys.filter(key => !['sun', 'earth', 'gaia'].includes(key) && solar.missingPart(key));
    assert.deepEqual(new Set(missing), new Set(!lost ? [] : lost.includes('moon') ? [...places, 'moon'] : [...places, 'earth_solar']));
    // A name that no picture belongs to never counts as a map that has arrived.
    for (const key of ['earth and mars', 'Mars', 'constructor']) assert.deepEqual([solar.getImageState(key) === 'ready', solar.missingPart(key)], [false, 'map'], key);
  }
});

test('A visit to a moon also asks again for the planet behind it', async t => {
  let online = false;
  fakeCanvas(t);
  const load = async path => {
    if (!online && /(?:neptune-opal-1k|mars[^/]*)\.webp$/.test(path)) throw Error('offline');
    return new T.Texture();
  };
  const { solar } = await badLine(t, true, load);
  assert.equal(solar.missingPart('neptune'), 'map');
  online = true;
  await solar.prepareBodyView('triton');
  await settled();
  assert.equal(solar.missingPart('neptune'), '');
  assert.equal(solar.missingPart('mars'), 'map', 'only the planet of this moon');
  await solar.prepareBodyView('phobos');
  await settled();
  assert.equal(solar.missingPart('mars'), '');
});

test('A spacecraft whose model fails is an illustration, and the next visit asks for it again', async t => {
  let online = false, asked = 0;
  const craft = { release() {}, async load(path) {
    if (!path.endsWith('juno.glb')) return { scene: box() };
    asked++;
    if (!online) throw Error('offline');
    return { scene: box() };
  } };
  const { solar, camera, frame, pass } = await badLine(t, true, undefined, craft);
  const visit = () => {
    const { pos, target } = solar.getBodyView('juno');
    camera.position.fromArray(pos);
    camera.lookAt(...target);
    frame(solar, .5, 0, true);
    const { name, data, illustrated, open } = layersIn(solar.scene, camera).find(o => o.key === 'juno');
    return { name, data: data || '', illustrated: illustrated || '', open };
  };
  void solar.prepareBodyView('juno');
  await settled();
  assert.deepEqual([asked, solar.missingPart('juno'), solar.missingPart('juno', true)], [1, '', 'model']);
  await pass(3000);
  assert.deepEqual([asked, solar.missingPart('juno')], [2, 'model'], 'one automatic retry');
  assert.deepEqual(visit(), { name: 'Juno', data: '', illustrated: 'Juno', open: true }, 'the simple shape names no source');
  await pass(600000);
  visit();
  assert.equal(asked, 2, 'neither a frame nor the time asks again');
  online = true;
  await solar.prepareBodyView('juno');
  await settled();
  assert.deepEqual([asked, solar.missingPart('juno')], [3, '']);
  assert.deepEqual(visit(), { name: 'Juno', data: 'NASA 3D Resources', illustrated: '', open: true });
});

test('A spacecraft whose model stalls is given up, and its late model is thrown away', async t => {
  const asked = [];
  const craft = { release() {}, load: (path, signal) => path.endsWith('juno.glb') ? new Promise(done => asked.push({ done, signal })) : Promise.resolve({ scene: box() }) };
  const { solar, pass } = await badLine(t, true, undefined, craft);
  const model = () => {
    const scene = box(), state = { scene, gone: false };
    scene.children[0].geometry.addEventListener('dispose', () => { state.gone = true; });
    return state;
  };
  let arrived = false;
  void solar.prepareBodyView('juno').then(() => { arrived = true; });
  await pass(ARRIVAL_LIMIT);
  assert.deepEqual([arrived, solar.missingPart('juno'), solar.missingPart('juno', true)], [true, '', 'model']);
  await pass(IMAGE_LIMIT);
  assert.equal(solar.missingPart('juno'), 'model');

  // The next visit sends a new request without waiting for it. The first model still arrives and is not used.
  const [late, fresh] = [model(), model()];
  await solar.prepareBodyView('juno');
  assert.deepEqual(asked.map(o => o.signal.aborted), [true, false]);
  asked[0].done(late);
  await settled();
  assert.deepEqual([late.gone, solar.missingPart('juno', true)], [true, 'model']);
  asked[1].done(fresh);
  await settled();
  assert.deepEqual([solar.missingPart('juno', true), fresh.gone, !!fresh.scene.parent], ['', false, true]);
  await solar.prepareBodyView('juno');
  assert.equal(asked.length, 2, 'a model that is there is not requested again');
});

test('A comet is named only while it is in the picture', async t => {
  const scene = await setup(t, true, undefined, { models }), { solar, camera, frame } = scene;
  const look = (pos, target) => {
    camera.position.copy(pos);
    camera.lookAt(target);
    frame(solar, .5, 0, true);
    return layersIn(solar.scene, camera).map(o => o.key).filter(key => ['comet67p', 'halley'].includes(key));
  };
  for (const key of ['comet67p', 'halley']) {
    const { pos, target } = solar.getBodyView(key), [eye, centre] = [vec(...pos), vec(...target)];
    assert.ok(look(eye, centre).includes(key), key);
    assert.equal(caption(scene, key).slug, key);
    assert.ok(!look(eye, eye.clone().multiplyScalar(2).sub(centre)).includes(key), key + ' is behind the camera');
    // From far away the same direction shows a speck and no comet.
    assert.ok(!look(eye.clone().sub(centre).setLength(2500).add(centre), centre).includes(key), key + ' is too far');
  }
  // Halley stands small at the side of a wide picture of Uranus. An upright one cuts it off.
  for (const [aspect, seen] of [[16 / 9, { uranus: ['halley'] }], [390 / 844, {}]]) {
    camera.aspect = aspect;
    for (const key of ['venus', 'mars', 'ceres', 'jupiter', 'saturn', 'titan', 'uranus', 'neptune', 'pluto']) {
      const { pos, target } = solar.getBodyView(key);
      assert.deepEqual(look(vec(...pos), vec(...target)), seen[key] ?? [], key);
    }
  }
  // The tail alone counts too, while the head is outside the frame.
  const { pos } = solar.getBodyView('halley'), head = solar.scene.getObjectByName('Comet 1P/Halley').position;
  const behind = head.clone().sub(SUN_POS).setLength(45).add(head), ndc = head.clone();
  camera.aspect = 1;
  assert.deepEqual(look(vec(...pos), behind), ['halley']);
  assert.ok(Math.abs(ndc.project(camera).x) > 1.2);
});

test('The haze at the limb of a planet is called an illustration', async t => {
  const scene = await setup(t, true, undefined, { models }), { solar, camera, frame } = scene;
  const visit = key => {
    const { pos, target } = solar.getBodyView(key);
    camera.position.fromArray(pos);
    camera.lookAt(...target);
    frame(solar, .5, 0, true);
    return layerOf(scene, key).illustrated;
  };
  for (const view of ['natural', 'ultraviolet', 'radar']) {
    await solar.setVenusView(view);
    assert.equal(visit('venus'), view !== 'radar' && 'limb haze', view);
  }
  for (const key of ['mars', 'jupiter', 'saturn', 'uranus', 'neptune']) assert.equal(visit(key), 'limb haze', key);
  // Mercury has no air.
  assert.equal(visit('mercury'), false);
  visit('titan');
  assert.match(caption(scene).credit, /haze of Titan/);
});

test('Story scales each moon and its shadow together, then restores Explore', async t => {
  const { solar, camera, get, frame } = await setup(t);
  const phobos = get('Phobos'), europa = get('Europa');
  const model = phobos.geometry, pick = solar.getBodyMeta('phobos').worldR;
  const ctx = { camera, paused: true, journey: 'outward' };
  const at = (seconds, wall = seconds) => solar.update(seconds / OUTWARD_SECONDS, wall, ctx);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' versus ' + b);
  const check = (name, host, radius, orbit) => {
    const m = get(name);
    near(m.scale.x * host, radius);
    near(m.position.length() * host, orbit);
    const u = m.material.uniforms, s = u.uLocalSun.value;
    near(s.w * host, 695700);
    close(u.uSun.value, u.uSunPos.value.clone().sub(m.getWorldPosition(vec())).normalize());
  };
  ctx.journey = 'homeward';
  solar.update(.5, 7, ctx);
  assert.equal(phobos.parent.parent.visible, false);
  assert.equal(europa.parent.parent.visible, false);
  ctx.journey = 'outward';
  at(OUTWARD_PEAKS[0]);
  check('Phobos', 3396.19, 13, 9375);
  check('Deimos', 3396.19, 7.8, 23457);
  near(phobos.scale.y * 3396.19, 9.1);
  near(phobos.scale.z * 3396.19, 11.4);
  at(OUTWARD_PEAKS[2]);
  check('Io', 71492, 1821.49, 421800);
  const pose = europa.position.clone();
  const host = europa.parent.parent;
  const u = host.children.find(c => c.material?.name === 'Jupiter atmosphere').material.uniforms;
  // No Galilean moon lies between the Sun and Jupiter at the new cue.
  assert.equal(u.uCasterCount.value, 0);
  const s = u.uLocalSun.value;
  near(s.w / vec().copy(s).length(), 695700 / (5.35892468 * 149597870.7));
  // Move an isolated copy of Europa to a conjunction to retain the
  // geometric umbra test without staging an eclipse in the film.
  const fixture = { flatten: u.flatten, sun: { value: vec() } };
  const light = makeSolarLight({ root: host, uniforms: fixture });
  light.begin({ distance: vec().copy(s).length(), radius: s.w });
  const a0 = .72 - 11.6 * storyOrbit({ id: 'europa', parentKey: 'jupiter' }).speed;
  const aligned = vec(Math.cos(a0), 0, Math.sin(a0)).setLength(pose.length());
  light.addMoon({ id: 'europa', plane: europa.parent, mesh: { position: aligned },
    r: europa.scale.x, mat: { uniforms: light.moonUniforms(false) } });
  assert.equal(fixture.uCasterCount.value, 1);
  const caster = fixture.uCasters.value[0];
  near(caster.w * 71492, 1560.8);
  close(vec().copy(caster), aligned.clone().applyQuaternion(europa.parent.quaternion));
  const source = vec().copy(s), centre = vec().copy(caster);
  const polar = vec(1, 1 / u.flatten.value, 1);
  const ray = source.clone().sub(centre).normalize();
  const axis = ray.clone().multiply(polar), q = centre.clone().multiply(polar);
  const b = axis.dot(q), a = axis.lengthSq();
  const depth = (b - Math.sqrt(b * b - a * (q.lengthSq() - 1))) / a;
  const point = centre.clone().addScaledVector(ray, -depth);
  near(sunlightFraction(source.sub(point), s.w, centre.sub(point), caster.w), 0);
  assert.ok(point.y < -.5);
  at(OUTWARD_PEAKS[3]);
  check('Titan', 60268, 2574.76, 1221900);
  at(OUTWARD_PEAKS[4]);
  check('Ariel', 25559, 578.9, 190929);
  at(OUTWARD_PEAKS[5]);
  check('Triton', 24764, 1352.6, 354800);
  at(OUTWARD_PEAKS[2], 730);
  close(pose, europa.position);
  solar.enterExplore(camera);
  assert.equal(model, phobos.geometry);
  near(solar.getBodyMeta('phobos').worldR, pick);
  frame(solar, .2, 731, true);
  near(phobos.position.length(), 1.56);
  close(phobos.material.uniforms.uSunPos.value, SUN_POS);
});

test('The straight passage frames separate sunlit satellites and keeps their true scales', async t => {
  const { solar, camera, get } = await setup(t);
  const ctx = { camera, paused: true, journey: 'outward' };
  const sets = [
    [0, 'mars', ['Phobos', 'Deimos']],
    [2, 'jupiter', ['Io', 'Europa', 'Ganymede', 'Callisto']],
    [3, 'saturn', ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Titan', 'Iapetus']],
    [4, 'uranus', ['Miranda', 'Ariel', 'Umbriel', 'Titania', 'Oberon']],
    [5, 'neptune', ['Triton']]
  ];
  const plane = get('Triton').parent, original = plane.quaternion.clone();
  const pole = vec(0, 1, 0), inclination = pole.clone().applyQuaternion(original).y;
  const angles = ['io', 'europa', 'ganymede'].map(id =>
    storyOrbit({ id, parentKey: 'jupiter' }).phase);
  assert.ok(Math.abs(angles[0] - 3 * angles[1] + 2 * angles[2] - Math.PI) < 1e-12);
  const counts = [];
  for (const aspect of [16 / 9, 9 / 21]) {
    const wide = aspect > 1;
    let visible = 0;
    for (const [k, key, names] of sets) {
      const seconds = OUTWARD_PEAKS[k];
      camera.aspect = aspect;
      solar.update(seconds / OUTWARD_SECONDS, seconds, ctx);
      camera.fov = fitVerticalFov(camera.fov, aspect);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      const points = get('Moon light ' + key), host = points.parent;
      assert.ok(points.visible && host.visible && points.material.depthTest);
      assert.equal(points.material.depthWrite, false);
      if (key === 'jupiter') {
        // The independent weather test uses this sightline in planet axes.
        close(host.worldToLocal(camera.position.clone()).multiplyScalar(host.scale.x),
          vec(55.287981, -4.916714, 16.824536), .00001);
      }
      const { position, disc } = points.geometry.attributes;
      assert.equal(position.count, names.length);
      // A saved picture names the points of light beside the planet, but not its guide lines.
      const height = points.material.uniforms.uHeight, pixels = i => {
        const depth = -vec().fromBufferAttribute(position, i).applyMatrix4(points.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
        return disc.getW(i) * host.scale.x * camera.projectionMatrix.elements[5] / depth;
      }, sizes = names.map((_, i) => pixels(i)), credit = rows => { height.value = rows; return captionOf(solar.scene, camera).credit; };
      assert.match(credit(1 / Math.max(...sizes)), /light of small moons/, key);
      // No moon is a point once all of them are discs, or too small for any light.
      assert.doesNotMatch(credit(2.5 / Math.min(...sizes)), /light of small moons/, key);
      assert.doesNotMatch(credit(.039 / Math.max(...sizes)), /light of small moons/, key);
      const previous = [];
      for (const [i, name] of names.entries()) {
        const moon = get(name), u = moon.material.uniforms;
        const p = moon.getWorldPosition(vec()), local = host.worldToLocal(p.clone());
        close(vec().fromBufferAttribute(position, i), local, .00001);
        const physical = storyOrbit({ id: name.toLowerCase(), parentKey: key });
        assert.ok(Math.abs(disc.getW(i) - physical.r) < 1e-8);
        assert.ok(Math.abs(local.length() - physical.orbitR) < 1e-8);
        assert.equal(points.material.uniforms.uLocalSun, u.uLocalSun);
        assert.equal(u.uSunVisibility.value, 1, name);
        const view = camera.position.clone().sub(p).normalize();
        assert.ok((1 + view.dot(u.uSun.value)) / 2 > .73, name);
        // Reject lines of sight through the host even when the centre
        // is on screen. Check ring crossings on both segments too.
        const limb = host.position.clone().sub(p).cross(view).length();
        assert.ok(limb > 1.1 * host.scale.x, name);
        if (u.uRingUV) {
          const uv = u.uRingUV.value;
          const eye = host.worldToLocal(camera.position.clone());
          for (const point of [eye, vec().copy(u.uLocalSun.value)]) {
            const ray = point.sub(local), fraction = -local.y / ray.y;
            if (!(fraction > 0 && fraction < 1)) continue;
            const r = local.clone().addScaledVector(ray, fraction).length();
            assert.ok(r * uv.x + uv.y > 1, name);
          }
        }
        const screen = p.project(camera);
        const inFrame = Math.max(Math.abs(screen.x), Math.abs(screen.y)) < .95 &&
          screen.z > -1 && screen.z < 1;
        if (wide) assert.ok(inFrame, name);
        if (!inFrame) continue;
        visible++;
        for (const q of previous) {
          assert.ok(Math.hypot((q.x - screen.x) * aspect, q.y - screen.y) > .035, name);
        }
        previous.push(screen);
      }
    }
    counts.push(visible);
  }
  assert.equal(counts[0], 19);
  assert.ok(counts[1] >= 18);
  assert.ok(Math.abs(pole.clone().applyQuaternion(plane.quaternion).y - inclination) < 1e-12);
  solar.enterExplore(camera);
  assert.ok(original.angleTo(plane.quaternion) < 1e-7);
  for (const [, key] of sets) assert.equal(get('Moon light ' + key).visible, false);
});

test('The outbound camera clears all moons and no moon crosses its host in the foreground', async t => {
  const { solar, camera } = await setup(t);
  const ctx = { camera, journey: 'outward', paused: true };
  const moons = [], target = vec(), eye = vec(), ray = vec();
  solar.scene.traverse(m => {
    if (m.isMesh && m.name !== 'Charon' && m.parent.name === m.name + ' orbit plane') moons.push(m);
  });
  assert.equal(moons.length, 19);
  const frames = OUTWARD_SECONDS * 60;
  for (let i = 0; i <= frames; i++) {
    solar.update(i / frames, i / 60, ctx);
    for (const moon of moons) {
      const host = moon.parent.parent;
      if (!host.visible) continue;
      moon.getWorldPosition(eye).sub(camera.position);
      const r = host.scale.x * Math.max(...moon.scale);
      assert.ok(eye.length() > camera.near + 4 * r, moon.name);
      target.subVectors(host.position, camera.position);
      const depth = target.dot(eye) / eye.lengthSq();
      if (depth <= 1) continue;
      ray.copy(target).addScaledVector(eye, -depth);
      assert.ok(ray.length() > host.scale.x + r * depth, moon.name + ' at ' + i / 60);
    }
  }
});

test('discs touch at the angular limits and only foreground objects can eclipse the Sun', () => {
  const sun = vec(0, 0, 100);
  const shade = (angle, distance, radius) =>
    sunlightFraction(sun, 10, vec(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(distance), radius);
  assert.equal(shade(Math.PI, 5, 1), 1);
  assert.equal(shade(0, 120, 1), 1);
  assert.equal(shade(0, 20, 1), .75);
  const alpha = Math.asin(.1), beta = Math.asin(.2);
  let prev = 0;
  for (let i = 0; i <= 512; i++) {
    const angle = i / 1024, light = shade(angle, 5, 1);
    if (angle < beta - alpha) assert.equal(light, 0);
    else if (angle > beta + alpha) assert.equal(light, 1);
    else assert.ok(light > 0 && light < 1);
    assert.ok(light >= prev);
    prev = light;
  }
});

for (const lean of [false, true]) {
  test('the same Sun lights both sides of the ring plane and tilted moon systems, lean ' + lean, async t => {
    const { solar, camera, frame, get } = await setup(t, lean);
    const moons = [];
    solar.scene.traverse(obj => {
      if (obj.isMesh && obj.parent.name === obj.name + ' orbit plane') moons.push(obj);
    });
    assert.equal(moons.length, 20);
    const rings = get('Saturn rings');
    const host = rings.parent;
    for (const sign of [-1, 1]) {
      host.rotateX(.25);
      camera.position.copy(host.position).add(vec(65, sign * 40, 0));
      camera.lookAt(host.position);
      frame(solar, .5, 12, true);
      for (const moon of moons) {
        const u = moon.material.uniforms, parent = moon.parent.parent;
        const centre = moon.getWorldPosition(vec());
        const s = parent.worldToLocal(SUN_POS.clone());
        close(vec().copy(u.uLocalSun.value), s);
        assert.ok(Math.abs(u.uLocalSun.value.w * parent.scale.x - SUN_RADIUS) < 1e-10);
        close(u.uSun.value, SUN_POS.clone().sub(centre).normalize());
        close(centre.sub(u.uPlanetPos.value).applyMatrix3(u.uToHost.value),
          moon.position.clone().applyQuaternion(moon.parent.quaternion));
        if (parent === host) {
          assert.equal(u.uProfile, rings.material.uniforms.uProfile);
          assert.equal(u.uLocalSun, rings.material.uniforms.uLocalSun);
        }
      }
      close(rings.material.uniforms.eye.value, host.worldToLocal(camera.position.clone()));
    }
    for (const { key, uPeak } of SOLAR_WAYPOINTS) {
      if (key === 'belt') continue;
      frame(solar, uPeak, 28 + 16 * uPeak);
      const p = vec();
      assert.ok(solar.getBodyWorldPos(key, p));
      const lit = .5 * (1 + camera.position.clone().sub(p).normalize().dot(SUN_POS.clone().sub(p).normalize()));
      const q = p.project(camera);
      assert.ok(lit > .5 && Math.abs(q.x) < .8 && Math.abs(q.y) < .8 && Math.abs(q.z) < 1, key);
    }
  });
}

// A uniform spiral on the entire sphere gives an independent estimate
// of projected irradiance. The normal weight includes the area change
// when mapping the sphere to an ellipsoid, up to a common scale factor.
function referenceDisc(mesh, count = 65536) {
  const u = mesh.material.uniforms;
  const sun = vec().copy(u.uLocalSun.value);
  const orbit = mesh.parent.quaternion;
  const centre = mesh.position.clone().applyQuaternion(orbit);
  const spin = orbit.clone().multiply(mesh.quaternion);
  const light = sun.clone().sub(centre).applyQuaternion(spin.clone().invert()).divide(mesh.scale).normalize();
  const polar = vec(1, 1 / u.flatten.value, 1);
  const normal = vec(), surface = vec(), source = vec(), host = vec();
  const turn = Math.PI * (3 - Math.sqrt(5));
  let sum = 0, area = 0;
  for (let i = 0; i < count; i++) {
    const y = (2 * i + 1) / count - 1;
    const r = Math.sqrt(1 - y * y);
    normal.set(r * Math.cos(i * turn), y, r * Math.sin(i * turn));
    const weight = light.dot(normal);
    if (weight <= 0) continue;
    surface.copy(normal).multiply(mesh.scale).applyQuaternion(spin).add(centre);
    source.subVectors(sun, surface).multiply(polar);
    host.copy(surface).multiply(polar).negate();
    sum += weight * sunlightFraction(source, u.uLocalSun.value.w, host, 1);
    area += weight;
  }
  return sum / area;
}

test('a shadow on one limb registers without changing the centre or the surface lighting', async t => {
  const { solar, camera, get } = await setup(t);
  const ctx = { free: true, camera };
  let time = 0;
  solar.update(.5, time, ctx);
  function observe(at, name) {
    while (time < at) {
      time = Math.min(time + .25, at);
      solar.update(.5, time, ctx);
    }
    const moon = get(name), u = moon.material.uniforms;
    const centre = u.uSunVisibility.value, direction = u.uSun.value.clone();
    const state = solar.getMoonLight(name.toLowerCase());
    const reference = referenceDisc(moon);
    assert.ok(Math.abs(state.visibility - reference) < .0005, name + ' at ' + at);
    assert.equal(state.centreVisibility, centre);
    assert.equal(u.uSunVisibility.value, centre);
    close(u.uSun.value, direction);
    assert.equal(state.secondsToLight, 0);
    return state;
  }
  assert.equal(solar.getMoonLight('moon').visibility, 1);
  assert.equal(solar.getMoonLight('moon').centreVisibility, 1);
  observe(47.75, 'Phobos');
  observe(78.25, 'Deimos');
  const first = observe(110.5, 'Io');
  assert.equal(first.centreVisibility, 0);
  assert.ok(first.visibility > 0 && first.visibility < .01);
  const io = observe(113, 'Io');
  assert.equal(io.centreVisibility, 1);
  assert.ok(io.visibility > .88 && io.visibility < .9);
  const middle = observe(134.5, 'Charon');
  assert.equal(middle.centreVisibility, 0);
  assert.ok(middle.visibility > .5 && middle.visibility < .53);
  const rim = observe(139.25, 'Charon');
  assert.equal(rim.centreVisibility, 1);
  assert.ok(rim.visibility > .84 && rim.visibility < .87);
  solar.setOrbitsPaused(true);
  camera.position.set(123, -42, -50);
  assert.equal(observe(139.5, 'Charon').visibility, rim.visibility);
  assert.ok(solar.showDaylight('charon') > 0);
  const clear = solar.getMoonLight('charon');
  assert.equal(clear.paused, true);
  assert.equal(clear.visibility, 1);
  assert.equal(clear.centreVisibility, 1);
  assert.equal(solar.showDaylight('charon'), 0);
});

test('a daylight jump advances the shared orbits once and preserves pause', async t => {
  const { solar, frame, get } = await setup(t);
  const io = get('Io'), titan = get('Titan'), iss = get('ISS');
  const angle = moon => Math.atan2(moon.position.z, moon.position.x);
  const offset = () => iss.position.clone().sub(EARTH_DOT_POS);
  const ctx = { free: true, camera: new T.PerspectiveCamera() };
  const sample = i => solar.update(.5, 30 + .25 * i, ctx);
  sample(0);
  const a = angle(titan), start = offset();
  const face = io.worldToLocal(io.parent.parent.getWorldPosition(vec())).normalize();
  assert.equal(solar.getMoonLight('neptune'), null);
  assert.equal(solar.showDaylight('missing'), 0);
  assert.equal(solar.showDaylight('moon'), 0);
  assert.equal(solar.showDaylight('io'), 0);
  sample(1);
  const speed = 4 * (angle(titan) - a), issSpeed = 4 * start.angleTo(offset());
  assert.ok(Math.abs(speed) > .001 && issSpeed > .01);
  for (let i = 2; i <= 148; i++) sample(i);
  // At 37 model seconds the line from the Sun through Io intersects Jupiter.
  // Compute the intersection separately from the list of potential blockers.
  const jupiter = io.parent.parent;
  const u = jupiter.children.find(o => o.material?.name === 'Jupiter atmosphere').material.uniforms;
  const polar = vec(1, 1 / u.flatten.value, 1);
  const localSun = jupiter.worldToLocal(SUN_POS.clone());
  const localIo = jupiter.worldToLocal(io.getWorldPosition(vec()));
  const ray = new T.Ray(localSun.clone().multiply(polar),
    localIo.clone().sub(localSun).multiply(polar).normalize());
  const point = ray.intersectSphere(new T.Sphere(vec(), 1), vec()).divide(polar);
  const blockers = u.uCasters.value.slice(0, u.uCasterCount.value);
  const caster = blockers.find(c => vec().copy(c).distanceTo(localIo) < 1e-10);
  assert.ok(caster);
  const visibility = p => sunlightFraction(localSun.clone().sub(p), u.uLocalSun.value.w,
    vec().copy(caster).sub(p), caster.w);
  assert.equal(visibility(point), 0);
  assert.equal(visibility(point.clone().applyAxisAngle(vec(0, 1, 0), .35)), 1);
  for (let i = 149; i <= 380; i++) sample(i);
  const state = solar.getMoonLight('io');
  assert.equal(state.parentName, 'Jupiter');
  assert.equal(state.visibility, 0);
  assert.equal(state.centreVisibility, 0);
  // Io's sunward limb first catches light at about 110.216 model
  // seconds. Its centre remains in shadow for over a second longer.
  assert.ok(Math.abs(state.secondsToLight - 15.216) < .025);
  const moonStart = io.position.clone(), twin = angle(titan), ship = offset();
  solar.setOrbitsPaused(true);
  frame(solar, .1, 142, true);
  close(io.position, moonStart);
  const step = solar.showDaylight('io');
  assert.ok(step > state.secondsToLight && step < 20);
  assert.equal(solar.getMoonLight('io').visibility, 1);
  assert.equal(solar.getMoonLight('io').paused, true);
  assert.ok(Math.abs(Math.sin(angle(titan) - twin - step * speed)) < 1e-10);
  assert.ok(Math.abs(ship.angleTo(offset()) - step * issSpeed) < 1e-10);
  close(io.worldToLocal(io.parent.parent.getWorldPosition(vec())).normalize(), face);
  const after = io.position.clone();
  assert.equal(solar.showDaylight('io'), 0);
  frame(solar, .9, 150, true);
  close(io.position, after);
  solar.setOrbitsPaused(false);
  frame(solar, .9, 152, true, true);
  close(io.position, after);
  frame(solar, .9, 152.2, true);
  assert.ok(io.position.distanceTo(after) > .01);
});

test('the Europe cut preserves the light, camera, Earth and lunar phase through to Gaia', async t => {
  const { solar, load, camera, frame, get } = await setup(t);
  const gaia = await createEarthGaiaScene({ lean: true, load });
  t.after(() => gaia.dispose());
  await gaia.pictures;
  const byName = name => gaia.scene.getObjectByName(name);
  const moon = byName('Moon'), globe = gaia.scene.children.find(obj => obj.frame && obj.isMesh);
  const spin = byName('Gaia precession frame');
  // The spacecraft lights itself from the same direction as Earth and Moon.
  const foil = byName('Gaia foil and parts');
  gaia.scene.updateMatrixWorld(true); foil.onBeforeRender(null, null, camera);
  const sun = foil.material.uniforms.uSun.value.clone().transformDirection(foil.matrixWorld);
  const axis = byName('L2 1.5M km reference line').geometry.attributes.position;
  const orbit = byName('Gaia L2 Lissajous orbit').geometry.attributes.position;
  close(vec().fromBufferAttribute(axis, axis.count - 1).normalize(), sun.clone().negate(), 1e-6);
  for (let i = 0; i < orbit.count; i++) {
    const p = vec().fromBufferAttribute(orbit, i);
    assert.ok(p.dot(sun) < 0 && p.cross(sun).length() > 1);
  }
  assert.match(moon.material.fragmentShader, /lunarLight\.y \* max\(/);
  frame(solar, 1, 44);
  const earth = get('Approach Earth'), lunar = get('Approach Moon');
  const end = camera.position.clone().sub(EARTH_DOT_POS).divideScalar(earth.getWorldScale(vec()).x);
  const q = camera.quaternion.clone();
  for (let i = 0; i <= 80; i++) {
    frame(gaia, i / 80, 44 + 26 * i / 80);
    globe.onBeforeRender(null, null, camera);
    close(globe.material.uniforms.light.value.clone().transformDirection(globe.matrixWorld), sun);
    close(moon.material.sun, sun);
    close(vec(1, 0, 0).applyQuaternion(moon.quaternion), moon.position.clone().normalize().negate());
    assert.ok(Math.abs(vec(0, -1, 0).applyQuaternion(spin.quaternion).dot(sun) - Math.SQRT1_2) < 1e-10);
    if (i === 40) assert.ok(byName('Lunar orbit arc').visible);
    if (i !== 0) continue;
    assert.equal(byName('Lunar orbit arc').visible, false);
    assert.equal(gaia.gaiaGroup.visible, false);
    close(end.applyQuaternion(gaia.frame), camera.position);
    close(SUN_POS.clone().sub(EARTH_DOT_POS).normalize().applyQuaternion(gaia.frame), sun);
    const bearing = lunar.getWorldPosition(vec()).sub(EARTH_DOT_POS).normalize();
    close(bearing.applyQuaternion(gaia.frame), moon.position.clone().normalize());
    for (const [before, after] of [[q, camera], [earth.quaternion, globe], [lunar.quaternion, moon]]) {
      assert.ok(before.clone().premultiply(gaia.frame).angleTo(after.quaternion) < 1e-7);
    }
  }
});

test('the four film maps stay available until a replacement is ready or the scene closes', async t => {
  const requests = new Map(), releases = [], retained = [], releasedSources = [];
  const load = async (path, srgb, width, options) => {
    const tex = new T.Texture();
    const id = path.match(/\/(io|europa|ganymede|callisto)\.webp$/)?.[1];
    if (!id) return tex;
    if (!requests.has(id)) requests.set(id, []);
    requests.get(id).push(width);
    if (options?.retainSource) retained.push(id + width);
    if (width > 512 && id === 'europa') throw Error('missing detailed map');
    options?.onLease?.({
      releaseSource() { releasedSources.push(id + width); },
      release() { releases.push(id + width); }
    });
    tex.name = id + width;
    tex.image = { width: id === 'callisto' && width > 512 ? 256 : width };
    return tex;
  };
  const { solar, get } = await setup(t, false, load);
  assert.equal(requests.size, 4);
  for (const sizes of requests.values()) assert.deepEqual(sizes, [512]);
  for (const key of ['io', 'io', 'europa', 'callisto']) solar.getBodyView(key);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requests.get('io'), [512, 2048]);
  assert.deepEqual(requests.get('europa'), [512, 2048]);
  assert.equal(get('Io').material.uniforms.uMap.value.name, 'io2048');
  assert.equal(get('Europa').material.uniforms.uMap.value.name, 'europa512');
  assert.equal(get('Callisto').material.uniforms.uMap.value.name, 'callisto512');
  assert.deepEqual(retained.sort(), ['callisto512', 'europa512', 'ganymede512', 'io512']);
  assert.deepEqual(releasedSources, ['callisto512']);
  assert.deepEqual(releases.sort(), ['callisto2048', 'io512']);
  t.after(() => assert.deepEqual(releases.sort(),
    ['callisto2048', 'callisto512', 'europa512', 'ganymede512', 'io2048', 'io512']));
});

test('Pluto and Charon load together on demand and a late map cannot revive a closed scene', async t => {
  const started = [], closed = [], pending = Promise.withResolvers();
  let signal;
  const load = async (path, srgb, width, options) => {
    const tex = new T.Texture();
    const id = path.match(/\/(pluto|charon|ceres)\.webp$/)?.[1];
    if (!id) return tex;
    started.push(id);
    signal = options.signal;
    if (id === 'ceres') await pending.promise;
    tex.name = id + width;
    options.onLease({ release() { closed.push(id); } });
    return tex;
  };
  const { solar, get, frame } = await setup(t, false, load);
  frame(solar, .41, 32);
  assert.deepEqual(started, []);
  const [maps] = await Promise.all([solar.prepareBodyView('pluto'), solar.prepareBodyView('charon')]);
  assert.deepEqual(maps.map(m => m.name), ['pluto2048', 'charon1024']);
  assert.deepEqual(started, ['pluto', 'charon']);
  assert.equal(get('Charon').material.uniforms.uMap.value, maps[1]);
  const pluto = get('Charon').parent.parent.children.find(o => o.material?.name === 'Pluto surface');
  assert.equal(pluto.material.uniforms.globe.value, maps[0]);
  const ceres = get('1 Ceres').material.uniforms;
  solar.getBodyView('ceres');
  assert.equal(signal.aborted, false);
  solar.dispose();
  assert.equal(signal.aborted, true);
  pending.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ceres.uHasMap.value, 0);
  assert.deepEqual(closed.sort(), ['ceres', 'charon', 'pluto']);
});

test('a visit loads only nearby systems and keeps the full route available', async t => {
  const { readFileSync } = await import('node:fs');
  const { ImageBank } = await import('../../salt-engine/engine/image-bank.js');
  const images = new Set(), spacecraft = new Map(), pending = new Map();
  let decoded = 0, transferred = 0, imageReads = 0, tritonAttempts = 0;
  const bank = new ImageBank({ bytes: 176 * 1024 * 1024, parallel: () => 2,
    decodeImage: async (_, width, height) => {
      const bytes = 4 * width * height;
      decoded += bytes;
      return { width, height, close() { decoded -= bytes; } };
    } });
  t.after(() => bank.dispose());
  const load = async (path, srgb, width, opts) => {
    if (!path.includes('/moons/')) return new T.Texture();
    if (path.endsWith('/triton.webp') && ++tritonAttempts <= 2) throw Error('missing image');
    const lease = bank.acquire(path, { ...opts, srgb, width, height: width / 2 });
    const map = await lease.ready;
    opts.onLease?.(lease);
    return map;
  };
  const bytes = (dir, file) => readFileSync(new URL('../assets/' + dir + '/' + file, import.meta.url));
  const respond = file => {
    const scene = box();
    pending.get(file)({ scene });
    pending.delete(file);
    return scene;
  };
  const request = async path => {
    const file = path.split('/').pop();
    const data = bytes('planets/moons', file);
    transferred += data.length;
    imageReads++;
    images.add(file);
    return { ok: true, blob: async () => new Blob([data]) };
  };
  t.mock.method(globalThis, 'fetch', request);
  const craft = { release() {}, load: path => new Promise((accept, fail) => {
    const file = path.split('/').pop();
    spacecraft.set(file, (spacecraft.get(file) || 0) + 1);
    transferred += bytes('spacecraft', file).length;
    if (file === 'rosetta.glb') { fail(Error('simulated missing model')); return; }
    pending.set(file, accept);
    if (file !== 'parker.glb' && file !== 'voyager.glb') respond(file);
  }) };
  t.mock.method(console, 'warn', () => {});
  const prepared = Promise.withResolvers();
  const solar = await createSolarScene({ lean: false, load, models: craft, prepareModel: () => prepared.promise });
  t.after(() => solar.dispose());
  await solar.pictures;
  const camera = new T.PerspectiveCamera(54, 16 / 9, .001, 5600);
  const filmTransfer = transferred;
  assert.equal(bank.report().count, 4);
  let arrived = false;
  const arrival = solar.prepareBodyView('sun').then(() => { arrived = true; });
  const again = solar.prepareBodyView('sun');
  camera.position.fromArray(solar.getBodyView('sun').pos);
  solar.update(.45, 0, { camera, free: true, dimensions: new T.Vector2(1920, 1080) });
  assert.deepEqual([...spacecraft], [['parker.glb', 1]]);
  assert.equal(images.size, 4);
  respond('parker.glb');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(arrived, false);
  prepared.resolve();
  await Promise.all([arrival, again]);
  assert.equal(bank.report().used, 2796208);
  assert.equal(decoded, 2097152);
  assert.equal(transferred - filmTransfer, bytes('spacecraft', 'parker.glb').length);
  const jupiter = await solar.prepareBodyView('jupiter');
  assert.equal(jupiter.length, 4);
  // Juno starts just outside visibility and can enter it during the glide.
  assert.equal(spacecraft.get('juno.glb'), 1);
  assert.ok(jupiter.every(map => map.image.width === 2048));
  assert.equal(solar.scene.getObjectByName('Io').material.uniforms.uMap.value.image.width, 2048);
  assert.equal(bank.retainedSourceBytes, 0);
  const none = await solar.prepareBodyView('triton');
  assert.equal(none.length, 0);
  for (let i = 0; i < 30; i++) {
    solar.getBodyView('triton');
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(tritonAttempts, 2, 'one automatic retry');
  const flying = await solar.prepareBodyView('triton');
  assert.equal(flying.length, 0, 'the flight goes on without the map that failed');
  assert.equal(tritonAttempts, 3);
  const triton = solar.scene.getObjectByName('Triton').material.uniforms;
  while (triton.uHasMap.value < .5) await new Promise(resolve => setImmediate(resolve));
  assert.equal(triton.uMap.value.image.width, 2048);
  for (const key of ['mars', 'saturn', 'uranus', 'neptune', 'pluto', 'ceres', 'earth_solar',
    'bennu', 'rosetta', 'juno', 'cassini', 'iss', 'tess', 'jwst', 'roman']) await solar.prepareBodyView(key);
  assert.equal(bank.report().count, 22);
  assert.equal(bank.report().used, 137013960);
  assert.equal(decoded, 102760448);
  assert.equal(images.size, 22);
  assert.equal(imageReads, 22);
  const late = solar.prepareBodyView('voyager');
  assert.equal(spacecraft.size, 10);
  assert.ok([...spacecraft].every(([file, count]) => count === (file === 'rosetta.glb' ? 2 : 1)), 'one automatic retry');
  solar.dispose();
  await late;
  const model = respond('voyager.glb');
  await settle();
  assert.equal(model.parent, null);
  assert.equal(bank.report().used, 0);
  assert.equal(decoded, 0);
});

test('only an unmounted solar scene retires its flight assets and can prepare them again', async t => {
  const { ImageBank } = await import('../../salt-engine/engine/image-bank.js');
  const { readFileSync } = await import('node:fs');
  let decoded = 0, requests = 0, retired = 0, closed = 0, prepared = 0;
  const bank = new ImageBank({bytes: 176 * 1024 * 1024, decodeImage: async (_,w,h) => {
    const size = w * h * 4;
    decoded += size;
    return {width: w,height: h,close() { decoded -= size; }};
  }});
  t.after(() => bank.dispose());
  t.mock.method(globalThis,'fetch',async path => {
    requests++;
    const file = path.split('/').pop();
    const data = readFileSync(new URL('../assets/planets/moons/' + file,import.meta.url));
    return {ok:true,blob:async () => new Blob([data])};
  });
  const load = async (path,srgb,width,opts) => {
    if (!path.includes('/moons/')) return new T.Texture();
    const lease = bank.acquire(path,{...opts,srgb,width,height:width/2});
    const map = await lease.ready;
    opts.onLease?.(lease);
    return map;
  };
  const models = [], files = [];
  let voyager, deliver;
  const craft = {release() { retired++; },load: (path,signal) => new Promise((accept,fail) => {
    signal.addEventListener('abort',() => fail(signal.reason),{once:true});
    const model = box(new T.Texture({width:4,height:4,close() { closed++; }}));
    models.push(model);
    files.push(path.split('/').pop());
    if (path.endsWith('voyager.glb')) { voyager = signal; deliver = () => accept({scene:model}); }
    else accept({scene:model});
  })};
  const solar = await createSolarScene({lean:false,load,models:craft,prepareModel:async () => { prepared++; }});
  t.after(() => solar.dispose());
  await solar.pictures;
  t.mock.timers.enable({apis: ['setTimeout']});
  const ceres = solar.scene.getObjectByName('1 Ceres').material.uniforms;
  const charon = solar.scene.getObjectByName('Charon').material.uniforms;
  const film = solar.scene.getObjectByName('Io').material.uniforms.uMap.value;
  const baseline = bank.report().used;
  const visit = async () => {
    const [pluto,companion] = await solar.prepareBodyView('pluto');
    assert.equal(pluto.image.width,2048);
    assert.equal(companion.image.width,1024);
    assert.equal(charon.uMap.value,companion);
    assert.equal((await solar.prepareBodyView('ceres'))[0].image.width,1024);
    await solar.prepareBodyView('sun');
    assert.ok(models.at(-1).parent);
  };
  await visit();
  assert.equal(bank.report().count,7);
  const loaded = bank.report().used;
  t.mock.timers.tick(120000);
  assert.equal(bank.report().used,loaded);
  solar.setParked(true);
  t.mock.timers.tick(59999);
  solar.setParked(false);
  t.mock.timers.tick(1);
  assert.equal(bank.report().used,loaded);
  assert.equal(retired,0);
  solar.setParked(true);
  t.mock.timers.tick(60000);
  assert.equal(bank.report().used,baseline);
  assert.equal(decoded,2097152);
  assert.equal(requests,7);
  assert.equal(ceres.uMap.value,null);
  assert.equal(charon.uMap.value,null);
  assert.equal(solar.scene.getObjectByName('Io').material.uniforms.uMap.value,film);
  assert.equal(models[0].parent,null);
  assert.equal(retired,1);
  assert.deepEqual(files,['bennu.glb','parker.glb']);
  assert.equal(closed,2);
  assert.equal(prepared,2);
  t.mock.timers.tick(60000);
  assert.equal(requests,7);
  await visit();
  solar.setParked(false);
  assert.equal(bank.report().used,loaded);
  assert.equal(prepared,4);
  assert.equal(requests,10);

  // The host can leave while a manually approached model is still loading.
  // That request ends as well.
  solar.getBodyView('voyager');
  solar.setParked(true);
  assert.equal(voyager.aborted,false);
  t.mock.timers.tick(60000);
  await settle();
  assert.deepEqual([retired,voyager.aborted],[2,true]);
  assert.equal(models.at(-1).parent,null);
  assert.equal(prepared,4);
  assert.equal(closed,4);
  // The model that was given up is requested again on the next visit.
  const asked = () => files.filter(name => name === 'voyager.glb').length;
  assert.equal(asked(),1);
  solar.setParked(false);
  const back = solar.prepareBodyView('voyager');
  await settle();
  assert.equal(asked(),2);
  deliver();
  await settle();
  t.mock.timers.tick(ARRIVAL_LIMIT);
  await back;
  assert.ok(models.at(-1).parent);
  assert.equal(solar.missingPart('voyager',true),'');
  solar.dispose();
  assert.equal(decoded,0);
  assert.equal(bank.report().used,0);
});

test('the comparison planets retain a common light as the observer moves', t => {
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
  const tracked = [];
  const stage = buildScaleGiantsStage(true, obj => { tracked.push(obj); return obj; });
  t.after(() => {
    stage.dispose();
    for (const resource of tracked.reverse()) resource.dispose();
  });
  const camera = new T.PerspectiveCamera(50, 16 / 9, .01, 200);
  stage.group.position.set(.1, -.2, .4);
  stage.group.rotation.set(.26, .41, .13);
  for (const id of ['jupiter', 'hatp67b', 'sun']) {
    stage.configure({ initialGiantId: id });
    let expected;
    for (const angle of [0, Math.PI / 2, Math.PI]) {
      camera.position.set(45 * Math.sin(angle), 5, 45 * Math.cos(angle));
      camera.lookAt(stage.group.position);
      camera.updateMatrixWorld();
      stage.update(0, 7 + angle, 1, camera, 720, 1280, 1, { yaw: angle });
      stage.group.updateMatrixWorld();
      let count = 0;
      stage.group.traverseVisible(obj => {
        const source = obj.material?.uniforms?.uSource?.value;
        if (!source) return;
        count++;
        expected ??= source.clone();
        assert.ok(expected.equals(source));
        assert.equal(source.w, id === 'sun' ? 1 : 0);
        if (source.w) close(vec().copy(source), stage.group.position);
        else assert.ok(Math.abs(source.length() - 1) < 1e-10);
        const view = camera.matrixWorldInverse;
        const normal = vec(1, 2, 3).normalize();
        const local = new T.Matrix3().getNormalMatrix(new T.Matrix4().multiplyMatrices(view, obj.matrixWorld));
        const world = new T.Matrix3().getNormalMatrix(obj.matrixWorld);
        close(normal.clone().applyMatrix3(local).transformDirection(camera.matrixWorld),
          normal.applyMatrix3(world).normalize());
      });
      assert.ok(count >= 2, id);
    }
  }
});

test('Earth beside the Sun loads small maps and the 2K pair only once its disc needs it', async t => {
  const loads = new Map();
  smallMaps(t, request => loads.set(request.file, request.ready));
  const lend = path => { const { promise, resolve } = Promise.withResolvers(); loads.set(path, resolve); return promise; };
  const tracked = [];
  const stage = buildScaleGiantsStage(true, obj => { tracked.push(obj); return obj; }, lend);
  t.after(() => {
    stage.dispose();
    for (const resource of tracked.reverse()) resource.dispose();
  });
  const camera = new T.PerspectiveCamera(40, 16 / 9, .01, 200), large = ['space/earth-day-2k.webp', earthClouds(true)[0]];
  const uniforms = tracked.find(o => o.name === 'Giants NASA Earth').uniforms;
  let dot;
  const view = distance => {
    stage.group.updateMatrixWorld(true);
    stage.group.traverse(o => { if (o.material?.name === 'Giants NASA Earth') dot = o; });
    dot.getWorldPosition(camera.position);
    camera.position.z += distance;
    camera.updateMatrixWorld();
    stage.update(0, 1, 1, camera, 1080, 1920, 1, {});
  };
  stage.configure({ initialGiantId: 'sun' });
  view(11);
  for (const file of EARTH_DOT_MAPS) assert.ok(loads.has(file), file);
  for (const file of large) assert.ok(!loads.has(file), file);
  const pixels = distance => dot.scale.x * 1200 / distance / Math.tan(20 * Math.PI / 180);
  assert.ok(pixels(11) < 12, 'the disc is ' + pixels(11) + ' pixels wide in the opening view');
  view(1.1);
  for (const file of large) assert.equal(loads.has(file), pixels(1.1) > 80);
  view(.5);
  assert.ok(pixels(.5) > 80);
  for (const file of large) assert.ok(loads.has(file), file);
  // The small maps arrive last here and must not push out the large ones.
  const textures = new Map([...large, ...EARTH_DOT_MAPS].map(file => [file, new T.Texture()]));
  for (const file of large) loads.get(file)(textures.get(file));
  await settle();
  for (const file of EARTH_DOT_MAPS) loads.get(file)(textures.get(file));
  await settle();
  assert.equal(uniforms.uDay.value, textures.get(large[0]));
  assert.equal(uniforms.uClouds.value, textures.get(large[1]));
  // The GPU undoes the sRGB curve of all four maps, so the shader must not.
  for (const file of EARTH_DOT_MAPS) assert.equal(textures.get(file).colorSpace, T.SRGBColorSpace);
  assert.match(dot.material.fragmentShader, /\? texture2D\(uDay, uv\)\.rgb :/);
});

test('the size comparison shares the 2K maps of Earth with the Solar System and gives them back', async t => {
  const { ImageBank, mipBytes } = await import('../../salt-engine/engine/image-bank.js');
  const large = ['space/earth-day-2k.webp', earthClouds(true)[0]], pair = 2 * mipBytes(2048, 1024);
  const bank = new ImageBank({ decodeImage: async (_, width, height) => ({ width, height, close() {} }) });
  t.after(() => bank.dispose());
  // The same request as loadTex in src/engine.js makes for a globe.
  const sampling = new Set();
  let late = null;
  const load = async (path, srgb = true, width = 4096, opts = {}) => {
    if (!large.includes(path)) return new T.Texture();
    const lease = bank.acquire(path, { width, height: width / 2, srgb, wrapX: opts.globe ?? path.startsWith('space/'), wrapY: false });
    const map = await lease.ready;
    await late;
    opts.onLease?.(lease);
    sampling.add(map.anisotropy = opts.anisotropy);
    return map;
  };
  await setup(t);
  t.mock.method(globalThis, 'fetch', async path => ({ ok: large.includes(path), blob: async () => new Blob(['map']) }));
  const scene = await createSolarScene({ lean: true, load, maxAniso: 8, models: silent });
  t.after(() => scene.dispose());
  await scene.pictures;
  const { uDay, uClouds } = scene.scene.getObjectByName('Approach Earth').material.uniforms;
  assert.equal(bank.report().used, pair);

  const hyp = await createHypothesisStage({ lean: true, load, maxAniso: 8 });
  t.after(() => hyp.dispose());
  const camera = new T.PerspectiveCamera(40, 16 / 9, .01, 200);
  const visit = async () => {
    hyp.setCase({ stageType: 'scale-giants', initialGiantId: 'jupiter' });
    // Close enough for the 2K pair.
    hyp.update(0, 1, { camera, dimensions: { x: 1920, y: 1080 }, orbitZoom: .28 });
    await settle();
  };
  const refs = () => [...bank.pool.items.values()].map(item => item.refs);
  await visit();
  // The stars behind the giants twinkle, but not with reduced motion.
  const twinkle = hyp.scene.getObjectByName('Parallax Background Stars').material.uniforms.uTime, at = [];
  for (const [t, still] of [[2, true], [9, true], [10, false]]) { hyp.update(0, t, { camera, dimensions: { x: 1920, y: 1080 }, orbitZoom: .28, still }); at.push(twinkle.value); }
  assert.deepEqual(at, [1, 1, 10]);
  let earth;
  hyp.scene.traverse(o => { if (o.material?.name === 'Giants NASA Earth') earth = o.material.uniforms; });
  assert.equal(earth.uDay.value, uDay.value);
  assert.equal(earth.uClouds.value, uClouds.value);
  assert.equal(earth.uDay.value.wrapS, T.RepeatWrapping);
  assert.deepEqual([...sampling], [8], 'both scenes filter the maps alike');
  assert.equal(bank.report().used, pair, 'the maps are in memory once');
  assert.deepEqual(refs(), [2, 2]);
  // Another case, another scene and the end of the stage all give them back.
  for (const leave of [() => hyp.setCase({ stageType: 'triple-star' }), () => hyp.leave(), () => { hyp.leave(); hyp.leave(); }]) {
    leave();
    assert.equal(earth.uDay.value, null);
    assert.equal(earth.uHasClouds.value, 0);
    assert.deepEqual(refs(), [1, 1]);
    await visit();
    assert.equal(earth.uClouds.value, uClouds.value);
    assert.deepEqual(refs(), [2, 2]);
  }
  // A map that arrives after the visit is given back at once.
  hyp.leave();
  const gate = Promise.withResolvers();
  late = gate.promise;
  await visit();
  hyp.leave();
  gate.resolve();
  await settle();
  assert.equal(earth.uDay.value, null);
  assert.deepEqual(refs(), [1, 1]);
});

test('a visit to another scene closes the size comparison', async () => {
  const engine = await readFile(new URL('../src/engine.js', import.meta.url), 'utf8');
  const mount = engine.match(/if \(!sceneObj \|\| activeSceneKey === key\) return;[^]*?activeSceneKey = key;/)[0];
  assert.match(mount, /if \(activeSceneKey === 'hypotheses'\) hypotheses\?\.leave\(\);/);
  assert.match(engine, /createHypothesisStage\(\{ lean, load: loadTex, maxAniso \}\)/);
});

test('no scene of Earth fails because of a cloud map', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const [large, small] = [earthClouds(false)[0], earthClouds(true)[0]];
  for (const lean of [false, true]) for (const broken of [[large], [large, small]]) {
    const maps = new Map();
    const load = async path => {
      if (broken.includes(path)) throw Error('Image fetch 404 for ' + path);
      return maps.get(path) ?? maps.set(path, new T.Texture()).get(path);
    };
    const { get } = await setup(t, lean, load);
    const gaia = await createEarthGaiaScene({ lean, load });
    t.after(() => gaia.dispose());
    await settled();
    const map = broken.includes(small) ? null : maps.get(small);
    assert.notEqual(map, undefined);
    const { uClouds, uHasClouds, uDay } = get('Approach Earth').material.uniforms;
    assert.equal(uHasClouds.value, map ? 1 : 0);
    assert.ok(map ? uClouds.value === map : uClouds.value.image.width === 1, 'without clouds only the stand-in is bound');
    assert.ok(uDay.value, 'the ground is still there');
    const globe = gaia.scene.getObjectByName('Globe').material.uniforms;
    assert.equal(globe.loaded.value.z, map ? 1 : 0);
    if (map) assert.ok(globe.cloudMap.value === map);
  }
  assert.ok(warn.mock.calls.some(call => /clouds of Earth are not available/.test(call.arguments[0])));
  // Explore opens a place only once its scene is there. The card of Earth does without the Solar System.
  const engine = await readFile(new URL('../src/engine.js', import.meta.url), 'utf8');
  const cards = engine.match(/showSolarCard\?\.\([^;]*orbitsPaused[^;]*;/g);
  assert.ok(cards.length > 1);
  const opening = engine.match(/const isSolarOverview[^]*?if \(opts\.arrived \|\| wasFreeSolar/)[0];
  assert.match(opening, /else if \(!isCosmic && !await readyForVisit\(which\)\) return;/);
  assert.ok(cards.some(card => /orbitsPaused: !!solar\?\.orbitsPaused, isOrbit: false/.test(card)));
});

test('the clouds of Earth return to both running scenes after a dropped connection', async t => {
  t.mock.method(console, 'warn', () => {});
  // The first two pauses are held here. The scenes yield with shorter timers
  // and limit their downloads with longer ones.
  const start = globalThis.setTimeout, held = [];
  t.mock.method(globalThis, 'setTimeout', (run, ms, ...rest) => [5000, 10_000].includes(ms) ? held.push({ run, ms }) : start(run, ms, ...rest));
  const [large, small] = [earthClouds(false)[0], earthClouds(true)[0]];
  for (const lean of [false, true]) {
    let online = false, asked = [];
    const load = async (path, srgb, width, options) => {
      if (path !== large && path !== small) return new T.Texture();
      asked.push(path);
      if (!online) throw TypeError('Failed to fetch');
      return Object.assign(new T.Texture(), { name: path, options });
    };
    const { solar, get } = await setup(t, lean, load);
    const near = get('Approach Earth').material, late = held.splice(0);
    const gaia = await createEarthGaiaScene({ lean, load, maxAniso: 8 });
    await settled();
    const globe = gaia.scene.getObjectByName('Globe').material;
    late.push(...held.splice(0));
    assert.deepEqual(late.map(timer => timer.ms), [5000, 5000], 'one request per scene waits');
    assert.deepEqual(asked, lean ? [small, small] : [large, small, large, small], 'each scene asks once for each size');
    const shown = () => [near.uniforms.uHasClouds.value, globe.uniforms.loaded.value.z];
    assert.deepEqual(shown(), [0, 0]);
    assert.deepEqual([solar.hasClouds, gaia.hasClouds], [false, false]);
    // Still offline: the clear sky stays and the pause grows.
    for (const timer of late.splice(0)) timer.run();
    await settle();
    assert.deepEqual(shown(), [0, 0]);
    late.push(...held.splice(0));
    assert.deepEqual(late.map(timer => timer.ms), [10_000, 10_000]);
    online = true;
    asked = [];
    for (const timer of late.splice(0)) timer.run();
    await settle();
    const file = lean ? small : large, map = near.uniforms.uClouds.value;
    assert.deepEqual(asked, [file, file]);
    assert.deepEqual([map.name, near.uniforms.uHasClouds.value], [file, 1]);
    assert.deepEqual([globe.uniforms.cloudMap.value.name, globe.uniforms.loaded.value.z], [file, 1]);
    // An open card asks for this on every frame.
    assert.deepEqual([solar.hasClouds, gaia.hasClouds], [true, true]);
    // The late map is filtered like the first one would have been.
    assert.equal(map.options.globe, true);
    assert.equal(globe.uniforms.cloudMap.value.options.anisotropy, 8);
    assert.deepEqual(held, [], 'nothing is asked for again');
    solar.dispose();
    gaia.dispose();
  }
  // A scene that ends takes a request on its way with it.
  let hanging = false;
  const signals = [], load = async (path, srgb, width, options) => {
    if (path !== small) return new T.Texture();
    signals.push(options.signal);
    if (hanging) await new Promise(() => {});
    throw TypeError('Failed to fetch');
  };
  const { solar } = await setup(t, true, load), gaia = await createEarthGaiaScene({ lean: true, load });
  await settled();
  signals.length = 0;
  hanging = true;
  for (const timer of held.splice(0)) timer.run();
  await settle();
  const running = signals.filter(Boolean);
  assert.deepEqual(running.map(signal => signal.aborted), [false, false]);
  const stopped = t.mock.method(globalThis, 'clearTimeout');
  held.splice(0);
  solar.dispose();
  gaia.dispose();
  assert.ok(running.every(signal => signal.aborted));
  assert.ok(stopped.mock.callCount() >= 2);
});

// The size comparisons fetch their own files. Each request goes to asked(), and the test hands over the texture.
function smallMaps(t, asked) {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(URL, 'createObjectURL', map => map);
  t.mock.method(URL, 'revokeObjectURL', () => {});
  t.mock.method(T.TextureLoader.prototype, 'load', (map, ready) => ready(map));
  t.mock.method(globalThis, 'fetch', url => new Promise((answer, fail) => {
    const file = url.replace(/^.*(?=space\/)/, '');
    if (file.startsWith('space/earth-')) asked({ file, plain: true, fail, ready: map => answer({ ok: true, blob: async () => map }) });
  }));
}
// A stage of the size comparisons with its Earth. No map arrives by itself.
function comparison(t, load) {
  const asked = [];
  smallMaps(t, request => asked.push(request));
  const lend = (file, _srgb, _width, { onLease, signal }) => new Promise((ready, fail) => {
    if (!file.startsWith('space/earth-')) return; // Jupiter and the photographs
    const request = { file, signal, released: 0, fail, ready(map) { onLease({ release() { request.released++; } }); ready(map); } };
    asked.push(request);
  });
  const tracked = [], stage = buildScaleGiantsStage(true, obj => { tracked.push(obj); return obj; }, load === null ? null : lend);
  t.after(() => { stage.dispose(); for (const resource of tracked.reverse()) resource.dispose(); });
  const camera = new T.PerspectiveCamera(40, 16 / 9, .01, 200);
  return {
    stage, asked, camera, uniforms: tracked.find(o => o.name === 'Giants NASA Earth').uniforms,
    // The camera stands where the disc of Earth has this many pixels.
    draw(pixels = 400) {
      stage.group.updateMatrixWorld(true);
      stage.group.traverse(o => {
        if (o.material?.name !== 'Giants NASA Earth') return;
        o.getWorldPosition(camera.position);
        camera.position.z += o.scale.x * camera.projectionMatrix.elements[5] * 1080 / pixels;
      });
      camera.updateMatrixWorld();
      stage.update(0, 1, 1, camera, 1080, 1920, 1, {});
    },
    // The requests for the 2K pair.
    large: () => asked.filter(request => !EARTH_DOT_MAPS.includes(request.file)),
    last: file => asked.findLast(request => request.file === file)
  };
}

test('daylight beside Jupiter does not wait for clouds that fail or are slow', async t => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const [day, clouds] = ['space/earth-day-2k.webp', earthClouds(true)[0]], map = new T.Texture(), layer = new T.Texture();
  const { stage, large, uniforms, draw, last } = comparison(t);
  const seen = () => [uniforms.uDay.value, uniforms.uHasDay.value, uniforms.uClouds.value, uniforms.uHasClouds.value];
  stage.configure({ initialGiantId: 'jupiter' });
  draw();
  assert.deepEqual(seen(), [null, 0, null, 0]);
  last(day).ready(map);
  await settle();
  assert.deepEqual(seen(), [map, 1, null, 0], 'daylight under a clear sky while the clouds are on their way');
  last(clouds).fail(Error('missing map'));
  await settle();
  draw();
  assert.deepEqual(seen(), [map, 1, null, 0], 'and after they failed');
  now += 5000;
  draw();
  assert.deepEqual(large().map(request => request.file), [day, clouds, clouds], 'only the clouds are asked for again');
  last(clouds).ready(layer);
  await settle();
  assert.deepEqual(seen(), [map, 1, layer, 1]);
  // Clouds that come first have no daylight to lie on.
  stage.leave();
  draw();
  last(clouds).ready(layer);
  await settle();
  assert.deepEqual(seen(), [null, 0, null, 0]);
  last(day).ready(map);
  await settle();
  assert.deepEqual(seen(), [map, 1, layer, 1]);
});

test('every comparison starts Earth with the small pair and takes the 2K pair by the size of its disc', async t => {
  for (const id of ['jupiter', 'hatp67b', 'sun']) {
    const { stage, asked, uniforms, draw, large, last } = comparison(t);
    const shown = () => [uniforms.uDay.value, uniforms.uClouds.value];
    stage.configure({ initialGiantId: id });
    draw(79);
    assert.deepEqual(asked.map(request => request.file), EARTH_DOT_MAPS, id);
    const small = EARTH_DOT_MAPS.map(file => { const map = new T.Texture(); last(file).ready(map); return map; });
    await settle();
    assert.deepEqual(shown(), small);
    draw(81);
    assert.deepEqual(large().map(request => request.file), ['space/earth-day-2k.webp', earthClouds(true)[0]], id);
    assert.deepEqual(shown(), small, 'the small pair stays until the larger one is whole');
    const maps = large().map(request => { const map = new T.Texture(); request.ready(map); return map; });
    await settle();
    assert.deepEqual(shown(), maps);
    // After a break the small pair is there at once, and the size decides again.
    stage.leave();
    draw(79);
    assert.deepEqual(shown(), small);
    assert.equal(asked.length, 4);
    draw(81);
    assert.equal(asked.length, 6);
  }
});

test('on a phone the field of view of the final picture decides about the 2K pair', t => {
  const { stage, camera, large } = comparison(t);
  let earth;
  stage.configure({ initialGiantId: 'jupiter' });
  stage.group.traverse(o => { if (o.material?.name === 'Giants NASA Earth') earth = o; });
  // The stage gets the field that is fitted to the screen, not its own narrower one.
  const draw = pixels => {
    stage.prepareCamera(1, 390, 844, 1, {});
    camera.aspect = 390 / 844;
    camera.fov = fitVerticalFov(stage.cam.fov, camera.aspect);
    camera.updateProjectionMatrix();
    stage.group.updateMatrixWorld(true);
    earth.getWorldPosition(camera.position);
    camera.position.z += earth.scale.x * camera.projectionMatrix.elements[5] * 844 / pixels;
    camera.updateMatrixWorld();
    stage.update(0, 1, 1, camera, 844, 390, 1, {});
  };
  draw(79);
  assert.equal(large().length, 0);
  draw(81);
  assert.equal(large().length, 2);
  // The comparison closes while both are on their way.
  assert.ok(large().every(request => !request.signal.aborted));
  stage.leave();
  assert.ok(large().every(request => request.signal.aborted));
  draw(81);
  assert.deepEqual(large().map(request => request.signal.aborted), [true, true, false, false]);
});

test('beside Jupiter the whole pair is shown while the other one is late or fails', async t => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const large = ['space/earth-day-2k.webp', earthClouds(true)[0]], { stage, asked, uniforms, draw, last } = comparison(t);
  const shown = () => [uniforms.uDay.value, uniforms.uClouds.value], count = file => asked.filter(request => request.file === file).length;
  const arrive = async file => { const map = new T.Texture(); last(file).ready(map); await settle(); return map; };
  const fail = async file => { last(file).fail(Error('missing map')); await settle(); };
  stage.configure({ initialGiantId: 'jupiter' });
  draw(79);
  // The disc grows past 80 pixels before the small maps arrive.
  draw(81);
  assert.deepEqual(asked.map(request => request.file), [...EARTH_DOT_MAPS, ...large]);
  assert.deepEqual(shown(), [null, null]);
  const small = [await arrive(EARTH_DOT_MAPS[0])];
  assert.deepEqual(shown(), [small[0], null], 'a clear sky until clouds arrive');
  small.push(await arrive(EARTH_DOT_MAPS[1]));
  assert.deepEqual(shown(), small, 'the small pair fills in');
  // The 2K maps fail again and again. They are asked for every five seconds.
  for (let attempt = 1; attempt < 4; attempt++) {
    for (const file of large) await fail(file);
    draw();
    assert.deepEqual(large.map(count), [attempt, attempt], 'no request with every frame');
    assert.deepEqual(shown(), small);
    now += 5000;
    draw();
    assert.deepEqual(large.map(count), [attempt + 1, attempt + 1]);
  }
  // Daylight of 2K alone never lies under the small clouds.
  const maps = [await arrive(large[0])];
  draw();
  assert.deepEqual(shown(), small);
  maps.push(await arrive(large[1]));
  assert.deepEqual(shown(), maps, 'both 2K maps are there');
  const total = asked.length;
  now += 60_000;
  draw();
  assert.equal(asked.length, total);
});

test('beside Jupiter small maps that failed are asked for again next to the 2K pair', async t => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const large = ['space/earth-day-2k.webp', earthClouds(true)[0]], { stage, asked, uniforms, draw, last } = comparison(t);
  const shown = () => [uniforms.uDay.value, uniforms.uClouds.value];
  stage.configure({ initialGiantId: 'jupiter' });
  draw(79);
  for (const file of EARTH_DOT_MAPS) last(file).fail(Error('missing map'));
  await settle();
  draw();
  for (const file of [...EARTH_DOT_MAPS, ...large]) last(file).fail(Error('missing map'));
  await settle();
  assert.deepEqual(shown(), [null, null]);
  now += 5000;
  draw();
  const pairs = [EARTH_DOT_MAPS, large].map(pair => pair.map(last));
  // The 2K daylight comes first, then the whole small pair, then the 2K clouds.
  const maps = [], small = [], arrive = async (list, request) => { list.push(new T.Texture()); request.ready(list.at(-1)); await settle(); };
  await arrive(maps, pairs[1][0]);
  assert.deepEqual(shown(), [maps[0], null]);
  await arrive(small, pairs[0][0]);
  assert.deepEqual(shown(), [maps[0], null], 'the better daylight stays');
  await arrive(small, pairs[0][1]);
  assert.deepEqual(shown(), small);
  await arrive(maps, pairs[1][1]);
  assert.deepEqual(shown(), maps);
  assert.equal(new Set(asked).size, asked.length);
  assert.equal(asked.length, 10, 'the failed small maps were asked for with the 2K pair, and both after five seconds');
});

test('an image that has gone leaves nothing behind in the list of the stage', async t => {
  const { stage, asked, draw } = comparison(t), map = new T.Texture(), known = [];
  let gone = 0;
  map.addEventListener('dispose', () => gone++);
  const spare = buildScaleGiantsStage(true, obj => { known.push(obj); return obj; }, null);
  spare.configure({ initialGiantId: 'jupiter' });
  const own = asked.filter(request => request.plain);
  assert.ok(own.length, 'the stage asks for files of its own');
  for (const request of own) request.ready(map);
  await settle();
  assert.equal(known.includes(map), false, 'the image goes with its request and not a second time with the stage');
  spare.dispose();
  assert.ok(gone > 0);
  for (const resource of known.reverse()) resource.dispose();
  stage.configure({ initialGiantId: 'jupiter' });
  draw();
});

test('a comparison without Earth gives the 2K maps back after a while', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { stage, asked, uniforms, draw } = comparison(t), map = new T.Texture();
  const show = async id => { stage.setFocus(id); draw(); for (const request of asked) if (!request.done) { request.done = true; request.ready(map); } await settle(); };
  const released = () => asked.filter(request => !request.plain).map(request => request.released);
  await show('jupiter');
  assert.equal(uniforms.uHasClouds.value, 1);
  // Steps to neighbours and back keep them, and no old timer fires later.
  await show('rigel');
  t.mock.timers.tick(10_000);
  await show('stephenson2_18');
  t.mock.timers.tick(5_000);
  await show('jupiter');
  t.mock.timers.tick(60_000);
  assert.deepEqual(released(), [0, 0]);
  assert.equal(uniforms.uDay.value, map);
  // Other comparisons without Earth do not start the wait again.
  await show('rigel');
  t.mock.timers.tick(15_000);
  await show('stephenson2_18');
  assert.deepEqual(released(), [0, 0]);
  t.mock.timers.tick(5_000);
  assert.deepEqual(released(), [1, 1]);
  assert.equal(uniforms.uDay.value, null, 'the material lets go of the maps');
  t.mock.timers.tick(60_000);
  assert.deepEqual(released(), [1, 1], 'once');
  // The next visit borrows them again. The Sun has an Earth and keeps them.
  await show('jupiter');
  assert.equal(uniforms.uHasClouds.value, 1);
  await show('sun');
  t.mock.timers.tick(60_000);
  assert.deepEqual(released(), [1, 1, 0, 0]);
  // Leaving returns them at once and leaves no timer behind.
  await show('rigel');
  const cleared = t.mock.method(globalThis, 'clearTimeout');
  stage.leave();
  assert.equal(cleared.mock.callCount(), 1);
  cleared.mock.restore();
  assert.deepEqual(released(), [1, 1, 1, 1]);
  await show('jupiter');
  t.mock.timers.tick(60_000);
  assert.deepEqual(released(), [1, 1, 1, 1, 0, 0]);
});

test('without a shared loader the size comparison loads its 2K maps of Earth itself and frees them', async t => {
  const { stage, uniforms, draw, large } = comparison(t, null);
  const freed = [], arrive = async requests => {
    const maps = requests.map(request => {
      const map = new T.Texture();
      map.addEventListener('dispose', () => freed.push(map));
      request.ready(map);
      return map;
    });
    await settle();
    return maps;
  };
  stage.configure({ initialGiantId: 'jupiter' });
  draw();
  assert.deepEqual(large().map(request => request.file), ['space/earth-day-2k.webp', earthClouds(true)[0]]);
  const maps = await arrive(large());
  assert.deepEqual([uniforms.uDay.value, uniforms.uClouds.value], maps);
  for (const map of maps) { assert.equal(map.colorSpace, T.SRGBColorSpace); assert.equal(map.wrapS, T.RepeatWrapping); }
  assert.deepEqual(freed, []);
  stage.leave();
  assert.deepEqual(freed, maps, 'the comparison frees what it owns');
  assert.equal(uniforms.uDay.value, null);
  // The next visit loads them again. Maps that arrive after it are freed too.
  draw();
  assert.equal(large().length, 4);
  stage.leave();
  const late = await arrive(large().slice(2));
  assert.deepEqual(freed, [...maps, ...late]);
  assert.equal(uniforms.uDay.value, null);
});

test('Earth in the size comparisons keeps a whole pair of maps, asks again and fits the current view', async t => {
  const asked = [], waiting = new Map();
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  smallMaps(t, ({ file, ready, fail }) => {
    asked.push(file);
    waiting.set(file, { ready, fail });
  });
  // The larger pair comes from the loader of the engine.
  const lend = path => new Promise((ready, fail) => { if (path.startsWith('space/earth-')) { asked.push(path); waiting.set(path, { ready, fail }); } });
  const tracked = [];
  const stage = buildScaleGiantsStage(true, obj => { tracked.push(obj); return obj; }, lend);
  t.after(() => {
    stage.dispose();
    for (const resource of tracked.reverse()) resource.dispose();
  });
  const camera = new T.PerspectiveCamera(40, 16 / 9, .01, 200), large = ['space/earth-day-2k.webp', earthClouds(true)[0]];
  const uniforms = tracked.find(o => o.name === 'Giants NASA Earth').uniforms, textures = new Map();
  const view = distance => {
    stage.group.updateMatrixWorld(true);
    let earth;
    stage.group.traverse(o => { if (o.material?.name === 'Giants NASA Earth') earth = o; });
    earth.getWorldPosition(camera.position);
    camera.position.z += distance;
    camera.updateMatrixWorld();
    stage.update(0, 1, 1, camera, 1080, 1920, 1, {});
  };
  const arrive = file => { textures.set(file, new T.Texture()); waiting.get(file).ready(textures.get(file)); return settle(); };
  const shown = pair => pair.every((file, i) => textures.has(file) && uniforms[i ? 'uClouds' : 'uDay'].value === textures.get(file));
  const count = file => asked.filter(f => f === file).length;

  stage.configure({ initialGiantId: 'sun' });
  await arrive(EARTH_DOT_MAPS[0]);
  assert.deepEqual([uniforms.uHasDay.value, uniforms.uHasClouds.value], [1, 0], 'daylight shows a clear sky');
  await arrive(EARTH_DOT_MAPS[1]);
  assert.ok(shown(EARTH_DOT_MAPS));
  // Up close one map of the larger pair fails twice.
  view(.5);
  await arrive(large[0]);
  for (let attempt = 1; attempt < 3; attempt++) {
    waiting.get(large[1]).fail(Error('missing map'));
    await settle();
    view(.5);
    assert.equal(count(large[1]), attempt, 'no request with every frame');
    assert.ok(shown(EARTH_DOT_MAPS), 'the small pair stays whole');
    now += 5000;
    view(.5);
    assert.equal(count(large[1]), attempt + 1);
  }
  await arrive(large[1]);
  assert.ok(shown(large));
  assert.equal(count(large[0]), 1, 'a map that arrived is not fetched again');
  // Each comparison starts with the small pair and takes the 2K pair up close,
  // in any order and without a new request.
  const before = asked.length;
  for (const id of ['jupiter', 'sun', 'hatp67b', 'jupiter', 'sun']) {
    stage.configure({ initialGiantId: id });
    assert.ok(shown(EARTH_DOT_MAPS));
    view(11);
    assert.ok(shown(EARTH_DOT_MAPS), id);
    view(.5);
    assert.ok(shown(large));
  }
  assert.equal(asked.length, before);
  now += 60_000;
  view(.5);
  assert.equal(asked.length, before);
});

test('the approach to Earth lights the cloud layer at its height and the ground through it', async t => {
  const { get } = await setup(t);
  const { fragmentShader: code, defines } = get('Approach Earth').material;
  const number = pattern => { const m = code.match(pattern); assert.ok(m, String(pattern)); return +m[1]; };
  const k = number(/return (\.\d+) \/ \(sqrt\(mu \* mu \+ \1\) \+ mu\);/);
  const lift = /top = solarCosine\(high \+ (\.\d+) \* \(1\. - clamp\(\(high \+ (\.\d+)\) \/ width, -1\., 1\.\)\), width\);/;
  const dip = 2 * number(lift);
  assert.equal(+code.match(lift)[2], dip);
  const shell = 1 + 6 / 6371, climb = mu => k / (Math.sqrt(mu * mu + k) + mu);
  assert.ok(Math.abs(Math.sqrt(1 + k) - shell) < 4e-6, 'the layer lies 6 km up');
  assert.ok(Math.abs(dip - Math.acos(1 / shell)) < 2e-4, 'its horizon lies lower by this angle');
  // The displayed Sun is wide. Its upper limb sets over the cloud horizon.
  const width = Math.asin(SUN_RADIUS / SUN_POS.distanceTo(EARTH_DOT_POS));
  const cosine = (nl, w) => { const e = Math.max(0, w - Math.abs(nl)); return Math.max(0, nl) + .21220659 * e * e / w; };
  const limb = degrees => -Math.sin(width + degrees * Math.PI / 180);
  const top = high => cosine(high + .5 * dip * (1 - Math.max(-1, Math.min(1, (high + dip) / width))), width);
  assert.equal(cosine(limb(.6), width), 0, 'the ground is in the dark');
  assert.ok(top(limb(.6)) > .001, 'the cloud still has the Sun');
  assert.equal(top(limb(2.6)), 0, 'the cloud is in the dark too');
  // The Sun keeps its size. Once all of it is above the lower horizon, which is
  // earlier than for the ground, that horizon adds nothing.
  for (let high = -.2, last = 0; high < 1; high += .001) {
    const now = top(high);
    assert.ok(now >= last && now >= cosine(high, width) - 1e-12, 'light grows with the height of the Sun');
    if (high >= width - dip) assert.ok(Math.abs(now - cosine(high, width)) < 1e-12);
    last = now;
  }
  assert.match(code, /white \+= sunCloud \* clamp\(top \+ rise \* smoothstep\(-\.03, \.12, high\), 0\., 1\.\)/);
  assert.match(code, /high = dot\(roof, sl\)/);
  // The ray to the middle of the visible part of the Sun meets the layer.
  assert.match(code, /risen = ndl < width \? \.5 \* \(ndl \+ width\) : ndl;/);
  assert.match(code, /eave = normalize\(p \+ sun \* climb\(dot\(p, sun\)\)\)/);
  assert.match(code, /shade = risen > 0\. \?/);
  for (let nl = -width + .001; nl < 1; nl += .01) {
    const up = nl < width ? .5 * (nl + width) : nl, x = Math.sqrt(1 - nl * nl), s = Math.hypot(x, up), mu = up / s;
    assert.ok(up > 0);
    const r = climb(mu), height = 6371 * (Math.hypot(1 + r * mu, r * x / s) - 1);
    assert.ok(Math.abs(height - 6) < .02, `the ray for ${nl} ends ${height} km up`);
  }
  // Sunlight is dimmed towards the Sun, skylight by the cloud overhead.
  assert.match(code, /beam \* \(1\. - shade\) \+ ambient \* \(1\. - above\)/);
  assert.match(code, /float above = cloudAt\(cloudShare\(p\), p, dFdx\(p\), dFdy\(p\)\);/);
  // The cloud in front of the ground is another one near the edge of the disc.
  assert.ok(6371 * climb(0) > 270 && 6371 * climb(1) < 6.1);
  // Every cloud asks for the clear sky over Europe at its own place, and brings
  // derivatives taken outside any condition.
  const [cloudShare, cloudAt] = ['cloudShare\\(vec3 q', 'cloudAt\\(float share, vec3 q'].map(head => code.match(RegExp('float ' + head + '[^]*?\\n {6}\\}'))[0]);
  assert.match(cloudShare, /dot\(q, uCloudGap\.xyz\)/);
  assert.match(code, /share = cloudShare\(roof\), cl = cloudAt\(share, roof, roofX, roofY\);\s+float shade = risen > 0\. \? cloudAt\(cloudShare\(eave\), eave, eaveX, eaveY\)/);
  assert.doesNotMatch(cloudAt, /dFd/);
  assert.equal(code.split('uCloudGap.xyz').length, 2);
  assert.equal(code.split('textureGrad(uClouds').length, 2);
  // Without a cloud map, or in the middle of the gap, nothing is read.
  assert.match(cloudShare, /return uHasClouds \* CLOUD_ALBEDO \* \(1\. - /);
  assert.match(cloudAt, /\{\s+if \(share <= 0\.\) return 0\.;\s+return share \* textureGrad/);
  assert.doesNotMatch(code, /texture2D\(uClouds/);
  // One reflectance of the ground, at most 1, in every term. Even white ground
  // below a cloud then returns no more light than it receives.
  assert.match(code, /surf = min\(surf, vec3\(1\.\)\);\s+vec3 ground = \(surf \+/);
  const mix = code.match(/vec3 col = (.*)\n\s+\+ cl \* white/)[1];
  const up = Function('ground', 'town', 'sky', 'cl', 'surf', 'return ' + mix);
  assert.ok(Math.abs(up(.5, 0, 1, .98, .5) - .5 * .02 / .51) < 1e-12, 'ground and cloud exchange sunlight');
  // The light of a lamp only passes the cloud, over snow as well as over soil.
  for (const surf of [0, .3, 1]) assert.ok(Math.abs(up(0, 1, 1, .98, surf) - .02) < 1e-12);
  assert.match(code, /town = mix\(vec3\(1\., \.38, \.1\)[^;]*\* lamps \* 1\.75;/);
  // The flank of a cloud bank is read one step along the sphere towards the Sun,
  // so a step from beside the pole ends on the other side of it.
  // Both readings share the clear sky of the first, so its edge is no flank.
  const flank = code.match(/cloudAt\(share, normalize\(roof \+ (\.\d+) \* sl\), roofX, roofY\)/);
  const start = vec(0, 1, .001).normalize(), sun = vec(0, .1, -1).normalize();
  assert.ok(start.clone().addScaledVector(sun, +flank[1]).normalize().z < 0);
  assert.match(await readFile(new URL('../src/stage-scale-giants.js', import.meta.url), 'utf8'), /col \* sky \* \(1\. - cl\) \* \(1\. - cl\) \/ \(1\. - cl \* col\)/);
  // No jump of the mip level at the date line or a pole.
  assert.doesNotMatch(code, /dFd[xy]\(vUv\)/);
  assert.equal(+defines.WAVES, +waveVariance(EARTH_WIND).toFixed(6));
});

test('both scenes light Earth and the Moon alike, and the Moon stays the darker one', async t => {
  const { load, get } = await setup(t);
  const gaia = await createEarthGaiaScene({ lean: true, load });
  t.after(() => gaia.dispose());
  const [globe, moon] = ['Globe', 'Moon'].map(name => gaia.scene.getObjectByName(name).material);
  const [near, lunar] = ['Approach Earth', 'Approach Moon'].map(name => get(name).material);
  assert.equal(globe.uniforms.lighting.value.x, EARTH_SUNLIGHT);
  assert.equal(+near.defines.SUNLIGHT, EARTH_SUNLIGHT);
  assert.equal(moon.sunPower, MOON_SUNLIGHT);
  assert.ok(moon.earthshine > 0 && moon.earthshine <= MOON_EARTHSHINE);
  assert.ok(lunar.fragmentShader.includes(`light = ${MOON_SUNLIGHT} * disc`));
  assert.ok(lunar.fragmentShader.includes(`* ${MOON_EARTHSHINE} * (.22 + .78 * earthLit)`));
  // Seen from the stop of the Moon, about 3.9 radii away, the exposure is that of the Moon. At Earth it stays that of Earth.
  assert.ok(Math.abs(MOON_EXPOSURE * MOON_SUNLIGHT - 1) < .01);
  assert.ok(lunar.vertexShader.includes(`mix(${MOON_EXPOSURE}, 1., smoothstep(4., 7., away))`));
  assert.match(lunar.fragmentShader, /\(light \+ fill\) \* vExposure/);
  assert.match(lunar.fragmentShader, /slope = 0\.01266 \* grad/);
  // The colour map averages .48 in linear light. The NASA fact sheet gives the Moon a geometric albedo of .12.
  assert.ok(Math.abs(MOON_SUNLIGHT * .482 / EARTH_SUNLIGHT - .12) < .005);
});

test('both scenes of Earth use the same wind over the sea', async t => {
  const { load } = await setup(t);
  const gaia = await createEarthGaiaScene({ lean: true, load });
  t.after(() => gaia.dispose());
  const globe = gaia.scene.children.find(o => o.frame && o.isMesh);
  assert.equal(globe.wind, EARTH_WIND);
  const engine = globe.material.fragmentShader.match(/variance=(\.\d+)\+(\.\d+)\*speed/);
  assert.ok(engine, 'the engine states its wave variance');
  assert.ok(Math.abs(+engine[1] + engine[2] * EARTH_WIND - waveVariance(EARTH_WIND)) < 1e-12);
});

test('A size comparison credits only the maps and photographs on screen', async t => {
  let arrives = () => false;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(URL, 'createObjectURL', () => 'blob:1');
  t.mock.method(URL, 'revokeObjectURL', () => {});
  t.mock.method(globalThis, 'fetch', async path => ({ ok: arrives(path), blob: async () => new Blob() }));
  t.mock.method(T.TextureLoader.prototype, 'load', (path, done) => done(new T.Texture({ width: 4, height: 2 })));
  const show = async (id, rule, inspect) => {
    arrives = rule;
    const tracked = [], stage = buildScaleGiantsStage(true, o => { tracked.push(o); return o; });
    stage.configure({ initialGiantId: id });
    await settled();
    const camera = new T.PerspectiveCamera(50, 1, .1, 100);
    camera.position.z = 24;
    camera.updateMatrixWorld();
    const scene = new T.Scene().add(stage.group);
    scene.updateMatrixWorld(); // The renderer does this before every picture.
    const { subject, credit, slug } = captionOf(scene, camera);
    assert.match(subject, /, size comparison$/);
    assert.equal(slug, 'size-' + id);
    inspect?.(stage);
    // The labels beside the objects and the ruler say the same. The address of the licence stands in the list of sources there.
    const { credit: ruler } = stage.getRulerState(camera, 1280, 1280);
    assert.equal(ruler.includes('CC BY 4.0') ? ruler + ' · ' + CHANGED : ruler, credit);
    const [phone, laptop] = [390, 1280].map(width => stage.projectLabels(camera, width, width).filter(o => o.missing).map(o => o.sub));
    assert.deepEqual(phone, laptop);
    // Up close only the first object is in the picture. It keeps the name.
    camera.fov = 1;
    camera.updateProjectionMatrix();
    const near = captionOf(scene, camera);
    assert.deepEqual([near.subject, near.slug], [subject, slug]);
    stage.dispose();
    for (const o of tracked) o.dispose?.();
    return { credit, gaps: laptop, near: near.credit };
  };
  for (const id of ['jupiter', 'hatp67b']) {
    // Clouds alone have no daylight to lie on.
    const [none, clouds, all] = [await show(id, () => false), await show(id, path => path.includes('earth-clouds')), await show(id, () => true)];
    assert.deepEqual([none.gaps, clouds.gaps, all.gaps], [['Illustration', 'Illustration'], ['Illustration', 'Illustration'], []]);
    assert.match(none.credit, /Illustrated: Jupiter, Earth$/);
    assert.doesNotMatch(none.credit, /NASA/);
    assert.equal(clouds.credit, none.credit);
    assert.match(all.credit, /Simon.*NASA Earth Observatory · NASA VIIRS Atmosphere SIPS, clouds mainly of 20 March 2026 · Reconstructed: Jupiter · Unmapped parts filled in: clouds at the poles of Earth · Illustrated: limb haze, auroras · Changed for this view\. CC BY 4\.0: https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/$/);
    const ground = await show(id, path => !path.includes('earth-clouds'));
    assert.equal(ground.credit, all.credit.replace(/ · NASA VIIRS.*?2026/, '').replace(/ · Unmapped.*?poles of Earth/, ''));
    assert.deepEqual(ground.gaps, [], 'the Earth without its clouds is still a map');
    assert.doesNotMatch(all.near, /Earth/);
    assert.equal(all.near.includes('Simon'), id === 'jupiter');
  }
  // The Earth is a reference in several comparisons, beside the Sun as a small globe in a ring. Each one asks for its maps.
  const beside = SCALE_GIANTS_LIST.filter(o => o.refs?.some(ref => ref.sub === '12,756 km')).map(o => o.id);
  assert.deepEqual(beside, ['jupiter', 'hatp67b', 'sun']);
  for (const id of beside) assert.match((await show(id, () => true)).credit, /NASA Earth Observatory · NASA VIIRS/, id);
  const without = await show('tarantula', () => false), complete = await show('tarantula', () => true);
  assert.deepEqual([without, complete.gaps], [{ credit: '', gaps: ['Not loaded', 'Not loaded'], near: '' }, []]);
  assert.match(complete.credit, /ESA\/Webb.*Spitzer/);
  assert.match(complete.near, /ESA\/Webb/);
  assert.doesNotMatch(complete.near, /Spitzer/, 'Orion is outside the picture');
  // Without the map of Planck there is no shell. A plain one would be invented.
  const shell = there => stage => {
    let mesh;
    stage.group.traverse(o => { if (o.material?.name === 'Giants last scattering surface') mesh = o; });
    assert.equal(mesh.visible, there);
  };
  const [dark, sky] = [await show('hercrb', () => false, shell(false)), await show('hercrb', () => true, shell(true))];
  assert.doesNotMatch(dark.credit, /Planck/);
  assert.match(sky.credit, /ESA\/Planck Collaboration/);
  assert.deepEqual([dark.gaps, sky.gaps], [['Not loaded'], []]);
});

test('Europe faces the incoming camera and the Moon keeps its distance and opacity across the cut', async t => {
  const { solar, load, camera, get } = await setup(t);
  const gaia = await createEarthGaiaScene({ lean: true, load });
  t.after(() => gaia.dispose());
  const earth = get('Approach Earth'), lunar = get('Approach Moon');
  const lat = T.MathUtils.degToRad(50.5), lon = T.MathUtils.degToRad(11.5);
  const europe = vec(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  for (const seconds of [25, 27, 28.8, 30, 31]) {
    solar.update(seconds / 31, seconds, { camera, paused: true, journey: 'homeward' });
    assert.ok(lunar.visible && lunar.parent.visible);
    assert.equal(lunar.material.uniforms.uAlpha.value, 1);
    const eye = camera.position.clone().sub(EARTH_DOT_POS).normalize();
    assert.ok(eye.dot(europe.clone().applyQuaternion(earth.quaternion)) > .94);
  }
  const offset = lunar.getWorldPosition(vec()).sub(EARTH_DOT_POS).divideScalar(earth.getWorldScale(vec()).x);
  gaia.update(0, 44, { camera, paused: true, journey: 'outward' });
  const moon = gaia.scene.getObjectByName('Moon');
  assert.ok(moon.visible);
  close(offset.applyQuaternion(gaia.frame), moon.position);
  camera.position.copy(moon.position);
  const info = gaia.update(0, 44, { camera, free: true, paused: true });
  assert.ok(Math.abs(info.distToEarthKm - 384_400) < 1e-6);
});

test('a model or map that stalls is reported as unavailable until it arrives late', async t => {
  let clock = 1000;
  const pass = ms => { clock += ms; t.mock.timers.tick(ms); };
  const maps = [], craft = [];
  const { solar } = await setup(t, true, path => /titania|ceres/.test(path)
    ? new Promise(resolve => maps.push(resolve)) : Promise.resolve(new T.Texture()),
  { models: { release() {}, load: url => new Promise((done, fail) => craft.push({ url, done, fail })) } });
  // The scene itself is built with the real clock.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(performance, 'now', () => clock);

  void solar.prepareBodyView('jwst');
  await settle();
  assert.equal(solar.getImageState('jwst'), 'loading');
  pass(19999);
  assert.equal(solar.getImageState('jwst'), 'loading');
  pass(1);
  assert.equal(solar.getImageState('jwst'), 'stalled');
  craft.find(item => /jwst|webb/i.test(item.url)).done({ scene: box() });
  await settle();
  assert.equal(solar.getImageState('jwst'), 'ready');

  // A real failure after the limit replaces the text as well.
  void solar.prepareBodyView('juno');
  await settle();
  pass(20000);
  assert.equal(solar.getImageState('juno'), 'stalled');
  t.mock.method(console, 'warn', () => {});
  const juno = () => craft.filter(item => /juno/i.test(item.url));
  juno()[0].fail(new Error('404'));
  await settle();
  pass(2500);
  await settle();
  assert.equal(juno().length, 2, 'one automatic retry');
  juno()[1].fail(new Error('404'));
  await settle();
  assert.equal(solar.getImageState('juno'), 'failed');

  void solar.prepareBodyView('titania');
  void solar.prepareBodyView('ceres');
  await settle();
  assert.ok(maps.length > 0);
  const states = () => ['titania', 'ceres'].map(key => solar.getImageState(key));
  assert.deepEqual(states(), ['loading', 'loading']);
  pass(20000);
  assert.deepEqual(states(), ['stalled', 'stalled']);
  while (maps.length) { maps.shift()(new T.Texture()); await settle(); }
  assert.deepEqual(states(), ['ready', 'ready']);
});
