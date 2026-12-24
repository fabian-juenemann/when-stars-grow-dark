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
const build = new Function('stage', 'performance', 'activeSceneKey', 'document', 'createGpuSampleCursor',
  "let mode='film', bootWarming=false; const glare={update(){}},proof={before(){}},frameLights=null,emptyLights=[],lens={}," +
  "withoutGlare=0,simTime=0,renderer={},camera={},dimensions={},rest={fine:false},clamp=(n,a,b)=>Math.max(a,Math.min(n,b));\n" +
  section('scene-cosmic.js', '  const galaxyGov = {', '  let galaxyOpacity = ') +
  "const cosmic={galaxyGovernor:galaxyGov,before(_,info){galaxyGov.active=true;governGalaxy(info.frameMs,info.gpuMs,true);}};\n" +
  section('engine.js', '  const cadence = {', '  // Boot initial frame') +
  "cadenceKey='film|'+activeSceneKey+'|intro'; return {cadence,galaxyGov,cosmic," +
  "warm(value){bootWarming=value;},mode(value){mode=value;}};");

function playback(scene = 'opening') {
  let now = 1;
  const samples = [], doc = {hidden:false};
  const stage = {
    continuous:true, adaptive:true, stats:new FrameStats(12), pacer:new FramePacer(),
    use(fn) { this.draw = fn; }, quality(_, adaptive) { this.adaptive = adaptive; }
  };
  const controllers = build(stage, {now:() => now}, scene, doc, stats => {
    const reader = createGpuSampleCursor(stats);
    return {read(eligible) {
      const ms = reader.read(eligible);
      samples.push(ms);
      return ms;
    }};
  });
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
  return { ...controllers, stage, samples, doc, step, run };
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

test('cuts, suspension, warming, probes and unknown intervals discard all pending timings', () => {
  const p = playback();
  for (const set of [
    ...['inCut', 'lastFrameCut', 'probing', 'paused', 'holds'].map(name => value => { p.stage[name] = value; }),
    value => { p.doc.hidden = value; }, p.warm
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

test('readings from a reused galaxy image cannot leak into a later march', () => {
  const p = playback('cosmic');
  assert.equal(p.step(16, [5, 20]), 5);
  p.cosmic.galaxyReadingsStale = true;
  assert.equal(p.step(16, [22, 23]), 0);
  p.cosmic.galaxyReadingsStale = false;
  assert.equal(p.step(16), 0);
  assert.equal(p.step(16, [7]), 7);
});
