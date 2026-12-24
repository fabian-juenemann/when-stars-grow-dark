import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFlightTutorial, flightPrompt, leadLine, placeCard } from '../src/flight-tutorial.js';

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

test('The line stops before the name of the star when the name stands between card and ring', () => {
  // The line runs level here, straight through the name.
  const card = rect(1000, 380, 1344, 543), ring = rect(100, 430, 144, 474), name = rect(150, 440, 400, 466);
  const end = line => line.left + Math.cos(line.angle) * line.length;
  assert.ok(end(leadLine(card, ring, true)) < 160, 'Without a name the line reaches the ring');
  const line = leadLine(card, ring, true, name);
  assert.ok(end(line) >= name.right + 4 && end(line) < name.right + 40, 'The name stays clear');
  // A slanted line ends where it would come closer than 4 pixels to the name.
  const low = leadLine(rect(1000, 500, 1344, 663), ring, true, name), y = low.top + Math.sin(low.angle) * low.length;
  assert.ok(end(low) >= name.right + 4 || y >= name.bottom + 4, 'Beside or below the name');
  const away = rect(-160, 440, 90, 466);
  assert.deepEqual(leadLine(card, ring, true, away), leadLine(card, ring, true), 'A name on the far side changes nothing');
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
  querySelector() { return this.inside[0] ?? null; }
  contains(other) { return other === this || this.inside.includes(other); }
  closest(list) { return list.split(',').some(s => s.trim() === '#' + this.id) ? this : null; }
  focus() { document.activeElement = this; }
  matches(list) { return list.split(',').some(name => this.classList.contains(name.trim().slice(1))); }
}

function page(t, { touch = false, star = true, hello = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const view = touch ? sideways : laptop;
  const parts = {};
  const part = (id, box) => parts[id] = new Part(id, box);
  for (const id of ['app', 'flightSpot', 'flightLead', 'flightGesture', 'flightMoves', 'flightKeyWord', 'flightWheelWord', 'flightTitle', 'flightInstruction',
    'flightIcon', 'flightNumber', 'flightProgress', 'guideStatus', 'storyNames', 'qMore', 'qTools', 'solarCard', 'btnCloseCaseLabel']) part(id);
  const root = part('flightTutorial');
  root.hidden = true;
  Object.assign(root, { clientWidth: view.width, clientHeight: view.height });
  part('flightCard', rect(0, 0, view.card.width, view.card.height));
  part('qRow', view.dock);
  root.inside = [part('endFlight'), part('skipFlightStep'), part('flightGo'), part('flightAlone')];
  parts.flightGo.parentElement = part('choice');
  parts.btnCloseCaseLabel.textContent = 'Free Flight';
  part('btnCloseCase', rect(900, 80, 1010, 112));
  part('btnCc', rect(980, 14, 1020, 46));
  part('btnSound', rect(1024, 14, 1056, 46)).setAttribute('aria-controls', 'audioPopover');
  part('storyWalk', rect(18, 70, 210, 114));
  part('edge', rect(20, 240, 64, 284));
  part('galaxy', rect(20, 420, 64, 464));
  const names = [part('edgeName', rect(66, 232, 260, 292)), part('galaxyName', rect(66, 412, 210, 472))];
  const ring = part('ring', rect(820, 430, 864, 474));
  ring.classList.add('story-name');
  const top = part('topbar', rect(0, 0, view.width, view.head));
  const page = {
    '.topbar': top, '#qDepth [data-key="observable"]': parts.edge, '#qDepth [data-key="galaxy"]': parts.galaxy
  };
  const handlers = {};
  const stand = {
    document: { activeElement: null, body: new Part('body'), createElement: () => new Part(''),
      getElementById: id => parts[id] ?? null, querySelector: s => page[s] ?? null, querySelectorAll: s => s === '#qDepth span' ? names : star ? [ring] : [] },
    window: { addEventListener(type, run, { signal } = {}) {
      if (!signal) return; // The letters of the keys listen for the whole life of the page.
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
  const calls = [], said = Object.assign([], { busy: false });
  const lesson = createFlightTutorial({ stars: 2648,
    input: Object.assign(new EventTarget(), { matches: touch }),
    release: cancel => calls.push(['release', cancel]), quiet() {}, finish: cancelled => calls.push(['finish', cancelled]),
    voice: step => { if (step || said.length) said.push(step); }, talking: () => said.busy
  });
  const send = (type, data) => {
    const event = { detail: 1, ...data, prevented: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() {} };
    handlers[type]?.(event);
    return event;
  };
  return { lesson, parts, calls, said, handlers,
    step: () => parts.flightTutorial.dataset.step,
    tap: id => parts[id].dispatchEvent(new Event('click')),
    // A finished movement stands for a moment before the next task.
    settle: (ms = 900) => t.mock.timers.tick(ms),
    press: (key, more) => send('keydown', { key, target: document.activeElement, ...more }),
    click: (target, isTrusted = true) => send('click', { target, isTrusted }) };
}
/** Makes the three movements and stands at the step about a star. */
function fly({ lesson, settle }) {
  lesson.turn(.2, 0); settle();
  lesson.travel(.5); settle();
  lesson.travel(-.5); settle();
}

test('Three movements, a star, the way back, the edge of the universe and the way home complete the lesson', t => {
  const at = page(t), { lesson, parts, calls, click, press, step, settle } = at;
  const announced = [];
  const announce = () => announced.push(parts.guideStatus.textContent);
  lesson.start();
  assert.equal(document.activeElement, parts.flightTutorial, 'The lesson announces itself through focus');
  assert.equal(parts.flightCard.style.left, '18px');
  assert.equal(parts.flightCard.style.top, laptop.dock.top - laptop.gap - laptop.card.height + 'px');
  assert.equal(parts.flightMoves.hidden, false, 'The movement stands there as a drawing');
  announce();
  lesson.turn(.2, 0);
  assert.equal(step(), 'look', 'The finished movement stands for a moment');
  assert.equal(parts.flightTitle.textContent, 'That is it');
  lesson.travel(.9);
  settle();
  assert.equal(step(), 'in', 'What happens in that moment counts for nothing');
  announce();
  lesson.travel(-.2);
  assert.equal(step(), 'in', 'The wrong direction does not pass');
  lesson.travel(.2);
  assert.ok(parts.flightTutorial.classList.contains('begun'));
  settle(2500);
  assert.equal(parts.flightTutorial.classList.contains('begun'), false, 'Whoever stops half way sees the drawing again');
  assert.equal(press('s').prevented, true, 'S waits for its own step');
  assert.equal(press('w').prevented, false);
  lesson.travel(.3); settle();
  assert.equal(step(), 'back');
  assert.ok(lesson.acceptsPinch(1.1) && !lesson.acceptsPinch(.9));
  assert.equal(press('w').prevented, true, 'A key still held from the step before does nothing');
  assert.equal(press('s').prevented, false);
  announce();
  lesson.travel(.5);
  assert.equal(step(), 'back');
  lesson.travel(-.5); settle();
  assert.equal(step(), 'star');
  announce();
  assert.match(parts.flightInstruction.textContent, /2,648 stars/);
  assert.ok(parts.ring.classList.contains('flight-target'));
  assert.ok(parts.app.classList.contains('practise-star'), 'The other rings step back');
  assert.ok(parts.flightSpot.classList.contains('is-ring'));
  assert.equal(click(parts.storyWalk).prevented, true, 'Another button must not answer');
  assert.equal(click(parts.ring).prevented, false, 'The highlighted star keeps its native event');
  assert.equal(parts.flightTitle.textContent, 'On the way');
  // A flight that somebody stops in the bare picture would never arrive.
  document.body.classList.add('hud-hidden');
  assert.ok(!lesson.turning && !lesson.acceptsPinch(.9) && !lesson.acceptsPinch(1.1));
  assert.equal(press('w').prevented, true);
  document.body.classList.remove('hud-hidden');

  // At the star the page belongs to the visitor, and the card waits until the star has been seen.
  assert.equal(lesson.arrive(null), true);
  assert.equal(lesson.arrive('star', 'case'), true);
  assert.equal(step(), 'leave');
  assert.ok(lesson.loose && parts.flightTutorial.classList.contains('hushed'));
  assert.equal(parts.app.classList.contains('practising'), false);
  assert.equal(click(parts.storyWalk).prevented, false);
  assert.equal(press('d').prevented, false);
  settle(9900);
  assert.ok(parts.flightTutorial.classList.contains('hushed'), 'The line about the keys leaves before the card comes');
  settle(100);
  assert.equal(parts.flightTutorial.classList.contains('hushed'), false);
  announce();
  assert.match(parts.flightInstruction.textContent, /Free Flight/, 'It names the button as the page does');
  assert.equal(lesson.arrive('star', 'case'), true, 'Another star is fine');
  assert.equal(step(), 'leave');
  lesson.arrive(null);
  assert.equal(step(), 'leave', 'The view has to come to rest first');
  lesson.arrive('close');
  assert.equal(step(), 'out');
  announce();

  assert.ok(parts.edge.classList.contains('flight-target'));
  assert.ok(parts.app.classList.contains('practise-line'), 'The line shows all its names');
  const card = rect(parseFloat(parts.flightCard.style.left), parseFloat(parts.flightCard.style.top), parseFloat(parts.flightCard.style.left) + laptop.card.width, parseFloat(parts.flightCard.style.top) + laptop.card.height);
  for (const name of ['edgeName', 'galaxyName']) assert.equal(overlap(card, parts[name].getBoundingClientRect()), false, 'The card leaves the names free');
  assert.equal(click(parts.edge).prevented, false);
  lesson.arrive(null); lesson.arrive('discover');
  assert.equal(parts.flightTitle.textContent, 'On the way out', 'A place on the way is not the edge');
  assert.equal(parts.app.classList.contains('practise-line'), false);
  lesson.arrive('horizon'); settle();
  assert.equal(step(), 'home');
  announce();
  assert.ok(parts.galaxy.classList.contains('flight-target'));
  click(parts.galaxy); lesson.arrive('discover'); settle();
  assert.equal(step(), 'done');
  assert.ok(lesson.loose);
  assert.match(parts.flightInstruction.textContent, /all the gold stars.*line at the left.*All places.*anywhere/);
  assert.equal(click(parts.solarCard, false).prevented, true, 'What the page presses by itself waits');
  assert.equal(lesson.active, true, 'and does not take the last card away');
  at.tap('flightGo');
  assert.equal(lesson.active, false);
  assert.deepEqual(calls.at(-1), ['finish', false]);
  for (const name of ['practising', 'practise-sky', 'practise-star', 'practise-line']) assert.equal(parts.app.classList.contains(name), false);
  announced.forEach((text, i) => assert.match(text, new RegExp('^First flight\\. Step ' + (i + 1) + ' of 7\\. ')));
  assert.equal(announced.length, 7);
});

test('Whoever comes from the film is asked first and may decline', t => {
  const { lesson, parts, calls, step, tap, press } = page(t);
  lesson.start(false, true);
  assert.equal(step(), 'hello');
  assert.equal(parts.choice.hidden, false);
  assert.equal(parts.endFlight.hidden, true, 'One way out is enough');
  assert.equal(parts.flightMoves.hidden, true);
  press('Tab');
  assert.equal(document.activeElement, parts.flightGo);
  press('Tab');
  assert.equal(document.activeElement, parts.flightAlone);
  tap('flightAlone');
  assert.equal(lesson.active, false);
  assert.deepEqual(calls.at(-1), ['finish', true]);
  lesson.start(false, true);
  tap('flightGo');
  assert.equal(step(), 'look');
  assert.equal(parts.choice.hidden, true);
});

test('At the last card any other press or key ends the lesson and keeps its own meaning', t => {
  const at = page(t);
  for (const end of [() => at.click(at.parts.storyWalk), () => at.press('w')]) {
    at.lesson.start();
    fly(at);
    at.tap('skipFlightStep'); at.tap('skipFlightStep');
    assert.equal(at.step(), 'done');
    assert.equal(end().prevented, false);
    assert.equal(at.lesson.active, false);
  }
});

test('Another place than a star or the free flight ends the lesson', t => {
  const at = page(t);
  at.lesson.start();
  assert.equal(at.lesson.arrive('map', 'map'), false);
  assert.equal(at.lesson.arrive(null, 'film'), false);
  assert.equal(at.lesson.arrive('star', 'case'), false, 'A star opened from elsewhere during a movement');
  fly(at);
  at.click(at.parts.ring);
  at.lesson.arrive('close');
  assert.equal(at.step(), 'star', 'A broken journey offers the star again');
  assert.equal(at.parts.flightTitle.textContent, 'Visit a star');
});

test('Away from the Milky Way the lesson waits for the flight home', t => {
  const { lesson, parts } = page(t);
  lesson.start(true);
  assert.equal(parts.flightTitle.textContent, 'Back to the Milky Way');
  lesson.turn(.2, 0);
  lesson.arrive('web');
  assert.equal(parts.flightTitle.textContent, 'Back to the Milky Way', 'Another place is no answer');
  lesson.arrive('discover');
  assert.equal(parts.flightTitle.textContent, 'Look around');
});

test('Tab visits every control that answers and Escape returns to the menu of the flight', t => {
  const { lesson, parts, calls, press, handlers, step, tap } = page(t);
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
  for (let i = 0; i < 3; i++) tap('skipFlightStep');
  assert.equal(step(), 'star');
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
  const { lesson, parts, tap, step } = page(t);
  lesson.start();
  tap('skipFlightStep');
  tap('endFlight');
  assert.equal(lesson.active, false);
  lesson.start();
  assert.equal(step(), 'look');
  assert.equal(parts.flightNumber.textContent, '1 / 7');
});

test('Touch lessons name touch gestures and reach a star through the walk when no gold star is in the sky', t => {
  const { lesson, parts, click, tap, step } = page(t, { touch: true, star: false });
  lesson.start();
  assert.match(parts.flightInstruction.textContent, /one finger/);
  assert.equal(parts.flightMoves.hidden, true, 'No keys and no mouse on a phone');
  assert.equal(parts.flightGesture.className, 'swipe');
  tap('skipFlightStep');
  assert.match(parts.flightInstruction.textContent, /^Spread two fingers/);
  tap('skipFlightStep');
  assert.match(parts.flightInstruction.textContent, /^Pinch two fingers/);
  tap('skipFlightStep');
  assert.equal(step(), 'star');
  assert.ok(parts.storyWalk.classList.contains('flight-target'));
  assert.match(parts.flightInstruction.textContent, /Tap this button/);
  assert.equal(parts.app.classList.contains('practise-star'), false);
  assert.equal(click(parts.storyWalk).prevented, false);
  assert.equal(parts.flightTitle.textContent, 'On the way');
});

test('The drawing and the words name the keys and the wheel, because not everybody has a wheel', () => {
  for (const name of ['in', 'back']) assert.match(flightPrompt(name, false)[1], name === 'in' ? /Hold W or the up arrow, or turn the mouse wheel.*touchpad/ : /Hold S or the down arrow, or turn the mouse wheel.*touchpad/);
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(page, /move-keys[^]*?<kbd data-keys="w">W<\/kbd><kbd data-keys="a">A<\/kbd><kbd data-keys="s">S<\/kbd><kbd data-keys="d">D<\/kbd>[^]*?move-or[^]*?move-wheel/);
  for (const name of ['hello', 'look', 'in', 'back', 'star', 'leave', 'out', 'home', 'done']) for (const touch of [true, false])
    assert.doesNotMatch(flightPrompt(name, touch, { stars: 2648 }).join(' '), /\u2014|undefined/);
});
test('Without a star in reach the lesson goes on, and it never asks for a way back from a star that nobody opened', t => {
  const at = page(t, { star: false }), { lesson, parts, step, settle } = at;
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  globalThis.requestAnimationFrame = run => { run(); return 0; };
  at.parts.storyWalk.hidden = true;
  lesson.start();
  fly(at);
  assert.equal(step(), 'star');
  now = 6500; settle(400);
  assert.equal(step(), 'out');
});

test('While the picture stands alone the lesson waits, and the way back to the buttons is open', t => {
  let changed = null;
  const at = page(t, { star: false }), { lesson, parts, press, click, step, settle } = at, body = document.body;
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  globalThis.requestAnimationFrame = run => { run(); return 0; };
  globalThis.MutationObserver = class { constructor(run) { this.run = run; } observe(node) { if (node === body) changed = this.run; } disconnect() {} };
  parts.storyWalk.hidden = true;
  const back = new (parts.app.constructor)('btnLeaveCinema');
  lesson.start();
  fly(at);
  assert.ok(!lesson.turning && !lesson.acceptsPinch(.9), 'at the star the sky waits for the click');
  for (const view of ['cinema-view', 'hud-hidden']) {
    body.classList.add(view); changed();
    assert.ok(lesson.turning && lesson.acceptsPinch(.9) && lesson.acceptsPinch(1.1), 'in the bare picture every movement is free, in every step');
    assert.equal(press('w').prevented, false);
    assert.equal(press('Escape').prevented, false, 'Escape belongs to the view and does not end the lesson');
    assert.equal(click(back).prevented, false);
    now += 20000; settle(1000);
    assert.equal(step(), 'star', 'no step passes by unseen');
    body.classList.remove(view); changed();
    now += 1000; settle(300);
    assert.equal(step(), 'star', 'and the step begins anew afterwards');
  }
  now += 6500; settle(400);
  assert.equal(step(), 'out');
});

test('At the last card Tab leads on into the page', t => {
  const at = page(t), { lesson, press, step, tap } = at;
  lesson.start();
  for (let i = 0; i < 9 && step() !== 'done'; i++) tap('skipFlightStep');
  assert.equal(step(), 'done');
  assert.equal(press('Tab').prevented, false);
  assert.equal(lesson.active, true);
});

test('Every step speaks its line a moment after its card, never over the line before, and falls silent with the lesson', t => {
  const at = page(t), { lesson, said, settle } = at;
  lesson.start();
  assert.deepEqual([...said], [], 'the card comes first');
  settle(700); assert.deepEqual([...said], ['look']);
  said.busy = true; lesson.turn(.2, 0); settle(); settle(700);
  assert.deepEqual([...said], ['look'], 'the first line is spoken to its end');
  said.busy = false; settle(200); assert.deepEqual([...said], ['look', 'in']);
  lesson.travel(.5); settle(300); lesson.stop(true); settle(3000);
  assert.deepEqual([...said], ['look', 'in', null], 'nothing speaks after the end');
});

test('Each spoken line is a short recording without keys or gestures, and nobody says I or we', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8'), lines = JSON.parse(read('data/flight-voices.json')), manifest = JSON.parse(read('audio/manifest.json'));
  assert.deepEqual(Object.keys(lines), ['hello', 'look', 'in', 'back', 'star', 'leave', 'out', 'home', 'done']);
  for (const [name, line] of Object.entries(lines)) {
    const file = `flight_${name}.mp3`;
    assert.ok(manifest.files.includes(file) && manifest.durations[file] === line.seconds, file);
    assert.ok(readFileSync(new URL('../audio/' + file, import.meta.url)).length > 10000, file);
    assert.ok(line.seconds < 8 && line.lufs < -20 && line.text.split(' ').length <= 15, name);
    // The keys differ from keyboard to keyboard, so they stand on the card and are never spoken.
    assert.doesNotMatch(line.text, /\b[B-Z]\b|\b(?:arrow|space|shift|enter)\b|\d/i, name);
    assert.doesNotMatch(line.text, /\b(?:I|we|our|us|key|mouse|wheel|finger|click|tap)\b|[\u2013\u2014]/i, name);
  }
});
