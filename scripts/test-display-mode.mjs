// The start fills the screen unless the visitor chose otherwise, and a browser that refuses changes nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bindDisplayMode } from '../src/display-mode.js';

const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

// Only the browser is a stand-in: buttons, the page and its request for the whole screen.
function page(t, { native = true, refuse = false } = {}) {
  const nodes = new Map(), requests = [];
  class Node extends EventTarget {
    constructor() {
      super(); this.hidden = false; this.attributes = {}; this.text = { textContent: '' };
      const names = new Set(['has-gate']);
      this.classList = { toggle: (k, on) => on ? names.add(k) : names.delete(k), contains: k => names.has(k) };
    }
    querySelector() { return this.text; }
    setAttribute(k, v) { this.attributes[k] = v; }
    getClientRects() { return [1]; }
    focus() {}
    matches() { return false; }
    click() { this.dispatchEvent(new Event('click')); }
  }
  const get = id => nodes.get(id) ?? nodes.set(id, new Node()).get(id);
  const doc = Object.assign(new EventTarget(), { body: get('body'), documentElement: {}, getElementById: get, fullscreenElement: null });
  const change = on => { doc.fullscreenElement = on ? doc.documentElement : null; doc.dispatchEvent(new Event('fullscreenchange')); };
  if (native) {
    doc.documentElement.requestFullscreen = async () => { requests.push('enter'); if (refuse) throw new TypeError('refused'); change(true); };
    doc.exitFullscreen = async () => { requests.push('leave'); change(false); };
  }
  for (const [key, value] of Object.entries({ document: doc, matchMedia: () => ({ matches: false }), navigator: { userAgent: '' } })) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => saved ? Object.defineProperty(globalThis, key, saved) : delete globalThis[key]);
  }
  const display = bindDisplayMode(), gate = get('btnGateFull');
  return { display, gate, get, allow: () => { refuse = false; }, requests, change, shown: () => [gate.text.textContent, gate.attributes['aria-pressed']], cinema: () => get('body').classList.contains('cinema-view') };
}

test('The start asks for the whole screen in the same click, without a word before', async t => {
  const { display, requests, shown, get } = page(t);
  assert.deepEqual(shown(), ['Fullscreen: On', 'true']);
  assert.equal(get('btnFull').attributes['aria-pressed'], 'false', 'The button in the film shows what is on screen');
  void display.start();
  assert.deepEqual(requests, ['enter'], 'before any wait');
  await flush();
  assert.equal(get('btnFull').attributes['aria-pressed'], 'true');
});

test('Switched off on the start screen, the film stays in its window', async t => {
  const { display, gate, requests, shown } = page(t);
  gate.click(); await flush();
  assert.deepEqual([requests, shown()], [[], ['Fullscreen: Off', 'false']]);
  void display.start(); await flush();
  assert.deepEqual(requests, []);
  // Switched on again it fills the screen at once, and off again it leaves.
  gate.click(); await flush();
  gate.click(); await flush();
  assert.deepEqual([requests, shown()], [['enter', 'leave'], ['Fullscreen: Off', 'false']]);
});

test('The choice of the opening holds for the start screen and the film', async t => {
  const full = page(t);
  void full.display.start({ on: true, last: false }); await flush();
  assert.deepEqual([full.requests, full.shown()], [['enter'], ['Fullscreen: On', 'true']]);
  void full.display.start(); await flush();
  assert.deepEqual(full.requests, ['enter'], 'It is asked for once');
  const quiet = page(t);
  void quiet.display.start({ on: false, last: false }); void quiet.display.start(); await flush();
  assert.deepEqual([quiet.requests, quiet.shown()], [[], ['Fullscreen: Off', 'false']]);
});

test('Someone who left the whole screen with Escape is not put back into it', async t => {
  const { display, requests, shown, change } = page(t);
  void display.start({ on: true, last: false }); await flush();
  change(false);
  assert.deepEqual(shown(), ['Fullscreen: Off', 'false']);
  void display.start(); await flush();
  assert.deepEqual(requests, ['enter']);
});

test('A refused or missing whole screen hides no controls at the start, only on request', async t => {
  const refused = page(t, { refuse: true });
  void refused.display.start(); await flush();
  assert.deepEqual([refused.requests, refused.cinema()], [['enter'], false]);
  refused.get('btnFull').click(); await flush();
  assert.deepEqual([refused.requests, refused.cinema()], [['enter', 'enter'], true], 'It is asked for again before the page hides its controls');
  const without = page(t, { native: false });
  assert.deepEqual([without.display.offered, without.shown()], [false, ['Cinema', 'false']]);
  void without.display.start({ on: true, last: false }); void without.display.start(); await flush();
  assert.equal(without.cinema(), false);
});

test('After a refusal the way to the whole screen stays open', async t => {
  const { display, get, requests, change, cinema, allow } = page(t, { refuse: true });
  void display.start(); await flush();
  get('btnFull').click(); await flush();
  assert.deepEqual([cinema(), get('btnFull').attributes['aria-label']], [true, 'Cinema view']);
  get('btnFull').click(); await flush();
  assert.deepEqual([cinema(), get('btnFull').attributes['aria-label'], requests.length], [false, 'Fullscreen', 2]);
  allow();
  get('btnFull').click(); await flush();
  assert.deepEqual([cinema(), get('btnFull').attributes['aria-pressed'], requests.length], [false, 'true', 3]);
  // Escape belongs to the browser. The button brings the whole screen back every time.
  for (let i = 0; i < 3; i++) { change(false); assert.equal(get('btnFull').attributes['aria-pressed'], 'false'); get('btnFull').click(); await flush(); assert.equal(get('btnFull').attributes['aria-pressed'], 'true'); }
});

test('F switches the whole screen at once, also on the start screen', async t => {
  const { display, requests } = page(t);
  void display.toggle(); await flush();
  void display.toggle(); await flush();
  assert.deepEqual(requests, ['enter', 'leave']);
});
