// The gold stars of the sky, the names beside some of them and the walk through all of their stories.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GAP, chooseGold, createStoryStars } from '../src/story-stars.js';
import { ROOM, boxesAt, chooseNames, createStoryNames } from '../src/story-names.js';
import { createStoryWalk } from '../src/story-walk.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const at = (id, x, y, more) => ({ id, x, y, ...more });
const ids = list => list.map(p => p.id);

test('Two gold stars never touch, the better one wins, and a glowing one stays while there is any room', () => {
  assert.deepEqual(ids(chooseGold([at('a', 0, 0), at('b', GAP[1] - 1, 0), at('c', 40, 0)], new Set())), ['a', 'c']);
  // Between the two distances a star that glows already keeps its light, and a new one stays dark.
  const near = [at('a', 0, 0), at('b', (GAP[0] + GAP[1]) / 2, 0)];
  assert.deepEqual(ids(chooseGold(near, new Set(['a', 'b']))), ['a', 'b']);
  assert.deepEqual(ids(chooseGold(near, new Set(['b']))), ['b']);
  assert.deepEqual(ids(chooseGold([at('a', 0, 0), at('b', GAP[0] - 1, 0)], new Set(['a', 'b']))), ['a']);
  const crowd = Array.from({ length: 159 }, (_, i) => at('s' + i, 400 + 90 * Math.sin(i * 7.3), 300 + 90 * Math.cos(i * 3.1))), gold = chooseGold(crowd, new Set());
  for (const p of gold) for (const q of gold) assert.ok(p === q || Math.hypot(p.x - q.x, p.y - q.y) >= GAP[1]);
  assert.ok(gold.length > 20);
});

test('The gold light fades and then lets the view rest, also where no star is offered', () => {
  const stars = createStoryStars(new T.Scene(), v => [v, 0]), star = { id: 'a', x: 1, y: 2, z: 3, caseObj: { story: 0 } };
  stars.fill([star]);
  const seen = [{ id: 'a', visible: true, x: 10, y: 10, caseObj: star.caseObj }];
  for (let now = 0; now < 1; now += .05) stars.choose(seen, now);
  assert.equal(stars.fading, false);
  stars.choose([], 1); assert.equal(stars.fading, true);
  for (let now = 1.05; now < 2; now += .05) stars.choose([], now);
  assert.equal(stars.fading, false, 'outside the Milky Way');
});

const size = () => [150, 40], view = { area: [0, 0, 1280, 720], taken: [], ...ROOM.wide };
test('A few names stand apart from each other, inside the picture and beside every panel', () => {
  const crowd = Array.from({ length: 120 }, (_, i) => at('s' + i, 640 + 600 * Math.sin(i * 7.3), 360 + 340 * Math.cos(i * 3.1))), panel = [900, 100, 1280, 700];
  const put = chooseNames(crowd, new Map(), { ...view, taken: [panel] }, size);
  assert.equal(put.length, ROOM.wide.names);
  for (const { boxes, point } of put) {
    for (const box of boxes) {
      assert.ok(box[0] >= 0 && box[1] >= 0 && box[2] <= 1280 && box[3] <= 720);
      assert.ok(box[2] < panel[0] || box[3] < panel[1] || box[1] > panel[3], 'beside the panel');
    }
    for (const other of put) if (other.point !== point) {
      for (const box of boxes) for (const q of other.boxes) assert.ok(box[2] <= q[0] || box[0] >= q[2] || box[3] <= q[1] || box[1] >= q[3], 'no two names meet');
      assert.ok(Math.hypot(point.x - other.point.x, point.y - other.point.y) >= ROOM.wide.apart);
    }
  }
  assert.equal(chooseNames(crowd, new Map(), { ...view, ...ROOM.small }, size).length, ROOM.small.names);
});

