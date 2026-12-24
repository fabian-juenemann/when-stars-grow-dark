import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStagePrewarmer } from '../../salt-engine/engine/prewarm.js';

const source = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
function section(first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + 1);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}

// Use the real preparation and recovery closures. Texture uploads are
// controlled so a second loss can be placed precisely between completions.
const build = new Function('stage', 'state', 'createStagePrewarmer',
  'const renderer=stage.renderer,caps={},camera={},hud={},audio={},atStartGate=()=>state.gate,leftStart=()=>!state.gate,warmAtRest=()=>{};\n' +
  section('  const warmJobs = ', '  const caps = features') +
  section('  const waitingWarmups = ', '  // Upload all textures') +
  "const solar={scene:{}},earthGaia={scene:{}},activeSceneKey='cosmic';\n" +
  'let solarWarmed=!state.wait,earthGaiaWarmed=true,solarWarmP=state.wait,earthGaiaWarmP=null;\n' +
  'const warmSceneTexturesAndShaders=(_,name)=>{state.calls.push(name);return new Promise(ok=>state.finish=ok);};\n' +
  section('  function warmSolar(', '  // Both planet scenes are complete') +
  section('  function warmEarth(', '  function ensureEarthGaia(') +
  "const mode='film',isPaused=true,time=0,setFilmPrepPct=pct=>state.progress.push(pct);\n" +
  'let filmPrep=state.mobile?null:Promise.resolve(),filmPrepBusy=0,bootWarming=false,hypSerialWarmed=state.film;\n' +
  "let galaxiesReady=null,galaxiesThere=false,cancelHypWarm=null,hypRestWaiting=false,hypRestWarm=state.mobile?()=>state.calls.push('idle'):state.rest?()=>{if(hypRestBlockedByFilm())hypRestWaiting=true;else state.calls.push('rest');}:null;\n" +
  section('  const hypRestBlockedByFilm', '  let earthGaiaFails') +
  "const hypotheses={scene:{},getPrewarmItems:()=>[{key:'a',object:{visible:false}}]},hypTexList=[],hypFilmKeys=()=>new Set(['a']);\n" +
  "const compileChunkForcedVisible=()=>{state.calls.push('link');return state.link;},passTarget=()=>null;\n" +
  "const calm=()=>{},nextFrame=async()=>{},drawRehearsal=()=>state.calls.push('draw');\n" +
  section('  async function warmHypFilmStages(h)', '  // One synchronous') +
  section('  const filmPending = ', '  function prepareFilm()') +
  'return { burst(){bootWarming=true;return warmHypFilmStages(hypotheses).finally(()=>{bootWarming=false;});},\n' +
  'get busy(){return filmPrepBusy;}, get ready(){return hypSerialWarmed;}, prepared:filmPrepared, get pending(){return filmPending();}};');

const flush = async () => { for (let i=0; i<24; i++) await Promise.resolve(); };
function fixture(options = {}) {
  const tasks = new Set(), handles = new Set();
  const state = {gate:true,film:true,live:true,calls:[],progress:[],...options};
  const stage = {
    canvas:new EventTarget(), renderer:{compileAsync(){},getContext:() => state.live ? {} : null},
    own(h) { handles.add(h); }, use(fn) { tasks.add(fn); return () => tasks.delete(fn); },
    request() {}, draw() { for (const fn of tasks) fn(); },
    dispose() { this.disposed = true; for (const h of handles) h.dispose(); },
    loss(value) {
      this.lost = value;
      this.onContext(value);
      this.canvas.dispatchEvent(new Event(value ? 'webglcontextlost' : 'webglcontextrestored'));
    }
  };
  const app = build(stage, state, createStagePrewarmer);
  return {stage,state,app,cycles() { stage.loss(true); stage.loss(false); stage.draw(); return flush(); }};
}

