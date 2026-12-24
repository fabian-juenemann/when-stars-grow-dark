// What can appear in the caption of a saved picture. One table for every report of the app: behind the camera,
// beside the picture, hidden by a globe, faded to nothing or replaced by a stand-in. Run with
// node --test scripts/test-picture-sight.mjs without a browser or asset downloads.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bodyLayer, captionOf, creditOf, earthLayer, GAIA, layersIn } from '../src/picture-caption.js';
import { HEART } from '../src/galaxy-photos.js';
import { ballsOf, drawable, FAINT, pointInFrame } from '../src/picture-sight.js';
import { HORIZON_RADIUS, OLDEST_LIGHT_FROM, viewCaption } from '../src/cosmic-scale.js';
import { checkedProof, FAR_GALAXIES, HOME_POINT, MILKY_WAY, MILKY_WAY_MAP, OLDEST_LIGHT, screenedProof } from '../src/proof-cosmic.js';
import { skyProof } from '../src/proof-sources.js';
import { journeyLight, rowShown } from '../src/journey-light.js';
import { ensureProximaClimate, makeProximaB, setProximaClimateLoader, setProximaView, stepProximaClimate } from '../src/proxima-climate.js';

const hooks = registerHooks({ resolve: (name, context, next) => name.startsWith('/saltkit/')
  ? { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true } : next(name, context) });
const previous = globalThis.window;
globalThis.window ??= {};
const { createSolarScene } = await import('../src/scene-solar.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { buildNebulaeGroup } = await import('../src/scene-nebulae.js');
const { buildLocalGroup, HOME } = await import('../src/local-group.js');
const { buildBlackHoleStage } = await import('../src/black-hole-stage.js');
const { createHypothesisStage } = await import('../src/scene-hypotheses.js');
const { buildScaleGiantsStage, SCALE_GIANTS_LANDMARK, SCALE_GIANTS_LIST } = await import('../src/stage-scale-giants.js');
const { setGlobalStarFilter } = await import('../src/star-assets.js');
const { createSurveyField } = await import('../src/survey-field.js');
const { createVirgoField } = await import('../src/virgo-field.js');
const { createStarSets } = await import('../src/star-sets.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const root = new URL('../', import.meta.url);
const text = async path => (await readFile(new URL(path, root), 'utf8')).replaceAll('\r\n', '\n');
const vec = (...at) => new T.Vector3(...at);
// Looks from one place to another one. Its picture is 50 degrees high and wider than that.
function look(from, to, { width = 1280, height = 720, near = 1e-7, far = 1e7 } = {}) {
  const camera = new T.PerspectiveCamera(50, width / height, near, far);
  camera.position.copy(from);
  camera.lookAt(to);
  camera.updateMatrixWorld();
  return camera;
}
function globe(at, radius, shows = {}) {
  const ball = new T.Mesh(new T.SphereGeometry(radius, 48, 32));
  ball.position.copy(at);
  ball.userData.shows = { key: 'globe', name: 'globe', radius, data: 'globe', ...shows };
  return ball;
}
// A root that lends its children for one picture. They keep their own place in the app.
const world = (...children) => ({ visible: true, userData: {}, children });

// The states in which a layer may not appear, tested from the front, and then turned away from it or covered.
// surrounds stands for a layer in every direction around the camera, over for light above every globe, and null leaves that test out.
const said = (owner, camera) => { const { shows } = owner.userData; return [typeof shows === 'function' ? shows(camera) : shows].flat().filter(Boolean); };
// What an object draws itself, without the parts that have a report of their own.
const drawnBy = (owner, camera, object = owner) => !object.visible || object !== owner && object.userData.shows ? []
  : [...drawable(object, camera) ? [object] : [], ...object.children.flatMap(child => drawnBy(owner, camera, child))];
const closeTo = owner => { const at = owner.getWorldPosition(vec()); return look(at.clone().add(vec(0, 0, 5)), at); };
// Peak is the light of its brightest point at a strength of 1.
function table(name, owner, { surrounds = false, over = false, fade = null, peak = 1, before = () => {} } = {}) {
  owner.updateWorldMatrix(true, true);
  const mine = camera => layersIn(world(owner), camera), first = closeTo(owner);
  before(first);
  const layers = said(owner, first);
  assert.ok(layers.length, name);
  const drawn = drawnBy(owner, first);
  assert.ok(drawn.length, name + ' draws something');
  const middle = owner.getWorldPosition(vec());
  const ball = layers.flatMap(layer => drawn.flatMap(object => ballsOf(object, { light: 1, centre: middle, axis: vec(0, 1, 0), ...layer })))
    .reduce((all, one) => all ? all.union(one) : one.clone(), null);
  if (surrounds) {
    assert.equal(ball.radius, Infinity, name + ' lies in every direction');
    for (const to of [vec(0, 0, -1), vec(0, 0, 1), vec(1, 0, 0)]) assert.ok(mine(look(vec(), to)).length, name);
  } else {
    const { center, radius } = ball, away = vec(0, 0, 10 * radius), eye = center.clone().add(away);
    assert.ok(radius > 0 && radius < Infinity, name + ' has a place');
    const front = look(eye, center, { near: radius * .01, far: radius * 100 });
    before(front);
    assert.ok(mine(front).length, name + ' in front of the camera');
    for (const [state, to] of [['behind the camera', eye.clone().add(away)], ['beside the picture', eye.clone().add(vec(1, 0, 0))], ['above the picture', eye.clone().add(vec(0, 1, 0))]]) {
      const camera = look(eye, to, { near: radius * .01, far: radius * 100 });
      assert.deepEqual(mine(camera), [], name + ' ' + state);
    }
    const cover = globe(center.clone().addScaledVector(away, .5), 3 * radius);
    cover.updateMatrixWorld();
    const covered = layersIn(world(owner, cover), front).filter(layer => layer.key !== 'globe');
    if (over !== null) assert.equal(covered.length > 0, over, name + ' behind a globe');
    if (!over && layers.some(layer => layer.radius)) assert.notEqual(captionOf(world(owner, cover), front, { held: layers.find(layer => layer.radius).key }).slug, layers[0].key, name + ' is no subject there');
  }
  if (fade) {
    const camera = surrounds ? look(vec(), vec(0, 0, -1)) : look(ball.center.clone().add(vec(0, 0, 10 * ball.radius)), ball.center, { near: ball.radius * .01, far: ball.radius * 100 });
    for (const [light, seen] of [[0, false], [.99 * FAINT / peak, false], ...(peak > 1 ? [[1.01 * FAINT / peak, true]] : []), [.5, true]]) {
      fade(light);
      assert.equal(mine(camera).length > 0, seen, `${name} at ${light}`);
    }
  }
}

test('A point earns a credit only where the graphics card draws it', () => {
  const camera = look(vec(), vec(0, 0, -1), { near: .1, far: 100 }), points = globe(vec(), 1);
  const sees = (at, options) => { points.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3)); return pointInFrame(camera, points, options); };
  for (const [z, seen] of [[.05, false], [.11, true], [99, true], [101, false], [-1, false]]) assert.equal(sees([0, 0, -z]), seen, z + ' away');
  // A shader that leaves out what is closest says so.
  assert.equal(sees([0, 0, -.4], { nearest: .5 }), false);
  assert.equal(sees([0, 0, -.6], { nearest: .5 }), true);
  assert.equal(sees([0, 0, -.4, 0, 0, -9], { nearest: .5 }), true, 'another point is further away');
});

