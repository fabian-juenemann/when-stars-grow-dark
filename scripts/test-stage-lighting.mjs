// Run with node --test scripts/test-stage-lighting.mjs. No GPU is required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import * as T from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createHypothesisStage } = await import('../src/scene-hypotheses.js');
const { fitVerticalFov } = await import('/saltkit/engine/viewport.js');
const { isActiveNucleus, setGlobalStarFilter, SHINE } = await import('../src/star-assets.js');
const { ALPHA_CEN_LANDMARK } = await import('../src/esa-context.js');
const { normalizeWalkableStars, unpackCompactLc } = await import('../src/pk1895-data.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const stage = await createHypothesisStage({ lean: true });
after(() => stage.dispose());
const groups = new Map(stage.getPrewarmItems().map(item => [item.key, item.object]));
const camera = new T.PerspectiveCamera();
const desktop = [1280, 720], portrait = [393, 852];
const world = obj => obj.getWorldPosition(new T.Vector3());
const uniform = (obj, key) => obj.material.uniforms[key].value;
const close = (u, v) => assert.ok(u.distanceTo(v) < 1e-8, 'The directions or positions should coincide');
const record = (stageType, extra = {}) => ({ stageType, id: 'Geometry', bp_rp: 0.72, g_depth: 0.13, ...extra });

function frame(star, phase, { time = 0, yaw = 0, pitch = 0, zoom = 1, size = desktop,
  arc = false, flux = null, studyLayout = null, pictureScale = 1, approach, dust } = {}) {
  const [x, y] = size;
  stage.setCase(star);
  camera.aspect = x / y;
  camera.updateProjectionMatrix();
  stage.update(phase, time, {
    camera, dimensions: { x, y }, orbitYaw: yaw, orbitPitch: pitch,
    orbitZoom: zoom, isArc: arc, realFlux: flux, orbitHint: 1, studyLayout, pictureScale, approach, dust
  });
  stage.scene.updateMatrixWorld(true);
  return groups.get(stage.stageKeyFor(star));
}

// Independently measure apparent separation using a cross product and a
// tangent from the eye to each sphere. No renderer internals are called.
function geometry(host, companion, radius = companion.scale.x) {
  const a = world(host).sub(camera.position);
  const b = world(companion).sub(camera.position);
  const angle = Math.atan2(new T.Vector3().crossVectors(a, b).length(), a.dot(b));
  const bound = (v, r) => Math.atan2(r, Math.sqrt(v.lengthSq() - r * r));
  const ra = bound(a, host.scale.x), rb = bound(b, radius);
  return { front: b.lengthSq() < a.lengthSq(), inside: angle + rb < ra, overlap: angle < ra + rb };
}

test('A star blazes by the share of the picture it fills, on a phone as on a wide screen', () => {
  // The radius of the star as a share of half the shorter side, as the engine draws it after the update.
  const seen = (item, name, options) => {
    const body = frame(item, 0.5, options).getObjectByName(name), [w, h] = options.size;
    const away = world(body).distanceTo(camera.position), radius = body.getWorldScale(new T.Vector3()).x;
    const tangent = Math.tan(fitVerticalFov(camera.fov, camera.aspect) * Math.PI / 360);
    const share = radius * (options.pictureScale ?? 1) / (away * tangent * Math.min(1, w / h));
    return { share, glare: uniform(body, 'uGlare') };
  };
  assert.equal(camera.zoom, 1);
  for (const [item, name] of [[ALPHA_CEN_LANDMARK, 'Alpha Centauri A Body'], [record('exoplanet-transit'), 'Transit Host Star Body']]) {
    const wide = seen(item, name, { size: [1920, 1080] });
    for (const options of [{ size: portrait }, { size: [820, 1180] }, { size: portrait, pictureScale: 0.66 }]) {
      const small = seen(item, name, options);
      // A star that fills less of the picture than on the wide screen never blazes less.
      if (small.share <= wide.share) assert.ok(small.glare >= wide.glare - 1e-9, name + ' ' + options.size);
      assert.ok(small.glare > 0.6, name + ' at ' + options.size + ' keeps a glare of ' + small.glare);
    }
  }
  // The camera leaves with the field that the stage asked for, because the engine widens it itself.
  assert.equal(camera.zoom, 1);
});

test('Only a live approach to an unlinked lens starts the optional rehearsal', async () => {
  const { rehearseBlackHoleApproach } = await import('../src/black-hole-stage.js');
  const quad = groups.get('black-hole').getObjectByName('Black Hole Raymarch Quad');
  let linked = null, calls = 0, current = true;
  const renderer = { properties: { get: material =>
    material === quad.material ? { currentProgram: linked } : undefined } };
  const makeProbe = owner => async (object, _ready, live) => {
    assert.equal(owner, stage.scene);
    assert.equal(object, quad);
    assert(live());
    calls++;
    return true;
  };
  const start = () => rehearseBlackHoleApproach(Promise.resolve(stage), () => current, renderer, makeProbe);
  const stopped = start();
  current = false;
  assert.equal(await stopped, false);
  current = true;
  assert.equal(await start(), true);
  linked = {};
  assert.equal(await start(), false);
  linked = null;
  assert.equal(await rehearseBlackHoleApproach(stage, () => true, renderer, () => null), false);
  assert.equal(await rehearseBlackHoleApproach(null, () => true, renderer, makeProbe), false);
  assert.equal(calls, 1);
});

test('Only the opaque black hole lens can hide the shared panorama', () => {
  const sky = { set(value) { this.gain = value; } };
  const lens = groups.get('black-hole').getObjectByName('Black Hole Raymarch Quad');
  assert.equal(lens.material.transparent, false);
  assert.equal(lens.material.depthTest, false);
  assert.equal(lens.frustumCulled, false);
  for (const bhMode of ['dormant', 'accreting']) {
    stage.setCase(record('black-hole', { kind: 'black-hole', isContext: true, bhMode }));
    stage.update(0, 1, { sky, camera, dimensions: { x: 1280, y: 720 } });
    assert.equal(sky.gain, 0);
    assert.equal(groups.get('parallax').visible, false);
    assert.equal(groups.get('black-hole').visible, true);
    stage.setCase(record('observed'));
    stage.update(0, 2, { sky, camera, dimensions: { x: 1280, y: 720 } });
    assert(sky.gain >= 0.35);
    assert.equal(groups.get('black-hole').visible, false);
  }
});

test('The fragment crosses the white dwarf and the giant hides its companion throughout the plateau', () => {
  const wd = record('white-dwarf-debris'), plateau = record('plateau-eclipse');
  for (const size of [desktop, portrait]) {
    for (let i = 0; i < 80; i++) {
      const options = { size, time: i * 2 };
      const g = frame(wd, 0.49, options);
      const star = g.getObjectByName('WD Cool White Dwarf Body');
      const rock = g.getObjectByName('WD Planetesimal');
      const graze = geometry(star, rock);
      assert.ok(graze.front && graze.inside);
      close(uniform(rock, 'uStarPos'), world(star));
      for (const phase of [0.55, 0.78, 1]) {
        const view = frame(plateau, phase, options);
        const giant = view.getObjectByName('Plateau Warm Gold Giant Body');
        const companion = view.getObjectByName('Plateau Hot Companion Body');
        const eclipse = geometry(giant, companion);
        assert.ok(!eclipse.front && eclipse.inside);
        assert.equal(uniform(view.getObjectByName('Plateau Hot Companion Corona'), 'uIntensity'), 0);
      }
    }
    const reverse = frame(plateau, 0.78, { size, yaw: Math.PI });
    assert.ok(uniform(reverse.getObjectByName('Plateau Hot Companion Corona'), 'uIntensity') > 0.9);
  }
});

test('The planetary transit follows the eye even if the supplied flux is constant', () => {
  const star = record('exoplanet-transit');
  const flux = Object.freeze({ g: 1, bp: 1, rp: 1 });
  for (const size of [desktop, portrait]) {
    for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      let fixed;
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const g = frame(star, phase, { size, yaw, flux });
        const host = g.getObjectByName('Transit Host Star Body');
        const [planet, atmosphere] = g.getObjectByName('Transit Exoplanet').children;
        const radius = planet.geometry.parameters.radius * planet.parent.scale.x;
        const view = geometry(host, planet, radius);
        if (fixed) close(world(planet), fixed);
        else fixed = world(planet);
        assert.equal(planet.renderOrder > host.renderOrder, view.front);
        for (const layer of [planet, atmosphere]) {
          close(uniform(layer, 'uStarPos'), world(host));
          assert.equal(uniform(layer, 'uStarRadius'), host.scale.x);
          const light = uniform(layer, 'uTransit');
          if (!view.front || !view.overlap) assert.equal(light, 0);
          if (view.front && view.inside) assert.equal(light, 1);
        }
        if (phase === 0.5 && yaw === 0) assert.ok(view.front && view.inside);
        if (phase === 0.5 && yaw === Math.PI) assert.ok(!view.front);
      }
    }
  }
  for (const arc of [true, false]) {
    const g = frame(star, 0.5, { arc });
    const guide = g.getObjectByName('Transit Exoplanet Orbit');
    const { start, count } = guide.geometry.drawRange;
    const p = guide.geometry.getAttribute('position');
    assert.ok(guide.visible);
    assert.equal(count < p.count, arc);
    if (arc) {
      assert.ok(!guide.isLineLoop);
      for (let i = start; i < start + count; i++) assert.ok(p.getZ(i) > 0);
    }
  }
});

