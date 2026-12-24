import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPlayAll, createStoryMark, storyOrder } from '../src/star-stories.js';
import { WALK } from '../src/star-walk.js';
import { cardOf, planWalk } from './plan-walk.mjs';
import { filmRows } from '../src/star-facts.js';
import { shortTitle } from '../src/star-title.js';

const json = name => JSON.parse(readFileSync(new URL('../data/' + name, import.meta.url), 'utf8'));
const stars = json('walkable_1914_public.json').stars.map(star => ({ ...star, isShowcase: !!star.is_showcase })), voices = json('star-voices.json').stars, narration = json('narration.json');
const hasVoice = star => Object.hasOwn(voices, star.id), film = filmRows(narration, stars).map(row => row.source_id), walk = storyOrder(stars, hasVoice, film);

test('The walk visits every find once and ends with the stars of the film', () => {
  assert.equal(walk.length, Object.keys(voices).length);
  assert.equal(new Set(walk.map(star => star.id)).size, walk.length);
  assert.equal(film.length, 4);
  assert.deepEqual(walk.slice(-4).map(star => star.source_id).sort(), [...film].sort());
});

test('Neighbours on the walk differ in cause, picture and colour, and the first ones show what the Story does not', () => {
  assert.deepEqual([...WALK].sort((a, b) => a - b), walk.map(star => star.showcase_index).sort((a, b) => a - b), 'the plan names every find once');
  assert.deepEqual(walk.map(star => star.showcase_index), [...WALK]);
  assert.deepEqual(planWalk(stars).map(card => card.n), [...WALK], 'src/star-walk.js is what the planner writes');
  const cards = walk.map(cardOf);
  for (const what of ['cause', 'picture', 'colour']) assert.deepEqual(cards.filter((card, i) => i && card[what] === cards[i - 1][what]).map(card => card.n), [], what);
  const shown = ['quadruple-system', 'tilting-orbit', 'be-star-envelope', 'dust-ring'], open = cards.slice(0, 10).map(card => card.picture);
  assert.deepEqual(open.filter(picture => shown.includes(picture)), []);
  assert.equal(new Set(cards.slice(0, 19).map(card => card.picture)).size >= 14, true, 'every kind of picture stands near the front');
  const places = shown.map(picture => cards.findIndex(card => card.picture === picture));
  assert.ok(places.every(place => place >= 10 && place < 20) && places.every(a => places.every(b => a === b || Math.abs(a - b) > 1)), 'the four that are known come later and never side by side');
  assert.notDeepEqual([...places].sort((a, b) => a - b), places, 'and in another order than in the Story');
});

test('A star without a recording or without a report has no place in the walk', () => {
  const star = (id, more) => ({ id, source_id: id, plain_en: 'x', isShowcase: true, cause_kind: 'dust', showcase_index: +id, ...more });
  const list = [star('3'), star('1'), star('2', { plain_en: '' }), star('4', { isShowcase: false }), star('5')];
  assert.deepEqual(storyOrder(list, s => s.id !== '5', ['3', '9']).map(s => s.id), ['1', '3']);
  assert.deepEqual(storyOrder([1, 2, 3, 4, 5].map(n => star(String(n))), () => true, ['1'], [3, 1, 2]).map(s => s.id), ['3', '2', '4', '5', '1'], 'a find that the plan does not name comes before the film');
});

test('The walk goes on where the visitor stopped', () => {
  const kept = new Map(), storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) };
  const list = ['a', 'b', 'c'].map(id => ({ id, source_id: id }));
  let mark = createStoryMark(list, storage);
  assert.deepEqual([mark.star.id, mark.note], ['a', '3 to hear']);
  mark.reached('b');
  mark = createStoryMark(list, storage);
  assert.deepEqual([mark.star.id, mark.note], ['b', 'Go on at 2 of 3'], 'a story that was not heard to its end comes again');
  mark.told('b');
  assert.equal(createStoryMark(list, storage).star.id, 'c');
  mark.told('c');
  assert.deepEqual([mark.star.id, mark.note, kept.size], ['a', '3 to hear', 0], 'after the last star the walk begins anew');
  mark.reached('elsewhere');
  assert.equal(mark.star.id, 'a');
  kept.set('gaia_doku_stories_v1', 'gone');
  assert.equal(createStoryMark(list, storage).star.id, 'a');
  const closed = createStoryMark(list, { getItem() { throw Error('private'); }, setItem() { throw Error('private'); } });
  closed.reached('b');
  assert.equal(closed.star.id, 'b');
});

