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
const build = new Function('stage', 'window', 'document', 'performance', 'renderer', 'setTimeout', 'clearTimeout', 'load', 'edition',
  "let mode='film',docEdition=edition,hypotheses=null,time=0,isPaused=true,simTime=0,prepare=false,filmPrep=null;const lean=false,caps={},storyFilm={scenes:Array(11).fill(0).concat(300)};\n" +
  "let solarPromise=null,solarWarmed=false,solarFails=0,solarRetryAt=0;\n" +
  "let earthGaiaPromise=null,earthGaiaWarmed=false,earthGaiaFails=0,earthGaiaRetryAt=0;\n" +
  "let hypPromise=null,hypFails=0,hypRetryAt=0;\n" +
  section('  const MAX_SCENE_FAILS = ', ';') + ';\n' +
  "function ensureSolar(){if(solarFails<MAX_SCENE_FAILS&&performance.now()>=solarRetryAt)solarPromise=load('solar');}\n" +
  "function ensureEarthGaia(){if(earthGaiaFails<MAX_SCENE_FAILS&&performance.now()>=earthGaiaRetryAt)earthGaiaPromise=load('earth');}\n" +
  "function ensureHypotheses(){if(hypFails<MAX_SCENE_FAILS&&performance.now()>=hypRetryAt)hypPromise=load('hyp');}\n" +
  section('  const waitingWarmups = ', '  function waitForWarmFrame(') +
  section('  const solarDelay = ', '  const rest=stage.own(') +
  section('  const atStartGate = ', '  // The Story film.') +
  "return { frame(){updateGate(atStartGate());},plan(){prepare=true;},begin(){filmPrep={};},\n" +
  "solar(){" + section('solarWarmed = true;', ' });') + "},\n" +
  "earth(){" + section('earthGaiaWarmed = true;', ' });') + "},\n" +
  "play(at, elapsed){isPaused=false;time=at;simTime=elapsed;updateGate(false);streamScenes(elapsed);},\n" +
  "cases(){hypotheses={};warmAtRest();},\n" +
  "failSolar(){solarPromise=null;solarFails++;" + section('solarRetryAt = performance.now()', '          console.error') + "},\n" +
  "failEarth(){earthGaiaPromise=null;earthGaiaFails++;" + section('earthGaiaRetryAt = performance.now()', '          console.error') + "},\n" +
  "failHyp(){hypPromise=null;hypFails++;" + section('hypRetryAt = performance.now()', '          console.error') + "}};");

function fixture(edition = 'deep') {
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
    key => { calls.push([key, now]); return {}; }, edition);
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