test('Both binary stars face their light source, with synchronous rotation in close pairs', () => {
  for (const binaryMode of ['contact', 'semi-detached', 'detached']) {
    const star = record('eclipsing-binary', { binaryMode });
    for (const yaw of [0, Math.PI, 1.2]) {
      for (let i = 0; i <= 32; i++) {
        const g = frame(star, i / 32, { yaw });
        const a = g.getObjectByName('Binary Primary Body');
        const b = g.getObjectByName('Binary Companion Body');
        const direction = world(b).sub(world(a)).normalize();
        close(uniform(a, 'uSecondaryDir'), direction);
        close(uniform(b, 'uSecondaryDir'), direction.clone().negate());
        assert.equal(b.renderOrder > a.renderOrder, geometry(a, b).front);
        if (binaryMode !== 'detached') {
          const spin = a.getWorldQuaternion(new T.Quaternion());
          close(new T.Vector3(0, 0, 1).applyQuaternion(spin), direction);
          close(uniform(a, 'uTidalDir').clone().applyQuaternion(spin), direction);
        }
      }
    }
  }
});

test('Rings, debris, atmospheres and dust receive the transformed star position', () => {
  stage.root.position.set(1.7, -0.5, 0.3);
  stage.root.rotation.set(0.16, -0.4, 0.12);
  try {
    for (const stageType of ['ringed-companion', 'dust-disk', 'dust-cloud', 'be-star-envelope',
      'plateau-eclipse', 'white-dwarf-debris', 'exoplanet-transit']) {
      const g = frame(record(stageType), 0.5, { yaw: 1.2, pitch: -0.52 });
      let checked = 0;
      g.traverseVisible(obj => {
        const u = obj.material?.uniforms;
        const pos = u?.uStarPos ?? u?.uCenter;
        if (!pos) return;
        close(pos.value, stage.root.position);
        checked++;
      });
      assert.ok(checked >= 2, stageType);
      if (stageType === 'ringed-companion') {
        const [planet, rings] = g.getObjectByName('Ringed Companion').children;
        const host = g.getObjectByName('Dust-Curtain Host Star Body');
        const axis = new T.Vector3(0, 1, 0).transformDirection(planet.matrixWorld);
        const pole = new T.Vector3(0, 0, 1).transformDirection(rings.matrixWorld);
        assert.ok(Math.abs(axis.dot(pole)) > 1 - 1e-8);
        close(world(planet), world(rings));
        for (const layer of [planet, rings]) {
          assert.ok(Math.abs(uniform(layer, 'uStarRadius') - host.scale.x) < 1e-8);
          assert.equal(uniform(layer, 'uBodyRadius'), planet.geometry.parameters.radius);
        }
      }
    }
  } finally {
    stage.root.position.set(0, 0, 0);
    stage.root.rotation.set(0, 0, 0);
  }
});