test('Every kind of layer is credited only while it can add light to the picture', () => {
  const points = (...at) => { const p = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3))); p.frustumCulled = false; return p; };
  let light = 1;
  const kinds = {
    globe: [globe(vec(3, 0, -10), 2), {}],
    spacecraft: [globe(vec(3, 0, -10), 2, { open: true }), {}],
    'points of a known place': [points(-1, 0, -9, 1, 1, -11), { still: true, data: 'x' }],
    'points around a body': [points(0, 0, 0), { radius: 1, data: 'x' }],
    'parts with their own balls': [points(0, 0, 0), { balls: [new T.Sphere(vec(1, 0, 0), 1), new T.Sphere(vec(3, 0, 0), 1)], data: 'x' }]
  };
  for (const [name, [object, shows]] of Object.entries(kinds)) {
    const own = { ...object.userData.shows, ...shows, key: 'own' };
    object.userData.shows = () => ({ ...own, light });
    table(name, object, { fade: value => { light = value; } });
    light = 1;
  }
  // If nothing says where a layer is, it is credited.
  const lost = points(0, 0, 0);
  lost.userData.shows = { data: 'x' };
  table('points without a place', lost, { surrounds: true });
  // An empty object, a hidden material and a layer for another camera draw nothing.
  const ball = globe(vec(0, 0, -10), 2), camera = look(vec(), vec(0, 0, -1)), seen = () => creditOf(layersIn(world(ball), camera));
  ball.updateMatrixWorld();
  assert.equal(seen(), 'Data in this scene: globe');
  ball.geometry.setDrawRange(0, 0);
  assert.equal(seen(), '');
  ball.geometry.setDrawRange(0, Infinity);
  Object.assign(ball.material, { transparent: true, opacity: 0 });
  assert.equal(seen(), '');
  ball.material.opacity = 1;
  ball.layers.set(3);
  assert.equal(seen(), '');
});

