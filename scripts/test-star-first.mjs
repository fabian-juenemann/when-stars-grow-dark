import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Runs lines of the application itself with small stand-ins around them.
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const engine = read('engine.js'), solar = read('scene-solar.js'), main = read('main.js');
function section(source, first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + first.length);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}

function star() {
  const app = new Function('hud', `let mode = 'case', visitRequest = 0, enteringStar = false, bootWarming = false, veil = 0;
    ${section(engine, '  const STAR_FIRST_SEC', '  const _prevFreePos')}
    return { open(tell) { starFirst = 0; tellStar = tell; }, end: endStarFirst, get waits() { return starFirst >= 0; },
      set(next) { ({ mode = mode, visitRequest = visitRequest } = next); },
      frame(dt) { ${section(engine, '    if (starFirst >= 0 && mode', '    hud.updateTelemetry')} } };`)({});
  return Object.assign(app, { run(sec) { for (let i = 0; i < sec * 10; i++) app.frame(.1); } });
}

test('A star stands alone for a second, and then its story begins once', () => {
  let told = 0;
  const app = star();
  app.open(() => told++);
  app.run(.8);
  assert.equal(told, 0);
  app.run(3);
  assert.equal(told, 1);
});

test('The story waits while another place loads, and whoever stays still hears it', () => {
  let told = 0;
  const app = star();
  app.open(() => told++);
  app.set({ visitRequest: 4 });
  app.run(5);
  assert.deepEqual([told, app.waits], [0, true]);
  app.set({ visitRequest: 0 });
  app.run(2);
  assert.equal(told, 1);
});

test('A jump into the film within that second ends the wait, and nothing of the star follows', () => {
  assert.match(section(engine, '  async function seek(', 'const targetTime'), /\n    endStarFirst\(\);\n/);
  let told = 0;
  const app = star();
  app.open(() => told++);
  app.end();
  app.set({ mode: 'film' });
  app.run(3);
  assert.deepEqual([told, app.waits], [0, false]);
});

test('Listen speaks only for the star that is still open', () => {
  const lines = section(engine, '    tellCase(id) {', '    get time()').replace(/\},\s*$/, '}');
  const listen = (id, mode = 'case', fromFilm = false) => {
    const spoken = [], ended = [];
    new Function('narration', 'activeCaseObj', 'mode', 'caseFromFilm', 'starFirst', 'endStarFirst', 'audio', 'id', `({${lines}}).tellCase(id)`)(
      { caseCues: { a: { id: 'a' }, b: { id: 'b' } } }, { id: 'a' }, mode, fromFilm, 0, tell => ended.push(!!tell), { playCueVoice: cue => spoken.push(cue.id) }, id);
    return [spoken, ended];
  };
  assert.deepEqual(listen('a'), [['a'], [false]], 'The story begins now and not a second time after the pause');
  assert.deepEqual(listen('b'), [[], []]);
  assert.deepEqual(listen('a', 'free'), [[], []]);
  assert.deepEqual(listen('a', 'film', true)[0], ['a']);
  const button = section(main, 'onReplayCaseVoice', 'onInspectFullCase');
  assert.ok(button.indexOf('++listenTurn') < button.indexOf('await audio.enable') && /turn === listenTurn\) engine\?\.tellCase\(id\)/.test(button));
});

test('Words that belong to a voice go with it when the sound is switched off', () => {
  const block = section(engine, "        if (caseSubText) {\n          const vp", '        const studyLayout');
  const words = (liveCc, progress) => {
    const shown = [];
    const left = new Function('caseSubText', 'caseSubCueId', 'caseSubStart', 'simTime', 'audio', 'hud', 'liveCc', 'spokenLine', 'clamp', `${block}\nreturn caseSubText;`)(
      'A long story.', 'a', 0, 1, { getVoiceProgress: () => progress }, { setCaseSubtitle: (...a) => shown.push(a[0]) }, liveCc, () => ['A line'], (n, a, b) => Math.max(a, Math.min(n, b)));
    return [left, shown.at(-1)];
  };
  assert.deepEqual(words({ lines: [] }, null), ['', '']);
  assert.deepEqual(words({ lines: [] }, { at: 1, p: .1 }), ['A long story.', 'A line']);
  assert.deepEqual(words({ subtitle: 'x' }, null), ['A long story.', 'A long story.'], 'A star of the film without sound can still be read');
});