test('the opening screen restores completed scenes in order after the first valid frame', async () => {
  const {stage, state, app, cycles} = fixture({live:false});
  await cycles();
  assert.equal(app.ready, false);
  assert.deepEqual(state.calls, []);
  state.live = true;
  stage.draw(); await flush();
  assert.deepEqual(state.calls, ['solar']);
  state.finish(); await flush();
  assert.deepEqual(state.calls, ['solar', 'earthGaia']);
  state.finish(); await flush();
  assert.deepEqual(state.calls, ['solar', 'earthGaia', 'link', 'draw']);
  assert.equal(app.ready, true);
  assert.equal(app.busy, 0);
});

test('after the repeated work the start screen says "Ready" and the other stages resume', async () => {
  const {state, app, cycles} = fixture({rest:true});
  await cycles();
  state.finish(); await flush();
  assert.deepEqual([state.calls, state.progress, app.busy], [['solar', 'earthGaia'], [], 1]);
  state.finish(); await flush();
  assert.deepEqual([state.calls, state.progress, app.busy], [['solar', 'earthGaia', 'link', 'draw', 'rest'], [100], 0]);
});

test('a start while lost work waits for a frame begins after the repeated work', async () => {
  const {stage, state, app} = fixture();
  let begun = false;
  assert.equal(app.pending, false);
  stage.loss(true);
  assert.deepEqual([app.pending, app.busy], [true, 0]);
  void app.prepared().then(() => { begun = true; });
  await flush();
  stage.loss(false); await flush();
  assert.equal(begun, false);
  stage.draw(); await flush();
  assert.deepEqual([app.pending, app.busy, state.calls], [true, 1, ['solar']]);
  state.finish(); await flush();
  assert.equal(begun, false);
  state.finish(); await flush();
  assert.deepEqual([begun, app.pending, app.ready], [true, false, true]);
  // Phones prepare nothing ahead of the film, so nothing holds their start.
  const phone = fixture({mobile:true});
  phone.stage.loss(true);
  assert.equal(phone.app.pending, false);
});

test('closing the app ends every wait for a frame', async () => {
  const {stage, state, app} = fixture();
  let over = false;
  stage.loss(true);
  void app.prepared().then(() => { over = true; });
  await flush();
  stage.dispose(); await flush();
  assert.deepEqual([over, app.pending, state.calls, state.progress], [true, false, [], []]);
});

test('pending planet preparation is awaited once and mobile preparation stays paced', async () => {
  let complete;
  const wait = new Promise(resolve => { complete = resolve; });
  const {state,cycles} = fixture({wait, mobile:true});
  await cycles();
  assert.deepEqual(state.calls, []);
  complete(); await flush();
  assert.deepEqual(state.calls, ['earthGaia']);
  state.finish(); await flush();
  assert.deepEqual(state.calls, ['earthGaia', 'idle']);
});

test('a late boot link cannot mark the restored context ready after a second loss', async () => {
  let old;
  const {stage,state,app,cycles} = fixture({film:false,link:new Promise(ok=>{old=ok;})});
  const boot = app.burst();
  await cycles();
  await boot;
  assert.equal(app.ready, false);
  state.link = null;
  await cycles();
  old(); await flush();
  assert.equal(app.ready, false);
  state.finish(); await flush();
  state.finish(); await flush();
  assert.deepEqual(state.calls, ['link', 'solar', 'earthGaia', 'link', 'draw']);
  assert.equal(app.ready, true);
  assert.equal(app.busy, 0);
  stage.draw(); await flush();
  assert.equal(state.calls.length, 5);
});

test('an active flight or departure during the first upload avoids unnecessary repeats', async () => {
  const live = fixture({gate:false});
  await live.cycles();
  assert.deepEqual(live.state.calls, []);
  const leaving = fixture();
  await leaving.cycles();
  leaving.state.gate = false;
  leaving.state.finish(); await flush();
  assert.deepEqual(leaving.state.calls, ['solar']);
  assert.equal(leaving.app.busy, 0);
});
