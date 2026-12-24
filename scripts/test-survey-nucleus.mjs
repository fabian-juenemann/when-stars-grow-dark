// CPU only. Exercise a cold survey and concurrent comparison without a renderer.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Vector3, Matrix4, PerspectiveCamera, Frustum } from 'three';

registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const { createSurveyNucleus, createNucleusRehearsal } = await import('../src/survey-nucleus.js');
const { acquireBlackHoleTransfer, prebakeBlackHoleTransfer } = await import('../src/black-hole-stage.js');

const eye = new Vector3(0, 0, 0.00015);
const record = Object.freeze({ nucleus: 'quasar', seed: 42 });
const getMaps = view => view.root.children[0].material.uniforms;

for (const lean of [false, true]) {
  const view = createSurveyNucleus({ lean });
  const tracked = [];
  const track = texture => { tracked.push(texture); return texture; };
  const ready = view.prepare();
  assert.equal(ready, view.prepare());
  await Promise.all([ready, prebakeBlackHoleTransfer(lean, track)]);
  assert.equal(view.root.visible, false);
  assert.equal(tracked.length, 2);
  const scene = acquireBlackHoleTransfer(lean, track);
  assert.equal(scene, acquireBlackHoleTransfer(lean, track));
  const { uPaths, uGrain } = getMaps(view);
  assert.notEqual(uPaths.value, scene.paths);
  assert.equal(uPaths.value.image.data, scene.paths.image.data);
  assert.equal(uGrain.value.image.data.byteLength, 32768);
  assert(view.resolve(record));
  assert(view.sample(eye, 800));
  const pixels = uPaths.value.image.data;
  const grain = uGrain.value;
  view.clear();
  assert.equal(view.root.visible, false);
  assert(view.resolve({ ...record, nucleus: 'active' }));
  assert.equal(uGrain.value, grain);
  assert.equal(uPaths.value.image.data, pixels);
  for (const texture of tracked) texture.dispose();
  assert(view.sample(eye, 800));

  // Disposing one scene must keep a live owner's pixels available.
  const second = createSurveyNucleus({ lean });
  assert(second.resolve(record));
  assert.equal(getMaps(second).uPaths.value.image.data, pixels);
  view.dispose();
  view.dispose();
  assert(second.sample(eye, 800));
  second.dispose();

  const cancelled = createSurveyNucleus({ lean });
  const pending = cancelled.prepare();
  cancelled.dispose();
  await pending;
  assert.equal(getMaps(cancelled).uPaths.value, null);
  assert.equal(getMaps(cancelled).uGrain.value, null);
  assert.equal(cancelled.resolve(record), false);

  // A selection may overtake a pending preparation. The last owner's
  // pixels must have been released even if another object retains a view.
  const early = createSurveyNucleus({ lean });
  const job = early.prepare();
  assert(early.resolve(record));
  const map = getMaps(early).uPaths.value;
  assert.notEqual(map.image.data, pixels);
  assert.deepEqual(map.image.data, pixels);
  assert.deepEqual(getMaps(early).uGrain.value.image.data, grain.image.data);
  await job;
  assert.equal(getMaps(early).uPaths.value, map);
  assert(early.sample(eye, 800));
  early.dispose();
}
// The same optical model serves every selected core. A lost context,
// an early arrival or an interrupted selection must cancel the trial draw.
const rt = { isWebGLRenderTarget: true };
const renderer = {
  isWebGLRenderer: true, compileAsync() {}, properties: {},
  getRenderTarget: () => null, getPixelRatio: () => 1,
  getScissorTest: () => false,
  getViewport: v => v.set(0, 0, 640, 480),
  getCurrentViewport: v => v.set(0, 0, 640, 480),
  getScissor: v => v.set(0, 0, 640, 480)
};
const stage = { renderer };
const scene = {};
let compileCount = 0, drawCount = 0;
const config = {
  stage, scene, parallel: true, target: () => rt,
  async compile() { compileCount++; },
  draw(mesh, slice, owner, pass) {
    assert.equal(slice.length, 1);
    assert.equal(slice[0], mesh);
    assert.equal(owner, scene);
    assert.equal(pass, rt);
    drawCount++;
  }
};
assert.equal(createNucleusRehearsal({ ...config, parallel: false }), null);
assert.equal(createNucleusRehearsal({ ...config, stage: {} }), null);

for (const mode of ['ready', 'lost', 'dispose', 'visible', 'cancel', 'viewport', 'target', 'restore', 'error']) {
  const view = createSurveyNucleus({ lean: true });
  let release, started, trial, requested = true;
  const wait = new Promise(resolve => { release = resolve; });
  const called = new Promise(resolve => { started = resolve; });
  const hook = createNucleusRehearsal({
    ...config,
    compile() { compileCount++; started(); return wait; }
  });
  const run = (...args) => (trial = hook(...args));
  const ready = view.prepare(run, () => requested);
  assert.equal(ready, view.prepare(run, () => requested));
  await called;
  // CPU preparation completes with the shader link still pending.
  await ready;
  const before = drawCount;
  if (mode === 'cancel') requested = false;
  if (mode === 'lost') stage.lost = true;
  if (mode === 'dispose') view.dispose();
  if (mode === 'restore') renderer.properties = {};
  if (mode === 'target') renderer.getRenderTarget = () => rt;
  if (mode === 'viewport') renderer.getCurrentViewport = v => v.set(4, 8, 320, 420);
  if (mode === 'visible') { view.resolve(record); view.sample(eye, 780); }
  release(mode === 'error' ? Promise.reject(new Error('Link unavailable')) : true);
  if (mode === 'error') await assert.rejects(trial, /Link unavailable/);
  else assert.equal(await trial, mode === 'ready');
  assert.equal(drawCount - before, mode === 'ready' ? 1 : 0);
  stage.lost = false;
  renderer.getRenderTarget = () => null;
  renderer.getCurrentViewport = renderer.getViewport;
  if (mode === 'ready') {
    await view.prepare(run);
    assert(view.resolve({ ...record, seed: 952 }));
    await view.prepare(run);
  }
  view.dispose();
}
assert.equal(compileCount, 9);
assert.equal(drawCount, 1);

// The shader turns the quad to face the camera. Its expanded corners
// need a conservative bound independent of the catalogue orientation.
const lens = createSurveyNucleus();
const mesh = lens.root.children[0];
assert(mesh.frustumCulled);
const camera = new PerspectiveCamera(50, 16 / 9, 1e-8, 20);
const frustum = new Frustum();
for (const d of [4, 0.1, 0.004, 0.00195, 0.00015]) {
  const at = new Vector3(0, 0, d);
  lens.resolve(record);
  assert(lens.sample(at, 900));
  lens.root.updateMatrixWorld(true);
  const half = mesh.material.uniforms.uExtent.value * lens.root.scale.x;
  const bounds = mesh.geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
  assert(bounds.radius >= Math.hypot(half, half) * (1 - 1e-12));
  camera.position.copy(at);
  for (const turn of [0, 0.31, 0.65, 1.1, Math.PI]) {
    camera.rotation.y = turn;
    camera.updateMatrixWorld(true);
    frustum.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const visible = frustum.intersectsObject(mesh);
    if (turn === 0) assert(visible);
    if (turn === Math.PI && d >= 0.1) assert(!visible);
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const corner = new Vector3(i * half, j * half, 0).applyQuaternion(camera.quaternion);
      if (frustum.containsPoint(corner)) assert(visible);
    }
  }
}
lens.dispose();

console.log('Survey nucleus preparation and shared light paths passed');
