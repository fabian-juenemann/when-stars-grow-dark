import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareOpening } from '../src/prologue.js';
import { openingHalo, openingIntensity, openingAccents } from '../src/opening-sky.js';

const load = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
const catalogue = load('walkable_1914_public').stars;
const changing = openingAccents(catalogue).length;

// Keep the real opening controller, visit filter and event listeners. Only
// stand in for the browser, animation timer and device in these unit tests.
function scene(t, query = 'intro=1', reduced = false, { seen, unsupported, device } = {}) {
  const values = new Map(), nodes = new Map(), calls = [], choices = [], motions = [];
  const doc = new EventTarget();
  class Button extends EventTarget {
    constructor(id) {
      super();
      this.id = id;
      this.children = [];
      this.attributes = new Map();
      if (id === 'app' || id === 'startGate') this.setAttribute('inert', '');
      if (id === 'gatePrepWrap') this.setAttribute('aria-live', 'off');
      this.hidden = ['startGate', 'openingChoice', 'prologue'].includes(id);
      this.style = { setProperty() {} };
      this.dataset = {};
      this.clientWidth = 390;
      this.clientHeight = 844;
      const classes = new Set();
      this.classList = {
        add: (...keys) => keys.forEach(k => classes.add(k)),
        remove: (...keys) => keys.forEach(k => classes.delete(k)),
        contains: k => classes.has(k),
        toggle: (k, on) => on ? classes.add(k) : classes.delete(k)
      };
    }
    getContext() {
      return { setTransform() {}, fillRect() {}, drawImage() {},
        createRadialGradient: () => ({ addColorStop() {} }) };
    }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.get(k); }
    removeAttribute(k) { this.attributes.delete(k); }
    append(...items) { this.children.push(...items); }
    prepend(...items) { for (const item of items) item.host = this.id; }
    after(item) { item.host = 'prologue'; }
    replaceChildren() { this.children = []; }
    focus() { doc.activeElement = this; }
    click() { this.dispatchEvent(new Event('click')); }
    animate(frames, options) {
      const job = { node: this, frames, options, pause() {}, play() {}, cancel() { this.cancelled = true; } };
      motions.push(job);
      return job;
    }
  }
  if (unsupported) Button.prototype.animate = undefined;
  if (seen) values.set('gaia_opening_seen_v1', '1'); // the mark that 2.0 left in the browser
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, new Button(id));
    return nodes.get(id);
  };
  Object.assign(doc, { body: get('body'), getElementById: get, createElement: tag => new Button(tag) });
  const window = new EventTarget();
  window.localStorage = { getItem: k => values.get(k), setItem: (k,v) => values.set(k,v) };
  const globals = { document: doc, window, Element: Button, devicePixelRatio: 2,
    matchMedia: () => ({ matches: reduced }) };
  for (const [key, value] of Object.entries(globals)) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else delete globalThis[key];
    });
  }
  const audio = device || {
    ctx: { state: 'running' },
    getMix: () => ({ musicEnabled: true, music: .7, enabled: false }),
    openScoreChannel() { calls.push('requested'); return null; }
  };
  const opening = prepareOpening(new URLSearchParams(query), true)({
    audio, catalogue, menu: choice => {
      assert.equal(get('app').getAttribute('inert'), '');
      assert.equal(get('startGate').getAttribute('inert'), undefined);
      assert.equal(get('gatePrepWrap').getAttribute('aria-live'), 'polite');
      get('startGate').hidden = false;
      get('btnGateSound').setAttribute('aria-pressed', !!choice);
      choices.push(choice);
    }
  });
  const key = (key, shiftKey = false) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key, shiftKey });
    window.dispatchEvent(event);
  };
  return { calls, choices, get, motions, values, key, doc, window, opening };
}

test('A visit waits for a decision even on an already unlocked output device', t => {
  const { get, doc, key, window, motions, calls, values } = scene(t);
  assert.equal(get('openingChoice').hidden, false);
  assert.equal(get('app').getAttribute('inert'), '');
  assert.equal(get('startGate').getAttribute('inert'), '');
  assert.equal(get('gatePrepWrap').getAttribute('aria-live'), 'off');
  assert.match(get('prologue').getAttribute('aria-label'), /When Stars Grow Dark/);
  assert.equal(get('openingLights').children.length, changing);
  assert.equal(get('openingWords').children.length, 0);
  key('m');
  key(' ');
  window.dispatchEvent(new Event('pagehide'));
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(motions.length, 0);
  assert.equal(calls.length, 0);
  assert.equal(values.size, 0);
  key('Tab');
  assert.equal(doc.activeElement.id, 'openingWithSound');
  key('Tab', true);
  assert.equal(doc.activeElement.id, 'openingQuiet');
  key('Tab');
  assert.equal(doc.activeElement.id, 'openingWithSound');
});

