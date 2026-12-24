import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindSaving, CALM, cardName, createCalm, createFlightCheck, createFlightDetail, dustShare, FLIGHT_LINES, gentleParts, pace, strongCard, within } from '../src/calm.js';

test('a view slows down, then stands still, and a voice keeps it moving', () => {
  assert.equal(pace({ acted: 0 }), 'full');
  assert.equal(pace({ acted: CALM.slow - 1 }), 'full');
  assert.equal(pace({ acted: CALM.slow }), 'half');
  assert.equal(pace({ acted: CALM.still }), 'still');
  assert.equal(pace({ acted: CALM.still, alive: true }), 'half');
  assert.equal(pace({ acted: CALM.still, busy: true }), 'full');
});
test('reading keeps the picture alive without speeding it up', () => {
  assert.equal(pace({ acted: CALM.still * 3, read: 100 }), 'half');
  assert.equal(pace({ acted: CALM.still * 3, read: CALM.still }), 'still');
});
test('the film slows down only where it moves slowly, and never stands still', () => {
  assert.equal(pace({ acted: 1e9, playing: true }), 'full');
  assert.equal(pace({ acted: 1e9, playing: true, gentle: true }), 'half');
});
test('saving energy means half the pictures everywhere but in a flight, and an earlier rest', () => {
  assert.equal(pace({ acted: 0, saving: true }), 'half');
  assert.equal(pace({ acted: 0, busy: true, saving: true }), 'half');
  assert.equal(pace({ acted: 0, playing: true, saving: true }), 'half');
  assert.equal(pace({ acted: 0, playing: true, swift: true, saving: true }), 'full');
  assert.equal(pace({ acted: 0, playing: true, swift: true, gentle: true, saving: true }), 'half');
  assert.equal(pace({ acted: 1e9, busy: true, swift: true, saving: true }), 'full');
  assert.equal(pace({ acted: CALM.savingStill, saving: true }), 'still');
});
test('a press speeds up, a passing pointer only wakes', () => {
  let time = 0, wakes = 0;
  const page = new EventTarget(), canvas = {};
  const calm = createCalm({ windowRef: page, canvas, now: () => time, onWake: () => wakes++ });
  const send = (type, more = {}) => page.dispatchEvent(Object.assign(new Event(type), more));
  time = CALM.still;
  assert.equal(calm.read({}), 'still');
  send('pointermove', { clientX: 5, clientY: 5, buttons: 0 });
  assert.equal(wakes, 1);
  assert.equal(calm.read({}), 'half');
  time += CALM.still;
  assert.equal(calm.read({}), 'still');
  send('pointermove', { clientX: 5, clientY: 5, buttons: 0 });
  assert.equal(wakes, 1, 'a move without a movement does not wake');
  send('pointerdown');
  assert.equal(wakes, 2);
  assert.equal(calm.read({}), 'full');
  time += CALM.slow;
  send('wheel');
  assert.equal(calm.read({}), 'half', 'scrolling a page is reading');
  calm.dispose();
  time += CALM.still;
  calm.read({});
  send('pointerdown');
  assert.equal(wakes, 2, 'nothing listens after dispose');
});
test('gentle parts keep clear of fast movements and are worth the change', () => {
  const parts = gentleParts(t => t > 10 && t < 12 || t > 15 && t < 16 ? 3 : .2, 30);
  assert.equal(parts.length, 2);
  assert.ok(parts[0][0] === .5 && Math.abs(parts[0][1] - 9.6) < .11, String(parts[0]));
  assert.ok(Math.abs(parts[1][0] - 16.5) < .11 && parts[1][1] === 29.5, String(parts[1]));
  assert.ok(within(parts, 5) && !within(parts, 11) && !within(parts, 13));
});
test('a flight draws fewer lines at once, a short turn changes nothing, and a rest brings all of them back', () => {
  const calls = [], stage = { adaptive: true, budget: { scale: 1, max: 1, ceiling: 1 }, quality(scale, auto) { calls.push(scale); this.budget.scale = scale; this.budget.ceiling = 1; this.adaptive = auto; } };
  const detail = createFlightDetail(stage), run = (n, ...a) => { for (let i = 0; i < n; i++) detail.update(a[0], 1 / 60, a[1]); };
  run(10, true); run(30, false);
  assert.deepEqual(calls, []);
  run(1, true, true);
  assert.deepEqual(calls, [FLIGHT_LINES]);
  assert.equal(stage.budget.ceiling, FLIGHT_LINES);
  run(60, true, true);
  // Something else asks for the full size in the middle of the flight.
  stage.quality(1, true);
  run(2, true, true);
  assert.equal(stage.budget.scale, FLIGHT_LINES);
  run(10, false);
  assert.equal(detail.soft, true);
  run(10, false);
  assert.equal(detail.soft, false);
  assert.equal(stage.budget.scale, 1);
  assert.equal(stage.budget.ceiling, 1);
});
test('a picture that is saved in the middle of a flight has all lines, and the flight goes on with fewer', () => {
  const stage = { adaptive: true, budget: { scale: 1, max: 1, ceiling: 1 }, quality(scale) { this.budget.scale = scale; this.budget.ceiling = 1; } };
  const detail = createFlightDetail(stage);
  assert.deepEqual([detail.full, detail.lines], [null, Infinity]);
  detail.update(true, 1 / 60, true);
  assert.deepEqual([detail.full, detail.lines, stage.budget.scale], [1, FLIGHT_LINES, FLIGHT_LINES]);
  detail.whole();
  assert.deepEqual([detail.full, detail.lines, stage.budget.scale], [null, Infinity, 1]);
  detail.update(true, 1 / 60, true);
  assert.equal(stage.budget.scale, FLIGHT_LINES);
});
test('a view that already draws fewer lines under load keeps its own size', () => {
  const stage = { adaptive: true, budget: { scale: .7, max: 1, ceiling: 1 }, quality() { assert.fail('no change wanted'); } };
  const detail = createFlightDetail(stage);
  for (let i = 0; i < 100; i++) detail.update(i < 50, 1 / 60, true);
  assert.equal(stage.budget.scale, .7);
});
const switchButton = () => { const attributes = {}, word = {}; return { lastElementChild: word, attributes, setAttribute(k, v) { attributes[k] = v; }, getAttribute: k => attributes[k], addEventListener(_, f) { this.click = f; } }; };

