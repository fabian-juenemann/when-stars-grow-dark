// Preparing the film behind the start screen: scenes, uploads, links and the bar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const engine = source('engine.js');
const flush = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };

// --- The preparation of the film ---
// The real queue, the real wait for a usable frame and the real repetition of lost work. The scenes finish when the test says so.
const boot = new Function('state', 'stage', 'renderer',
  "let mode='film',docEdition='story',narration={cuesStory:[{audio:'first.mp3'}]},isPaused=true,time=0,bootWarming=false,solarWarmP=null,earthGaiaWarmP=null,solarWarmed=true,earthGaiaWarmed=true,hypotheses=null,hypSerialWarmed=false,filmPrep=null,filmPrepBusy=0;\n" +
  "let warmEpoch=0,resetWarmState=null,cancelHypWarm=null,hypRestWaiting=false,hypRestWarm=null,activeSceneKey='cosmic';const warmJobs=new Set(),lean=false;\n" +
  "const SITE={audioRoot:''},caps={parallelCompile:state.parallel},serialBootWarm=!state.parallel,skyReady=Promise.resolve(),audio={prepareScore:()=>null},cosmic={},engineBuilt=state.job('engine');\n" +
  "const fetch=async()=>({arrayBuffer:()=>null}),setFilmPrepPct=p=>state.progress.push(p),waitForLinks=()=>{},atStartGate=()=>!leftStart(),rehearseStory=()=>{};\n" +
  "const ensureSolar=()=>{const p=state.job('solar');solarWarmP=state.job('solar links');return p;},ensureEarthGaia=()=>{const p=state.job('earth');earthGaiaWarmP=state.job('earth links');return p;};\n" +
  "const warmSolar=()=>state.job('solar again'),warmEarth=()=>state.job('earth again'),warmHypLater=()=>{};\n" +
  "const ensureHypotheses=()=>state.job('cases').then(()=>{hypRestWarm=()=>state.calls.push('rest');hypotheses={};hypRestWarm();return hypotheses;});\n" +
  "const warmHypFilmStages=async()=>{const epoch=warmEpoch;if(filmBlocked(epoch))return;await state.job('case links');if(!filmBlocked(epoch))hypSerialWarmed=true;};\n" +
  between(engine, '  let endBoot = () => {};', '  let solarWarmP') + between(engine, '  const waitingWarmups = ', '  // Upload all textures') +
  between(engine, '  const hypRestBlockedByFilm', '  let earthGaiaFails') +
  between(engine, '  async function bootWarmSerial()', '  function prepareFilm()') +
  "return {start:()=>queueFilmPrep(bootWarmSerial),leave(){mode='explore';if(bootWarming&&leftStart())endBoot();},play(){isPaused=false;if(bootWarming&&leftStart())endBoot();},\n" +
  "lose(){warmEpoch++;resetWarmState();},rest(){if(hypRestBlockedByFilm())hypRestWaiting=true;return hypRestWaiting;},get busy(){return filmPrepBusy;},get warmed(){return hypSerialWarmed;}};");
