import { createFlightCheck } from '../src/calm.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FrameStats, FramePacer } from '../../salt-engine/engine/runtime.js';
import { createGpuSampleCursor } from '../../salt-engine/engine/gpu-samples.js';

// Run the real film and galaxy controllers without rendering. Time steps
// represent simulated frame intervals, not a measurement of execution cost.
function section(path, first, after) {
  const source = readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
  const i = source.indexOf(first), j = source.indexOf(after, i + 1);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}
const build = new Function('stage', 'performance', 'activeSceneKey', 'document', 'createGpuSampleCursor', 'flightCheck',
  "let saving=false, swift=false, savingPicture=false; const flightDetail={full:null,lines:Infinity}; let calmLevel='full', mode='film', bootWarming=false, storyRehearsal=null; const glare={update(){}},proof={before(){}},frameLights=null,emptyLights=[],lens={}," +
  "withoutGlare=0,simTime=0,renderer={},camera={},dimensions={},rest={fine:false},clamp=(n,a,b)=>Math.max(a,Math.min(n,b));\n" +
  section('scene-cosmic.js', '  const galaxyGov = {', '  let galaxyOpacity = ') +
  "const cosmic={galaxyGovernor:galaxyGov,before(_,info){galaxyGov.active=true;governGalaxy(info.frameMs,info.gpuMs,true);}};\n" +
  section('engine.js', '  const cadence = {', '  // Boot initial frame') +
  "cadenceKey='film|'+activeSceneKey+'|intro'; return {cadence,galaxyGov,cosmic," +
  "warm(value){bootWarming=value;},rehearse(value){storyRehearsal=value?1:null;},mode(value){mode=value;},save(value){saving=value;},calm(value){calmLevel=value;},fly(value){swift=value;}};");

function playback(scene = 'opening') {
  let now = 1;
  const samples = [], doc = {hidden:false};
  const stage = {
    continuous:true, adaptive:true, budget:{scale:1,max:1,ms:1000/30}, stats:new FrameStats(12), pacer:new FramePacer(),
    use(fn) { this.draw = fn; }, quality(_, adaptive) { this.adaptive = adaptive; }
  };
  const flightCheck = createFlightCheck();
  const controllers = build(stage, {now:() => now}, scene, doc, stats => {
    const reader = createGpuSampleCursor(stats);
    return {read(eligible) {
      const ms = reader.read(eligible);
      samples.push(ms);
      return ms;
    }};
  }, flightCheck);
  stage.draw();
  samples.length = 0;
  function step(dt, replies = []) {
    now += dt;
    for (const ms of replies) stage.stats.gpuSample(ms);
    stage.draw();
    return samples.at(-1);
  }
  function run(dt, count, batch = [], period = 1) {
    for (let i = 0; i < count; i++) step(dt, i % period === 0 ? batch : []);
  }
  return { ...controllers, flightCheck, stage, samples, doc, step, run };
}

test('one slow sample cannot lower a stable film cadence or galaxy resolution', () => {
  for (const scene of ['opening', 'cosmic']) {
    const p = playback(scene);
    p.run(16, 132, [21], 1000);
    assert.deepEqual(p.samples.filter(Boolean), [21]);
    assert.equal(p.cadence.locked, false);
    assert.equal(p.galaxyGov.factor, 1);
  }
});

test('one fast reply cannot mask long frame intervals when the timer stalls', () => {
  for (const batch of [[], [5]]) {
    const film = playback(), galaxy = playback('cosmic');
    for (const p of [film, galaxy]) {
      p.run(33, 69, batch, 1000);
      assert.deepEqual(p.samples.filter(Boolean), batch);
    }
    assert.equal(film.cadence.locked, true);
    assert.equal(film.stage.pacer.divisor, true);
    assert.equal(film.stage.pacer.fps, 30);
    assert.equal(galaxy.cadence.locked, false);
    assert.equal(galaxy.galaxyGov.factor, .81);
  }
});

test('delayed groups count every duration once and preserve the original thresholds', () => {
  for (const batch of [[4, 4, 4, 23], [20, 20, 20, 20], [21], [5]]) {
    const film = playback(), galaxy = playback('cosmic');
    for (const p of [film, galaxy]) {
      p.run(16, 132, batch, batch.length);
      assert.deepEqual(p.samples, Array.from({length:132}, (_, i) => batch[i % batch.length]));
    }
    const over = batch[0] > 16.2;
    assert.equal(film.cadence.locked, over);
    assert.equal(galaxy.galaxyGov.factor, over ? .81 : 1);
  }
});