test('the switch tells the picture and is remembered', () => {
  const kept = new Map(), storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }, told = [];
  let button = switchButton();
  bindSaving(button, on => told.push(on), storage);
  button.click();
  assert.equal(button.attributes['aria-pressed'], 'true');
  assert.equal(button.lastElementChild.textContent, 'On');
  button = switchButton();
  bindSaving(button, on => told.push(on), storage);
  assert.deepEqual(told, [false, true, true]);
  // A browser without storage keeps the switch for this visit.
  button = switchButton();
  bindSaving(button, on => told.push(on), { getItem() { throw Error('private'); }, setItem() { throw Error('private'); } });
  button.click();
  assert.equal(told.at(-1), true);
});

test('only a strong graphics card of its own gets all pictures from the start', () => {
  for (const name of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce GTX 1650/PCIe/SSE2',
    'ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar', 'NVIDIA RTX A2000', 'AMD Radeon RX 6600M', 'AMD Radeon RX 580 Series', 'Radeon RX Vega 64',
    'AMD Radeon Pro 5500M', 'AMD Radeon PRO W6800', 'Intel(R) Arc(TM) A770 Graphics', 'Intel(R) Arc(TM) B580 Graphics', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)'])
    assert.equal(strongCard(name), true, name);
  for (const name of ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001900) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon(TM) RX Vega 10 Graphics', 'AMD Radeon 780M Graphics',
    'AMD Radeon(TM) 890M', 'Radeon R9 200 Series, or similar', 'Intel(R) UHD Graphics 620', 'Intel(R) Iris(R) Xe Graphics', 'Intel(R) Arc(TM) Graphics', 'Intel(R) Arc(TM) 140V GPU (16GB)',
    'Intel(R) Arc(TM) B390 GPU', 'NVIDIA GeForce MX150', 'NVIDIA GeForce GT 710', 'NVIDIA GeForce GTX 650', 'Apple M2', 'Apple GPU', 'Adreno (TM) 740', 'Mali-G715',
    'Google SwiftShader', 'Microsoft Basic Render Driver', '', null, undefined])
    assert.equal(strongCard(name), false, String(name));
});

test('the card is asked by its full name first, and a browser that refuses has no name', () => {
  assert.equal(cardName({ RENDERER: 1, getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 2 }), getParameter: id => id === 2 ? 'full' : 'short' }), 'full');
  assert.equal(cardName({ RENDERER: 1, getExtension: () => null, getParameter: () => 'short' }), 'short');
  assert.equal(cardName({ getExtension() { throw Error('no'); } }), '');
  assert.equal(cardName(null), '');
});

test('the choice of the page holds until somebody uses the switch', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, button = switchButton(), told = [];
  bindSaving(button, on => told.push(on), storage, true);
  assert.deepEqual([told, store.size], [[true], 0], 'A choice of the page is not kept');
  button.click();
  bindSaving(switchButton(), on => told.push(on), storage, true);
  assert.deepEqual(told, [true, false, false]);
});

test('The dust has fewer lines in motion and half of them where the page saves energy', () => {
  assert.equal(dustShare(false), 1);
  assert.ok(dustShare(true) < 1 && dustShare(true) > dustShare(true, true));
  assert.equal(dustShare(false, true), .5);
  assert.equal(dustShare(true, true), .5);
});
test('a device that draws the flights evenly keeps all pictures, any other one the steady 30', () => {
  const fly = (check, ms, n = 200) => { for (let i = 0; i < n; i++) check.read(true, typeof ms === 'function' ? ms(i) : ms); check.read(false, 0); return check.even; };
  assert.equal(fly(createFlightCheck(), 16.7), true);
  // The first pictures of a flight and single late ones do not count.
  assert.equal(fly(createFlightCheck(), i => i < 18 ? 50 : i % 20 ? 16.7 : 33.4), true);
  assert.equal(fly(createFlightCheck(), i => i % 2 ? 16.7 : 33.4), false);
  const slow = createFlightCheck(); fly(slow, 33.4); assert.equal(fly(slow, 16.7), false);
  // Flights that are too short for a verdict, and pauses, say nothing.
  const short = createFlightCheck(); for (let i = 0; i < 9; i++) fly(short, 40, 30); assert.equal(short.even, true);
  assert.equal(fly(createFlightCheck(), 500), true);
});
test('a paused film comes to rest in its flights too', () => {
  const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8'), line = engine.match(/swift=flightCheck\.even&&\((.*)\);/)[1];
  const swift = new Function('mode', 'isPaused', 'time', "const inParts=()=>true,storyFilm={},freeGlide=null,hop=null,enteringStar=false,landing=null,leaving=null; return " + line);
  assert.equal(swift('film', false, 40), true);
  assert.equal(swift('film', true, 40), false);
  assert.equal(pace({ acted: CALM.still, swift: swift('film', true, 40) }), 'still');
});
