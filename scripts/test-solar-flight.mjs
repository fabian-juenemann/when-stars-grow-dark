// Run node --test scripts/test-solar-flight.mjs without a browser or asset downloads.
// Sample the application's cameras and actual ring and asteroid geometry.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { EARTH_DOT_POS } from '../src/solar-light.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createSolarScene, SOLAR_WAYPOINTS } = await import('../src/scene-solar.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const displays = [[393, 852], [844, 390], [320, 568], [768, 1024], [1280, 720]];
const vec = () => new T.Vector3();
const load = async () => new T.Texture();

async function fixture(t, lean) {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  t.mock.method(GLTFLoader.prototype, 'load', () => {});
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({ scene: new T.Group() }));
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const solar = await createSolarScene({ lean, load });
  t.after(() => solar.dispose());
  const camera = new T.PerspectiveCamera();
  const dimensions = new T.Vector2();
  function frame(scene, u, size) {
    const [w, h] = size;
    const time = scene === solar ? 28 + 16 * u : 44 + 26 * u;
    const ctx = { camera, dimensions: dimensions.set(w, h), paused: true };
    camera.aspect = w / h;
    scene.update(u, time, ctx);
    camera.fov = fitVerticalFov(camera.fov, camera.aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return camera;
  }
  return { solar, frame, get: name => solar.scene.getObjectByName(name) };
}

function visible(obj) {
  for (let node = obj; node; node = node.parent) assert.ok(node.visible, node.name + ' is hidden');
}

function rocks(belt) {
  const catalogue = [], matrix = new T.Matrix4();
  belt.updateWorldMatrix(true, true);
  for (const mesh of belt.children) {
    if (!mesh.isInstancedMesh) continue;
    visible(mesh);
    const geometry = mesh.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const sphere = geometry.boundingSphere;
    // Bound all rotations of an irregular rock about its fixed instance origin.
    const bound = sphere.radius + sphere.center.length();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      matrix.premultiply(mesh.matrixWorld);
      const p = vec().setFromMatrixPosition(matrix);
      catalogue.push({ p, radius: bound * matrix.getMaxScaleOnAxis() });
    }
  }
  assert.ok(catalogue.length > 0);
  return catalogue;
}

function projectedEdge(mesh, camera) {
  visible(mesh);
  mesh.updateWorldMatrix(true, false);
  const points = mesh.geometry.attributes.position;
  const v = vec();
  const bounds = new T.Box3();
  for (let i = 0; i < points.count; i++) {
    v.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld).project(camera);
    assert.ok(Math.abs(v.z) < 1, mesh.name + ' crosses a clipping plane');
    bounds.expandByPoint(v);
  }
  const { min, max } = bounds;
  assert.ok(max.x > min.x && max.y > min.y, mesh.name + ' has no visible extent');
  return Math.max(-min.x, -min.y, max.x, max.y);
}

for (const lean of [true, false]) {
  const mode = lean ? 'Reduced' : 'Full';
  test(mode + ' scene frames the rings, Earth and Moon and clears the asteroid belt', async t => {
    const { solar, frame, get } = await fixture(t, lean);
    const peak = key => SOLAR_WAYPOINTS.find(w => w.key === key).uPeak;
    const project = vec(), previous = vec(), line = new T.Line3();
    const belt = get('Asteroid belt');
    frame(solar, peak('belt'), displays[0]);
    const catalogue = rocks(belt);

    for (const size of displays) {
      for (const [key, name] of [
        ['uranus', 'Uranus rings'], ['saturn', 'Saturn rings'],
        ['earth', 'Approach Earth'], ['earth', 'Approach Moon']
      ]) {
        const view = frame(solar, peak(key), size);
        const edge = projectedEdge(get(name), view);
        assert.ok(edge < 1, size + ' ' + name + ' edge ' + edge);
      }

      const camera = frame(solar, peak('belt'), size);
      visible(belt);
      let count = 0;
      for (const { p } of catalogue) {
        const v = project.copy(p).project(camera);
        if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 1) count++;
      }
      assert.ok(count > catalogue.length * .1, size + ' only ' + count + ' asteroid centres in view');

      // Inspect every chord between consecutive samples, 32 ms apart in the film.
      let clearance = Infinity, nearBound = 0;
      for (let i = 0; i <= 65; i++) {
        const c = frame(solar, .59 + .002 * i, size);
        const halfHeight = Math.tan(c.fov * Math.PI / 360);
        nearBound = Math.max(nearBound, c.near * Math.hypot(1, halfHeight, halfHeight * c.aspect));
        if (i > 0) {
          line.set(previous, c.position);
          for (const { p, radius } of catalogue) {
            const distance = line.closestPointToPoint(p, true, project).distanceTo(p);
            clearance = Math.min(clearance, distance - radius);
          }
        }
        previous.copy(c.position);
      }
      assert.ok(clearance > nearBound, size + ' clearance ' + clearance);
    }
  });
}

test('The solar camera arrives in the Europe frame without a jump in pose or speed', async t => {
  const { solar, frame, get } = await fixture(t, true);
  const gaia = await createEarthGaiaScene({ lean: true, load });
  t.after(() => gaia.dispose());
  const earth = get('Approach Earth');
  const radius = earth.getWorldScale(vec()).x;
  assert.ok(radius > 0);
  assert.ok(earth.getWorldPosition(vec()).distanceTo(EARTH_DOT_POS) < 1e-8);
  for (const size of displays) {
    // Compare world motion per second in Earth radii. Use both basis vectors to include roll.
    function sample(scene, seconds) {
      const approach = scene === solar;
      const camera = frame(scene, approach ? 1 + seconds / 16 : seconds / 26, size);
      const p = camera.position.clone();
      const q = camera.quaternion.clone();
      if (approach) {
        p.sub(EARTH_DOT_POS).divideScalar(radius).applyQuaternion(gaia.frame);
        q.premultiply(gaia.frame);
      }
      const view = vec().set(0, 0, -1).applyQuaternion(q);
      const up = vec().set(0, 1, 0).applyQuaternion(q);
      return [...p, ...view, ...up, camera.fov];
    }

    // Use three samples on each side so the derivatives stay inside their own shot.
    function edge(scene, h) {
      const a = sample(scene, 0), b = sample(scene, h), c = sample(scene, 2 * h);
      return { pose: a, speed: a.map((v, i) => (4 * (b[i] - v) - (c[i] - v)) / (2 * h)) };
    }
    const before = edge(solar, -.0001), after = edge(gaia, .0001);
    for (const key of ['pose', 'speed']) {
      const diffs = before[key].map((v, i) => Math.abs(v - after[key][i]));
      const tolerance = key === 'pose' ? 1e-7 : 1e-4;
      assert.ok(Math.max(...diffs) < tolerance, size + ' ' + key + ' errors ' + diffs);
    }
  }
});