test('A name keeps its star and its side while the view moves, and new names come one at a time', () => {
  const a = at('a', 1200, 300), b = at('b', 300, 300), first = chooseNames([a, b], new Map(), view, size, 1);
  assert.deepEqual([ids(first.map(p => p.point)), first[0].place[0]], [['a'], 'left'], 'at the right edge the title stands at the left');
  const live = new Map([['a', first[0].place]]);
  const later = chooseNames([b, { ...a, x: 700 }], live, view, size, 1);
  assert.deepEqual(later.map(q => [q.point.id, q.place[0]]), [['a', 'left'], ['b', 'right']], 'in the middle it stays where it is');
  assert.deepEqual(ids(chooseNames([{ ...b, fast: true }], new Map(), view, size).map(q => q.point)), [], 'no name on a star that rushes by');
  assert.deepEqual(chooseNames([b], new Map([['b', ['right', 0]]]), { ...view, taken: [[250, 250, 400, 350]] }, size), [], 'a panel over the star takes the name away');
  assert.deepEqual(chooseNames([b], new Map(), view, () => null), [], 'a title that was not measured yet waits');
  assert.deepEqual(boxesAt({ x: 100, y: 100 }, [150, 40], ['right', .4]), [[86, 86, 114, 114], [120, 96, 270, 136]]);
  assert.deepEqual(boxesAt({ x: 200, y: 100 }, [150, 40], ['left', 0]), [[186, 86, 214, 114], [30, 80, 180, 120]]);
  const covered = { ...view, taken: [[318, 250, 520, 350]] }, right = new Map([['b', ['right', 0]]]);
  assert.deepEqual(chooseNames([b], right, covered, size), [], 'a covered title goes');
  assert.deepEqual(chooseNames([b], right, { ...covered, held: 'b' }, size).map(q => q.place[0]), ['left'], 'with the keyboard on it, it changes its side instead');
  const sun = [350, 188, 434, 214], beside = chooseNames([{ ...b, x: 447, y: 170 }], new Map(), { ...view, taken: [sun] }, () => [130, 58], 1);
  assert.deepEqual(beside.map(q => q.place), [['right', 0]], 'the ring may stand close above another label while its title has room');
});

test('A name opens its own star, also after its point in the picture went to another star', t => {
  class Node extends EventTarget {
    constructor() { super(); this.names = new Set(); this.dataset = {}; this.style = { setProperty() {} }; this.children = []; this.offsetWidth = 120; this.offsetHeight = 40;
      this.classList = { add: n => this.names.add(n), remove: n => this.names.delete(n), contains: n => this.names.has(n), toggle: (n, on) => { this.names[on ? 'add' : 'delete'](n); } }; }
    // Like a browser: a hidden button that leaves the order of the keyboard loses it at once.
    set tabIndex(n) { if (n < 0 && document.activeElement === this) document.activeElement = null; }
    setAttribute() {} append(...c) { this.children.push(...c); } remove() {} blur() {}
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document'), made = [];
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: name => { const node = new Node(); if (name === 'button') made.push(node); return node; }, createRange: () => ({ selectNodeContents() {} }), activeElement: null } });
  t.after(() => before ? Object.defineProperty(globalThis, 'document', before) : delete globalThis.document);
  const layer = new Node(), visits = [], names = createStoryNames(layer, { visit: id => visits.push(id) }), view = { area: [0, 0, 1280, 720], taken: [], compact: false };
  const point = { id: 'a', caseObj: { shortName: 'First star' }, x: 300, y: 300 };
  for (const now of [1, 1.3, 1.6]) names.update([point], view, now);
  assert.ok(names.has('a'));
  Object.assign(point, { id: 'b', caseObj: { shortName: 'Second star' } });
  layer.children[0].dispatchEvent(new Event('click'));
  assert.deepEqual(visits, ['a']);
  // A title that is not drawn has no size. It is measured again when it is.
  let drawn = false, away = 0;
  Object.defineProperty(Node.prototype, 'offsetWidth', { configurable: true, get: () => drawn ? 120 : 0, set() {} });
  const later = createStoryNames(new Node(), { visit() {}, away: () => away++ }), star = { id: 'c', caseObj: { shortName: 'Third star' }, x: 300, y: 300 };
  for (const now of [1, 1.3]) later.update([star], view, now);
  assert.equal(later.has('c'), false);
  assert.equal(later.coming, false, 'and the picture may rest until then');
  drawn = true;
  for (const now of [1.6, 1.9]) assert.ok(later.update([star], view, now).every(q => q.boxes[1][2] - q.boxes[1][0] === 120));
  assert.ok(later.has('c'));
  later.hide();
  assert.equal(away, 0);
  for (const now of [2.2, 2.5]) later.update([star], view, now);
  document.activeElement = made.at(-1);
  later.hide();
  assert.equal(away, 1, 'the keyboard moves on when its name goes');
  // On a turned phone the names get another size, and all of them are made anew.
  const turned = new Node(); turned.contains = node => !!node && made.includes(node);
  const small = createStoryNames(turned, { visit() {}, away: () => away++ });
  for (const now of [3, 3.3]) small.update([star], view, now);
  document.activeElement = made.at(-1);
  small.update([star], { ...view, compact: true }, 3.6);
  assert.equal(away, 2, 'also when all names are made anew');
});

