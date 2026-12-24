// Run with node --test scripts/test-alpha-lighting.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import * as T from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice(9), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
const { buildAlphaCentauriStage, createProximaOrbit } = await import('../src/stage-alpha-cen.js');
const { setGlobalStarFilter } = await import('../src/star-assets.js');
hooks.deregister();

const resources = [];
const stage = buildAlphaCentauriStage(true, item => { resources.push(item); return item; });
after(() => {
  setGlobalStarFilter('true');
  for (const resource of resources) resource.dispose?.();
});
const camera = new T.PerspectiveCamera(40, 16 / 9, 0.01, 500);
const find = name => stage.group.getObjectByName(name);
const stars = [find('Alpha Centauri A'), find('Alpha Centauri B'), find('Proxima Centauri')];
const planets = [
  { mesh: find('Alpha Cen A S1 candidate'), au: 1, stars: [0, 1, 2] },
  { mesh: find('Proxima d'), au: 1 / 28, stars: [2, 0, 1] },
  { mesh: find('Proxima b'), au: 1 / 28, stars: [2, 0, 1] },
  { mesh: find('Proxima c candidate'), au: 1.60 / 3.04, stars: [2, 0, 1] }
];
const radii = [1.2175, 0.8591, 0.141].map(r => r * 695700 / 149597870.7);
const power = [1.5059, 0.4981, 10 ** -2.82];
const pos = obj => new T.Vector3().setFromMatrixPosition(obj.matrixWorld);
const close = (x, y, tolerance = 1e-9) => assert.ok(Math.abs(x - y) < tolerance, x + ' differs from ' + y);
const axes = ['uSunDir', 'uSecondDir', 'uThirdDir'];
const tints = ['uSunTint', 'uSecondTint', 'uThirdTint'];
const proxima = find('Proxima Centauri Body');
const flare = proxima.material.uniforms;
const eye = new T.Vector3();
let time = 0;

let still = false;
function frame(dt, angle, phone = false, eyeOverride = null) {
  time += dt;
  const [width, height] = phone ? [393, 852] : [1440, 900];
  const state = { yaw: angle, pitch: 0.43 * Math.sin(angle), zoom: 1 + 0.55 * Math.cos(angle), still };
  stage.prepareCamera(time, width, height, phone ? 0 : 1, state);
  const aim = stage.getAimOffset(new T.Vector3());
  const { dist, az, elev, fov } = stage.cam;
  camera.aspect = width / height;
  camera.fov = fov;
  camera.position.setFromSphericalCoords(dist * state.zoom, Math.PI / 2 - elev - state.pitch, az + state.yaw).add(aim);
  if (eyeOverride) camera.position.copy(eyeOverride);
  camera.lookAt(aim);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  stage.update(0, time, null, camera, height, width, phone ? 0 : 1, state);
}

function checkRays() {
  // Recover true distances independently from centre offsets and the three orbital scales.
  const centres = stars.map(pos);
  const origin = pos(stage.group);
  const physical = centres.map((centre, i) => centre.clone().sub(origin)
    .multiplyScalar((i === 2 ? 12060.259 / 12.3 : 17.493 / 0.75081 / 6.2) / stage.group.scale.x));
  proxima.updateWorldMatrix(true, false);
  const active = flare.uFlareDir.value.clone().transformDirection(proxima.matrixWorld);
  for (const world of planets) {
    if (!world.mesh.visible) continue;
    const u = world.mesh.material.uniforms;
    const host = world.stars[0];
    const centre = pos(world.mesh);
    const point = centre.clone().sub(centres[host]).multiplyScalar(world.au / stage.group.scale.x).add(physical[host]);
    for (const [j, i] of world.stars.entries()) {
      const direction = centres[i].clone().sub(centre).normalize();
      const ray = u[axes[j]].value;
      close(ray.length(), 1);
      close(direction.dot(ray), 1);
      const distance = physical[i].distanceTo(point);
      const flash = i === 2 ? 0.20 * flare.uFlareStrength.value / 1.12 * Math.max(0, -active.dot(direction)) : 0;
      const incident = power[i] * (1 + flash) / (distance * distance);
      close(u.uIrradiance.value.getComponent(j) / incident, 1);
      close(distance * u.uSinRadius.value.getComponent(j) / radii[i], 1);
      const tint = u[tints[j]].value;
      close(0.2126 * tint.x + 0.7152 * tint.y + 0.0722 * tint.z, 1);
      if (j === 0) close(u.uExposure.value, 0.88 * Math.pow(power[i] / (distance * distance), -0.90));
    }
    // At synchronous rotation the same local hemisphere faces the host regardless of the camera.
    if (world.au === 1 / 28) close(new T.Vector3(-1, 0, 0).transformDirection(world.mesh.matrixWorld).dot(u.uSunDir.value), 1);
  }
  for (const root of stars) {
    let visible = true;
    root.traverseAncestors(parent => { visible = visible && parent.visible; });
    if (!visible) continue;
    const body = find(root.name + ' Body');
    const uniforms = body.material.uniforms;
    eye.copy(camera.position).applyMatrix4(new T.Matrix4().copy(body.matrixWorld).invert());
    close(eye.distanceTo(uniforms.uEye.value), 0);
    // A photosphere emits on both sides. A companion must not cast a planetary night over it.
    close(uniforms.uSecondaryTint.value.r + uniforms.uSecondaryTint.value.g + uniforms.uSecondaryTint.value.b, 0);
  }
}