test('Silent entry keeps the same stars and fixed title, even after replay', t => {
  const { get, key, motions, calls, choices, opening } = scene(t);
  const before = [...get('openingLights').children];
  const title = get('openingTitle');
  get('openingQuiet').click();
  get('openingWithSound').click();
  assert.equal(get('openingChoice').hidden, true);
  assert.equal(get('openingWords').children.length, 5);
  assert.equal(calls.length, 0);
  const clocks = motions.filter(m => m.node === title);
  assert.equal(clocks.length, 1);
  assert.ok(clocks[0].frames.every(frame => !('transform' in frame)));
  assert.equal(clocks[0].frames.at(-1).opacity, 1);
  clocks[0].onfinish({ type: 'finish' });
  assert.equal(title.host, 'startGate');
  assert.equal(get('openingField').host, 'startGate');
  assert.equal(get('startGate').dataset.in, 'title');
  assert.ok(motions.every(m => m.cancelled));
  assert.deepEqual(choices, [false]);
  get('btnGateIntro').click();
  assert.equal(get('openingChoice').hidden, true);
  assert.equal(get('openingTitle').host, 'prologue');
  key('Escape');
  assert.equal(get('startGate').dataset.in, 'still');
  assert.ok(before.every((star, i) => get('openingLights').children[i] === star));
  assert.equal(calls.length, 0);
  opening.leave(false);
  assert.ok(get('openingSky').width > 1);
  opening.releaseBackdrop();
  assert.equal(get('openingSky').width, 1);
  assert.equal(get('openingLights').children.length, 0);
});

test('A failed sound request can be retried without losing the opening', t => {
  const { get, calls, choices } = scene(t);
  get('openingWithSound').click();
  assert.equal(calls.length, 1);
  assert.match(get('openingNotice').textContent, /unavailable/);
  assert.equal(get('openingSound').dataset.audible, 'false');
  get('openingSound').click();
  assert.equal(calls.length, 2);
  get('openingSkip').click();
  assert.equal(choices.length, 1);
  assert.equal(get('startGate').hidden, false);
});

test('Escape from the choice skips silently without starting a clock', t => {
  const { get, key, motions, calls, choices } = scene(t);
  key('Escape');
  get('openingWithSound').click();
  assert.deepEqual(choices, [false]);
  assert.equal(calls.length, 0);
  assert.equal(motions.length, 0);
  assert.equal(get('openingChoice').hidden, true);
});

test('A shared menu link creates a still sky and does not prompt for sound', t => {
  const { get, calls, motions } = scene(t, 'intro=0');
  assert.equal(get('openingChoice').hidden, true);
  assert.equal(get('openingTitle').host, 'startGate');
  assert.equal(get('openingLights').children.length, changing);
  assert.equal(get('startGate').dataset.in, 'still');
  assert.equal(motions.length + calls.length, 0);
});

test('Reduced motion removes the sky zoom and delayed menu entrance', t => {
  const { get, motions } = scene(t, 'intro=1', true);
  get('openingQuiet').click();
  const field = motions.find(m => m.node === get('openingField'));
  assert.ok(field.frames.every(frame => frame.transform === 'none'));
  motions.find(m => m.node === get('openingTitle')).onfinish({ type: 'finish' });
  assert.equal(get('startGate').dataset.in, 'still');
});

test('Stronger light cues retain the order and direction of the measured changes', () => {
  const levels = openingAccents(catalogue).map(a => a.g).sort((a, b) => a - b);
  for (const g of levels) {
    assert.equal(openingIntensity(g) > openingIntensity(1), g > 1);
    assert.equal(openingHalo(g) > openingHalo(1), g > 1);
  }
  levels.forEach((g, i) => assert.ok(!i || openingHalo(g) >= openingHalo(levels[i - 1])));
  assert.equal(openingHalo(1), 1);
  assert.ok(openingHalo(10000) <= 2.2);
  assert.ok(openingHalo(.0001) >= .34);
});

