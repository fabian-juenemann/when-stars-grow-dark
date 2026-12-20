import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
function section(first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + 1);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}

// Use the application scheduler, completion and retry callbacks. Only the
// dynamic imports, page events and clock are controlled by the test.
const build = new Function('stage', 'window', 'document', 'performance', 'renderer', 'setTimeout', 'clearTimeout', 'load',
  "let mode='film',time=0,isPaused=true,simTime=0;\n" +
  "let solarPromise=null,solarWarmed=false,solarFails=0,solarRetryAt=0;\n" +
  "let earthGaiaPromise=null,earthGaiaWarmed=false,earthGaiaFails=0,earthGaiaRetryAt=0;\n" +
  "let hypPromise=null,hypFails=0,hypRetryAt=0;\n" +
  section('  const MAX_SCENE_FAILS = ', ';') + ';\n' +
  "function ensureSolar(){if(solarFails<MAX_SCENE_FAILS&&performance.now()>=solarRetryAt)solarPromise=load('solar');}\n" +
  "function ensureEarthGaia(){if(earthGaiaFails<MAX_SCENE_FAILS&&performance.now()>=earthGaiaRetryAt)earthGaiaPromise=load('earth');}\n" +
  "function ensureHypotheses(){if(hypFails<MAX_SCENE_FAILS&&performance.now()>=hypRetryAt)hypPromise=load('hyp');}\n" +
  section('  const waitingWarmups = ', '  function waitForWarmFrame(') +
  section('  const solarDelay = ', '  const rest=stage.own(') +
  section('  const atStartGate = ', '  function run(dt)') +
  "return { frame(){updateGate(atStartGate());},\n" +
  "solar(){" + section('solarWarmed = true;', ' });') + "},\n" +
  "earth(){" + section('earthGaiaWarmed = true;', ' });') + "},\n" +
  "play(at, elapsed){isPaused=false;time=at;simTime=elapsed;updateGate(false);streamScenes(elapsed);},\n" +
  "failSolar(){solarPromise=null;solarFails++;" + section('solarRetryAt = performance.now()', '          console.error') + "},\n" +
  "failEarth(){earthGaiaPromise=null;earthGaiaFails++;" + section('earthGaiaRetryAt = performance.now()', '          console.error') + "},\n" +
  "failHyp(){hypPromise=null;hypFails++;" + section('hypRetryAt = performance.now()', '          console.error') + "}};");

function fixture() {
  let now = 0, id = 0, ticks = 0;
  const timers = new Map(), handles = new Set(), calls = [], activity = [];
  const win = new EventTarget();
  const doc = {hidden:false, gate:true, body:{classList:{contains:() => doc.gate}}};
  const prior = value => activity.push(value);
  const stage = {
    running:true, requests:0, onActivity:prior,
    own(handle) { handles.add(handle); },
    request() { this.requests++; },
    dispose() {
      this.disposed = true;
      for (const handle of handles) handle.dispose();
      handles.clear();
    }
  };
  const renderer = { ready:true, getContext() { return this.ready ? { isContextLost:() => false } : null; } };
  const app = build(stage, win, doc, {now:() => now}, renderer,
    (fn, delay) => {
      assert.equal(timers.size, 0);
      assert.ok(Number.isFinite(delay) && delay >= 250);
      timers.set(id, {at:now + delay, fn});
      return id++;
    },
    key => timers.delete(key),
    key => { calls.push([key, now]); return {}; });
  function advance(ms) {
    const until = now + ms;
    while (timers.size) {
      const [key, task] = timers.entries().next().value;
      if (task.at > until) break;
      assert.ok(++ticks < 32, 'unexpected polling');
      timers.delete(key);
      now = task.at;
      task.fn();
    }
    now = until;
  }
  function block(name, value) {
    stage[name] = value;
    if (name === 'hidden') doc.hidden = value;
    const active = !stage.hidden && !stage.lost && !stage.outside && !stage.holds && !stage.paused;
    stage.onActivity(active);
    if (active) app.frame();
  }
  app.frame();
  return { app, stage, win, doc, activity, prior, renderer, calls, timers, advance, block,
    event(type) { win.dispatchEvent(new Event(type)); }, get ticks() { return ticks; } };
}
test('deadlines remain independent of draws and pending scenes never poll', () => {
  const f = fixture();
  f.advance(300);
  f.app.frame();
  assert.equal(f.calls.length, 0);
  f.advance(1);
  assert.deepEqual(f.calls, [['solar', 301]]);
  f.advance(6200);
  assert.deepEqual(f.calls.at(-1), ['earth', 6501]);
  f.advance(60000);
  assert.equal(f.ticks, 2);
  assert.equal(f.timers.size, 0);
  f.app.earth();
  assert.deepEqual(f.calls.at(-1), ['hyp', 66501]);
  assert.equal(f.timers.size, 0);
});

