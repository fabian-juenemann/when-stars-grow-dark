// Run node --test scripts/test-outward.mjs. No renderer or network required.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';

const aliases = registerHooks({
  resolve(id, context, next) {
    if (!id.startsWith('/saltkit/')) return next(id, context);
    return { url:new URL('../../salt-engine/' + id.slice(9), import.meta.url).href, shortCircuit:true };
  }
});
const previousWindow = globalThis.window;
globalThis.window ??= {};
const { SUN_POS:sun, EARTH_DOT_POS:earth, SATURN_POS, URANUS_POS, auToRadius, radiusToAu }
  = await import('../src/scene-solar.js');
const { makeSolarMap } = await import('../src/solar-passage.js');
const { makeOutward, GAIA_EXIT, marsEntry } = await import('../src/outward.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { OUTWARD_START } = await import('../src/solar-clock.js');
aliases.deregister();
if (previousWindow === undefined) delete globalThis.window;

const map = makeSolarMap({ sun, earth, auToRadius });
const route = makeOutward({ sun, earth, ...map, auToRadius, radiusToAu });
const { positions, frames, scale } = route;
const camera = new T.PerspectiveCamera(), angles = new T.Euler();
const rad = Math.PI / 180;
const row = new Float64Array(8);
const displays = [16/9, 4/3, 390/844, 9/21];
// Body, score time, equatorial radius and clearance in planet radii.
// test-solar-light checks the actual moon positions along the whole track.
const passes = [
  ['mars',2.5125,.692,3], ['jupiter',8.7,14.57,2.65], ['saturn',13.9125,12.28,5.25],
  ['uranus',18.9,5.21,4.2], ['neptune',23.7375,5.05,2.58]
];
function sample(seconds, aspect = 16/9, step = .0045) {
  route.sample(seconds / 30, row, step, aspect);
  camera.position.fromArray(row);
  camera.quaternion.setFromEuler(angles.set(row[5],row[4],row[7],'YXZ'));
  camera.fov = fitVerticalFov(row[6], aspect);
  camera.aspect = aspect;
  camera.near = .01;
  camera.far = 15000;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera.position;
}

test('Exact antisolar departure, random seeks, device rotation and final solar alignment', () => {
  const start = new T.Vector3(-1.6,0,10.5).multiplyScalar(1.3).applyQuaternion(frames.earth).add(earth);
  const rotation = new T.Euler(GAIA_EXIT.pitch * rad, GAIA_EXIT.yaw * rad, 0, 'YXZ');
  start.addScaledVector(new T.Vector3(GAIA_EXIT.side,0,GAIA_EXIT.depth).applyEuler(rotation),1.3);
  assert.ok(sample(0).distanceTo(start) < 1e-9);
  const target = positions.mars.clone().sub(start);
  assert.ok(camera.getWorldDirection(new T.Vector3()).angleTo(target) < 3.3 * rad);
  assert.ok(marsEntry().position.distanceTo(positions.mars) < 1e-10);
  assert.ok(marsEntry().frame.angleTo(frames.mars) < 1e-7);
  for (const [body] of passes) {
    assert.ok(positions[body].distanceTo(map.positions[body]) > 1);
    assert.ok(Math.abs(positions[body].distanceTo(sun) - map.positions[body].distanceTo(sun)) < 1e-8);
  }
  for (const t of [0,2.5125,4.9125,8.7,13.9125,18.9,23.7375,30]) {
    sample(t);
    const saved = row.slice();
    sample(30 - t);
    sample(t, 9/21);
    assert.deepEqual(row, saved);
  }
  assert.ok(Math.abs(radiusToAu(camera.position.distanceTo(sun) / scale) - 128) < 1e-7);
  const centre = sun.clone().project(camera);
  assert.ok(Math.hypot(centre.x, centre.y) < 1e-7 && centre.z < 1);
});

test('The Story camera passes Gaia, keeps the sky aligned and reveals Mars at 30 Hz', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok:false }));
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({ scene:new T.Group() }));
  const chapter = await createEarthGaiaScene({ lean:true, load:async () => new T.Texture() });
  t.after(() => chapter.dispose());
  const inverse = chapter.frame.clone().invert();
  const end = (OUTWARD_START - 44) / 26;
  // The narrated slot lasts 30.039 s over 6.4 units of film time.
  const pace = 26 * 30.039 / 6.4;
  for (const aspect of displays) {
    const eye = new T.PerspectiveCamera(52, aspect);
    let sky, previous;
    const lens = { uniforms:{ knee:{ value:0 } } };
    const ctx = { camera:eye, journey:'outward', lens, sky:{ set(v) { sky = v; } } };
    for (let i = 540; i >= 0; i--) {
      const dt = i / 30;
      chapter.update(end - dt / pace, 181.68 - dt, ctx);
      const turn = eye.quaternion.clone().premultiply(inverse);
      if (previous) assert.ok(turn.angleTo(previous) * 30 / rad < 12);
      assert.ok(eye.position.distanceTo(chapter.gaiaGroup.position) > .65);
      previous = turn;
    }
    const source = eye.position.clone().applyQuaternion(inverse).multiplyScalar(1.3).add(earth);
    sample(0, aspect);
    assert.ok(camera.position.distanceTo(source) < 1e-8);
    assert.ok(previous.angleTo(camera.quaternion) < 1e-6);
    assert.ok(Math.abs(camera.fov - fitVerticalFov(eye.fov, aspect)) < 1e-8);
    assert.equal(sky, .72);
    assert.equal(lens.uniforms.knee.value, .56);
    let last = 0, lastX;
    for (let i = 0; i <= 12; i++) {
      const distance = sample(i/30, aspect).distanceTo(positions.mars);
      const diameter = .692 / Math.sqrt(distance*distance - .692*.692)
        / (Math.tan(camera.fov * rad / 2) * Math.min(aspect,1));
      assert.ok(diameter > last);
      last = diameter;
      const centre = positions.mars.clone().project(camera);
      // The first few frames should move less than 2% of the width per frame.
      if (i) assert.ok(Math.abs(centre.x - lastX) < .04);
      lastX = centre.x;
      assert.ok(Math.max(Math.abs(centre.x), Math.abs(centre.y)) < .4 && centre.z < 1);
    }
    assert.ok(last > .05);
    chapter.update(end, 181.68, { camera:eye });
    assert.ok(eye.position.distanceTo(chapter.gaiaGroup.position) > 8);
  }
});

