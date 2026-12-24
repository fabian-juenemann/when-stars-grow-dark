import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightTutorial, leadLine, placeCard } from '../src/flight-tutorial.js';

const rect = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const placed = (view, spot) => rect(spot.left, spot.top, spot.left + view.card.width, spot.top + view.card.height);

// Boxes of the first step as Chrome lays them out at four common sizes.
const laptop = { width: 1280, height: 800, side: 18, gap: 12, head: 58,
  card: { width: 344, height: 161 }, dock: rect(160, 735, 1120, 781) };
const desktop = { width: 1920, height: 1080, side: 18, gap: 12, head: 58,
  card: { width: 372, height: 161 }, dock: rect(480, 1010, 1440, 1056) };
const sideways = { width: 844, height: 390, side: 8, gap: 8, head: 54,
  card: { width: 228, height: 149 }, dock: rect(20, 334, 824, 380) };
const upright = { width: 390, height: 844, side: 8, gap: 8, head: 76,
  card: { width: 374, height: 145 }, dock: rect(8, 735, 382, 824) };
const views = { laptop, desktop, sideways, upright };

test('The card leaves the middle of the picture, the dock and the toolbar free', () => {
  for (const [name, view] of Object.entries(views)) {
    const { width, height } = view;
    const box = placed(view, placeCard(view));
    const middle = rect(width * .32, height * .3, width * .68, height * .66);
    assert.equal(overlap(box, middle), false, name + ' covers the object');
    assert.equal(overlap(box, view.dock), false, name + ' covers the dock');
    assert.ok(box.top >= view.head + view.gap, name + ' covers the sound and caption controls');
    assert.ok(box.left >= view.side && box.right <= width - view.side && box.bottom <= height - view.gap, name);
  }
});

test('The card shares the lower edge of a short dock and sits above a wide one', () => {
  assert.equal(placed(desktop, placeCard(desktop)).bottom, desktop.dock.bottom);
  assert.equal(placed(laptop, placeCard(laptop)).bottom, laptop.dock.top - laptop.gap);
});

test('An upright phone centres the card within thumb reach', () => {
  const box = placed(upright, placeCard(upright));
  assert.equal(box.left, upright.width - box.right);
  assert.ok(box.top > upright.height * .6);
});

test('An open panel keeps its place and the card takes a free corner', () => {
  const panel = rect(929, 273, 1261, 653);
  const saturn = placeCard({ ...laptop, avoid: [panel] });
  assert.equal(saturn.corner, 'low left');
  assert.equal(overlap(placed(laptop, saturn), panel), false);
  const list = rect(12, 420, 380, 720);
  const moved = placeCard({ ...laptop, avoid: [list, panel] });
  assert.equal(moved.cost, 0);
  assert.equal(overlap(placed(laptop, moved), list), false);
  assert.equal(overlap(placed(laptop, moved), panel), false);
});

test('The highlighted control is never covered', () => {
  for (const [name, view] of Object.entries(views)) {
    const start = placed(view, placeCard(view));
    for (const [x, y] of [[start.left + 60, start.top + 40], [start.right - 30, start.bottom - 30], [view.width / 2, view.height / 2]]) {
      const target = rect(x - 22, y - 22, x + 22, y + 22);
      const spot = placeCard({ ...view, target });
      assert.ok(spot, name);
      assert.equal(overlap(placed(view, spot), target), false, name);
    }
    const button = rect(view.dock.left + 4, view.dock.top + 5, view.dock.left + 84, view.dock.bottom - 5);
    assert.equal(placeCard({ ...view, target: button }).corner, 'low left', name + ' moves away from the dock');
  }
  const huge = rect(0, 0, laptop.width, laptop.height);
  assert.equal(placeCard({ ...laptop, target: huge }), null, 'Choose another target if no safe placement exists');
});

test('The card stays in its corner while that corner is free', () => {
  assert.equal(placeCard({ ...laptop, corner: 'high left' }).corner, 'high left');
  const label = rect(20, 80, 200, 160);
  assert.equal(placeCard({ ...laptop, corner: 'high left', avoid: [label] }).corner, 'low left');
});

test('A line runs from the rim of the card to just before the control', () => {
  const card = rect(18, 560, 362, 723);
  const end = line => [line.left + Math.cos(line.angle) * line.length, line.top + Math.sin(line.angle) * line.length];
  const ring = rect(820, 430, 864, 474), line = leadLine(card, ring, true);
  assert.ok(Math.abs(line.left - card.right) < 1e-6 || Math.abs(line.top - card.top) < 1e-6, 'The line starts at the rim');
  const [x, y] = end(line);
  assert.ok(Math.abs(Math.hypot(842 - x, 452 - y) - 30) < 1e-6, 'The line stops before the ring');
  const below = leadLine(card, rect(165, 760, 250, 796));
  assert.ok(Math.abs(below.angle - Math.PI / 2) < 1e-6 && Math.abs(below.left - 207.5) < 1e-6);
  assert.ok(Math.abs(end(below)[1] - 752) < 1e-6);
  assert.equal(leadLine(card, rect(165, 726, 250, 760)), null, 'No stub if both already touch');
});

