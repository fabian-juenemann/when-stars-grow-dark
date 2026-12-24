// Run node --test scripts/test-proxima-card.mjs offline. A small stand-in for the DOM is enough.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProximaViews, proximaWords } from '../src/proxima-card.js';
import { PROXIMA_VIEWS, getProximaView, getShownProximaView, setProximaView, setProximaClouds, hasProximaClouds, setProximaClimateLoader, ensureProximaClimate,
  proximaClimate, stepProximaClimate } from '../src/proxima-climate.js';
import { PROXIMA_TEXT, PROXIMA_STATE_TEXT } from '../src/proxima-texts.js';
import { IMAGE_LIMIT } from '../src/evidence-class.js';
import { skyReading } from '../src/sky-reading.js';

class Node {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attributes = {}; this.dataset = {}; this.listeners = {}; this.hidden = false; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(type, call) { this.listeners[type] = call; }
  closest(tag) { return this.tagName === tag.toUpperCase() ? this : null; }
  classList = { on: new Set(), toggle: (name, on) => on ? this.classList.on.add(name) : this.classList.on.delete(name) };
}
const document = { createElement: tag => new Node(tag) };
const all = node => [node, ...node.children.flatMap(all)];
const words = node => all(node).filter(n => !n.hidden).map(n => n.textContent).join(' ');
const world = { id: 'pb', name: 'Proxima b', stats: [{ k: 'Min. mass', v: '1.055 M⊕' }], tagline: 'one', note: 'two', highlight: 'three' };

test('The card names the view on screen and keeps the measured facts', async t => {
  t.mock.method(console, 'warn', () => {});
  setProximaClimateLoader(async () => { throw Error('offline'); });
  await ensureProximaClimate(); // The rock is drawn without the file.
  let calls = 0;
  const { root, sync } = createProximaViews({ document, onChange: () => calls++ });
  const buttons = all(root).filter(n => n.dataset.proximaView), clouds = all(root).find(n => 'proximaClouds' in n.dataset);
  assert.deepEqual(buttons.map(b => b.dataset.proximaView), [...PROXIMA_VIEWS]);
  for (const button of buttons) {
    root.listeners.click({ target: button });
    stepProximaClimate(1);
    sync();
    const view = button.dataset.proximaView, card = proximaWords(world);
    assert.equal(getProximaView(), view);
    assert.deepEqual(buttons.map(b => b.attributes['aria-pressed']), PROXIMA_VIEWS.map(v => String(v === view)));
    assert.equal(card.stats, world.stats);
    assert.equal(card.tagline, PROXIMA_TEXT[view].tagline);
    // The line about the evidence stands above the block, which never repeats it.
    assert.doesNotMatch(words(root), /Hypothesis|simulation|Nobody/);
    for (const [, value] of PROXIMA_TEXT[view].stats) assert.ok(words(root).includes(value), value);
    assert.equal(clouds.hidden, view === 'rock');
    // Without maps the reading panel speaks of a plain sphere. The rock needs none.
    const text = skyReading('alphacen:pb'), all = [text.intro, ...text.sections.map(s => s.text)].join(' ');
    if (view === 'rock') assert.equal(text.intro, PROXIMA_TEXT.rock.intro);
    else {
      assert.match(all, /plain sphere stands in/);
      assert.match(all, /climate maps/);
      assert.doesNotMatch(all, /This view shows|Switch them off/);
    }
  }
  assert.equal(calls, 3);
  assert.deepEqual(proximaWords({ id: 'pd', note: 'd' }), { id: 'pd', note: 'd' });
  assert.equal(proximaWords(undefined), undefined);
});

test('The words change together with the planet, the button at once', () => {
  let told = 0;
  const { root, sync } = createProximaViews({ document });
  setProximaClimateLoader(async () => { throw Error('offline'); }, { changed: () => { told++; sync(); } });
  sync();
  // Nitrogen air stands on the planet.
  proximaClimate.uReveal.value = 1;
  const rock = all(root).find(n => n.dataset.proximaView === 'rock'), [, words0] = PROXIMA_TEXT.control.stats[0], [, words1] = PROXIMA_TEXT.rock.stats[0];
  assert.notEqual(words0, words1);
  root.listeners.click({ target: rock });
  assert.equal(rock.attributes['aria-pressed'], 'true');
  stepProximaClimate(0.1);
  assert.ok(proximaClimate.uReveal.value > 0);
  assert.deepEqual([getProximaView(), getShownProximaView(), proximaWords(world).tagline], ['rock', 'control', PROXIMA_TEXT.control.tagline]);
  assert.ok(words(root).includes(words0) && !words(root).includes(words1));
  assert.notEqual(skyReading('alphacen:pb').intro, PROXIMA_TEXT.rock.intro, 'the reading waits for the planet as well');
  const before = told;
  stepProximaClimate(1);
  assert.deepEqual([getShownProximaView(), proximaWords(world).tagline, told], ['rock', PROXIMA_TEXT.rock.tagline, before + 1]);
  assert.ok(words(root).includes(words1) && !words(root).includes(words0));
  setProximaClimateLoader(null);
});

test('The clouds have a switch, and buttons stay the same nodes when the words change', () => {
  const { root, sync } = createProximaViews({ document });
  const before = all(root).filter(n => n.tagName === 'BUTTON'), clouds = before.find(n => 'proximaClouds' in n.dataset);
  setProximaView('co2');
  sync();
  assert.equal(clouds.attributes['aria-checked'], 'true');
  root.listeners.click({ target: clouds });
  assert.equal(hasProximaClouds(), false);
  assert.equal(clouds.attributes['aria-checked'], 'false');
  assert.deepEqual(all(root).filter(n => n.tagName === 'BUTTON'), before);
  setProximaClouds(true);
});

