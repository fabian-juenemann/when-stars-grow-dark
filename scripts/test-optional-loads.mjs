// Every load the page can do without: it ends after a while, something stands in, a new visit asks again and the text
// on screen follows. The maps, the nebulae, the Planck map, the corona and the spacecraft have tests of their own.
// Run with node --test scripts/test-optional-loads.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { attempt } from '../src/optional-asset.js';
import { packetFile, packetOf } from '../src/curve-packets.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { buildEuropeOverlay } = await import('../src/esa-tribute.js');
const { buildScaleGiantsStage } = await import('../src/stage-scale-giants.js');
const { createStarSets } = await import('../src/star-sets.js');
const { studyCatalogue } = await import('../src/gaia-stars.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const read = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
function section(source, first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + first.length);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}
const turn = async (n = 6) => { while (n--) await new Promise(setImmediate); };
const later = async (t, ms) => { t.mock.timers.tick(ms); await turn(); };
// Requests that answer when the test says so and end with their signal, as fetch does.
function network(t) {
  const asked = [];
  t.mock.method(globalThis, 'fetch', (url, { signal } = {}) => {
    const reply = Promise.withResolvers();
    signal?.addEventListener('abort', () => reply.reject(signal.reason), { once: true });
    asked.push({ url, signal, ...reply });
    return reply.promise;
  });
  return asked;
}
const json = value => ({ ok: true, json: async () => value, arrayBuffer: async () => value });

test('A table without an answer gives its stand-in after a while', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked = network(t), main = read('main.js');
  const loadJson = Function('attempt', 'SITE', section(main, 'const BIG', '\n// Resolves once') + 'return loadJson;')(attempt, { dataRoot: 'd/' });
  const got = [];
  void loadJson('a.json', 'none').then(value => got.push(value));
  await later(t, 29999);
  assert.deepEqual([asked[0].url, got], ['d/a.json', []]);
  await later(t, 1);
  assert.deepEqual([asked[0].signal.aborted, got], [true, ['none']]);
  const good = loadJson('b.json', 'none'), bad = loadJson('c.json', 'none');
  asked[1].resolve(json({ here: 1 }));
  asked[2].resolve({ ok: false });
  assert.deepEqual(await Promise.all([good, bad]), [{ here: 1 }, 'none']);
  assert.equal(main.match(/, null, BIG[,)]/g).length, 1, 'the large table gets more time');
});

