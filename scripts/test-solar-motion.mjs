// Run node --test scripts/test-solar-motion.mjs without a renderer or network.
// Diagnostic times are seconds from the first line of the Solar System narration.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { solarElapsed, solarProgress, SOLAR_RATE, SOLAR_SECONDS } from '../src/solar-clock.js';

const aliases = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
const previousWindow = globalThis.window;
globalThis.window ??= {};
const { createSolarScene } = await import('../src/scene-solar.js');
aliases.deregister();
if (previousWindow === undefined) delete globalThis.window;

const displays = [[393, 852], [844, 390], [320, 568], [768, 1024], [1280, 720]];
const first = solarElapsed(28), last = solarElapsed(44);
const vec = () => new T.Vector3();
const degrees = 180 / Math.PI;

function chapterTime(seconds) {
  if (seconds < 0) return 29.5 + seconds;
  if (seconds > SOLAR_SECONDS) return 42.2 + seconds - SOLAR_SECONDS;
  return 29.5 + seconds * SOLAR_RATE;
}

function peak() {
  let value = 0, at = 0, name = '';
  return {
    add(speed, seconds, label = '') {
      if (speed > value) { value = speed; at = seconds; name = label; }
    },
    get value() { return value; },
    toString() { return value.toFixed(3) + ' at ' + at.toFixed(3) + 's' + (name ? ' ' + name : ''); }
  };
}

// Follow the centre and the four silhouette extrema of the six named planets.
// Model each as a sphere. Omit a point outside the frame and a disc
// smaller than 8% of the short side. Rates are in short sides per second.
function subjects(solar) {
  const bodies = [];
  solar.scene.traverse(mesh => {
    const name = mesh.material?.name;
    if (!/^(Neptune|Uranus|Saturn|Jupiter|Mars) atmosphere$|^Approach Earth$/.test(name)) return;
    const points = Array.from({ length: 5 }, () => ({ valid: false }));
    bodies.push({ name: name.replace(' atmosphere', ''), mesh, points, radius: mesh.getWorldScale(vec()).x });
  });
  assert.equal(bodies.length, 6);
  return bodies;
}

function observe(camera, bodies, w, h, seconds, dt, centre, limb, samplePoint) {
  const half = Math.min(w, h) / 2;
  const focal = h / (2 * Math.tan(camera.fov / degrees / 2));
  for (const { name, mesh, points, radius: r } of bodies) {
    const { x, y, z } = mesh.getWorldPosition(samplePoint).applyMatrix4(camera.matrixWorldInverse);
    const d = z * z - r * r;
    let visible = -z > r && -z - r < camera.far;
    for (let node = mesh; visible && node; node = node.parent) visible = node.visible;
    if (!visible) { for (const p of points) p.valid = false; continue; }

    // Tangents to the sphere give the extrema along each screen axis.
    const rx = focal * r * Math.sqrt(x * x + d) / d;
    const ry = focal * r * Math.sqrt(y * y + d) / d;
    if (Math.min(rx, ry) < .08 * half) { for (const p of points) p.valid = false; continue; }
    const cx = -focal * x * z / d, cy = -focal * y * z / d;
    for (let j = 0; j < points.length; j++) {
      const px = cx + (j === 1 ? -rx : j === 2 ? rx : 0);
      const py = cy + (j === 3 ? -ry : j === 4 ? ry : 0);
      const p = points[j];
      if (Math.abs(px) > w / 2 || Math.abs(py) > h / 2) { p.valid = false; continue; }
      if (p.valid) {
        const rate = Math.hypot(px - p.x, py - p.y) / (2 * half * dt);
        (j ? limb : centre).add(rate, seconds, name);
      }
      p.valid = true; p.x = px; p.y = py;
    }
  }
}

test('The solar camera stays below 17 degrees per second on the narration clock', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  t.mock.method(GLTFLoader.prototype, 'load', () => {});
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({ scene: new T.Group() }));
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const solar = await createSolarScene({ lean: true, load: async () => new T.Texture() });
  t.after(() => solar.dispose());
  const camera = new T.PerspectiveCamera();
  const context = { camera, journey: 'homeward', paused: true, dimensions: new T.Vector2() };
  const lastRotation = new T.Quaternion(), delta = new T.Quaternion();
  const omega = vec(), previous = vec(), point = vec();
  for (const [seconds, u] of [[first, 0], [last, 1]]) {
    assert.ok(Math.abs(solarProgress(seconds) - u) < 1e-10);
    assert.ok(Math.abs(solarProgress(seconds, true) - 1 / 31) < 1e-10);
  }

  function sample(w, h, hz) {
    const count = Math.round((last - first) * hz), dt = (last - first) / count;
    const spin = peak(), acceleration = peak(), field = peak(), zoom = peak();
    const centre = peak(), limb = peak(), bodies = hz === 60 ? subjects(solar) : [];
    let lastField = 0, lastFocal = 0, lastU = -1, lastFieldRate = 0;
    const fieldAcceleration = peak();
    camera.aspect = w / h;
    context.dimensions.set(w, h);

    for (let i = 0; i <= count; i++) {
      const seconds = first + i * dt, u = solarProgress(seconds);
      assert.ok(u > lastU && Number.isFinite(u), 'Non-monotone solar clock at ' + seconds);
      solar.update(u, chapterTime(seconds), context);
      const fov = camera.fov = fitVerticalFov(camera.fov, camera.aspect);
      const focal = 1 / Math.tan(fov / degrees / 2);
      assert.ok(focal > 0 && Number.isFinite(focal));
      if (i) {
        // World angular velocity includes roll. Differencing vectors also
        // catches changes of axis when the scalar speed stays constant.
        delta.copy(lastRotation).invert().premultiply(camera.quaternion);
        const s = omega.set(delta.x, delta.y, delta.z).length();
        const speed = 2 * Math.atan2(s, Math.abs(delta.w)) * degrees / dt;
        assert.ok(Number.isFinite(speed));
        omega.multiplyScalar((delta.w < 0 ? -1 : 1) * speed / (s || 1));
        spin.add(speed, seconds);
        if (i > 1) acceleration.add(omega.distanceTo(previous) / dt, seconds);
        previous.copy(omega);
        const fieldRate = (fov - lastField) / dt;
        field.add(Math.abs(fieldRate), seconds);
        if (i > 1) fieldAcceleration.add(Math.abs(fieldRate - lastFieldRate) / dt, seconds);
        lastFieldRate = fieldRate;
        zoom.add(.5 * Math.hypot(w, h) * Math.abs(focal / lastFocal - 1), seconds);
      }
      lastRotation.copy(camera.quaternion);
      lastU = u; lastField = fov; lastFocal = focal;
      if (hz === 60) {
        camera.updateMatrixWorld(true);
        observe(camera, bodies, w, h, seconds, dt, centre, limb, point);
      }
    }
    const label = w + 'x' + h + ' at ' + hz + ' Hz';
    t.diagnostic(label + ', spin deg/s ' + spin + ', angular acceleration deg/s^2 ' + acceleration);
    assert.ok(spin.value > 0 && spin.value < 17, label + ' peak rotation ' + spin);
    if (hz === 60) {
      assert.ok(centre.value > 0 && limb.value > 0);
      t.diagnostic(label + ', field deg/s ' + field + ', field deg/s^2 ' + fieldAcceleration +
        ', zoom px/frame ' + zoom +
        ', centre and limb in short sides/s ' + centre + ', ' + limb);
    }
  }

  for (const [w, h] of displays) sample(w, h, 60);
  sample(1280, 720, 240);
});