test('The ring crosses the host in the reference view and passes behind it in reverse', () => {
  const star = record('ringed-companion');
  try {
    for (const filter of ['true', 'halpha', 'coronagraph']) {
      setGlobalStarFilter(filter);
      for (const size of [desktop, portrait]) {
        let centre, pole;
        for (const yaw of [0, Math.PI, -Math.PI / 2, Math.PI / 2]) {
          const view = frame(star, 0.5, { size, yaw });
          const host = view.getObjectByName('Dust-Curtain Host Star Body');
          const [planet, rings] = view.getObjectByName('Ringed Companion').children;
          const axis = new T.Vector3(0, 0, 1).transformDirection(rings.matrixWorld);
          const projected = geometry(host, planet, planet.geometry.parameters.radius * planet.parent.scale.x);
          assert.equal(planet.renderOrder > host.renderOrder, projected.front);
          assert.equal(rings.renderOrder > host.renderOrder, projected.front);
          if (yaw === 0) {
            assert.ok(projected.front && projected.inside);
            centre = world(planet);
            pole = axis;
          } else {
            close(world(planet), centre);
            close(axis, pole);
            if (yaw === Math.PI) assert.ok(!projected.front && projected.inside);
            else assert.ok(!projected.overlap);
          }
          if (filter === 'coronagraph') {
            const mask = view.getObjectByName('Dust-Curtain Host Star Occulter');
            assert.ok(rings.renderOrder < mask.renderOrder);
          }
        }
      }
    }
  } finally {
    setGlobalStarFilter('true');
  }
});