test('The curves of the study say why the chart is empty, and each visit asks again', async t => {
  const main = read('main.js'), hud = read('hud.js'), asked = [], drawn = [], kept = [];
  const loadJson = path => { const reply = Promise.withResolvers(); asked.push({ path, ...reply }); return reply.promise; };
  const study = Function('loadJson', 'hud', 'engine', 'formatZtfOverlay', 'hydrateStarLc', 'packetOf', 'packetFile', `const manifest = { ztfLightcurvesFile: 'ztf_showcase_lc.json' }, ztfOverlays = {}, lightcurves = {};
    ${section(main, '  const curveLoads = new Map();', '  if (showcaseLc')}
    ${section(main, '  function ensureLightcurve(', '  const resumeVoice')}
    return { ensureLightcurve, ensureZtfLightcurves, ztfOverlays, failed: () => curveFailed };`)(
    loadJson, { refreshActiveCaseLc: () => drawn.push(study.failed()) }, null, v => v, (id, curve) => kept.push([id, curve]), packetOf, packetFile);
  const el = { lcCaption: {} }, star = { source_id: 7, hasZtfOverlay: true };
  const caption = Function('el', 'curvesFailed', 'ztfOverlays', `let caseRateNote = '', ztfOverlayOn = true, lcZoomed = false;
    ${section(hud, '  function updateLcCaption(', "  el.btnLcZtf?.addEventListener('click'")} return updateLcCaption;`)(el, study.failed, study.ztfOverlays);
  const text = real => { caption(star, real); return el.lcCaption.textContent; };

  const near = '1000000000000000001', same = '1000000000000000062', other = '1000000000000000002';
  const first = study.ensureLightcurve(near);
  assert.equal(asked[0].path, packetFile(packetOf(near)));
  assert.match(text(null), /^Sketch only\. .* still loading\.$/);
  asked[0].resolve(null);
  assert.equal(await first, false);
  assert.equal(drawn[0], true, 'the card hears of it');
  assert.match(text(null), /could not be loaded\. Each visit to a star asks for them again\.$/);
  const second = study.ensureLightcurve(near);
  assert.equal(asked.length, 2);
  assert.match(text(null), /^Sketch only\. .* still loading\.$/);
  asked[1].resolve({ stars: { [near]: 'curve' } });
  assert.deepEqual([await second, study.failed(), kept.at(-1)], [true, false, [near, 'curve']]);
  // A neighbour in the same packet needs no request, a place without a Gaia number neither.
  assert.deepEqual([await study.ensureLightcurve(same), await study.ensureLightcurve('SGR_A'), await study.ensureLightcurve(null), asked.length], [true, true, true, 2]);
  // The late failure of a star that was left says nothing about the open one.
  const left = study.ensureLightcurve(other);
  await study.ensureLightcurve(near);
  asked[2].resolve(null);
  assert.deepEqual([await left, study.failed()], [false, false]);
  asked.length = 2;

  // Without the ground measurements the caption does not explain their colours.
  const real = { t_day: [1] }, ground = study.ensureZtfLightcurves();
  assert.match(text(real), /ZTF measurements are not here yet\.$/);
  asked[2].resolve(null);
  await ground;
  const again = study.ensureZtfLightcurves();
  assert.equal(asked.length, 4, 'a failed table is asked for again');
  asked[3].resolve({ stars: { 7: { points: [] } } });
  await again;
  assert.match(text(real), /Green\/coral = ZTF \(to 2025\)\.$/);
  await study.ensureZtfLightcurves();
  assert.equal(asked.length, 4);
});