test('The card says why the planet is plain while the maps load or when they are missing', async t => {
  const warn = console.warn;
  console.warn = () => {};
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  try {
    setProximaClimateLoader(async () => { throw Error('offline'); });
    const { root, sync } = createProximaViews({ document });
    assert.ok(words(root).includes(PROXIMA_STATE_TEXT.loading));
    const work = ensureProximaClimate();
    clock += IMAGE_LIMIT;
    assert.equal(sync(), PROXIMA_STATE_TEXT.stalled);
    assert.ok(words(root).includes(PROXIMA_STATE_TEXT.stalled));
    await work;
    sync();
    assert.ok(words(root).includes(PROXIMA_STATE_TEXT.failed));
    setProximaView('rock'); // The rock needs no file.
    sync();
    assert.ok(!words(root).includes(PROXIMA_STATE_TEXT.failed));
    assert.equal(sync(), '');
  } finally {
    console.warn = warn;
    setProximaClimateLoader(null);
  }
});

test('The panel follows the planet and never builds the block again', async () => {
  const hud = readFileSync(new URL('../src/hud.js', import.meta.url), 'utf8');
  const start = hud.indexOf('  // The block for the three views of Proxima b'), end = hud.indexOf('  function renderAlphaCenCard()', start);
  assert.ok(start > 0 && end > start);
  const placed = [], spoken = [], about = [], sounds = [], row = name => ({ before: node => { facts = [node.name, name]; } });
  let facts = null;
  const el = { caseIntro: { textContent: '' }, caseFacts: { name: 'facts' }, caseRatio: row('ratio'), caseClassSecond: row('second'),
    caseClassLine: { before: node => placed.push(node) } };
  let lines = 0, newClass = '', renewed = 0;
  const card = new Function('evidence', 'el', 'callbacks', 'createProximaViews', 'proximaWords', 'showAbout', 'syncCaseClass', 'say', 'currentCase', `
    let activeAcMode = 'pb';
    ${hud.slice(start, end)}
    return { showProximaViews, showAlphaWords, syncProximaCard, open: mode => { activeAcMode = mode; showProximaViews(mode === 'pb'); } };`)(
    { renewProxima() { renewed++; } }, el, { onUiSfx: name => sounds.push(name) }, options => createProximaViews({ ...options, document }), proximaWords,
    (title, parts) => about.push([title, ...parts]), () => { lines++; return newClass; }, text => spoken.push(text), { isAlphaCen: true, worlds: [world, { id: 'pd' }] });
  card.syncProximaCard(); // Another body is on the card, so nothing happens.
  assert.deepEqual([placed.length, lines, renewed], [0, 0, 1], 'an open reading hears of every change');
  setProximaClimateLoader(async () => { throw Error('offline'); }, { changed: () => card.syncProximaCard() });
  card.open('pb');
  card.showAlphaWords(proximaWords(world));
  assert.equal(el.caseIntro.textContent, PROXIMA_TEXT.control.tagline);
  const [root] = placed, buttons = all(root).filter(n => n.tagName === 'BUTTON'), rock = buttons.find(n => n.dataset.proximaView === 'rock');
  proximaClimate.uReveal.value = 1;
  root.listeners.click({ target: rock });
  // The button answers at once. The words wait for the planet, and nothing is said before.
  assert.equal(el.caseIntro.textContent, PROXIMA_TEXT.control.tagline);
  assert.deepEqual([rock.attributes['aria-pressed'], spoken, sounds], ['true', [], ['filter']]);
  const before = lines;
  newClass = 'Hypothesis. A bare rock.';
  stepProximaClimate(1);
  assert.equal(el.caseIntro.textContent, PROXIMA_TEXT.rock.tagline);
  assert.deepEqual(about.at(-1), ['About Proxima b', PROXIMA_TEXT.rock.note, PROXIMA_TEXT.rock.highlight]);
  assert.ok(lines > before);
  // The status line holds one message. A second one would take the place of the class.
  assert.equal(spoken.length, 1);
  assert.match(spoken[0], /^Proxima b\. .*dark rock.* Hypothesis\. A bare rock\.$/);
  newClass = '';
  // A visitor on another body hears nothing, and the same block comes back.
  card.open('pd');
  assert.equal(root.hidden, true);
  assert.deepEqual(facts, ['facts', 'ratio']);
  const quiet = spoken.length;
  setProximaView('co2');
  stepProximaClimate(1);
  assert.equal(spoken.length, quiet);
  card.open('pb');
  assert.deepEqual([placed.length, root.hidden], [1, false]);
  // The measured facts stand right before their own line, apart from the figures of the simulation.
  assert.deepEqual(facts, ['facts', 'second']);
  assert.deepEqual(all(root).filter(n => n.tagName === 'BUTTON'), buttons);
  setProximaClimateLoader(null);
});

test('The stage wears the climate, and the licence names the published maps', () => {
  const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const stage = read('src/stage-alpha-cen.js');
  assert.match(stage, /makeProximaB\(\{ geo, radius: 0\.078/);
  assert.doesNotMatch(stage, /eyeball/);
  for (const file of ['THIRD_PARTY_LICENSES.md']) {
    const text = read(file);
    assert.ok(text.includes('10.1089/ast.2017.1760') && text.includes('10.3847/1538-4365/aa7a06'), file);
  }
  assert.ok(read('ALPHA-CENTAURI.md').includes('b9e666094bed95a57c15e314e1d6238374b06d81e35dd81ab574fa91dc5becba'));
});