test('The ring fits the automatic view without limiting manual zoom', () => {
  const star = record('ringed-companion');
  const point = new T.Vector3();
  for (const size of [desktop, portrait, [320, 568], [844, 390], [810, 1080]]) {
    for (const [phase, yaw, pitch] of [
      [0.5, 0, 0], [0.15, 0, 0], [0.5, Math.PI, 0], [0.5, -Math.PI / 2, 0],
      [0.5, Math.PI / 2, 0], [0.5, 0, 0.6], [0.5, 0, -0.6], [0, -0.26, 1.05], [1, 0.78, -1.05]
    ]) {
      const options = { yaw, pitch, size, zoom: 0.88 };
      const view = frame(star, phase, options);
      const ring = view.getObjectByName('Ringed Companion').children[1];
      const edge = ring.geometry.getAttribute('position');
      for (let i = 0; i < edge.count; i++) {
        point.fromBufferAttribute(edge, i).applyMatrix4(ring.matrixWorld).project(camera);
        assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1);
      }
      const eye = camera.position.clone();
      // Below 0.8 the way down to the surface begins, see test-near-stars.mjs.
      frame(star, phase, { ...options, zoom: 0.82 });
      close(camera.position, eye.multiplyScalar(0.82 / 0.88));
    }
  }
});

test('A portrait study keeps both objects above the panel after the engine centres the host', () => {
  const star = record('ringed-companion');
  const point = new T.Vector3();
  for (const [size, scale, height] of [
    [portrait, 1.056, 261], [[320, 568], 0.66, 104], [[360, 800], 0.66, 72],
    [[430, 932], 1.35, 375], [[810, 1080], 0.89, 383]
  ]) {
    const [w, h] = size;
    const studyLayout = { x: 0.5, y: (110 + height * 0.5) / h, scale, height: height / h };
    for (const [phase, yaw, pitch] of [
      [0.5, 0, 0], [0.15, 0, 0], [0.5, Math.PI, 0], [0.5, -Math.PI / 2, 0],
      [0.5, Math.PI / 2, 0], [0.5, 0, 0.6], [0.5, 0, -0.6], [0, -0.26, 1.05], [1, 0.78, -1.05]
    ]) {
      const options = { yaw, pitch, size, zoom: 0.88, studyLayout };
      const view = frame(star, phase, options);
      const host = view.getObjectByName('Dust-Curtain Host Star Body');
      const [planet, ring] = view.getObjectByName('Ringed Companion').children;
      const centreY = 1 - 2 * studyLayout.y;

      // Reproduce the final lens and composeStar transform independently
      // of the stage, then project the actual vertices of all three meshes.
      camera.fov = fitVerticalFov(camera.fov, camera.aspect);
      camera.updateProjectionMatrix();
      const m = camera.projectionMatrix.elements;
      m[0] *= scale;
      m[5] *= scale;
      point.copy(world(host)).project(camera);
      m[8] += point.x;
      m[9] += point.y - centreY;
      let left = 1, right = -1;
      for (const mesh of [host, planet, ring]) {
        const vertices = mesh.geometry.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld).project(camera);
          assert.ok(Math.abs(point.x) < 0.96 && Math.abs(point.z) < 1);
          assert.ok(Math.abs(point.y - centreY) < 0.96 * height / h);
          if (mesh === ring) {
            left = Math.min(left, point.x);
            right = Math.max(right, point.x);
          }
        }
      }
      if (w === 393 && Math.abs(yaw) === Math.PI / 2) assert.ok((right - left) * w / 2 > 75);
      const eye = camera.position.clone();
      // Below 0.8 the way down to the surface begins, see test-near-stars.mjs.
      frame(star, phase, { ...options, zoom: 0.82 });
      close(camera.position, eye.multiplyScalar(0.82 / 0.88));
    }
  }
});