test('Play all goes on after each story, but never while somebody turns the star', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let steps = 0, idle = 9000;
  const seen = [], play = createPlayAll({ next: () => steps++, touched: () => idle, onChange: on => seen.push(on) });
  play.told(); t.mock.timers.tick(20000);
  assert.equal(steps, 0, 'only after somebody chose it');
  play.set(true); play.told(); play.told(); t.mock.timers.tick(2499);
  assert.equal(steps, 0);
  t.mock.timers.tick(1);
  assert.equal(steps, 1);
  idle = 0; play.told(); t.mock.timers.tick(2500);
  idle = 3900; t.mock.timers.tick(4000);
  assert.equal(steps, 1);
  idle = 4100; t.mock.timers.tick(250);
  assert.equal(steps, 2);
  idle = 9000; play.told(); play.stop(); t.mock.timers.tick(9000);
  assert.equal(steps, 2, 'another star takes the place');
  play.told(); play.set(false); t.mock.timers.tick(9000);
  assert.deepEqual([steps, seen], [2, [true, false]]);
});

test('A title on a small label begins with a capital letter', () => {
  assert.equal(shortTitle('The red giant that dimmed only once'), 'Red giant that dimmed only once');
  assert.equal(shortTitle('Their light comes late'), 'Their light comes late');
  for (const star of walk) assert.match(shortTitle(star.showcase_title), /^[A-Z0-9]/, star.showcase_title);
});

test('From star to star the way leads through the field of stars, and nobody is held up by it', () => {
  const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8').replace(/\r/g, ''), css = readFileSync(new URL('../stories.css', import.meta.url), 'utf8');
  const can = engine.match(/const canHop = [\s\S]*?;\n/)[0];
  for (const rule of ["mode === 'case'", '!caseFromFilm', '!reduced', '!hud.practising', '!star.isContext', 'getHighlightEntry(star.id)']) assert.ok(can.includes(rule), rule);
  assert.match(engine, /if \(instant && canHop\(cs\)\) \{ startHop\(cs, model\); return; \}\n    if \(mode === 'free'\) capturePreCaseReturn\(\);/, 'every other way is as before');
  assert.match(engine, /if \(hop\) \{ const \{ cs, model \} = hop; hop = null; void openCaseDirect\(cs, \{ initialModel: model \}\); return; \}\n    if \(freeGlide\?\.hop\) \{ freeGlide\.elapsed = freeGlide\.duration;/, 'a click is there at once');
  assert.match(engine, /else if \(!caseFromFilm && !hop && !moving && caseOrbit\.tZoom > 1\.85/, 'the way out is not taken for a visitor who pulls back');
  assert.match(engine.match(/  function setMode\(next[\s\S]*?\n  \}\n/)[0], /\n    hop = null;\n/, 'whoever leaves meanwhile stays where they went');
  assert.match(engine, /hud\.storyFlight\?\.\(!!\(freeGlide \|\| enteringStar \|\| hop\), sec\);/, '"Play all" knows that a flight is under way');
  assert.match(css, /body\.hopping :is\([^)]*#qRow[^)]*\)/);
  const [away, seconds] = ['HOP_AWAY', 'HOP_SEC'].map(name => +engine.match(new RegExp(name + ' = ([.\\d]+)'))[1]);
  assert.ok(away + seconds > 2.5 && away + seconds < 4, 'long enough to see it, short enough for 159 stars');
});
