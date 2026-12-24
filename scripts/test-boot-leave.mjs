import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
function section(first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + 1);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}

// The real preparation behind the start screen with scenes that finish when the test says so.
const build = new Function('state', 'stage',
  "let mode='film',docEdition='story',narration={cuesStory:[{audio:'first.mp3'}]},isPaused=true,time=0,solarWarmP=null,bootWarming=false,earthGaiaWarmP=null,hypotheses=null,hypSerialWarmed=false;\n" +
  "const SITE={assetRoot:'',audioRoot:''},serialBootWarm=state.serial,skyReady=Promise.resolve(),audio={prepareScore:()=>null},cosmic={},caps={parallelCompile:!state.serial},engineBuilt=state.built;\n" +
  "const fetch=async()=>({arrayBuffer:()=>null});\n" +
  "const setFilmPrepPct=(pct,text)=>state.progress.push(pct),waitForLinks=()=>state.calls.push('links');\n" +
  "const warmFrame=async()=>{},waitingWarmups=new Set(),repeatWarm={film:false};let filmPrep=null,filmPrepBusy=0,hypRestWaiting=false,hypRestWarm=null;const activeSceneKey='cosmic';\n" +
  "const job=name=>{state.calls.push(name);return new Promise(ok=>state.finish[name]=ok);};\n" +
  "const rehearseStory=()=>{state.calls.push('rehearsal');};\n" +
  "const ensureSolar=()=>job('solar'),ensureEarthGaia=()=>job('earth');\n" +
  "const ensureHypotheses=()=>job('cases').then(ok=>hypotheses=ok&&{});\n" +
  "const warmHypFilmStages=()=>job('film').then(()=>{hypSerialWarmed=true;});\n" +
  "const prewarmer={schedule:fn=>state.later.push(fn)};\n" +
  section('  let endBoot = () => {};', '  let solarWarmP') +
  section('  const hypRestBlockedByFilm', '  let earthGaiaFails') +
  section('  function warmHypLater(h)', '  // One synchronous') +
  section('  async function bootWarmSerial()', '  // A lost context invalidates') +
  "return {start:()=>queueFilmPrep(bootWarmSerial),tick(){if(bootWarming&&leftStart())endBoot();},\n" +
  "rest(){hypRestWarm=()=>state.calls.push('rest');hypRestWaiting=true;resumeHypRest();},explore(){mode='explore';},story(){isPaused=false;},get warming(){return bootWarming;}};");

const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
function fixture(serial = true, built = Promise.resolve()) {
  const state = { serial, built, calls: [], later: [], progress: [], finish: {} };
  const stage = { adaptive: true, budget: { scale: .9 }, disposed: false, restored: [], quality(scale, on) { this.adaptive = on; this.restored.push(scale); },
    handles: [], own(h) { this.handles.push(h); }, dispose() { this.disposed = true; for (const h of this.handles) h.dispose(); } };
  return { state, stage, app: build(state, stage) };
}

test('the preparation runs to its end while the visitor stays at the start screen', async () => {
  const { state, stage, app } = fixture(), done = app.start();
  await flush();
  assert.equal(stage.adaptive, false);
  for (const name of ['cases', 'earth', 'solar', 'film']) { await flush(); app.tick(); state.finish[name](true); }
  await done;
  assert.deepEqual(state.calls, ['cases', 'earth', 'solar', 'film', 'rehearsal', 'links']);
  assert.deepEqual([app.warming, stage.adaptive, stage.restored, state.progress.at(-1), state.later.length], [false, true, [.9], 100, 0]);
});

test('leaving for Explore ends the wait at once and gives the picture quality back', async () => {
  const { state, stage, app } = fixture(), done = app.start();
  await flush();
  app.explore(); app.tick();
  assert.deepEqual([app.warming, stage.adaptive, stage.restored], [false, true, [.9]]);
  // The stars have not arrived, yet the preparation is over and nothing else begins.
  await done;
  assert.deepEqual([state.calls, state.progress.at(-1)], [['cases'], 100]);
  state.finish.cases(true); await flush(); app.tick();
  assert.deepEqual([state.calls, stage.restored], [['cases'], [.9]]);
});

test('film stages that were being linked are linked later, but never during the film', async () => {
  const { state, app } = fixture(), done = app.start();
  for (const name of ['cases', 'earth', 'solar']) { await flush(); state.finish[name](true); }
  await flush();
  app.story(); app.tick();
  await done;
  assert.deepEqual([state.calls, state.later.length], [['cases', 'earth', 'solar', 'film'], 1]);
  state.later[0]();
  assert.equal(state.calls.length, 4);
  app.explore(); state.later[0]();
  assert.deepEqual(state.calls.slice(4), ['film']);
});

test('stages that wait for the preparation resume once after its last job, and not during the film', async () => {
  for (const end of ['finished', 'explore', 'story']) {
    const { state, app } = fixture(false), done = app.start();
    await flush();
    app.rest();
    if (end === 'finished') for (const name of ['cases', 'earth', 'solar', 'film']) { await flush(); state.finish[name](true); }
    else { app[end](); app.tick(); }
    assert.ok(!state.calls.includes('rest'), end);
    await done;
    assert.equal(state.calls.filter(name => name === 'rest').length, end === 'story' ? 0 : 1, end);
  }
});

test('closing the app in the middle of the preparation ends it without another step', async () => {
  const { state, stage, app } = fixture(), done = app.start();
  await flush();
  app.rest();
  stage.dispose();
  await done;
  assert.deepEqual([app.warming, state.calls, state.later.length, state.progress.includes(100), stage.restored], [false, ['cases'], 0, false, []]);
});

test('someone who left before the preparation began does not start it', async () => {
  const { state, stage, app } = fixture();
  app.explore();
  await app.start();
  assert.deepEqual([state.calls, state.progress, stage.adaptive], [[], [100], true]);
});
