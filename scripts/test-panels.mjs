// Run node --test scripts/test-panels.mjs offline.
// Every info panel reads in the same order and names its evidence once.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { PerspectiveCamera, Texture, TextureLoader } from 'three';
import {
  EVIDENCE_CLASSES, IMAGE_LIMIT, alphaEvidence, caseEvidence, giantEvidence, nebulaEvidence, secondEvidence, solarEvidence
} from '../src/evidence-class.js';
import { bodyLayer, creditOf } from '../src/picture-caption.js';
import { missingNote } from '../src/planet-views.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { ensureSunCorona, setSunCoronaLoader, viewSunCorona } from '../src/sun-corona.js';
import { setSunMapLoader } from '../src/sun-maps.js';
import { isActiveNucleus } from '../src/stellar-surface.js';

const read = file => readFileSync(file.startsWith('data/') ? firstData(file) : new URL('../' + file, import.meta.url), 'utf8');
const page = read('index.html');
const hud = read('src/hud.js');
const css = read('panels.css');

async function loadContext() {
  const previous = globalThis.window;
  globalThis.window ??= {};
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (!name.startsWith('/saltkit/')) return next(name, context);
      return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
    }
  });
  try {
    const { ALPHA_CEN_LANDMARK: alpha, ESA_CONTEXT: context, alphaCenPlace } = await import('../src/esa-context.js');
    const { SCALE_GIANTS_LIST: giants, buildScaleGiantsStage } = await import('../src/stage-scale-giants.js');
    const { STAGE_LABELS } = await import('../src/pk1895-data.js');
    const { setGlobalStarFilter } = await import('../src/star-assets.js');
    return { alpha, alphaCenPlace, buildScaleGiantsStage, context, giants, setGlobalStarFilter, STAGE_LABELS };
  } finally {
    hooks.deregister();
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
}
const { alpha, alphaCenPlace, buildScaleGiantsStage, context, giants, setGlobalStarFilter, STAGE_LABELS } = await loadContext();
const FILTERS = ['true', 'halpha', 'coronagraph'];
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
// A clock for the time limits. Images that fail on purpose stay out of the log.
function clock(t) {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(console, 'warn', () => {});
  return ms => { now += ms; };
}
const study = JSON.parse(read('data/walkable_1914_public.json')).stars;
const star = id => study.find(row => row.source_id === id);
// The cards of the giants: a marker on the map, or a body of the Solar System.
// Sagittarius A* opens its own view.
const flyKeys = giants.map(giant => giant.flyKey.replace(/^solar:/, '')).filter(key => key !== 'SGR_A');

const panel = (id, next) => {
  const start = page.indexOf(`id="${id}"`);
  assert.ok(start > 0, id);
  return page.slice(start, next ? page.indexOf(next, start) : page.indexOf('</aside>', start));
};
const drawer = panel('caseDrawer');
const solar = panel('solarCard');

function checkEvidence(row, name) {
  assert.ok(row, name + ' has no class of evidence');
  assert.equal(row.label, EVIDENCE_CLASSES[row.kind], name);
  assert.ok(row.text.length >= 25 && row.text.length <= 100, `${name}: ${row.text}`);
  assert.match(row.text, /^[A-Z].*\.$/, name);
}

test('every object has exactly one of the four classes of evidence', () => {
  assert.deepEqual(Object.keys(EVIDENCE_CLASSES), ['measurement', 'reconstruction', 'hypothesis', 'illustration']);
  for (const key of Object.keys(SOLAR_INFO)) checkEvidence(solarEvidence(key, 'ready'), key);
  // A view of its own never borrows the words of another one, and without its map it is only a stand-in.
  for (const [key, ...views] of [['venus', 'ultraviolet', 'radar'], ['jupiter', 'hubble', 'cassini'], ['saturn', 'measured'], ['mars', 'measured'], ['moon', 'measured']]) {
    const lines = [undefined, ...views].map(view => solarEvidence(key, 'ready', 'true', view));
    for (const line of lines) checkEvidence(line, key);
    assert.equal(new Set(lines.map(line => line.text)).size, views.length + 1, key);
    for (const view of views) assert.equal(solarEvidence(key, 'failed', 'true', view).kind, 'illustration');
  }
  for (const giant of giants) checkEvidence(giantEvidence(giant.id, 'ready'), giant.id);
  for (const key of flyKeys) checkEvidence(solarEvidence(key, 'ready'), key);
  for (const mode of ['full', 'ab', ...alpha.worlds.map(world => world.id)]) checkEvidence(alphaEvidence(mode), mode);
  for (const item of context) checkEvidence(item.kind === 'nebula' ? nebulaEvidence('ready') : caseEvidence(item, { giant: giants[0].id, image: 'ready' }), item.id);
  for (const measured of [true, false]) {
    checkEvidence(caseEvidence({ is_artefact: true }, { measured }), 'artefact');
    checkEvidence(caseEvidence({}, { measured }), 'star');
    checkEvidence(caseEvidence(star('6891264374916370304'), { measured }), 'nucleus');
  }
  checkEvidence(caseEvidence({}, { model: 'ring-planet' }), 'model');
  // A stop that nobody has classified stays without a label.
  for (const key of [null, 'unknown', 'CL_UNKNOWN', 'GIANT_POS_unknown', 'constructor']) assert.equal(solarEvidence(key, 'ready'), null);
  assert.equal(giantEvidence('unknown', 'ready'), null);
});

test('no stop claims an image or a model before it has arrived', () => {
  const states = ['loading', 'failed', 'stalled', undefined, 'surprise'];
  const views = [
    ...FILTERS.flatMap(filter => [
      ...Object.keys(SOLAR_INFO).map(key => [key, image => solarEvidence(key, image, filter)]),
      ...giants.map(giant => ['size ' + giant.id, image => giantEvidence(giant.id, image, filter)]),
      ['home', image => caseEvidence({ isHome: true }, { image, filter })]
    ]),
    ['nebula', nebulaEvidence],
    ['size view', image => caseEvidence({ isScaleGiants: true }, { giant: 'condor', image })]
  ];
  const depends = [];
  for (const [name, evidence] of views) {
    const ready = evidence('ready');
    if (evidence('failed') === ready) {
      // Nothing to wait for: the line is the same in every state.
      for (const state of states) assert.equal(evidence(state), ready, name);
      assert.doesNotMatch(ready.text, /spacecraft images|telescope images?\b|Webb|NASA/i, name);
      continue;
    }
    depends.push(name);
    for (const state of states) {
      const { kind, label, text } = evidence(state);
      assert.ok(['illustration', 'waiting', 'missing'].includes(kind), `${name} ${state}: ${kind}`);
      assert.equal(label, { illustration: 'Illustration', waiting: 'Loading', missing: 'Not available' }[kind]);
      if (state === 'stalled') assert.notEqual(kind, 'waiting', name);
      assert.match(text, state === 'failed' ? /could not be loaded/ : state === 'stalled' ? /taking too long to load/ :
        /not arrived yet|until (?:the (?:images have|detailed model has|photograph has)|its measured map has) loaded/, name);
    }
  }
  for (const name of ['sun', 'home', 'size sun', 'mars', 'pluto', 'juno', 'earth', 'nebula', 'LMC', 'SMC', 'M31', 'M33', 'size jupiter', 'size tarantula', 'size condor', 'size view']) {
    assert.ok(depends.includes(name), name);
  }
  // Gaia is drawn in code. Its line is the same whatever an image does.
  assert.ok(!depends.includes('gaia'));
  for (const state of states) {
    assert.equal(solarEvidence('gaia', state), solarEvidence('gaia', 'ready'));
    assert.equal(solarEvidence('gaia', state).kind, 'illustration');
    assert.match(solarEvidence('gaia', state).text, /enlarged\. .*published, others are estimated/);
    // Every other model has a simple shape in its place, and a photograph its outline.
    for (const key of ['bennu', 'juno', 'voyager']) {
      assert.equal(solarEvidence(key, state).kind, 'illustration');
      assert.match(solarEvidence(key, state).text, /A simple shape/);
    }
    for (const id of ['tarantula', 'condor']) assert.match(giantEvidence(id, state).text, /An outline shows its size\.$/);
    for (const key of ['LMC', 'SMC', 'M31', 'M33']) assert.match(solarEvidence(key, state).text, /^A drawn model of the galaxy/);
  }
});