// A small stand-in for the page. It records focus, classes and attributes, so
// the lesson can be flown from start to end without a browser.
class Part extends EventTarget {
  constructor(id, box = rect(0, 0, 0, 0)) {
    super();
    const names = new Set();
    Object.assign(this, { id, box, hidden: false, textContent: '', innerHTML: '', dataset: {}, children: [], inside: [], attributes: new Map() });
    this.style = { setProperty: (key, value) => { this.style[key] = value; } };
    this.classList = {
      add: (...list) => list.forEach(name => names.add(name)),
      remove: (...list) => list.forEach(name => names.delete(name)),
      contains: name => names.has(name),
      toggle: (name, on = !names.has(name)) => { names[on ? 'add' : 'delete'](name); return on; }
    };
  }
  get childElementCount() { return this.children.length; }
  getAttribute(key) { return this.attributes.get(key) ?? null; }
  setAttribute(key, value) { this.attributes.set(key, String(value)); }
  removeAttribute(key) { if (key === 'style') for (const k of ['left', 'top', 'cssText']) delete this.style[k]; this.attributes.delete(key); }
  replaceChildren(...list) { this.children = list; }
  getBoundingClientRect() { return this.hidden ? rect(0, 0, 0, 0) : this.box; }
  contains(other) { return other === this || this.inside.includes(other); }
  closest(list) { return list.split(',').some(s => s.trim() === '#' + this.id) ? this : null; }
  focus() { document.activeElement = this; }
}

function page(t, { touch = false, star = true } = {}) {
  const view = touch ? sideways : laptop;
  const parts = {};
  const part = (id, box) => parts[id] = new Part(id, box);
  for (const id of ['app', 'flightSpot', 'flightLead', 'flightGesture', 'flightTitle', 'flightInstruction', 'flightIcon', 'flightNumber', 'flightProgress',
    'guideStatus', 'explorePins', 'qMore', 'qTools', 'solarCard']) part(id);
  const root = part('flightTutorial');
  root.hidden = true;
  Object.assign(root, { clientWidth: view.width, clientHeight: view.height });
  part('flightCard', rect(0, 0, view.card.width, view.card.height));
  part('qRow', view.dock);
  root.inside = [part('endFlight'), part('skipFlightStep')];
  part('btnCc', rect(980, 14, 1020, 46));
  part('btnSound', rect(1024, 14, 1056, 46)).setAttribute('aria-controls', 'audioPopover');
  const list = part('stars', rect(780, 740, 840, 776));
  const ring = part('ring', rect(820, 430, 864, 474));
  ring.classList.add('sky-pin');
  const top = part('topbar', rect(0, 0, view.width, view.head));
  const page = {
    '.topbar': top, '#qRow [data-key="stars"]': list
  };
  const handlers = {};
  const stand = {
    document: { activeElement: null, body: new Part('body'), createElement: () => new Part(''),
      getElementById: id => parts[id] ?? null, querySelector: s => page[s] ?? null, querySelectorAll: () => star ? [ring] : [] },
    window: { addEventListener(type, run, { signal }) {
      handlers[type] = run;
      signal.addEventListener('abort', () => delete handlers[type]);
    } },
    getComputedStyle: () => ({ paddingLeft: view.side + 'px', paddingBottom: view.gap + 'px' }),
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}
  };
  const before = Object.keys(stand).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(stand)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  t.after(() => before.forEach(([key, old]) => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]));
  const calls = [];
  const lesson = createFlightTutorial({
    input: Object.assign(new EventTarget(), { matches: touch }),
    release: cancel => calls.push(['release', cancel]), quiet() {}, finish: cancelled => calls.push(['finish', cancelled])
  });
  const send = (type, data) => {
    const event = { detail: 1, ...data, prevented: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() {} };
    handlers[type]?.(event);
    return event;
  };
  return { lesson, parts, calls, handlers,
    press: (key, more) => send('keydown', { key, target: document.activeElement, ...more }),
    click: target => send('click', { target }) };
}