test('Changing the illustration preserves the free rotation of the same host star', () => {
  for (const time of [0, 9.5, 100]) {
    let spin;
    for (const type of ['single-dip', 'dust-disk', 'dust-cloud', 'ringed-companion',
      'exoplanet-transit', 'plateau-eclipse', 'eclipsing-binary', 'brightening-outburst', 'pulsating-star']) {
      const g = frame(record(type, { binaryMode: 'detached' }), 0.5, { time });
      let host;
      g.traverse(o => {
        if (!host && o.material?.uniforms?.uSecondaryDir) host = o;
      });
      assert.ok(host);
      if (spin === undefined) spin = host.rotation.y;
      assert.equal(host.rotation.y, spin, type);
    }
    if (time) assert.ok(spin > 0);
  }
});

test('An unobstructed sightline removes the reddening from the illustrated dust', () => {
  const flux = Object.freeze({ g: 0.75, bp: 0.67, rp: 0.83 });
  for (const [type, name] of [
    ['dust-disk', 'Dust-Curtain Host Star Body'],
    ['dust-cloud', 'Dust-Cloud Giant Star Body'],
    ['be-star-envelope', 'Be-Star Oblate Body']
  ]) {
    const star = record(type);
    const blue = pitch => uniform(frame(star, 0.5, { pitch, flux }).getObjectByName(name), 'uTransmitTint').b;
    const edge = blue(0), pole = blue(1.05);
    assert.ok(edge < 1 && pole > edge, type);
    if (type !== 'dust-cloud') assert.equal(pole, 1);
  }
});

test('Missing blue or red photometry gives finite neutral attenuation', () => {
  for (const stageType of ['dust-disk', 'dust-cloud', 'be-star-envelope']) {
    for (const flux of [{ g: 0.75 }, { g: 0.75, bp: 0.62, rp: null }, { g: 0.75, bp: NaN, rp: 0.8 }]) {
      const g = frame(record(stageType), 0.5, { flux: Object.freeze(flux) });
      let n = 0;
      g.traverseVisible(obj => {
        const tint = obj.material?.uniforms?.uTransmitTint?.value;
        if (!tint) return;
        assert.ok(tint.r > 0 && tint.r <= 1);
        assert.equal(tint.r, tint.g);
        assert.equal(tint.g, tint.b);
        n++;
      });
      assert.ok(n > 0);
    }
  }
});

test('A disc of gas adds light where the star grew brighter, without dust, and still takes light where it faded', () => {
  const at = (sign, more = {}) => stage.getFluxAt(0.32, { ...record('be-star-envelope'), event_sign: sign, g_depth: -0.79, ...more });
  const up = at('brightening'); assert.ok(up.g > 1.6 && up.g < 1.85, 'peak ' + up.g); assert.ok(up.bp > 1 && up.rp > 1);
  assert.ok(at('dimming', { g_depth: 0.3 }).g < 0.8);
  const layers = sign => { let n = 0; frame({ ...record('be-star-envelope'), event_sign: sign }, 0.4).traverseVisible(o => { n += !!(o.isMesh || o.isPoints); }); return n; };
  assert.equal(layers('dimming') - layers('brightening'), 4, 'two halves of the dust and two of its veil');
});

test('Before the collision is told, no drop, spark or ember of it shows', () => {
  const look = dust => { const g = frame(record('worlds-collide'), 0.42, { dust }), found = []; let hot = 0;
    g.traverseVisible(o => { found.push(o.name); hot = Math.max(hot, o.material?.uniforms?.uHot?.value ?? 0); }); return { names: found.join('|'), hot }; };
  const before = look({ shown: 1, rocks: 0 }), told = look({ shown: 1, rocks: 1 });
  assert.doesNotMatch(before.names, /Drop|Fragments/); assert.equal(before.hot, 0); assert.match(before.names, /Dust/);
  assert.match(told.names, /Drop|Fragments/); assert.equal(told.hot, 1);
});

