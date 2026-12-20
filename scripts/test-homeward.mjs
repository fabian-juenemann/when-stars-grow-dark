// Run node --test scripts/test-homeward.mjs without a renderer or network.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { EARTH_DOT_POS, SUN_POS } from '../src/solar-light.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { auToRadius, radiusToAu, europeCut } = await import('../src/scene-solar.js');
const { makeSolarMap } = await import('../src/solar-passage.js');
const { makeHomeward } = await import('../src/homeward.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const formats = [[393, 852], [844, 390], [768, 1024], [1280, 720]];
function fixture() {
  const anchors = { sun: SUN_POS.clone(), earth: EARTH_DOT_POS.clone(), auToRadius };
  const map = makeSolarMap(anchors);
  const vectors = [anchors.sun, anchors.earth, ...Object.values(map.positions), ...Object.values(map.frames)];
  for (const v of vectors) Object.freeze(v);
  return makeHomeward({ ...anchors, ...map, radiusToAu, europeCut });
}

test('the same time gives the same view after a seek or resize and leaves the solar map untouched', () => {
  const route = fixture();
  const out = new Float64Array(8);
  const times = [0, 1.3, 6.5, 9.02, 13.6, 20.5, 25, 27, 28.8, 30.99, 31];
  const references = [];
  for (const [w, h] of formats) {
    for (const t of times) {
      out.fill(NaN);
      assert.equal(route.sample(t / 31, out, 0, w / h), out);
      assert.ok(out.every(Number.isFinite));
      assert.equal(out[3], 0);
      references.push({ u: t / 31, aspect: w / h, pose: out.slice() });
    }
  }
  for (const { u, aspect, pose } of references.reverse()) {
    route.sample(.2, out, .0045, 1);
    assert.deepEqual(route.sample(u, out, .0045, aspect), pose);
  }
});

test('the homeward camera and the Europe shot meet with the same pose and velocity per second', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({ scene: new T.Group() }));
  const gaia = await createEarthGaiaScene({ lean: true, load: async () => new T.Texture() });
  t.after(() => gaia.dispose());
  const route = fixture(), camera = new T.PerspectiveCamera();
  const dimensions = new T.Vector2(), row = new Float64Array(8);
  const earthRadius = 1.30;
  for (const [w, h] of formats) {
    const aspect = w / h;
    camera.aspect = aspect;
    const ctx = { camera, dimensions: dimensions.set(w, h), paused: true };
    function sample(approach, seconds) {
      if (approach) {
        route.sample(1 + seconds / 31, row, 0, aspect);
        camera.position.fromArray(row).sub(EARTH_DOT_POS).divideScalar(earthRadius)
          .applyQuaternion(gaia.frame);
        camera.quaternion.setFromEuler(new T.Euler(row[5], row[4], row[7], 'YXZ'))
          .premultiply(gaia.frame);
        camera.fov = row[6];
      } else {
        gaia.update(seconds / 26, seconds, ctx);
      }
      const forward = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      return [...camera.position, ...forward, ...up, fitVerticalFov(camera.fov, aspect)];
    }
    function edge(approach, step) {
      const pose = sample(approach, 0);
      const b = sample(approach, step), c = sample(approach, 2 * step);
      const speed = pose.map((p, i) => (4 * b[i] - 3 * p - c[i]) / (2 * step));
      return { pose, speed };
    }
    const before = edge(true, -.0001), after = edge(false, .0001);
    for (const [key, tolerance] of [['pose', 1e-7], ['speed', 1e-5]]) {
      const errors = before[key].map((x, i) => Math.abs(x - after[key][i]));
      assert.ok(Math.max(...errors) < tolerance, w + ' by ' + h + ' ' + key + ' errors ' + errors);
    }
  }
});
