import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The galaxy, the lens and the glare carry light from one frame to the next. Every jump of the camera or
// of the film clock and every saved picture has to drop it first, before a frame can show the new view.
// Each check runs the functions of the application, once as they are and once with a deliberate fault.
const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');

function section(source, first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + first.length);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}
function broken(source, good, bad) {
  assert.equal(source.split(good).length, 2, 'one place for the fault: ' + good);
  return source.replace(good, () => bad);
}

// Anything the code under test calls and the test does not name does nothing.
const nothing = new Proxy(function () {}, {
  get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : nothing,
  apply: () => nothing, set: () => true
});
const loose = known => new Proxy(known, { get: (_, key) => key in known ? known[key] : nothing });
// Runs parts of the application with the given names and notes in order what they do.
function stand(source, names, code, result) {
  const log = [], note = text => () => { log.push(text); };
  const place = loose({ set: note('pose'), copy: note('pose'), distanceToSquared: () => 9, length: () => 1 });
  const values = {
    mode: 'free', freeDomain: 'cosmic', docEdition: 'story', time: 20, duration: 270, isPaused: true,
    activeCaseObj: null, solarFocus: null, freeGlide: null, course: null, solar: null, earthGaia: null, hypotheses: null,
    lens: { cut: note('lens') }, glare: { cut: note('glare') },
    cosmic: { cut: note('galaxy'), galaxySettled: false, settleNeighbours() {} }, stage: { announceCut: note('announce'), draw: note('draw'), request() {} },
    freePos: place, freeEuler: place, camera: loose({ position: place, quaternion: place, aspect: 1.6 }),
    clamp: (x, a, b) => Math.min(b, Math.max(a, x)), ...names
  };
  const scope = new Proxy(values, {
    has: () => true,
    get: (_, key) => key === Symbol.unscopables ? undefined : key in values ? values[key]
      : key in globalThis ? globalThis[key] : nothing,
    set(_, key, value) {
      if (key === 'time' || key === 'mode' || key === 'docEdition') log.push(key + '=' + value);
      values[key] = value;
      return true;
    }
  });
  const run = new Function('scope', 'with(scope){' + section(source, '  function forgetPast(', '  function mountScene(')
    + section(source, '  function rewind(', '  async function seek(') + code + ';\nreturn ' + result + '}')(scope);
  return { run, log, values };
}
// Everything is dropped, and before the first sign of the new view.
function dropped(log, sign) {
  const at = log.findIndex(text => text.startsWith(sign));
  assert.ok(at >= 0, sign + ' in ' + log);
  for (const part of ['galaxy', 'lens', 'glare']) {
    const cut = log.indexOf(part);
    assert.ok(cut >= 0 && cut < at, `${part} before ${sign}: ${log}`);
  }
}
const kept = log => assert.ok(!log.includes('galaxy'), String(log));

function proves(name, check, ...faults) {
  test(name, async () => {
    await check(engine);
    for (const [good, bad] of faults)
      await assert.rejects(async () => check(broken(engine, good, bad)), assert.AssertionError, 'finds the fault ' + bad);
  });
}

const mover = source => section(source, '    const setPose = (', '\n    };\n') + '\n    };\n'
  + section(source, '    const moveCosmic = (', '\n    };\n') + '\n    };\n';

proves('a saved picture never mixes the views of a moving camera', source => {
  // Was the last frame finished, and does the picture still show the same view? A drag can come in between.
  for (const [settled, same] of [[false, false], [true, true], [true, false]]) {
    const { run, log, values } = stand(source, {}, section(source, '  function savedFrame(', '\n  return {\n'),
      '() => {' + section(source, '      // Draw first. ', '      const { slug') + '}');
    values.cosmic.galaxySettled = settled;
    values.stage.draw = () => { log.push('draw'); values.cosmic.galaxySettled &&= same; };
    run();
    const draws = log.filter(text => text === 'draw').length;
    // A finished image at rest stays as it is.
    if (same) assert.deepEqual(log, ['draw']);
    else {
      assert.equal(log.at(-1), 'draw');
      dropped(log.slice(log.lastIndexOf('lens')), 'draw');
      // A moving shot is drawn once, so the picture shows the time of the click and costs one frame.
      assert.equal(draws, settled ? 2 : 1);
    }
  }
}, ['      savedFrame();\n', '      stage.draw(0, 0);\n'],
  // The state of the last frame says nothing about a view that has moved since.
  ['    if (!finished || cosmic.galaxySettled) return;\n', '    return;\n'],
  ['    if (!finished) forgetPast();\n', ''],
  ['    const finished = cosmic.galaxySettled;\n', '    const finished = true;\n']);