test('An answer for a star that was left never touches the open one', async () => {
  const lines = section(main, '  function ensureLightcurve(sid) {', '  function ensureZtfLightcurves');
  const answers = new Map(), told = [];
  const ask = new Function('packetOf', 'lightcurves', 'curveLoads', 'loadJson', 'packetFile', 'hydrateStarLc', 'hud', 'engine',
    `let curveAsked = '', curveFailed = false;${lines}\nreturn { ask: ensureLightcurve, get failed() { return curveFailed; } };`)(
    key => key === 'c' ? -1 : key === 'a' ? 1 : 2, { b: {} }, new Map(), n => new Promise(resolve => answers.set(n, resolve)), n => n, () => {},
    { refreshActiveCaseLc: () => told.push('card') }, { refreshActiveCaseLc: () => told.push('scene') });
  const first = ask.ask('a');
  await ask.ask('b');
  answers.get(1)({ stars: { a: {} } });
  await first;
  assert.deepEqual(told, [], 'The curve of b was there already, and b keeps its place');
  const failing = ask.ask('a');
  await failing;
  assert.deepEqual(told, ['scene', 'card']);
});

test('The full map of a planet comes near it and leaves half a minute after the visitor, wherever the last visit was', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const maps = new Map(['jupiter', 'saturn'].map(id => [id, { asked: false, want() { this.asked = true; }, forget() { this.asked = false; } }]));
  const at = { jupiter: 0, saturn: 1000 };
  const app = () => new Function('fineMaps', 'planets', 'FINE_RADII', 'ownMap', 'cold', 'CERES_POS', 'nearSystems', 'wantMap',
    section(solar, '  let visited = null, lastVisited', '  // Moons, Pluto and Ceres hold') + section(solar, '  function approachSystems(camera) {', '  const missions = ') + '\nreturn { visit: restFineMaps, fly: approachSystems };');
  const run = app()(maps, Object.fromEntries(Object.entries(at).map(([id, x]) => [id, { root: { position: x } }])), { jupiter: 10, saturn: 10 }, () => false, false, 0, [], () => {});
  const camera = x => ({ position: { distanceTo: p => Math.abs(p - x), distanceToSquared: () => 1e9 } }), asked = () => [...maps].filter(([, m]) => m.asked).map(([id]) => id);
  run.visit('saturn'); maps.get('saturn').want();
  run.fly(camera(1020));
  t.mock.timers.tick(10000);
  run.fly(camera(40));
  assert.deepEqual(asked(), ['jupiter', 'saturn']);
  t.mock.timers.tick(31000);
  assert.deepEqual(asked(), ['jupiter'], 'The planet in view keeps its map, the one before gives it back');
  run.fly(camera(100));
  t.mock.timers.tick(31000);
  assert.deepEqual(asked(), ['jupiter'], 'A few steps back are no farewell');
  run.fly(camera(130));
  t.mock.timers.tick(20000);
  run.fly(camera(40));
  t.mock.timers.tick(31000);
  assert.deepEqual(asked(), ['jupiter'], 'Who turns round in time finds it as it was');
  run.fly(camera(130));
  t.mock.timers.tick(31000);
  assert.deepEqual(asked(), []);
});

test('On a quick tour only the last planet keeps its full map beside the one in view', () => {
  const maps = new Map(['venus', 'mars', 'jupiter', 'saturn'].map(id => [id, { asked: false, want() { this.asked = true; }, forget() { this.asked = false; } }]));
  const visit = new Function('fineMaps', 'setTimeout', 'clearTimeout', section(solar, '  let visited = null, lastVisited', '  // Moons, Pluto and Ceres hold') + '\nreturn restFineMaps;')(maps, () => ({}), () => {});
  const asked = () => [...maps].filter(([, m]) => m.asked).map(([id]) => id), go = id => { visit(id); maps.get(id).want(); };
  for (const id of ['venus', 'mars', 'jupiter']) go(id);
  assert.deepEqual(asked(), ['mars', 'jupiter']);
  visit(null); go('saturn');
  assert.deepEqual(asked(), ['jupiter', 'saturn'], 'also with a way through open space');
  go('jupiter');
  assert.deepEqual(asked(), ['jupiter', 'saturn'], 'and back');
});