// A small page with the buttons of the walk.
function page(t, list = ['The first', 'Second', 'Third']) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  class Node extends EventTarget {
    constructor() { super(); this.names = new Set(); this.attributes = new Map(); this.hidden = false; this.textContent = ''; this.children = [];
      this.classList = { toggle: (n, on) => { this.names[on ? 'add' : 'delete'](n); }, contains: n => this.names.has(n) }; }
    setAttribute(k, v) { this.attributes.set(k, v); } getAttribute(k) { return this.attributes.get(k); }
    replaceChildren(...c) { this.children = c; } click() { this.dispatchEvent(new Event('click')); }
    get words() { return this.children.map(c => c.textContent ?? c).join(' '); }
  }
  const nodes = Object.fromEntries(['storyBar', 'storyWalk', 'storyNote', 'btnNextCase', 'btnPlayAll'].map(id => [id, new Node()]));
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { getElementById: id => nodes[id], createElement: () => new Node(), hidden: false } });
  t.after(() => before ? Object.defineProperty(globalThis, 'document', before) : delete globalThis.document);
  const stories = list.map((shortName, i) => ({ id: 's' + i, source_id: 's' + i, shortName })), calls = [], kept = new Map();
  let idle = 60000, voice = false;
  const walk = createStoryWalk({ stories, storage: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) },
    visit: (id, near) => calls.push(['visit', id, near]), listen: id => calls.push(['listen', id]), touched: () => idle, speaking: () => voice });
  return { walk, stories, nodes, calls, idle: ms => { idle = ms; }, speak: on => { voice = on; }, wait: ms => t.mock.timers.tick(ms) };
}

test('"Star stories" begins with the first star and later goes on where the visitor stopped', t => {
  const { walk, nodes, calls, stories } = page(t);
  assert.equal(nodes.storyNote.textContent, '3 to hear');
  nodes.storyWalk.click();
  assert.deepEqual(calls, [['visit', 's0', false]]);
  assert.equal(walk.show(stories[0]), '1 / 3');
  assert.equal(nodes.btnNextCase.words, 'Next star Second');
  walk.told('s0');
  assert.equal(nodes.storyNote.textContent, 'Go on at 2 of 3', 'a story heard to its end counts');
  assert.ok(walk.step(1));
  walk.show(null); walk.show(stories[1]);
  assert.equal(nodes.storyNote.textContent, 'Go on at 2 of 3');
  walk.show(null);
  nodes.storyWalk.click();
  assert.deepEqual(calls.slice(1), [['visit', 's1', true], ['visit', 's1', false]]);
});

test('A star chosen by hand shows its neighbours but does not lose the place on the walk', t => {
  const { walk, nodes, stories } = page(t);
  walk.start(); walk.show(stories[0]); walk.step(1); walk.show(stories[1]);
  walk.show(null);
  assert.equal(walk.show(stories[2]), '3 / 3');
  assert.equal(nodes.btnNextCase.words, 'Next star First', 'after the last star comes the first');
  walk.told('s2');
  assert.equal(nodes.storyNote.textContent, 'Go on at 2 of 3');
  assert.equal(walk.show(stories[2], true), null, 'a search or a filter leads elsewhere');
  assert.equal(nodes.btnNextCase.words, 'Next');
  assert.equal(nodes.btnPlayAll.hidden, true);
  assert.equal(walk.show({ id: 'plain', shortName: 'Other' }), null);
  assert.equal(walk.step(1), false);
});