proves('centring a galaxy without a flight starts anew', source => {
  const centre = values => {
    const { run, log } = stand(source, { reduced: true, planFlight: () => ({ a: { r: 1 }, turn: .4, tilt: .1 }),
      sampleFlight: () => log.push('pose'), keys: {}, chart: { waiting: false }, chartAim: {}, ...values },
    section(source, '  function centreGalaxy(', '\n  const chartUI='), 'centreGalaxy');
    assert.equal(run({ id: 'a' }), true);
    return log;
  };
  dropped(centre({}), 'pose');
  dropped(centre({ reduced: false, keys: { f: true } }), 'pose');
  kept(centre({ reduced: false }));
}, ['      if(angle>=.005)forgetPast();\n', '']);

const seekGuard = 'if (!there) forgetPast();';
const seeks = async source => {
  // The next scene is still loading, and the film is drawn at the new time meanwhile.
  for (const [from, to] of [[20, 20.3], [20, 20.004], [120, 20]]) {
    let loaded;
    const { run, log, values } = stand(source, {
      mode: 'film', docEdition: 'story', time: from,
      storyPlace: () => new Promise(done => { loaded = done; })
    }, section(source, '  async function seek(', '\n  function clearSolarFocus('), 'seek');
    const end = run(to);
    assert.equal(values.time, to);
    dropped(log, 'time=');
    const cuts = log.filter(text => text === 'galaxy').length;
    loaded();
    await end;
    assert.equal(log.filter(text => text === 'galaxy').length, cuts);
  }
  const { run, log } = stand(source, { mode: 'film' }, section(source, '  async function seek(', '\n  function clearSolarFocus('), 'seek');
  await run(20);
  kept(log);
  // The clock stands at the end while the camera pulls out. A step to the same place lets it go on.
  for (const [to, pull] of [[270, 2], [275, 2], [269, -1]]) {
    const { run, log, values } = stand(source, { mode: 'film', time: 270, finalePullSec: 2 },
      section(source, '  async function seek(', '\n  function clearSolarFocus('), 'seek');
    await run(to);
    assert.equal(values.finalePullSec, pull);
    assert.equal(log.includes('galaxy'), pull < 0);
  }
};
proves('a seek drops the earlier shot before the new time can be drawn', seeks,
  // After the scenes have loaded, as it was, and not for the shortest seeks.
  [seekGuard, 'await 0;' + seekGuard], [seekGuard, 'if (!sameFilmSpot) forgetPast();'],
  ['if (!there) finalePullSec = -1;', 'finalePullSec = -1;']);

proves('a viewpoint reached without a flight starts anew', source => {
  const jump = (still, wasFreeCosmic) => {
    const { run, log, values } = stand(source, { reduced: still, wasFreeCosmic, opts: {}, outOf: null, departing: null, NEIGHBOURS: new Map(), planFlight: () => ({ aim: true }) },
      mover(source), 'moveCosmic');
    run(1, 2, 3, 0, 0, 0);
    return { log, values };
  };
  dropped(jump(true, true).log, 'pose');
  dropped(jump(false, false).log, 'pose');
  // A flight is a movement and keeps the light.
  const { log, values } = jump(false, true);
  assert.equal(values.freeGlide.aim, true);
  kept(log);
}, ['const setPose = (px, py, pz, tx, ty, tz) => {\n      forgetPast();', 'const setPose = (px, py, pz, tx, ty, tz) => {']);

proves('"Previous view" without a flight starts anew', async source => {
  const back = async reduced => {
    const { run, log, values } = stand(source, { reduced, trail: [{ pos: {}, angles: {}, key: 'galaxy' }], freeStopReqId: 0,
      chartAim: {}, planChartFlight: () => ({}), travel: way => way() },
    section(source, '  function restoreView(', '\n  // Keep the departing volume') + section(source, '  async function previousView(', '\n  function stopHere('), 'previousView');
    assert.equal(await run(), true);
    return { log, values };
  };
  dropped((await back(true)).log, 'pose');
  const { log, values } = await back(false);
  assert.ok(values.freeGlide.returnView);
  kept(log);
}, ['      forgetPast();\n      restoreView(item,prepared);return true;', '      restoreView(item,prepared);return true;']);

test('Reduced motion never glides between two views, whatever the scene', () => {
  for (const [domain, key] of [['Solar', 'solar'], ['EarthGaia', 'earthGaia']])
    assert.ok(engine.includes(`if (opts.arrived || wasFree${domain} && activeSceneKey === '${key}' && !opts.instant && !reduced)`), domain);
  // Only the way through the Sun arrives, and it is not taken with reduced motion.
  assert.ok(engine.includes('wasFreeCosmic && !opts.instant && !reduced && !opts.arrived && ('));
  assert.ok(engine.includes('const outOf = !isCosmic || opts.instant || reduced ||'));
});