test('Without the file of the checked stars no invented stars stand in, and the next visit asks again', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked = network(t), source = read('scene-cosmic.js'), shown = [], told = [], packed = readFileSync(new URL('../data/study-stars.bin', import.meta.url));
  const file = { ok: true, arrayBuffer: async () => packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length) };
  // The start, the switch and the maps as the scene joins them, with its own words for both sides.
  const make = () => Function('T', 'createStarSets', 'studyCatalogue', 'shown', 'told', `const closing = new AbortController(), walkableEntries = [{ isShowcase: true }], SOLAR_X = .53, SOLAR_Y = .0013, SOLAR_Z = 0;
    let catalog = null;
    const applyCatalog = cat => { catalog = cat; shown.push([cat.mode, cat.count, cat.pickableIndices.length]); }, scene = new T.Scene(), SITE = { assetRoot: 'd/assets/' }, lean = false, reducedMotion = () => true, invalidate = null;
    let onStarSets = () => told.push([starSets.choice, starSets.status, catalog?.mode]);
    ${section(source, '  const starSets = createStarSets(', '  let onStarSets = null;')}
    ${section(source, '  async function tryLoadRealCatalog(', '  const _proj = ')}
    return { starSets, load: () => tryLoadRealCatalog(true), none: () => tryLoadRealCatalog(false), close: () => closing.abort(), ${section(source, '    retryCatalog: ', '\n    prefetchNebulae')} };`)(
    T, createStarSets, studyCatalogue, shown, told);
  const stars = make();
  let done = 'waiting';
  void stars.load().then(real => { done = real; });
  await later(t, 29999);
  assert.deepEqual([done, shown, asked.map(o => o.url)], ['waiting', [], ['d/data/study-stars.bin']]);
  await later(t, 1);
  assert.deepEqual([done, shown, asked[0].signal.aborted], [false, [['preview', 0, 1]], true]);
  // The switch and two visits share one request, and all of them hear the same answer.
  stars.starSets.choose('study');
  const visits = [stars.retryCatalog(), stars.retryCatalog()];
  await turn();
  assert.equal(asked.length, 2);
  asked[1].resolve({ ok: false });
  assert.deepEqual([await Promise.all(visits), shown.length, stars.starSets.status], [[false, false], 1, 'failed']);
  // "Try again" in the switch brings the stars to the film and the Star Map as well, and the panel hears of it when they are there.
  told.length = 0;
  stars.starSets.choose('study');
  await turn();
  asked[2].resolve(file);
  await turn();
  assert.deepEqual(shown, [['preview', 0, 1], ['measured', 41275, 1]]);
  assert.deepEqual([told.at(-1), stars.starSets.count], [['study', 'ready', 'measured'], 46337]);
  assert.equal(await stars.retryCatalog(), true);
  assert.equal(asked.length, 3, 'nothing is missing any more');
  assert.equal(await make().none(), false);
  // A map of the stars that brings them later also repairs the panel, which still says that they could not be loaded.
  const late = make();
  late.starSets.choose('study'); await turn(); asked[3].resolve({ ok: false }); await turn();
  const visit = late.retryCatalog();
  await turn(); told.length = 0; asked[4].resolve(file);
  assert.deepEqual([await visit, told], [true, [['study', 'ready', 'measured']]]);
  // A scene that closes meanwhile ends its download, builds nothing and tells nobody.
  const closed = make(), last = closed.load(), before = shown.length;
  await turn(); told.length = 0; closed.close();
  assert.deepEqual([await last, shown.length, told, asked.at(-1).signal.aborted], [false, before, [], true]);

  const badge = { classList: { toggle(name, on) { this[name] = on; } } };
  const say = Function('el', 'manifest', section(read('hud.js'), '  function showDataState(', '  showDataState(false);') + 'return showDataState;')({ dataBadge: badge }, { hasReleaseCatalog: true, version: 'v2.0.0' });
  say(true);
  assert.deepEqual([badge.textContent, badge.classList['is-release']], ['STARS NOT LOADED', false]);
  say(false);
  assert.deepEqual([badge.textContent, badge.classList['is-release']], ['PUBLIC · v2.0.0', true]);
  const engine = read('engine.js');
  assert.match(engine, /hud\.showDataState\?\.\(cosmic\.catalog\?\.mode === 'preview'\)/);
  // The badge and the switch hear of every change from the start on, not only after the first choice.
  assert.match(engine, /const starSetsListeners=\[\],[^;]+;\s+cosmic\.onStarSets=tellStarSets;/);
  assert.match(engine, /function tellStarSets\(\)\{[^}]*hud\.showDataState\?\.\(cosmic\.catalog\?\.mode==='preview'\);/);
  assert.match(engine, /applyMapFilter\(mapFilter\);\s+askForStars\(\);/);
  assert.match(engine, /if\(which==='discover'\|\|which==='study'\)askForStars\(\)/);
});

// A clock for the scenes: the time limits of an image read performance.now(), the pauses use timers.
function clock(t) {
  let now = 1000;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  return async ms => { now += ms; await later(t, ms); };
}
// Never hand a whole scene to assert.equal(). A failure would print the graph and take gigabytes of memory.
async function built(t, pass, options) {
  let scene = null;
  void createEarthGaiaScene({ lean: true, ...options }).then(s => { scene = s; });
  for (let i = 0; i < 40 && !scene; i++) await pass(12);
  assert.ok(scene !== null, 'the scene waits for an image');
  t.after(() => scene.dispose());
  return scene;
}