test('A flattened planet hides what its own outline covers, however it is turned', () => {
  // Saturn is 10 per cent flatter from pole to pole. A small moon stands far behind it, at every angle around it.
  const flatten = .902, R = 10, r = .5, eye = vec(0, 0, 100), camera = look(eye, vec());
  // An exact test for one line of sight, in the frame of the planet with its poles pulled out to a ball.
  const meets = (saturn, sight) => {
    const own = v => v.clone().applyQuaternion(saturn.quaternion.clone().invert()).multiply(vec(1, 1 / flatten, 1)), o = own(eye), d = own(sight), b = o.dot(d);
    return b < 0 && b * b >= d.lengthSq() * (o.lengthSq() - R * R);
  };
  let hidden = 0, shown = 0;
  for (const tilt of [0, .4, 1.2]) for (let turn = 0; turn < 360; turn += 15) for (const reach of [13.6, 14.6, 15.4, 16.2, 17.2]) {
    const angle = turn * Math.PI / 180, saturn = globe(vec(), R, { key: 'saturn', name: 'Saturn', flatten });
    const moon = globe(vec(reach * Math.cos(angle), reach * Math.sin(angle), -60), r, { key: 'moon', name: 'Moon', data: 'moon' });
    const all = new T.Group().add(saturn, moon);
    saturn.scale.y = flatten;
    saturn.rotation.x = tilt;
    all.updateMatrixWorld(true);
    // Lines of sight to the edge of the moon.
    const to = moon.position.clone().sub(eye), u = vec(0, 1, 0).cross(to).normalize(), w = to.clone().normalize().cross(u);
    const met = Array.from({ length: 240 }, (_, i) => i * Math.PI / 120)
      .filter(a => meets(saturn, to.clone().addScaledVector(u, r * Math.cos(a)).addScaledVector(w, r * Math.sin(a)))).length;
    const credited = creditOf(layersIn(all, camera)).includes('moon'), { subject } = captionOf(all, camera, { held: 'moon' }), place = [tilt, turn, reach, met].join();
    if (met === 0) { shown++; assert.equal(subject, 'Moon', place); }
    // The name goes as soon as the whole moon is hidden, the credit within one per cent of the outline.
    if (met === 240) { hidden++; assert.equal(subject, 'Saturn', place); } else assert.ok(credited, 'a piece looks out, ' + place);
    if (reach === 13.6) assert.ok(!credited, place);
  }
  assert.ok(hidden > 40 && shown > 40, `${hidden} hidden, ${shown} in view`);
});

async function solarScene(t, load = async () => new T.Texture()) {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  t.mock.method(GLTFLoader.prototype, 'load', (path, done) => done({ scene: new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())) }));
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({ scene: new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())) }));
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const solar = await createSolarScene({ lean: true, load });
  t.after(() => solar.dispose());
  const camera = look(vec(0, 40, -100), vec(0, 0, 100));
  for (const free of [true, false]) solar.update(.5, 30, { camera, dimensions: new T.Vector2(1280, 720), free });
  solar.scene.updateMatrixWorld(true);
  return solar;
}
const owners = scene => { const found = []; scene.traverse(o => { if (o.userData.shows) found.push(o); }); return found; };
// Shows an object and what it draws, whatever the scene last decided for its own camera.
function uncover(owner) {
  owner.visible = true;
  owner.traverse(o => { if (o !== owner && !o.userData.shows && (o.isMesh || o.isPoints || o.isLine || o.isSprite || o.isGroup)) o.visible = true; });
}
const uniform = (owner, name) => { let found; owner.traverse(o => { found ??= o.material?.uniforms?.[name]; }); return found; };