test('a filter that draws its light never carries the label of the NASA images', () => {
  const views = [
    ['sun', filter => solarEvidence('sun', 'ready', filter)],
    ['size sun', filter => giantEvidence('sun', 'ready', filter)],
    ['size view', filter => caseEvidence({ isScaleGiants: true }, { giant: 'sun', image: 'ready', filter })],
    ['home', filter => caseEvidence({ isHome: true }, { image: 'ready', filter })],
    ...['rigel', 'antares', 'betelgeuse', 'vycma', 'stephenson2_18'].map(id => [id, filter => giantEvidence(id, null, filter)]),
    ...['a', 'b', 'proxima'].map(id => [id, filter => caseEvidence({ isAlphaCen: true }, { alpha: id, filter })])
  ];
  for (const [name, evidence] of views) {
    const red = evidence('halpha'), covered = evidence('coronagraph');
    for (const row of [red, covered]) { checkEvidence(row, name); assert.equal(row.kind, 'illustration', name); }
    assert.match(red.text, /^The red light of hydrogen is drawn\./, name);
    assert.match(covered.text, name === 'sun' ? /^The disc is covered\./ : /disc is covered/, name);
    assert.doesNotMatch(covered.text, /NASA/, name);
    assert.doesNotMatch(evidence('true').text, /hydrogen|covered/, name);
  }
  assert.deepEqual([solarEvidence('sun', 'ready', 'true').kind, solarEvidence('sun', 'ready', undefined).kind], ['reconstruction', 'reconstruction']);
  // The covered Sun shows a real eclipse, once its photograph is there. The surface of the Sun does not matter then.
  assert.match(solarEvidence('sun', 'ready', 'coronagraph').text, /eclipse photograph and always faces the viewer/);
  for (const state of ['loading', 'stalled', 'failed']) assert.match(solarEvidence('sun', state, 'coronagraph').text, /smooth glow/, state);
  // Above a pole there is no photograph. Very close or far away the surface of the Sun is back.
  for (const line of [image => solarEvidence('sun', image, 'coronagraph'), image => giantEvidence('sun', image, 'coronagraph')]) {
    for (const image of ['pole', 'open', 'plain']) checkEvidence(line(image), image);
    assert.deepEqual(['pole', 'open', 'plain'].map(image => line(image).kind), ['illustration', 'reconstruction', 'illustration']);
    assert.match(line('pole').text, /No eclipse photograph .* is a model/);
    for (const image of ['open', 'plain']) assert.match(line(image).text, /^The disc is not covered from here\./);
  }
  // The covering disc of any other star goes away close by, too. The line stays true there.
  for (const id of ['rigel', 'vycma']) assert.match(giantEvidence(id, null, 'coronagraph').text, /covered while the whole star is in view\.$/);
  for (const id of ['rigel', 'vycma']) assert.doesNotMatch(giantEvidence(id, null, 'coronagraph').text, /photograph/);
  // The filter changes stars only.
  for (const filter of FILTERS) {
    assert.equal(solarEvidence('mars', 'ready', filter), solarEvidence('mars', 'ready'));
    assert.equal(giantEvidence('jupiter', 'ready', filter), giantEvidence('jupiter', 'ready'));
    assert.equal(giantEvidence('condor', 'ready', filter), giantEvidence('condor', 'ready'));
    for (const world of ['pd', 'pb', 's1', 'pc']) assert.equal(alphaEvidence(world, filter), alphaEvidence(world));
  }
  // Both wide views of Alpha Centauri lose their orbits under a filter, so nothing on the screen is a reconstruction.
  for (const mode of ['full', 'ab', undefined]) {
    assert.deepEqual(FILTERS.map(filter => alphaEvidence(mode, filter).kind), FILTERS.map(filter => filter === 'true' ? 'reconstruction' : 'illustration'), mode);
    const [red, covered] = ['halpha', 'coronagraph'].map(filter => caseEvidence({ isAlphaCen: true }, { alpha: mode, filter }));
    for (const row of [red, covered]) { checkEvidence(row, mode); assert.match(row.text, /Published orbits place the enlarged stars\.$/); }
    assert.match(red.text, /^The red light of hydrogen is drawn\./);
    assert.match(covered.text, /^The faint light around the stars is drawn\./);
  }
  assert.match(read('src/stage-alpha-cen.js'), /const visible = filter === 'true' && !focus\?\.world;/);
  // The credit below the size comparison follows the filter as well, and names no source that is not on screen.
  const credit = (key, real, filter) => creditOf([bodyLayer(key, real, filter)]);
  assert.match(credit('sun', true, 'true'), /SDO/);
  assert.match(credit('sun', true, 'halpha'), /SDO.*Illustrated: hydrogen light/);
  assert.match(credit('sun', true, 'coronagraph'), /C\. Liefke, CC BY 4\.0 · (?!.*SDO)Illustrated/);
  for (const filter of FILTERS) assert.match(credit('sun', false, filter), /^Illustrated: (?!.*(SDO|Liefke))/, filter);
  assert.match(credit('jupiter', true), /Scope|Simon/);
  assert.match(credit('jupiter', false), /^Illustrated: (?!.*(NASA|Simon))/);
});

test('changing the filter updates the line and the text of the open panel', () => {
  const start = hud.indexOf('  // The words on the card follow the picture beside them.'), end = hud.indexOf('  for (const bar of [el.starFilterBar, el.solStarFilter]) {\n    bar?.', start);
  assert.ok(start > 0 && end > start);
  const line = hud.slice(hud.indexOf('  const solarView = '), hud.indexOf('  // The images of a body can arrive'));
  const late = hud.slice(hud.indexOf('  function updateSolarImage('), hud.indexOf('  function setSolarOrbitPaused('));
  let filter = 'true';
  const node = {}, cases = [], state = { true: 'ready', halpha: 'ready', coronagraph: 'ready' };
  const tags = [{}, {}], bars = tags.map(tag => ({ classList: { toggle() {} }, querySelectorAll: () => [], querySelector: () => tag }));
  const el = { solSummary: {}, solHighlight: {}, starFilterBar: bars[0], solStarFilter: bars[1] };
  const { run, arrive, show } = new Function('el', 'getGlobalStarFilter', '$', 'showEvidenceClass', 'syncCaseClass', 'solarEvidence', 'sunImageState', 'sunCoronaSource', 'SOLAR_INFO', 'missingNote', 'showFacts', `
    let activeSolarKey = 'sun', solarImage, solarLacks = '', solarMeasured = false, activeGiantId = null, giantImage = null, currentCase = {};
    const viewSwitch = {}, evidence = { setSolar() {} };
    const callbacks = { missingPart() {
      const filter = getGlobalStarFilter(), image = sunImageState(filter);
      return image === 'ready' || image === 'open' ? '' : filter === 'coronagraph' ? 'photo' : 'map';
    } };
    const resolveSolarInfo = key => ({ ...SOLAR_INFO[key], name: 'Sun' });
    ${line}
    ${late}
    ${hud.slice(start, end)}
    return { run: syncStarFilterUi, arrive: updateSolarImage, show(id) { currentCase = { isScaleGiants: true }; activeGiantId = id; syncStarFilterUi(); } };`)(
    el, () => filter, () => node, (to, info, subject) => { to.shown = [info.kind, subject]; }, () => cases.push(filter), solarEvidence, name => state[name],
    () => ({ ready: 'photo', loading: 'loading', pole: 'pole', open: 'open' })[state.coronagraph] ?? 'missing', SOLAR_INFO, missingNote, () => {});
  run();
  assert.deepEqual(node.shown, ['reconstruction', 'Sun']);
  for (filter of ['halpha', 'coronagraph']) {
    run();
    assert.deepEqual(node.shown, ['illustration', 'Sun']);
  }
  assert.deepEqual(cases, ['true', 'halpha', 'coronagraph']);
  // Without the photograph neither the tag nor the text speaks of one. Both follow when it arrives.
  const photo = () => [/Liefke/.test(tags[1].textContent), /These streamers are real/.test(el.solSummary.textContent)];
  assert.deepEqual(photo(), [true, true]);
  for (const missing of ['loading', 'stalled', 'failed']) {
    state.coronagraph = missing;
    run();
    assert.deepEqual(photo(), [false, false], missing);
    assert.match(tags[1].textContent, /^Model of the corona · /);
    assert.match(el.solSummary.textContent, /smooth glow is a model/);
    assert.match(el.solHighlight.textContent, missing === 'loading' ? /on its way/ : /has not loaded\. Choose Corona again to retry\./);
  }
  state.coronagraph = 'ready';
  arrive('sun', 'ready');
  assert.deepEqual(photo(), [true, true]);
  // Above a pole there is no photograph, and close by the surface is back. Tag, text and class say so.
  for (const [from, kind, tag, text] of [
    ['pole', 'illustration', /^Model of the corona · no eclipse photo/, /Above a pole of the Sun/],
    ['open', 'reconstruction', /^The disc is not covered/, /the disc is not covered/], ['ready', 'illustration', /Liefke/, /are real/]
  ]) {
    state.coronagraph = from;
    arrive('sun', from);
    assert.deepEqual(node.shown, [kind, 'Sun'], from);
    assert.match(tags[1].textContent, tag);
    assert.match(el.solSummary.textContent, text);
  }
  state.coronagraph = 'loading';
  // The same holds for the size comparison. Only the Sun has a photograph there.
  show('sun');
  assert.doesNotMatch(tags[0].textContent, /Liefke/);
  state.coronagraph = 'ready';
  show('sun');
  assert.match(tags[0].textContent, /Liefke/);
  show('rigel');
  assert.doesNotMatch(tags[0].textContent, /Liefke/);
  // The spots of the plain Sun are not called real either.
  [filter, state.true] = ['true', 'failed'];
  run();
  assert.doesNotMatch(el.solSummary.textContent, /are real/);
  arrive('sun', 'ready');
  assert.match(el.solSummary.textContent, /^These dark spots are real/);
  // Choosing Corona again asks for the photograph again.
  assert.match(hud, /if \(b\.dataset\.sfilter === 'coronagraph' && filtersSun\(bar\)\) void ensureSunCorona\(\);/);
  // The view itself can reset the filter. It reports that through the same function.
  assert.match(read('src/engine.js'), /onStarFilterChange\(\(fMode\) => \{\s+hud\.syncStarFilter\?\.\(\);/);
  assert.match(hud, /syncStarFilter: syncStarFilterUi,/);
});

test('the size comparison reports its image and tries again after a failure or a long silence', async t => {
  const pass = clock(t), jobs = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    jobs.push({ url: String(url), signal, answer: resolve });
  }));
  t.mock.method(URL, 'createObjectURL', () => 'blob:1');
  t.mock.method(URL, 'revokeObjectURL', () => {});
  t.mock.method(TextureLoader.prototype, 'load', (url, ready) => ready(new Texture()));
  const owned = [], stage = buildScaleGiantsStage(true, item => { owned.push(item); return item; });
  t.after(() => { stage.dispose(); for (const item of owned.reverse()) item.dispose(); });
  const camera = new PerspectiveCamera(40, 1.6, .1, 100);
  camera.position.z = 12;
  camera.updateMatrixWorld();
  const state = () => stage.getRulerState(camera, 1280, 800).image;
  const asked = name => jobs.filter(job => job.url.includes(name));
  const file = giants.find(giant => giant.id === 'condor').visual.tex;
  stage.setFocus('condor');
  assert.equal(state(), 'loading');
  stage.setFocus('condor');
  assert.equal(asked(file).length, 1);
  pass(IMAGE_LIMIT);
  assert.equal(state(), 'stalled');
  // Choosing the object again gives up the silent request.
  stage.setFocus('condor');
  assert.deepEqual([asked(file).length, asked(file)[0].signal.aborted, state()], [2, true, 'loading']);
  // A failure gets one more chance by itself.
  asked(file)[1].answer({ ok: false, status: 404 });
  await settle();
  assert.equal(state(), 'loading');
  t.mock.timers.tick(2500);
  await settle();
  assert.equal(asked(file).length, 3);
  asked(file)[2].answer({ ok: false, status: 404 });
  await settle();
  assert.equal(state(), 'failed');
  stage.setFocus('condor');
  // An answer during a visit elsewhere is kept for the next one.
  stage.setFocus('rigel');
  assert.equal(state(), null);
  asked(file)[3].answer({ ok: true, blob: async () => new Blob() });
  await settle();
  assert.equal(state(), null);
  stage.setFocus('condor');
  assert.equal(state(), 'ready');
  assert.equal(asked(file).length, 4);
  // Until its image is there, the subject keeps an outline at its place and scale, facing the viewer.
  const part = name => stage.group.getObjectByName(name);
  const [plate, outline] = ['Telescope image', 'Outline of the telescope image'].map(part);
  const { credit: webb, visual } = giants.find(giant => giant.id === 'tarantula');
  assert.deepEqual([plate.visible, outline.visible], [true, false]);
  stage.setFocus('tarantula');
  camera.rotation.y = .3;
  camera.updateMatrixWorld();
  stage.update(0, 1, 1, camera, 800, 1280, 1, {});
  const line = () => stage.getRulerState(camera, 1280, 800).credit;
  assert.deepEqual([plate.visible, outline.visible], [false, true]);
  assert.doesNotMatch(line(), /Webb|Spitzer/);
  assert.ok(outline.quaternion.equals(camera.quaternion));
  outline.geometry.computeBoundingBox();
  const { min, max } = outline.geometry.boundingBox, width = (max.x - min.x) * outline.scale.x;
  assert.equal(width, 2 * giants.find(giant => giant.id === 'tarantula').heroR);
  assert.ok(Math.abs(width / ((max.y - min.y) * outline.scale.y) - visual.aspect) < 1e-12);
  assert.deepEqual([part('Orion image').visible, part('Outline of the Orion image').visible], [false, true]);
  for (const job of [...asked(visual.tex), ...asked('orion')]) job.answer({ ok: true, blob: async () => new Blob() });
  await settle();
  assert.deepEqual([plate.visible, outline.visible], [true, false]);
  assert.ok(line().includes(webb) && line().includes('Spitzer'), line());
  assert.deepEqual([part('Orion image').visible, part('Outline of the Orion image').visible], [true, false]);
  // No other subject shows the outline.
  stage.setFocus('rigel');
  assert.deepEqual([plate.visible, outline.visible], [false, false]);
  // Each filter of the Sun reports and credits its own images. Without the maps it is an illustration.
  const credited = (image, kind) => {
    const report = stage.getRulerState(camera, 1280, 800);
    assert.equal(report.image, image);
    assert.deepEqual([/SDO/, /Liefke/].map(source => source.test(report.credit)), [kind === 'maps', kind === 'photo'], report.credit);
  };
  t.after(() => { setGlobalStarFilter('true'); setSunMapLoader(null); setSunCoronaLoader(null); });
  setSunMapLoader(null);
  setSunCoronaLoader(null);
  stage.setFocus('sun');
  credited('loading');
  setSunMapLoader(async () => new Texture());
  stage.setFocus('sun');
  await settle();
  credited('ready', 'maps');
  setGlobalStarFilter('halpha');
  credited('ready', 'maps');
  setGlobalStarFilter('coronagraph');
  credited('loading');
  setSunCoronaLoader(async () => new Texture());
  await ensureSunCorona();
  credited('ready', 'photo');
  // The credit follows what the view shows from here.
  viewSunCorona(true, .1);
  credited('pole');
  viewSunCorona(false, 1);
  credited('open', 'maps');
  viewSunCorona(true, 1);
  credited('ready', 'photo');
  // The panel follows the report, and never keeps the state of the last object.
  const start = hud.indexOf('function updateGiantsRuler(state) {');
  const body = hud.slice(start, hud.indexOf('if (!state) {', start));
  const calls = [];
  const update = new Function('sync', 'activeGiantId', 'currentCase', 'el', `
    let giantImage = null;
    const syncCaseClass = () => sync(giantImage);
    ${body}}
    return updateGiantsRuler;`)(image => calls.push(image), 'condor', { isScaleGiants: true }, { giantsRuler: {} });
  for (const state of [
    { id: 'tarantula', image: 'ready' }, { id: 'condor', image: 'loading' }, { id: 'condor', image: 'loading' },
    { id: 'condor', image: 'failed' }, { id: 'condor', image: 'ready' }, null
  ]) update(state);
  assert.deepEqual(calls, ['loading', 'failed', 'ready', null]);
  assert.match(hud, /image: currentCase\.isHome \? sunImageState\(getGlobalStarFilter\(\)\) : giantImage,/);
  assert.match(hud, /if \(g\.id !== activeGiantId\) giantImage = null;/);
});

