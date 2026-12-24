// The Gaia spacecraft on devices that lack something: no target for smooth edges, a lost graphics context, little memory.
// It may lose its smooth rims there, but it is always drawn. Run with node --test scripts/test-gaia-device.mjs.
// No GPU or network is required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { buildGaiaCraft, craftSteps } = await import('../src/gaia-craft.js');
const { bakeInSlices } = await import('../src/bake-slice.js');
const { shapeSteps } = await import('../src/gaia-shape.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const sun = new T.Vector3(-.88, .18, .44).normalize();

// Writes down which parts of the spacecraft each draw would show, and with which material.
function device({ float = true, samples = [4, 2] } = {}) {
  let target = null, lost = false;
  const known = () => ({ has: name => float && name === 'EXT_color_buffer_float' });
  const gl = {
    RENDERBUFFER: 1, SAMPLES: 2, RGBA16F: 3, RGBA8: 4, isContextLost: () => lost,
    getInternalformatParameter: () => lost || !samples ? null : Int32Array.from(samples)
  };
  return {
    draws: [], extensions: known(), xr: { isPresenting: false }, autoClear: false, capabilities: { isWebGL2: true },
    lose() { lost = true; }, restore(next) { if (next) ({ float = true, samples = [4, 2] } = next); lost = false; this.extensions = known(); },
    getContext: () => gl, getCurrentViewport: v => v.set(0, 0, 1280, 720),
    getRenderTarget: () => target, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget(next) { target = next; },
    getClearColor: c => c.set(0), getClearAlpha: () => 1, setClearColor() {},
    render(root, camera) {
      if (root.isScene) root.onBeforeRender(this, root, camera, target);
      const seen = new Set();
      root.traverseVisible(o => { if (o.isMesh && /^Gaia (foil|solar)|^Smooth/.test(o.name)) seen.add(`${o.name}: ${o.material.name}`); });
      this.draws.push({ target, seen: [...seen].sort() });
      if (root.isScene) root.onAfterRender(this, root, camera, target);
    }
  };
}
// The spacecraft in the picture itself, or as a picture of its own with only its depth in the scene.
const PLAIN = ['Gaia foil and parts: Gaia foil and parts', 'Gaia solar cells: Gaia solar cells'];
async function visit(t, options = {}) {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  t.mock.method(console, 'warn', () => {});
  const s = await createEarthGaiaScene({ load: async () => new T.Texture(), ...options }), camera = new T.PerspectiveCamera(50, 16 / 9, .001, 100);
  t.after(() => s.dispose());
  s.update(.95, 0, { camera, free: true });
  s.scene.updateMatrixWorld(true);
  camera.position.copy(s.gaiaGroup.position).add(new T.Vector3(0, .1, .6)); camera.lookAt(s.gaiaGroup.position); camera.updateMatrixWorld();
  const picture = s.gaiaGroup.getObjectByName('Smooth edges');
  const look = renderer => { renderer.draws.length = 0; renderer.render(s.scene, camera); return renderer.draws; };
  return { s, look, picture, held: () => picture.material.uniforms.uPicture.value };
}

test('Gaia is drawn on every device, with smooth edges where the device has a target for them', async t => {
  const { look } = await visit(t);
  const [own, view] = look(device());
  assert.ok(own.target && !view.target, 'a picture of its own first');
  assert.deepEqual(own.seen, PLAIN);
  assert.ok(view.seen.length > 1 && !view.seen.includes(PLAIN[0]), view.seen.join());
  for (const poor of [{ float: false }, { samples: null }, { samples: [] }, { samples: [1] }]) {
    const draws = look(device(poor));
    assert.deepEqual(draws.map(d => [d.target, d.seen]), [[null, PLAIN]], JSON.stringify(poor));
  }
});

test('A lost context leaves Gaia in the scene, and the restored one is asked again', async t => {
  const { look, held } = await visit(t), renderer = device();
  look(renderer);
  const first = held(); assert.ok(first);
  renderer.lose();
  assert.ok(look(renderer).at(-1).seen.length, 'still in the scene');
  renderer.restore();
  assert.equal(look(renderer).length, 2);
  assert.ok(held());
  // The browser can bring the page back on another graphics chip.
  renderer.lose(); renderer.restore({ float: false });
  assert.deepEqual(look(renderer).map(d => [d.target, d.seen]), [[null, PLAIN]]);
  assert.equal(held(), null, 'the target of the old chip is gone');
});

test('A scene that is closed while the context is lost holds and makes nothing afterwards', async t => {
  const { s, look, held } = await visit(t), renderer = device();
  look(renderer);
  let gone = 0; held().renderTarget.addEventListener('dispose', () => gone++);
  renderer.lose(); s.dispose(); s.dispose();
  assert.deepEqual([gone, held()], [1, null]);
  renderer.restore();
  assert.deepEqual(look(renderer).map(d => [d.target, d.seen]), [[null, []]]);
  assert.equal(held(), null);
});

test('Another scene in the view gets the memory of the smooth edges back', async t => {
  const { s, look, held } = await visit(t), renderer = device();
  look(renderer); assert.ok(held());
  s.leave(); s.leave();
  assert.equal(held(), null);
  assert.equal(look(renderer).length, 2, 'the next visit has them again');
  assert.ok(held());
  const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
  assert.match(engine.match(/activeSceneKey === key\) return;[^]*?activeSceneKey = key;/)[0], /if \(activeSceneKey === 'earthGaia'\) earthGaia\?\.leave\(\);/);
  assert.match(engine, /createEarthGaiaScene\(\{ lean,/);
});

test('A lean device draws Gaia without a target of its own and with a smaller map', async t => {
  const { s, look, picture } = await visit(t, { lean: true });
  assert.ok(!picture, 'no picture of its own');
  s.leave();
  assert.deepEqual(look(device()).map(d => [d.target, d.seen]), [[null, PLAIN]]);
  const map = root => { let found; root.traverse(o => { found ??= o.material?.uniforms.uFoil?.value; }); return found.image.width; };
  assert.equal(map(s.gaiaGroup), 256);
  const full = await buildGaiaCraft({ sun });
  assert.equal(map(full.root), 512);
  full.dispose();
});

test('The spacecraft is built in small steps, and the page gets its turn between them', async () => {
  // Between two stops at most this many triangles are added, which takes a few milliseconds.
  for (const detail of [0, 1, 2]) {
    let most = 0, last = 0, shape;
    for (const steps = shapeSteps(detail); ;) {
      const { done, value } = steps.next();
      if (value) shape = value;
      const now = shape.index.length / 3; most = Math.max(most, now - last); last = now;
      if (done) break;
    }
    assert.ok(last > 1000 && most <= 900, `level ${detail}: ${most} of ${last} triangles in one step`);
  }
  // The runner gives way when a slice is over, by a clock that moves by three milliseconds a step.
  let clock = 0, turns = 0, inRow = 0, longest = 0, handle;
  const turn = () => { turns++; inRow = 0; handle = setImmediate(turn); };
  handle = setImmediate(turn);
  const real = performance.now; performance.now = () => clock;
  try {
    const value = await bakeInSlices((function* () { for (let i = 0; i < 20; i++) { clock += 3; longest = Math.max(longest, ++inRow); yield; } return 'ready'; })(), 5);
    assert.equal(value, 'ready');
  } finally { performance.now = real; clearImmediate(handle); }
  assert.ok(turns >= 8 && longest <= 3, `${turns} turns, ${longest} steps in a row`);
  // The whole spacecraft takes that way.
  let steps = 0; const all = craftSteps({ sun });
  for (;;) { const { done, value } = all.next(); if (done) { value.dispose(); break; } steps++; }
  assert.ok(steps > 200, `${steps} steps`);
});