test('Every report of the Solar System passes the table', async t => {
  const solar = await solarScene(t), list = owners(solar.scene), names = new Set();
  let guides = 0;
  await Promise.all(['juno', 'cassini', 'parker', 'iss', 'tess', 'jwst', 'roman', 'bennu', 'rosetta', 'voyager'].map(solar.prepareBodyView));
  for (const owner of list) {
    uncover(owner);
    // The guide lines of the moons report nothing, so that they do not speak for the planet they hang on.
    if (owner.name === 'Moon orbits') { assert.deepEqual(said(owner, closeTo(owner)), []); guides++; continue; }
    const list = said(owner, closeTo(owner)), name = list.map(o => o.name ?? o.illustrated).join() || owner.name;
    names.add(name);
    const streaks = list[0]?.illustrated === 'dust streaks', alpha = list.some(o => 'light' in o) && uniform(owner, 'uAlpha');
    if (alpha) alpha.value = 1;
    // Small moons are points of light only at a distance, by the height of the picture. Here the first one is one pixel wide in every picture.
    const { attributes: { position, disc } = {} } = owner.name.startsWith('Moon light ') ? owner.geometry : {}, rows = uniform(owner, 'uHeight');
    if (disc) for (let i = 0; i < disc.count; i++) { position.setXYZ(i, 3 + i, 0, 0); disc.setW(i, .01); }
    const before = disc && (camera => {
      const depth = -vec().fromBufferAttribute(position, 0).applyMatrix4(owner.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
      rows.value = depth / (disc.getW(0) * owner.matrixWorld.getMaxScaleOnAxis() * camera.projectionMatrix.elements[5]);
    });
    table(name, owner, { surrounds: streaks, fade: alpha ? value => { alpha.value = value; } : null, before });
  }
  // The planets, their moons and rings, the spacecraft, the belts and the light in between.
  for (const name of ['Saturn', 'Titan', 'Juno', 'asteroid belt', 'Kuiper Belt', 'dust streaks', 'rings of Uranus', 'haze of Titan', 'plumes of Io']) assert.ok(names.has(name), name + ' in ' + [...names]);
  assert.ok(list.length > 50, list.length + ' reports');
  assert.ok(guides > 3, guides + ' planets with guide lines');
  // The map of a planet is on its globe alone. Rings, auroras and the Io torus speak for themselves, so a picture of the rings does not credit it.
  for (const key of ['jupiter', 'saturn', 'uranus', 'neptune']) {
    const [planet, ...more] = list.filter(owner => said(owner, closeTo(owner)).some(layer => layer.key === key && layer.radius));
    assert.ok(planet && !more.length, key);
    assert.deepEqual(drawnBy(planet, closeTo(planet)).filter(object => !object.geometry.boundingSphere || object.geometry.boundingSphere.radius > 1.001).map(object => object.name || object.type), [], 'only the globe itself in ' + key);
  }
});

test('Every report of Earth, Gaia and the galaxies passes the table', async t => {
  const solar = await solarScene(t), [engine, cosmic] = await Promise.all(['src/engine.js', 'src/scene-cosmic.js'].map(text));
  const part = (source, from, to) => { const i = source.indexOf(from), j = source.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return source.slice(i, j); };
  const s = await createEarthGaiaScene({ lean: true, load: async () => new T.Texture() });
  t.after(() => s.dispose());
  Function('s', 'solar', 'bodyLayer', 'earthLayer', part(engine, 'const say = (object, shows)', 'stage.own(s);'))(s, solar, bodyLayer, earthLayer);
  // Mars on the way out borrows its map from the Solar System.
  s.update(.9, 67.4, { camera: look(vec(0, 0, 5), vec()), journey: 'outward', departureMars: solar.departureMars });
  s.scene.updateMatrixWorld(true);
  const bodies = owners(s.scene);
  assert.equal(bodies.length, 4);
  for (const owner of bodies) { uncover(owner); table(said(owner)[0].name, owner); }

  const nebulae = buildNebulaeGroup();
  t.after(() => nebulae.dispose());
  for (const { spec, anchor, front } of nebulae.items) {
    uncover(anchor);
    front.mat.uniforms.uOpacity.value = 1;
    table(spec.publicId, anchor, { fade: value => { front.mat.uniforms.uOpacity.value = value; } });
  }

  const local = buildLocalGroup({ lean: true });
  t.after(() => local.dispose());
  const shine = value => local.update(value, 0, 0, 5, 5, look(vec(0, 0, 5), vec()), 720);
  shine(1);
  local.group.updateMatrixWorld(true);
  const galaxies = owners(local.group);
  assert.ok(galaxies.length > 4);
  for (const owner of galaxies) { shine(1); uncover(owner); table(said(owner)[0].name, owner, { fade: value => { shine(value); uncover(owner); } }); }

  const tracked = [], hole = buildBlackHoleStage(true, item => { tracked.push(item); return item; }), [orbits] = owners(hole.group);
  t.after(() => tracked.forEach(item => item.dispose?.()));
  uncover(orbits);
  table('orbits around Sagittarius A*', orbits, { over: true, fade: value => { uniform(orbits, 'uFade').value = value; } });

  // The Universe at large. Its scene needs a browser, so its reports get the same shapes to speak for.
  const ball = (name, value) => new T.Mesh(new T.SphereGeometry(570), new T.ShaderMaterial({ uniforms: { [name]: { value } } }));
  const cmb = ball('uAlpha', 1), beyond = ball('uGain', 1), milky = ball('uAlpha', 1), study = ball('uOpacity', 1), catalogue = ball('uReveal', 1), home = ball('uGain', 1);
  milky.scale.setScalar(1 / 570);
  for (const mesh of [cmb, beyond, study, catalogue, home]) mesh.frustumCulled = false;
  Object.assign(study.material.uniforms, { uExplore: { value: 0 }, uStudy: { value: 0 }, uSelectedIdx: { value: -1 }, uHoveredIdx: { value: -1 } });
  Object.assign(catalogue.material.uniforms, { uMapMode: { value: -1 }, uWalkableActive: { value: 0 }, uSelectedIdx: { value: -1 }, uHoveredIdx: { value: -1 } });
  const meta = [], vis = [], turns = Array(4 * catalogue.geometry.attributes.position.count).fill(0);
  const state = Function('pointInFrame', 'turns', 'meta', 'vis', 'beyondPts', 'beyondMat', 'cmbMesh', 'cmbMat', 'galaxy', 'walkablePoints', 'walkableMat', 'starPoints', 'starMat', 'GAIA', 'T', 'HORIZON_RADIUS', 'OLDEST_LIGHT_FROM', 'home', 'P', `
    const { checkedProof, FAR_GALAXIES, HOME, HOME_POINT, MILKY_WAY, MILKY_WAY_MAP, OLDEST_LIGHT, screenedProof } = P;
    let cmbTex = {}, galaxyOpacity = 1, galaxyStars = 1; const cat = { mode: 'full', count: 3 }, stars = [];
    ${part(cosmic, '  beyondPts.userData.shows = ', '\n\n')}
    { ${part(cosmic, '    const proof = screenedProof(stars)', '\n    scene.add')} }
    { const meta = turns; ${part(cosmic, "    const stars = cat.mode === 'preview'", '\n    starPoints.renderOrder')} }
    return { map(on) { cmbTex = on ? {} : null; }, galaxy(value) { galaxyOpacity = value; } };`)(
    pointInFrame, turns, meta, vis, beyond, beyond.material, cmb, cmb.material, { root: milky }, study, study.material, catalogue, catalogue.material, GAIA, T, HORIZON_RADIUS, OLDEST_LIGHT_FROM, home, { checkedProof, FAR_GALAXIES, HOME, HOME_POINT, MILKY_WAY, MILKY_WAY_MAP, OLDEST_LIGHT, screenedProof });
  const light = (mesh, name) => value => { mesh.material.uniforms[name].value = value; };
  table('the oldest light', cmb, { fade: light(cmb, 'uAlpha') });
  table('galaxies beyond the visible Universe', beyond, { surrounds: true, fade: light(beyond, 'uGain') });
  table('Milky Way as a point of light', home, { fade: light(home, 'uGain') });
  table('Milky Way', milky, { fade: value => state.galaxy(value) });
  for (let i = 0; i < study.geometry.attributes.position.count; i++) { meta.push(0, 0, 0, 100000 + i); vis.push(1); }
  table('stars of the study', study, { fade: light(study, 'uOpacity') });
  table('star catalogue', catalogue, { fade: light(catalogue, 'uReveal') });
  // The catalogue appears star by star. One that has not had its turn is not in the picture.
  turns.fill(.9);
  const aside = look(vec(0, 0, 3000), vec());
  for (const [reveal, seen] of [[.4, false], [.5, true]]) { light(catalogue, 'uReveal')(reveal); assert.equal(!!catalogue.userData.shows(aside), seen, 'revealed ' + reveal); }
  // Free flight and the star map draw all of them at once, near the Sun with little light.
  light(catalogue, 'uMapMode')(0); light(catalogue, 'uReveal')(.12);
  assert.ok(catalogue.userData.shows(aside), 'in free flight near the Sun');
  // Behind the walkable stars they fade before the layer does. The shader gives 0.045 of the light and drops less than 0.003.
  assert.match(cosmic, /if \(uWalkableActive > 0\.5\) \{\s+alpha = isTierA \? 0\.095 : 0\.045;/);
  assert.match(cosmic, /if \(vAlpha <= 0\.003\) discard;/);
  light(catalogue, 'uWalkableActive')(1);
  for (const [reveal, seen] of [[.12, true], [.07, true], [.06, false], [.01, false]]) { light(catalogue, 'uReveal')(reveal); assert.equal(!!catalogue.userData.shows(aside), seen, 'behind the walkable stars at ' + reveal); }
  light(catalogue, 'uSelectedIdx')(0);
  assert.ok(catalogue.userData.shows(aside), 'the chosen star stays');
  light(catalogue, 'uSelectedIdx')(-1); light(catalogue, 'uWalkableActive')(0);
  light(catalogue, 'uMapMode')(-1);
  // Three stars of the study, from the plainest to the one that is seen furthest. In Explore each has its own reach.
  const three = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 100, 0, 0, 200, 0, 0], 3));
  three.setAttribute('aPosLo', new T.Float32BufferAttribute(9, 3));
  Object.assign(study, { geometry: three });
  meta.splice(0, Infinity, 0, 0, 0, 100000, 1, 0, 0, 100001, 2, 0, 0, 100002); vis.splice(0, Infinity, 1, 1, 1);
  const stands = study.material.uniforms, credited = (i, away, to = 0) => layersIn(world(study), look(vec(100 * i, 0, away), vec(100 * i, 0, to))).length > 0;
  study.updateMatrixWorld(true); stands.uOpacity.value = 1;
  assert.ok(credited(0, 9) && !credited(0, 9, 20), 'only in the frame');
  stands.uExplore.value = 1;
  [.83, 5.6, 15.2].forEach((reach, i) => assert.deepEqual([.98, 1.02].map(k => credited(i, k * Math.sqrt(reach))), [true, false], 'reach of kind ' + i));
  for (const name of ['uSelectedIdx', 'uHoveredIdx']) { stands[name].value = 100000; assert.ok(credited(0, 3) && !credited(1, 3), name); stands[name].value = -1; }
  // Beside other real stars all of them are drawn.
  stands.uStudy.value = 1; assert.ok(credited(0, 9)); stands.uStudy.value = 0;
  vis[0] = 0;
  assert.ok(!credited(0, .5), 'the filter hides it');
  // The second half of a position can carry a star into the frame.
  three.attributes.aPosLo.setX(1, -100); three.attributes.aPosLo.needsUpdate = true;
  assert.ok(credited(0, 2) && !credited(1, 2), 'both halves of a position count');
  // At the Observable Universe the sphere lies ahead. Turned away from it, or without its map, no one is credited.
  const eye = vec(0, 0, 3000), seen = to => creditOf(layersIn(world(cmb), look(eye, to)));
  assert.equal(seen(vec()), 'Data in this scene: ESA/Planck Collaboration, ESA Standard Licence');
  assert.equal(seen(vec(0, 0, 6000)), '');
  // Within the sphere its map names the picture where the line above the scene names it too, and nowhere without the map.
  const named = r => captionOf(world(cmb), look(vec(0, 0, r), vec(0, 0, 9999)), { place: 'elsewhere', slug: 'elsewhere' });
  for (const r of [214, 349, 351, 426, 559, 561]) {
    const line = viewCaption('web', { radius: r, beyond: r > HORIZON_RADIUS, compressed: true }, false, {}).scale;
    assert.equal(named(r).subject === 'Oldest light, false colour', line === 'Oldest light', 'at ' + r);
  }
  assert.equal(named(426).slug, 'oldest-light');
  state.map(false);
  assert.deepEqual(named(426), { slug: 'elsewhere', credit: '', subject: 'elsewhere' });
  assert.equal(seen(vec()), '');

  // The sky lies behind everything. It is gone when one globe fills the picture, or without light.
  const sky = { root: new T.Group().add(ball('uGain', 0), ball('uGain', 1)) };
  sky.root.children.forEach(mesh => { mesh.frustumCulled = false; });
  Function('sky', 'stage', 'hypotheses', 'activeCaseObj', 'skyProof', part(engine, '  sky.root.userData.shows = ', '\n\n'))(sky, {}, null, null, skyProof);
  const front = look(vec(), vec(0, 0, -1)), lines = (...more) => creditOf(layersIn(world(sky.root, ...more), front)), near = globe(vec(0, 0, -11), 10), small = globe(vec(0, 0, -30), 10);
  near.updateMatrixWorld(); small.updateMatrixWorld();
  assert.match(lines(), /NASA Goddard/);
  assert.match(lines(small), /NASA Goddard/);
  assert.equal(lines(near), 'Data in this scene: globe');
  sky.root.children[1].visible = false;
  assert.equal(lines(), '');
});