test('cards of planets, spacecraft and nebulae follow their own images', () => {
  const engine = read('src/engine.js');
  const calls = [...engine.matchAll(/hud\.showSolarCard\?\.\(([^;]+)\);/g)].map(match => match[1]);
  for (const call of calls.filter(text => text.includes('orbitsPaused'))) assert.match(call, /image: pictureState\(/);
  assert.equal(calls.filter(text => text.includes('image: pictureState(')).length, 4);
  assert.match(engine, /hud\.updateSolarImage\?\.\(cardKey, pictureState\(cardKey\)\)/);
  assert.match(read('src/scene-solar.js'), /\n    getImageState,/);
  assert.match(read('src/scene-solar.js'), /if \(key === 'sun'\) return sunImageState\(getGlobalStarFilter\(\)\);/);
});

test('a nebula card shows and enlarges only the photograph of its own nebula', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const made = [], lines = [];
  const picture = () => {
    const image = Object.assign(new EventTarget(), { complete: false });
    image.replaceWith = next => { image.gone = next; };
    image.removeAttribute = name => { delete image[name]; };
    return image;
  };
  const document = { createElement: () => { made.push(picture()); return made.at(-1); } };
  const el = { nebImg: Object.assign(picture(), { id: 'nebImg', complete: true }), btnNebZoomImg: { hidden: false, disabled: false } };
  const start = hud.indexOf('  const dropImage = {};'), end = hud.indexOf('  function showImage(', start);
  const line = hud.indexOf('  function showNebulaImage('), last = hud.indexOf('  function showNebulaCard(', line);
  assert.ok(start > 0 && end > start && line > end && last > line);
  const show = new Function('el', 'document', 'IMAGE_LIMIT', 'showEvidenceClass', 'nebulaEvidence', '$', 'const activeNebula = null;' +
    hud.slice(start, end) + hud.slice(line, last) +
    "return Object.assign(src => { showNebulaImage('loading'); freshImage('nebImg', src, src, showNebulaImage); }, { drop: () => dropImage.nebImg() });")(
    el, document, IMAGE_LIMIT, (node, info) => lines.push(info.kind), nebulaEvidence, () => null);
  const button = () => [lines.at(-1), el.btnNebZoomImg.hidden, el.btnNebZoomImg.disabled];
  show('one.webp');
  assert.equal(made[0].src, 'one.webp');
  assert.deepEqual(button(), ['waiting', false, true]);
  made[0].dispatchEvent(new Event('load'));
  assert.deepEqual(button(), ['measurement', false, false]);
  // The next nebula gets an empty frame, and the first one can no longer answer.
  show('two.webp');
  show('three.webp');
  assert.equal(el.nebImg, made[2]);
  assert.equal(made[0].gone, made[1]);
  // The browser joins equal requests, so a silent one ends before the next starts.
  assert.deepEqual([made[1].src, el.nebImg.id, el.nebImg.src], [undefined, 'nebImg', undefined]);
  t.mock.timers.tick(50);
  assert.deepEqual([made[1].src, el.nebImg.src], [undefined, 'three.webp']);
  made[0].dispatchEvent(new Event('load'));
  made[1].dispatchEvent(new Event('load'));
  assert.deepEqual(button(), ['waiting', false, true]);
  t.mock.timers.tick(IMAGE_LIMIT - 50);
  assert.deepEqual(button(), ['missing', true, true]);
  made[1].dispatchEvent(new Event('error'));
  made[2].dispatchEvent(new Event('load'));
  assert.deepEqual(button(), ['measurement', false, false]);
  show('four.webp');
  made[3].dispatchEvent(new Event('error'));
  t.mock.timers.tick(IMAGE_LIMIT);
  assert.deepEqual(button(), ['missing', true, true]);
  // A closed card gives up its request, before it started or while it waits, and never answers. A photograph that is there stays.
  show('five.webp');
  show.drop();
  const answers = lines.length;
  t.mock.timers.tick(IMAGE_LIMIT + 50);
  assert.deepEqual([made[4].src, lines.length], [undefined, answers]);
  show('six.webp');
  t.mock.timers.tick(50);
  assert.equal(made[5].src, 'six.webp');
  show.drop();
  t.mock.timers.tick(IMAGE_LIMIT);
  assert.deepEqual([made[5].src, lines.length], [undefined, answers + 1]);
  show('seven.webp');
  t.mock.timers.tick(50);
  made[6].complete = true;
  show.drop();
  assert.equal(made[6].src, 'seven.webp');
  assert.match(hud, /function hideNebulaCard\(\) \{[^}]*dropImage\.nebImg\?\.\(\);/);
  assert.match(hud, /pngDialog\.addEventListener\('close', \(\) => dropImage\.pngImg\?\.\(\)\);/);
  // The enlarged picture never starts with the last photograph either.
  assert.match(hud.slice(end, line), /freshImage\('pngImg', src, alt\);/);
  assert.equal(hud.match(/(nebImg|pngImg)\.src\s*=/g), null);
  assert.match(css, /\.neb-img-btn:disabled > \* \{ visibility: hidden; \}/);
});

