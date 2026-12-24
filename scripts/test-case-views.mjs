// Run with node --test scripts/test-case-views.mjs. No GPU is required.
// Alpha Centauri, Sagittarius A* and the size comparison hold several views each.
// The real stages answer to the real functions of the engine and to the real key handler.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import * as T from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createHypothesisStage } = await import('../src/scene-hypotheses.js');
const { ALPHA_CEN_LANDMARK, ESA_CONTEXT } = await import('../src/esa-context.js');
const { SCALE_GIANTS_LANDMARK } = await import('../src/stage-scale-giants.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const source = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const [engineCode, mainCode] = ['engine.js', 'main.js'].map(source);
function cut(code, first, after) {
  const i = code.indexOf(first), j = code.indexOf(after, i + first.length);
  assert.ok(i > 0 && j > i, first);
  return code.slice(i, j);
}

T.TextureLoader.prototype.load = (_url, done) => { const map = new T.Texture({ width: 2, height: 1 }); done?.(map); return map; };
const stage = await createHypothesisStage({ lean: true, load: async () => new T.Texture() });
after(() => stage.dispose());

// The part of the engine around the views of an open case, and the Escape key of the page.
const rig = new Function('hypotheses', 'reduced', 'activeCaseObj', 'caseOrbit', 'hud', 'forgetPast', `
  const rest = { wake() {} }, simTime = 1, solar = null, mode = 'case', canvas = null, camera = null;
  let stageFocusAt = 0, transitionVeil = 0, caseAutoTrack = true;
  ${cut(engineCode, '  function focusStage(', '\n  }\n')}
  }
  return {
    focusStage,
    pin(which) { ${cut(engineCode, "    if (typeof which === 'string' && which.startsWith('alphacen:')) {", '\n    const direction=')} },
    click(ev, rect) { ${cut(engineCode, '        const picked = hypotheses.pickStageBody(', "\n      }\n    }\n  };\n  canvas.addEventListener('pointercancel'")} }
  };`);
const press = new Function('engine', cut(mainCode, "      if (engine.mode === 'case') {", "      else if (engine.mode === 'free' && engine.hasSolarFocus)"));

function open(item, reduced = false) {
  stage.setCase(item);
  const orbit = { yaw: 0, tYaw: 0, pitch: 0, tPitch: 0, zoom: 1.8, tZoom: 1.8 }, bodies = [], page = { closed: 0 };
  // A click finds Proxima b, wherever it stands in this frame.
  const views = Object.assign(Object.create(stage), { pickStageBody: () => 'pb' });
  const engine = rig(views, reduced, item, orbit, { setAlphaCenFocus: body => bodies.push(body) }, () => {});
  const escape = () => { press({ mode: 'case', getStageFocus: stage.getStageFocus, setStageFocus: engine.focusStage, closeCase() { page.closed++; } }); return [stage.getStageFocus(), page.closed]; };
  return { ...engine, orbit, bodies, escape };
}

test('Escape steps back from a body to the whole view and otherwise closes the case', () => {
  const alpha = open(ALPHA_CEN_LANDMARK);
  assert.equal(alpha.focusStage('pb'), 'pb');
  assert.deepEqual(alpha.escape(), ['full', 0], 'from Proxima b to the whole system');
  assert.deepEqual(alpha.escape(), ['full', 1]);
  const centre = open(ESA_CONTEXT.find(item => item.id === 'SGR_A'));
  assert.equal(centre.focusStage('orbits'), 'orbits');
  assert.deepEqual(centre.escape(), ['close', 0], 'from the stars back to the black hole');
  assert.deepEqual(centre.escape(), ['close', 1]);
  // A lone black hole has one view, and the size comparison has no whole view above its objects.
  assert.deepEqual(open(ESA_CONTEXT.find(item => item.bhMode === 'dormant')).escape(), [null, 1]);
  const giants = open(SCALE_GIANTS_LANDMARK);
  for (const id of ['sun', 'jupiter', 'stephenson2_18']) {
    assert.equal(giants.focusStage(id), id);
    const { tZoom } = Object.assign(giants.orbit, { tZoom: 1.8 });
    const [shown, closed] = giants.escape();
    assert.deepEqual([shown, closed > 0, giants.orbit.tZoom], [id, true, tZoom], 'the picture stays as it is while the case closes');
  }
});

test('Escape closes the card of a nebula before it leaves the map or Explore', () => {
  const step = new Function('engine', 'hud', cut(mainCode, "      if (engine.mode === 'case') {", '      return;\n    }\n    // A modal <dialog>'));
  for (const mode of ['map', 'free']) {
    const done = [];
    let open = true;
    const hud = { isNebulaCardOpen: () => open, hideNebulaCard() { open = false; done.push('card'); }, isSolarCardOpen: () => false };
    const engine = { mode, hasSolarFocus: false, clearSolarFocus: () => done.push('focus'), leaveExplore: () => done.push('left') };
    step(engine, hud);
    assert.deepEqual(done, ['card'], mode);
    step(engine, hud);
    assert.deepEqual(done, mode === 'free' ? ['card', 'left'] : ['card'], mode);
  }
});

test('Every way to a body of Alpha Centauri obeys reduced motion', () => {
  for (const reduced of [false, true]) for (const way of ['pin', 'click']) {
    const { orbit, bodies, ...engine } = open(ALPHA_CEN_LANDMARK, reduced);
    if (way === 'pin') engine.pin('alphacen:pb');
    else engine.click({ clientX: 5, clientY: 5 }, { left: 0, top: 0, width: 1280, height: 800 });
    assert.deepEqual([stage.getStageFocus(), bodies], ['pb', ['pb']], way);
    assert.deepEqual([orbit.tZoom, orbit.zoom], [1, reduced ? 1 : 1.8], `${way}, ${reduced ? 'the zoom is there at once' : 'the zoom glides'}`);
  }
  assert.equal(engineCode.match(/\.setStageFocus\?\.\(/g).length, 1, 'no code goes past focusStage');
});

test('With reduced motion the size comparison changes at once and then stands still', () => {
  for (const [width, height] of [[1440, 900], [800, 1000], [390, 844]]) for (const still of [true, false]) {
    const camera = new T.PerspectiveCamera(40, width / height, .1, 1000);
    let time = 0;
    const look = seconds => {
      time += seconds;
      stage.update(0, time, { camera, dimensions: { x: width, y: height }, still });
      return [...camera.position.toArray(), ...camera.quaternion.toArray()];
    };
    stage.setCase(SCALE_GIANTS_LANDMARK);
    stage.setStageFocus('sun', { instant: true });
    const sun = look(1);
    assert.equal(stage.setStageFocus('ton618', { instant: still }), 'ton618');
    const first = look(.02), later = [look(.02), look(.4), look(9)];
    const moved = Math.max(...later.flatMap(pose => pose.map((v, i) => Math.abs(v - first[i]))));
    assert.ok(Math.max(...later[2].map((v, i) => Math.abs(v - sun[i]))) > .01, 'the other object has a frame of its own');
    if (still) assert.ok(moved < 1e-9, `${width} x ${height} moves by ${moved}`);
    else assert.ok(moved > .01, 'without the setting the view glides');
  }
});
