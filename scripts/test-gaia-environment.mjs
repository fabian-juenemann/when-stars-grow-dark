// Run with node --test scripts/test-gaia-environment.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createSpaceEnv, createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

// Run the installed Three PMREMGenerator and CubeCamera. Record their writes
// instead of rendering, including every face of every roughness level.
function makeRenderer() {
  let target = null, face = 0, mip = 0, lost = false;
  const domElement = new EventTarget();
  return {
    domElement, xr: { enabled: true }, capabilities: { isWebGL2: true },
    coordinateSystem: T.WebGLCoordinateSystem,
    extension: 'EXT_color_buffer_half_float', writes: [], inputs: [],
    get extensions() { return { has: name => this.extension === name }; },
    getContext: () => ({ isContextLost: () => lost }),
    lose() { lost = true; domElement.dispatchEvent(new Event('webglcontextlost')); },
    restore() { lost = false; domElement.dispatchEvent(new Event('webglcontextrestored')); },
    getRenderTarget: () => target, getActiveCubeFace: () => face, getActiveMipmapLevel: () => mip,
    setRenderTarget(next, side, level) { target = next; face = side; mip = level; },
    compile() {},
    render(mesh) {
      if (this.fail) throw Error('Interrupted cube face');
      if (target.texture.isPMREMTexture && this.failOutput) this.failOutput(target);
      if (target.texture.isPMREMTexture) this.writes.push({ target, face, mip });
      const input = mesh.material.uniforms.envMap.value;
      if (face === 0 && input?.isDataTexture) this.inputs.push(input.image.data.slice());
    }
  };
}
function fixtures(t) {
  t.mock.method(globalThis, 'fetch', async () => ({ok: false}));
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({
    scene: new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()))
  }));
  return { lean: true, load: async () => null };
}
function checkFaces(renderer, target) {
  const expected = target.texture.mipmaps.length * 6;
  assert.equal(renderer.writes.length, expected);
  assert.ok(expected > 6);
  assert.ok(renderer.writes.every(write => write.target === target));
  assert.equal(new Set(renderer.writes.map(write => 6 * write.mip + write.face)).size, expected);
  renderer.writes.length = 0;
}

test('prewarmed target survives loss before and after the first scene without duplicate bakes', async t => {
  const renderer = makeRenderer();
  const sharedEnvRT = createSpaceEnv(renderer);
  const original = sharedEnvRT.texture;
  checkFaces(renderer, sharedEnvRT);
  renderer.lose();
  renderer.restore();
  checkFaces(renderer, sharedEnvRT);
  assert.deepEqual(renderer.inputs[0], renderer.inputs[1]);
  const settings = { ...fixtures(t), renderer, sharedEnvRT };
  const a = await createEarthGaiaScene(settings);
  assert.equal(a.scene.environment, original);
  renderer.lose();
  const b = await createEarthGaiaScene(settings);
  assert.equal(a.scene.environment, null);
  assert.equal(b.scene.environment, null);
  a.dispose();
  renderer.restore();
  checkFaces(renderer, sharedEnvRT);
  assert.equal(a.scene.environment, null);
  assert.equal(b.scene.environment, original);
  assert.equal(sharedEnvRT.texture, original);
  sharedEnvRT.dispose();
  assert.equal(b.scene.environment, null);
  b.dispose();
  assert.equal(getEventListeners(renderer.domElement, 'webglcontextrestored').length, 0);
  assert.equal(getEventListeners(renderer.domElement, 'webglcontextlost').length, 0);
});

test('missing HDR and a failed cube face leave the scene usable until a successful restore', async t => {
  const renderer = makeRenderer();
  renderer.extension = null;
  assert.equal(createSpaceEnv(renderer), null);
  const scene = new T.Scene();
  const previous = scene.environment = new T.Texture();
  const gaia = await createEarthGaiaScene({ ...fixtures(t), renderer, scene });
  assert.equal(scene.environment, previous);
  renderer.lose();
  renderer.restore();
  assert.equal(getEventListeners(renderer.domElement, 'webglcontextrestored').length, 1);
  assert.equal(scene.environment, previous);
  renderer.lose();
  renderer.extension = 'EXT_color_buffer_float';
  renderer.restore();
  const map = scene.environment;
  assert.ok(map.isPMREMTexture);
  checkFaces(renderer, map.renderTarget);
  renderer.lose();
  renderer.extension = null;
  renderer.restore();
  assert.equal(scene.environment, previous);
  renderer.lose();
  renderer.extension = 'EXT_color_buffer_half_float';
  renderer.fail = true;
  const warning = t.mock.method(console, 'warn', () => {});
  renderer.restore();
  assert.equal(warning.mock.callCount(), 1);
  assert.equal(renderer.getRenderTarget(), null);
  assert.equal(renderer.xr.enabled, true);
  assert.equal(scene.environment, previous);
  renderer.fail = false;
  renderer.lose();
  renderer.restore();
  assert.equal(scene.environment, map);
  checkFaces(renderer, map.renderTarget);
  gaia.dispose();
  gaia.dispose();
  assert.equal(scene.environment, previous);
  assert.equal(getEventListeners(renderer.domElement, 'webglcontextrestored').length, 0);
});

test('a failed first filter pass releases its incomplete output and restores the active cube face', () => {
  const renderer = makeRenderer();
  const current = new T.WebGLCubeRenderTarget(16);
  renderer.setRenderTarget(current, 2, 1);
  let releases = 0;
  renderer.failOutput = target => {
    target.addEventListener('dispose', () => { releases++; });
    throw Error('Interrupted output');
  };
  assert.throws(() => createSpaceEnv(renderer), /Interrupted output/);
  assert.equal(releases, 1);
  assert.equal(renderer.getRenderTarget(), current);
  assert.equal(renderer.getActiveCubeFace(), 2);
  assert.equal(renderer.getActiveMipmapLevel(), 1);
  assert.equal(renderer.xr.enabled, true);
  assert.equal(getEventListeners(renderer.domElement, 'webglcontextrestored').length, 0);
  current.dispose();
});

test('a scene closed during loss cannot allocate an environment later', async t => {
  const renderer = makeRenderer();
  renderer.lose();
  const gaia = await createEarthGaiaScene({ ...fixtures(t), renderer });
  gaia.dispose();
  renderer.restore();
  assert.equal(renderer.writes.length, 0);
  assert.equal(gaia.scene.environment, null);
  assert.equal(getEventListeners(renderer.domElement, 'webglcontextrestored').length, 0);
});