test('the other jumps of the camera and of the film clock drop the past as well', async () => {
  const modes = section(engine, '  function setMode(', '\n  function capturePreCaseReturn(');
  for (const [from, next] of [['free', 'film'], ['film', 'free']]) {
    const { run, log } = stand(engine, { mode: from }, modes, 'setMode');
    run(next);
    dropped(log, 'mode=');
  }
  // A flight to a star starts in the view of the visitor, so it keeps the light.
  const warp = stand(engine, { mode: 'film' }, modes, 'setMode');
  warp.run('free', { seamless: true });
  kept(warp.log);
  const again = stand(engine, { mode: 'film', time: 270 }, modes, 'setMode');
  again.run('film');
  dropped(again.log, 'time=0');

  const play = 'function ' + section(engine, 'togglePlay()', ',\n    setPaused');
  const end = stand(engine, { mode: 'film', time: 270 }, play, 'togglePlay');
  assert.equal(end.run(), true);
  dropped(end.log, 'time=0');
  const middle = stand(engine, { mode: 'film' }, play, 'togglePlay');
  middle.run();
  kept(middle.log);

  const editions = 'function ' + section(engine, 'setDocEdition(ed)', '\n    },') + '\n}';
  for (const mode of ['film', 'free']) {
    const { run, log } = stand(engine, { mode, FEATURES: { deepDive: true } }, editions, 'setDocEdition');
    run('deep');
    if (mode === 'film') dropped(log, 'docEdition=');
    else kept(log);
  }

  const left = stand(engine, { mode: 'case', setMode() {}, getHighlightEntry: () => null,
    preCaseReturn: { freePos: {}, freeEuler: {} } }, section(engine, '  function leaveCase(', '\n  async function openCaseDirect('), 'leaveCase');
  left.run(null);
  dropped(left.log, 'pose');
  // From one star to the next. The film changes its stars on its own, without a jump.
  const cases = section(engine, '  async function openCaseDirect(', '\n  const SURVEY_PINS = ');
  for (const [fromFilm, id] of [[false, 'b'], [false, 'a'], [true, 'b']]) {
    const { run, log } = stand(engine, { mode: 'case', activeCaseObj: { id: 'a' }, openCaseReqId: 0, hud: loose({ getLcWindow: () => [0, 1] }) }, cases, 'openCaseDirect');
    await run({ id }, { fromFilm });
    if (!fromFilm && id === 'b') dropped(log, 'mode=');
    else kept(log);
  }
  // The two scales around the black hole follow each other at once only with reduced motion.
  const focus = section(engine, '  function focusStage(', '\n  }\n') + '\n  }\n';
  for (const reduced of [false, true]) {
    const { run, log } = stand(engine, { mode: 'case', reduced, hypotheses: { setStageFocus: () => 'orbits', isStageMoving: () => !reduced } }, focus, 'focusStage');
    assert.equal(run('orbits'), 'orbits');
    assert.equal(log.includes('galaxy'), reduced);
  }
  // Reduced motion switched on in the middle of the dive ends it at once.
  for (const moving of [false, true]) {
    const { run, log, values } = stand(engine, { mode: 'case', reduced: false, caseFromFilm: false, activeCaseObj: { id: 'SGR_A' },
      hypotheses: { setStageFocus: view => view, getStageFocus: () => 'close', isStageMoving: () => moving } },
    focus + section(engine, '  function setReducedMotion(', '\n  }\n') + '\n  }\n', 'setReducedMotion');
    run(true);
    assert.equal(values.reduced, true);
    assert.equal(log.includes('galaxy'), moving);
  }
  // A new scene is a cut too. No other code resets one of the three on its own.
  assert.match(section(engine, '  function mountScene(', '\n  function findAct('), /\n    forgetPast\(8\);\n  \}/);
  for (const part of ['lens', 'glare', 'cosmic']) assert.equal(engine.split(part + '.cut(').length, 2, part);
  // Nor does any other code set the film clock, apart from the film itself.
  const clock = section(engine, '  function run(dt)', '\n  let frameLights');
  const story = section(engine, '  function advanceStory(', '\n  }\n');
  assert.deepEqual(engine.replace(clock, '').replace(story, '').match(/\n\s*(let )?time = [^\n]+/g).map(line => line.trim()),
    ['let time = clamp(start, 0, duration);', 'time = 0;', 'time = targetTime;']);
});