test('Without a network Earth asks twice for each file, after that only a visitor asks, and Gaia needs no file', async t => {
  const asked = [], pass = clock(t);
  t.mock.method(globalThis, 'fetch', async url => { asked.push(String(url)); throw Error('offline'); });
  const s = await built(t, pass, { load: async url => { asked.push(url); throw Error('offline'); } });
  const spin = s.gaiaGroup.getObjectByName('Gaia spin frame');
  assert.deepEqual(spin.children.map(({ name }) => name).sort(), ['Gaia lines of sight', 'Gaia spacecraft']);
  await pass(3000);
  // Earth and its surface have a second file each, so they need two requests for one try.
  const sent = name => asked.filter(url => url.includes(name)).length;
  const count = () => Object.fromEntries(['esa-borders', 'moon.webp', 'moon-height', 'earth-day', 'earth-surface'].map(name => [name, sent(name)]));
  const once = { 'esa-borders': 2, 'moon.webp': 2, 'moon-height': 2, 'earth-day': 4, 'earth-surface': 4 };
  assert.deepEqual(count(), once);
  assert.equal(sent('earth-clouds'), 1);
  // Half an hour of frames sends nothing. Only the search for the clouds goes on, about once a minute.
  const camera = new T.PerspectiveCamera(50, 1.6, .001, 100);
  for (let i = 0; i < 360; i++) { t.mock.timers.tick(5000); s.update(.8, i, { camera, free: true }); await turn(1); }
  await turn();
  const searched = sent('earth-clouds');
  assert.ok(searched > 25 && searched < 35, searched + ' requests for the clouds');
  assert.deepEqual([count(), s.getImageState('gaia'), s.getImageState('earth')], [once, 'ready', 'failed']);
  await s.prepareView('gaia');
  await pass(3000);
  assert.deepEqual([count(), sent('gaia')], [once, 0]);
  void s.prepareView('earth');
  await turn();
  await pass(3000);
  assert.deepEqual(count(), Object.fromEntries(Object.entries(once).map(([name, n]) => [name, 2 * n])));
  assert.equal(sent('earth-clouds'), searched + 1, 'a visit does not wait for the search');
});

test('The borders of the ESA states come late or after a new visit', async t => {
  const pass = clock(t), asked = network(t), pen = new Proxy({}, { get: () => () => {}, set: () => true });
  const past = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => { if (past === undefined) delete globalThis.document; else globalThis.document = past; });
  const europe = buildEuropeOverlay(), patch = europe.group.getObjectByName('ESA Europe Borders Patch');
  t.after(() => europe.dispose());
  europe.set(1, 0);
  void europe.borders.ask();
  assert.deepEqual([europe.group.visible, patch.visible], [true, false], 'the beacons stand in');
  await pass(20000);
  assert.equal(europe.borders.state, 'stalled');
  const visit = europe.borders.ask();
  assert.deepEqual(asked.map(o => o.signal.aborted), [true, false]);
  asked[1].resolve(json({ DE: [[6, 47, 15, 47, 15, 55]] }));
  await visit;
  assert.ok(patch.visible && !!patch.material.map);
  void europe.borders.ask();
  assert.equal(asked.length, 2);
  // A view that closes ends the request that is still open.
  const closed = buildEuropeOverlay();
  void closed.borders.ask();
  assert.deepEqual([asked.length, asked[2].signal.aborted], [3, false]);
  closed.dispose();
  assert.equal(asked[2].signal.aborted, true);
});