test('the wide orbit retains its measured starting direction, period and elliptical geometry', () => {
  const orbit = createProximaOrbit();
  const point = years => orbit.positionAt(years, new T.Vector3());
  const start = point(0);
  close(start.length(), 12060.259);
  close(start.distanceTo(point(511000)), 0);
  assert.ok(start.distanceTo(new T.Vector3(-5322.325, -8739.788, -6382.697)) < 0.01);
  const near = point(278000), far = point(278000 - 511000 / 2);
  const major = (near.length() + far.length()) / 2;
  const e = (far.length() - near.length()) / (2 * major);
  close(e, 0.497);
  const x = near.normalize();
  const pole = new T.Vector3().crossVectors(x, point(278001)).normalize();
  const y = new T.Vector3().crossVectors(pole, x);
  const minor = major * Math.sqrt(1 - e * e);
  for (let k = 0; k < 720; k++) {
    const r = point(278000 + k * 511000 / 720);
    const c = r.dot(x) / major + e, s = r.dot(y) / minor;
    close(c * c + s * s, 1);
    const mean = Math.atan2(s, c) - e * s;
    close(Math.sin(mean), Math.sin(k * Math.PI / 360));
    close(Math.cos(mean), Math.cos(k * Math.PI / 360));
    // At every wide phase, even c receives less than 0.021 per cent from the pair.
    const combined = (power[0] + power[1]) / (r.length() - 35.41 - 1.60) ** 2;
    assert.ok(combined / (power[2] / 1.60 ** 2) < 0.00021);
  }
});

test('the wide guide follows the physical Proxima orbit and the star keeps the binary clock', () => {
  setGlobalStarFilter('true');
  stage.configure();
  stage.setPaused(true);
  frame(0, 0);
  const guide = find('Proxima Centauri orbit');
  const { position, uv } = guide.geometry.attributes;
  const segments = position.count / 2 - 1;
  const orbit = createProximaOrbit();
  const barycentre = pos(stars[0]).multiplyScalar(1.0788).addScaledVector(pos(stars[1]), 0.9092)
    .divideScalar(1.0788 + 0.9092);
  close(pos(guide).distanceTo(barycentre), 0);
  // Convert the strip's eccentric anomaly into elapsed years independently.
  const e = 0.497, tau = Math.PI * 2, auPerUnit = 12060.259 / 12.3;
  const expected = new T.Vector3(), actual = new T.Vector3();
  for (let j = 0; j <= segments; ++j) {
    const E = tau * j / segments;
    const years = 278000 + 511000 * (E - e * Math.sin(E)) / tau;
    orbit.positionAt(years, expected).divideScalar(auPerUnit);
    actual.fromBufferAttribute(position, 2 * j).applyMatrix4(guide.matrix);
    close(actual.distanceTo(expected), 0, 2e-6);
    close(uv.getY(2 * j), 0);
  }
  const major = orbit.positionAt(278000, expected).length() / ((1 - e) * auPerUnit);
  function phase() {
    const q = guide.worldToLocal(pos(stars[2]));
    const c = q.x / major + e, s = q.z / (major * Math.sqrt(1 - e * e));
    close(q.y, 0);
    close(c * c + s * s, 1);
    return Math.atan2(s, c) - e * s;
  }
  const start = phase();
  frame(0.1, 0);
  close(phase(), start);
  stage.setPaused(false);
  frame(0.1, 0);
  close(Math.sin(phase() - start), tau * 0.1 * 79.762 / (74 * 511000), 1e-12);
});