test('the Story asks for its stars first, then for the Earth, and for the planets only after its last star', () => {
  const f = fixture('story'), names = () => f.calls.map(row => row[0]);
  f.advance(300);
  assert.equal(f.calls.length, 0);
  f.advance(60000);
  assert.deepEqual(f.calls, [['hyp', 301]]);
  assert.equal(f.timers.size, 0, 'a pending scene never polls');
  f.app.cases();
  assert.deepEqual(names(), ['hyp', 'earth']);
  f.app.earth();
  f.advance(60000);
  assert.deepEqual([names(), f.timers.size], [['hyp', 'earth'], 0], 'the start page loads no planets');
  const film = fixture('story');
  film.app.play(1, .1);
  film.app.cases(); film.app.play(5, 4); film.app.earth(); film.app.play(200, 199);
  assert.deepEqual(film.calls.map(row => row[0]), ['hyp', 'earth']);
  film.app.play(301, 300);
  assert.deepEqual(film.calls.map(row => row[0]), ['hyp', 'earth', 'solar']);
  // Three failures of the stars do not hold back the Earth.
  const g = fixture('story');
  g.advance(301);
  for (let k = 1; k <= 3; k++) { g.app.failHyp(); g.advance(2500 * k); }
  assert.deepEqual(g.calls.map(row => row[0]), ['hyp', 'hyp', 'hyp', 'earth']);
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

// Three failures in a row end the requests of each scene in turn.
function giveUp(f, name, loads) {
  f.advance(20000);
  for (let attempt = 1; attempt <= 3; attempt++) {
    assert.equal(f.calls.filter(row => row[0] === name).length, loads + attempt, `${name} attempt ${attempt}`);
    f.app[{ solar: 'failSolar', earth: 'failEarth', hyp: 'failHyp' }[name]]();
    f.advance(2500 * attempt);
  }
  const { length } = f.calls;
  f.advance(60000);
  f.app.frame();
  assert.equal(f.calls.length, length, name + ' is not asked for again');
}

test('a connection that returns starts every failed scene again at the resting gate', () => {
  for (const name of ['solar', 'earth', 'hyp']) {
    const f = fixture(), before = { solar: [], earth: ['solar'], hyp: ['solar', 'earth'] }[name];
    f.advance(301);
    for (const scene of before) f.app[scene]();
    giveUp(f, name, 0);
    // The other scenes wait for this one or are on their way, so no timer runs.
    assert.equal(f.timers.size, 0, name);
    const at = f.calls.length;
    f.event('online');
    assert.equal(f.calls.length, at + 1, 'at once, without a draw');
    assert.equal(f.calls.at(-1)[0], name);
    assert.equal(f.stage.requests, 1, 'and a view at rest gets one frame');
    // A scene on its way is not asked for twice, and the limit holds again.
    f.event('online');
    assert.equal(f.calls.length, at + 1);
    giveUp(f, name, 3);
    f.event('online');
    f.app[name]?.();
    assert.equal(f.calls.filter(row => row[0] === name).length, 7);
  }
});

test('a connection that returns does not wait for the pause after a failure', () => {
  for (const [name, fail] of [['solar', 'failSolar'], ['earth', 'failEarth'], ['hyp', 'failHyp']]) {
    const f = fixture();
    f.advance(301);
    for (const scene of { solar: [], earth: ['solar'], hyp: ['solar', 'earth'] }[name]) f.app[scene]();
    f.advance(12000);
    const count = () => f.calls.filter(row => row[0] === name).length;
    assert.equal(count(), 1, name);
    f.app[fail]();
    f.advance(1000);
    assert.equal(count(), 1, 'the pause is 2.5 seconds long');
    f.event('online');
    assert.equal(count(), 2, name);
  }
});

test('a connection that returns starts failed scenes again in the film', () => {
  const f = fixture(), names = () => f.calls.map(row => row[0]);
  const fail = { solar: 'failSolar', earth: 'failEarth' };
  f.app.play(23, 7);
  assert.deepEqual(names(), ['solar', 'earth']);
  for (let attempt = 1; attempt <= 3; attempt++) {
    for (const name in fail) f.app[fail[name]]();
    f.advance(2500 * attempt);
    f.app.play(30, 20);
  }
  f.advance(60000);
  f.app.play(90, 80);
  assert.deepEqual(names(), ['solar', 'earth', 'solar', 'earth', 'solar', 'earth']);
  f.event('online');
  assert.equal(f.calls.length, 6, 'the next frame asks');
  assert.equal(f.stage.requests, 1);
  f.app.play(90, 80);
  assert.deepEqual(names().slice(6), ['solar', 'earth']);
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
  for (const name of ['online', 'pagehide', 'pageshow']) assert.equal(getEventListeners(g.win, name).length, 0);
  g.app.solar();
  g.advance(60000);
  assert.equal(g.calls.length, 0);
  assert.equal(g.timers.size, 0);
});

test('a resting galaxy view keeps drawing until its last sample, then stops', () => {
  const decide = new Function('stage', 'gate', 'resting', 'cosmic', 'activeSceneKey', 'camera', 'proof', section('const quiet=resting', 'still.update('));
  const asked = [];
  const drawing = (gate, resting, galaxyRefining, scene = 'cosmic', sharp = true, moving = false) => {
    const stage = {};
    decide(stage, gate, resting, { galaxyRefining, sharpenNeighbours: view => { asked.push([scene, view]); return sharp; } }, scene, 'camera', { recede: { moving } });
    return stage.continuous;
  };
  assert.equal(drawing(false, true, true), true);
  assert.equal(drawing(false, true, false), false);
  assert.equal(drawing(false, false, false), true);
  assert.equal(drawing(true, false, true), false);
  // The star orbits at the centre rest too. A galaxy left halfway in another scene never gets its last sample.
  assert.equal(drawing(false, true, true, 'hypotheses'), false);
  // The Magellanic Clouds get back all their steps first.
  assert.equal(drawing(false, true, false, 'cosmic', false), true);
  assert.equal(drawing(true, false, false, 'cosmic', false), false);
  // They see the camera in every frame of their own scene, and nothing of another one.
  assert.equal(drawing(false, true, false, 'solar', false), false);
  assert.equal(asked.length, 6);
  // A class that steps back is drawn to its end, in every scene, but not behind the start screen.
  assert.equal(drawing(false, true, false, 'hypotheses', true, true), true);
  assert.equal(drawing(false, true, false, 'cosmic', true, true), true);
  assert.equal(drawing(true, true, false, 'cosmic', true, true), false);
  for (const call of asked) assert.deepEqual(call, ['cosmic', 'camera']);
});

// The real states around the block encoder: the loads of the scenes, the choice of a place, the change of mode and
// scene, the opening of a star, the frame loop and the context. Only the scenes, the flight itself and the clock are ours.
const buildPacking = new Function('scenes', 'clock',
  "const performance={now:()=>clock.now},stage={continuous:false,own(){},request(){}},hud={},audio={},still={settling:false};let budget;" +
  "class BlockEncoder{constructor(_,options){budget=options.budgetMs}}" +
  section('  const warmJobs = ', '  const caps = features') +
  section('  const quiet = ', '\n  stage.own(blocks);') +
  // The encoder exists before the state of the app does.
  "const early=budget();" + section('  let uploads = ', '  // The next engine on this page') + section('  let solar = null, solarPromise', '  let hypotheses') + section('  let hypotheses = null, hypPromise', '\n') +
  "\nlet mode='film',isPaused=true,filmPrepBusy=0,freeGlide=null,enteringStar=false,activeSceneKey=null;" +
  "let solarFails=0,solarRetryAt=0,earthGaiaFails=0,earthGaiaRetryAt=0,hypFails=0,hypRetryAt=0,serialBootWarm=true,hypTexList;" +
  "const MAX_SCENE_FAILS=3,console={error(){}},lean=false,small=false,lens={},loadTex=path=>scenes.maps(path),uploadViaBitmap=async()=>true,setTimeout=run=>run(),maxAniso=1,prepareSceneModel=null,SITE={},renderer={},earthLayer=null;" +
  "const caseLayer={},bodyLayer=()=>({}),warmAtRest=()=>{},warmSolar=()=>{},warmEarth=()=>{},warmHypLater=()=>{};" +
  (section('  function ensureSolar(', '  let ztfPreloaded') + section('  function ensureEarthGaia(', '  // Background link of every') +
    section('  function ensureHypotheses(', '  // State machine')).replace(/import\('\.\/([\w-]+)\.js'\)/g, "scenes.load('$1')") +
  section('  async function goFreeStop(', '  async function travelTo(') +
  "async function travelTo(which){const make=which==='earth'?ensureEarthGaia:ensureSolar;if(!await make(true))return;await scenes.maps(which);setMode('free');mount(which);}" +
  "function setMode(next){" + section('    const changed = mode !== next;', '    cancelPassage();') + "mode=next;}" +
  "function mount(key){if(activeSceneKey===key)return;" + section('    activeSceneKey = key;', "    if (key === 'cosmic')") + "}" +
  "let hop=null,openCaseReqId=0;async function openCase(fromFilm=false){const reqId=++openCaseReqId;" +
  section('    enteringStar = true;', '    if (reqId !== openCaseReqId) return;') + "setMode('case');mount('hypotheses');}" +
  "function frame(){" + section('    if (freeGlide || enteringStar || hop) unsettle', '\n') + "\n}" +
  "return{early,warmJobs,stage,still,budget,frame,loadSceneImage,goFreeStop,openCase,setMode,ensureSolar,ensureEarthGaia," +
  "ready(){" + section('  opened = performance.now();', '\n') + "\n}," +
  "set(change){({mode=mode,isPaused=isPaused,bootWarming=bootWarming,filmPrepBusy=filmPrepBusy,freeGlide=freeGlide,enteringStar=enteringStar}=change)}};");
function packing() {
  const clock = { now: 60000 }, asked = {};
  // Every load ends when the test says so.
  const later = name => new Promise((resolve, reject) => { asked[name] = { resolve, reject }; });
  const part = { userData: {}, scale: {} };
  const scene = { root: part, own() {}, scene: { traverse() {}, getObjectByName: () => part }, bodies: [part, part, part], gaiaGroup: part, departureMars: part };
  const app = buildPacking({ load: name => later(name), maps: which => later('maps of ' + which) }, clock);
  return { app, clock, asked,
    at(ms) { clock.now += ms; return app.budget(); },
    async finish(name) {
      asked[name].resolve({ createSolarScene: () => scene, createEarthGaiaScene: () => scene, createHypothesisStage: () => scene });
      await new Promise(setImmediate);
    },
    async fail(name) { asked[name].reject(Error('offline')); await new Promise(setImmediate); }
  };
}

test('block textures wait for the loading screen, the preparation and the film', () => {
  const { app, at } = packing();
  assert.equal(app.early, 0);
  assert.equal(at(1e6), 0, 'the loading screen is still up');
  app.ready();
  assert.equal(at(2400), 0, 'the first frames of a scene');
  assert.equal(at(200), 12, 'the title at rest');
  for (const [busy, free] of [[{ bootWarming: true }, { bootWarming: false }], [{ filmPrepBusy: 1 }, { filmPrepBusy: 0 }], [{ isPaused: false }, { isPaused: true }]]) {
    app.set(busy); assert.equal(app.budget(), 0, Object.keys(busy)[0]);
    app.set(free); assert.equal(app.budget(), 12);
  }
  app.still.settling = true; assert.equal(app.budget(), 0, 'the frames of a still picture');
  app.still.settling = false; assert.equal(app.budget(), 12, 'the finished picture');
  app.stage.continuous = true;
  assert.equal(app.budget(), 3);
  app.warmJobs.add({});
  assert.equal(app.budget(), 0);
});

test('block textures wait from the choice of a place until it has stood for a while', async () => {
  const { app, at, finish } = packing();
  app.ready();
  assert.equal(at(3000), 12);
  const trip = app.goFreeStop('mars');
  assert.equal(app.budget(), 0, 'at once, without a frame in between');
  assert.equal(at(30000), 0, 'the scene loads');
  await finish('scene-solar');
  assert.equal(at(30000), 0, 'its maps load');
  // A second choice before the first has arrived.
  const next = app.goFreeStop('earth');
  await finish('maps of mars'); await trip;
  assert.equal(at(30000), 0, 'the later choice still loads');
  await finish('scene-earth-gaia'); await finish('maps of earth'); await next;
  assert.equal(at(2400), 0, 'the arrival links and uploads');
  assert.equal(at(200), 12);
  // A place whose scene is there already: the change of the view counts from its click.
  app.setMode('case');
  assert.equal(app.budget(), 0);
  assert.equal(at(2600), 12);
  app.setMode('case');
  assert.equal(app.budget(), 12, 'nothing changed');
});

test('block textures wait for a scene that loads in the background, and go on when it fails', async () => {
  const { app, at, finish, fail } = packing();
  app.ready();
  assert.equal(at(3000), 12);
  void app.ensureSolar();
  assert.equal(app.budget(), 0);
  await finish('scene-solar');
  assert.equal(app.budget(), 12, 'its programs count as warm jobs from here');
  const trip = app.goFreeStop('earth');
  await fail('scene-earth-gaia'); await trip;
  assert.equal(app.budget(), 0);
  assert.equal(at(2600), 12, 'a failed load holds nothing up');
});

test('block textures wait for the pictures of a scene that opens before them', async () => {
  const { app, at, finish, fail } = packing();
  app.ready();
  assert.equal(at(3000), 12);
  const maps = ['mars', 'moon'].map(name => app.loadSceneImage(name).catch(() => null));
  assert.equal(at(9000), 0);
  await finish('maps of mars');
  assert.equal(at(9000), 0, 'one is still on its way');
  await fail('maps of moon'); await Promise.all(maps);
  assert.equal(app.budget(), 12, 'a failed one holds nothing up');
});

test('block textures wait while a star opens and for the whole of a flight', async () => {
  const { app, at, finish } = packing();
  app.ready();
  assert.equal(at(3000), 12);
  const star = app.openCase();
  assert.equal(app.budget(), 0);
  assert.equal(at(9000), 0);
  await finish('scene-hypotheses'); await star;
  assert.equal(at(2400), 0);
  assert.equal(at(200), 12);
  for (const way of ['enteringStar', 'freeGlide']) {
    app.set({ [way]: {} });
    assert.equal(at(5000), 0, 'also when no frame has come yet');
    app.frame();
    app.set({ [way]: null });
    assert.equal(at(2400), 0, 'the arrival');
    app.frame();
    assert.equal(at(200), 12);
  }
});

test('block textures wait after a restored context, and a loading screen stays one', () => {
  const { app, at } = packing();
  app.stage.onContext(true); app.stage.onContext(false);
  app.set({ freeGlide: {} }); app.frame(); app.set({ freeGlide: null });
  assert.equal(at(1e6), 0, 'neither ends the loading screen');
  app.ready();
  assert.equal(at(3000), 12);
  app.stage.onContext(true); app.stage.onContext(false);
  assert.equal(app.budget(), 0, 'everything uploads again');
  assert.equal(at(2400), 0);
  assert.equal(at(200), 12);
});

test('a new scene leaves nothing of the earlier shot in the galaxy', () => {
  const called = [], log = name => () => { called.push(name); };
  const mount = new Function('cosmic', 'forgetPast', 'camera',
    "const stage={};let activeSceneKey='cosmic',transitionVeil=0,lastSky=null,mode='free';const unsettle=()=>{},docEdition='',solar=null,earthGaia=null,hypotheses=null," +
    "GAL_TO_ECLIPTIC_QUAT={},hud={setWarpVeil(){}},sky={root:{userData:{}},setDefaultFrame(){}};" +
    section('  function mountScene(', '\n  function findAct(') + 'return mountScene;')({leave:log('leave'),resetGalaxyReadings:log('readings')}, log('past'), {updateProjectionMatrix:log('frustum')});
  const scene = {add(){}};
  mount('cosmic', scene);
  assert.deepEqual(called, []);
  mount('hypotheses', scene);
  mount('cosmic', scene);
  assert.equal(called.filter(name => name === 'past').length, 2);
  assert.equal(called.filter(name => name === 'readings').length, 1);
  assert.equal(called.filter(name => name === 'leave').length, 1);
  // Nor the frustum a stellar case had shifted.
  assert.equal(called.filter(name => name === 'frustum').length, 1);
});

test('the start screen loads nothing before the preparation of the film has begun', () => {
  const f = fixture();
  f.app.plan();
  f.app.frame(); f.advance(3000); f.app.frame();
  assert.deepEqual([f.calls, f.timers.size], [[], 0]);
  f.app.begin();
  f.app.frame();
  assert.deepEqual(f.calls.map(([name]) => name), ['solar']);
});
