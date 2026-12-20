// Run node --test scripts/test-mars-handoff.mjs. No GPU or network required.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Giant } from '../../salt-engine/engine/giant.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';

const aliases = registerHooks({
  resolve(id, context, next) {
    if (!id.startsWith('/saltkit/')) return next(id, context);
    return { url:new URL('../../salt-engine/' + id.slice(9), import.meta.url).href, shortCircuit:true };
  }
});
const previousWindow = globalThis.window;
globalThis.window ??= {};
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { EARTH_DOT_POS:earth, SUN_POS:sun, MARS_POS, auToRadius, radiusToAu } = await import('../src/scene-solar.js');
const { bindSolarPassage, makeSolarMap } = await import('../src/solar-passage.js');
const { makeSolarLight } = await import('../src/solar-light.js');
const { equatorKm } = await import('../src/solar-moons.js');
const { KM_PER_AU } = await import('../src/config.js');
const { makeOutward, marsEntry } = await import('../src/outward.js');
const { OUTWARD_START, OUTWARD_SECONDS } = await import('../src/solar-clock.js');
aliases.deregister();
if (previousWindow === undefined) delete globalThis.window;

test('The Mars disc, lighting and Galactic sightline persist as Gaia leaves the frame', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok:false }));
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({ scene:new T.Group() }));
  const chapter = await createEarthGaiaScene({ lean:true, load:async () => new T.Texture() });
  const map = makeSolarMap({ sun, earth, auToRadius, radiusToAu });
  const route = makeOutward({ sun, earth, ...map, auToRadius, radiusToAu });
  const entry = marsEntry();
  assert.ok(route.positions.mars.distanceTo(entry.position) < 1e-10);
  const texture = new T.Texture();
  const model = new Giant({ map:texture, flatten:.9935, haze:0xaecaf0, lean:true });
  model.root.position.copy(MARS_POS);
  model.root.rotation.set(.46, 1.05, -.34);
  model.root.scale.setScalar(entry.radius);
  model.solarLight = makeSolarLight(model);
  const au = radiusToAu(entry.position.distanceTo(sun) / map.scale);
  model.storyLight = { distance:au * KM_PER_AU / equatorKm.mars, radius:695700 / equatorKm.mars };
  const binding = bindSolarPassage({
    positions:{ mars:entry.position }, frames:{ mars:entry.frame, belt:new T.Quaternion() }
  }, sun, { mars:model }, new T.Group());
  t.after(() => { chapter.dispose(); model.dispose(); texture.dispose(); });
  const inverse = chapter.frame.clone().invert();
  const end = (OUTWARD_START - 44) / 26;
  const pace = 26 * 30.039 / 6.4;
  const row = new Float64Array(8);
  const actor = chapter.departureMars;
  let borrowed = 0, released = 0;
  for (const resource of [texture, model.shell.material, model.shell.geometry]) {
    resource.addEventListener('dispose', () => borrowed++);
  }
  assert.equal(OUTWARD_SECONDS, 30);
  for (const aspect of [2.3, 16/9, 4/3, 1, 390/844, 9/21]) {
    const eye = new T.PerspectiveCamera(52, aspect);
    const lens = { uniforms:{ knee:{ value:0 } } };
    let gain, overlap = 0, previous = null;
    const ctx = { camera:eye, journey:'outward', departureMars:model, lens, sky:{ set(v) { gain = v; } } };
    const sourceEye = model.uniforms.eye.value.clone();
    for (let i = 810; i >= 0; i--) {
      const dt = i / 30;
      chapter.update(end - dt / pace, 181.68 - dt, ctx);
      eye.fov = fitVerticalFov(eye.fov, aspect);
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld(true);
      if (dt <= 18) assert(actor.visible);
      const gaia = chapter.gaiaGroup.position.clone().sub(eye.position);
      const mars = actor.position.clone().sub(eye.position);
      const a = actor.position.clone().project(eye);
      const b = chapter.gaiaGroup.position.clone().project(eye);
      if (previous) assert(previous.angleTo(eye.quaternion) * 30 < .21);
      previous = eye.quaternion.clone();
      // The conservative spacecraft bound includes the tilted shield.
      assert(gaia.angleTo(mars) > Math.asin(.314 / gaia.length()) + Math.asin(actor.scale.x / mars.length()));
      if (Math.abs(b.x) < 1 && Math.abs(a.x) < .93 && Math.abs(a.y) < .93 && a.z < 1) overlap++;
      if (dt < 1) {
        assert(Math.abs(a.x) < .22 && Math.abs(a.y) < .02 && a.z < 1);
        assert(chapter.bodies[1].c.clone().applyMatrix4(eye.matrixWorldInverse).z > 0);
      }
    }
    assert(overlap > 30 * 6);
    assert(model.uniforms.eye.value.equals(sourceEye));
    assert.equal(gain, .72);
    assert.equal(lens.uniforms.knee.value, .56);
    assert.equal(lens.exposure, 1.02);
    assert.equal(lens.sharpness, .24);
    const shell = actor.children[0];
    assert.equal(shell.geometry, model.shell.geometry);
    assert.equal(shell.material.uniforms.globe.value, texture);
    assert.notEqual(shell.material.uniforms.eye, model.uniforms.eye);
    const projected = actor.position.clone().project(eye);
    const nearDiameter = actor.scale.x / eye.position.distanceTo(actor.position);
    route.sample(0, row, 0, aspect);
    const incoming = new T.PerspectiveCamera(fitVerticalFov(row[6], aspect), aspect, .01, 4800);
    incoming.position.fromArray(row);
    incoming.quaternion.setFromEuler(new T.Euler(row[5], row[4], row[7], 'YXZ'));
    incoming.updateMatrixWorld(true);
    assert(eye.position.clone().applyQuaternion(inverse).multiplyScalar(1.3).add(earth)
      .distanceTo(incoming.position) < 1e-9);
    assert(eye.quaternion.clone().premultiply(inverse).angleTo(incoming.quaternion) < 1e-6);
    const far = entry.position.clone().project(incoming);
    assert(Math.hypot(projected.x - far.x, projected.y - far.y) < 1e-9);
    assert(Math.abs(nearDiameter - entry.radius / incoming.position.distanceTo(entry.position)) < 1e-10);
    binding.setFilm(true);
    model.solarLight.begin(model.storyLight);
    model.sample(181.68 * .15, incoming.position, model.solarLight.direction);
    assert(actor.quaternion.clone().premultiply(inverse).angleTo(model.root.quaternion) < 1e-6);
    const u = shell.material.uniforms;
    assert(u.eye.value.distanceTo(model.uniforms.eye.value) < 1e-8);
    assert(u.sun.value.distanceTo(model.uniforms.sun.value) < 1e-10);
    assert(u.uLocalSun.value.clone().sub(model.uniforms.uLocalSun.value).length() < 1e-8);
    assert.equal(u.drift.value, model.uniforms.drift.value);
    chapter.update(end, 181.68, { camera:eye, departureMars:model });
    assert.equal(actor.visible, false);
    chapter.update(end, 181.68, { ...ctx, free:true });
    assert.equal(actor.visible, false);
  }
  actor.children[0].material.addEventListener('dispose', () => released++);
  chapter.dispose();
  assert.equal(released, 1);
  assert.equal(borrowed, 0);
});