test('Look, fly in, fly back and one real star complete the lesson', t => {
  const { lesson, parts, calls, click, press } = page(t);
  const step = () => parts.flightTutorial.dataset.step;
  const announced = [];
  const announce = () => announced.push(parts.guideStatus.textContent);
  lesson.start();
  assert.equal(document.activeElement, parts.flightTutorial, 'The lesson announces itself through focus');
  assert.equal(parts.flightCard.style.left, '18px');
  assert.equal(parts.flightCard.style.top, laptop.dock.top - laptop.gap - laptop.card.height + 'px');
  announce();
  lesson.turn(.2, 0);
  assert.equal(step(), 'in');
  announce();
  lesson.travel(-.2);
  assert.equal(step(), 'in', 'The wrong direction does not pass');
  lesson.travel(.2);
  assert.equal(step(), 'in', 'A short tap is not enough to feel the motion');
  assert.equal(press('s').prevented, true, 'S waits for its own step');
  assert.equal(press('w').prevented, false);
  lesson.travel(.3);
  assert.equal(step(), 'back');
  assert.ok(lesson.acceptsPinch(1.1) && !lesson.acceptsPinch(.9));
  assert.equal(press('w').prevented, true, 'A key still held from the step before does nothing');
  assert.equal(press('s').prevented, false);
  announce();
  lesson.travel(.5);
  assert.equal(step(), 'back');
  lesson.travel(-.5);
  assert.equal(step(), 'star');
  announce();
  assert.ok(parts.ring.classList.contains('flight-target'));
  assert.ok(parts.app.classList.contains('practise-star'), 'The other rings step back');
  assert.ok(parts.flightSpot.classList.contains('is-ring'));
  assert.equal(click(parts.stars).prevented, true, 'Another button must not answer');
  assert.equal(click(parts.ring).prevented, false, 'The highlighted star keeps its native event');
  assert.equal(lesson.active, false);
  assert.deepEqual(calls.at(-1), ['finish', false]);
  for (const name of ['practising', 'practise-sky', 'practise-star']) assert.equal(parts.app.classList.contains(name), false);
  announced.forEach((text, i) => assert.match(text, new RegExp('^First flight\\. Step ' + (i + 1) + ' of 4\\. ')));
  assert.equal(announced.length, 4);
});

test('Away from the Milky Way the lesson waits for the flight home', t => {
  const { lesson, parts } = page(t);
  lesson.start(true);
  assert.equal(parts.flightTitle.textContent, 'Returning home');
  lesson.turn(.2, 0);
  lesson.arrive('web');
  assert.equal(parts.flightTitle.textContent, 'Returning home', 'Another place is no answer');
  lesson.arrive('discover');
  assert.equal(parts.flightTitle.textContent, 'Look around');
});

test('Tab visits every control that answers and Escape returns to the menu of the flight', t => {
  const { lesson, parts, calls, press, handlers } = page(t);
  parts.btnCc.checkVisibility = () => false;
  lesson.start();
  assert.equal(parts.btnSound.getAttribute('aria-controls'), null);
  for (const id of ['endFlight', 'btnSound', 'skipFlightStep', 'endFlight']) {
    assert.equal(press('Tab').prevented, true);
    assert.equal(document.activeElement.id, id, 'a hidden control is skipped');
  }
  press('Tab', { shiftKey: true });
  assert.equal(document.activeElement.id, 'skipFlightStep');
  assert.equal(press('Enter').prevented, false, 'A focused button keeps its own key');
  for (let i = 0; i < 3; i++) parts.skipFlightStep.dispatchEvent(new Event('click'));
  assert.equal(parts.flightTutorial.dataset.step, 'star');
  assert.equal(parts.skipFlightStep.hidden, true, 'Only movements can be skipped');
  assert.equal(document.activeElement, parts.ring, 'Keyboard focus follows the highlighted star');
  assert.equal(parts.ring.getAttribute('aria-describedby'), 'flightInstruction');
  assert.equal(press('Escape').prevented, true);
  assert.equal(lesson.active, false);
  assert.equal(parts.flightTutorial.hidden, true);
  assert.equal(document.activeElement, parts.qMore);
  assert.equal(parts.btnSound.getAttribute('aria-controls'), 'audioPopover');
  assert.equal(parts.ring.getAttribute('aria-describedby'), null);
  assert.deepEqual(calls.at(-1), ['finish', true]);
  assert.deepEqual(Object.keys(handlers), []);
});

test('End tutorial works at once and a later lesson starts again at step one', t => {
  const { lesson, parts } = page(t);
  lesson.start();
  parts.skipFlightStep.dispatchEvent(new Event('click'));
  parts.endFlight.dispatchEvent(new Event('click'));
  assert.equal(lesson.active, false);
  lesson.start();
  assert.equal(parts.flightTutorial.dataset.step, 'look');
  assert.equal(parts.flightNumber.textContent, '1 / 4');
});

test('Touch lessons name touch gestures and fall back to the list of stars without a ring', t => {
  const { lesson, parts, click } = page(t, { touch: true, star: false });
  lesson.start();
  assert.match(parts.flightInstruction.textContent, /one finger/);
  parts.skipFlightStep.dispatchEvent(new Event('click'));
  assert.match(parts.flightInstruction.textContent, /^Spread two fingers/);
  parts.skipFlightStep.dispatchEvent(new Event('click'));
  assert.match(parts.flightInstruction.textContent, /^Pinch two fingers/);
  parts.skipFlightStep.dispatchEvent(new Event('click'));
  assert.equal(parts.flightTutorial.dataset.step, 'star');
  assert.ok(parts.stars.classList.contains('flight-target'));
  assert.match(parts.flightInstruction.textContent, /^Tap Dimming stars/);
  assert.equal(parts.app.classList.contains('practise-star'), false);
  assert.equal(click(parts.stars).prevented, false);
  assert.equal(lesson.active, false);
});