test('only sustained fresh headroom can unlock the film and interactive modes restore the pace', () => {
  const p = playback();
  p.run(16, 132, [20]);
  assert.equal(p.cadence.locked, true);
  p.run(33, 100, [4], 1000);
  assert.equal(p.cadence.locked, true);
  p.run(33, 130, [4]);
  assert.equal(p.cadence.locked, false);
  assert.equal(p.stage.adaptive, true);
  p.run(16, 150, [23]);
  assert.equal(p.cadence.locked, true);
  p.mode('free');
  p.step(16, [23]);
  assert.equal(p.cadence.locked, false);
  assert.equal(p.stage.pacer.fps, 0);
  assert.equal(p.stage.pacer.divisor, false);
});

test('cuts, suspension, warming, rehearsal, probes and unknown intervals discard all pending timings', () => {
  const p = playback();
  for (const set of [
    ...['inCut', 'lastFrameCut', 'probing', 'paused', 'holds'].map(name => value => { p.stage[name] = value; }),
    value => { p.doc.hidden = value; }, p.warm, p.rehearse
  ]) {
    assert.equal(p.step(16, [5, 23]), 5);
    set(true);
    assert.equal(p.step(16, [19, 20]), 0);
    set(false);
    assert.equal(p.step(16, [21]), 0);
    assert.equal(p.step(16), 0);
  }
  assert.equal(p.step(16, [7, 8]), 7);
  assert.equal(p.step(160, [23]), 0);
  assert.equal(p.step(16), 0);
  assert.equal(p.step(16, [4, 5]), 4);
  p.stage.stats.invalidate();
  assert.equal(p.step(16, [8, 9]), 8);
  assert.equal(p.step(16), 9);
  p.stage.stats.reset();
  assert.equal(p.step(16), 0);
});

test('a calm view draws 30 pictures a second, never counts them as an overload and gives the pace back', () => {
  for (const scene of ['opening', 'cosmic']) for (const batch of [[], [5]]) {
    const p = playback(scene);
    p.calm('half');
    p.run(33, 200, batch);
    assert.equal(p.stage.pacer.fps, 30);
    assert.equal(p.stage.pacer.divisor, true);
    assert.equal(p.stage.adaptive, false);
    assert.equal(p.cadence.locked, false);
    assert.equal(p.galaxyGov.factor, 1);
    p.calm('full');
    p.step(16, [5]);
    assert.equal(p.stage.pacer.fps, 0);
    assert.equal(p.stage.pacer.divisor, false);
    assert.equal(p.stage.adaptive, true);
  }
});

test('whoever saves energy keeps a resolution that answers to the load, but only below 24 pictures a second', () => {
  const p = playback();
  p.mode('free'); p.save(true); p.calm('half');
  p.run(33, 5, [5]);
  assert.equal(p.stage.pacer.fps, 30);
  assert.equal(p.stage.adaptive, true);
  assert.equal(p.stage.budget.ms, 1000 / 24);
  // The switch works in the middle of a calm view, in both directions.
  p.save(false); p.step(33, [5]);
  p.calm('full'); p.step(16, [5]);
  assert.deepEqual([p.stage.adaptive, p.stage.budget.ms, p.stage.pacer.fps], [true, 1000 / 30, 0]);
});

test('a calm part of the film and an overload do not undo each other', () => {
  const p = playback();
  p.run(16, 132, [20]);
  assert.equal(p.cadence.locked, true);
  p.calm('half');
  p.run(33, 10, [20]);
  p.calm('full');
  p.step(33, [20]);
  assert.equal(p.cadence.locked, true);
  assert.equal(p.stage.pacer.fps, 30);
  p.calm('half');
  p.run(33, 130, [4]);
  assert.equal(p.cadence.locked, false);
  assert.equal(p.stage.pacer.fps, 30);
  p.calm('full');
  p.step(16, [4]);
  assert.equal(p.stage.pacer.fps, 0);
  assert.equal(p.stage.adaptive, true);
});

test('readings from a reused galaxy image cannot leak into a later march', () => {
  const p = playback('cosmic');
  assert.equal(p.step(16, [5, 20]), 5);
  p.cosmic.galaxyReadingsStale = true;
  assert.equal(p.step(16, [22, 23]), 0);
  p.cosmic.galaxyReadingsStale = false;
  assert.equal(p.step(16), 0);
  assert.equal(p.step(16, [7]), 7);
});

test('a flight of a page that saves energy keeps all pictures only while the device draws them evenly', () => {
  for (const [ms, even] of [[16.7, true], [33.4, false]]) {
    const p = playback(); p.save(true); p.calm('full'); p.fly(true); p.run(ms, 90);
    assert.equal(p.flightCheck.even, even, ms + ' ms');
  }
  // The steady 30 pictures between the flights say nothing.
  const p = playback(); p.save(true); p.calm('half'); p.run(33.4, 200); assert.equal(p.flightCheck.even, true);
});
