// Run with node --test scripts/test-solar-light.mjs without a GPU or network.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OUTWARD_PEAKS, OUTWARD_SECONDS } from '../src/solar-clock.js';
import { storyOrbit } from '../src/solar-moons.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { EARTH_DOT_POS, SUN_POS, SUN_RADIUS, sunlightFraction, makeSolarLight } from '../src/solar-light.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createSolarScene, SOLAR_WAYPOINTS } = await import('../src/scene-solar.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { buildScaleGiantsStage } = await import('../src/stage-scale-giants.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const vec = (x, y, z) => new T.Vector3(x, y, z);
function close(a, b, tol = 1e-9) {
  assert.ok(a.distanceTo(b) < tol, a.toArray() + ' vs ' + b.toArray());
}

async function setup(t, lean = true, load = async () => new T.Texture()) {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  t.mock.method(GLTFLoader.prototype, 'load', () => {});
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({
    scene: new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()))
  }));
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const solar = await createSolarScene({ lean, load });
  t.after(() => solar.dispose());
  const camera = new T.PerspectiveCamera(50, 16 / 9, .001, 5600);
  const dimensions = new T.Vector2(1920, 1080);
  function frame(scene, u, time, free = false, paused = false) {
    const ctx = { camera, dimensions, free, paused };
    scene.update(u, time, ctx);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.before(u, time, ctx);
    scene.scene.updateMatrixWorld(true);
  }
  return { solar, load, camera, frame, get: name => solar.scene.getObjectByName(name) };
}

test('Story scales each moon and its shadow together, then restores Explore', async t => {
  const { solar, camera, get, frame } = await setup(t);
  const phobos = get('Phobos'), europa = get('Europa');
  const model = phobos.geometry, pick = solar.getBodyMeta('phobos').worldR;
  const ctx = { camera, paused: true, journey: 'outward' };
  const at = (seconds, wall = seconds) => solar.update(seconds / OUTWARD_SECONDS, wall, ctx);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' versus ' + b);
  const check = (name, host, radius, orbit) => {
    const m = get(name);
    near(m.scale.x * host, radius);
    near(m.position.length() * host, orbit);
    const u = m.material.uniforms, s = u.uLocalSun.value;
    near(s.w * host, 695700);
    close(u.uSun.value, u.uSunPos.value.clone().sub(m.getWorldPosition(vec())).normalize());
  };
  ctx.journey = 'homeward';
  solar.update(.5, 7, ctx);
  assert.equal(phobos.parent.parent.visible, false);
  assert.equal(europa.parent.parent.visible, false);
  ctx.journey = 'outward';
  at(OUTWARD_PEAKS[0]);
  check('Phobos', 3396.19, 13, 9375);
  check('Deimos', 3396.19, 7.8, 23457);
  near(phobos.scale.y * 3396.19, 9.1);
  near(phobos.scale.z * 3396.19, 11.4);
  at(OUTWARD_PEAKS[2]);
  check('Io', 71492, 1821.49, 421800);
  const pose = europa.position.clone();
  const host = europa.parent.parent;
  const u = host.children.find(c => c.material?.name === 'Jupiter atmosphere').material.uniforms;
  // No Galilean moon lies between the Sun and Jupiter at the new cue.
  assert.equal(u.uCasterCount.value, 0);
  const s = u.uLocalSun.value;
  near(s.w / vec().copy(s).length(), 695700 / (5.35892468 * 149597870.7));
  // Move an isolated copy of Europa to a conjunction to retain the
  // geometric umbra test without staging an eclipse in the film.
  const fixture = { flatten: u.flatten, sun: { value: vec() } };
  const light = makeSolarLight({ root: host, uniforms: fixture });
  light.begin({ distance: vec().copy(s).length(), radius: s.w });
  const a0 = .72 - 11.6 * storyOrbit({ id: 'europa', parentKey: 'jupiter' }).speed;
  const aligned = vec(Math.cos(a0), 0, Math.sin(a0)).setLength(pose.length());
  light.addMoon({ id: 'europa', plane: europa.parent, mesh: { position: aligned },
    r: europa.scale.x, mat: { uniforms: light.moonUniforms(false) } });
  assert.equal(fixture.uCasterCount.value, 1);
  const caster = fixture.uCasters.value[0];
  near(caster.w * 71492, 1560.8);
  close(vec().copy(caster), aligned.clone().applyQuaternion(europa.parent.quaternion));
  const source = vec().copy(s), centre = vec().copy(caster);
  const polar = vec(1, 1 / u.flatten.value, 1);
  const ray = source.clone().sub(centre).normalize();
  const axis = ray.clone().multiply(polar), q = centre.clone().multiply(polar);
  const b = axis.dot(q), a = axis.lengthSq();
  const depth = (b - Math.sqrt(b * b - a * (q.lengthSq() - 1))) / a;
  const point = centre.clone().addScaledVector(ray, -depth);
  near(sunlightFraction(source.sub(point), s.w, centre.sub(point), caster.w), 0);
  assert.ok(point.y < -.5);
  at(OUTWARD_PEAKS[3]);
  check('Titan', 60268, 2574.76, 1221900);
  at(OUTWARD_PEAKS[4]);
  check('Ariel', 25559, 578.9, 190929);
  at(OUTWARD_PEAKS[5]);
  check('Triton', 24764, 1352.6, 354800);
  at(OUTWARD_PEAKS[2], 730);
  close(pose, europa.position);
  solar.enterExplore(camera);
  assert.equal(model, phobos.geometry);
  near(solar.getBodyMeta('phobos').worldR, pick);
  frame(solar, .2, 731, true);
  near(phobos.position.length(), 1.56);
  close(phobos.material.uniforms.uSunPos.value, SUN_POS);
});