test('Every report of the surveys and the stages passes the table', async t => {
  const space = new T.Group(), virgo = createVirgoField(space), [group] = space.children;
  t.after(() => virgo.dispose());
  space.updateMatrixWorld(true);
  // Four members and the jet of one of them, each with its own light.
  const members = said(group), jets = [];
  assert.equal(members.length, 4);
  for (const { name, centre, radius } of members) {
    const eye = centre.clone().add(vec(0, 0, Math.max(.4, 6 * radius))), front = look(eye, centre), names = camera => layersIn(space, camera).map(layer => layer.name ?? 'jet');
    virgo.update(front, 720, 1);
    assert.ok(names(front).includes(name), name);
    if (names(front).includes('jet')) jets.push(name);
    const back = look(eye, eye.clone().add(vec(0, 0, 1)));
    assert.ok(!names(back).includes(name) && !names(back).includes('jet'), name + ' behind the camera');
    virgo.weights.set(0, 0, 0, 0);
    assert.deepEqual(names(front), [], name + ' without light');
  }
  assert.equal(jets.length, 1);

  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(new URL('assets/cosmos/' + String(url).split('/').pop(), root))));
  const sky = new T.Group(), survey = createSurveyField(sky, './', { details: true });
  t.after(() => survey.dispose());
  await survey.ensure();
  const tables = owners(sky), whole = look(vec(0, 0, 3000), vec());
  assert.deepEqual(tables.map(table => said(table, whole)[0].data).flat().sort(), ['2MRS', '6dFGS', 'Cosmicflows-4', 'DESI DR1 (CC BY 4.0)', 'MCXC', 'SDSS']);
  for (const points of tables) {
    uncover(points);
    const { uGain, uFocusGain } = points.material.uniforms;
    if (uFocusGain) uFocusGain.value = 0;
    uGain.value = 1;
    // The heart of a galaxy is brighter than its layer.
    table(String(said(points, whole)[0].data), points, { peak: String(said(points, whole)[0].data).includes('SDSS') ? HEART : 1, fade: value => { uGain.value = value; } });
  }
  // Each catalogue answers for its own galaxies. A narrow picture of one of them names no other catalogue than the ones in it.
  const deep = tables.find(points => String(said(points, whole)[0].data).includes('DESI')), rest = tables.find(points => [said(points, whole)[0].data].flat().includes('SDSS'));
  const place = (points, i) => vec().fromBufferAttribute(points.geometry.attributes.position, i).multiplyScalar(600);
  // The answer of a plain projection of every row, one by one.
  const plainly = (points, camera, kinds) => { for (let i = 0; i < kinds.length; i++) { if (!kinds[i]) continue; const at = place(points, i).project(camera); if (at.z < 1 && Math.max(Math.abs(at.x), Math.abs(at.y)) <= 1.06) return true; } return false; };
  // The rows of one catalogue do not all stand together, so each row is asked for its own.
  const { cf4, twoMrs, sixDf, sdss, quasars } = survey.status, names = ['Cosmicflows-4', '2MRS', '6dFGS', 'SDSS'], codes = Array.from({ length: survey.status.count }, (_, i) => Math.min(3, survey.tables.rgal[4 * i + 3] & 7));
  const rowsOf = names.map((_, k) => codes.map(code => code === k)), sizes = rowsOf.map(rows => rows.filter(Boolean).length);
  assert.deepEqual(sizes, [cf4, twoMrs, sixDf, sdss + quasars]);
  const seenSets = new Set();
  for (let k = 0; k < 24; k++) {
    const to = place(rest, Math.floor((k + .5) / 24 * codes.length)), camera = look(to.clone().multiplyScalar(1.02), to.clone().multiplyScalar(k % 2 ? 2 : 1.1));
    camera.fov = 4; camera.updateProjectionMatrix();
    const data = said(rest, camera)[0]?.data ?? [];
    assert.deepEqual(data, names.filter((_, i) => plainly(rest, camera, rowsOf[i])), 'view ' + k);
    seenSets.add(data.join());
  }
  assert.ok(seenSets.size > 3, [...seenSets].join(' | '));
  // On the way home the shader leaves out the doubles of the neighbourhood. Nobody credits them.
  // At the width of the app something else of the same catalogue always stands in the
  // frame, so the views are as narrow as a telescope, on the nine rows nearest to home.
  const nearest = codes.map((_, i) => i).filter(i => codes[i] === 0).sort((a, b) => place(rest, a).length() - place(rest, b).length()).slice(0, 9);
  let left = 0;
  for (const c of [5, 24, 48, 70]) for (const [k, id] of nearest.entries()) {
    const to = place(rest, id), camera = look(to.clone().setLength(c), to), journey = journeyLight({ c, sun: c, compression: Number(c > 37), focal: 600, height: 720 });
    camera.fov = .3 + .4 * k; camera.updateProjectionMatrix();
    survey.draw(720, 1, 1, false, journey.local, 0, 1, false, journey.enlarged, 720, journey);
    const shown = codes.map((_, i) => rowShown(place(rest, i).length(), journey.near, journey.local, journey.members) >= .001);
    const want = names.filter((_, i) => plainly(rest, camera, rowsOf[i].map((is, j) => is && shown[j])));
    if (want.length < names.filter((_, i) => plainly(rest, camera, rowsOf[i])).length) left++;
    assert.deepEqual(said(rest, camera)[0]?.data ?? [], want, `view ${k} from ${c}`);
  }
  assert.ok(left > 5, left + ' views credit fewer catalogues than stand in the frame');
  survey.draw(720, 1, 1, false, 0);
  // One chosen DESI galaxy is all that is left of its layer up close.
  survey.select({ catalogue: 'DESI', index: 1234 });
  survey.draw(720, 1, 0, false, 1, 0, 0);
  assert.deepEqual(deep.geometry.drawRange, { start: 1234, count: 1 });
  const chosen = place(deep, 1234), before = chosen.clone().add(vec(0, 0, 1));
  assert.match(creditOf(layersIn(world(deep), look(before, chosen))), /DESI DR1/);
  assert.equal(creditOf(layersIn(world(deep), look(before, before.clone().add(vec(0, 0, 1))))), '');
  survey.select(null);

  const stage = await createHypothesisStage({ lean: true }), [stars] = owners(stage.scene);
  t.after(() => stage.dispose());
  assert.equal(said(stars)[0].illustrated, 'background stars');
  uncover(stars);
  table('background stars', stars, { surrounds: true, fade: value => { uniform(stars, 'uAlpha').value = value; } });

  t.mock.method(T.TextureLoader.prototype, 'load', (url, done) => { const map = new T.Texture({ width: 2, height: 1 }); done?.(map); return map; });
  const tracked = [], giants = buildScaleGiantsStage(true, item => { tracked.push(item); return item; });
  t.after(() => tracked.forEach(item => item.dispose?.()));
  let shown = 0;
  for (const { id } of SCALE_GIANTS_LIST) {
    giants.setFocus(id);
    await new Promise(setImmediate);
    giants.group.visible = true;
    giants.group.updateMatrixWorld(true);
    for (const owner of owners(giants.group)) {
      let seen = drawnBy(owner, closeTo(owner)).length > 0;
      for (let o = owner; o; o = o.parent) seen &&= o.visible;
      if (!seen) continue;
      shown++;
      table(id, owner, { over: null });
    }
  }
  assert.ok(shown > SCALE_GIANTS_LIST.length / 2, shown + ' parts');

  // Gaia gives the colour of the compared stars, so a filter that replaces the colour takes the credit away.
  t.after(() => setGlobalStarFilter('true'));
  const credited = filter => {
    setGlobalStarFilter(filter);
    return SCALE_GIANTS_LIST.filter(({ id }) => {
      giants.setFocus(id);
      return owners(giants.group).some(owner => said(owner).some(layer => [layer.data].flat().includes(GAIA)));
    }).map(({ id }) => id);
  };
  const natural = credited('true');
  assert.ok(natural.length > 0, 'no star credits Gaia');
  for (const filter of ['halpha', 'coronagraph']) assert.deepEqual(credited(filter), [], filter);
});

