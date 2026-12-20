import test from 'node:test';
import assert from 'node:assert/strict';
import { movementGoal, flightPrompt, centreOffset } from '../src/flight-tutorial.js';
import { destinations, flightLesson, guideLesson, guideProgress } from '../src/explore-guide.js';

function profile(entries = []) {
  const values = new Map(entries);
  return {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value)
  };
}

test('A viewer of the previous Explore hint still gets the film handover', () => {
  const site = profile([['gaia_doku_explore_intro_v1', '1']]);
  const visitor = guideProgress(site);
  assert.equal(visitor.offer('discover'), false);
  assert.equal(visitor.offer('story'), true);
  visitor.mark('story');
  assert.equal(guideProgress(site).offer('story'), false);
  assert.equal(guideProgress(site).offer('web'), true);
});

test('Tips are independent. The handover already covers the Milky Way', () => {
  const site = profile();
  const visitor = guideProgress(site);
  assert.equal(visitor.offer('story'), true);
  visitor.mark('story');
  assert.equal(visitor.offer('discover'), false);
  for (const id of ['map', 'solar', 'orbit', 'web', 'source', 'star']) {
    assert.equal(visitor.offer(id), true);
    visitor.mark(id);
    assert.equal(visitor.offer(id), false);
    assert.equal(guideProgress(site).offer(id), false);
  }
  assert.equal(visitor.offer('missing'), false);
});

test('Skip and restore apply to new levels and survive a reload', () => {
  const site = profile([['gaia_doku_explore_intro_v1', '1']]);
  guideProgress(site).skip();
  const quiet = guideProgress(site);
  assert.equal(quiet.offer('story'), false);
  assert.equal(quiet.offer('map'), false);
  quiet.restart();
  assert.equal(guideProgress(site).offer('story'), true);
  assert.equal(guideProgress(site).offer('discover'), true);
});

test('Blocked storage leaves a session guide and no timer dependency', () => {
  const blocked = () => { throw Error('Storage unavailable'); };
  const visitor = guideProgress({ getItem: blocked, setItem: blocked });
  visitor.mark('solar');
  assert.equal(visitor.offer('solar'), false);
  assert.equal(visitor.offer('story'), true);
  visitor.skip();
  assert.equal(visitor.offer('web'), false);
  visitor.restart();
  assert.equal(visitor.offer('web'), true);
});

test('The flight guide follows the selected object and actual controls', () => {
  const view = (key, focus = null) => flightLesson(key, 'cosmic', null, focus, false, false);
  assert.equal(view(null), 'discover');
  for (const stop of ['nebula:orion', 'find:example', 'visit:example', 'located']) {
    assert.equal(view(stop), 'close');
    assert.equal(guideLesson(view(stop)).routes[0][0], 'discover');
  }
  assert.equal(view('web'), 'web');
  assert.equal(view('view:M31'), 'nearby');
  assert.equal(view('observable'), 'horizon');
  assert.equal(view('cmb'), 'horizon');
  assert.equal(view('web', {}), 'source');
  assert.equal(flightLesson('web', 'cosmic', null, null, true, true), 'survey');
  assert.equal(flightLesson('galaxy', 'cosmic', null, null, false, true), 'web');
  assert.equal(flightLesson('earth', 'earthGaia'), 'earth');
  assert.equal(flightLesson('gaia', 'earthGaia'), 'earth');
  assert.equal(flightLesson('solar', 'solar'), 'solar');
  assert.equal(flightLesson('saturn', 'solar', { key: 'saturn' }), 'orbit');
  assert.equal(flightLesson('saturn', 'solar', null), 'solar');
});

test('Flight instructions match the available input and do not assume a mouse wheel', () => {
  assert.match(guideLesson('story').controls, /Hold W.+S/);
  assert.match(guideLesson('story', { touch: true }).controls, /Spread.+pinch/);
  assert.match(guideLesson('web').task, /Click.+W.+S/);
  assert.match(guideLesson('web', { touch: true }).task, /Tap.+pinch/);
  assert.match(guideLesson('orbit').controls, /trackpad/);
  for (const id of ['story', 'discover', 'web', 'solar', 'star', 'map', 'orbit']) {
    const { task, controls } = guideLesson(id, { touch: true });
    assert.doesNotMatch(task + controls, /\b(?:click|wheel|WASD|W|S|Shift)\b/i);
  }
});

test('Do not direct a visitor to a missing marker or a hidden return button', () => {
  assert.doesNotMatch(guideLesson('story', { markers: false }).task, /Choose a gold/);
  assert.doesNotMatch(guideLesson('solar', { markers: false }).task, /Fly closer/);
  const source = guideLesson('source', { canReturn: false });
  assert.doesNotMatch(source.task, /Previous view/);
  assert.ok(!source.routes.some(([key]) => key === 'back'));
});