test('early completion cancels the later fallback without starting the final scene too early', () => {
  const f = fixture();
  f.advance(1000);
  f.app.solar();
  assert.deepEqual(f.calls.at(-1), ['earth', 1000]);
  f.app.earth();
  f.advance(11000);
  assert.equal(f.calls.length, 2);
  f.advance(1);
  assert.deepEqual(f.calls.at(-1), ['hyp', 12001]);
  assert.equal(f.ticks, 2);
  assert.equal(f.timers.size, 0);
});

test('idle retries retain each backoff and the attempt limit after the last deadline', () => {
  const f = fixture();
  f.advance(301);
  f.app.failSolar();
  f.advance(2499);
  assert.equal(f.calls.length, 1);
  f.advance(1);
  assert.deepEqual(f.calls.at(-1), ['solar', 2801]);
  f.app.solar();
  f.app.failEarth();
  f.advance(2500);
  assert.deepEqual(f.calls.at(-1), ['earth', 5301]);
  f.app.earth();
  f.advance(6700);
  f.app.failHyp();
  f.advance(2500);
  f.app.failHyp();
  f.advance(5000);
  f.app.failHyp();
  f.advance(60000);
  assert.deepEqual(f.calls.slice(-3), [['hyp', 12001], ['hyp', 14501], ['hyp', 19501]]);
  assert.equal(f.timers.size, 0);
});

test('every Stage suspension freezes elapsed preparation time, including timer zero', () => {
  for (const reason of ['hidden', 'lost', 'outside', 'holds', 'paused']) {
    const f = fixture();
    f.advance(50);
    f.block(reason, true);
    assert.equal(f.timers.size, 0);
    f.advance(60000);
    f.block(reason, false);
    f.advance(250);
    assert.equal(f.calls.length, 0);
    f.advance(1);
    assert.deepEqual(f.calls, [['solar', 60301]]);
    assert.deepEqual(f.activity, [false, true]);
  }
});

test('page cache alone requests one live frame and tolerates repeated show events', () => {
  const f = fixture();
  f.event('pageshow');
  assert.equal(f.stage.requests, 0);
  f.event('pagehide');
  f.advance(45000);
  f.app.frame();
  assert.equal(f.timers.size, 0);
  f.event('pageshow');
  f.event('pageshow');
  assert.equal(f.stage.requests, 1);
  f.app.frame();
  f.advance(301);
  assert.deepEqual(f.calls, [['solar', 45301]]);
});

test('a late completion, page cache, visibility and partial GL restoration can overlap', () => {
  const f = fixture();
  f.advance(1000);
  f.event('pagehide');
  f.block('hidden', true);
  f.block('lost', true);
  f.advance(9000);
  f.app.solar();
  f.block('hidden', false);
  f.event('pageshow');
  f.renderer.ready = false;
  f.block('lost', false);
  assert.equal(f.timers.size, 0);
  f.advance(51000);
  assert.equal(f.calls.length, 1);
  f.renderer.ready = true;
  f.app.frame();
  assert.deepEqual(f.calls.at(-1), ['earth', 61000]);
  f.app.earth();
  f.advance(11000);
  assert.equal(f.calls.length, 2);
  f.advance(1);
  assert.deepEqual(f.calls.at(-1), ['hyp', 72001]);
});

test('leaving the gate retains normal film preparation and disposal restores all handlers', () => {
  const f = fixture();
  f.app.play(23, .5);
  f.app.solar();
  f.app.earth();
  f.app.play(90, 20);
  assert.deepEqual(f.calls.map(row => row[0]), ['solar', 'earth']);
  f.app.play(109, 20);
  assert.deepEqual(f.calls.at(-1), ['hyp', 0]);
  assert.equal(f.timers.size, 0);
  const g = fixture();
  g.stage.dispose();
  assert.equal(g.stage.onActivity, g.prior);
  for (const name of ['pagehide', 'pageshow']) assert.equal(getEventListeners(g.win, name).length, 0);
  g.app.solar();
  g.advance(60000);
  assert.equal(g.calls.length, 0);
  assert.equal(g.timers.size, 0);
});