// The real functions of the engine, with a scene that answers when told.
function visitRig(t) {
  t.mock.method(console, 'error', () => {});
  const source = read('src/engine.js');
  const cut = (first, after) => {
    const i = source.indexOf(first), j = source.indexOf(after, i + first.length);
    assert.ok(i > 0 && j > i, first);
    return source.slice(i, j);
  };
  const seen = { visits: [], scenes: [], arrived: [], views: [], warmed: [], modes: [] };
  const answers = [];
  // Its images can stay silent for good, and so can the images of one view.
  const scene = name => () => {
    seen.scenes.push(name);
    return new Promise((resolve, reject) => answers.push({ name, reject, resolve(pictures = new Promise(() => {}), view = () => {}) {
      const prepare = key => { seen.views.push(key); return view(); };
      const part = () => ({ userData: {}, scale: {} });
      resolve({ pictures, prepareBodyView: prepare, prepareView: prepare,
        scene: { getObjectByName: part }, gaiaGroup: part(), departureMars: part(), bodies: [] });
    } }));
  };
  const rig = new Function('seen', 'importScene', `
    const stage = { disposed: false, own() {} }, hud = { showVisit: (key, state) => seen.visits.push(key ? key + ' ' + state : state ?? 'gone') };
    const MAX_SCENE_FAILS = 3, lean = false, small = false, lens = null, maxAniso = 1, SITE = {}, renderer = null;
    const loadSceneImage = null, prepareSceneModel = null;
    let solar = null, solarPromise = null, solarFails = 0, solarRetryAt = 0, mode = 'free', freeStopReqId = 0, freeDomain = 'cosmic';
    let earthGaia = null, earthGaiaPromise = null, earthGaiaFails = 0, earthGaiaRetryAt = 0;
    let isPaused = false, time = 40, warp = null;
    const warmSolar = () => seen.warmed.push('solar'), warmEarth = () => seen.warmed.push('earth'), warmAtRest = () => {}, stopHere = () => seen.visits.push('stop');
    const cancelPassage = () => {};
    const setMode = next => { seen.modes.push(next); mode = next; };
    ${cut('  function ensureSolar(', '  let lcPreloaded')}
    ${cut('  function ensureEarthGaia(', '\n  }\n')} }
    ${cut('  let visitRequest = 0', '  async function goFreeStop(')}
    async function goFreeStop(which) {
      freeStopReqId++;
      if (which !== 'galaxy' && !await readyForVisit(which)) return;
      showVisit(null);
      if (mode !== 'free') setMode('free');
      freeDomain = 'solar';
      seen.arrived.push(which);
    }
    return { goFreeStop, answerVisit, ensureSolar, ensureEarthGaia,
      from(place) { ({ mode, isPaused = false, time = 40, warp = null, freeDomain = 'cosmic' } = place); seen.modes.length = 0; },
      now: () => ({ mode, warp }), change: next => { mode = next; }, frame() { ${cut('    if (visitRequest && ', '\n')} } };`.replace(/import\('\.\/scene-(solar|earth-gaia)\.js'\)/g, "importScene('$1')"))(
    seen, async name => name === 'solar' ? { createSolarScene: scene('solar') } : { createEarthGaiaScene: scene('earth') });
  return { ...rig, seen, answers };
}

test('every Solar System stop answers a failed scene with a message and a retry', async t => {
  // The visit waits for its scene before anything reads it or leaves the present view.
  const source = read('src/engine.js');
  const start = source.indexOf('  async function goFreeStop('), wait = source.indexOf('else if (!isCosmic && !await readyForVisit(which)) return;', start);
  assert.ok(wait > start);
  assert.doesNotMatch(source.slice(start, wait), /freeDomain = |setScene\(|hideSolarCard|clearSolarFocus/);
  const { goFreeStop, answerVisit, ensureSolar, seen, answers } = visitRig(t);
  for (const key of ['mars', 'solar', 'earth', 'gaia']) {
    seen.visits.length = 0;
    // More failures in a row than the automatic attempts allow.
    for (let i = 0; i < 5; i++) {
      i ? void answerVisit(key) : void goFreeStop(key);
      await settle();
      answers.pop().reject(new Error('404'));
      await settle();
    }
    assert.deepEqual(seen.visits.filter(visit => visit !== 'stop'), Array(5).fill([key + ' loading', key + ' failed']).flat());
    assert.deepEqual(seen.arrived, []);
  }
  // Without a visitor the attempts stay limited.
  assert.equal(await ensureSolar(), null);
  void answerVisit('mars');
  await settle();
  answers.pop().resolve();
  await settle();
  assert.deepEqual(seen.arrived, ['mars']);
  assert.equal(seen.visits.at(-1), 'gone');
});

test('silent images hold up neither a destination nor the film', async t => {
  const { goFreeStop, ensureSolar, ensureEarthGaia, seen, answers } = visitRig(t);
  const film = [];
  void ensureSolar().then(() => film.push('solar'));
  void ensureEarthGaia().then(() => film.push('earth'));
  await settle();
  assert.deepEqual([film, seen.warmed], [[], []]);
  for (const { resolve } of answers) resolve();
  await settle();
  // The images of neither scene ever answer. The film goes on and every stop opens all the same.
  assert.deepEqual([film.sort(), seen.warmed.sort()], [['earth', 'solar'], ['earth', 'solar']]);
  for (const key of ['mars', 'sun', 'earth', 'gaia']) await goFreeStop(key);
  assert.deepEqual(seen.arrived, ['mars', 'sun', 'earth', 'gaia']);
  assert.deepEqual(seen.views, seen.arrived);
  assert.deepEqual(seen.scenes, ['solar', 'earth']);
  // The film and a jump on its timeline ask for the scene alone. A jump asks again after failures as well.
  const source = read('src/engine.js');
  assert.match(source, /&& !solar\) await ensureSolar\(true\);/);
  assert.match(source, /&& !earthGaia\) await ensureEarthGaia\(true\);/);
  assert.match(source, /nextTime >= 28 && !solar &&/);
  assert.match(source, /nextTime >= 44 && !earthGaia &&/);
  // Nothing but the automated checks ever waits for the pictures of a scene.
  const code = source.replace(/\/\/.*/g, '');
  assert.equal(code.match(/\bpictures\b/g).length, code.match(/async ensureAllScenes\(\) \{[^}]*\}/)[0].match(/\bpictures\b/g).length);
  for (const file of ['src/main.js', 'src/hud.js', 'src/scene-cosmic.js', 'src/scene-hypotheses.js', 'src/prologue.js', 'src/audio.js']) {
    assert.doesNotMatch(read(file), /\.pictures\b/, file);
  }
});

test('a visitor who stays keeps the view, the panel and the mode the visit began in', async t => {
  const { goFreeStop, answerVisit, from, now, change, frame, seen, answers } = visitRig(t);
  const places = [{ mode: 'case' }, { mode: 'map', warp: { star: 1 } }, { mode: 'film' }, { mode: 'free', freeDomain: 'solar' }];
  for (const place of places) {
    from(place);
    void goFreeStop('mars');
    await settle();
    frame();
    // Nothing changes while the scene is built or its images are on their way.
    assert.deepEqual([now().mode, seen.modes, seen.visits.at(-1)], [place.mode, [], 'mars loading']);
    // A flight to a star would open that star later, so it ends.
    assert.equal(now().warp, null);
    answerVisit(null);
    assert.deepEqual([now().mode, seen.modes, seen.visits.at(-1)], [place.mode, [], 'stay']);
  }
  answers.pop().resolve();
  await settle();
  assert.deepEqual(seen.arrived, []);
  // The mode changes when the destination opens, and not before.
  from({ mode: 'case' });
  await goFreeStop('mars');
  assert.deepEqual([seen.modes, seen.arrived], [['free'], ['mars']]);
  // Only the opening screen has no view to keep.
  from({ mode: 'film', isPaused: true, time: 0 });
  const opening = goFreeStop('mars');
  assert.deepEqual(seen.modes, ['free']);
  await opening;
  // A film that ends opens Explore by itself. Any other change of mode is the visitor's.
  for (const [before, after, arrives] of [['film', 'free', true], ['case', 'free', false], ['map', 'case', false]]) {
    from({ mode: before });
    seen.arrived.length = 0;
    const visit = goFreeStop('earth');
    change(after);
    frame();
    assert.equal(seen.visits.at(-1), arrives ? 'earth loading' : 'gone', before);
    await settle();
    answers.pop()?.resolve(undefined, () => {});
    await visit;
    assert.deepEqual(seen.arrived, arrives ? ['earth'] : [], before);
  }
  // Every later choice in the Star Map ends a visit that is still loading.
  assert.match(read('src/engine.js'), /function warpToCase\([\s\S]{0,420}?if \(!cs\) return;[^;]*?freeStopReqId\+\+;/);
});

test('a visitor who moved on or chose to stay is not pulled away', async t => {
  const { goFreeStop, answerVisit, seen, answers } = visitRig(t);
  const images = [];
  // The first visit ends while its scene is built, the others among its images.
  for (const [i, leave] of [() => goFreeStop('galaxy'), () => answerVisit(null), () => goFreeStop('galaxy')].entries()) {
    void goFreeStop('earth');
    await settle();
    assert.equal(images.length, i ? 1 : 0);
    void leave();
    answers.pop()?.resolve(undefined, () => new Promise(done => images.push(done)));
    images.pop()?.();
    await settle();
    assert.equal(seen.visits.at(-1), i === 1 ? 'stay' : 'gone');
  }
  assert.deepEqual(seen.arrived, ['galaxy', 'galaxy']);
  assert.equal(answerVisit(), false);
});

test('the message about a destination is plain and offers a retry', () => {
  const card = panel('visitCard');
  assert.match(card, /<p id="visitText"><\/p>/);
  assert.match(card, /<button id="btnVisitRetry"[^>]*hidden>Try again<\/button>/);
  const texts = [...hud.match(/const VISIT_TEXT = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): '([^']+)'/g)];
  assert.deepEqual(texts.map(match => match[1]), ['loading', 'failed']);
  for (const [, , text] of texts) assert.doesNotMatch(text, /\b(I|me|my|we|us|our)\b|\u2014/i);
  assert.match(texts[1][2], /could not be opened\. Try again/);
  assert.match(read('src/main.js'), /onAnswerVisit: w => engine\?\.answerVisit\(w\)/);
});

// Just enough of a page to follow the keyboard: a hidden element loses the focus.
function smallPage() {
  const page = { frames: [], held: null };
  const node = (id, parent = null) => {
    const chain = function* (from) { for (let n = from; n; n = n.parent) yield n; };
    const self = {
      id, parent, hidden: false, textContent: '', dataset: {}, act: {},
      get isConnected() { return [...chain(self)].at(-1) === page.body; },
      contains: other => [...chain(other)].includes(self),
      getClientRects: () => self.isConnected && ![...chain(self)].some(n => n.hidden) ? [{}] : [],
      focus() { if (self.getClientRects().length) page.held = self; },
      querySelector: () => page[id + 'Close'],
      addEventListener(type, act) { self.act[type] = act; },
      replaceChildren(...parts) { self.textContent = parts.map(part => part.textContent ?? part).join(''); }
    };
    return page[id] = self;
  };
  node('body');
  page.document = {
    body: page.body, createElement: () => ({}),
    get activeElement() { return page.held?.getClientRects().length ? page.held : page.body; }
  };
  page.nextFrame = () => { for (const run of page.frames.splice(0)) run(); };
  return Object.assign(page, { node });
}