test('A label of the size comparison says Illustration until the image is there, and a new choice asks again', async t => {
  const pass = clock(t), asked = network(t), kept = [];
  t.mock.method(URL, 'createObjectURL', () => 'blob:1');
  t.mock.method(URL, 'revokeObjectURL', () => {});
  let last = null;
  t.mock.method(T.TextureLoader.prototype, 'load', (url, ready) => ready(last = new T.Texture()));
  const image = { ok: true, blob: async () => new Blob() };
  const stage = buildScaleGiantsStage(true, item => { kept.push(item); return item; });
  t.after(() => { stage.dispose?.(); for (const item of kept) item.dispose?.(); });
  const camera = new T.PerspectiveCamera(60, 1.6, .01, 1000);
  camera.position.z = 24;
  camera.updateMatrixWorld();
  const of = name => asked.filter(o => o.url.endsWith(name)), visit = () => { stage.setFocus('rigel'); stage.setFocus('jupiter'); };
  const jupiter = () => of('jupiter-opal-2k.webp'), word = () => stage.projectLabels(camera, 1280, 800).find(label => label.id === 'giant_hero_jupiter')?.sub;
  visit();
  assert.deepEqual([jupiter().length, word()], [1, 'Illustration']);
  visit();
  assert.equal(jupiter().length, 1, 'the request on its way is enough');
  await pass(20000);
  visit();
  assert.deepEqual([jupiter().map(o => o.signal.aborted), word()], [[true, false], 'Illustration']);
  jupiter()[1].resolve(image);
  await turn();
  assert.notEqual(word(), 'Illustration');
  assert.deepEqual([last.wrapS, last.wrapT, last.colorSpace], [T.RepeatWrapping, T.ClampToEdgeWrapping, T.SRGBColorSpace], 'the globe turns past the edge of its map');
  await pass(60000);
  visit();
  assert.equal(jupiter().length, 2);
  // The Earth beside it asks for its small maps by itself, and the return to the same object is a new visit.
  const clouds = () => of('earth-clouds-20260320-256.webp'), back = () => stage.configure({ initialGiantId: 'jupiter' }), before = clouds().length;
  back();
  assert.equal(clouds().length, before);
  clouds().at(-1).reject(Error('offline'));
  await pass(3000);
  assert.equal(clouds().length, before);
  back();
  assert.equal(clouds().length, before + 1);
});

test('A picture keeps its shape when the device lowers its width', async () => {
  const sizes = async (tiny, small, relPath, ...view) => {
    let asked;
    const images = { acquire(url, { width, height }) { asked = [width, height]; return { ready: Promise.resolve({}) }; } };
    const loadTex = Function('images', 'tiny', 'small', `const SITE = { mediaRoot: '' }, singleChannelMaps = new Set(), maxAniso = 8,
      renderer = { capabilities: { maxTextureSize: 8192 } };
      ${section(read('engine.js'), '  async function loadTex(', '\n  }\n')} } return loadTex;`)(images, tiny, small);
    await loadTex(relPath, ...view);
    return asked;
  };
  const condor = ['./assets/giants/condor.webp', false, 1280, { height: 720 }];
  assert.deepEqual(await sizes(false, false, ...condor), [1280, 720]);
  assert.deepEqual(await sizes(true, true, ...condor), [1024, 576]);
  assert.deepEqual(await sizes(false, true, 'space/earth-day.webp', true, 4096), [2048, 1024]);
  assert.deepEqual(await sizes(false, false, './assets/a.webp', true, 512, { height: 64 }), [512, 64]);
});