test('The straight passage frames separate sunlit satellites and keeps their true scales', async t => {
  const { solar, camera, get } = await setup(t);
  const ctx = { camera, paused: true, journey: 'outward' };
  const sets = [
    [0, 'mars', ['Phobos', 'Deimos']],
    [2, 'jupiter', ['Io', 'Europa', 'Ganymede', 'Callisto']],
    [3, 'saturn', ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Titan', 'Iapetus']],
    [4, 'uranus', ['Miranda', 'Ariel', 'Umbriel', 'Titania', 'Oberon']],
    [5, 'neptune', ['Triton']]
  ];
  const plane = get('Triton').parent, original = plane.quaternion.clone();
  const pole = vec(0, 1, 0), inclination = pole.clone().applyQuaternion(original).y;
  const angles = ['io', 'europa', 'ganymede'].map(id =>
    storyOrbit({ id, parentKey: 'jupiter' }).phase);
  assert.ok(Math.abs(angles[0] - 3 * angles[1] + 2 * angles[2] - Math.PI) < 1e-12);
  const counts = [];
  for (const aspect of [16 / 9, 9 / 21]) {
    const wide = aspect > 1;
    let visible = 0;
    for (const [k, key, names] of sets) {
      const seconds = OUTWARD_PEAKS[k];
      camera.aspect = aspect;
      solar.update(seconds / OUTWARD_SECONDS, seconds, ctx);
      camera.fov = fitVerticalFov(camera.fov, aspect);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      const points = get('Moon light ' + key), host = points.parent;
      assert.ok(points.visible && host.visible && points.material.depthTest);
      assert.equal(points.material.depthWrite, false);
      if (key === 'jupiter') {
        // The independent weather test uses this sightline in planet axes.
        close(host.worldToLocal(camera.position.clone()).multiplyScalar(host.scale.x),
          vec(55.287981, -4.916714, 16.824536), .00001);
      }
      const { position, disc } = points.geometry.attributes;
      assert.equal(position.count, names.length);
      const previous = [];
      for (const [i, name] of names.entries()) {
        const moon = get(name), u = moon.material.uniforms;
        const p = moon.getWorldPosition(vec()), local = host.worldToLocal(p.clone());
        close(vec().fromBufferAttribute(position, i), local, .00001);
        const physical = storyOrbit({ id: name.toLowerCase(), parentKey: key });
        assert.ok(Math.abs(disc.getW(i) - physical.r) < 1e-8);
        assert.ok(Math.abs(local.length() - physical.orbitR) < 1e-8);
        assert.equal(points.material.uniforms.uLocalSun, u.uLocalSun);
        assert.equal(u.uSunVisibility.value, 1, name);
        const view = camera.position.clone().sub(p).normalize();
        assert.ok((1 + view.dot(u.uSun.value)) / 2 > .73, name);
        // Reject lines of sight through the host even when the centre
        // is on screen. Check ring crossings on both segments too.
        const limb = host.position.clone().sub(p).cross(view).length();
        assert.ok(limb > 1.1 * host.scale.x, name);
        if (u.uRingUV) {
          const uv = u.uRingUV.value;
          const eye = host.worldToLocal(camera.position.clone());
          for (const point of [eye, vec().copy(u.uLocalSun.value)]) {
            const ray = point.sub(local), fraction = -local.y / ray.y;
            if (!(fraction > 0 && fraction < 1)) continue;
            const r = local.clone().addScaledVector(ray, fraction).length();
            assert.ok(r * uv.x + uv.y > 1, name);
          }
        }
        const screen = p.project(camera);
        const inFrame = Math.max(Math.abs(screen.x), Math.abs(screen.y)) < .95 &&
          screen.z > -1 && screen.z < 1;
        if (wide) assert.ok(inFrame, name);
        if (!inFrame) continue;
        visible++;
        for (const q of previous) {
          assert.ok(Math.hypot((q.x - screen.x) * aspect, q.y - screen.y) > .035, name);
        }
        previous.push(screen);
      }
    }
    counts.push(visible);
  }
  assert.equal(counts[0], 19);
  assert.ok(counts[1] >= 18);
  assert.ok(Math.abs(pole.clone().applyQuaternion(plane.quaternion).y - inclination) < 1e-12);
  solar.enterExplore(camera);
  assert.ok(original.angleTo(plane.quaternion) < 1e-7);
  for (const [, key] of sets) assert.equal(get('Moon light ' + key).visible, false);
});

test('The outbound camera clears all moons and no moon crosses its host in the foreground', async t => {
  const { solar, camera } = await setup(t);
  const ctx = { camera, journey: 'outward', paused: true };
  const moons = [], target = vec(), eye = vec(), ray = vec();
  solar.scene.traverse(m => {
    if (m.isMesh && m.name !== 'Charon' && m.parent.name === m.name + ' orbit plane') moons.push(m);
  });
  assert.equal(moons.length, 19);
  const frames = OUTWARD_SECONDS * 60;
  for (let i = 0; i <= frames; i++) {
    solar.update(i / frames, i / 60, ctx);
    for (const moon of moons) {
      const host = moon.parent.parent;
      if (!host.visible) continue;
      moon.getWorldPosition(eye).sub(camera.position);
      const r = host.scale.x * Math.max(...moon.scale);
      assert.ok(eye.length() > camera.near + 4 * r, moon.name);
      target.subVectors(host.position, camera.position);
      const depth = target.dot(eye) / eye.lengthSq();
      if (depth <= 1) continue;
      ray.copy(target).addScaledVector(eye, -depth);
      assert.ok(ray.length() > host.scale.x + r * depth, moon.name + ' at ' + i / 60);
    }
  }
});

test('discs touch at the angular limits and only foreground objects can eclipse the Sun', () => {
  const sun = vec(0, 0, 100);
  const shade = (angle, distance, radius) =>
    sunlightFraction(sun, 10, vec(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(distance), radius);
  assert.equal(shade(Math.PI, 5, 1), 1);
  assert.equal(shade(0, 120, 1), 1);
  assert.equal(shade(0, 20, 1), .75);
  const alpha = Math.asin(.1), beta = Math.asin(.2);
  let prev = 0;
  for (let i = 0; i <= 512; i++) {
    const angle = i / 1024, light = shade(angle, 5, 1);
    if (angle < beta - alpha) assert.equal(light, 0);
    else if (angle > beta + alpha) assert.equal(light, 1);
    else assert.ok(light > 0 && light < 1);
    assert.ok(light >= prev);
    prev = light;
  }
});

for (const lean of [false, true]) {
  test('the same Sun lights both sides of the ring plane and tilted moon systems, lean ' + lean, async t => {
    const { solar, camera, frame, get } = await setup(t, lean);
    const moons = [];
    solar.scene.traverse(obj => {
      if (obj.isMesh && obj.parent.name === obj.name + ' orbit plane') moons.push(obj);
    });
    assert.equal(moons.length, 20);
    const rings = get('Saturn rings');
    const host = rings.parent;
    for (const sign of [-1, 1]) {
      host.rotateX(.25);
      camera.position.copy(host.position).add(vec(65, sign * 40, 0));
      camera.lookAt(host.position);
      frame(solar, .5, 12, true);
      for (const moon of moons) {
        const u = moon.material.uniforms, parent = moon.parent.parent;
        const centre = moon.getWorldPosition(vec());
        const s = parent.worldToLocal(SUN_POS.clone());
        close(vec().copy(u.uLocalSun.value), s);
        assert.ok(Math.abs(u.uLocalSun.value.w * parent.scale.x - SUN_RADIUS) < 1e-10);
        close(u.uSun.value, SUN_POS.clone().sub(centre).normalize());
        close(centre.sub(u.uPlanetPos.value).applyMatrix3(u.uToHost.value),
          moon.position.clone().applyQuaternion(moon.parent.quaternion));
        if (parent === host) {
          assert.equal(u.uProfile, rings.material.uniforms.uProfile);
          assert.equal(u.uLocalSun, rings.material.uniforms.uLocalSun);
        }
      }
      close(rings.material.uniforms.eye.value, host.worldToLocal(camera.position.clone()));
    }
    for (const { key, uPeak } of SOLAR_WAYPOINTS) {
      if (key === 'belt') continue;
      frame(solar, uPeak, 28 + 16 * uPeak);
      const p = vec();
      assert.ok(solar.getBodyWorldPos(key, p));
      const lit = .5 * (1 + camera.position.clone().sub(p).normalize().dot(SUN_POS.clone().sub(p).normalize()));
      const q = p.project(camera);
      assert.ok(lit > .5 && Math.abs(q.x) < .8 && Math.abs(q.y) < .8 && Math.abs(q.z) < 1, key);
    }
  });
}

// A uniform spiral on the entire sphere gives an independent estimate
// of projected irradiance. The normal weight includes the area change
// when mapping the sphere to an ellipsoid, up to a common scale factor.
function referenceDisc(mesh, count = 65536) {
  const u = mesh.material.uniforms;
  const sun = vec().copy(u.uLocalSun.value);
  const orbit = mesh.parent.quaternion;
  const centre = mesh.position.clone().applyQuaternion(orbit);
  const spin = orbit.clone().multiply(mesh.quaternion);
  const light = sun.clone().sub(centre).applyQuaternion(spin.clone().invert()).divide(mesh.scale).normalize();
  const polar = vec(1, 1 / u.flatten.value, 1);
  const normal = vec(), surface = vec(), source = vec(), host = vec();
  const turn = Math.PI * (3 - Math.sqrt(5));
  let sum = 0, area = 0;
  for (let i = 0; i < count; i++) {
    const y = (2 * i + 1) / count - 1;
    const r = Math.sqrt(1 - y * y);
    normal.set(r * Math.cos(i * turn), y, r * Math.sin(i * turn));
    const weight = light.dot(normal);
    if (weight <= 0) continue;
    surface.copy(normal).multiply(mesh.scale).applyQuaternion(spin).add(centre);
    source.subVectors(sun, surface).multiply(polar);
    host.copy(surface).multiply(polar).negate();
    sum += weight * sunlightFraction(source, u.uLocalSun.value.w, host, 1);
    area += weight;
  }
  return sum / area;
}

test('a shadow on one limb registers without changing the centre or the surface lighting', async t => {
  const { solar, camera, get } = await setup(t);
  const ctx = { free: true, camera };
  let time = 0;
  solar.update(.5, time, ctx);
  function observe(at, name) {
    while (time < at) {
      time = Math.min(time + .25, at);
      solar.update(.5, time, ctx);
    }
    const moon = get(name), u = moon.material.uniforms;
    const centre = u.uSunVisibility.value, direction = u.uSun.value.clone();
    const state = solar.getMoonLight(name.toLowerCase());
    const reference = referenceDisc(moon);
    assert.ok(Math.abs(state.visibility - reference) < .0005, name + ' at ' + at);
    assert.equal(state.centreVisibility, centre);
    assert.equal(u.uSunVisibility.value, centre);
    close(u.uSun.value, direction);
    assert.equal(state.secondsToLight, 0);
    return state;
  }
  assert.equal(solar.getMoonLight('moon').visibility, 1);
  assert.equal(solar.getMoonLight('moon').centreVisibility, 1);
  observe(47.75, 'Phobos');
  observe(78.25, 'Deimos');
  const first = observe(110.5, 'Io');
  assert.equal(first.centreVisibility, 0);
  assert.ok(first.visibility > 0 && first.visibility < .01);
  const io = observe(113, 'Io');
  assert.equal(io.centreVisibility, 1);
  assert.ok(io.visibility > .88 && io.visibility < .9);
  const middle = observe(134.5, 'Charon');
  assert.equal(middle.centreVisibility, 0);
  assert.ok(middle.visibility > .5 && middle.visibility < .53);
  const rim = observe(139.25, 'Charon');
  assert.equal(rim.centreVisibility, 1);
  assert.ok(rim.visibility > .84 && rim.visibility < .87);
  solar.setOrbitsPaused(true);
  camera.position.set(123, -42, -50);
  assert.equal(observe(139.5, 'Charon').visibility, rim.visibility);
  assert.ok(solar.showDaylight('charon') > 0);
  const clear = solar.getMoonLight('charon');
  assert.equal(clear.paused, true);
  assert.equal(clear.visibility, 1);
  assert.equal(clear.centreVisibility, 1);
  assert.equal(solar.showDaylight('charon'), 0);
});

test('a daylight jump advances the shared orbits once and preserves pause', async t => {
  const { solar, frame, get } = await setup(t);
  const io = get('Io'), titan = get('Titan'), iss = get('ISS');
  const angle = moon => Math.atan2(moon.position.z, moon.position.x);
  const offset = () => iss.position.clone().sub(EARTH_DOT_POS);
  const ctx = { free: true, camera: new T.PerspectiveCamera() };
  const sample = i => solar.update(.5, 30 + .25 * i, ctx);
  sample(0);
  const a = angle(titan), start = offset();
  const face = io.worldToLocal(io.parent.parent.getWorldPosition(vec())).normalize();
  assert.equal(solar.getMoonLight('neptune'), null);
  assert.equal(solar.showDaylight('missing'), 0);
  assert.equal(solar.showDaylight('moon'), 0);
  assert.equal(solar.showDaylight('io'), 0);
  sample(1);
  const speed = 4 * (angle(titan) - a), issSpeed = 4 * start.angleTo(offset());
  assert.ok(Math.abs(speed) > .001 && issSpeed > .01);
  for (let i = 2; i <= 148; i++) sample(i);
  // At 37 model seconds the line from the Sun through Io intersects Jupiter.
  // Compute the intersection separately from the list of potential blockers.
  const jupiter = io.parent.parent;
  const u = jupiter.children.find(o => o.material?.name === 'Jupiter atmosphere').material.uniforms;
  const polar = vec(1, 1 / u.flatten.value, 1);
  const localSun = jupiter.worldToLocal(SUN_POS.clone());
  const localIo = jupiter.worldToLocal(io.getWorldPosition(vec()));
  const ray = new T.Ray(localSun.clone().multiply(polar),
    localIo.clone().sub(localSun).multiply(polar).normalize());
  const point = ray.intersectSphere(new T.Sphere(vec(), 1), vec()).divide(polar);
  const blockers = u.uCasters.value.slice(0, u.uCasterCount.value);
  const caster = blockers.find(c => vec().copy(c).distanceTo(localIo) < 1e-10);
  assert.ok(caster);
  const visibility = p => sunlightFraction(localSun.clone().sub(p), u.uLocalSun.value.w,
    vec().copy(caster).sub(p), caster.w);
  assert.equal(visibility(point), 0);
  assert.equal(visibility(point.clone().applyAxisAngle(vec(0, 1, 0), .35)), 1);
  for (let i = 149; i <= 380; i++) sample(i);
  const state = solar.getMoonLight('io');
  assert.equal(state.parentName, 'Jupiter');
  assert.equal(state.visibility, 0);
  assert.equal(state.centreVisibility, 0);
  // Io's sunward limb first catches light at about 110.216 model
  // seconds. Its centre remains in shadow for over a second longer.
  assert.ok(Math.abs(state.secondsToLight - 15.216) < .025);
  const moonStart = io.position.clone(), twin = angle(titan), ship = offset();
  solar.setOrbitsPaused(true);
  frame(solar, .1, 142, true);
  close(io.position, moonStart);
  const step = solar.showDaylight('io');
  assert.ok(step > state.secondsToLight && step < 20);
  assert.equal(solar.getMoonLight('io').visibility, 1);
  assert.equal(solar.getMoonLight('io').paused, true);
  assert.ok(Math.abs(Math.sin(angle(titan) - twin - step * speed)) < 1e-10);
  assert.ok(Math.abs(ship.angleTo(offset()) - step * issSpeed) < 1e-10);
  close(io.worldToLocal(io.parent.parent.getWorldPosition(vec())).normalize(), face);
  const after = io.position.clone();
  assert.equal(solar.showDaylight('io'), 0);
  frame(solar, .9, 150, true);
  close(io.position, after);
  solar.setOrbitsPaused(false);
  frame(solar, .9, 152, true, true);
  close(io.position, after);
  frame(solar, .9, 152.2, true);
  assert.ok(io.position.distanceTo(after) > .01);
});

test('the Europe cut preserves the light, camera, Earth and lunar phase through to Gaia', async t => {
  const { solar, load, camera, frame, get } = await setup(t);
  const gaia = await createEarthGaiaScene({ lean: true, load });
  t.after(() => gaia.dispose());
  const byName = name => gaia.scene.getObjectByName(name);
  const moon = byName('Moon'), globe = gaia.scene.children.find(obj => obj.frame && obj.isMesh);
  const spin = byName('Gaia precession frame');
  const sun = byName('Solar key light').position.clone().normalize();
  const axis = byName('L2 1.5M km reference line').geometry.attributes.position;
  const orbit = byName('Gaia L2 Lissajous orbit').geometry.attributes.position;
  close(vec().fromBufferAttribute(axis, axis.count - 1).normalize(), sun.clone().negate(), 1e-6);
  for (let i = 0; i < orbit.count; i++) {
    const p = vec().fromBufferAttribute(orbit, i);
    assert.ok(p.dot(sun) < 0 && p.cross(sun).length() > 1);
  }
  assert.match(moon.material.fragmentShader, /lunarLight\.y \* max\(/);
  frame(solar, 1, 44);
  const earth = get('Approach Earth'), lunar = get('Approach Moon');
  const end = camera.position.clone().sub(EARTH_DOT_POS).divideScalar(earth.getWorldScale(vec()).x);
  const q = camera.quaternion.clone();
  for (let i = 0; i <= 80; i++) {
    frame(gaia, i / 80, 44 + 26 * i / 80);
    globe.onBeforeRender(null, null, camera);
    close(globe.material.uniforms.light.value.clone().transformDirection(globe.matrixWorld), sun);
    close(moon.material.sun, sun);
    close(vec(1, 0, 0).applyQuaternion(moon.quaternion), moon.position.clone().normalize().negate());
    assert.ok(Math.abs(vec(0, -1, 0).applyQuaternion(spin.quaternion).dot(sun) - Math.SQRT1_2) < 1e-10);
    if (i === 40) assert.ok(byName('Lunar orbit arc').visible);
    if (i !== 0) continue;
    assert.equal(byName('Lunar orbit arc').visible, false);
    assert.equal(gaia.gaiaGroup.visible, false);
    close(end.applyQuaternion(gaia.frame), camera.position);
    close(SUN_POS.clone().sub(EARTH_DOT_POS).normalize().applyQuaternion(gaia.frame), sun);
    const bearing = lunar.getWorldPosition(vec()).sub(EARTH_DOT_POS).normalize();
    close(bearing.applyQuaternion(gaia.frame), moon.position.clone().normalize());
    for (const [before, after] of [[q, camera], [earth.quaternion, globe], [lunar.quaternion, moon]]) {
      assert.ok(before.clone().premultiply(gaia.frame).angleTo(after.quaternion) < 1e-7);
    }
  }
});

test('the four film maps stay available until a replacement is ready or the scene closes', async t => {
  const requests = new Map(), releases = [], retained = [], releasedSources = [];
  const load = async (path, srgb, width, options) => {
    const tex = new T.Texture();
    const id = path.match(/\/(io|europa|ganymede|callisto)\.webp$/)?.[1];
    if (!id) return tex;
    if (!requests.has(id)) requests.set(id, []);
    requests.get(id).push(width);
    if (options?.retainSource) retained.push(id + width);
    if (width > 512 && id === 'europa') throw Error('missing detailed map');
    options?.onLease?.({
      releaseSource() { releasedSources.push(id + width); },
      release() { releases.push(id + width); }
    });
    tex.name = id + width;
    tex.image = { width: id === 'callisto' && width > 512 ? 256 : width };
    return tex;
  };
  const { solar, get } = await setup(t, false, load);
  assert.equal(requests.size, 4);
  for (const sizes of requests.values()) assert.deepEqual(sizes, [512]);
  for (const key of ['io', 'io', 'europa', 'callisto']) solar.getBodyView(key);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requests.get('io'), [512, 2048]);
  assert.deepEqual(requests.get('europa'), [512, 2048]);
  assert.equal(get('Io').material.uniforms.uMap.value.name, 'io2048');
  assert.equal(get('Europa').material.uniforms.uMap.value.name, 'europa512');
  assert.equal(get('Callisto').material.uniforms.uMap.value.name, 'callisto512');
  assert.deepEqual(retained.sort(), ['callisto512', 'europa512', 'ganymede512', 'io512']);
  assert.deepEqual(releasedSources, ['callisto512']);
  assert.deepEqual(releases.sort(), ['callisto2048', 'io512']);
  t.after(() => assert.deepEqual(releases.sort(),
    ['callisto2048', 'callisto512', 'europa512', 'ganymede512', 'io2048', 'io512']));
});

test('Pluto and Charon load together on demand and a late map cannot revive a closed scene', async t => {
  const started = [], closed = [], pending = Promise.withResolvers();
  let signal;
  const load = async (path, srgb, width, options) => {
    const tex = new T.Texture();
    const id = path.match(/\/(pluto|charon|ceres)\.webp$/)?.[1];
    if (!id) return tex;
    started.push(id);
    signal = options.signal;
    if (id === 'ceres') await pending.promise;
    tex.name = id + width;
    options.onLease({ release() { closed.push(id); } });
    return tex;
  };
  const { solar, get, frame } = await setup(t, false, load);
  frame(solar, .41, 32);
  assert.deepEqual(started, []);
  const [maps] = await Promise.all([solar.prepareBodyView('pluto'), solar.prepareBodyView('charon')]);
  assert.deepEqual(maps.map(m => m.name), ['pluto2048', 'charon1024']);
  assert.deepEqual(started, ['pluto', 'charon']);
  assert.equal(get('Charon').material.uniforms.uMap.value, maps[1]);
  const pluto = get('Charon').parent.parent.children.find(o => o.material?.name === 'Pluto surface');
  assert.equal(pluto.material.uniforms.globe.value, maps[0]);
  const ceres = get('1 Ceres').material.uniforms;
  solar.getBodyView('ceres');
  assert.equal(signal.aborted, false);
  solar.dispose();
  assert.equal(signal.aborted, true);
  pending.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ceres.uHasMap.value, 0);
  assert.deepEqual(closed.sort(), ['ceres', 'charon', 'pluto']);
});

test('a visit loads only nearby systems and keeps the full route available', async t => {
  const { readFileSync } = await import('node:fs');
  const { ImageBank } = await import('../../salt-engine/engine/image-bank.js');
  const images = new Set(), spacecraft = new Map(), pending = new Map();
  let decoded = 0, transferred = 0, imageReads = 0, tritonAttempts = 0;
  const bank = new ImageBank({ bytes: 176 * 1024 * 1024, parallel: () => 2,
    decodeImage: async (_, width, height) => {
      const bytes = 4 * width * height;
      decoded += bytes;
      return { width, height, close() { decoded -= bytes; } };
    } });
  t.after(() => bank.dispose());
  const load = async (path, srgb, width, opts) => {
    if (!path.includes('/moons/')) return new T.Texture();
    if (path.endsWith('/triton.webp') && ++tritonAttempts === 1) throw Error('missing image');
    const lease = bank.acquire(path, { ...opts, srgb, width, height: width / 2 });
    const map = await lease.ready;
    opts.onLease?.(lease);
    return map;
  };
  const bytes = (dir, file) => readFileSync(new URL('../assets/' + dir + '/' + file, import.meta.url));
  const respond = file => {
    const scene = new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()));
    pending.get(file)({ scene });
    pending.delete(file);
    return scene;
  };
  const request = async path => {
    const file = path.split('/').pop();
    const data = bytes('planets/moons', file);
    transferred += data.length;
    imageReads++;
    images.add(file);
    return { ok: true, blob: async () => new Blob([data]) };
  };
  t.mock.method(globalThis, 'fetch', request);
  t.mock.method(GLTFLoader.prototype, 'load', (path, accept, progress, fail) => {
    const file = path.split('/').pop();
    spacecraft.set(file, (spacecraft.get(file) || 0) + 1);
    transferred += bytes('spacecraft', file).length;
    if (file === 'rosetta.glb') { fail(Error('simulated missing model')); return; }
    pending.set(file, accept);
    if (file !== 'parker.glb' && file !== 'voyager.glb') respond(file);
  });
  t.mock.method(console, 'warn', () => {});
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const prepared = Promise.withResolvers();
  const solar = await createSolarScene({ lean: false, load, prepareModel: () => prepared.promise });
  t.after(() => solar.dispose());
  const camera = new T.PerspectiveCamera(54, 16 / 9, .001, 5600);
  const filmTransfer = transferred;
  assert.equal(bank.report().count, 4);
  let arrived = false;
  const arrival = solar.prepareBodyView('sun').then(() => { arrived = true; });
  const again = solar.prepareBodyView('sun');
  camera.position.fromArray(solar.getBodyView('sun').pos);
  solar.update(.45, 0, { camera, free: true, dimensions: new T.Vector2(1920, 1080) });
  assert.deepEqual([...spacecraft], [['parker.glb', 1]]);
  assert.equal(images.size, 4);
  respond('parker.glb');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(arrived, false);
  prepared.resolve();
  await Promise.all([arrival, again]);
  assert.equal(bank.report().used, 2796208);
  assert.equal(decoded, 2097152);
  assert.equal(transferred - filmTransfer, bytes('spacecraft', 'parker.glb').length);
  const jupiter = await solar.prepareBodyView('jupiter');
  assert.equal(jupiter.length, 4);
  // Juno starts just outside visibility and can enter it during the glide.
  assert.equal(spacecraft.get('juno.glb'), 1);
  assert.ok(jupiter.every(map => map.image.width === 2048));
  assert.equal(solar.scene.getObjectByName('Io').material.uniforms.uMap.value.image.width, 2048);
  assert.equal(bank.retainedSourceBytes, 0);
  assert.deepEqual(await solar.prepareBodyView('triton'), []);
  for (let i = 0; i < 30; i++) {
    solar.getBodyView('triton');
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(tritonAttempts, 1);
  const retry = await solar.prepareBodyView('triton');
  assert.equal(tritonAttempts, 2);
  assert.equal(retry[0].image.width, 2048);
  for (const key of ['mars', 'saturn', 'uranus', 'neptune', 'pluto', 'ceres', 'earth_solar',
    'bennu', 'rosetta', 'juno', 'cassini', 'iss', 'tess', 'jwst', 'roman']) await solar.prepareBodyView(key);
  assert.equal(bank.report().count, 22);
  assert.equal(bank.report().used, 137013960);
  assert.equal(decoded, 102760448);
  assert.equal(images.size, 22);
  assert.equal(imageReads, 22);
  const late = solar.prepareBodyView('voyager');
  assert.equal(spacecraft.size, 10);
  assert.ok([...spacecraft.values()].every(count => count === 1));
  solar.dispose();
  await late;
  const model = respond('voyager.glb');
  assert.equal(model.parent, null);
  assert.equal(bank.report().used, 0);
  assert.equal(decoded, 0);
});