test('one persistent line tells a screen reader what changes in a panel', () => {
  const app = page.slice(page.indexOf('<main id="app"'));
  assert.equal(app.match(/<div id="panelStatus" class="sr-only" role="status" aria-live="polite" aria-atomic="true"><\/div>/g).length, 1);
  assert.match(css, /\.sr-only \{[^}]*width: 1px[^}]*clip-path: inset\(50%\)/);
  // It stands outside the panels, because a hidden panel is silent. Inside them
  // only the caption of the sound and the task about faint stars speak themselves.
  const speaks = [drawer, solar, panel('nebulaCard'), panel('visitCard')].flatMap(html => html.match(/<[^>]*(?:role="status"|aria-live)[^>]*>/g) ?? []);
  assert.deepEqual(speaks.map(tag => tag.match(/id="(\w+)"/)[1]), ['listenCaption', 'faintestDetail']);
  const small = smallPage(), card = small.node('card', small.body), line = small.node('line', card), second = small.node('second', card);
  const status = small.node('panelStatus', small.body), spoken = [];
  Object.defineProperty(status, 'textContent', { get: () => spoken.at(-1), set: text => { if (text !== (spoken.at(-1) ?? '')) spoken.push(text); } });
  const start = hud.indexOf('  const say = text =>');
  const show = new Function('$', 'document', hud.slice(start, hud.indexOf('  function showFacts(', start)) + 'return showEvidenceClass;')(id => small[id], small.document);
  const mars = image => show(line, solarEvidence('mars', image), 'Mars');
  // The visitor reads the first line in the panel that has just opened.
  assert.equal(mars('loading'), '');
  assert.equal(mars('loading'), '');
  assert.deepEqual(spoken, []);
  assert.equal(mars('stalled'), 'Illustration. ' + solarEvidence('mars', 'stalled').text, 'a longer message can take the class along');
  mars('ready');
  mars('ready');
  assert.deepEqual(spoken, [
    'Mars. Illustration. ' + solarEvidence('mars', 'stalled').text, 'Mars. Reconstruction. ' + solarEvidence('mars', 'ready').text
  ]);
  // Another object starts silent, a filter speaks, and a hidden panel or a second line does not.
  show(line, solarEvidence('sun', 'ready', 'true'), 'Sun');
  assert.equal(spoken.at(-1), '');
  show(line, solarEvidence('sun', 'ready', 'halpha'), 'Sun');
  assert.match(spoken.at(-1), /^Sun\. Illustration\. The red light/);
  const count = spoken.length;
  show(second, secondEvidence({ id: 'SGR_A' }, { centre: 'orbits' }));
  card.hidden = true;
  show(line, solarEvidence('sun', 'ready', 'true'), 'Sun');
  assert.equal(spoken.length, count);
  // Every panel names its object, and every other message uses the same line.
  assert.equal(hud.match(/showEvidenceClass\(\$\('(neb|sol)Class'\), [^;]*?\?\.(publicId|name)\);/g).length, 2);
  assert.match(hud, /showEvidenceClass\(el\.caseClassLine, [\s\S]{0,500}?\}\), el\.caseName\.textContent\);/);
  assert.equal(hud.match(/\$\('panelStatus'\)/g).length, 1);
  assert.doesNotMatch(hud + page, /caseBodyStatus/);
});

// The real rule for the keyboard and the message about a destination.
function focusRig(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const small = smallPage(), { node, body } = small, spoken = [], answers = [];
  for (const id of ['visitCard', 'solarCard', 'nebulaCard', 'caseDrawer']) node(id + 'Close', node(id, body)).focusable = true;
  for (const id of ['visitCard', 'nebulaCard', 'caseDrawer']) small[id].hidden = true;
  Object.assign(small, { btnVisitClose: small.visitCardClose });
  node('btnVisitRetry', small.visitCard);
  for (const id of ['visitTitle', 'visitText']) node(id, small.visitCard);
  node('view', body);
  node('chip', small.solarCard);
  node('menu', body);
  const start = hud.indexOf("  const visitCard = $('visitCard')"), end = hud.indexOf('  function hideSolarCard() {');
  assert.ok(start > 0 && end > start);
  const rig = new Function('el', '$', 'document', 'requestAnimationFrame', 'say', 'callbacks', `
    let activeSolarKey = 'mars', activeNebula = null;
    const resolveSolarInfo = key => ({ name: key });
    ${hud.slice(start, end)}
    function hideNebulaCard() { keepFocus(); activeNebula = null; el.nebulaCard.hidden = true; }
    function openNebula(name) { hideSolarCard(); activeNebula = { name }; el.nebulaCard.hidden = false; }
    function hideSolarCard() { keepFocus(); activeSolarKey = null; el.solarCard.hidden = true; }
    return { showVisit, keepFocus, hideNebulaCard, hideSolarCard, openNebula, nebula: () => activeNebula?.name, open(key) { activeSolarKey = key; keepFocus(); el.solarCard.hidden = false; } };`)(
    { solarCard: small.solarCard, nebulaCard: small.nebulaCard, caseDrawer: small.caseDrawer }, id => small[id], small.document,
    run => small.frames.push(run), text => spoken.push(text), { onAnswerVisit: key => answers.push(key) });
  return { ...rig, small, spoken, answers, focus: () => small.document.activeElement.id };
}

test('the message about a destination takes the keyboard and gives it back', t => {
  const { showVisit, open, small, spoken, answers, focus } = focusRig(t);
  const click = id => { small[id].focus(); small[id].act.click(); };
  small.chip.focus();
  showVisit('phobos', 'loading');
  // A quick arrival needs no message, so the panel stays for a moment.
  assert.deepEqual([focus(), small.visitCard.hidden], ['chip', true]);
  t.mock.timers.tick(700);
  assert.deepEqual([focus(), small.visitCard.hidden, small.solarCard.hidden], ['visitCardClose', false, true]);
  showVisit('phobos', 'failed');
  assert.equal(focus(), 'visitCardClose');
  assert.deepEqual(spoken, ['phobos. This view is loading. It opens as soon as it is ready.', 'phobos. This view could not be opened. Try again, or stay here.']);
  // The button goes away while the next attempt runs. The focus stays in the message.
  click('btnVisitRetry');
  assert.deepEqual(answers, ['phobos']);
  showVisit('phobos', 'loading');
  assert.deepEqual([focus(), small.btnVisitRetry.hidden], ['visitCardClose', true]);
  // Staying brings back the panel and the button that started the visit.
  click('visitCardClose');
  assert.deepEqual(answers, ['phobos', null]);
  showVisit(null, 'stay');
  assert.deepEqual([focus(), small.visitCard.hidden, small.solarCard.hidden, spoken.at(-1)], ['chip', true, false, '']);
  // A quick arrival leaves the status line to what the panel itself has to say.
  let count = spoken.length;
  showVisit('phobos', 'loading');
  showVisit(null, 'open');
  small.nextFrame();
  assert.equal(spoken.length, count);
  // An arrival leads to the panel of the new place, although the old button is gone.
  showVisit('phobos', 'loading');
  t.mock.timers.tick(700);
  showVisit(null, 'open');
  small.chip.parent = null;
  open('phobos');
  small.nextFrame();
  assert.deepEqual([focus(), spoken.at(-1)], ['solarCardClose', 'phobos. This view is open.']);
  // A visitor who has gone somewhere else hears nothing about the old place.
  showVisit('deimos', 'loading');
  t.mock.timers.tick(700);
  count = spoken.length;
  showVisit(null);
  small.nextFrame();
  assert.deepEqual(spoken.slice(count), ['']);
});

test('a control outside the panels keeps the keyboard during a visit', t => {
  const { showVisit, open, small, focus } = focusRig(t);
  for (const end of ['stay', undefined]) {
    small.menu.focus();
    showVisit('earth', 'loading');
    t.mock.timers.tick(700);
    showVisit('earth', 'failed');
    assert.equal(focus(), 'menu');
    showVisit(null, end);
    if (!end) open('earth');
    small.nextFrame();
    assert.equal(focus(), 'menu');
  }
  // Without a panel for the new place, a panel that only stepped aside closes for good.
  small.chip.focus();
  showVisit('solar', 'loading');
  t.mock.timers.tick(700);
  showVisit(null);
  small.nextFrame();
  assert.deepEqual([focus(), small.solarCard.hidden], ['view', true]);
});

