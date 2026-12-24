import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { makeCloudMotion } from '../src/solar-clouds.js';
import { storyOrbit } from '../src/solar-moons.js';
import { solarEvidence } from '../src/evidence-class.js';
import { bindVenusView, ICE_GIANTS, missingNote, VENUS_VIEWS } from '../src/planet-views.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { skyReading } from '../src/sky-reading.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const { NEIGHBOUR_MAPS, describeNeighbours } = await import('../src/neighbour-maps.js');
hooks.deregister();

const root = new URL('../', import.meta.url);
const text = path => readFile(new URL(path, root), 'utf8');
const imagery = await text('PLANET-IMAGERY.md'), licences = await text('THIRD_PARTY_LICENSES.md');
let sharp;
try { ({ default: sharp } = await import('sharp')); }
catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }

async function open(file) {
  const bytes = await readFile(new URL('assets/planets/' + file, root));
  assert.ok(imagery.includes(createHash('sha256').update(bytes).digest('hex')), file + ' has no recorded hash');
  assert.ok(licences.includes(file), file + ' has no credit');
  const meta = await sharp(bytes).metadata();
  const { data } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  assert.ok(!meta.hasAlpha && meta.space === 'srgb' && data.length === meta.width * meta.height * 3);
  return { bytes, meta, data, width: meta.width, height: meta.height };
}
// Mean colour of one row, or of a block that wraps around the date line.
const mean = ({ data, width }, x0, y0, w, h) => {
  const sum = [0, 0, 0];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    for (let c = 0; c < 3; c++) sum[c] += data[(y * width + (x + width) % width) * 3 + c];
  }
  return sum.map(v => v / (w * h));
};
const row = (map, latitude) => Math.floor((90 - latitude) / 180 * map.height);
// The wrap may not differ more than neighbouring columns do elsewhere.
function closes(map, most = 1.5) {
  const step = x => {
    let sum = 0;
    for (let y = 0; y < map.height; y += 8) {
      const a = mean(map, x - 4, y, 4, 8), b = mean(map, x, y, 4, 8);
      sum += Math.abs(a[1] - b[1]) / (map.height / 8);
    }
    return sum;
  };
  let inside = 0;
  for (let x = 64; x < map.width; x += 64) inside = Math.max(inside, step(x));
  assert.ok(step(0) <= Math.max(most, inside), `date line ${step(0)}, elsewhere ${inside}`);
}

const iceGiants = {
  uranus: { file: 'uranus-opal-1k.webp', hood: [60, 80], calm: [-10, 10] },
  neptune: { file: 'neptune-opal-1k.webp', calm: [-10, 10] }
};
for (const [name, { file, hood, calm }] of Object.entries(iceGiants)) {
  test(`The Hubble map of ${name} is complete, smooth and pale`, { skip: !sharp && 'sharp is not installed' }, async () => {
    const map = await open(file);
    assert.deepEqual([map.width, map.height], [1024, 512]);
    assert.ok(map.bytes.length < 100000);
    assert.match(map.meta.xmp.toString(), /NASA, ESA, A\.A\. Simon, M\.H\. Wong.*CC BY 4\.0/s);
    closes(map);
    // No gap, no clipping and no strong tint anywhere.
    for (let i = 0; i < map.data.length; i += 3) {
      const [r, g, b] = map.data.subarray(i, i + 3);
      assert.ok(r > 120 && b < 246 && r <= g + 6 && g <= b + 6 && b - r < 100, `${r} ${g} ${b} at ${i / 3}`);
    }
    // Neighbouring rows differ by less than one level, so no band can show.
    for (let y = 1; y < map.height; y++) {
      const a = mean(map, 0, y - 1, map.width, 1), b = mean(map, 0, y, map.width, 1);
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(a[c] - b[c]) < 1, `row ${y}`);
    }
    if (!hood) return;
    const bright = mean(map, 0, row(map, hood[1]), map.width, 40), dark = mean(map, 0, row(map, calm[1]), map.width, 40);
    assert.ok(bright[0] - dark[0] > 30 && bright[1] - dark[1] > 5, 'the bright north is up');
  });
}

test('Uranus and its moons turn clockwise about the north pole', () => {
  for (const id of ['miranda', 'ariel', 'umbriel', 'titania', 'oberon']) assert.ok(storyOrbit({ id, parentKey: 'uranus' }).speed < 0);
  const drift = { value: 0 };
  const update = makeCloudMotion({ uranus: { root: { visible: true, scale: { x: 1 } }, uniforms: { globe: { value: {} }, drift } } });
  update(0, {});
  const before = drift.value;
  update(1, {});
  // A positive offset moves a feature towards smaller local longitude.
  assert.ok(drift.value > before);
});