test('The study is the first route and every lesson fits on a short card', () => {
  assert.deepEqual(guideLesson('story').routes.map(([id]) => id), ['star', 'web', 'saturn']);
  assert.ok(destinations[0][1].some(([key]) => key === 'film_stars'));
  for (const id of ['story', 'discover', 'web', 'solar', 'orbit', 'nearby', 'survey', 'source',
    'horizon', 'earth', 'map', 'star', 'alpha', 'giants', 'object']) {
    const { title, task, routes } = guideLesson(id);
    assert.ok(title && task.length < 150, id);
    assert.ok(routes.length > 0 && routes.length <= 3, id);
    assert.equal(new Set(routes.map(([key]) => key)).size, routes.length, id);
  }
});

test('Starting in Explore leaves a one-time destination hint for the end of Story', () => {
  const site = profile();
  guideProgress(site).mark('practice');
  const visitor = guideProgress(site);
  assert.equal(visitor.offer('discover'), false);
  assert.equal(visitor.offer('practice'), false);
  assert.equal(visitor.offer('story'), true);
  visitor.mark('story');
  assert.equal(guideProgress(site).offer('story'), false);
});

test('The previous static guide cannot hide the first practice flight', () => {
  const site = profile([['gaia_doku_guide_v2', 'discover,story,map']]);
  const visitor = guideProgress(site);
  assert.equal(visitor.offer('practice'), true);
  visitor.mark('practice');
  const again = guideProgress(site);
  for (const id of ['practice', 'story', 'discover', 'map']) assert.equal(again.offer(id), false);
  assert.equal(again.offer('web'), true);
  again.restart();
  assert.equal(guideProgress(site).offer('practice'), true);
  again.skip();
  assert.equal(guideProgress(site).offer('practice'), false);
});

test('Flight exercises require real movement with the right sign', () => {
  const inward = movementGoal('in');
  const outward = movementGoal('out');
  assert.equal(inward(-.4), 0);
  assert.equal(outward(.4), 0);
  assert.equal(inward(0), 0);
  assert.equal(inward(NaN), 0);
  assert.ok(inward(.034) < 1);
  assert.equal(inward(.052), 1);
  assert.ok(outward(-.01) < 1);
  assert.equal(outward(-.09), 1);
  const look = movementGoal('look');
  assert.ok(look(.01, 0) < .1);
  assert.equal(look(-.01, 0), 0);
  assert.equal(look(.09, -.09), 1);
  assert.equal(movementGoal('star')(.2), 0);
});

test('The device and actual target determine each instruction', () => {
  assert.match(flightPrompt('in', false)[1], /Hold W/);
  assert.match(flightPrompt('out', false)[1], /Hold S/);
  assert.match(flightPrompt('in', true)[1], /Spread/);
  assert.match(flightPrompt('out', true)[1], /together/);
  assert.match(flightPrompt('star', true, true)[1], /Tap Stars/);
  for (const id of ['look', 'in', 'out', 'web', 'discover', 'star']) {
    assert.doesNotMatch(flightPrompt(id, true).join(' '), /\b(?:click|wheel|W|S|mouse)\b/i);
  }
});

test('Nearby views describe only markers the visitor can use', () => {
  for (const id of ['nearby', 'close']) {
    assert.match(guideLesson(id, { touch: true }).task, /Tap a marker/);
    assert.match(guideLesson(id, { markers: false }).task, /Turn on Markers/);
    assert.ok(guideLesson(id).routes.length >= 3);
  }
});

test('A short tutorial keeps the close button below the sound and caption controls', () => {
  const card = { width: 300, height: 125 };
  const button = { top: 186, bottom: 222, left: 13, right: 75 };
  const moved = (280 - card.height) / 2 + centreOffset(360, 280, card, button, 47);
  assert.ok(moved >= 47 && moved + card.height <= button.top - 6);
  const blocked = { top: 161, bottom: 205, left: 81, right: 125 };
  assert.equal(centreOffset(320, 320, card, blocked, 47), null);
  const other = { top: 104, bottom: 148, left: 81, right: 125 };
  const below = (320 - card.height) / 2 + centreOffset(320, 320, card, other, 47);
  assert.ok(below >= other.bottom + 6 && below + card.height <= 310);
});

test('The card stays centred unless the highlighted control needs room', () => {
  const card = { width: 360, height: 156 };
  assert.equal(centreOffset(390, 844, card, null), 0);
  assert.equal(centreOffset(390, 844, card, { top: 740, bottom: 784, left: 12, right: 80 }), 0);
  assert.equal(centreOffset(1280, 720, card, { top: 340, bottom: 384, left: 66, right: 110 }), 0);
  for (const height of [320, 568, 844]) {
    const top = height / 2 - 22;
    const y = centreOffset(390, height, card, { top, bottom: top + 44, left: 82, right: 126 });
    if (height === 320) {
      assert.equal(y, null, 'Choose another target if no safe placement exists');
      continue;
    }
    const moved = (height - card.height) / 2 + y;
    assert.ok(moved >= 10 && moved + card.height <= height - 10);
    assert.ok(moved > top + 49 || moved + card.height < top - 5);
  }
});
