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
  'const renderer=stage.renderer,camera={},hud={},audio={},atStartGate=()=>state.gate,warmAtRest=()=>{};\n' +
  section('  const warmJobs = ', '  const caps = features') +
  section('  const waitingWarmups = ', '  // Upload all textures') +
  "const solar={scene:{}},earthGaia={scene:{}},activeSceneKey='cosmic';\n" +
  'let solarWarmed=!state.wait,earthGaiaWarmed=true,solarWarmP=state.wait,earthGaiaWarmP=null;\n' +
  'const warmSceneTexturesAndShaders=(_,name)=>{state.calls.push(name);return new Promise(ok=>state.finish=ok);};\n' +
  section('  function warmSolar(', '  function ensureSolar()') +
  section('  function warmEarth(', '  function ensureEarthGaia()') +
  'let filmPrep=state.mobile?null:Promise.resolve(),filmPrepBusy=0,bootWarming=false,hypSerialWarmed=state.film;\n' +
  "let cancelHypWarm=null,hypRestWaiting=false,hypRestWarm=state.mobile?()=>state.calls.push('idle'):null;\n" +
  "const hypotheses={scene:{},getPrewarmItems:()=>[{key:'a',object:{visible:false}}]},hypTexList=[],hypFilmKeys=()=>new Set(['a']);\n" +
  "const compileChunkForcedVisible=()=>{state.calls.push('link');return state.link;},passTarget=()=>null;\n" +
  "const nextFrame=async()=>{},drawRehearsal=()=>state.calls.push('draw');\n" +
  section('  async function warmHypFilmStages(h)', '  // One synchronous') +
  section('  function queueFilmPrep(fn)', '  function prepareFilm()') +
  'return { burst(){bootWarming=true;return warmHypFilmStages(hypotheses).finally(()=>{bootWarming=false;});},\n' +
  'get busy(){return filmPrepBusy;}, get ready(){return hypSerialWarmed;}};');

const flush = async () => { for (let i=0; i<24; i++) await Promise.resolve(); };
function fixture(options = {}) {
  const tasks = new Set(), handles = new Set();
  const state = {gate:true,film:true,live:true,calls:[],...options};
  const stage = {
    canvas:new EventTarget(), renderer:{compileAsync(){},getContext:() => state.live ? {} : null},
    own(h) { handles.add(h); }, use(fn) { tasks.add(fn); return () => tasks.delete(fn); },
    request() {}, draw() { for (const fn of tasks) fn(); },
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