// Venus. Both cloud views share one grey map that holds ratios to its mean.
test('The Akatsuki map of Venus is complete, neutral and joined without cuts', { skip: !sharp && 'sharp is not installed' }, async () => {
  const map = await open('venus-uvi-1k.webp');
  assert.deepEqual([map.width, map.height], [1024, 512]);
  assert.ok(map.bytes.length < 60000);
  assert.match(map.meta.xmp.toString(), /ISAS\/JAXA. CC BY 4\.0.*Modified/s);
  closes(map);
  const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  let sum = 0, area = 0;
  for (let y = 0; y < map.height; y++) {
    const weight = Math.cos((y + .5) / map.height * Math.PI - Math.PI / 2);
    for (let x = 0; x < map.width; x++) {
      const i = (y * map.width + x) * 3, v = map.data[i];
      assert.ok(v > 135 && v < 222 && v === map.data[i + 1] && v === map.data[i + 2], `${v} at ${x}, ${y}`);
      // The views of the scene may not leave the range from black to white.
      assert.ok(.348 * (1 + 1.7 * (linear(v) / .45 - 1)) > .05);
      sum += weight * linear(v); area += weight;
    }
  }
  assert.ok(Math.abs(sum / area - .45) < .002, 'the mean of the map');
  for (let y = 1; y < map.height; y++) assert.ok(Math.abs(mean(map, 0, y - 1, map.width, 1)[0] - mean(map, 0, y, map.width, 1)[0]) < 1.5, `row ${y}`);
  // Bright collars on both sides of the darker tropics. The poles are plain.
  const tropics = mean(map, 0, row(map, 20), map.width, 112)[0];
  for (const latitude of [62, -52]) assert.ok(mean(map, 0, row(map, latitude), map.width, 10)[0] > tropics + 8);
  for (const y of [0, map.height - 1]) assert.ok(new Set(map.data.subarray(y * map.width * 3, (y + 1) * map.width * 3)).size <= 2);
});

test('The Magellan map of Venus is complete and carries its credit', { skip: !sharp && 'sharp is not installed' }, async () => {
  const map = await open('venus-magellan-4k.webp');
  assert.deepEqual([map.width, map.height], [4096, 2048]);
  assert.ok(map.bytes.length < 2500000);
  assert.match(map.meta.xmp.toString(), /simulated colour.*Public domain/s);
  closes(map, 4);
  // No black gap. Every block of 32 pixels returns some signal.
  for (let y = 0; y < map.height; y += 32) for (let x = 0; x < map.width; x += 32) assert.ok(mean(map, x, y, 32, 32)[0] > 40, `${x}, ${y}`);
});

test('The clouds of Venus move west at the pace measured in the images', async () => {
  const drift = { value: 0 };
  const update = makeCloudMotion({ venus: { root: { visible: true, scale: { x: 1 } }, uniforms: { globe: { value: {} }, drift } } });
  update(0, {});
  const before = drift.value;
  update(1, {});
  assert.ok(drift.value > before);
  assert.ok(imagery.includes('one turn in 4.94 days') && (await text('src/solar-clouds.js')).includes('-4.94'));
});