test('A single passage can move behind the host in a reverse view, including with a coronagraph', () => {
  try {
    for (const mode of ['true', 'halpha', 'coronagraph']) {
      setGlobalStarFilter(mode);
      for (const type of ['single-dip', 'repeated-dips', 'complex-dips', 'box-dip', 'long-fade']) {
        for (const yaw of [0, Math.PI]) {
          const g = frame(record(type), 0.5, { yaw, arc: true, size: portrait });
          const guide = g.getObjectByName('Unknown occulter silhouette');
          const mask = g.getObjectByName('Observed Host Star Occulter');
          let visible = 0;
          guide.traverseVisible(obj => {
            if (!obj.isMesh) return;
            assert.equal(uniform(obj, 'uBehind'), yaw === 0 ? 0 : 1);
            if (mode === 'coronagraph') assert.ok(obj.renderOrder < mask.renderOrder);
            visible++;
          });
          assert.ok(visible > 0);
        }
      }
    }
  } finally {
    setGlobalStarFilter('true');
  }
});

test('The spotted star closes one turn and repeated frames do not move the ejecta', () => {
  const star = record('starspot-rotation');
  const direction = phase => new T.Vector3(0, 0, 1)
    .transformDirection(frame(star, phase).getObjectByName('Spotted Rotator Star Body').matrixWorld);
  close(direction(0), direction(1));
  assert.ok(direction(0).dot(direction(0.5)) < -0.99);
  for (const type of ['flare-star', 'brightening-outburst']) {
    const group = frame(record(type), 0.5, { time: 23 });
    const envelope = group.getObjectByName('Asymmetric Outburst Envelope');
    const initial = envelope.quaternion.clone();
    for (let i = 0; i < 10; i++) stage.update(0.5, 23, { camera });
    assert.ok(envelope.quaternion.equals(initial));
  }
});

test('Every study keeps its flux through a camera reversal and active nuclei have no occulting guide', () => {
  const read = path => JSON.parse(readFileSync(firstData(path), 'utf8'));
  const manifest = read('manifest.json');
  const featured = read(manifest.showcaseLightcurvesFile);
  const curves = read(manifest.fullLightcurvesFile).stars;
  const { all1915: stars } = normalizeWalkableStars(
    read(manifest.walkableFile), read(manifest.showcaseMetaFile), featured);
  assert.equal(stars.length, manifest.walkableCount);
  let nuclei = 0;
  for (const star of stars) {
    const curve = featured[star.source_id] ?? unpackCompactLc(curves[star.source_id]);
    const i = Math.max(0, curve.marked.findIndex(Boolean));
    const g = curve.flux_g[i];
    assert.ok(Number.isFinite(g));
    const flux = Object.freeze({ g, bp: curve.flux_bp[i] ?? g, rp: curve.flux_rp[i] ?? g });
    const before = stage.getFluxAt(0.5, star);
    for (const yaw of [0, Math.PI]) {
      const group = frame(star, 0.5, { yaw, flux, arc: true });
      assert.deepEqual(stage.getFluxAt(0.5, star), before);
      if (isActiveNucleus(star)) {
        const guide = group.getObjectByName('Unknown occulter silhouette');
        assert.equal(guide.visible, false);
        if (!yaw) nuclei++;
      }
    }
  }
  assert.equal(nuclei, stars.filter(isActiveNucleus).length);
  assert.ok(nuclei > 0);
});

test('The glare of a star is calm, most of all where several stars shine', () => {
  const shines = (item, options) => {
    const found = [];
    frame(item, 0.5, options).traverse(part => { if (part.userData.shine && part.visible && part.parent.visible) found.push(part.userData.shine.value); });
    return found;
  };
  assert.ok(SHINE.together < SHINE.alone && SHINE.alone < SHINE.full && SHINE.together > 0);
  const four = shines(record('quadruple-system')), one = shines(record('exoplanet-transit'));
  assert.ok(four.length > 1);
  assert.ok(four.every(value => value === SHINE.together));
  assert.deepEqual(one, [SHINE.alone]);
  assert.ok(shines(record('quadruple-system'), { approach: false, film: true }).every(value => value === SHINE.together), 'The film has the same calm light');
});