test('Play all tells one story after the other, waits for the visitor and ends with the last star', t => {
  const { walk, nodes, calls, stories, idle, speak, wait } = page(t);
  walk.show(stories[0]);
  nodes.btnPlayAll.click();
  assert.deepEqual(calls, [['listen', 's0']], 'a silent star begins to speak');
  assert.equal(nodes.btnPlayAll.getAttribute('aria-pressed'), 'true');
  walk.told('s0'); idle(100); wait(2500);
  assert.equal(calls.length, 1, 'nobody is pulled away from a star that they are turning');
  idle(60000); wait(4000);
  assert.deepEqual(calls[1], ['visit', 's1', true]);
  walk.show(null);
  assert.ok(walk.playing, 'between two stars it stays on');
  walk.show(stories[1]); walk.told('s1'); wait(2500);
  walk.show(stories[2]); walk.told('s2'); wait(2500);
  assert.equal(walk.playing, false, 'after the last star');
  assert.equal(calls.length, 3);
  // Whoever chooses a star by hand or leaves takes over.
  speak(true); walk.show(stories[0]); nodes.btnPlayAll.click();
  assert.equal(calls.length, 3, 'a voice that is heard goes on');
  walk.show(stories[2]);
  assert.equal(walk.playing, false);
  nodes.btnPlayAll.click(); walk.show(null);
  assert.equal(walk.playing, false);
});

test('A flight that ends elsewhere, a muted voice and a missing file switch Play all off', t => {
  const { walk, nodes, stories, speak } = page(t);
  walk.show(stories[0]); nodes.btnPlayAll.click(); walk.told('s0');
  walk.step(1); walk.show(null); walk.flight(true, .02);
  assert.ok(walk.playing, 'on the way it stays on');
  walk.flight(false, .02);
  assert.equal(walk.playing, false, 'the visitor stopped the flight');
  walk.show(stories[1]); walk.told('s1');
  assert.equal(nodes.storyNote.textContent, 'Go on at 2 of 3', 'the same star chosen by hand later does not move the walk');
  nodes.btnPlayAll.click(); walk.mute();
  assert.equal(walk.playing, false);
  // Silence before the story counts. The time after it belongs to the visitor.
  const wait = seconds => { for (let i = 0; i < seconds * 10; i++) walk.flight(false, .1); };
  nodes.btnPlayAll.click(); wait(14); speak(true); wait(40); speak(false); wait(14);
  assert.ok(walk.playing);
  walk.told('s1'); wait(60);
  assert.ok(walk.playing);
  walk.show(null); walk.show(stories[2]); nodes.btnPlayAll.click(); wait(16);
  assert.equal(walk.playing, false, 'a voice that never comes');
});

test('The gold stars, their names and the walk are wired in', () => {
  const engine = read('src/engine.js'), hud = read('src/hud.js'), pins = read('src/explore-pins.js'), html = read('index.html');
  assert.match(engine, /const told = cosmic\.storyStars\.choose\(sightline \|\| chart\.current \|\| viewingNebula \? NO_STARS : proj/);
  assert.match(engine, /cosmic\.setWalkableFilter\?\.\(chosen \? FILTER_BY_KEY\.get\(mapFilter\)\.pred : null\)/, 'without a filter the plain stars step back');
  assert.match(engine, /if \(vp\?\.ended\) \{\n\s*caseSubText = '';\n\s*hud\.setCaseSubtitle\(''\);\n\s*hud\.storyTold\?\.\(activeCaseObj\.id\);/);
  assert.match(hud, /if \(!ownList\(\) && storyWalk\.step\(-1\)\) return;/); assert.match(hud, /if \(!ownList\(\) && storyWalk\.step\(1\)\) return;/);
  assert.match(pins, /if\(callbacks\.goldNames&&!\(chosen&&!told\.length\)\)\{if\(p\.id===readerId\|\|p\.id===pointed&&!callbacks\.named\?\.\(p\.id\)\)/);
  assert.match(hud, /if \(el\.btnReplayCase\) el\.btnReplayCase\.hidden = true;\n\s*storyWalk\.show\(null\);/, 'at a place without a story there is no walk');
  assert.match(engine, /hud\.storyFlight\?\.\(!!\(freeGlide \|\| enteringStar \|\| hop\), sec\);/);
  assert.match(pins, /used\.filter\(q=>!q\.study\|\|q\.chosen\)/, 'a star that was looked up has its name already');
  for (const id of ['storyNames', 'storyBar', 'storyWalk', 'storyNote', 'storyKey', 'btnPlayAll', 'btnStars', 'btnAllStars']) assert.equal(html.split(`id="${id}"`).length, 2, id);
  assert.match(read('scripts/build-dist.mjs'), /'stories\.css'/);
});