test('The size comparison borrows Jupiter from the image bank and gives it back', async t => {
  const pass = clock(t), kept = [], asked = [];
  network(t);
  const load = (path, srgb, width, { onLease, signal, ...view }) => {
    const entry = { path, srgb, width, signal, view, map: new T.Texture({ width, height: width / 2 }), given: 0 };
    asked.push(entry);
    return new Promise(resolve => { entry.resolve = () => { onLease({ release: () => { entry.given++; } }); resolve(entry.map); }; });
  };
  const build = lean => {
    const stage = buildScaleGiantsStage(lean, item => { kept.push(item); return item; }, load, 8);
    return Object.assign(stage, { close() { stage.dispose(); for (const item of kept.splice(0).reverse()) item.dispose(); } });
  };
  const jupiter = () => asked.filter(o => o.path.includes('jupiter')), stage = build(false);
  const material = kept.find(o => o.uniforms?.uMap && o.fragmentShader?.includes('uHasMap')).uniforms;
  const visit = async () => { stage.setFocus('rigel'); stage.setFocus('jupiter'); await turn(); };
  await visit();
  // The same path, size and colour space as for a visit in the Solar System. Otherwise the bank would hold a second copy.
  const [first] = jupiter(), solar = read('scene-solar.js');
  assert.deepEqual([first.path, first.srgb, first.width, first.view.globe], ['./assets/planets/jupiter-4k.webp', true, 4096, true]);
  assert.match(solar, /const grid = \(path, srgb, width, options\) => signal =>\s+load\(path, srgb, width, \{ globe: true/);
  assert.match(solar, /grid\(`\$\{pRoot\}\$\{id\}-4k\.webp`, true, 4096, /);
  // A request that says nothing for a while makes room for the next one.
  await pass(20000);
  await visit();
  const again = jupiter()[1];
  assert.deepEqual([first.signal.aborted, again.signal.aborted], [true, false]);
  again.resolve();
  await turn();
  first.resolve();
  await turn();
  const disposed = t.mock.method(again.map, 'dispose');
  assert.deepEqual([again.given, first.given, material.uMap.value === again.map], [0, 1, true], 'the spare one goes back at once');
  await visit();
  assert.equal(jupiter().length, 2);
  stage.close();
  assert.deepEqual([again.given, disposed.mock.callCount()], [1, 0], 'the bank decides when the map goes');
  // A lean device draws 2048 pixels, so it fetches the file of that size. A map that arrives after the end goes back too.
  const small = build(true);
  small.setFocus('jupiter');
  await turn();
  const last = jupiter().at(-1);
  assert.deepEqual([last.path, last.srgb, last.width, last.view.globe], ['./vendor-media/space/jupiter-opal-2k.webp', true, 2048, true]);
  small.close();
  last.resolve();
  await turn();
  assert.equal(last.given, 1);
  assert.match(read('stage-scale-giants.js'), /planck-2k\.webp'[\s\S]{0,140}\{ width: 2048, globe: true, anisotropy: 4, blocks: false \}/);
});

test('The climate file of Proxima b follows the same rule', () => {
  assert.match(read('engine.js'), /setProximaClimateLoader\(\(path, signal\) => twice\(async stop => \{\s+const response = await fetch\(SITE\.assetRoot \+ path, \{ signal: stop \}\);/);
});

test('A scene that failed three times opens again with a deliberate visit', async t => {
  t.mock.method(console, 'error', () => {});
  const engine = read('engine.js'), tries = [];
  for (const [name, first, after, args] of [
    ['ensureSolar', '  function ensureSolar(', '  let ztfPreloaded', 'solar'],
    ['ensureHypotheses', '  function ensureHypotheses(', '  // State machine', 'hypotheses']]) {
    tries.length = 0;
    const scene = Function('get', 'tries', `let solar, hypotheses, solarPromise, hypPromise, solarFails = 0, solarRetryAt = 0, hypFails = 0, hypRetryAt = 0;
      const MAX_SCENE_FAILS = 3, stage = {}, warmAtRest = () => {};
      ${section(engine, first, after).replace(/import\([^)]*\)/, '(tries.push(1), get())')}
      return { ask: ${name}, wait: () => { solarRetryAt = hypRetryAt = 0; } };`)(() => Promise.reject(Error('offline')), tries);
    for (let i = 0; i < 5; i++) { assert.equal(await scene.ask(), null); scene.wait(); }
    assert.equal(tries.length, 3, args);
    await scene.ask(true);
    await scene.ask(true);
    assert.equal(tries.length, 5, args);
    await scene.ask();
    assert.equal(tries.length, 5, 'the film keeps its distance in time');
  }
  for (const call of [/await \(near \? ensureEarthGaia : ensureSolar\)\(true\);\s+if \(!wanted\(\)\) return false;\s+if \(!scene\) \{ showVisit\(which, 'failed'\); return false; \}/,
    /await ensureHypotheses\(!fromFilm\);/, /const approachStage=ensureHypotheses\(true\);/, /if \(visit\) earthGaiaFails = earthGaiaRetryAt = 0;/]) assert.match(engine, call);
});