test('only an unmounted solar scene retires its flight assets and can prepare them again', async t => {
  const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');
  const { ImageBank } = await import('../../salt-engine/engine/image-bank.js');
  const { readFileSync } = await import('node:fs');
  let decoded = 0, requests = 0, retired = 0, closed = 0, prepared = 0;
  const bank = new ImageBank({bytes: 176 * 1024 * 1024, decodeImage: async (_,w,h) => {
    const size = w * h * 4;
    decoded += size;
    return {width: w,height: h,close() { decoded -= size; }};
  }});
  t.after(() => bank.dispose());
  t.mock.method(globalThis,'fetch',async path => {
    requests++;
    const file = path.split('/').pop();
    const data = readFileSync(new URL('../assets/planets/moons/' + file,import.meta.url));
    return {ok:true,blob:async () => new Blob([data])};
  });
  const load = async (path,srgb,width,opts) => {
    if (!path.includes('/moons/')) return new T.Texture();
    const lease = bank.acquire(path,{...opts,srgb,width,height:width/2});
    const map = await lease.ready;
    opts.onLease?.(lease);
    return map;
  };
  t.mock.method(T.TextureLoader.prototype,'load',() => new T.Texture());
  t.mock.method(DRACOLoader.prototype,'dispose',() => { retired++; });
  const models = [], files = [];
  let delayed;
  t.mock.method(GLTFLoader.prototype,'load',(path,accept) => {
    const map = new T.Texture({width:4,height:4,close() { closed++; }});
    const model = new T.Group().add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map})));
    models.push(model);
    files.push(path.split('/').pop());
    if (path.endsWith('voyager.glb')) delayed = () => accept({scene:model});
    else accept({scene:model});
  });
  const solar = await createSolarScene({lean:false,load,prepareModel:async () => { prepared++; }});
  t.after(() => solar.dispose());
  t.mock.timers.enable({apis: ['setTimeout']});
  const ceres = solar.scene.getObjectByName('1 Ceres').material.uniforms;
  const charon = solar.scene.getObjectByName('Charon').material.uniforms;
  const film = solar.scene.getObjectByName('Io').material.uniforms.uMap.value;
  const baseline = bank.report().used;
  const visit = async () => {
    const [pluto,companion] = await solar.prepareBodyView('pluto');
    assert.equal(pluto.image.width,2048);
    assert.equal(companion.image.width,1024);
    assert.equal(charon.uMap.value,companion);
    assert.equal((await solar.prepareBodyView('ceres'))[0].image.width,1024);
    await solar.prepareBodyView('sun');
    assert.ok(models.at(-1).parent);
  };
  await visit();
  assert.equal(bank.report().count,7);
  const loaded = bank.report().used;
  t.mock.timers.tick(120000);
  assert.equal(bank.report().used,loaded);
  solar.setParked(true);
  t.mock.timers.tick(59999);
  solar.setParked(false);
  t.mock.timers.tick(1);
  assert.equal(bank.report().used,loaded);
  assert.equal(retired,0);
  solar.setParked(true);
  t.mock.timers.tick(60000);
  assert.equal(bank.report().used,baseline);
  assert.equal(decoded,2097152);
  assert.equal(requests,7);
  assert.equal(ceres.uMap.value,null);
  assert.equal(charon.uMap.value,null);
  assert.equal(solar.scene.getObjectByName('Io').material.uniforms.uMap.value,film);
  assert.equal(models[0].parent,null);
  assert.equal(retired,1);
  assert.deepEqual(files,['bennu.glb','parker.glb']);
  assert.equal(closed,2);
  assert.equal(prepared,2);
  t.mock.timers.tick(60000);
  assert.equal(requests,7);
  await visit();
  solar.setParked(false);
  assert.equal(bank.report().used,loaded);
  assert.equal(prepared,4);
  assert.equal(requests,10);

  // The host can leave while a manually approached model is still loading.
  solar.getBodyView('voyager');
  solar.setParked(true);
  t.mock.timers.tick(60000);
  assert.equal(retired,1);
  delayed();
  assert.equal(retired,2);
  assert.equal(models.at(-1).parent,null);
  assert.equal(prepared,4);
  assert.equal(closed,5);
  solar.dispose();
  assert.equal(decoded,0);
  assert.equal(bank.report().used,0);
});