test('Every sample follows one straight course and clears the planets, rings and belt', t => {
  const previous = new T.Quaternion(), inverse = frames.belt.clone().invert();
  const local = new T.Vector3();
  const origin = sample(0).clone(), axis = sample(30).clone().sub(origin).normalize();
  let spin = 0, nearBelt = 0;
  for (const step of [0,.0045]) {
    let last = 0;
    for (let i = 0; i <= 1800; i++) {
      const eye = sample(i/60, 16/9, step);
      const distance = eye.distanceTo(sun);
      assert.ok(row.every(Number.isFinite) && distance > last);
      if (i) spin = Math.max(spin, previous.angleTo(camera.quaternion) * 60 / rad);
      previous.copy(camera.quaternion);
      last = distance;
      for (const [body,,radius,margin] of passes)
        assert.ok(eye.distanceTo(positions[body]) > radius * margin, body);
      assert.ok(local.copy(eye).sub(origin).cross(axis).length() < 1e-8);
      local.copy(eye).sub(route.beltOrigin).applyQuaternion(inverse);
      if (local.z > 59 && local.z < 153 && Math.abs(local.x) < 23) {
        nearBelt++;
        assert.ok(local.y > 8, 'Too close to the rocks');
      }
    }
  }
  assert.ok(nearBelt > 180);
  assert.ok(spin < 32);
  t.diagnostic('Peak angular speed ' + spin.toFixed(2) + ' degrees per second at 60 Hz');
});

test('The musical beats frame the illuminated planets and the centre of the belt', () => {
  const centre = new T.Vector3(), light = new T.Vector3(), offset = new T.Vector3();
  for (const aspect of displays) {
    for (const [body,seconds,radius] of passes) {
      const eye = sample(seconds,aspect), host = positions[body];
      centre.copy(host).project(camera);
      assert.ok(Math.max(Math.abs(centre.x),Math.abs(centre.y)) < .12 && centre.z < 1, body);
      light.subVectors(sun,host).normalize();
      const depth = offset.subVectors(eye,host).length();
      assert.ok((1 + light.dot(offset.normalize())) / 2 > .76, body);
      const diameter = radius / Math.sqrt(depth*depth-radius*radius)
        / (Math.tan(camera.fov * rad / 2) * Math.min(aspect,1));
      // Saturn's disc is smaller in the composition to leave room for its rings.
      assert.ok(diameter > (body === 'saturn' ? .20 : .25) && diameter < .9, body);
    }
    sample(4.9125,aspect);
    centre.copy(route.beltTarget).project(camera);
    assert.ok(Math.max(Math.abs(centre.x),Math.abs(centre.y)) < .15 && centre.z < 1);
  }
});

test('The complete outer edges of both tilted ring systems fit the picture', () => {
  for (const [body,pos,turn,radius] of [
    ['saturn',SATURN_POS,[.36,.24,-.28],12.28*2.36],
    ['uranus',URANUS_POS,[.22,.30,-1.707],5.21*2.04]
  ]) {
    // Match the root transform applied by bindSolarPassage.
    const v = pos.clone().sub(sun);
    const old = new T.Euler(-Math.atan2(v.y, Math.hypot(v.x,v.z)),Math.atan2(v.x,v.z),0,'YXZ');
    const basis = frames[body].clone().multiply(new T.Quaternion().setFromEuler(old).invert())
      .multiply(new T.Quaternion().setFromEuler(new T.Euler(...turn)));
    const centre = passes.find(([name]) => name === body)[1];
    const edge = new T.Vector3();
    for (const aspect of displays) for (const dt of [-.5,-.25,0,.25,.5]) {
      sample(centre+dt,aspect);
      for (let i = 0; i < 180; i++) {
        const a = i * 2 * rad;
        edge.set(Math.cos(a)*radius,0,Math.sin(a)*radius);
        edge.applyQuaternion(basis).add(positions[body]).project(camera);
        assert.ok(Math.max(Math.abs(edge.x),Math.abs(edge.y)) < .97 && edge.z < 1, body);
      }
    }
  }
});

test('Neptune stays in view through one steady turn towards the Sun', () => {
  const centre = new T.Vector3();
  for (const aspect of displays) for (const step of [0,.0045]) {
    let yaw = 0, distance = 0;
    for (let frame = 0; frame <= 390; frame++) {
      const t = 23.5 + frame/60;
      sample(t, aspect, step);
      centre.copy(positions.neptune).project(camera);
      assert.ok(row[4] > yaw && Math.abs(centre.x) < .12 && centre.z < 1);
      yaw = row[4];
      const d = camera.position.distanceTo(positions.neptune);
      if (t > 25.55) assert.ok(d > distance);
      distance = d;
    }
    assert.ok(centre.x > 0);
    assert.ok(Math.abs(sun.clone().project(camera).x) < 1e-8);
  }
});
