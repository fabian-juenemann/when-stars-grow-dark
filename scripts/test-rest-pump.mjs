import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Exercise the exact application closures with controlled GPU and browser
// callbacks. No DOM, real timers, renderer or network access is required.
const source = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
function section(first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + 1);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}
const build = new Function('stage', 'renderer', 'setTimeout', 'clearTimeout',
  'uploadViaBitmap', 'compileChunkForcedVisible', 'passTarget', 'calm',
  'const lean = false, caps = {parallelCompile:true}, hud = {}, audio = {}, bootWarming = false;\n' +
  section('  const warmJobs = ', '  const caps = features') +
  section('  const waitingWarmups = ', '  // A spacecraft model') +
  'return { start:warmSceneTexturesAndShaders, warmJobs, waitingWarmups };');

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
function fixture() {
  const tasks = new Set(), handles = new Set(), timers = new Map(), calls = [], requests = [];
  let id = 0;
  const state = { gl:'live', upload: async () => false, compile: async () => {}, calm: () => {}, active:false };
  const stage = {
    request(n) { requests.push(n); },
    own(h) { handles.add(h); },
    use(fn) { tasks.add(fn); return () => tasks.delete(fn); },
    dispose() {
      stage.disposed = true;
      for (const h of handles) h.dispose();
      handles.clear();
    }
  };
  const renderer = {
    compileAsync() {},
    getContext() {
      if (state.gl === 'throw') throw Error('Partial restoration');
      if (state.gl === 'none') return null;
      if (state.gl === 'legacy') return {};
      return { isContextLost: () => state.gl === 'lost' };
    },
    initTexture(t) { calls.push('init ' + t.name); }
  };
  const api = build(stage, renderer,
    (fn, delay) => { timers.set(id, {fn, delay}); return id++; },
    key => timers.delete(key),
    t => { calls.push('upload ' + t.name); return state.upload(t); },
    mesh => { calls.push('compile ' + mesh.name); return state.compile(mesh); },
    () => null, () => state.calm());
  function start(label = 'solar') {
    const map = { isTexture:true, name:label };
    const mesh = { name:label, traverse(fn) { fn({ isMesh:true, material:{ map, envMap:map } }); } };
    return api.start({ children:[mesh] }, label, () => state.active);
  }
  async function draw() { for (const task of tasks) task(); await flush(); }
  async function tick(delay) {
    const next = timers.entries().next().value;
    assert.ok(next, 'missing timer');
    const [key, timer] = next;
    timers.delete(key);
    assert.equal(timer.delay, delay);
    timer.fn();
    await flush();
  }
  function context(lost) { stage.lost = lost; stage.onContext(lost); }
  function empty() {
    assert.equal(api.warmJobs.size, 0);
    assert.equal(api.waitingWarmups.size, 0);
    assert.equal(tasks.size, 0);
    assert.equal(timers.size, 0);
  }
  return { stage, renderer, state, calls, requests, tasks, timers, start, tick, draw, context, empty };
}

test('normal upload, duplicate texture and compile retain the original gaps', async () => {
  const f = fixture();
  const promise = f.start();
  await f.tick(80);
  await f.tick(80);
  await f.tick(88);
  await promise;
  assert.deepEqual(f.calls, ['upload solar', 'init solar', 'compile solar']);
  assert.deepEqual(f.requests, []);
  f.empty();
});

test('a direct upload waits for a calm moment and for nothing else', async () => {
  const f = fixture();
  let quiet;
  f.state.calm = () => new Promise(resolve => { quiet = resolve; });
  const done = f.start();
  await f.tick(80);
  assert.deepEqual(f.calls, ['upload solar']);
  // The context is lost while the upload waits. The old turn must not touch the new one.
  f.context(true);
  quiet(); await flush();
  assert.deepEqual(f.calls, ['upload solar']);
  f.context(false);
  await f.draw();
  quiet(); await flush();
  assert.deepEqual(f.calls, ['upload solar', 'upload solar', 'init solar']);
  await f.tick(80); await f.tick(88);
  await done;
  // A decoded picture has waited already.
  f.state.upload = async () => true;
  f.state.calm = () => assert.fail('no second wait');
  const next = f.start('earthGaia');
  await f.tick(120); await f.tick(80); await f.tick(88);
  await next;
  assert.deepEqual(f.calls.slice(3), ['compile solar', 'upload earthGaia', 'compile earthGaia']);
  f.empty();
});

test('one frame task waits through a partial restore without polling or requesting frames', async () => {
  const f = fixture();
  const first = f.start();
  f.context(true);
  const second = f.start('earthGaia');
  assert.equal(f.tasks.size, 1);
  assert.equal(f.timers.size, 0);
  f.context(false);
  for (const gl of ['lost', 'throw', 'none']) {
    f.state.gl = gl;
    await f.draw();
    assert.equal(f.timers.size, 0);
    assert.equal(f.tasks.size, 1);
    assert.deepEqual(f.calls, []);
  }
  assert.deepEqual(f.requests, [3]);
  f.state.gl = 'live';
  await f.draw();
  assert.equal(f.tasks.size, 0);
  assert.equal(f.timers.size, 2);
  assert.deepEqual(f.calls, ['upload solar', 'upload earthGaia', 'init solar', 'init earthGaia']);
  f.state.active = true;
  await f.tick(80);
  await f.tick(80);
  await Promise.all([first, second]);
  f.empty();
});