test('the comparison planets retain a common light as the observer moves', t => {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const tracked = [];
  const stage = buildScaleGiantsStage(true, obj => { tracked.push(obj); return obj; });
  t.after(() => {
    stage.dispose();
    for (const resource of tracked.reverse()) resource.dispose();
  });
  const camera = new T.PerspectiveCamera(50, 16 / 9, .01, 200);
  stage.group.position.set(.1, -.2, .4);
  stage.group.rotation.set(.26, .41, .13);
  for (const id of ['jupiter', 'hatp67b', 'sun']) {
    stage.configure({ initialGiantId: id });
    let expected;
    for (const angle of [0, Math.PI / 2, Math.PI]) {
      camera.position.set(45 * Math.sin(angle), 5, 45 * Math.cos(angle));
      camera.lookAt(stage.group.position);
      camera.updateMatrixWorld();
      stage.update(0, 7 + angle, 1, camera, 720, 1280, 1, { yaw: angle });
      stage.group.updateMatrixWorld();
      let count = 0;
      stage.group.traverseVisible(obj => {
        const source = obj.material?.uniforms?.uSource?.value;
        if (!source) return;
        count++;
        expected ??= source.clone();
        assert.ok(expected.equals(source));
        assert.equal(source.w, id === 'sun' ? 1 : 0);
        if (source.w) close(vec().copy(source), stage.group.position);
        else assert.ok(Math.abs(source.length() - 1) < 1e-10);
        const view = camera.matrixWorldInverse;
        const normal = vec(1, 2, 3).normalize();
        const local = new T.Matrix3().getNormalMatrix(new T.Matrix4().multiplyMatrices(view, obj.matrixWorld));
        const world = new T.Matrix3().getNormalMatrix(obj.matrixWorld);
        close(normal.clone().applyMatrix3(local).transformDirection(camera.matrixWorld),
          normal.applyMatrix3(world).normalize());
      });
      assert.ok(count >= 2, id);
    }
  }
});