test('only the broad visible light overview draws the wide path', () => {
  const guide = find('Proxima Centauri orbit');
  const geometry = guide.geometry;
  function show(focus, filter = 'true', zoom = 1, w = 1440, h = 900) {
    stage.configure();
    stage.setFocus(focus);
    setGlobalStarFilter(filter);
    stage.update(0, time, null, camera, h, w, 1, { zoom });
    assert.equal(guide.geometry, geometry);
    assert.equal(guide.visible, guide.material.uniforms.uOpacity.value > 0.001);
    return guide.visible;
  }
  assert.equal(show('full'), true);
  assert.equal(show('full', 'true', 1, 393, 852), true);
  assert.equal(show('full', 'true', 1, 568, 320), false);
  assert.equal(show('full', 'true', 0.48), false);
  for (const filter of ['halpha', 'coronagraph']) assert.equal(show('full', filter), false);
  for (const focus of ['ab', 'a', 's1', 'b', 'proxima', 'pd', 'pb', 'pc']) assert.equal(show(focus), false);
  assert.equal(show('full'), true);
});

test('all four worlds keep their three stellar directions, flux ratios and angular radii through complete orbits', () => {
  setGlobalStarFilter('true');
  stage.configure();
  const bins = planets.map(() => new Set());
  const binary = new Set();
  const sector = v => Math.floor((Math.atan2(v.z, v.x) + Math.PI) * 36 / Math.PI) % 72;
  for (let k = 0; k <= 1200; k++) {
    const angle = k * 0.025;
    stage.group.rotation.set(0.31 * Math.sin(angle), angle, -0.19 * Math.cos(angle));
    stage.group.position.set(1.7, -2.3, 0.41);
    stage.group.scale.setScalar(1 + 0.05 * Math.sin(angle));
    frame(k ? 0.1 : 0, angle, k % 160 >= 80);
    checkRays();
    for (const [j, world] of planets.entries()) bins[j].add(sector(world.mesh.position));
    binary.add(sector(stars[1].parent.position));
  }
  for (const samples of [...bins, binary]) assert.equal(samples.size, 72);
});

test('focus changes, flight, pause and all stellar filters preserve the direction of illumination', () => {
  stage.configure();
  for (const focus of ['ab', 'a', 's1', 'b', 'proxima', 'pd', 'pb', 'pc', 'full']) {
    stage.setFocus(focus);
    for (const filter of ['true', 'halpha', 'coronagraph']) {
      setGlobalStarFilter(filter);
      for (let k = 0; k < 15; k++) {
        stage.setPaused(k >= 10);
        frame(0.1, k * 0.42, k > 7);
        checkRays();
      }
    }
  }
});

test('with reduced motion nothing moves until the visitor starts the orbits', () => {
  const look = () => [
    ...planets.map(({ mesh }) => pos(mesh)), ...stars.map(pos), camera.position.clone(),
    ...stars.map(star => { const { x, y, z } = find(star.name + ' Body').rotation; return new T.Vector3(x, y, z); }),
    new T.Vector3(flare.uTime.value, flare.uFlareStrength.value, flare.uIntensity.value)
  ];
  const moved = (a, b) => Math.max(...a.map((v, i) => v.distanceTo(b[i])));
  setGlobalStarFilter('true');
  still = true;
  try {
    for (const filter of ['true', 'halpha', 'coronagraph']) {
      setGlobalStarFilter(filter);
      stage.configure();
      frame(0, 0);
      assert.equal(stage.isPaused(), true);
      const first = look();
      // Long enough for several flares of Proxima. A long break between two frames changes nothing either.
      for (let k = 0; k < 400; k++) frame(k === 200 ? 30 : 0.1, 0);
      assert.ok(moved(first, look()) < 1e-9, filter);
    }
    setGlobalStarFilter('true');
    // A new view is there in the first frame and stays.
    for (const focus of ['ab', 'proxima', 'pb', 's1', 'full']) {
      stage.setFocus(focus);
      frame(0.016, 0);
      const there = look();
      for (let k = 0; k < 30; k++) frame(0.1, 0);
      assert.ok(moved(there, look()) < 1e-9, focus);
      checkRays();
    }
    // The button starts the orbits. Flashes and camera drift stay away.
    stage.setPaused(false);
    const before = pos(planets[1].mesh);
    for (let k = 0; k < 200; k++) { frame(0.1, 0); close(flare.uFlareStrength.value, 0); }
    assert.ok(before.distanceTo(pos(planets[1].mesh)) > 1e-3);
    // A new visit begins at rest again.
    stage.configure();
    frame(0, 0);
    assert.equal(stage.isPaused(), true);
  } finally {
    still = false;
  }
  stage.configure();
  frame(0, 0);
  assert.equal(stage.isPaused(), false);
});