const prepare = parallel => {
  const uses = new Set(), state = { parallel, progress: [], calls: [], finish: {}, job(n) { state.calls.push(n); return new Promise((ok, fail) => { state.finish[n] = () => ok(true); state.finish[n].fail = fail; }); } };
  const stage = { adaptive: true, budget: { scale: 1 }, quality() {}, own() {}, use(f) { uses.add(f); return () => uses.delete(f); } };
  const app = boot(state, stage, {});
  const done = async (...names) => { for (const n of names) { await flush(); state.finish[n](); } await flush(); };
  const frame = async () => { for (const f of [...uses]) f(); await flush(); };
  return { state, app, stage, done, frame, uses, ready: () => state.progress.includes(100) };
};
const scenes = ['cases', 'earth', 'earth links', 'solar', 'solar links', 'case links'];
test('with background links the next scene is built before the links of the last one are done', async () => {
  const { state, app, done, ready } = prepare(true); void app.start();
  await done('cases', 'earth', 'solar', 'case links');
  assert.deepEqual(state.calls.filter(n => n !== 'rest'), ['engine', 'cases', 'earth', 'earth links', 'solar', 'solar links', 'case links']);
  assert.ok(!ready() && !state.progress.includes(88));
  await done('solar links'); assert.ok(!state.progress.includes(88));
  await done('earth links'); assert.equal(state.progress.at(-1), 88);
  await done('engine'); assert.equal(state.progress.at(-1), 100);
});
test('"Ready" never comes before the engine is built, even when every scene is done', async () => {
  const { app, done, ready } = prepare(true); let over = false; void app.start().then(() => { over = true; });
  await done(...scenes); assert.ok(!over && !ready());
  await done('engine'); assert.ok(over && ready());
  // Also when a step of the preparation fails.
  const broken = prepare(true); void broken.app.start();
  await broken.done('cases', 'earth', 'earth links', 'solar', 'solar links'); broken.state.finish['case links'].fail(Error('test')); await flush();
  assert.ok(!broken.ready()); await broken.done('engine'); assert.ok(broken.ready() && !broken.app.busy);
  // The engine reports itself in its very last step.
  assert.match(engine, /\n  built\(\);\n  return \{\n    get mode\(\)/);
});
test('in a background tab "Ready" waits until the stages of Act 6 are linked', async () => {
  for (const when of ['before the links', 'during the links']) {
    const { state, app, stage, done, frame, ready, uses } = prepare(true); void app.start();
    await done('engine', 'cases', 'earth', 'earth links');
    if (when === 'during the links') await done('solar', 'solar links');
    stage.hidden = true;
    await done(...when === 'during the links' ? ['case links'] : ['solar', 'solar links']); await frame();
    assert.ok(!ready() && !app.warmed && app.busy > 0, when);
    const before = state.calls.filter(n => n === 'case links').length;
    stage.hidden = false; await frame();
    assert.equal(state.calls.filter(n => n === 'case links').length, before + 1, when);
    assert.ok(!ready(), when);
    await done('case links');
    assert.ok(ready() && app.warmed && !app.busy && !uses.size, when);
    assert.equal(state.calls.filter(n => n === 'case links').length, before + 1, 'once is enough');
  }
});
test('"Ready" also waits for work that a lost graphics context undid at the end', async () => {
  const { app, stage, done, frame, ready } = prepare(true); void app.start();
  await done(...scenes);
  stage.lost = true; app.lose(); await done('engine');
  assert.ok(!ready());
  stage.lost = false; await frame(); assert.ok(!ready() && app.busy);
  await done('solar again', 'earth again', 'case links'); assert.ok(ready() && app.warmed && !app.busy);
});
test('without background links the scenes stay strictly one after the other', async () => {
  const { state, app, done } = prepare(false); void app.start();
  await done('cases', 'earth'); assert.ok(!state.calls.includes('solar'));
  await done('earth links'); assert.ok(state.calls.includes('solar'));
});
test('leaving the start screen ends the preparation although links are open', async () => {
  const { state, app, done } = prepare(true), end = app.start();
  await done('engine', 'cases', 'earth'); app.leave(); await end; await flush();
  assert.deepEqual([state.progress.at(-1), state.calls.includes('case links'), app.busy], [100, false, 0]);
});

// The stages the film does not show, with the real scheduling, the real stop conditions and the real queue.
const restStages = new Function('state', 'stage', 'renderer',
  "let mode='film',isPaused=true,time=0,hypSerialWarmed=false,activeSceneKey='cosmic',warmEpoch=0,filmPrep=null,filmPrepBusy=0,cancelHypWarm=null,hypRestWaiting=false,hypRestWarm=null;\n" +
  "const camera={},canWarm=()=>true,waitingWarmups=new Set(),repeatWarm={},setFilmPrepPct=()=>{},texList=state.pictures??[],calm=()=>state.calm?.(),hypFilmKeys=()=>new Set(['film']),s={scene:{},getPrewarmItems:()=>[{key:'film'},{key:'other'}]};\n" +
  "const run=name=>async(items,{shouldYield})=>{for(const it of items){if(shouldYield())return false;state.calls.push(name+' '+it.key);}return true;};\n" +
  "const prewarmer={schedule(f){const job={f};state.later.push(job);return()=>{job.f=null;};},run:run('rest')},filmStagePrewarmer={run:run('first')};\n" +
  between(engine, '  const hypRestBlockedByFilm', '  let earthGaiaFails') + between(engine, '  const filmPending = ', '  // A lost context invalidates') +
  between(engine, '            hypRestWarm = () => {', '\n            hypRestWarm();\n') +
  "\nreturn {queue:queueFilmPrep,begin(){hypRestWarm();},frame:resumeHypRest,play(){isPaused=false;},pause(){isPaused=true;},linked(){hypSerialWarmed=true;}};");
test('the other stages wait for the preparation of the film and always begin afterwards', async () => {
  for (const end of ['linked', 'failed', 'left', 'played']) {
    const state = { calls: [], later: [] }, app = restStages(state, {}, {});
    const tick = async () => { for (const job of state.later.splice(0)) job.f?.(); await flush(); };
    let ok, fail; void app.queue(() => new Promise((a, b) => { ok = a; fail = b; }));
    app.begin(); await tick();
    // Frames that are drawn meanwhile do not schedule them again and again.
    for (let i = 0; i < 3; i++) { app.frame(); await tick(); }
    assert.deepEqual([state.calls, state.later.length], [[], 0], end);
    if (end === 'linked' || end === 'played') app.linked();
    if (end === 'played') app.play();
    if (end === 'failed') fail(Error('test')); else ok();
    await flush(); await tick();
    if (end === 'played') {
      app.frame(); await tick(); assert.deepEqual(state.calls, [], 'not while the film plays');
      app.pause(); app.frame(); await tick();
    }
    // A preparation that did not reach Act 6 leaves its stages to this run, which takes them first.
    const first = end === 'failed' || end === 'left' ? ['first film'] : [];
    assert.deepEqual(state.calls, [...first, 'rest film', 'rest other'], end);
  }
});

test('the uploads of the other stages wait while a title fades, and stop if the film begins meanwhile', async () => {
  for (const plays of [false, true]) {
    const waits = [], state = { calls: [], later: [], pictures: [{ name: 'a', version: 1 }], calm: () => new Promise(ok => waits.push(ok)) };
    const app = restStages(state, {}, { initTexture: t => state.calls.push('picture ' + t.name) });
    const tick = async () => { for (const job of state.later.splice(0)) job.f?.(); await flush(); };
    app.linked(); app.begin(); await tick();
    assert.deepEqual([state.calls, waits.length], [[], 1]);
    if (plays) app.play();
    waits[0](); await flush();
    assert.deepEqual(state.calls, plays ? [] : ['picture a']);
    if (!plays) continue;
    app.pause(); app.frame(); await tick();
    waits[1](); await flush();
    assert.deepEqual(state.calls, ['picture a'], 'the upload is made up for in the pause');
  }
});

// --- The pump that uploads pictures and links shaders ---
const pump = new Function('state', 'stage', 'renderer', 'setTimeout', 'clearTimeout', 'uploadViaBitmap', 'compileChunkForcedVisible',
  "const lean=false,caps={parallelCompile:true},hud={},audio={},passTarget=()=>null,calm=()=>{};let bootWarming=state.boot;\n" +
  between(engine, '  const warmJobs = ', '  const caps = features') + between(engine, '  const waitingWarmups = ', '  // A spacecraft model') +
  "return {start:warmSceneTexturesAndShaders,lose(){for(const j of warmJobs)j.lost();},leave(){bootWarming=false;}};");
const machine = boot => {
  const calls = [], links = [], timers = [], uses = new Set();
  const api = pump({ boot }, { own() {}, request() {}, use(f) { uses.add(f); return () => uses.delete(f); } },
    { compileAsync() {}, initTexture() {} }, (f, ms) => timers.push({ f, ms }) , id => { if (timers[id - 1]) timers[id - 1].f = null; },
    async t => { calls.push('picture ' + t.name); return true; }, m => { calls.push('link ' + m.name); return new Promise(ok => links.push(ok)); });
  let at = 0; const delays = [];
  const run = async () => { await flush(); while (at < timers.length) { const t = timers[at++]; if (t.f) { delays.push(t.ms); t.f(); } await flush(); } };
  const mesh = name => ({ name, traverse(f) { f({ isMesh: true, material: { map: { isTexture: true, name } } }); } });
  let over = false; void api.start({ children: ['a', 'b', 'c'].map(mesh) }, 'solar').then(() => { over = true; });
  return { calls, links, delays, run, api, uses, get over() { return over; } };
};
test('behind the start screen every link begins before the first one is done, and all are awaited', async () => {
  const m = machine(true); await m.run();
  assert.deepEqual(m.calls, ['link a', 'link b', 'link c', 'picture a', 'picture b', 'picture c']);
  assert.ok(!m.over && m.delays.every(d => d === 0));
  m.links[2](); m.links[0](); await m.run(); assert.ok(!m.over); m.links[1](); await m.run(); assert.ok(m.over);
});
test('elsewhere pictures and links stay one by one with their pauses', async () => {
  const m = machine(false); await m.run();
  assert.deepEqual(m.calls, ['picture a', 'picture b', 'picture c', 'link a']);
  m.links[0](); await m.run(); assert.equal(m.calls.at(-1), 'link b'); assert.ok(m.delays.every(d => d >= 80));
  m.links[1](); await m.run(); m.links[2](); await m.run(); assert.ok(m.over);
});
test('a lost graphics context forgets the open links and begins again', async () => {
  const m = machine(true); await m.run(); const n = m.calls.length;
  m.api.lose(); for (const l of m.links) l(); await m.run(); assert.ok(!m.over);
  for (const f of [...m.uses]) f(); await m.run();
  assert.deepEqual(m.calls.slice(n), ['link a', 'link b', 'link c', 'picture a', 'picture b', 'picture c']);
  for (const l of m.links) l(); await m.run(); assert.ok(m.over);
});

test('the stages of Act 6 begin all links before the run waits for the first one', async () => {
  for (const parallelCompile of [true, false]) {
    const calls = [], make = new Function('calls', 'caps', "const calm=()=>{},hypTexList=[],warmEpoch=0,camera={},stage={},renderer={compileAsync(){}},leftStart=()=>false,filmBlocked=()=>false,passTarget=()=>null,nextFrame=async()=>{},drawRehearsal=o=>calls.push('draw '+o.n),hypFilmKeys=()=>new Set(['a','b']);let bootWarming=true,hypSerialWarmed=false;\n" +
      "const compileChunkForcedVisible=o=>{calls.push('link '+o.n);return Promise.resolve();},createStagePrewarmer=()=>({run:async items=>{calls.push('run '+items.length);return true;}});\n" +
      between(engine, '  async function warmHypFilmStages(h)', '  // Without a finished preparation') + 'return warmHypFilmStages;');
    await make(calls, { parallelCompile })({ scene: {}, getPrewarmItems: () => ['a', 'b', 'c'].map(n => ({ key: n, object: { n } })) });
    assert.deepEqual(calls, [...(parallelCompile ? ['link a', 'link b'] : []), 'run 2', 'draw a', 'draw b']);
  }
});

test('uploads and first draws of Act 6 wait while a title fades, and stop if the visitor leaves meanwhile', async () => {
  const make = new Function('state', "const calm=()=>new Promise(ok=>state.calm=ok),hypTexList=[{name:'done',version:1},{name:'new',version:1}],warmEpoch=0,caps={parallelCompile:true},camera={},stage={},leftStart=()=>state.left,filmBlocked=()=>false,passTarget=()=>null,nextFrame=async()=>{};let bootWarming=true,hypSerialWarmed=false;\n" +
    "const log=n=>state.calls.push(n),renderer={compileAsync(){},properties:{get:t=>({__version:t.name==='done'?1:0})},initTexture:t=>log('picture '+t.name)},drawRehearsal=o=>log('draw '+o.n),hypFilmKeys=()=>new Set(['a','b']);\n" +
    "const compileChunkForcedVisible=o=>{log('link '+o.n);return Promise.resolve();},createStagePrewarmer=()=>({run:async()=>true});\n" +
    between(engine, '  async function warmHypFilmStages(h)', '  // Without a finished preparation') + 'return {go:warmHypFilmStages,get warmed(){return hypSerialWarmed;}};');
  const h = { scene: {}, getPrewarmItems: () => ['a', 'b'].map(n => ({ key: n, object: { n } })) };
  for (const leaves of [false, true]) {
    const state = { calls: [], left: false }, app = make(state); let over = false; void app.go(h).finally(() => { over = true; });
    // To the next wait or the end, however busy the computer is.
    const next = async () => { const go = state.calm; state.calm = null; go?.(); while (!state.calm && !over) await new Promise(ok => setTimeout(ok, 1)); };
    await flush(); assert.deepEqual([state.calls, typeof state.calm], [[], 'function']);
    await next(); assert.deepEqual(state.calls, ['picture new', 'link a', 'link b']);
    await next(); assert.equal(state.calls.at(-1), 'draw a');
    state.left = leaves; await next(); while (!over) await next();
    assert.equal(state.calls.at(-1), leaves ? 'draw a' : 'draw b'); assert.equal(app.warmed, !leaves);
  }
});

test('pictures of a scene go up one after another, wait while a title fades, and never after the scene is gone', async () => {
  const make = new Function('state', "const calm=()=>new Promise(ok=>state.calm=ok),stage={request(){}},loadTex=async name=>({name}),uploadViaBitmap=async()=>false,renderer={initTexture:t=>state.calls.push(t.name)};\n" +
    between(engine, '  let uploads = Promise.resolve(), bootWarming = false', '  // The next engine on this page starts') + 'bootWarming=true;return {load:loadSceneImage,stage};');
  for (const end of [null, 'aborted', 'disposed', 'lost']) {
    const state = { calls: [] }, app = make(state), gone = new AbortController();
    const all = [app.load('a', true, 1), app.load('b', true, 1, { signal: gone.signal })];
    const next = async () => { await flush(); assert.equal(typeof state.calm, 'function'); const go = state.calm; state.calm = null; go(); await flush(); };
    await flush(); assert.deepEqual(state.calls, []);
    await next(); assert.deepEqual(state.calls, ['a']);
    if (end === 'aborted') gone.abort(); else if (end) app.stage[end] = true;
    await next(); await Promise.all(all);
    assert.deepEqual(state.calls, end ? ['a'] : ['a', 'b'], String(end));
  }
});

test('the pictures of a spacecraft wait while a title fades, and stay away once the scene is gone', async () => {
  const make = new Function('state', "const calm=()=>new Promise(ok=>state.calm=ok),stage={},uploadViaBitmap=async()=>false,nextFrame=async()=>{},passTarget=()=>null,renderer={initTexture:t=>state.calls.push(t.name)};let modelQueue=Promise.resolve();\n" +
    between(engine, '  async function prepareSceneModelNow(obj, sceneObj) {', '    if (stage.disposed || stage.lost || !renderer.compileAsync) return;') + '}return {go:prepareSceneModelNow,stage};');
  const obj = { traverse: each => each({ material: { map: { isTexture: true, name: 'foil' }, normalMap: { isTexture: true, name: 'folds' } } }) };
  for (const end of [null, 'disposed', 'lost']) {
    const state = { calls: [] }, app = make(state), all = app.go(obj, {});
    await flush(); assert.deepEqual(state.calls, []);
    state.calm(); await flush(); assert.deepEqual(state.calls, ['foil']);
    if (end) app.stage[end] = true;
    state.calm(); await all; assert.deepEqual(state.calls, end ? ['foil'] : ['foil', 'folds'], String(end));
  }
});

// --- Order in the start and the bar ---
test('the optics are awaited after the cosmic scene and before the first frame', () => {
  const at = ['const opticsReady = Promise.all', 'const cosmic = await createCosmicScene', 'await opticsReady;', 'stage.start(run);', 'if (prepare) { void prepareFilm(); stage.request(); }', '\n  await interfaceReady;\n'].map(s => engine.indexOf(s));
  assert.ok(at.every((x, i) => x > 0 && (!i || x > at[i - 1])), String(at));
  assert.equal(engine.split('const interfaceReady').length, 2);
});
test('the bar on the start screen never falls back to the share of the engine', () => {
  const hud = source('hud.js'), seen = [];
  const rig = new Function('el', 'show', 'document', 'startGated', between(hud, '  let lastPrep = null', '  function showStartPrep') +
    "const BUILD_SHARE=.45,showStartPrep=show;return {" + between(hud, '    setProgress(pct, msg) {', '    hideLoader() {') + between(hud, '    setStartPrep(pct, msg)', '    // Chrome rasterizes DOM') + '};')
    ({ loaderFill: { style: {} }, loaderPct: {}, loaderMsg: {} }, p => seen.push(p), { body: { classList: { contains: () => false } } }, true);
  rig.setProgress(78); rig.setStartPrep(38); rig.setProgress(100, 'Ready'); rig.setStartPrep(100);
  assert.ok(seen.length === 3 && seen.every((x, i) => !i || x > seen[i - 1]), String(seen));
});

test('The rehearsal draws nothing that no camera sees', async () => {
  const start = engine.indexOf('  async function drawRehearsalSliced('), end = engine.indexOf('\n  }\n', start) + 5, seen = [];
  assert.ok(start > 0 && end > start);
  const mesh = (name, mask, kind = 'isMesh') => ({ name, [kind]: true, geometry: {}, layers: { mask } });
  // A cloud of points that triangles draw keeps no layer of its own. Its shader reads textures that only the triangles fill.
  const parts = [mesh('ship', 1), mesh('cloud', 0, 'isPoints'), mesh('triangles', 1), mesh('orbit', 2, 'isLine')];
  const run = new Function('stage', 'geometryBytes', 'calm', 'drawSlice', 'passTarget', 'nextFrame', engine.slice(start, end) + 'return drawRehearsalSliced;')(
    { disposed: false }, () => 9, async () => {}, (chunk, slice) => seen.push(...slice.map(o => o.name)), () => null, async () => {});
  await run({ traverse: f => parts.forEach(f) }, {});
  assert.deepEqual(seen, ['ship', 'triangles', 'orbit']);
});