test('Europe faces the incoming camera and the Moon keeps its distance and opacity across the cut', async t => {
  const { solar, load, camera, get } = await setup(t);
  const gaia = await createEarthGaiaScene({ lean: true, load });
  t.after(() => gaia.dispose());
  const earth = get('Approach Earth'), lunar = get('Approach Moon');
  const lat = T.MathUtils.degToRad(50.5), lon = T.MathUtils.degToRad(11.5);
  const europe = vec(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  for (const seconds of [25, 27, 28.8, 30, 31]) {
    solar.update(seconds / 31, seconds, { camera, paused: true, journey: 'homeward' });
    assert.ok(lunar.visible && lunar.parent.visible);
    assert.equal(lunar.material.uniforms.uAlpha.value, 1);
    const eye = camera.position.clone().sub(EARTH_DOT_POS).normalize();
    assert.ok(eye.dot(europe.clone().applyQuaternion(earth.quaternion)) > .94);
  }
  const offset = lunar.getWorldPosition(vec()).sub(EARTH_DOT_POS).divideScalar(earth.getWorldScale(vec()).x);
  gaia.update(0, 44, { camera, paused: true, journey: 'outward' });
  const moon = gaia.scene.getObjectByName('Moon');
  assert.ok(moon.visible);
  close(offset.applyQuaternion(gaia.frame), moon.position);
  camera.position.copy(moon.position);
  const info = gaia.update(0, 44, { camera, free: true, paused: true });
  assert.ok(Math.abs(info.distToEarthKm - 384_400) < 1e-6);
});