test('The radar map waits for its button and each view names its class', async () => {
  const scene = await text('src/scene-solar.js'), page = await text('index.html');
  assert.equal(scene.split('venus-magellan-4k.webp').length, 2);
  const lazy = scene.slice(scene.indexOf('  const radar = optionalAsset({'), scene.indexOf('  async function setVenusView('));
  assert.ok(lazy.includes("await grid(pRoot + 'venus-magellan-4k.webp'"));
  assert.equal(scene.match(/\bradar\.(ask|want)\(/g).length, 1, 'only the view switch asks for the map');
  assert.ok(scene.indexOf('radar.ask(') > scene.indexOf('  async function setVenusView('));
  for (const id of ['natural', 'ultraviolet', 'radar']) assert.ok(page.includes(`data-venus="${id}"`));
  const line = view => { const { kind, text } = solarEvidence('venus', 'ready', 'true', view); return [kind, text]; };
  for (const [view, kind, words] of [['natural', 'reconstruction', /a third of their ultraviolet contrast/],
    ['ultraviolet', 'reconstruction', /contrast is raised 1\.7 times/], ['radar', 'measurement', /colour is simulated and the light is even/]]) {
    assert.equal(line(view)[0], kind);
    assert.match(line(view)[1], words);
    assert.ok(line(view)[1].length <= 100, view);
  }
});

// The camera of the scene for a single colour: contrast, saturation, exposure,
// the ACES curve of three.js and sRGB. Bloom and sharpening are left out.
const toLinear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const encode = v => 255 * ((v = Math.min(1, Math.max(0, v))) <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
const luma = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
function onScreen(colour) {
  const y = luma(colour);
  const [r, g, b] = colour.map(v => Math.max(0, (y + (v - y) * 1.05 - .18) * 1.02 + .18) * 1.02 / .6);
  const [x, w, z] = [.59719 * r + .35458 * g + .04823 * b, .076 * r + .90834 * g + .01566 * b, .0284 * r + .13383 * g + .83777 * b]
    .map(v => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081));
  return [1.60475 * x - .53108 * w - .07367 * z, -.10208 * x + 1.10813 * w - .00605 * z, -.00327 * x - .07276 * w + 1.07602 * z].map(encode);
}
const numbers = list => list.split(',').map(Number);

for (const [name, factor, words] of [['uranus', 1.5, 'with 1.5 times the contrast'], ['neptune', 2, 'with twice the contrast']]) {
  test(`${name} keeps its measured colour on screen and names its contrast`, { skip: !sharp && 'sharp is not installed' }, async () => {
    const scene = await text('src/scene-solar.js'), map = await open(iceGiants[name].file);
    const [centre, contrast, film] = scene.match(new RegExp(`const ${name} = gradePlanet\\(` + String.raw`[^;]*?\.\.\.measured\(\[(.*?)\], \[(.*?)\], \[(.*?)\]\)`)).slice(1).map(numbers);
    assert.deepEqual(contrast, [factor, factor, factor], 'one factor for all three colours');
    // Until the map arrives the globe wears the mean colour of the map.
    const plain = scene.match(new RegExp(`const ${name} = gradePlanet\\(new Giant\\(\\{ map: plain\\('#(\\w{6})'\\)`))[1];
    centre.forEach((v, c) => assert.ok(Math.abs(toLinear(parseInt(plain.slice(2 * c, 2 * c + 2), 16)) - v) < .01, `stand-in ${plain}`));
    assert.ok((await text('src/solar-info.js')).includes(words));
    assert.ok(imagery.includes('1.5 for Uranus and 2 for Neptune') && imagery.includes(`(${film.map(v => v.toFixed(3)).join(', ')})`));
    const sum = [0, 0, 0]; let area = 0, peak = 0;
    for (let y = 0; y < map.height; y++) {
      const weight = Math.cos((y + .5) / map.height * Math.PI - Math.PI / 2);
      for (let x = 0; x < map.width; x++) {
        const at = (y * map.width + x) * 3, seen = centre.map((v, c) => {
          const measured = toLinear(map.data[at + c]);
          sum[c] += weight * measured;
          return film[c] * (v + factor * (measured - v));
        });
        area += weight;
        assert.ok(Math.min(...seen) > .02, `black at ${x}, ${y}`);
        peak = Math.max(peak, ...onScreen(seen));
      }
    }
    // The factor acts around the true mean, so it cannot shift the colour.
    sum.forEach((v, c) => assert.ok(Math.abs(v / area - centre[c]) < .002, `mean ${v / area}`));
    // Full light leaves headroom even on the brightest clouds.
    assert.ok(peak < 240, `peak ${peak}`);
    // The mean keeps the proportions of the file, compared at equal brightness.
    const screen = onScreen(centre.map((v, c) => .6 * v * film[c])).map(v => toLinear(v)), scale = luma(screen) / luma(centre);
    screen.forEach((v, c) => assert.ok(Math.abs(encode(v) - encode(centre[c] * scale)) < 4, `${screen.map(encode)} ${centre.map(u => encode(u * scale))}`));
  });
}

test('One light law covers the whole disc, however close the camera is', async () => {
  const scene = await text('src/scene-solar.js');
  const rule = scene.match(/float full = (.*);/)[1];
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  const normalize = a => a.map(v => v / Math.sqrt(dot(a, a)));
  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const share = code => new Function('smoothstep', 'dot', 'normalize', 'eye', 'uLocalSun', 'v', 'L', 'return ' + code.replaceAll('uLocalSun.xyz', 'uLocalSun')).bind(null, smoothstep, dot, normalize);
  // Every point that a camera at this distance sees, with the Sun behind it.
  function spread(code, distance, sun) {
    const eye = [0, 0, distance], law = share(code), found = [];
    for (let turn = 0; turn < 6; turn++) for (let step = 0; step <= 20; step++) {
      const angle = step / 20 * Math.acos(1 / distance), p = [Math.sin(angle) * Math.cos(turn), Math.sin(angle) * Math.sin(turn), Math.cos(angle)];
      found.push(law(eye, sun, normalize(eye.map((v, i) => v - p[i])), normalize(sun.map((v, i) => v - p[i]))));
    }
    return [Math.min(...found), Math.max(...found)];
  }
  const near = 1.3, far = 60, behind = [0, 0, 2000], side = [2000, 0, 0];
  for (const distance of [near, far]) {
    assert.deepEqual(spread(rule, distance, behind), [1, 1], 'full phase');
    assert.deepEqual(spread(rule, distance, side), [0, 0], 'light from the side');
  }
  // The earlier rule asked every ray on its own and mixed both laws up close.
  const [least, most] = spread('smoothstep(.72, .97, dot(v, L))', near, behind);
  assert.ok(most === 1 && least < .01, `${least} to ${most}`);
});

// Enough of a page for the switch between the views of Venus.
function venusPanel(t, { clouds = true, views } = {}) {
  const before = globalThis.document, page = { activeElement: null };
  globalThis.document = page;
  t.after(() => { globalThis.document = before; });
  const node = (data = {}) => {
    const names = new Set(), attributes = {};
    return { dataset: data, disabled: false, hidden: false, textContent: '', attributes,
      classList: { toggle(name, on) { on ? names.add(name) : names.delete(name); }, contains: name => names.has(name) },
      setAttribute(name, value) { attributes[name] = value; }, getAttribute: name => attributes[name] ?? null,
      focus() { page.activeElement = this; } };
  };
  const state = { clouds };
  const buttons = Object.fromEntries(Object.keys(VENUS_VIEWS).map(id => [id, node({ venus: id })]));
  const label = node(), bar = node(), asked = [], shown = [], said = [];
  let press = null;
  Object.assign(bar, {
    contains: item => Object.values(buttons).includes(item), querySelectorAll: () => Object.values(buttons), querySelector: () => label,
    addEventListener: (type, run) => { press = run; }
  });
  const control = bindVenusView(bar, { say: words => said.push(words), hasClouds: () => state.clouds, onShow: () => shown.push(control.view), onView: async id => { asked.push(id); return views ? views(id) : id; } });
  async function click(id) {
    buttons[id].focus();
    press({ target: { closest: () => buttons[id] } });
    for (let i = 0; i < 5; i++) await null;
  }
  return { bar, buttons, label, control, asked, shown, said, click, state, focus: () => page.activeElement };
}

test('Without its cloud map Venus is called an illustration and offers no ultraviolet view', async t => {
  const panel = venusPanel(t, { clouds: false });
  panel.control.show();
  assert.equal(solarEvidence('venus', 'failed', 'true', panel.control.view).kind, 'illustration');
  assert.deepEqual(Object.values(panel.buttons).map(b => b.disabled), [false, true, false]);
  await panel.click('ultraviolet');
  assert.deepEqual(panel.asked, []);
  // The radar view has a map of its own.
  await panel.click('radar');
  assert.equal(panel.shown.at(-1), 'radar', 'the card hears of the view on screen');
  await panel.click('natural');
  assert.equal(panel.shown.at(-1), 'natural');
  // A later visit found the map.
  panel.state.clouds = true;
  panel.control.show();
  assert.equal(panel.buttons.ultraviolet.disabled, false);
  await panel.click('ultraviolet');
  assert.equal(panel.shown.at(-1), 'ultraviolet');
  // The evidence line names each view. The switch adds no second sentence about it.
  assert.deepEqual([panel.label.textContent, panel.label.hidden, panel.said], ['', true, ['Loading the radar map.']]);
});

test('The card of Venus names the class of the view on screen, not that of the last frame', async t => {
  const hud = (await text('src/hud.js')).replaceAll('\r\n', '\n'), cut = (first, after) => hud.slice(hud.indexOf(first), hud.indexOf(after, hud.indexOf(first)));
  const panel = venusPanel(t), el = { solVenusView: panel.bar, solHighlight: {}, solSummary: {} }, classes = [];
  // The engine: the radar map has arrived, the map of the clouds has failed.
  let view = 'natural';
  const pictureState = () => view === 'radar' ? 'ready' : 'failed';
  const card = Function('el', 'callbacks', 'bindVenusView', 'evidence', 'missingNote', 'resolveSolarInfo', 'solarEvidence', 'showEvidenceClass', 'showFacts', `
    let activeSolarKey = 'venus', solarImage, solarLacks = '', solarMeasured = false;
    const $ = () => null, say = () => {}, getGlobalStarFilter = () => 'true', syncFilterBars = () => {}, sunCoronaSource = () => '';
    ${cut('  const solarView = ', '  function setSolarOrbitPaused(')}
    ${cut('  function showSolarText() {', '  const SUN_CORONA_TAGS = {')}
    ${cut('  const viewPanel = ', '  function hideSolarCard() {')}
    return { frame: image => updateSolarImage('venus', image) };`)(
    el, { missingPart: () => 'map', clearSky: () => false, pictureState, onVenusView: async id => view = id }, bindVenusView, { setSolar() {} }, missingNote,
    key => SOLAR_INFO[key], solarEvidence, (node, info) => classes.push(info.kind), () => {});
  const heard = () => classes.splice(0).filter((kind, i, all) => kind !== all[i - 1]);
  card.frame(pictureState());
  assert.deepEqual(heard(), ['illustration']);
  for (const [id, kind] of [['radar', 'measurement'], ['natural', 'illustration'], ['radar', 'measurement']]) {
    const before = view === 'radar' ? 'measurement' : 'illustration';
    await panel.click(id);
    // While the radar map is on its way the card may repeat the class of the view that is still there.
    assert.deepEqual(heard().filter(item => item !== before), [kind], id);
    card.frame(pictureState());
    assert.deepEqual(heard(), [], 'the next frame finds nothing new');
  }
});

test('A radar map that fails leaves the view and its label in place', async t => {
  let answer = null;
  const panel = venusPanel(t, { views: id => id === 'radar' ? answer : id });
  panel.control.show();
  await panel.click('radar');
  assert.match(panel.label.textContent, /could not be loaded\. Select it again/);
  assert.equal(panel.label.hidden, false);
  assert.equal(panel.said.at(-1), panel.label.textContent, 'a screen reader hears it through the one status line');
  assert.equal(panel.buttons.natural.attributes['aria-pressed'], 'true');
  assert.equal(panel.buttons.radar.attributes['aria-pressed'], 'false');
  // The cloud map arrives only now. The note stays, and it is not read out a second time.
  const heard = panel.said.length;
  panel.control.show();
  assert.match(panel.label.textContent, /could not be loaded\. Select it again/);
  assert.deepEqual([panel.label.hidden, panel.said.length], [false, heard]);
  answer = 'radar';
  await panel.click('radar');
  assert.equal(panel.buttons.radar.attributes['aria-pressed'], 'true');
  assert.deepEqual([panel.label.textContent, panel.label.hidden], ['', true]);
  assert.deepEqual(new Set(panel.shown.slice(0, -1)), new Set(['natural']), 'a map on its way does not change the card');
  assert.equal(panel.shown.at(-1), 'radar');
  // The next card is about another body. Venus may not change its words.
  const before = panel.shown.length;
  panel.control.leave();
  for (let i = 0; i < 5; i++) await null;
  assert.equal(panel.shown.length, before);
  assert.deepEqual(panel.asked, ['radar', 'radar', 'natural']);
});

test('The buttons for the views of Venus keep the focus', async t => {
  const panel = venusPanel(t);
  panel.control.show();
  for (const id of ['radar', 'ultraviolet', 'natural']) {
    await panel.click(id);
    assert.equal(panel.focus(), panel.buttons[id]);
  }
  document.activeElement = 'elsewhere';
  await panel.click('radar');
  document.activeElement = 'elsewhere';
  panel.control.leave();
  await null;
  assert.equal(panel.focus(), 'elsewhere');
});

test('Choosing the planet in view again asks for its missing map and leaves the camera alone', async () => {
  const engine = await text('src/engine.js'), start = engine.indexOf('    // Re-clicking the body'), end = engine.indexOf("    if (mode !== 'free') setMode('free');", start);
  assert.ok(start > 0 && end > start);
  // The branch knows nothing of the camera here, so it would fail if it moved the view.
  const choose = async (which, { recenter = false, freeGlide = null } = {}) => {
    const log = [], note = name => (...values) => { log.push(name + ' ' + values[0]); };
    const way = await Function('which', 'opts', 'freeGlide', 'solar', 'hud', 'readyForVisit', `return (async () => {
      const isSolarStop = true, isSolarOverview = false, wasFreeSolar = true, activeSceneKey = 'solar', solarFocus = { key: 'neptune' };
      const isCosmic = false, wasFreeCosmic = false, catalogueRow = null, nearby = null, chart = { cancel() {}, clear() {} }, focusNeighbour = null;
      const showVisit = () => {}, chartUI = { dismiss() {} }, trail = [], realGalaxiesVisible = false, pictureState = () => 'ready';
      let freeStopReqId = 0, openCaseReqId = 0, enteringStar = false;
      ${engine.slice(start, end)} return 'flight'; })();`)(which, { recenter }, freeGlide,
      { prepareBodyView: note('maps') }, { setActiveFreeStop: note('stop'), showSolarCard: note('card') }, async key => { note('visit')(key); return true; });
    return [way, ...log];
  };
  assert.deepEqual(await choose('neptune'), [undefined, 'maps neptune', 'stop neptune', 'card neptune']);
  // Any other choice is a flight, which prepares the maps of its destination.
  for (const [which, options] of [['uranus'], ['neptune', { recenter: true }], ['neptune', { freeGlide: {} }]]) {
    assert.deepEqual(await choose(which, options), ['flight', 'visit ' + which]);
  }
});

test('Every missing map or model is named and never called a measurement', () => {
  const solar = Object.keys(SOLAR_INFO).filter(key => /^[a-z]/.test(key) && !SOLAR_INFO[key].drawn);
  assert.ok(solar.length > 35);
  const craft = ['parker', 'iss', 'tess', 'jwst', 'roman', 'bennu', 'rosetta', 'juno', 'cassini', 'voyager'];
  for (const key of solar) {
    const model = craft.includes(key), note = missingNote(key, SOLAR_INFO[key].name, model ? 'model' : 'map');
    assert.match(note, / ha(?:s|ve) not arrived, so .* Each new visit asks for it again\.$/);
    assert.doesNotMatch(note, /measure|[<>:;\u2010-\u2015]/i);
    assert.ok(note.length <= 220, `${key}: ${note.length}`);
    assert.match(note, /^Illustration\. /);
  }
  assert.match(missingNote('juno', 'Juno', 'model'), /^Illustration\. The 3D model of Juno has not arrived, so a simple shape stands in\./);
  assert.match(missingNote('venus', 'Venus'), /plain disc .* The radar map is separate/);
  assert.notEqual(skyReading('venus').sections, skyReading('venus').sections, 'one card cannot change the next');
});

test('The card names a stand-in and takes the words away when the map arrives', async () => {
  const [hud, main, engine, evidence, page] = await Promise.all(['src/hud.js', 'src/main.js', 'src/engine.js', 'src/evidence.js', 'index.html'].map(text));
  // The line with the class sits before the button that opens the details, so a closed card shows it.
  const card = page.slice(page.indexOf('id="solarCard"'), page.indexOf('id="solExtras"'));
  assert.ok(card.indexOf('id="solClass"') > 0 && card.indexOf('id="solClass"') < card.indexOf('btnSolDetails'));

  // Run the functions of the panel itself with a small page around them.
  const words = hud.slice(hud.indexOf('  function showSolarText() {'), hud.indexOf('  const SUN_CORONA_TAGS = {'));
  const late = hud.slice(hud.indexOf('  const solarView = '), hud.indexOf('  function setSolarOrbitPaused('));
  const el = Object.fromEntries(['solHighlight', 'solSummary', 'solStats'].map(id => [id, { textContent: '', hidden: false }]));
  const told = [], parts = {}, clear = new Set(), measured = new Set(), seen = {}, neighbour = {};
  let venusShown = 0, venus = 'natural', jupiter = 'hubble', filter = 'true', photo = 'photo', shown, line;
  const rig = Function('el', 'callbacks', 'evidence', 'missingNote', 'viewSwitch', 'getGlobalStarFilter', 'sunCoronaSource', 'resolveSolarInfo', 'solarEvidence', '$', 'showEvidenceClass', 'syncFilterBars', 'showFacts',
    `let activeSolarKey = null, solarImage, solarLacks = '', solarMeasured = false; ${words} ${late}
    return { update: updateSolarImage, text: showSolarText, line: syncSolarClass, open(key) { activeSolarKey = key; solarImage = solarLacks = solarMeasured = undefined; } };`)(el,
    { missingPart: key => parts[key] ?? '', clearSky: key => clear.has(key), measured: key => measured.has(key) }, { setSolar: (...row) => told.push(row) }, missingNote,
    { venus: { get view() { return venus; }, show: () => venusShown++ }, jupiter: { get view() { return jupiter; }, show() {} } },
    () => filter, () => photo, key => neighbour[key] ?? SOLAR_INFO[key] ?? { name: key, highlight: '' }, solarEvidence, () => null, (node, info) => { shown = info?.kind; line = info?.text; }, () => {},
    (node, stats = []) => { node.textContent = stats.map(row => row.k + ' ' + row.v).join(', '); });
  // The view reports the state of the image and what the body lacks.
  const show = (key, state = parts[key] ? 'failed' : 'ready') => { if (seen.key !== key) rig.open(seen.key = key); rig.update(key, state); };
  for (const [key, part] of [['neptune', 'map'], ['io', 'map'], ['juno', 'model'], ['jupiter', '']]) {
    parts[key] = part;
    const info = SOLAR_INFO[key];
    show(key);
    if (part) assert.equal(shown, 'illustration', key);
    const note = part ? missingNote(key, info.name, part) : '';
    assert.deepEqual(told.at(-1), [key, info.name, note]);
    assert.equal(el.solHighlight.textContent, note || info.highlight || '');
    // The map arrives while the card is open.
    parts[key] = '';
    show(key);
    assert.deepEqual([told.at(-1), el.solHighlight.textContent], [[key, info.name, ''], info.highlight || ''], key);
    const calls = told.length;
    show(key);
    assert.equal(told.length, calls, 'nothing changes, nothing is written');
  }
  // Missing clouds do not change the class of either Earth, but the card says why the sky is clear.
  for (const key of ['earth_solar', 'earth']) {
    const info = SOLAR_INFO[key], { highlight } = info.views.clear;
    for (const missing of [true, false]) {
      clear[missing ? 'add' : 'delete'](key);
      show(key);
      assert.equal(shown, 'reconstruction', key);
      assert.equal(el.solHighlight.textContent, missing ? highlight : info.highlight);
      assert.deepEqual(told.at(-1), [key, info.name, missing ? highlight : '']);
    }
    // Without the ground as well, the card explains the plain disc and says nothing about the clouds.
    clear.add(key); parts[key] = 'map';
    show(key);
    assert.deepEqual([shown, el.solHighlight.textContent], ['illustration', missingNote(key, info.name, 'map')]);
    clear.delete(key); parts[key] = '';
  }
  assert.match(main, /clearSky: key => !!engine\?\.clearSky\?\.\(key\)/);
  // A neighbour galaxy brings its own words and numbers. They change when its measured map takes the place of the painted model.
  const cloud = structuredClone(SOLAR_INFO.LMC), drawn = new Map([['LMC', 17600]]);
  neighbour.LMC = cloud;
  for (const [part, state, stars, words] of [['awaited', 'loading', 'Points Model', /still on its way/], ['painted', 'failed', 'Points Model', /could not be loaded/], ['', 'ready', 'Gaia stars 17,600', /brightest stars in Gaia DR3/]]) {
    parts.LMC = part;
    describeNeighbours({ LMC: cloud }, part ? new Map() : drawn, false, new Set(part === 'awaited' ? ['LMC'] : []));
    show('LMC', state);
    assert.deepEqual([shown, line], [part ? 'illustration' : 'reconstruction', solarEvidence('LMC', state).text]);
    assert.match(el.solHighlight.textContent, words);
    assert.equal(el.solHighlight.textContent, cloud.highlight);
    assert.ok(el.solStats.textContent.endsWith(stars), el.solStats.textContent);
    assert.deepEqual(told.at(-1), ['LMC', cloud.name, part && cloud.highlight]);
    const calls = told.length;
    show('LMC', state);
    assert.equal(told.length, calls, 'nothing changes, nothing is written');
  }
  // Measured rings and shadows are named only while they are on screen. Without them the field notes say what is missing.
  for (const key of ['saturn', 'mars', 'moon']) {
    const info = SOLAR_INFO[key], { highlight, without } = info.views.measured;
    assert.match(highlight, /measured/);
    assert.doesNotMatch(info.highlight, /measure|shadow/);
    for (const there of [false, true, false]) {
      measured[there ? 'add' : 'delete'](key);
      show(key);
      assert.deepEqual([shown, el.solHighlight.textContent, told.at(-1)], ['reconstruction', there ? highlight : info.highlight, [key, info.name, there ? '' : without]]);
      assert.equal(line, solarEvidence(key, 'ready', 'true', there ? 'measured' : '').text);
      assert.equal(/measured/.test(line), there, 'the evidence line arrives and leaves with them');
    }
    // A body without its map says that first. The notes name both, since they still explain heights and rings.
    parts[key] = 'map';
    show(key);
    assert.deepEqual([shown, el.solHighlight.textContent, told.at(-1)[2]], ['illustration', missingNote(key, info.name), missingNote(key, info.name) + ' ' + without]);
    delete parts[key];
  }
  assert.match(main, /measured: key => !!engine\?\.measured\?\.\(key\)/);
  // The Sun has a text for each filter and for each stand-in. Real spots and streamers are promised only with their images.
  const { sun } = SOLAR_INFO, sunny = () => [shown, el.solSummary.textContent, el.solHighlight.textContent], view = name => [sun.views[name].summary, sun.views[name].highlight];
  show('sun');
  assert.deepEqual(sunny(), ['reconstruction', sun.summary, sun.highlight]);
  for (filter of ['halpha', 'coronagraph']) { rig.open('sun'); show('sun'); assert.deepEqual(sunny(), ['illustration', ...view(filter)], filter); }
  parts.sun = 'photo';
  for (photo of ['loading', 'missing', 'pole']) {
    rig.open('sun');
    rig.update('sun', photo === 'missing' ? 'failed' : photo);
    assert.deepEqual(sunny(), ['illustration', ...view('corona_' + photo)], photo);
    assert.match(el.solSummary.textContent, /model/);
    assert.doesNotMatch(el.solSummary.textContent, /real|photographed/);
    assert.deepEqual(told.at(-1), ['sun', sun.name, el.solSummary.textContent + ' ' + el.solHighlight.textContent]);
  }
  // From very close or far away the disc is not covered. Its maps are a measurement.
  photo = 'open'; parts.sun = '';
  rig.update('sun', 'open');
  assert.deepEqual(sunny(), ['reconstruction', ...view('corona_open')]);
  assert.deepEqual(told.at(-1), ['sun', sun.name, '']);
  parts.sun = 'map';
  for (filter of ['true', 'halpha']) for (const [state, name] of [['loading', 'loading'], ['failed', 'missing'], ['stalled', 'missing']]) {
    rig.open('sun');
    rig.update('sun', state);
    assert.deepEqual(sunny(), ['illustration', ...view(filter + '_' + name)], filter + ' ' + state);
    assert.doesNotMatch(el.solSummary.textContent, /\bare real\b/);
  }
  filter = 'true'; parts.sun = '';
  show('sun');
  assert.deepEqual(sunny(), ['reconstruction', sun.summary, sun.highlight]);
  // The words about Venus follow the view on screen. Only two of its views show the clouds.
  const clouds = SOLAR_INFO.venus, ground = clouds.views.radar.highlight;
  assert.match(clouds.highlight, /Akatsuki images behind this map/);
  assert.ok(/Magellan/.test(ground) && !/Akatsuki|behind this map/.test(ground));
  for (const missing of ['', 'map']) for (venus of ['natural', 'radar', 'ultraviolet', 'radar', 'natural']) {
    parts.venus = missing;
    show('venus');
    rig.text();
    const note = missing && venus !== 'radar' ? missingNote('venus', clouds.name) : '';
    assert.deepEqual([el.solSummary.textContent, el.solHighlight.textContent], [clouds.summary, note || (venus === 'radar' ? ground : clouds.highlight)], venus);
    assert.deepEqual(told.at(-1), ['venus', clouds.name, note]);
  }
  // The map of the clouds arrives while the radar view is open. Its words stay, but the ultraviolet button has to hear of it.
  venus = 'radar'; parts.venus = 'map';
  show('venus', 'ready');
  for (const [missing, more] of [['map', 0], ['', 1], ['', 0]]) {
    const before = venusShown;
    parts.venus = missing;
    show('venus', 'ready');
    assert.equal(venusShown - before, more);
    assert.deepEqual([shown, el.solHighlight.textContent], ['measurement', ground]);
  }
  // The words about Jupiter follow the view too. The storm was pale when Cassini passed.
  for (const missing of ['', 'map']) for (jupiter of ['hubble', 'cassini', 'hubble']) {
    parts.jupiter = missing;
    show('jupiter', missing && jupiter === 'hubble' ? 'failed' : 'ready');
    rig.text(); rig.line();
    // The map by Cassini does not need the one by Hubble.
    const note = missing && jupiter === 'hubble' ? missingNote('jupiter', SOLAR_INFO.jupiter.name, missing) : '';
    assert.equal(el.solHighlight.textContent, note || (jupiter === 'cassini' ? SOLAR_INFO.jupiter.views.cassini.highlight : SOLAR_INFO.jupiter.highlight));
    if (!note) assert.deepEqual([shown, line], ['reconstruction', solarEvidence('jupiter', 'ready', 'true', jupiter).text]);
  }
  parts.jupiter = '';
  assert.match(SOLAR_INFO.jupiter.views.cassini.highlight, /pale/);
  assert.match(hud, /onShow: \(\) => \{\s+solarImage = callbacks\.pictureState\?\.\(key\) \?\? solarImage;\s+showSolarText\(\);\s+syncSolarClass\(\);\s+\}/);
  assert.match(main, /pictureState: key => engine\?\.pictureState\?\.\(key\)/);
  assert.match(engine, /\n    pictureState,\n/);
  assert.match(hud, /hasClouds: key => !callbacks\.missingPart\?\.\(key\)/);
  assert.match(evidence, /sections=\[\{heading:'What is missing',text:substitute\},\.\.\.solar\.sections\]/);
  assert.match(main, /missingPart: key => engine\?\.missingPart\?\.\(key\) \?\? ''/);
  // A request on its way counts as well for the globe of Earth. Gaia is drawn in code and lacks nothing.
  const lacks = Function('solar', 'pictureState', 'cosmic', 'return ' + engine.match(/missingPart: (key => \{[\s\S]*?\n    \}),/)[1]);
  const states = { earth: 'stalled' }, part = lacks({ missingPart: (key, waiting) => waiting && key === 'mars' ? 'map' : '' }, key => states[key], { neighbourPart: key => key === 'M31' ? 'awaited' : '' });
  assert.deepEqual(['gaia', 'earth', 'mars', 'venus', 'M31', 'M33'].map(part), ['', 'map', 'map', '', 'awaited', '']);
  delete states.earth;
  assert.equal(part('earth'), '');
  // The map of a neighbour galaxy counts like the images of a planet.
  const picture = Function('NEIGHBOUR_MAPS', 'cosmic', 'earthGaia', 'solar', engine.match(/\n  function pictureState\(key\) \{[\s\S]*?\n  \}/)[0] + '\n  return pictureState;');
  const galaxies = { LMC: 'awaited', SMC: 'painted', M31: '' };
  assert.deepEqual(['LMC', 'SMC', 'M31', 'mars'].map(picture(NEIGHBOUR_MAPS, { neighbourPart: key => galaxies[key] }, null, { getImageState: () => 'stalled' })), ['loading', 'failed', 'ready', 'stalled']);
  assert.match(hud, /painted:id=>!!callbacks\.missingPart\?\.\(id\)/);
  assert.match(evidence, /if\(solar&&substitute&&!standIn\(id\)\)/);
});

test('The panel and the caption name the contrast that the scene applies', async () => {
  const scene = await text('src/scene-solar.js');
  for (const [key, factor] of [['uranus', 1.5], ['neptune', 2]]) {
    assert.ok(ICE_GIANTS[key].caption.endsWith(`contrast raised ${factor} times`) && scene.includes(`[${factor}, ${factor}, ${factor}]`), key);
  }
  assert.match(VENUS_VIEWS.ultraviolet.caption, /contrast raised 1\.7 times/);
  assert.match(VENUS_VIEWS.natural.caption, /a third of the ultraviolet contrast/);
  assert.match(VENUS_VIEWS.radar.caption, /simulated.*\beven\b/);
});

test('A missing or changed colour table stops the script before it writes a map', { skip: !sharp && 'sharp is not installed' }, async t => {
  const folder = await mkdtemp(join(tmpdir(), 'venus-tables-'));
  t.after(() => rm(folder, { recursive: true }));
  const map = new URL('assets/planets/venus-uvi-1k.webp', root), before = await readFile(map);
  const run = () => spawnSync(process.execPath, ['scripts/pack-venus.mjs', 'clouds', '--frames=' + folder, '--colour=' + folder],
    { cwd: fileURLToPath(root), encoding: 'utf8', windowsHide: true });
  const missing = run();
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /CIE_xyz_1931_2deg\.csv/);
  await writeFile(join(folder, 'CIE_xyz_1931_2deg.csv'), '380,0,0,0');
  const changed = run();
  assert.notEqual(changed.status, 0);
  assert.match(changed.stderr, /CIE_xyz_1931_2deg\.csv differs from the credited source/);
  assert.ok((await readFile(map)).equals(before));
  // Both scripts read every input before they write.
  for (const script of ['pack-venus.mjs', 'pack-ice-giants.mjs']) {
    const code = await text('scripts/' + script), clouds = code.slice(Math.max(0, code.indexOf('async function clouds(')));
    const write = script === 'pack-venus.mjs' ? clouds.indexOf('await save(') : clouds.indexOf('await writeFile(');
    const last = Math.max(...[...clouds.matchAll(/await (?:colour|source|colourMatrix)\(/g)].filter(m => m.index < clouds.indexOf('async function colour(', 1) || script !== 'pack-venus.mjs').map(m => m.index));
    assert.ok(write > 0 && last > 0 && last < write, `${script} reads after it writes`);
  }
});

test('The map scripts say which package they need when it is missing', () => {
  const hide = 'data:text/javascript,' + encodeURIComponent(`import { registerHooks } from 'node:module';
    registerHooks({ resolve(name, context, next) {
      if (name === 'sharp') throw Object.assign(Error('Cannot find package'), { code: 'ERR_MODULE_NOT_FOUND' });
      return next(name, context);
    } });`);
  for (const script of ['pack-ice-giants.mjs', 'pack-venus.mjs']) {
    const run = (...options) => spawnSync(process.execPath, [...options, 'scripts/' + script], { cwd: root, encoding: 'utf8', windowsHide: true });
    const missing = run('--import', hide);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /^This script needs the package sharp, version 0\.34\.5, and could not find it\. Nothing was written\.\s*$/);
    // With the package present the same call gets as far as its usage line.
    if (sharp) assert.match(run().stderr, new RegExp('Run node scripts/' + script));
  }
  assert.ok(imagery.includes('need the package Sharp 0.34.5'));
});