test('a queued resume from an obsolete context cannot start a second upload', async () => {
  const f = fixture();
  f.context(true);
  const done = f.start();
  f.context(false);
  const obsolete = f.draw();
  f.context(true);
  f.context(false);
  await f.draw();
  await obsolete;
  assert.deepEqual(f.calls, ['upload solar', 'init solar']);
  await f.tick(80);
  await f.tick(88);
  await done;
  f.empty();
});

test('a late bitmap and a late shader cannot block or repeat work after two losses', async () => {
  const f = fixture();
  let endUpload, endCompile;
  f.state.upload = () => new Promise(resolve => { endUpload = resolve; });
  f.state.compile = () => new Promise((_, reject) => { endCompile = reject; });
  const done = f.start();
  await f.tick(80);
  f.context(true);
  f.state.upload = async () => true;
  f.context(false);
  await f.draw();
  await f.tick(80);
  f.context(true);
  f.state.compile = async () => {};
  f.context(false);
  await f.draw();
  await f.tick(80);
  await f.tick(88);
  await done;
  endUpload(false);
  endCompile(Error('Lost link'));
  await flush();
  assert.deepEqual(f.calls, ['upload solar', 'upload solar', 'compile solar', 'upload solar', 'compile solar']);
  f.empty();
});

test('background work waits for a visible frame and missing optional GL methods are tolerated', async () => {
  for (const key of ['hidden', 'outside', 'holds', 'paused']) {
    const f = fixture();
    f.stage[key] = true;
    const done = f.start();
    assert.equal(f.timers.size, 0);
    await f.draw();
    assert.deepEqual(f.calls, []);
    f.stage[key] = false;
    f.state.gl = 'legacy';
    await f.draw();
    delete f.renderer.getContext;
    await f.tick(80);
    await f.tick(88);
    await done;
    assert.deepEqual(f.calls, ['upload solar', 'init solar', 'compile solar']);
    f.empty();
  }
});

test('disposal releases queued, sleeping and unfinished work, including timer zero', async () => {
  for (const mode of ['timer', 'waiting', 'upload', 'after frame']) {
    const f = fixture();
    let finish;
    f.state.upload = () => new Promise(resolve => { finish = resolve; });
    const done = f.start();
    if (mode === 'upload') await f.tick(80);
    if (mode === 'waiting' || mode === 'after frame') f.context(true);
    if (mode === 'after frame') { f.context(false); void f.draw(); }
    f.stage.dispose();
    finish?.(false);
    await done;
    await flush();
    f.empty();
    assert.deepEqual(f.calls, mode === 'upload' ? ['upload solar'] : []);
  }
});

test('the Explore key detects camera, selection, labels and shader-visible grading changes', () => {
  const read = new Function('view',
    'const {chart,lensSnap,lens,camera,_lensSm,freeStopKey,realGalaxiesVisible,locatedStar,sightline,hud,cosmic,starBackdrop}=view;\n' +
    section('  function exploreViewKey()', '  const atStartGate') + 'return exploreViewKey();');
  const view = {
    cosmic:{starSets:{choice:'galaxy',status:'ready'}}, starBackdrop:.6, chart:{}, lens:{}, lensSnap:false, hud:{}, _lensSm:new Float64Array([.18, .96, .58, .22, 1.02, 1.05, 0, .09]),
    camera:{ matrixWorld:{elements:[1]}, projectionMatrix:{elements:[1]} }
  };
  const first = read(view);
  assert.equal(typeof first, 'string');
  view._lensSm[0] += 1e-14;
  assert.equal(read(view), first);
  for (const change of [
    { hud:{exploreLabels:true} }, { freeStopKey:'web' }, { realGalaxiesVisible:true },
    { chart:{current:{passageGain:1,record:{id:'b'}}} },
    { cosmic:{starSets:{choice:'gaia',status:'ready'}} }, { cosmic:{starSets:{choice:'galaxy',status:'loading'}} }, { starBackdrop:.5 },
    { camera:{...view.camera,matrixWorld:{elements:[1 + Number.EPSILON]}} }
  ]) assert.notEqual(read({...view,...change}), first);
  for (let i = 0; i < view._lensSm.length; i++) {
    const grade = view._lensSm.slice();
    grade[i] += .001;
    assert.notEqual(read({...view, _lensSm:grade}), first);
  }
  for (const change of [
    { chart:{waiting:true} }, { chart:{current:{passageGain:.8}} }, { lensSnap:true },
    { lens:{temporal:{}} }, { lens:{autoExposure:{enabled:true}} }, { _lensSm:[NaN] }
  ]) assert.equal(read({...view,...change}), undefined);
});