test('Under the stage of the app a size comparison keeps its own name and credit', async t => {
  t.mock.method(T.TextureLoader.prototype, 'load', (url, done) => { const map = new T.Texture({ width: 2, height: 1 }); done?.(map); return map; });
  const stage = await createHypothesisStage({ lean: true });
  t.after(() => stage.dispose());
  // The app hangs the open star on the root. It may speak only for what has no report of its own.
  stage.root.userData.shows = () => ({ key: 'case', place: 'open star', data: 'open star', illustrated: 'open star' });
  const camera = new T.PerspectiveCamera(50, 1.6, .01, 1000), dimensions = new T.Vector2(1280, 800);
  stage.setCase(SCALE_GIANTS_LANDMARK);
  for (const { id, name } of SCALE_GIANTS_LIST) {
    stage.setStageFocus(id, { instant: true });
    stage.update(.5, 1, { camera, dimensions });
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    stage.scene.updateMatrixWorld(true);
    const { subject, slug, credit } = captionOf(stage.scene, camera);
    assert.deepEqual([subject, slug], [name + ', size comparison', 'size-' + id]);
    assert.match(credit, /Illustrated: background stars/);
    assert.doesNotMatch(credit, /open star/);
  }
});

test('Proxima b credits the simulation only while the planet shows it', async t => {
  t.mock.method(console, 'warn', () => {});
  t.after(() => setProximaClimateLoader(null));
  const { mesh } = makeProximaB({ geo: new T.SphereGeometry(1, 48, 32), radius: .5, track: item => item });
  new T.Group().add(mesh).scale.setScalar(2);
  table('Proxima b', mesh);
  const credit = () => creditOf(layersIn(world(mesh), closeTo(mesh))), plain = 'Illustrated: Proxima b';
  const climate = name => 'Data in this scene: Simulation ' + name + ' with the NASA ROCKE-3D model, NExSS ROCKE-3D project, Del Genio, A.D., et al., 2019, '
    + 'doi:10.1089/ast.2017.1760, Way, M.J., et al., 2017, doi:10.3847/1538-4365/aa7a06 · Illustrated: possible climate of Proxima b';
  // The same words stand in the list of licences, which gives the reasons.
  const entry = (await text('THIRD_PARTY_LICENSES.md')).split('\n').find(row => row.startsWith('`assets/proxima/climate.bin`'));
  for (const part of ['simulations Control and Pure CO2', 'NASA ROCKE-3D model', 'NExSS ROCKE-3D project', 'Del Genio, A.D.', ' 2019', 'doi:10.1089/ast.2017.1760', 'Way, M.J.', ' 2017', 'doi:10.3847/1538-4365/aa7a06'])
    assert.ok(entry.includes(part), part);
  assert.equal(said(mesh)[0].radius, 1);
  setProximaClimateLoader(async () => { throw Error('offline'); }, { lean: true });
  await ensureProximaClimate();
  stepProximaClimate(5);
  assert.equal(credit(), plain);
  const bytes = await readFile(new URL('assets/proxima/climate.bin', root));
  setProximaClimateLoader(async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), { lean: true });
  assert.equal(await ensureProximaClimate(), true);
  assert.equal(credit(), plain);
  for (const [view, words] of [['control', climate('Control')], ['rock', plain], ['co2', climate('Pure CO2')]]) {
    setProximaView(view);
    while (stepProximaClimate(.05));
    assert.equal(credit(), words, view);
  }
  assert.equal(captionOf(world(mesh), closeTo(mesh)).slug, 'proxima-b');
});

