// Run with node --test scripts/test-solar-passage.mjs without a GPU or network.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SUN_POS } from '../src/solar-light.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createSolarScene, SOLAR_WAYPOINTS } = await import('../src/scene-solar.js');
const { fitVerticalFov } = await import('/saltkit/engine/viewport.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

test('the solar passage looks ahead, glances across daylit limbs and keeps its cues on seek', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  t.mock.method(GLTFLoader.prototype, 'load', () => {});
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({
    scene: new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()))
  }));
  const solar = await createSolarScene({ lean: true, load: async () => new T.Texture() });
  t.after(() => solar.dispose());
  const camera = new T.PerspectiveCamera();
  const previousEye = new T.Vector3(), previousPose = new T.Quaternion();
  const heading = new T.Vector3(), motion = new T.Vector3(), target = new T.Vector3();
  function sample(u, paused = false) {
    const info = solar.update(u, 28 + 16 * u, { camera, paused });
    camera.fov = fitVerticalFov(camera.fov, camera.aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return info;
  }

  for (const aspect of [393 / 852, 16 / 9]) {
    camera.aspect = aspect;
    const rate = 60, steps = 16 * rate;
    for (let frame = 0; frame <= steps; frame++) {
      const u = frame / steps;
      sample(u);
      if (frame) {
        motion.subVectors(camera.position, previousEye);
        const turn = camera.quaternion.angleTo(previousPose) * rate;
        assert.ok(turn < Math.PI, 'pan at ' + u);
        assert.ok(camera.getWorldDirection(heading).dot(motion) > 0, 'forward motion at ' + u);
        if (u < .8) {
          assert.ok(camera.position.distanceTo(SUN_POS) < previousEye.distanceTo(SUN_POS), 'inbound at ' + u);
        }
      }
      previousEye.copy(camera.position);
      previousPose.copy(camera.quaternion);
    }

    for (const [index, { key, uPeak }] of SOLAR_WAYPOINTS.entries()) {
      const info = sample(uPeak);
      assert.equal(info.waypointIdx, index);
      const eye = camera.position.clone(), pose = camera.quaternion.clone();
      sample(.12);
      assert.equal(sample(uPeak, true).speedHintKmS, 0);
      assert.ok(camera.position.equals(eye));
      assert.ok(camera.quaternion.equals(pose));
      if (key === 'belt') continue;
      assert.ok(solar.getBodyWorldPos(key, target));
      const fromBody = eye.clone().sub(target).normalize();
      const toSun = SUN_POS.clone().sub(target).normalize();
      const lit = (1 + fromBody.dot(toSun)) / 2;
      assert.ok(lit > .5, key + ' illuminated fraction ' + lit);
      const centre = target.clone().project(camera);
      assert.ok(Math.abs(centre.x) < .35 && Math.abs(centre.y) < .2, key);
      if (key === 'earth') continue;
      // The near planet moves against the distant sky during each pass.
      sample(uPeak - .01, true);
      const before = target.clone().sub(camera.position).normalize();
      assert.ok(before.angleTo(fromBody.negate()) > .03, key + ' parallax');
    }
  }

  // The common rotation keeps heliocentric angles unchanged. The
  // distances below check the scale independently of the camera path.
  const snapshot = {
    mercury: 0.4428496537, venus: 0.7245822167, earth: 0.9839066386, mars: 1.6593750684,
    jupiter: 5.3846432221, saturn: 9.4157398496, uranus: 18.7252103767, neptune: 30.2786620884
  };
  const keys = Object.keys(snapshot);
  const local = key => solar.getBodyWorldPos(key).sub(camera.position)
    .applyQuaternion(camera.quaternion.clone().invert());
  const explore = new Map();
  solar.update(.45, 28, { camera, paused: true, free: true });
  for (const key of keys) explore.set(key, solar.getBodyWorldPos(key));
  sample(.34, true);
  const r = au => 36 + 115 * au ** .88;
  const scale = explore.get('earth').distanceTo(SUN_POS) / r(snapshot.earth);
  for (const key of keys) {
    const expected = scale * r(snapshot[key]);
    assert.ok(Math.abs(solar.getBodyWorldPos(key).distanceTo(SUN_POS) - expected) < .00001, key);
  }
  const direction = key => solar.getBodyWorldPos(key).sub(SUN_POS).normalize();
  for (const [outer, inner] of [['neptune', 'uranus'], ['uranus', 'saturn'], ['saturn', 'jupiter'],
      ['jupiter', 'mars'], ['mars', 'earth']]) {
    const a = direction(outer), b = direction(inner);
    assert.ok(a.angleTo(b) > .2 && a.cross(b).y < 0, outer + ' to ' + inner);
  }
  for (const { key, uPeak } of SOLAR_WAYPOINTS) {
    sample(uPeak, true);
    const image = key === 'belt' ? null : local(key);
    solar.enterExplore(camera);
    solar.update(.45, 28, { camera, paused: true, free: true });
    if (image) assert.ok(image.distanceTo(local(key)) < 1e-8, key);
    for (const name of keys) assert.ok(solar.getBodyWorldPos(name).equals(explore.get(name)), name);
  }
  let previousDistance = Infinity;
  for (let frame = 730; frame <= 960; frame++) {
    const info = sample(frame / 960);
    assert.ok(info.distToEarthKm < previousDistance, 'approach at ' + frame);
    previousDistance = info.distToEarthKm;
  }
  assert.ok(Math.abs(previousDistance - 4800) < .00001);
  assert.ok(Math.abs(sample(1).speedHintKmS - 6.2) < 1e-9);
  assert.equal(sample(1, true).speedHintKmS, 0);
});