test('the card of a nebula and an open study are back when the visitor stays', t => {
  const { showVisit, openNebula, nebula, small, focus } = focusRig(t);
  openNebula('Ring');
  for (const [end, back] of [['stay', true], [undefined, false]]) {
    small.nebulaCardClose.focus();
    showVisit('mars', 'loading');
    t.mock.timers.tick(700);
    assert.deepEqual([focus(), small.nebulaCard.hidden, nebula()], ['visitCardClose', true, 'Ring']);
    showVisit(null, end);
    small.nextFrame();
    assert.deepEqual([small.nebulaCard.hidden, nebula()], back ? [false, 'Ring'] : [true, undefined]);
    if (back) assert.equal(focus(), 'nebulaCardClose');
  }
  // The study stays open beside the message, so the keyboard returns to the button that was used.
  small.caseDrawer.hidden = false;
  const flight = small.node('btnGiantFly', small.caseDrawer);
  flight.focus();
  showVisit('jupiter', 'loading');
  t.mock.timers.tick(700);
  assert.deepEqual([focus(), small.caseDrawer.hidden], ['visitCardClose', false]);
  showVisit(null, 'stay');
  small.nextFrame();
  assert.deepEqual([focus(), small.caseDrawer.hidden, small.visitCard.hidden], ['btnGiantFly', false, true]);
  assert.match(css, /@media \(min-width: 641px\) \{\s+body\.in-case #visitCard \{[^}]*right: calc\(/);
});

test('a panel that closes or loses its button hands the keyboard on', t => {
  const { hideNebulaCard, hideSolarCard, open, small, focus } = focusRig(t);
  // The new content no longer has the chip that was in use.
  small.chip.focus();
  open('phobos');
  small.chip.parent = null;
  small.nextFrame();
  assert.equal(focus(), 'solarCardClose');
  hideSolarCard();
  small.nextFrame();
  assert.equal(focus(), 'view');
  small.nebulaCard.hidden = false;
  small.nebulaCardClose.focus();
  hideNebulaCard();
  open('mars');
  small.nextFrame();
  assert.equal(focus(), 'solarCardClose');
  // Whoever has already moved on keeps that place.
  hideSolarCard();
  small.menu.focus();
  small.nextFrame();
  assert.equal(focus(), 'menu');
  for (const name of ['hideNebulaCard', 'hideSolarCard', 'hideCase']) {
    assert.match(hud, new RegExp(`function ${name}\\(\\) \\{\\s+keepFocus\\(\\);`), name);
  }
  const card = hud.slice(hud.indexOf('  function showSolarCard('), hud.indexOf('  let ', hud.indexOf('  function showSolarCard(') + 1));
  assert.match(card, /keepFocus\(\);/);
  // The buttons of the same place survive when its card opens again on arrival.
  assert.match(card, /el\.solChildren\.dataset\.of !== key/);
});

test('the black holes from Gaia are inferred from the star that Gaia sees', () => {
  const holes = context.filter(item => item.bhMode === 'dormant');
  assert.ok(holes.length > 2);
  for (const hole of holes) {
    assert.match(hole.lead, /^A black hole, inferred from the motion of the visible star\. /);
    assert.doesNotMatch(hole.lead, /\u2014|\b(we|our)\b/i);
  }
});

test('Sagittarius A* names how it was measured and never Gaia', () => {
  const centre = context.find(item => item.id === 'SGR_A');
  const start = hud.indexOf('el.caseStageLabel.textContent = oddity?.label');
  const line = hud.slice(start, hud.indexOf(';', start));
  const label = caseObj => new Function('el', 'oddity', 'STAGE_LABELS', 'caseObj', line + ';return el.caseStageLabel.textContent;')(
    { caseStageLabel: {} }, null, STAGE_LABELS, caseObj);
  assert.equal(label(centre), 'Measured with infrared and radio telescopes');
  // The other places that write the label read the same two sources in the same order.
  assert.equal(hud.match(/STAGE_LABELS\[\w+\.stageType\] \|\| \w+\.stageLabel/g).length, 4);
  for (const hole of context.filter(item => item.bhMode === 'dormant')) assert.match(label(hole), /^Published Gaia reference · dormant/);
});

test('the class of evidence and the hint follow the two views of Sagittarius A*', () => {
  const centre = context.find(item => item.id === 'SGR_A'), hole = context.find(item => item.bhMode === 'dormant');
  const start = hud.indexOf("  let centreScale = 'close'"), end = hud.indexOf('\n\n', start);
  assert.ok(start > 0 && end > start);
  const el = { caseClassLine: {}, caseClassSecond: {}, caseHint: {}, caseName: { textContent: 'Name' } };
  let writes = 0;
  let proxima = { view: 'control', image: 'loading' };
  const view = new Function('el', 'showEvidenceClass', 'caseEvidence', 'secondEvidence', 'getGlobalStarFilter', 'first', 'getShownProximaView', 'proximaClimateState', `
    let currentCase = first, activeModelOverride = null, activeAcMode = 'full', activeGiantId = null, giantImage = null;
    const resolveLc = () => null;
    ${hud.slice(start, end)}
    return { sync: syncCentreScale, open: (next, body = 'full') => { currentCase = next; activeAcMode = body; syncCaseClass(); } };`)(
    el, (node, info) => { writes++; node.info = info; }, caseEvidence, secondEvidence, () => 'true', centre,
    () => proxima.view, name => { assert.equal(name, proxima.view); return proxima.image; });
  const state = () => [el.caseClassLine.info.kind, el.caseClassSecond.info?.kind ?? null, el.caseHint.textContent];
  const close = ['illustration', null, 'Drag to orbit · Scroll out to the stars around it'];
  view.open(centre);
  assert.deepEqual(state(), close);
  view.sync({ view: 'orbits' });
  assert.deepEqual(state(), ['reconstruction', 'reconstruction', 'Drag to orbit · Scroll out to leave']);
  checkEvidence(el.caseClassLine.info, 'orbits');
  checkEvidence(el.caseClassSecond.info, 'second orbit');
  // Every position on the screen comes from a fitted orbit, on every date.
  assert.match(el.caseClassLine.info.text, /^Each position is computed from published orbits/);
  assert.doesNotMatch(el.caseClassLine.info.text, /\b20\d\d\b|measured/);
  assert.match(el.caseClassSecond.info.text, /dotted line.*S301/);
  // Proxima b passes on the view on the planet and the state of its maps.
  const alphaCase = { isAlphaCen: true };
  view.open(alphaCase, 'pb');
  assert.deepEqual(state().slice(0, 2), ['illustration', 'measurement']);
  proxima = { view: 'rock', image: 'ready' };
  view.open(alphaCase, 'pb');
  assert.deepEqual(state().slice(0, 2), ['hypothesis', 'measurement']);
  view.open(alphaCase, 'pd');
  assert.deepEqual(state().slice(0, 2), ['illustration', null]);
  view.open(centre);
  // The engine reports every frame. Only a change writes to the page.
  const before = writes;
  view.sync({ view: 'orbits' });
  assert.equal(writes, before);
  view.sync({ view: 'close' });
  assert.deepEqual(state(), close);
  view.sync({ view: 'orbits' });
  view.open(hole);
  assert.deepEqual(state(), ['illustration', null, 'Drag to orbit · Scroll out to leave']);
  view.sync(null);
  view.open(centre);
  assert.deepEqual(state(), close);
  assert.match(hud, /syncCentreView: state => \{ centreView\.sync\(state\); syncCentreScale\(state\); \},/);
});

test('details start closed in every panel and keep the choice of the visitor', () => {
  assert.match(hud, /\n  let solDetailsOpen = false;/);
  assert.match(hud, /if \(activeSolarKey !== key\) setSolDetails\(solDetailsOpen, /);
  assert.match(page, /id="btnSolDetails"[^>]*aria-expanded="false"|aria-expanded="false"[^>]*id="btnSolDetails"/);
  const cut = (first, after) => hud.slice(hud.indexOf(first), hud.indexOf(after, hud.indexOf(first)));
  const click = {}, el = {
    caseAboutAcc: {}, caseAboutHead: { addEventListener: (_, act) => { click.about = act; } },
    caseAboutBody: { replaceChildren() {} }
  };
  const showAbout = new Function('el', 'document', cut('  let aboutOpen = false;', '  const AC_TOUR_ORDER') + 'return showAbout;')(
    new Proxy(el, { get: (all, key) => all[key] ??= { replaceChildren() {} } }), { createElement: () => ({}) });
  showAbout('About the void', ['One.', 'Two.']);
  assert.equal(el.caseAboutAcc.open, false);
  // The click comes before the browser opens the group.
  click.about();
  showAbout('About Jupiter', ['One.']);
  assert.equal(el.caseAboutAcc.open, true);
  click.about();
  showAbout('About Rigel', ['One.']);
  assert.equal(el.caseAboutAcc.open, false);
  // Neither the size of the screen nor the kind of object decides.
  assert.doesNotMatch(hud, /roomy|aboutChoice/);
});

test('only places mapped by a spacecraft use the shared globe wording', () => {
  const shared = solarEvidence('mars', 'ready');
  const keys = Object.keys(SOLAR_INFO).filter(key => solarEvidence(key, 'ready') === shared).sort();
  assert.deepEqual(keys, ['callisto', 'ceres', 'dione', 'ganymede', 'iapetus', 'mars', 'mercury',
    'mimas', 'moon', 'rhea', 'tethys']);
});

test('Proxima b names its three possible worlds, its stand-in and its measured facts', () => {
  const at = (view, image) => caseEvidence({ isAlphaCen: true }, { alpha: 'pb', proxima: { view, image } });
  assert.match(at('control', 'ready').text, /picture and its figures follow a published climate simulation/);
  assert.equal(at('co2', 'ready'), at('control', 'ready'));
  assert.match(at('rock', 'ready').text, /calculated for a planet without air/);
  // Until the maps are there, the planet is a plain sphere, whichever view the visitor has chosen.
  for (const view of ['control', 'co2', 'rock']) for (const image of ['loading', 'stalled', 'failed', undefined]) {
    assert.equal(at(view, image).kind, 'illustration');
    assert.match(at(view, image).text, /plain sphere.*figures are a hypothesis/);
  }
  const facts = secondEvidence({ isAlphaCen: true }, { alpha: 'pb' });
  assert.equal(facts.kind, 'measurement');
  for (const info of [facts, at('control', 'ready'), at('rock', 'ready'), at('rock', 'loading')]) checkEvidence(info, info.text);
  for (const alpha of ['full', 'ab', 'a', 'b', 'proxima', 'pd', 'pc', 's1']) assert.equal(secondEvidence({ isAlphaCen: true }, { alpha }), null);
});

test('nothing imagined or disputed reads as a measurement', () => {
  for (const id of ['pd', 'pb']) assert.equal(alphaEvidence(id).kind, 'illustration');
  for (const view of ['control', 'co2', 'rock']) assert.equal(alphaEvidence('pb', 'true', { view, image: 'ready' }).kind, 'hypothesis');
  for (const id of ['s1', 'pc']) assert.equal(alphaEvidence(id).kind, 'hypothesis');
  for (const id of ['phoenixa', 'hercrb']) assert.equal(giantEvidence(id).kind, 'hypothesis');
  assert.equal(caseEvidence({}, { model: 'ring-planet' }).kind, 'hypothesis');
  assert.equal(caseEvidence({}, { model: 'artefact-epsl', measured: true }).kind, 'measurement');
  for (const mode of ['pd', 's1', 'pc']) assert.match(alphaEvidence(mode).text, /imagined/);
});

test('a curve counts as a measurement only once the Gaia points are there', () => {
  const row = star('5757591955950382720');
  assert.equal(caseEvidence(row).kind, 'illustration');
  assert.match(caseEvidence(row).text, /sketch/);
  assert.equal(caseEvidence(row, { measured: true }).kind, 'measurement');
  for (const artefact of study.filter(item => item.is_artefact)) {
    assert.equal(caseEvidence(artefact).kind, 'illustration');
    assert.equal(caseEvidence(artefact, { measured: true }).kind, 'measurement');
  }
  assert.equal(caseEvidence(row, { model: 'ring-planet' }).kind, 'hypothesis');
  // The panel asks the chart, and asks again when the curve file arrives.
  assert.match(hud, /measured = !!currentCase && resolveLc\(currentCase\)\?\.t_day\?\.length > 0/);
  const start = hud.indexOf('refreshActiveCaseLc() {');
  const refresh = hud.slice(start, hud.indexOf('\n    },', start));
  assert.match(refresh, /syncCaseClass\(\)/);
  // The first sentence then quotes the same percentage as the headline.
  assert.match(refresh, /el\.caseIntro\.textContent = evidence\.starIntro\(currentCase\)/);
});

test('close to a star the line says that Gaia sees one point and the surface is computed', () => {
  const near = true, measured = true, sized = star('5757591955950382720'), unsized = star('4659535360061544448');
  for (const [row, words] of [[sized, /colour, brightness and distance/], [unsized, /this hot forms few small cells\. The true size is unknown/]]) {
    const first = caseEvidence(row, { near, measured }), second = secondEvidence(row, { near, measured });
    checkEvidence(first, 'surface');
    assert.equal(first.kind, 'illustration');
    assert.match(first.text, /^Gaia sees one point of light\. /);
    assert.match(first.text, words);
    // The chart keeps its own class in the second line, also while its data are missing.
    assert.equal(second.kind, 'measurement');
    assert.equal(secondEvidence(row, { near }).kind, 'illustration');
    // Beside a possible explanation the surface comes second.
    assert.equal(caseEvidence(row, { near, measured, model: 'ring-planet' }).kind, 'hypothesis');
    assert.equal(secondEvidence(row, { near, measured, model: 'ring-planet' }), first);
    assert.equal(secondEvidence(row, { measured }), null);
  }
  // A white dwarf is smooth because of its high gravity, whether it is hot or cool.
  for (const id of ['6520844168856463104', '4685207753933299968']) {
    const line = caseEvidence(star(id), { near, measured });
    checkEvidence(line, 'surface');
    assert.match(line.text, /high gravity of a white dwarf keeps this computed surface smooth/);
    assert.doesNotMatch(line.text, /this hot/);
  }
  const nucleus = star('6891264374916370304');
  assert.equal(caseEvidence(nucleus, { near, measured }), caseEvidence(nucleus, { measured }));
  assert.equal(secondEvidence(nucleus, { near, measured }), null);
  for (const other of [{ isAlphaCen: true }, { isHome: true }, { isScaleGiants: true }]) assert.equal(secondEvidence(other, { near, alpha: 'a' }), null);
  assert.match(read('src/hud.js'), /function showCase\([^\n]*\n    hideNebulaCard\(\);\n    nearStar = false;/);
  assert.match(read('src/hud.js'), /function hideCase\(\) \{\n    keepFocus\(\);\n    nearStar = false;/);
  assert.match(read('src/engine.js'), /hud\.setNearStar\?\.\(!caseFromFilm && hypotheses\.isNearStar\(\)\)/);
});

test('an active nucleus is an unresolved source and never a star', () => {
  const row = star('6891264374916370304');
  assert.ok(isActiveNucleus(row));
  for (const measured of [true, false]) {
    const { kind, text } = caseEvidence(row, { measured });
    assert.equal(kind, measured ? 'measurement' : 'illustration');
    assert.match(text, /source is drawn as a point/);
    assert.doesNotMatch(text, /\bstar\b/);
  }
  assert.match(caseEvidence(row, { measured: true }).text, /unresolved/);
});

test('a marker on the map is drawn, also where the size comparison shows an image', () => {
  for (const id of ['tarantula', 'condor']) {
    assert.equal(giantEvidence(id, 'ready').kind, 'measurement');
    assert.equal(solarEvidence('GIANT_POS_' + id).kind, 'illustration');
  }
  const markers = giants.filter(giant => giant.flyKey.startsWith('GIANT_POS_'));
  assert.equal(markers.length, 16);
  for (const giant of markers) assert.equal(solarEvidence(giant.flyKey).kind, 'illustration', giant.id);
});

test('the map marks the observed burst and the size comparison shows the debated wall', () => {
  const marker = solarEvidence('GIANT_POS_hercrb');
  assert.equal(marker.kind, 'illustration');
  assert.match(marker.text, /GRB 090902B was seen\. The wall is not drawn/);
  assert.match(read('src/stage-scale-giants.js'), /world: distantAnchor\(264\.93859, 27\.32448, REFERENCE_BURST_MLY/);
  assert.equal(giantEvidence('hercrb').kind, 'hypothesis');
});

test('labels of regions say that only a marker is shown', () => {
  const region = key => solarEvidence(key).text;
  assert.match(region('CL_BOOTES_VOID'), /centre fitted to a galaxy survey from 1987\. No outline is drawn/);
  assert.match(region('CL_LANIAKEA'), /basin is not drawn/);
  assert.match(region('GIANT_POS_quipu'), /No outline is drawn/);
  for (const key of ['CL_PERSEUS', 'CL_HERCULES', 'CL_SHAPLEY', 'CL_HOROLOGIUM', 'CL_SLOAN', 'CL_CORONA_BOR']) {
    assert.match(region(key), /one catalogued cluster/, key);
  }
  for (const key of Object.keys(SOLAR_INFO).filter(name => name.startsWith('CL_'))) {
    assert.equal(solarEvidence(key).kind, 'illustration', key);
    assert.match(region(key), /^The marker /, key);
  }
  assert.doesNotMatch(SOLAR_INFO.CL_MACS0717.highlight, /glow illustrates/);
});

test('the marker that a map card describes stays in view', () => {
  const scene = read('src/scene-cosmic.js'), engine = read('src/engine.js');
  // Run the two projections with a camera far outside the usual range.
  const project = (name, list, stop) => {
    const start = scene.indexOf(name + '(camera, width, height');
    const body = scene.slice(start, scene.indexOf('\n    },', start));
    const camera = { matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }, projectionMatrix: null };
    const point = { set(x, y) { Object.assign(this, { x: x / 100, y: y / 100, z: 0 }); return this; }, applyMatrix4() { return this; } };
    const run = new Function('COSMIC_LANDMARKS', 'GIANT_WORLD_LANDMARKS', '_proj', `
      const _clusterOut = [], _giantOut = [], _clusterPool = [], _giantPool = [];
      return function ${body}\n};`)(list, list, point);
    return run(camera, 1280, 800, 0, 0, 5, name === 'projectGiantLandmarks' ? { maxDomain: 'mw', stop } : stop).map(slot => slot.id);
  };
  const place = { x: 0, y: 0, z: 0, minD: 100, maxD: 200, domain: 'cosmic', label: 'Name', sub: 'Type', name: 'Name', diamLabel: '1 ly' };
  const clusters = [{ ...place, id: 'BOOTES_VOID' }, { ...place, id: 'VIRGO' }];
  assert.deepEqual(project('projectCosmicLandmarks', clusters, null), []);
  assert.deepEqual(project('projectCosmicLandmarks', clusters, 'CL_BOOTES_VOID'), ['CL_BOOTES_VOID']);
  const far = [{ ...place, id: 'GIANT_POS_hercrb' }, { ...place, id: 'GIANT_POS_m87' }];
  assert.deepEqual(project('projectGiantLandmarks', far, null), []);
  assert.deepEqual(project('projectGiantLandmarks', far, 'GIANT_POS_hercrb'), ['GIANT_POS_hercrb']);
  assert.match(hud, /get solarCardKey\(\) \{ return activeSolarKey; \}/);
  assert.match(engine, /const stop=hud\.solarCardKey;/);
  assert.equal(engine.match(/if\(p\.id===stop\)\{?ctxP\.push\(\{\.\.\.p,focus:true\}\)/g).length, 2);
  // The view turns towards a neighbouring giant as well.
  assert.doesNotMatch(engine, /alreadyNear/);
});

test('a map card never describes the drawing of the size comparison', () => {
  const start = hud.indexOf('function resolveSolarInfo(key) {');
  const resolve = new Function('SOLAR_INFO', 'SCALE_GIANTS_LIST', hud.slice(start, hud.indexOf('\n  }\n', start) + 4) + 'return resolveSolarInfo;')(SOLAR_INFO, giants);
  for (const giant of giants.filter(item => item.flyKey.startsWith('GIANT_POS_'))) {
    const { summary, highlight } = resolve(giant.flyKey);
    assert.equal(highlight, 'The map shows only the place. Compare sizes opens a closer view.');
    assert.doesNotMatch(summary, /\b(patch|grid|shell|bright knots|mosaic|dash|ring|circle|close view|look for|smaller lights)/i, giant.id);
  }
});

test('the position and the name in the Alpha Centauri panel belong to the selected body', () => {
  const model = read('src/stage-alpha-cen.js');
  const used = [...model.matchAll(/tangentFrame\((\d+\.\d+), (-\d+\.\d+)\)/g)].map(match => [+match[1], +match[2]]);
  assert.equal(used.length, 2);
  const [pair, proxima] = used;
  for (const mode of ['full', 'ab', 'a', 'b', 's1']) {
    const place = alphaCenPlace(mode);
    assert.deepEqual([place.ra_deg, place.dec_deg], pair, mode);
    assert.match(place.placeLabel, /A and B/);
    // Each star has its own SIMBAD entry. The coordinates stay those of the pair.
    assert.equal(place.simbadName, { a: 'alf Cen A', s1: 'alf Cen A', b: 'alf Cen B' }[mode] ?? 'alf Cen');
  }
  for (const mode of ['proxima', 'pd', 'pb', 'pc']) {
    const place = alphaCenPlace(mode);
    assert.deepEqual([place.ra_deg, place.dec_deg], proxima, mode);
    assert.match(place.placeLabel, /^Proxima Centauri/);
    assert.equal(place.simbadName, 'Proxima Centauri');
    assert.equal(place.distLabel, '4.246 ly');
  }
  assert.equal(alphaCenPlace('proxima').massLabel, '0.12 M☉');
  assert.equal(alphaCenPlace('full').gal_l, alpha.gal_l);
  const start = hud.indexOf('function renderAlphaCenCard() {');
  const card = hud.slice(start, hud.indexOf('\n  }\n', start));
  assert.match(card, /showCaseFacts\(contextFacts\(place\)\)/);
  assert.match(card, /el\.caseId\.textContent = place\.placeLabel;\s+showExtLinks\(place, true\)/);
});

test('each panel holds one evidence line, after the name and its sentence', () => {
  // The second line of the case drawer stays hidden except for the stars around Sagittarius A* and for Proxima b.
  assert.equal(page.match(/class="evidence-line" id="\w+">/g).length, 3);
  assert.match(page, /id="caseClassLine"><\/p>\s+<p class="evidence-line" id="caseClassSecond" hidden>/);
  const order = (html, ids) => {
    let last = -1;
    for (const id of ids) {
      const at = html.indexOf(`id="${id}"`);
      assert.ok(at > last, `${id} is missing or out of order`);
      last = at;
    }
  };
  order(drawer, ['caseCrumb', 'casePubId', 'caseName', 'caseIntro', 'caseFacts', 'caseClassLine', 'caseActions', 'caseGuideSlot', 'readCase', 'acFocusWrap', 'caseAboutAcc', 'caseChecksAcc', 'caseViewAcc', 'caseTechAcc']);
  order(page, ['solTitle', 'solTagline', 'solStats', 'solClass', 'readSolar', 'btnSolDetails', 'solExtras']);
  order(page, ['nebTitle', 'nebDesc', 'nebStats', 'nebClass', 'readNebula', 'nebMore']);
});

test('groups in the drawer are native disclosures that start closed', () => {
  for (const id of ['acFocusWrap', 'caseAboutAcc', 'caseChecksAcc', 'caseViewAcc', 'caseTechAcc']) {
    const tag = drawer.match(new RegExp(`<details[^>]*id="${id}"[^>]*>\\s*<summary[^>]*>[^<]+`));
    assert.ok(tag, id);
    assert.doesNotMatch(tag[0], /\sopen/);
  }
  assert.match(page, /id="btnSolDetails"[^>]*aria-expanded="[^"]+"[^>]*aria-controls="solExtras"|aria-controls="solExtras"[^>]*aria-expanded=/);
});

test('Alpha Centauri keeps all nine views and starts with no more than two choices', () => {
  const pills = [...drawer.matchAll(/<button[^>]*class="ac-fbtn[^>]*data-ac="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual([...pills].sort(), ['a', 'ab', 'b', 'full', 'pb', 'pc', 'pd', 'proxima', 's1']);
  for (const [button] of drawer.matchAll(/<button[^>]*class="ac-fbtn[^>]*>/g)) assert.match(button, /aria-pressed="(true|false)"/);
  assert.equal(drawer.match(/id="btnAc(First|Second)"/g).length, 2);
  assert.equal(drawer.match(/data-fly-solar/g).length, 2);
});

test('the interface refers only to elements that exist', () => {
  const ids = new Set([...page.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
  assert.equal(ids.size, [...page.matchAll(/\bid="([^"]+)"/g)].length);
  const made = ['src/chart-controls.js', 'src/destinations.js'].map(read).join('') + hud;
  const missing = [...hud.matchAll(/(?<![\w.])\$\('([\w-]+)'\)/g)].map(match => match[1]).filter(id => !ids.has(id) && !made.includes(`id="${id}"`));
  assert.deepEqual([...new Set(missing)], []);
  // A name that is used but never looked up would stop a panel half way.
  const start = hud.indexOf('\n  const el = {'), table = hud.slice(start, hud.indexOf('\n  };', start));
  const known = new Set([...table.matchAll(/(\w+):/g), ...hud.matchAll(/\bel\.(\w+)\s*=[^=]/g)].map(match => match[1]));
  const used = [...hud.matchAll(/(?<![\w.$])el\.((?:case|btnAc|btnGiant|btnFly|btnVisit|giants?|neb|ac)[A-Z]\w*)/g)].map(match => match[1]);
  assert.ok(used.length > 200);
  assert.deepEqual([...new Set(used)].filter(name => !known.has(name)), []);
});

test('panels use no text below 12 px and load last', () => {
  for (const [, size] of css.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) assert.ok(+size >= 12, size + 'px');
  const sheets = [...page.matchAll(/href="\.\/([\w-]+\.css)/g)].map(match => match[1]);
  assert.equal(sheets.at(-1), 'panels.css');
  const listed = read('scripts/build-dist.mjs').match(/const styles = \[([^\]]+)\]/)[1].match(/[\w-]+\.css/g);
  assert.deepEqual(listed, sheets);
  // The notices about a map of Venus or Jupiter on its way have a rule with ids in style.css.
  assert.match(css, /(?:^|\n)\.sf-tag, :is\(#solVenusView, #solJupiterView\) \.sf-tag \{ font: 400 12px/);
  // A name never runs below the button that closes its card.
  assert.match(css, /\n#visitTitle \{ padding-right: 28px; \}/);
  assert.match(css, /@media \(pointer: coarse\)[\s\S]*\n  \.sol-head-row, #visitTitle \{ padding-right: 40px; \}/);
  // On a low screen the hint lies in the row of the buttons. It takes no click from them and is as high as they are.
  const hints = [...css.matchAll(/\.drawer-hint \{([^}]*position: absolute;[^}]*)\}/g)].map(match => match[1]);
  assert.equal(hints.length, 2);
  for (const hint of hints) assert.match(hint, /pointer-events: none;[\s\S]*height: var\(--study-hit\);/);
  assert.match(css, /@media \(pointer: coarse\)[\s\S]*min-height: 44px/);
  // The three worlds of Proxima b and the switch for their clouds take their height from one value.
  assert.match(css, /@media \(pointer: coarse\)[\s\S]*\.pb-views \{ --pb-row: 44px; \}/);
  assert.match(css, /:is\(\.credit-line, \.credit-links\) a \{[^}]*min-width: 44px; min-height: 44px; \}/);
  // A rule with an id in another sheet would win over the 44 px of panels.css.
  assert.match(css, /body\.in-case:not\(\.from-film\) #phaseSlider \{ min-height: 44px; \}/);
  assert.match(read('study.css'), /#curveTools button,#exampleModel\{min-height:44px\}/);
  assert.match(read('centre-view.css'), /#centreView \{ --cv-hit: 44px; \}/);
  // Only text may change places on a small screen, never two rows of buttons.
  assert.match(read('controls.css'), /#solExtras:not\(:has\(\.sf-bar:not\(\[hidden\]\)\)\) #solChildrenWrap \{ order: -1; \}/);
  for (const name of ['pb-btn', 'pb-clouds']) assert.match(css, new RegExp(`\\.${name} \\{[^}]*min-height: (?:max\\(32px, )?var\\(--pb-row\\)`), name);
});

test('on a low screen the chart lesson stands below the class and above the actions', () => {
  const guide = read('src/explore-guide.js'), start = guide.indexOf('  function placeCaseTip() {');
  const ids = ['caseName', 'caseIntro', 'caseMetric', 'caseFacts', 'caseClassLine', 'caseClassSecond', 'caseActions', 'caseGuideSlot', 'caseEvidence'];
  const usual = ids.toSorted((a, b) => page.indexOf(`id="${a}"`) - page.indexOf(`id="${b}"`));
  const place = (list, low, lesson) => {
    const nodes = Object.fromEntries(ids.map(id => [id, { id,
      get nextElementSibling() { return nodes[list[list.indexOf(id) + 1]]; }, get previousElementSibling() { return nodes[list[list.indexOf(id) - 1]]; },
      after(node) { list.splice(list.indexOf(node.id), 1); list.splice(list.indexOf(id) + 1, 0, node.id); },
      before(node) { list.splice(list.indexOf(node.id), 1); list.splice(list.indexOf(id), 0, node.id); } }]));
    new Function('byId', 'short', 'tip', guide.slice(start, guide.indexOf('  let storage;', start)) + 'placeCaseTip();')(id => nodes[id], { matches: low }, { dataset: { lesson } });
    return list;
  };
  const low = place([...usual], true, 'star');
  assert.deepEqual(low, ['caseName', 'caseIntro', 'caseMetric', 'caseFacts', 'caseClassLine', 'caseClassSecond', 'caseGuideSlot', 'caseActions', 'caseEvidence']);
  assert.deepEqual(place([...low], true, 'star'), low);
  for (const [height, lesson] of [[false, 'star'], [true, 'alpha'], [false, 'giants']]) assert.deepEqual(place([...low], height, lesson), usual);
});

test('on an upright phone the ruler stands on the measured edge of the sheet', () => {
  assert.match(read('style.css'), /\.giants-ruler \{[^}]*bottom: calc\(var\(--sheet, 0px\) \+ \d+px\)/);
  // The names leave the ruler and move into the sheet.
  assert.match(drawer, /id="giantsLegend"[^>]*aria-label="[^"]+"[^>]*hidden/);
  assert.match(css, /\.is-tight \.gr-legend \{ display: none; \}/);
  assert.match(css, /:is\(\.g-legend, \.neb-img-btn\)\[hidden\] \{ display: none; \}/);
  assert.match(hud, /el\.giantsLegend\.replaceChildren\(\.\.\.items\.filter\(it => !it\.isHero\)\.map\(chip\)\)/);
  const start = hud.indexOf('function placeGiantsRuler() {');
  const place = new Function('el', 'innerWidth', 'innerHeight', hud.slice(start, hud.indexOf('\n  }\n', start) + 4) + 'placeGiantsRuler();');
  const run = (offsetWidth, offsetTop, width, height) => {
    const set = {}, giantsLegend = {};
    place({
      giantsLegend,
      caseDrawer: { offsetWidth, offsetTop },
      giantsRuler: { hidden: false, style: { setProperty: (name, value) => { set[name] = value; } }, classList: { toggle: (name, on) => { set[name] = on; } } }
    }, width, height);
    assert.equal(giantsLegend.hidden, !set['is-tight']);
    return set;
  };
  assert.deepEqual(run(393, 383, 393, 852), { '--sheet': '469px', 'is-tight': true });
  assert.deepEqual(run(393, 662, 393, 852), { '--sheet': '190px', 'is-tight': false });
  assert.deepEqual(run(360, 52, 852, 393), { '--sheet': '0px', 'is-tight': false });
  assert.deepEqual(run(0, 0, 393, 852), { '--sheet': '0px', 'is-tight': false });
  // It follows the sheet when that folds, opens or the phone turns.
  assert.equal(hud.match(/invalidateFilm\(\);placeGiantsRuler\(\);/g).length, 2);
});

test('panel texts are plain and impersonal', () => {
  const texts = [
    drawer.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace('How we know', ''),
    ...['ready', 'loading', 'failed', 'stalled'].flatMap(image => [
      nebulaEvidence(image).text,
      ...FILTERS.flatMap(filter => [
        ...Object.keys(SOLAR_INFO).map(key => solarEvidence(key, image, filter).text),
        ...giants.map(giant => giantEvidence(giant.id, image, filter).text)
      ]),
      ...flyKeys.map(key => solarEvidence(key, image).text)
    ]),
    ...giants.flatMap(giant => [giant.mapNote, ...Object.values(giant.filterCredit ?? {})]),
    ...['close', 'orbits'].map(centre => caseEvidence({ id: 'SGR_A', kind: 'black-hole' }, { centre }).text),
    secondEvidence({ id: 'SGR_A' }, { centre: 'orbits' }).text,
    secondEvidence({ isAlphaCen: true }, { alpha: 'pb' }).text,
    ...['control', 'rock'].map(view => alphaEvidence('pb', 'true', { view, image: 'ready' }).text),
    SOLAR_INFO.CL_MACS0717.highlight,
    ...[true, false].flatMap(measured => [{}, { is_artefact: true }, star('6891264374916370304')].map(row => caseEvidence(row, { measured }).text)),
    ...alpha.worlds.flatMap(world => [world.tagline, world.summary, world.highlight, alphaEvidence(world.id).text]),
    alpha.lead
  ].filter(Boolean);
  for (const text of texts) {
    assert.doesNotMatch(text, /\b(I|me|my|we|us|our)\b/i, text.slice(0, 200));
    assert.ok(!text.includes('\u2014'), text.slice(0, 200));
  }
});