test('Real stars are credited where they stand', () => {
  const scene = new T.Scene(), sun = vec(.53, .0013, 0), sets = createStarSets(scene, { sun, root: '' }), clouds = owners(scene);
  assert.equal(clouds.length, 3);
  for (const cloud of clouds) {
    const sky = cloud.name.includes('direction only');
    cloud.geometry.setAttribute('position', new T.Float32BufferAttribute([.1, 0, 0, 0, .1, 0, 0, 0, -.1, 0, 0, .1, -.1, 0, 0], 3));
    cloud.visible = true;
    cloud.material.uniforms.uFade.value = 1;
    // The file counts from the Sun. The cloud stands around it, and the directions follow the camera.
    cloud.updateWorldMatrix(true, true);
    assert.ok(sky || ballsOf(cloud, { still: !sky })[0].center.distanceTo(sun) < .1, cloud.name);
    table(cloud.name, cloud, { surrounds: sky, fade: value => { cloud.material.uniforms.uFade.value = value; } });
    const at = sky ? vec(5, 5, 5) : sun.clone().add(vec(0, 0, 1));
    assert.equal(said(cloud, look(at, at.clone().add(vec(0, 0, -1))))[0].data, GAIA);
    cloud.geometry.setDrawRange(2, 1);
    assert.ok(!said(cloud, look(at, at.clone().add(vec(0, 0, 1)))).length, 'no star of ' + cloud.name + ' in this direction');
  }
  sets.dispose();
});

test('A new report needs a place in this list and a row above', async () => {
  // The number of reports in each file.
  const known = {
    'black-hole-stage.js': 1, 'engine.js': 6, 'local-group.js': 2, 'proxima-climate.js': 1, 'scene-cosmic.js': 6, 'scene-hypotheses.js': 1, 'scene-nebulae.js': 1,
    'scene-solar.js': 15, 'scene-solar-fx.js': 1, 'solar-moons.js': 1, 'stage-alpha-cen.js': 1, 'stage-scale-giants.js': 2, 'star-sets.js': 1, 'survey-field.js': 3, 'virgo-field.js': 2,
    'charted-galaxies.js': 1 // The row for this one is in test-charted-galaxies.mjs, which has a worker for the model.
  }, found = {};
  for (const name of (await readdir(new URL('src/', root))).filter(name => name.endsWith('.js') && !['picture-caption.js', 'hud.js'].includes(name))) { // hud.js speaks to screen readers
    const source = (await text('src/' + name)).replace(/const say = [^\n]*/, ''), count = source.match(/userData\.shows ?= ?(?!=)|\bsay\(/g)?.length;
    if (count) found[name] = count;
  }
  assert.deepEqual(found, known);
});