test('turning through full, quarter and new phase changes the visible side without moving the light', () => {
  setGlobalStarFilter('true');
  stage.configure();
  stage.setPaused(true);
  frame(0, 0);
  for (const { mesh, stars: [host] } of planets) {
    const u = mesh.material.uniforms;
    const starward = pos(stars[host]).sub(pos(mesh)).normalize();
    const tangent = new T.Vector3().crossVectors(starward, camera.up).normalize();
    const flux = u.uIrradiance.value.clone();
    const edge = Math.asin(u.uSinRadius.value.x);
    for (const theta of [0, Math.PI / 2 - edge, Math.PI / 2, Math.PI / 2 + edge, Math.PI]) {
      const direction = tangent.clone().multiplyScalar(Math.sin(theta)).addScaledVector(starward, Math.cos(theta));
      frame(0, theta, false, pos(mesh).addScaledVector(direction, 3 * mesh.scale.x));
      const towardsCamera = camera.position.clone().sub(pos(mesh)).normalize();
      close(towardsCamera.dot(u.uSunDir.value), Math.cos(theta));
      close(flux.distanceTo(u.uIrradiance.value), 0);
    }
    // Check the actual shader uses the geometric horizon for diffuse light, glints and the rim.
    const shader = mesh.material.fragmentShader;
    if (mesh.name === 'Proxima b') {
      // Its climate shader works in the frame of the planet, where the star stands still.
      assert.match(mesh.material.vertexShader, /vSun = normalize\(transpose\(mat3\(modelMatrix\)\) \* uSunDir\)/);
      assert.match(shader, /float sun = dot\(p, vSun\)/);
      assert.match(shader, /float day = smoothstep\(-uSinRadius\.x, uSinRadius\.x, sun\)/);
      assert.match(shader, /float lit = day \* max\(0\.0, sun\)/);
      assert.match(shader, /float glint = day \*/);
      continue;
    }
    assert.match(shader, /vec3 s = uSunDir/);
    assert.match(shader, /vec3 n0 = normalize\(vWorldN\)/);
    assert.match(shader, /float ndl0 = dot\(n0, s\)/);
    assert.match(shader, /float daylight = smoothstep\(-uSinRadius\.x, uSinRadius\.x, ndl0\)/);
    assert.match(shader, /float glint = .*faces \* daylight/);
    assert.match(shader, /float fres = .*daylight \* rimAmt/);
    assert.match(shader, /uIrradiance\.y \* distantLight\(uSecondDir/);
    assert.match(shader, /uIrradiance\.z \* distantLight\(uThirdDir/);
  }
});

test('the flare and ejection rotate with the same spot and the far side receives no flash', () => {
  time = 0;
  stage.configure();
  setGlobalStarFilter('true');
  stage.setPaused(true);
  frame(0.29, 0);
  const active = flare.uFlareDir.value.clone().transformDirection(proxima.matrixWorld);
  const spot = new T.Vector3().copy(flare.uSpots.value[0]).normalize();
  close(spot.dot(flare.uFlareDir.value), 1);
  assert.ok(flare.uFlareStrength.value > 1);
  const before = planets.map(({ mesh }) => mesh.material.uniforms.uIrradiance.value.clone());
  frame(0, 0, false, pos(proxima).addScaledVector(active, 3));
  assert.ok(flare.uIntensity.value > 0.77);
  checkRays();
  frame(0, Math.PI, false, pos(proxima).addScaledVector(active, -3));
  close(flare.uIntensity.value, 0.94);
  checkRays();
  for (const [j, { mesh }] of planets.entries()) close(before[j].distanceTo(mesh.material.uniforms.uIrradiance.value), 0);
  setGlobalStarFilter('coronagraph');
  frame(0, 0);
  close(find('Proxima Centauri Corona').material.uniforms.uCmeDir.value.dot(spot), 1);
});