test('The opening plays again for a returning visitor and leaves no mark in the browser', t => {
  const { get, values } = scene(t, '', false, { seen: true });
  assert.equal(get('openingChoice').hidden, false);
  assert.equal(get('startGate').getAttribute('inert'), '');
  assert.equal(values.size, 1);
});

for (const [visit, reduced, options] of [
  ['reduced motion by default', true, {}],
  ['a browser without element animation', false, { unsupported: true }]
]) {
  test('The menu is available immediately for ' + visit, t => {
    const { get, motions, choices } = scene(t, '', reduced, options);
    assert.equal(get('startGate').hidden, false);
    assert.equal(get('startGate').getAttribute('inert'), undefined);
    assert.equal(get('gatePrepWrap').getAttribute('aria-live'), 'polite');
    assert.equal(get('openingTitle').host, 'startGate');
    assert.equal(get('openingChoice').hidden, true);
    assert.equal(get('btnGateIntro').hidden, !!options.unsupported);
    assert.equal(motions.length, 0);
    assert.equal(choices.length, 1);
  });
}

test('The opening and menu share one scheduled transition on an unlocked device', async t => {
  const starts = [], stops = [];
  const gain = { cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} };
  const makeSource = name => ({
    context, loopStart: 0, loopEnd: 60, playbackRate: {}, connect: output => output,
    start: when => starts.push([name, when]), stop: () => stops.push(name)
  });
  const context = {
    state: 'running', currentTime: 0, decodeAudioData: async () => ({}),
    createBufferSource: () => makeSource('opening'), createGain: () => ({ gain, connect() {} })
  };
  const device = {
    ctx: context, getMix: () => ({ musicEnabled: true, music: .7, enabled: false }),
    prepareScore: async () => ({ duration: 60 }),
    openScoreChannel: () => ({ context, resume: Promise.resolve(), menuLoop: () => makeSource('menu'), release() {} })
  };
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) }));
  const { get, motions, opening } = scene(t, 'intro=1', false, { device });
  assert.equal(starts.length, 0);
  get('openingWithSound').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(starts.map(s => s[0]), ['opening', 'menu']);
  const title = motions.find(m => m.node === get('openingTitle'));
  context.currentTime = (title.options.delay + title.options.duration) / 1000;
  assert.ok(starts[1][1] > 0 && starts[1][1] < context.currentTime);
  title.onfinish({ type: 'finish' });
  assert.equal(starts.length, 2);
  assert.ok(!stops.includes('menu'));
  assert.equal(get('btnGateMusic').hidden, true);
  opening.leave(true);
  opening.releaseBackdrop();
  assert.ok(stops.includes('menu'));
  get('btnGateIntro').click();
  assert.equal(get('prologue').hidden, true);
});

test('Heavy work behind the opening waits for its fades and for nothing else', async t => {
  const { get, motions, key, opening } = scene(t);
  const state = async promise => {
    let done = false;
    void promise.then(() => { done = true; });
    await new Promise(next => setImmediate(next));
    return done;
  };
  assert.equal(await state(opening.calm()), true, 'The sound choice stands still');
  get('openingQuiet').click();
  const clock = motions.find(m => m.node === get('openingTitle'));
  const at = async seconds => { clock.currentTime = seconds * 1000; return state(opening.calm()); };
  assert.equal(await at(1), true, 'The first line stands');
  assert.equal(await at(3.8), false, 'The first line is about to fade');
  assert.equal(await at(6), true, 'The second line stands');
  assert.equal(await at(13.6), false, 'A star is brightening');
  assert.equal(await at(24), false, 'The sky is moving');
  get('openingPause').click();
  assert.equal(await at(24), true, 'A paused opening stands still');
  get('openingPause').click();
  const waiting = opening.calm();
  assert.equal(await state(waiting), false);
  key('Escape');
  await waiting;
  assert.equal(await state(opening.calm()), true, 'The start menu stands still');
});

test('A failed start closes a running opening', t => {
  const { get, motions, doc, opening } = scene(t);
  get('openingQuiet').click();
  opening.releaseBackdrop();
  assert.equal(get('prologue').hidden, true);
  assert.equal(doc.body.classList.contains('opening-active'), false);
  assert.ok(motions.every(m => m.cancelled));
});
