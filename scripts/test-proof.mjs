// "How do we know?": every layer that the app can draw states one class and one source.
// Run with node --test scripts/test-proof.mjs without a browser or asset downloads.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { firstData } from './first-catalogue.mjs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SOURCES, bodyLayer, captionOf, earthLayer, pagesOf, partsIn, withHeights } from '../src/picture-caption.js';
import { ballsOf, pointInFrame, sightOf } from '../src/picture-sight.js';
import { and, classesOf, proofOf, starsOf } from '../src/proof.js';
import { CLASSES, FROM, OUTLINE, OWN, drawn, measured, rebuilt, skyProof, supposed } from '../src/proof-sources.js';
import { VENUS_VIEWS } from '../src/planet-views.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { ringLayer } from '../src/saturn-rings.js';
import { CLASS_TITLES, DWELL, GRACE, createAsk, createProofLine, wordsOf } from '../src/proof-line.js';

const hooks = registerHooks({ resolve: (name, context, next) => name.startsWith('/saltkit/')
  ? { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true } : next(name, context) });
const previous = globalThis.window;
globalThis.window ??= {};
const { createSolarScene } = await import('../src/scene-solar.js');
const { SUN_POS, SUN_RADIUS } = await import('../src/solar-light.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { createCosmicScene } = await import('../src/scene-cosmic.js');
const { createHypothesisStage } = await import('../src/scene-hypotheses.js');
const { SCALE_GIANTS_LANDMARK, SCALE_GIANTS_LIST } = await import('../src/stage-scale-giants.js');
const { createSurveyField } = await import('../src/survey-field.js');
const cosmicProofs = await import('../src/proof-cosmic.js');
const { GIANTS, REFERENCES } = await import('../src/proof-giants.js');
const { NEIGHBOURS } = await import('../src/local-group.js');
const { buildNebulaeGroup } = await import('../src/scene-nebulae.js');
const { getGlobalStarFilter, setGlobalStarFilter } = await import('../src/star-assets.js');
const { isActiveNucleus } = await import('../src/stellar-surface.js');
const { starProof } = await import('../src/proof-causes.js');
const { MAP_FILTERS, normalizeWalkableStars } = await import('../src/pk1895-data.js');
const { DIM, FLOOR, createProofMode } = await import('../src/proof-mode.js');
const { Recede, recedeFragment } = await import('/saltkit/engine/recede.js');
const { attachPointTriangles } = await import('/saltkit/engine/point-triangles.js');
const { evenPoints, steadyPoints } = await import('/saltkit/engine/steady-marks.js');
const climate = await import('../src/proxima-climate.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const root = new URL('../', import.meta.url);
const text = async path => (await readFile(path.startsWith('data/') ? firstData(path) : new URL(path, root), 'utf8')).replaceAll('\r\n', '\n');
const part = (source, from, to) => { const i = source.indexOf(from), j = source.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return source.slice(i, j); };
const vec = (...at) => new T.Vector3(...at);
function look(from, to) {
  const camera = new T.PerspectiveCamera(50, 16 / 9, 1e-4, 1e7);
  camera.position.copy(from);
  camera.lookAt(to);
  camera.updateMatrixWorld();
  return camera;
}

// One class, words, and a source with a page. Only a drawing may come from the documentary itself.
const PROSE = [/[\u2013\u2014]/, /\b(I|me|my|we|us|our)\b/i, /\s{2}/, /undefined|NaN|\[object/];
function checkProof(proof, where) {
  assert.ok(proof, where + ' states no class');
  assert.ok(CLASSES[proof.is], where + ' has one of the four classes');
  assert.ok(proof.what?.length > 1, where + ' has words');
  assert.ok(proof.from.length > 0, where + ' names a source');
  for (const { label, url } of proof.from) {
    assert.ok(label, where + ' names a source');
    assert.ok(url?.startsWith('https://') || proof.is === 'drawn' && label === OWN.label, `${where} links ${label}`);
  }
  // A sentence may hold several layers, so a note names what it speaks of.
  if (proof.note) assert.doesNotMatch(proof.note, /^(its?|they|their)\b/i, where);
  for (const words of [proof.what, proof.note, proof.stars?.rule].filter(Boolean)) for (const rule of PROSE) assert.doesNotMatch(words, rule, where);
  if (proof.stars && !proof.stars.made) {
    assert.ok(proof.stars.name && (proof.stars.parts?.length || proof.stars.rule), where + ' names its stars');
    for (const [number, word] of proof.stars.parts ?? []) assert.ok(number > 0 && word, `${where}: ${number} ${word}`);
  }
}

// These surround the camera or fill the screen. Everything else says where it stands, because a layer
// that says nothing counts as everywhere and is named even behind the camera.
const EVERYWHERE = [/Interplanetary speed streaks$/, /A possible continuation beyond the observable universe$/, /Schwarzschild lens$/, /Checked stars of this study, direction only$/, /Microlensing Paczynski Field$/];

// What the renderer remembers of an object from its first draw. The app draws every hidden layer once while it starts,
// also one whose file arrives much later, and never asks again how large it is.
const drawnOnce = scene => scene.traverse(object => {
  const owner = object.boundingSphere === undefined ? object.geometry : object;
  if (owner && !owner.boundingSphere) owner.computeBoundingSphere();
});

const able = new Recede();
// Everything that a scene can draw, on screen or not. A part speaks for itself or its nearest parent does.
// Two classes never share a material: only a whole material can step back.
function checkScene(name, scene, camera, each = () => {}) {
  const found = new Set(), worn = new Map();
  scene.updateMatrixWorld(true);
  (function walk(object, owner, seen) {
    seen &&= object.visible;
    if (object.userData.shows || object.userData.proof) owner = object;
    if (object.isMesh || object.isLine || object.isPoints || object.isSprite) {
      const where = `${name}: ${object.name || object.parent?.name || object.type} / ${[object.material].flat().map(material => material.name || material.type)}`;
      // What cannot step back would stay bright beside every answer.
      assert.equal(able.keepsLight(object), false, where + ' cannot step back');
      for (const { isShaderMaterial, fragmentShader } of [object.material].flat()) if (isShaderMaterial) assert.equal(recedeFragment(fragmentShader)?.match(/\bvoid main\(\)/g)?.length, 1, where + ' has no main function that can be dimmed');
      const { shows, proof } = owner?.userData ?? {}, value = one => typeof one === 'function' ? one(camera) : one, own = value(proof);
      const layers = [value(shows)].flat().filter(Boolean).filter(layer => !layer.of || layer.of.includes(object)).concat(own ? { ...own.at, proof: own } : []);
      const said = own ? [own] : layers.map(layer => layer.proof);
      assert.ok(said.length, where + ' says nothing');
      // The giants that are not chosen are hidden and speak with the words of the chosen one.
      if (seen || !name.startsWith('Giants')) for (const material of [object.material].flat()) {
        const { is, place } = worn.get(material) ?? worn.set(material, { is: layers[0].proof?.is, place: where }).get(material);
        assert.equal(layers[0].proof?.is, is, `${where} shares its material with ${place}`);
      }
      // A smooth line is a band of triangles, and still no body that the rest of the picture is measured against.
      if (object.geometry.attributes.saltLineEnd) assert.ok(layers.length && layers.every(({ thin }) => thin), where + ' is a line and does not say so');
      for (const layer of layers) if (!layer.proof?.back && !EVERYWHERE.some(words => words.test(where))) {
        const balls = ballsOf(object, { centre: owner.getWorldPosition(vec()), ...layer });
        assert.ok(balls.every(({ radius }) => Number.isFinite(radius)), where + ' does not say where it stands');
        assert.ok(balls.every(ball => !ball.isEmpty()), where + ' counts as empty and is never named');
      }
      for (const statement of said) { checkProof(statement, where); found.add(statement.is); each(statement, object); }
    }
    for (const child of object.children) walk(child, owner, seen);
  })(scene, null, true);
  return found;
}

const model = () => ({ scene: new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ name: 'model' }))) });
const bytesOf = async path => { const bytes = await readFile(new URL(path.replace(/^(\.?\/)?(assets\/)?/, 'assets/'), root)); return Uint8Array.from(bytes).buffer; };
const asset = async url => { try { return new Response(await readFile(new URL(String(url).match(/(assets|data)\/(?!.*(assets|data)\/).*$/)[0], root))); } catch { return new Response(null, { status: 404 }); } };
function mocks(t) {
  t.mock.method(GLTFLoader.prototype, 'load', (path, done) => done(model()));
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => model());
  t.mock.method(T.TextureLoader.prototype, 'load', (url, done) => { const map = new T.Texture({ width: 2, height: 1 }); done?.(map); return map; });
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => new T.Texture({ width: 2, height: 1 }));
  t.mock.method(globalThis, 'fetch', asset);
  t.mock.method(console, 'warn', () => {});
}

test('Every layer of the Solar System, Earth and Gaia states a class and a source', async t => {
  mocks(t);
  const camera = look(vec(0, 40, -100), vec(0, 0, 100)), size = new T.Vector2(1280, 720);
  const solar = await createSolarScene({ lean: true, load: async () => new T.Texture() });
  t.after(() => solar.dispose?.());
  await Promise.all(['juno', 'cassini', 'parker', 'iss', 'tess', 'jwst', 'roman', 'bennu', 'rosetta', 'voyager'].map(solar.prepareBodyView));
  for (const free of [true, false]) {
    solar.update(.5, 30, { camera, dimensions: size, free });
    const found = checkScene('Solar System', solar.scene, camera);
    // No globe is a measurement. The sky behind them comes from the engine.
    assert.deepEqual([...found].sort(), ['drawn', 'rebuilt']);
  }
  solar.update(.5, 30, { camera, dimensions: size, free: true });
  // The renderer draws a comet from any distance. It is named only where somebody can find it, and it keeps its class.
  // Beside other bodies a far comet would only be one of "more", so it stands alone here.
  for (const key of ['halley', 'comet67p']) {
    const { proof } = bodyLayer(key), comet = [];
    solar.scene.updateMatrixWorld(true);
    solar.scene.traverse(object => { if (object.userData.proof?.what === proof.what) comet.push(object); });
    assert.equal(comet.length, 1, key);
    const others = solar.scene.children.filter(child => child.visible && !child.getObjectById(comet[0].id));
    for (const other of others) other.visible = false;
    const at = comet[0].getWorldPosition(vec()), names = away => { const camera = look(at.clone().add(vec(0, 0, away)), at);
      assert.ok([...classesOf(solar.scene, camera)].some(([object, is]) => is === proof.is && comet[0].getObjectById(object.id)), key + ' keeps its class');
      return proofOf(solar.scene, camera).classes.map(({ sentence }) => sentence).join(' ').includes(proof.what); };
    assert.deepEqual([20, 2e4].map(names), [true, false], key);
    for (const other of others) other.visible = true;
  }
  // Beside the measured rings of Saturn, what is said about drawn rings names other rings.
  const measuredRings = ringLayer(true).proof.what, drawnRings = [];
  solar.scene.traverse(({ name, userData }) => { if (typeof userData.shows === 'object' && / rings?\b/.test(userData.shows.proof?.what)) drawnRings.push([name, userData.shows.proof]); });
  assert.equal(drawnRings.length, 2);
  for (const [name, { what, note }] of drawnRings) { assert.notEqual(what, measuredRings, name); assert.ok(!note || note.includes(what), name + ': ' + note); }
  // On a small device the spacecraft is drawn in the view itself, otherwise in a picture of its own with smooth edges.
  const [s, large] = await Promise.all([true, false].map(async lean => {
    const s = await createEarthGaiaScene({ lean, load: async () => new T.Texture() });
    t.after(() => s.dispose());
    Function('s', 'solar', 'bodyLayer', 'earthLayer', part(await text('src/engine.js'), 'const say = (object, shows)', 'stage.own(s);'))(s, solar, bodyLayer, earthLayer);
    checkScene('Earth and Gaia', s.scene, camera);
    return s;
  }));
  for (const [scene, smooth] of [[s, false], [large, true]]) {
    scene.update(.8, 30, { camera, dimensions: size });
    scene.scene.updateMatrixWorld(true);
    const at = scene.gaiaGroup.getWorldPosition(vec()), near = look(at.clone().add(vec(0, 0, 2)), at), craft = scene.scene.getObjectByName('Gaia spacecraft'), picture = scene.scene.getObjectByName('Smooth edges');
    // The renderer picks the level of detail like this.
    craft.update(near);
    const classes = classesOf(scene.scene, near);
    assert.equal(!!picture, smooth);
    // The parts step back in their own picture. If that picture stepped back as well, they would do it twice.
    const parts = [...classes].filter(([object]) => craft.getObjectById(object.id));
    assert.deepEqual([parts.length, parts.every(([, is]) => is === 'drawn'), classes.has(picture)], [2, true, false]);
    assert.match(proofOf(scene.scene, near).classes.find(({ is }) => is === 'drawn').sentence, /Gaia/);
  }
  // The borders of Europe are large enough to stand alone, so the globe steps back all the way.
  const above = look(vec(...s.europeView.p), vec(...s.europeView.t));
  s.update(.68, 30, { camera: above, dimensions: size, free: true });
  // Its picture comes from a canvas, which this test does not have.
  const borders = s.scene.getObjectByName('ESA Europe Borders Patch');
  borders.visible = true;
  borders.material.opacity = 1;
  s.scene.updateMatrixWorld(true);
  assert.deepEqual(proofOf(s.scene, above).classes.map(({ is, slight }) => [is, slight]), [['rebuilt', false], ['drawn', false]]);
});

// The renderer never leaves out these two. The orbits reach far beyond the Sun, its arches of gas do not.
test('The orbits are named wherever they are in the frame, and the arches of gas only with the Sun', async t => {
  mocks(t);
  const filter = getGlobalStarFilter();
  const dimensions = new T.Vector2(1280, 720), solar = await createSolarScene({ lean: true, load: async () => new T.Texture() });
  t.after(() => { setGlobalStarFilter(filter); solar.dispose?.(); });
  setGlobalStarFilter('halpha');
  const words = (from, to) => {
    const camera = look(from, to);
    camera.far = 1e5;
    camera.updateProjectionMatrix();
    for (const step of [solar.update, solar.before]) step(.5, 30, { camera, dimensions, free: true });
    solar.scene.updateMatrixWorld(true);
    const parts = partsIn(solar.scene, camera, true), sight = sightOf([...parts.keys()], camera);
    return [...parts].filter(([layer, objects]) => layer.proof && sight.adds(layer, objects)).map(([layer]) => layer.proof.what);
  };
  const orbits = 'the orbits of the planets', arches = 'the arches of gas', R = SUN_RADIUS;
  const [facing, outside, beyond] = [[vec(0, 3 * R, 20 * R), vec()], [vec(0, 3 * R, 20 * R), vec(0, 0, 60 * R)], [vec(0, 0, 9e4), vec(0, 0, 1.8e5)]].map(([from, to]) => words(from.add(SUN_POS), to.add(SUN_POS)));
  assert.deepEqual([orbits, arches].map(what => facing.includes(what)), [true, true]);
  assert.deepEqual([orbits, arches].map(what => outside.includes(what)), [true, false], 'the Sun is behind the camera');
  assert.deepEqual([orbits, arches].map(what => beyond.includes(what)), [false, false], 'everything is behind the camera');
});

test('Every layer of the galaxy and the cosmic web states a class and a source', async t => {
  mocks(t);
  const camera = look(vec(0, 2, 6), vec()), cosmic = await createCosmicScene({ lean: true, cases: [] });
  t.after(() => cosmic.dispose?.());
  await cosmic.preloadCmb();
  drawnOnce(cosmic.scene);
  assert.deepEqual(await Promise.all([cosmic.starSets.load('gaia'), cosmic.starSets.load('study')]), [true, true]);
  const cases = [{ id: 'a', isShowcase: true }, { id: 'b' }, { id: 'c', is_benchmark_only: true }];
  cosmic.setWalkableStars(cases);
  // Each star of the film has had its turn.
  cosmic.scene.traverse(({ material }) => { if (material?.uniforms?.uReveal) material.uniforms.uReveal.value = 1; });
  const found = checkScene('Milky Way', cosmic.scene, camera);
  for (const is of ['measured', 'rebuilt', 'drawn']) assert.ok(found.has(is), is);
  // The surveys hang on the same scene once their tables have arrived.
  const sky = new T.Group(), survey = createSurveyField(sky, './assets/cosmos/', { details: true, colours: true, steady: steadyPoints, even: evenPoints, pointTriangles: attachPointTriangles });
  t.after(() => survey.dispose());
  await survey.ensure();
  while (survey.sorting) await new Promise(done => setTimeout(done, 5));
  assert.ok(sky.children.length > 2);
  // Points speak only while one of them is in the frame, so the camera stands outside all of them.
  const outside = look(vec(0, 0, 1e6), vec());
  checkScene('Surveys', sky, outside);
  // The large ones are drawn as triangles by a mesh below them. This mesh is what steps back, with the words of its points.
  for (const child of sky.children) for (const uniform of ['uGain']) if (child.material?.uniforms[uniform]) child.material.uniforms[uniform].value = 1;
  sky.traverse(object => { object.visible = true; });
  const clouds = sky.children.filter(object => object.isPoints && object.layers.mask === 0), classes = classesOf(sky, outside);
  assert.equal(clouds.length, 2);
  for (const cloud of clouds) assert.deepEqual([cloud, cloud.children[0]].map(object => classes.get(object)), [undefined, 'measured'], cloud.name);
});

test('Every stage states a class and a source, and an unknown cause is a hypothesis', async t => {
  mocks(t);
  const stage = await createHypothesisStage({ lean: true }), camera = look(vec(0, 0, 9), vec()), dimensions = new T.Vector2(1280, 800);
  t.after(() => stage.dispose());
  const study = { source_id: '1', publicId: 'star' };
  stage.root.userData.shows = () => ({ key: 'case', proof: starProof(study, 'star') });
  checkScene('Stages', stage.scene, camera);
  for (const stageType of ['observed', 'dust-disk', 'dust-cloud', 'plateau-eclipse', 'white-dwarf-debris', 'be-star-envelope', 'brightening-outburst', 'microlensing', 'eclipsing-binary',
    'exoplanet-transit', 'starspot-rotation', 'pulsating-star', 'triple-system', 'quadruple-system', 'tilting-orbit', 'hot-companion', 'dust-ring', 'worlds-collide', 'breaking-planet', 'comet-swarm']) {
    stage.setCase({ ...study, id: 'x', stageType });
    stage.update(.5, 1, { camera, dimensions });
    stage.scene.updateMatrixWorld(true);
    const parts = new Set(classesOf(stage.scene, camera).values());
    assert.ok(parts.has('supposed'), stageType + ' is a hypothesis');
    assert.ok(!parts.has('measured'), stageType + ' measured nothing around the star');
  }
});

// A stage that forgets its statement must not borrow the one of the star, and a reference not the one of the giant.
test('Every stage, every part of a cause and every reference of a giant speaks for itself', async t => {
  mocks(t);
  const stage = await createHypothesisStage({ lean: true }), camera = look(vec(0, 0, 9), vec()), dimensions = new T.Vector2(1280, 800);
  t.after(() => stage.dispose());
  const study = { source_id: '1', publicId: 'star' }, host = starProof(study, 'star'), said = new Map();
  stage.root.userData.shows = () => ({ key: 'case', proof: host });
  const stages = stage.getPrewarmItems();
  assert.equal(stages.length, 26);
  // At home the Sun is the open case itself, and the open case speaks for its disc.
  stages.find(({ key }) => key === 'solar-home').object.getObjectByName('The Sun (Sol) Body').userData.proof = host;
  for (const { key, object } of stages) {
    said.set(key, new Set());
    checkScene('Stage ' + key, object, camera, ({ what }) => said.get(key).add(what));
  }
  // Parts of a cause are found by their name. A new name would make them silent.
  for (const [key, what] of [['observed', 'an unknown source of more light'], ['dust-disk', 'a companion with rings'], ['plateau-eclipse', 'star'], ['eclipsing-binary', 'the orbit lines']])
    assert.ok(said.get(key).has(what), key + ' has ' + what);
  // No stage has stars of its own that are real, except those around Sagittarius A*. Wherever stars are drawn, the line says so.
  for (const { key } of stages.slice(1)) {
    // Nobody asks for the stage of a plain light curve by its own name.
    const stageType = key === 'observed' ? 'single-dip' : key;
    stage.setCase({ ...study, id: 'x', stageType });
    stage.update(.5, 1, { camera, dimensions });
    stage.scene.updateMatrixWorld(true);
    assert.equal(stage.stageKeyFor({ stageType }), key);
    assert.match(starsOf([...partsIn(stage.scene, camera, true).keys()].map(layer => layer.proof).filter(Boolean)), /stars here are generated/, key);
  }
  stage.setCase(SCALE_GIANTS_LANDMARK);
  // Earth may still wait for its map here.
  const own = { earth: [earthLayer(true), earthLayer(false, false)].map(({ proof }) => proof.what), jup: [bodyLayer('jupiter').proof.what] }, used = new Set(['guides']);
  for (const { id, refs } of SCALE_GIANTS_LIST) {
    stage.setStageFocus(id, { instant: true });
    // Telescope images take a few turns to arrive. Until then an outline holds their place.
    const waits = () => { stage.update(.5, 1, { camera, dimensions }); let missing = false;
      stage.scene.traverse(({ userData: { shows } }) => { if (typeof shows === 'function' && shows(camera)?.proof === OUTLINE) missing = true; }); return missing; };
    for (let turn = 0; waits() && turn < 200; turn++) await new Promise(done => setTimeout(done));
    const heard = new Map();
    checkScene('Giants ' + id, stage.scene, camera, (proof, object) => heard.set(proof, [...heard.get(proof) ?? [], object]));
    if (!['jupiter', 'sun'].includes(id)) checkProof(GIANTS[id], id);
    // A ring and a pin are lines and dots for comparison. Everything else is a thing of its own.
    for (const ref of refs.filter(({ type }) => type !== 'ring' && type !== 'pin')) {
      const where = `${id}: ${ref.id}`, words = own[ref.id] ?? [REFERENCES[ref.id]?.what];
      assert.ok(words[0], where + ' has no statement');
      assert.ok([...heard.keys()].some(({ what }) => words.includes(what)), where + ' is not named');
      used.add(ref.id);
    }
    // Nothing that stands beside the giant is called by its name.
    const beside = heard.get(REFERENCES.guides)?.[0]?.parent;
    for (const object of heard.get(GIANTS[id]) ?? []) for (let above = object; above; above = above.parent) assert.notEqual(above, beside, id + ' speaks for a reference');
  }
  assert.deepEqual(Object.keys(REFERENCES).filter(id => !used.has(id)), [], 'a statement that nobody uses');
});

// Whatever the app draws in the place of a missing file is a drawing, and so are its words. These few layers need no
// file, because their measurements stand in the code. Everything else that calls itself a measurement or a
// reconstruction while nothing can be loaded speaks with the class of a file that is not there.
const NEEDS_NO_FILE = [/^the whole Milky Way$/, /^the bridge between the Magellanic Clouds$/, /^the galaxies and clusters of (Quipu|the Sloan Great Wall)$/, /^the orbits$/, /^the orbits of \d+ stars$/];
const KNOWN_DWARFS = [...NEIGHBOURS.values()].filter(({ id }) => !['LMC', 'SMC', 'M31', 'M33'].includes(id)).map(({ name }) => name);
test('What is drawn while a file is missing never has the class of the file', async t => {
  const offline = () => { throw Error('offline'); }, fail = (url, done, progress, failed) => { failed?.(Error('offline')); };
  t.mock.method(GLTFLoader.prototype, 'load', fail);
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => offline());
  t.mock.method(T.TextureLoader.prototype, 'load', fail);
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => offline());
  t.mock.method(globalThis, 'fetch', async () => offline());
  t.mock.method(console, 'warn', () => {});
  const size = new T.Vector2(1280, 720), wrong = new Set(), outlined = new Set();
  let layers = 0;
  const read = (where, scene, camera) => {
    scene.updateMatrixWorld(true);
    for (const [{ proof, light }] of partsIn(scene, camera, true)) if (proof && light > 0) {
      layers++;
      if (proof.what === OUTLINE.what) outlined.add(where);
      const free = NEEDS_NO_FILE.some(words => words.test(proof.what)) || KNOWN_DWARFS.some(name => proof.what.endsWith(name));
      if (['measured', 'rebuilt'].includes(proof.is) && !free) wrong.add(`${where}: ${proof.what} (${proof.is})`);
    }
  };
  // The nebulae in free flight, each from close by.
  const nebulae = buildNebulaeGroup();
  t.after(() => nebulae.dispose());
  for (const { spec } of nebulae.items) {
    const at = vec(spec.x, spec.y, spec.z), camera = look(at.clone().add(vec(0, 0, 2 * spec.widthUnits)), at);
    nebulae.update(1, camera, ...camera.position.toArray(), true);
    read('nebula ' + spec.id, nebulae.group, camera);
  }
  assert.equal(outlined.size, nebulae.items.length, 'every nebula has its outline');
  // Every giant with what stands beside it.
  const stage = await createHypothesisStage({ lean: true }), camera = look(vec(0, 0, 9), vec());
  t.after(() => stage.dispose());
  stage.root.userData.shows = () => ({ key: 'case', proof: starProof({ source_id: '1' }, 'star') });
  for (const { key, object } of stage.getPrewarmItems()) if (key !== 'scale-giants') read('stage ' + key, object, camera);
  stage.setCase(SCALE_GIANTS_LANDMARK);
  for (const { id, refs, visual } of SCALE_GIANTS_LIST) {
    stage.setStageFocus(id, { instant: true });
    stage.update(.5, 1, { camera, dimensions: size });
    read('giant ' + id, stage.scene, camera);
    if (visual.tex || refs.some(({ type }) => type === 'orion')) assert.ok(outlined.has('giant ' + id), id + ' has its outline');
  }
  // The Solar System, Earth and Gaia, and the galaxy with everything around it.
  const solar = await createSolarScene({ lean: true, load: async () => offline() });
  t.after(() => solar.dispose?.());
  for (const free of [true, false]) { solar.update(.5, 30, { camera, dimensions: size, free }); read('Solar System', solar.scene, camera); }
  const s = await createEarthGaiaScene({ lean: true, load: async () => offline() });
  t.after(() => s.dispose());
  Function('s', 'solar', 'bodyLayer', 'earthLayer', part(await text('src/engine.js'), 'const say = (object, shows)', 'stage.own(s);'))(s, solar, bodyLayer, earthLayer);
  s.update(.68, 30, { camera, dimensions: size, free: true });
  read('Earth and Gaia', s.scene, camera);
  const cosmic = await createCosmicScene({ lean: true, cases: [] });
  t.after(() => cosmic.dispose?.());
  read('Milky Way', cosmic.scene, look(vec(0, 2, 6), vec()));
  assert.ok(layers > 200, layers + ' layers');
  assert.deepEqual([...wrong], []);
});

// Gaia measured the direction of every source of the study. Its place needs a good distance, and not every source is a star.
test('A source with an uncertain distance has a measured direction and no measured place', async () => {
  const manifest = JSON.parse(await text('data/manifest.json')), json = async file => JSON.parse(await text('data/' + file));
  const stars = normalizeWalkableStars(await json(manifest.walkableFile), await json(manifest.showcaseMetaFile)).all1915, count = { near: 0, far: 0, nuclei: 0 };
  for (const star of stars) for (const filter of ['true', 'halpha', 'coronagraph']) {
    const { is, note } = starProof(star, 'a source', filter), nucleus = isActiveNucleus(star);
    assert.equal(is, 'drawn');
    assert.equal(/\bplace\b/.test(note), !star.distUncertain, star.distLabel + ': ' + note);
    assert.equal(/\bstar\b|surface/.test(note), !nucleus, note);
    if (nucleus) assert.match(note, /direction and colour.*drawn as a point/); else assert.match(note, /^The (place|direction)( and colour)? of the star is|^The (place|direction) and colour of the star are/);
    count[nucleus ? 'nuclei' : star.distUncertain ? 'far' : 'near']++;
  }
  assert.ok(count.near > 3000 && count.far > 300 && count.nuclei >= 3, JSON.stringify(count));
});

test('Under a filter no star claims that its colour was measured', async t => {
  t.after(() => setGlobalStarFilter('true'));
  const stage = await createHypothesisStage({ lean: true }), camera = look(vec(0, 0, 10), vec());
  t.after(() => stage.dispose());
  const { object } = stage.getPrewarmItems().find(({ key }) => key === 'triple-star');
  // The open case speaks through the engine, which hands over the filter of the moment.
  assert.match(await text('src/engine.js'), /proof: starProof\(activeCaseObj, [^\n]*, getGlobalStarFilter\(\)\), data:/);
  for (const [filter, light] of [['true', null], ['halpha', /hydrogen is drawn/], ['coronagraph', /faint light around .* (is|are) drawn/]]) {
    setGlobalStarFilter(filter);
    const notes = new Set([starProof({ source_id: '1' }, 'a star', filter).note]);
    checkScene('Alpha Centauri', object, camera, ({ what, note }) => { if (/^(Alpha Centauri [AB]|Proxima Centauri)$/.test(what)) notes.add(note); });
    assert.equal(notes.size, 2, filter);
    for (const note of notes) { assert.equal(/colour/.test(note), light === null, note); if (light) assert.match(note, light); }
  }
});

test('The open star, the sky and every map name a page', async () => {
  for (const [name, one, page] of [['a star of the study', { source_id: '1' }, FROM.study], ['Sagittarius A*', { isContext: true, stageType: 'black-hole' }, FROM.eht],
    ['a black hole of Gaia', { isContext: true, source_id: '2', bhNum: 3, stageType: 'black-hole' }, FROM.gaiaHoles], ['Alpha Centauri', { isContext: true, stageType: 'triple-star' }, FROM.nearStars]]) {
    const proof = starProof(one, name);
    checkProof(proof, name);
    assert.equal(proof.is, 'drawn');
    assert.equal(proof.from[0], page);
  }
  const engine = await text('src/engine.js'), sky = { root: new T.Group() }, stage = { scene: 1 }, hypotheses = { scene: 2 }, open = { id: 'ALPHA_CEN' };
  Function('sky', 'stage', 'hypotheses', 'activeCaseObj', 'skyProof', part(engine, '  sky.root.userData.shows = ', '\n\n'))(sky, stage, hypotheses, open, skyProof);
  checkProof(sky.root.userData.shows().proof, 'the sky');
  assert.ok(!sky.root.userData.shows().proof.note);
  // The same sky stands behind another star. There it says where its map was made.
  stage.scene = 2;
  assert.match(sky.root.userData.shows().proof.note, /as seen from Earth/);
  assert.equal(sky.root.userData.shows().proof.is, 'measured');
  // Behind the orbits around Sagittarius A* it is a backdrop.
  open.id = 'SGR_A';
  checkProof(sky.root.userData.shows().proof, 'the sky at the centre');
  assert.equal(sky.root.userData.shows().proof.is, 'drawn');
  for (const [key, credit] of Object.entries(SOURCES)) {
    const pages = [pagesOf(credit, key)].flat();
    assert.ok(pages.length && pages.every(page => page?.url), key);
  }
  for (const view of Object.values(VENUS_VIEWS)) assert.ok([pagesOf(view.credit, 'venus')].flat().every(page => page?.url));
});

// The info panels follow the same rule. What an instrument recorded is a measurement. A globe, an orbit or a sky made from it is not.
test('A mapped globe and a fitted orbit are reconstructions, and the words say that the images are real', async t => {
  const is = (...body) => bodyLayer(...body).proof.is, craft = ['parker', 'iss', 'tess', 'jwst', 'roman', 'rosetta', 'juno', 'cassini', 'voyager', 'gaia'];
  const camera = look(vec(0, 0, 10), vec()), read = (...proofs) => proofOf(world(...proofs.map((proof, i) => ball(vec(2.5 * i - 2.5, 0, 0), 1 - i / 10, proof))), camera).classes;
  const models = [...craft, 'bennu', 'comet67p', 'halley'], mapped = Object.keys(SOURCES).filter(key => !models.includes(key));
  assert.ok(mapped.length > 28 && mapped.includes('deimos') && mapped.includes('sun'));
  for (const key of [...mapped, 'venus']) {
    assert.equal(is(key), 'rebuilt', key);
    assert.equal(is(key, false), 'drawn', key + ' without its map');
    const [{ notes }] = read(bodyLayer(key).proof);
    assert.match(notes.join(' '), /^Real (spacecraft|telescope|telescope and spacecraft|satellite) images on a modelled globe in simulated light|real spacecraft images|NASA images/, key);
  }
  for (const key of models) for (const real of [true, false]) assert.equal(is(key, real), 'drawn', key);
  assert.deepEqual(['natural', 'ultraviolet', 'radar'].map(view => is('venus', true, view)), ['rebuilt', 'rebuilt', 'measured']);
  assert.deepEqual(['true', 'halpha', 'coronagraph'].map(view => is('sun', true, view)), ['rebuilt', 'drawn', 'drawn']);
  for (const gap of [true, false]) assert.equal(earthLayer(true, true, gap).proof.is, 'rebuilt');
  // Several globes share one sentence, and each unseen part is told once.
  assert.deepEqual(read(...['jupiter', 'triton', 'io'].map(key => bodyLayer(key).proof))[0].notes, ['Real telescope and spacecraft images on modelled globes in simulated light, with unseen parts of Triton filled in.', 'The colours of Jupiter are strengthened.']);
  assert.deepEqual(read(bodyLayer('uranus').proof)[0].notes, ['Real telescope images on a modelled globe in simulated light.', 'The south of Uranus was out of sight and is filled in.']);
  // Measured heights hide no gap, and the map of Deimos has one too.
  assert.deepEqual(read(withHeights('moon', bodyLayer('moon')).proof)[0].notes, ['Real spacecraft images on a modelled globe in simulated light, with unseen parts of the Moon filled in.', 'The heights of the Moon are measured.']);
  assert.match(read(bodyLayer('deimos').proof)[0].notes.join(' '), /a gap in the north filled in/);
  // Real clouds make no globe. Without the map of the ground it stays a stand-in, and the words say what is real on it.
  const cloudy = earthLayer(true, false).proof;
  checkProof(cloudy, 'clouds on a plain globe');
  assert.deepEqual([cloudy.is, cloudy.from], ['drawn', [FROM.clouds]]);
  assert.match(cloudy.note, /plain globe stands in.*clouds on it come from a satellite/);
  assert.deepEqual(Object.fromEntries(['phoenixa', 'hercrb', 'sgra', 'ic1101', 'tarantula', 'condor', 'quipu', 'sloan'].map(id => [id, GIANTS[id].is])),
    { phoenixa: 'supposed', hercrb: 'supposed', sgra: 'drawn', ic1101: 'drawn', tarantula: 'measured', condor: 'measured', quipu: 'measured', sloan: 'measured' });

  mocks(t);
  const stage = await createHypothesisStage({ lean: true }), classes = new Map();
  t.after(() => stage.dispose());
  stage.root.userData.shows = () => ({ key: 'case', proof: starProof({ isContext: true, stageType: 'triple-star' }, 'star') });
  for (const { key, object } of stage.getPrewarmItems().filter(({ key }) => ['triple-star', 'black-hole'].includes(key))) checkScene(key, object, camera, ({ what, is }) => classes.set(what, [...classes.get(what) ?? [], is]));
  const only = what => { const found = [...classes].filter(([words]) => what.test(words)).flatMap(([, list]) => list); assert.equal(new Set(found).size, 1, `${what}: ${found}`); return found[0]; };
  assert.equal(only(/^the orbits of \d+ stars$/), 'rebuilt');
  assert.equal(only(/^the orbits$/), 'rebuilt');
  assert.equal(only(/Proxima d$/), 'drawn');
  assert.equal(only(/Proxima c$/), 'supposed');
});

// The panels keep their classes in src/evidence-class.js. Every table there is read from the file itself, so a new
// table or a new key is compared as well, or the test fails. A table is every constant that holds entries by name,
// however it is written.
async function panelsOf() {
  const source = (await text('src/evidence-class.js')).replace(/from '\.\/([^']+)'/g, (all, file) => `from '${new URL('src/' + file, root)}'`);
  const names = [...source.matchAll(/^const ([A-Z_\d]+) = /gm)].map(([, name]) => name);
  const panels = await import('data:text/javascript,' + encodeURIComponent(`${source}\nexport const all = { ${names} };`));
  return { ...panels, tables: Object.fromEntries(Object.entries(panels.all).filter(([, value]) => typeof value === 'object' && !value.kind && !(value instanceof Set))) };
}
const KIND = { measured: 'measurement', rebuilt: 'reconstruction', supposed: 'hypothesis', drawn: 'illustration' };

test('Every panel names the class that the picture names', async t => {
  mocks(t);
  const { tables, solarEvidence, giantEvidence, alphaEvidence, nebulaEvidence, caseEvidence } = await panelsOf();
  const same = (panel, proof, where) => assert.equal(panel?.kind, KIND[proof?.is], `${where}: ${panel?.text} / ${proof?.what}`);
  const body = (key, real, view) => (key === 'earth' ? earthLayer(real, real, true) : bodyLayer(key, real, view)).proof;
  // With its map and without it. Two views have a map of their own, and nothing stands in for it. The points of a
  // neighbour galaxy are known only where a catalogue has its stars.
  const both = (key, view) => {
    for (const real of ['radar', 'cassini'].includes(view) ? [true] : [true, false]) {
      const panel = solarEvidence(key, real ? 'ready' : 'failed', view ?? 'true', view), proof = NEIGHBOURS.has(key) ? cosmicProofs.neighbour(key, { drawn: 9, known: real ? 9 : 0 }) : body(key, real, view);
      same(panel, proof, `${key} ${view ?? ''} ${real}`);
    }
  };
  const stage = await createHypothesisStage({ lean: true }), said = new Map();
  t.after(() => stage.dispose());
  stage.root.userData.shows = () => ({ key: 'case', proof: starProof({ isContext: true, stageType: 'triple-star' }, 'star') });
  for (const { key, object } of stage.getPrewarmItems()) if (['triple-star', 'black-hole'].includes(key)) checkScene(key, object, look(vec(0, 0, 10), vec()), proof => said.set(proof.what, proof));
  const part = words => { const found = [...said.values()].filter(({ what }) => words.test(what)); assert.ok(found.length && found.every(({ is }) => is === found[0].is), String(words)); return found[0]; };
  const WORLDS = { full: /^the orbits$/, ab: /^the orbits$/, a: /^Alpha Centauri A$/, b: /^Alpha Centauri B$/, proxima: /^Proxima Centauri$/, pd: /^Proxima d$/, s1: /S1$/, pc: /Proxima c$/ };
  const STATES = ['loading', 'stalled', 'failed', 'pole', 'open', 'plain'];
  assert.ok(Object.keys(tables).length > 12);
  for (const key of ['LMC', 'SMC', 'M31', 'M33']) assert.ok(Object.values(tables).some(table => Object.hasOwn(table, key)), key + ' is compared');
  for (const [name, table] of Object.entries(tables)) for (const [key, value] of Object.entries(table)) {
    const where = `${name}.${key}`;
    if (!value.kind) for (const view of Object.keys(value)) {
      if (view !== 'measured') both(key, view);
      else same(value[view], key === 'saturn' ? ringLayer(true).proof : withHeights(key, bodyLayer(key)).proof, where);
    } else if (STATES.includes(key)) {
      // What is not there proves nothing. Only the surface of the Sun shows once its disc is not covered.
      if (name === 'NO_CORONA' && key === 'open') same(value, body('sun', true), where);
      else assert.ok(['illustration', 'waiting', 'missing'].includes(value.kind), where);
    } else if (name === 'GIANTS') same(giantEvidence(key, 'ready', 'true'), GIANTS[key] ?? body(key, true), where);
    else if (name === 'ALPHA') same(alphaEvidence(key, 'true'), part(WORLDS[key]), where);
    // A filter hides the orbits. What remains are the stars.
    else if (name === 'ALPHA_FILTERED') same(alphaEvidence('full', key), part(/^Alpha Centauri [AB]$/), where);
    else if (name === 'MARKERS') same(solarEvidence('GIANT_POS_' + key), drawn('a marker'), where);
    else if (key.startsWith('CL_')) {
      // Decided so: the panel speaks of its marker, the line in the picture of the galaxies and clusters around it.
      assert.deepEqual([value.kind, cosmicProofs.CLUSTERS.is], ['illustration', 'measured'], where);
    } else both(key);
  }
  for (const view of ['true', 'halpha', 'coronagraph']) same(solarEvidence('sun', 'ready', view), body('sun', true, view), 'the Sun, ' + view);
  for (const key of Object.keys(SOURCES)) both(key);
  same(nebulaEvidence('ready'), cosmicProofs.imageProof('Orion Nebula', 'https://esahubble.org/images/'), 'a nebula');
  const hole = { isContext: true, kind: 'black-hole', stageType: 'black-hole', id: 'SGR_A' };
  same(caseEvidence(hole), starProof(hole, 'Sagittarius A*'), 'a black hole');
  same(caseEvidence(hole, { centre: 'orbits' }), part(/^the orbits of \d+ stars$/), 'the orbits around Sagittarius A*');
  same(caseEvidence({ bhMode: 'dormant' }), starProof({ isContext: true, source_id: '2', bhNum: 3 }, 'a star'), 'a black hole of Gaia');
  // Decided so: the panel of a study star speaks of its chart, the line in the picture of the star.
  assert.deepEqual([caseEvidence({ source_id: '1' }, { measured: true }).kind, starProof({ source_id: '1' }, 'a star').is], ['measurement', 'drawn']);
  t.after(() => climate.setProximaClimateLoader(null));
  for (const [view, image, proof] of [['control', 'ready', FROM.proxima], ['rock', 'ready', FROM.bareRock], ['control', 'loading', FROM.proximaB]]) {
    const { mesh } = climate.makeProximaB({ geo: new T.SphereGeometry(1, 8, 6), radius: 1, track: one => one });
    climate.setProximaClimateLoader(image === 'ready' ? bytesOf : async () => { throw Error('offline'); });
    await climate.ensureProximaClimate();
    climate.setProximaView(view);
    climate.stepProximaClimate(0, true);
    const shown = mesh.userData.shows().proof;
    assert.deepEqual(shown.from, [proof], view);
    same(alphaEvidence('pb', 'true', { view, image }), shown, `Proxima b, ${view}, ${image}`);
  }
});

test('Proxima b names the climate model only while its climate is on the planet', async t => {
  t.mock.method(console, 'warn', () => {});
  const { mesh } = climate.makeProximaB({ geo: new T.SphereGeometry(1, 8, 6), radius: 1, track: one => one }), read = () => mesh.userData.shows().proof;
  climate.setProximaClimateLoader(async () => { throw Error('offline'); });
  t.after(() => climate.setProximaClimateLoader(null));
  await climate.ensureProximaClimate();
  const show = (view, is = 'supposed') => { climate.setProximaView(view); climate.stepProximaClimate(0, true); const proof = read(); checkProof(proof, view); assert.equal(proof.is, is); return proof; };
  // The file did not arrive: a plain sphere, and no model stands behind it.
  assert.ok(!show('control', 'drawn').from.includes(FROM.proxima));
  assert.doesNotMatch(read().what + read().note, /climate|simulation/);
  const rock = show('rock');
  assert.deepEqual(rock.from, [FROM.bareRock]);
  assert.match(rock.note, /calculated for a planet without air/);
  climate.setProximaClimateLoader(bytesOf);
  assert.equal(await climate.ensureProximaClimate(), true);
  for (const view of ['co2', 'control']) assert.deepEqual([show(view).from, /published simulation/.test(read().note)], [[FROM.proxima], true], view);
});

test('A fault of the instrument is told as the study found it, and stays an idea where the case is open', async t => {
  mocks(t);
  const stage = await createHypothesisStage({ lean: true }), camera = look(vec(0, 0, 9), vec()), dimensions = new T.Vector2(1280, 800), host = starProof({ source_id: '1' }, 'star');
  t.after(() => stage.dispose());
  stage.root.userData.shows = () => ({ key: 'case', proof: host });
  const read = one => {
    stage.setCase({ id: 'x', source_id: '1', ...one, stageType: 'instrument-artefact' });
    stage.update(.5, 1, { camera, dimensions });
    stage.scene.updateMatrixWorld(true);
    const found = [...partsIn(stage.scene, camera, true).keys()].map(layer => layer.proof).filter(proof => proof && proof !== host && !proof.back);
    assert.equal(new Set(found).size, 1);
    checkProof(found[0], one.artefact_mechanism ?? 'an open case');
    return found[0];
  };
  const meta = JSON.parse(await text('data/showcase_50_meta.json')), cases = [meta, ...Object.values(meta)].find(Array.isArray) ?? Object.values(meta);
  const lessons = cases.filter(one => one.artefact_mechanism), told = new Map(lessons.map(one => [one.artefact_mechanism, read(one)]));
  assert.equal(told.size, 7);
  for (const [mechanism, { is, what, note }] of told) {
    assert.equal(is, 'drawn', mechanism);
    assert.match(note, /likely cause|unexplained|nobody can be sure/, mechanism);
  }
  assert.equal(new Set([...told.values()].map(({ note }) => note)).size, 7);
  // Only the two cases of the first month speak of it, and only the neighbour of a star.
  const about = words => [...told].filter(([, { what, note }]) => words.test(what + note)).map(([mechanism]) => mechanism).sort();
  assert.deepEqual(about(/first month/), ['epsl-early-mission-glitch', 'epsl-early-mission-outlier']);
  assert.deepEqual(about(/neighbour/), ['scan-angle-neighbour-blend']);
  assert.deepEqual(about(/telescopes/), ['two-fov-alternation']);
  assert.deepEqual(about(/unexplained/), ['gap-bridging']);
  // Two open cases offer the instrument as one of several answers, and most flagged stars have no known mechanism.
  for (const open of [{ source_id: '5530139524577020032' }, { source_id: '2990849649654146688' }, { is_artefact: true }]) {
    const proof = read(open);
    assert.equal(proof.is, 'supposed');
    assert.doesNotMatch(proof.what + proof.note, /comes from|likely|not from the star/);
  }
});

test('A search among many points finds what a look at every point finds, and passes empty views quickly', t => {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, count = 9000, table = new Float32Array(4 * count), whole = new Int16Array(3 * count), low = new Float32Array(3 * count);
  // Two clouds with a wide gap, as a survey leaves it.
  for (let i = 0; i < count; i++) for (let axis = 0; axis < 3; axis++) {
    const v = (axis === 0 ? (i % 3 ? .6 : -.7) : 0) + .25 * (random() - .5);
    table[4 * i + axis] = v;
    whole[3 * i + axis] = Math.round(32767 * v);
    low[3 * i + axis] = .02 * (random() - .5);
  }
  const make = position => new T.Points(new T.BufferGeometry().setAttribute('position', position).setAttribute('aLow', new T.BufferAttribute(low, 3)));
  const tables = [make(new T.InterleavedBufferAttribute(new T.InterleavedBuffer(table, 4), 3, 0)), make(new T.BufferAttribute(whole, 3, true))];
  const plain = (camera, object, { from = 0, to = Infinity, scale = 1, edge = 1.06, low, drawn } = {}) => {
    const { attributes, drawRange } = object.geometry, at = vec(), rest = vec(), m = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(object.matrixWorld);
    for (let i = Math.max(from, drawRange.start); i < Math.min(to, count, drawRange.start + drawRange.count); i++) {
      at.fromBufferAttribute(attributes.position, i).multiplyScalar(scale);
      if (low) at.add(rest.fromBufferAttribute(attributes[low], i));
      const { x, y, w } = new T.Vector4(at.x, at.y, at.z, 1).applyMatrix4(m);
      if (Math.abs(x) <= edge * w && Math.abs(y) <= edge * w && (!drawn || drawn(i, at))) return true;
    }
    return false;
  };
  let yes = 0, views = 0;
  for (const object of tables) {
    object.position.set(1, 2, 3);
    object.updateMatrixWorld();
    for (const options of [{}, { scale: 600 }, { from: 100, to: 8000 }, { low: 'aLow' }, { drawn: i => i % 3000 === 5 }]) for (const range of [[0, Infinity], [700, 6000]]) {
      object.geometry.setDrawRange(...range);
      for (let k = 0; k < 12; k++) {
        const size = options.scale ?? 1, camera = look(vec(...[0, 0, 0].map(() => 2.4 * size * (random() - .5))).add(object.position), vec(...[0, 0, 0].map(() => 2 * size * (random() - .5))).add(object.position));
        camera.fov = 1 + 40 * random();
        camera.updateProjectionMatrix();
        const expected = plain(camera, object, options);
        assert.equal(pointInFrame(camera, object, options), expected, JSON.stringify([options, range, k]));
        views++;
        yes += expected;
      }
    }
  }
  assert.ok(yes > views / 10 && yes < .9 * views, yes + ' of ' + views);
  // A new table at the same place is read again.
  const [one] = tables, beside = look(vec(1, 2, 30), vec(1, 2, 3));
  one.geometry.setDrawRange(0, Infinity);
  assert.equal(pointInFrame(beside, one), true);
  table.fill(900);
  one.geometry.attributes.position.data.needsUpdate = true;
  assert.equal(pointInFrame(beside, one), false);
  // The camera looks past all points. A look at each of them would cost 9,000 steps.
  const looks = t.mock.method(T.Vector3.prototype, 'fromBufferAttribute').mock, past = look(vec(1, 2, 300), vec(1, 200, 300));
  assert.equal(pointInFrame(past, tables[1]), false);
  assert.ok(looks.callCount() < 900, looks.callCount() + ' points');
});

// The words around a link in the documents say what the page is about. The passage is a paragraph, a point of a list, a
// row of a table or an entry of the licences, with the heading above it. Addresses do not count: a wrong one would
// vouch for itself.
const BODIES = Object.entries({ ...Object.fromEntries(Object.entries(SOLAR_INFO).filter(([key]) => SOURCES[key] || key === 'venus').map(([key, { name }]) => [key, name.replace(/^The |^\d+ /, '')])), earth_solar: 'Earth' });
const bodyWord = new RegExp(`\\b(${BODIES.map(([, name]) => name).join('|')})\\b`, 'gi');
function passagesOf(documents, url) {
  const link = url.startsWith('https://github.com/') ? url.slice(19) : url, plain = words => words.replace(/https?:\/\/[^\s)\]]+/g, ' '), found = [];
  const passages = documents.flatMap(document => { let heading = ''; return document.split(/\n\s*\n|\n(?=[*|-] ?)/).map(words => { if (/^#+ /.test(words)) heading = words; return words === heading ? words : heading + '\n' + words; }); });
  for (const passage of passages) for (let at = passage.indexOf(link); at >= 0; at = passage.indexOf(link, at + 1)) {
    // The start of a longer address is another page. A mark within the page is not.
    if (link === url && !/^([\s)\],;`|#]|\.(\s|$)|$)/.test(passage.slice(at + link.length))) continue;
    const before = [...plain(passage.slice(0, at)).matchAll(bodyWord)].at(-1)?.[1].toLowerCase();
    found.push({ words: plain(passage), nearest: before });
  }
  return found;
}
// Every source that is not the map of one body, with the words that its passage has to hold.
const SUBJECTS = {
  study: /star catalogue|study/i, firstSearch: /46,337/, gaia: /Gaia/, sky: /Deep Star Maps/, eclipse: /corona|eclipse/i, magellan: /Venus/, akatsuki: /Venus/, jupiterCassini: /Jupiter/, clouds: /cloud/i, marsHeights: /Mars/,
  models: /3D|model/i, gaiaShield: /shield/i, gaiaMission: /The Gaia mission/, saturnRings: /Saturn/, saturnProfile: /Saturn/, uranusRings: /Uranus/, eRing: /E ring|Enceladus/, hexagon: /Saturn/, plutoHaze: /Pluto/, moonOrbits: /orbit|moon/i, borders: /border|Natural Earth/i,
  proxima: /Proxima|ROCKE-3D/, bareRock: /Proxima|Kreidberg/, proximaB: /Proxima/, alphaCen: /Alpha Cen|Akeson/i, nearStars: /Alpha Cen|Proxima|Gaia Collaboration/i, habitable: /greenhouse limits/, s1: /S1|candidate/i, proximaC: /Proxima c/, proximaD: /signal from d\b/,
  eht: /Sagittarius|EHT|Results I/, gravity: /S2/, s301: /S301/, youngStars: /young stars/i, gaiaHoles: /BH10|black hole/i, arms: /Reid|spiral/i, warp: /Poggio|warp/i, gaiaDr3: /gaiadr3/, skyview: /WISE and GALEX/,
  dwarfs: /McConnachie/, bridge: /OGLE-IV/, planck: /Planck/, cosmicflows: /Cosmicflows-4/, twoMrs: /2MRS/, sixDf: /6dF/, sdss: /SDSS/, desi: /DESI/, clusters: /MCXC/, legacy: /Legacy/, atlas3d: /ATLAS3D/, m87: /M87/
};
const OF_GIANTS = { mw: /Milky Way/, m31: /Andromeda/, lg: /Local Group/, orion: /Orion/, obs: /background|Planck/, m87: /M87/, sgra: /Sagittarius|Sgr|EHT|Results I/, phoenixa: /Phoenix/, hercrb: /Hercules/, sloan: /Sloan|Ten positions/, quipu: /Quipu|2MRS/, stephenson2_18: /Stephenson/, hatp67b: /HAT-P-67/ };
test('Every source stands in a passage about the thing it is named for', async () => {
  const documents = await Promise.all([...(await readdir(root)).filter(name => name.endsWith('.md')), '../salt-engine/MILKY-WAY.md'].map(text));
  const lost = [], bodies = new Map(), ofBody = new Set(), add = (page, key) => { ofBody.add(page.url); bodies.set(page.url, [...bodies.get(page.url) ?? [], key]); };
  for (const [key, credit] of Object.entries(SOURCES)) for (const page of [pagesOf(credit, key)].flat()) if (page !== FROM.models) add(page, key);
  for (const [key, page] of Object.entries(FROM.plumes)) add(page, key);
  const nameOf = key => BODIES.find(([body]) => body === key)[1].toLowerCase();
  for (const [url, keys] of bodies) {
    const found = passagesOf(documents, url);
    // The page of one body stands next to its name. Several bodies can share a page, and then any of them will do.
    if (!found.some(({ words, nearest }) => keys.length > 1 || !nearest ? keys.some(key => new RegExp(`\\b${nameOf(key)}\\b`, 'i').test(words)) : nearest === nameOf(keys[0]))) lost.push(`${keys}: ${url} is about ${found.map(({ nearest }) => nearest)}`);
  }
  for (const [key, page] of Object.entries(FROM)) if (page.url && !ofBody.has(page.url)) {
    assert.ok(SUBJECTS[key], key + ' does not say what it is about');
    if (!passagesOf(documents, page.url).some(({ words }) => SUBJECTS[key].test(words))) lost.push(`${key}: ${page.url}`);
  }
  for (const [key, { what, from }] of [...Object.entries(GIANTS), ...Object.entries(REFERENCES)]) for (const page of from) if (page.url) {
    const subject = OF_GIANTS[key] ?? new RegExp(what.replace(/^the (radio jets of )?/, '').replace(/ in infrared light$/, '').replace(/\*/g, '\\*').split(' ')[0]);
    if (!passagesOf(documents, page.url).some(({ words }) => subject.test(words))) lost.push(`${key}: ${page.url}`);
  }
  assert.equal(lost.length, 0, lost.join(' | '));
});

// Pages that the statements name. Their licence, version and processing stand in the documents.
test('Every page stands in the documents of the app or of the engine', async () => {
  const documents = (await Promise.all([...(await readdir(root)).filter(name => name.endsWith('.md')), '../salt-engine/MILKY-WAY.md'].map(text))).join('\n');
  const pages = new Map(), add = one => { if (one?.url) pages.set(one.url, one.label); };
  for (const one of Object.values(FROM)) if (typeof one === 'function') for (const moon of ['mimas', 'enceladus', 'tethys', 'dione', 'rhea', 'iapetus']) add(one(moon));
    else if (one.url) add(one); else Object.values(one).forEach(add);
  for (const { from } of [...Object.values(GIANTS), ...Object.values(REFERENCES)]) from.forEach(add);
  assert.ok(pages.size > 70, pages.size + ' pages');
  // The project page of the 3D model of Gaia is written there by its name.
  const named = url => documents.includes(url) || url.startsWith('https://github.com/') && documents.includes(url.slice(19));
  for (const [url, label] of pages) assert.ok(named(url), `${label}: ${url}`);
});

const ball = (at, radius, proof) => {
  const mesh = new T.Mesh(new T.SphereGeometry(radius, 24, 16), new T.MeshBasicMaterial());
  mesh.position.copy(at);
  mesh.userData.shows = { radius, data: 'x', proof };
  return mesh;
};
const world = (...children) => { const scene = new T.Scene(); scene.add(...children); scene.updateMatrixWorld(true); return scene; };

test('The line holds only the classes in the picture, the nearest and largest first', () => {
  const camera = look(vec(0, 0, 10), vec()), planet = ball(vec(), 2, measured('Saturn', FROM.scope));
  const ring = new T.Mesh(new T.RingGeometry(3, 4), new T.MeshBasicMaterial());
  ring.userData.proof = drawn('the rings of Saturn', FROM.saturnRings, { note: 'The edges of the rings follow published sizes.' });
  ring.geometry.computeBoundingSphere();
  planet.add(ring);
  const probe = ball(vec(0, 3, 2), .05, drawn('a spacecraft'));
  const moons = ['Titan', 'Rhea', 'Dione'].map((name, i) => ball(vec(3 + i, 0, 0), .2 + .1 * (2 - i), measured(name, FROM.cassini(name.toLowerCase()), { many: 'moons' })));
  const behind = ball(vec(0, 0, 30), 2, supposed('a planet behind the camera', FROM.s1)), covered = ball(vec(0, 0, -20), 1, rebuilt('a covered galaxy', FROM.arms));
  const { classes, stars } = proofOf(world(probe, planet, ...moons, behind, covered), camera);
  assert.equal(stars, '');
  assert.deepEqual(classes.map(({ is, name }) => [is, name]), [['measured', 'Measurement'], ['drawn', 'Illustration']]);
  assert.equal(classes[0].sentence, 'Recorded by an instrument: Saturn and 3 moons.');
  assert.equal(classes[1].sentence, 'Drawn to help the eye: the rings of Saturn and a spacecraft.');
  assert.deepEqual(classes[1].notes, ['The edges of the rings follow published sizes.']);
  // Three moons, three pages of one publisher: one name is enough.
  assert.deepEqual(classes[0].from.map(source => source.label), [FROM.scope.label, 'Cassini maps']);
  // The haze of a distant planet has no radius of its own. Its mesh tells that nobody can see it.
  const haze = size => { const mesh = new T.Mesh(new T.SphereGeometry(size), new T.MeshBasicMaterial()); mesh.geometry.computeBoundingSphere(); mesh.userData.proof = drawn('the haze'); return world(mesh); };
  assert.equal(proofOf(haze(.005), camera).classes.length, 0);
  assert.equal(proofOf(haze(.5), camera).classes.length, 1);
  // A speck of a moon is no word worth, and an unlit layer neither.
  const speck = ball(vec(3, 0, 0), .001, supposed('a speck', FROM.s1)), dark = ball(vec(-3, 0, 0), 1, supposed('a dark planet', FROM.s1));
  dark.userData.shows.light = 0;
  assert.deepEqual(proofOf(world(planet, speck, dark), camera).classes.map(({ is }) => is), ['measured', 'drawn']);
  // The caption of a saved picture says what it said before.
  assert.equal(captionOf(world(planet), camera).credit, 'Data in this scene: x');
});

test('Each part goes to one class, and what makes no statement is left alone', () => {
  const camera = look(vec(0, 0, 10), vec()), planet = ball(vec(), 2, measured('Saturn', FROM.scope)), ring = new T.Mesh(new T.RingGeometry(3, 4), new T.MeshBasicMaterial());
  ring.userData.proof = drawn('the rings');
  planet.add(ring);
  const silent = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial()), hidden = ball(vec(1, 0, 0), 1, supposed('hidden', FROM.s1));
  hidden.visible = false;
  assert.deepEqual([...classesOf(world(planet, silent, hidden), camera)], [[planet, 'measured'], [ring, 'drawn']]);
});

test('The line counts the stars of the study that the filter and the reach of Explore leave in the picture', async t => {
  mocks(t);
  const json = async name => JSON.parse(await readFile(new URL('data/' + name, root), 'utf8')), manifest = await json('manifest.json');
  const stars = normalizeWalkableStars(await json(manifest.walkableFile), await json(manifest.showcaseMetaFile)).all1915;
  const cosmic = await createCosmicScene({ lean: true, cases: [] });
  t.after(() => cosmic.dispose?.());
  cosmic.setWalkableStars(stars);
  const points = cosmic.scene.children.find(({ name }) => name.startsWith('Walkable')), { uniforms } = points.material, all = look(vec(0, 40, .1), vec());
  uniforms.uOpacity.value = 1;
  const read = camera => points.userData.shows(camera).proof, number = value => value.toLocaleString('en-GB');
  // The largest number comes first.
  const count = part => parseInt(part.replace(',', ''));
  const words = list => {
    const told = list.filter(star => star.isShowcase).length;
    return `Stars of this study: ${[list.length === 1806 ? '1,806 examined' : number(list.length) + ' of the 1,806 examined', told && told + ' told in detail'].filter(Boolean).sort((a, b) => count(b) - count(a)).join(', ')}.`;
  };
  // Every star belongs to one kind, and each layer of the map has stars.
  const kinds = MAP_FILTERS.filter(({ key }) => key.startsWith('kind:'));
  assert.ok(stars.every(star => kinds.filter(({ pred }) => pred(star)).length === 1));
  for (const { key, pred } of MAP_FILTERS) {
    const count = stars.filter(pred).length;
    assert.ok(count > 0, key);
    assert.equal(cosmic.setWalkableFilter(pred), count, key);
    const proof = read(all), shown = stars.filter(pred), far = shown.filter(star => star.distUncertain && !star.is_benchmark_only).length;
    checkProof(proof, key);
    assert.equal(starsOf([proof]), words(shown), key);
    assert.equal(proof.what, count < 1806 ? number(count) + ' of the 1,806 examined stars' : '1,806 stars of this study', key);
    assert.equal(proof.note.includes(`For ${number(far)} of them the distance is uncertain.`), far > 0, key);
    // The same view is counted once.
    assert.equal(read(all), proof, key);
  }
  // In Explore each kind of star has its own reach.
  assert.equal(cosmic.setWalkableFilter(null), 1806);
  uniforms.uExplore.value = 1;
  const { position, aPosLo, aMeta } = points.geometry.attributes, reach = [.83, 5.6, 15.2], sun = vec(.53, .0013, 0);
  for (const away of [.05, .5, 1.5, 3]) {
    const camera = look(sun.clone().add(vec(0, away, 0)), sun), at = vec(), low = vec();
    const shown = stars.filter((_, i) => at.fromBufferAttribute(position, i).add(low.fromBufferAttribute(aPosLo, i)).distanceToSquared(camera.position) < reach[aMeta.getX(i)]);
    assert.ok(shown.length > 0 && shown.length < stars.length, away + ': ' + shown.length);
    assert.equal(starsOf([read(camera)]), words(shown), away + ' from the Sun');
  }
  // A star that is pointed at reaches further. The number follows at once.
  const camera = look(sun.clone().add(vec(0, 3, 0)), sun), before = read(camera), plain = stars.findIndex((_, i) => aMeta.getX(i) === 0);
  uniforms.uHoveredIdx.value = aMeta.getW(plain);
  assert.notEqual(starsOf([read(camera)]), starsOf([before]));
});

test('The words follow the stars on screen through every change of the set, frame by frame', async t => {
  mocks(t);
  let now = 5000, calm = false;
  t.mock.method(performance, 'now', () => now);
  const json = async name => JSON.parse(await text('data/' + name)), manifest = await json('manifest.json');
  const cosmic = await createCosmicScene({ lean: false, cases: [], reducedMotion: () => calm }), sets = cosmic.starSets, dimensions = new T.Vector2(1280, 720);
  t.after(() => cosmic.dispose?.());
  cosmic.setWalkableStars(normalizeWalkableStars(await json(manifest.walkableFile), await json(manifest.showcaseMetaFile)).all1915);
  drawnOnce(cosmic.scene);
  assert.deepEqual(await Promise.all([sets.load('gaia'), sets.load('study')]), [true, true]);
  // One frame of Explore, with the numbers that the app gives to the scene.
  const source = await text('src/engine.js'), explore = part(source, '        const starNow=performance.now()', '        // Fade the inside-out Milky Way skybox');
  const step = Function('state', `with (state) { ${explore} }`), smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const sun = vec(.53, .0013, 0), layer = name => cosmic.scene.children.find(child => child.name.startsWith(name));
  const [gaia, study, sky] = ['Gaia DR4 stars', 'Checked stars of this study, measured', 'Checked stars of this study, direction'].map(layer), seen = new Set();
  const frame = (eye, at) => {
    const camera = look(eye, at), away = eye.distanceTo(sun);
    now += 40;
    step({ cosmic, camera, dimensions, curCamX: eye.x, curCamY: eye.y, curCamZ: eye.z, performance, aimCamera() {}, simTime: 5, scaleInfo: {}, stage: { height: 720 }, starBackdrop: .6, skyVeil: d => 1 - smooth(.06, .33, d), freeDistToSun: away,
      realGalaxiesVisible: false, focusNebula: null, locatedStar: null, sightline: null, radius: 1, freePos: eye, _tmp: vec(), smooth, showStarSets() {}, drawPassage() {}, fadeGuide: (now, to) => to, rings: false, discWarp: false, ringLight: 0, warpLight: 0, sec: .04 });
    cosmic.scene.updateMatrixWorld(true);
    const { stars, classes } = proofOf(cosmic.scene, camera), of = is => classes.find(entry => entry.is === is), number = value => value.toLocaleString('en-GB');
    const real = [gaia, study, sky].map(({ visible }) => visible), generated = sets.computed > .002 && away > .05;
    // A set is named exactly while it is drawn, with the number of its file, and generated stars exactly while they are.
    assert.deepEqual([stars.includes(`Gaia stars: ${number(302156)} at measured distances.`), stars.includes('46,337 checked')], [real[0], real[2]], stars);
    if (real[1]) assert.ok(stars.includes('41,275 at measured distances'), stars);
    if (generated || real.some(Boolean)) assert.equal(/generated/.test(stars), generated, `${real} ${sets.computed}: ${stars}`);
    assert.equal(!!of('measured')?.sentence.includes('Gaia stars'), real[0]);
    if (real[1] || real[2]) assert.match(of('measured').sentence, /the checked stars of this study/);
    // The computed galaxy is a reconstruction, also as a dimmed map behind real stars.
    assert.ok(!of('measured')?.sentence.includes('Milky Way'));
    if (away > .05) assert.match(of('rebuilt').sentence, /the whole Milky Way/);
    seen.add([...real, generated].map(Number).join(''));
  };
  for (const reduced of [false, true]) for (const [eye, at] of [[vec(.52, .86, .84), vec(.36, 0, 0)], [sun, vec()]]) for (const choice of ['study', 'closer', 'study']) {
    calm = reduced;
    sets.choose(choice);
    frame(eye, at);
    for (let i = 0; sets.moving && i < 200; i++) frame(eye, at);
    assert.equal(sets.moving, false);
    frame(eye, at);
  }
  for (const state of ['0100', '0000', '0110']) assert.ok(seen.has(state), state + ' of ' + [...seen]);
});

test('Stars are named with their number from the loaded data', () => {
  const { checkedProof, directionProof, gaiaProof, screenedProof } = cosmicProofs;
  const list = [...Array(1914).keys()].map(i => ({ isShowcase: i < 50, distUncertain: i % 10 === 0 }));
  const walk = screenedProof([...list, { is_benchmark_only: true }]), study = [walk(), checkedProof(41275)], sky = directionProof(46337), gaia = gaiaProof(302156);
  for (const proof of [...study, sky, gaia]) { checkProof(proof, proof.what); assert.equal(proof.is, 'measured'); }
  const funnel = '1,914 examined, 50 told in detail, 1 for comparison.';
  assert.equal(starsOf(study), 'Stars of this study: 41,275 at measured distances, ' + funnel);
  // Seen from the Sun, those without a distance come along.
  assert.equal(starsOf([...study, sky]), 'Stars of this study: 46,337 checked, 41,275 at measured distances, ' + funnel);
  assert.equal(starsOf([study[1]]), 'Stars of this study: 41,275 at measured distances.');
  assert.equal(starsOf([study[0], gaia]), 'Stars of this study: ' + funnel + ' Gaia stars: 302,156 at measured distances.');
  assert.match(study[0].note, /The directions of these stars are measured/);
  assert.match(study[0].note, /For 192 of them the distance is uncertain/);
  // A part of them is called a part, and what is not in the picture is not counted.
  const few = walk([...list.slice(40, 65), { is_benchmark_only: true }]), one = walk([{ is_benchmark_only: true }]);
  for (const proof of [few, one]) checkProof(proof, 'a part of the study');
  assert.equal(few.what, '25 of the 1,914 examined stars');
  assert.equal(starsOf([few]), 'Stars of this study: 25 of the 1,914 examined, 10 told in detail, 1 for comparison.');
  assert.match(few.note, /For 3 of them the distance is uncertain/);
  assert.equal(starsOf([one]), 'Stars of this study: 1 for comparison.');
  // Any other layer needs only its own words.
  const near = measured('stars near the Sun', FROM.gaia, { stars: { name: 'Gaia stars', parts: [[331312, 'drawn']], rule: 'closer than 100 parsecs' } });
  assert.equal(starsOf([near]), 'Gaia stars: 331,312 drawn, closer than 100 parsecs.');
  assert.equal(starsOf([]), '');
  assert.equal(and(['a']), 'a');
  assert.equal(and(['a', 'b', 'c']), 'a, b and c');
});

// A clock that a test moves by hand.
function clock() {
  let time = 0, id = 0;
  const jobs = new Map();
  return {
    now: () => time,
    later: (act, ms) => (jobs.set(++id, { act, at: time + ms }), id),
    stop: key => jobs.delete(key),
    pass(ms) {
      time += ms;
      for (const [key, job] of [...jobs]) if (job.at <= time && jobs.delete(key)) job.act();
    }
  };
}

test('Pointing asks after a moment, a tap keeps the class, a second tap or Escape lets go', () => {
  const time = clock(), seen = [], ask = createAsk((is, kept) => seen.push([is, kept]), time);
  // A pointer that only crosses the line on its way to the controls does not ask.
  ask.hover('measured');
  time.pass(DWELL - 10);
  ask.hover(null);
  time.pass(1000);
  assert.deepEqual(seen, []);
  ask.hover('measured');
  time.pass(DWELL);
  assert.equal(ask.shown, 'measured');
  // From word to word there is no wait, and a short slip off the line does not end it.
  ask.hover('drawn');
  assert.equal(ask.shown, 'drawn');
  ask.hover(null);
  time.pass(GRACE - 10);
  ask.hover('drawn');
  time.pass(1000);
  assert.equal(ask.shown, 'drawn');
  ask.hover(null);
  time.pass(GRACE);
  assert.equal(ask.shown, null);
  // A finger has no pointer that rests on the word.
  ask.tap('rebuilt');
  assert.deepEqual(seen.at(-1), ['rebuilt', 'rebuilt']);
  ask.tap('rebuilt');
  assert.deepEqual(seen.at(-1), [null, null]);
  // With a mouse the second tap lets go too, although the pointer still rests there.
  ask.hover('measured');
  time.pass(DWELL);
  ask.tap('measured');
  ask.hover(null);
  time.pass(1000);
  assert.equal(ask.shown, 'measured');
  ask.hover('drawn');
  assert.equal(ask.shown, 'drawn');
  ask.hover(null);
  time.pass(1000);
  assert.deepEqual(seen.at(-1), ['measured', 'measured']);
  ask.hover('measured');
  ask.tap('measured');
  assert.equal(ask.shown, null);
  ask.focus('drawn');
  ask.tap('measured');
  ask.release();
  assert.deepEqual(seen.at(-1), [null, null]);
  // A view without the class cannot go on showing it.
  ask.tap('supposed');
  ask.keep(['measured', 'supposed']);
  assert.equal(ask.shown, 'supposed');
  ask.keep(['measured']);
  assert.equal(ask.shown, null);
});

// A lightweight DOM tree for testing createProofLine without a browser.
function smallPage(t) {
  const seen = { looks: 0, observers: [] };
  const matchesOne = (node, sel) => {
    sel = sel.trim();
    if (!sel) return false;
    if (sel.startsWith('#')) return node.id === sel.slice(1);
    if (sel.startsWith('.')) return node.names.has(sel.slice(1));
    const attr = /^\[data-([a-z-]+)="([^"]+)"\]$/.exec(sel);
    if (attr) return node.dataset[attr[1]] === attr[2];
    return node.tagName === sel.toUpperCase();
  };
  class Part extends EventTarget {
    constructor(tag = 'div') {
      super();
      this.tagName = tag.toUpperCase();
      this.id = '';
      this.hidden = false;
      this.offsetWidth = 900;
      this.dataset = {};
      this.attrs = {};
      this.children = [];
      this.parentElement = null;
      this.own = '';
      this.names = new Set();
      this.values = new Map();
      this.classList = {
        add: (...list) => { for (const n of list) if (n) this.names.add(n); },
        remove: (...list) => { for (const n of list) this.names.delete(n); },
        contains: n => this.names.has(n),
        toggle: (n, on) => { const want = on === undefined ? !this.names.has(n) : !!on; this.names[want ? 'add' : 'delete'](n); return want; }
      };
      this.style = {
        getPropertyValue: name => this.values.get(name) ?? '',
        setProperty: (name, value) => this.values.set(name, String(value))
      };
    }
    get className() { return [...this.names].join(' '); }
    set className(v) { this.names = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get textContent() { return this.own + this.children.map(c => typeof c === 'string' ? c : c.textContent).join(''); }
    set textContent(v) { this.children = []; this.own = String(v ?? ''); }
    append(...items) {
      for (const item of items) {
        if (item instanceof Part) item.parentElement = this;
        this.children.push(item);
      }
    }
    replaceChildren(...items) {
      if (this.contains(document.activeElement)) { seen.dropped = true; document.activeElement = document.body; }
      for (const old of this.children) if (old instanceof Part) old.parentElement = null;
      this.children = [];
      this.own = '';
      this.append(...items);
    }
    all() { return [this, ...this.children.flatMap(c => c instanceof Part ? c.all() : [])]; }
    querySelectorAll(sel) {
      const parts = sel.split(',').map(s => s.trim());
      return this.all().slice(1).filter(node => parts.some(p => matchesOne(node, p)));
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
    contains(node) { for (let p = node; p; p = p.parentElement) if (p === this) return true; return false; }
    matches(sel) { return sel.split(',').some(p => matchesOne(this, p)); }
    setAttribute(name, value) { this.attrs[name] = String(value); }
    getAttribute(name) { return this.attrs[name] ?? null; }
    focus() { document.activeElement = this; }
    click() { this.dispatchEvent(new Event('click', { bubbles: true, cancelable: true })); }
    getBoundingClientRect() { seen.looks++; return this.box ?? { left: 0, right: 900, top: 640, bottom: 710, height: 70 }; }
  }
  class Mutations {
    constructor(act) { this.act = act; this.targets = []; seen.observers.push(this); }
    observe(node) { this.targets.push(node); }
    disconnect() { this.targets = []; }
  }
  const watch = class { observe() {} disconnect() {} };
  const body = new Part('body');
  const app = Object.assign(new Part('main'), { id: 'app' });
  const canvas = Object.assign(new Part('canvas'), { id: 'view' });
  const freeBar = Object.assign(new Part('div'), { id: 'freeBar' });
  const solarCard = Object.assign(new Part('aside'), { id: 'solarCard', hidden: true });
  const caseDrawer = Object.assign(new Part('aside'), { id: 'caseDrawer', hidden: true });
  const nebulaCard = Object.assign(new Part('aside'), { id: 'nebulaCard', hidden: true });
  const lineNode = Object.assign(new Part('section'), { id: 'proofLine', hidden: true });
  app.append(canvas, freeBar, solarCard, caseDrawer, nebulaCard, lineNode);
  body.append(app);
  const doc = {
    body,
    activeElement: body,
    createElement: tag => new Part(tag),
    querySelector: sel => sel === 'dialog[open]' ? null : body.querySelector(sel),
    querySelectorAll: sel => body.querySelectorAll(sel),
    getElementById: id => body.querySelector('#' + id)
  };
  const globals = { document: doc, window: new EventTarget(), ResizeObserver: watch, MutationObserver: Mutations, innerWidth: 1280, innerHeight: 720 };
  const before = Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  t.after(() => { for (const [name, one] of before) if (one) Object.defineProperty(globalThis, name, one); else delete globalThis[name]; });
  const notify = () => { for (const obs of seen.observers) obs.act(); };
  return { app, node: lineNode, canvas, cards: { solarCard, caseDrawer, nebulaCard }, seen, document: doc, notify };
}
const answer = (stars, ...classes) => ({
  stars,
  classes: classes.map(is => ({
    is, name: CLASSES[is].name, sentence: `${CLASSES[is].means}: ${is}.`, notes: [],
    from: is === 'drawn' ? [OWN] : [{ label: is + ' source', url: `https://example.org/${is}` }]
  }))
});

test('Nothing of these words is in the picture before somebody asks, and unused layout code is gone', async t => {
  const mod = await import('../src/proof-line.js');
  assert.equal('placeLine' in mod, false, 'placeLine was removed');

  const css = await text('proof.css');
  assert.match(css, /\.vi-btn \{[^}]*width: 44px;[^}]*height: 44px;[^}]*border: 0;[^}]*border-radius: 50%;[^}]*background: transparent;/);
  assert.match(css, /\.vi-panel \{[^}]*max-width: 340px;[^}]*height: auto;[^}]*max-height: 70dvh;/);
  assert.match(css, /@media \(max-width: 640px\) \{[\s\S]*max-height: 45dvh;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*transition: none;[\s\S]*animation: none;/);
  assert.match(css, /#solarCard:not\(\[hidden\]\), #caseDrawer:not\(\[hidden\]\), #nebulaCard:not\(\[hidden\]\)/);
  assert.doesNotMatch(css, /--pl-wide|--proof-top|#proofAsk/);
  assert.doesNotMatch(await text('index.html'), /id="starSets"/);
  assert.doesNotMatch(await text('controls.css'), /#freeBar \.star-sets/);
  assert.match(await text('src/engine.js'), /hud\.setScaleRibbon\?\.\(exploreLabel,\{visible:false\}\);/);

  const { app, node } = smallPage(t);
  const line = createProofLine(app, { onAsk() {} });
  line.setView({ title: 'Cosmic Web', summary: 'Almost every point here is a whole galaxy.', canReadMore: true, hasPhotos: true });
  line.show(answer('', 'measured', 'rebuilt', 'drawn'));
  const btn = node.querySelector('#viewInfoBtn'), panel = node.querySelector('#viewInfoPanel');
  assert.equal(node.hidden, false);
  assert.equal(btn.textContent, 'i');
  assert.equal(btn.getAttribute('aria-label'), 'About this view');
  assert.equal(btn.getAttribute('aria-expanded'), 'false');
  assert.equal(btn.getAttribute('aria-controls'), 'viewInfoPanel');
  assert.equal(btn.getAttribute('aria-keyshortcuts'), 'I');
  assert.equal(panel.hidden, true, 'panel is hidden until asked');
  assert.equal(line.open, false);
  assert.equal(line.asked, null);
  line.dispose();
});

test('The button opens and closes in every way, and hides while a card or drawer with its own How we know is open', async t => {
  const { app, node, canvas, cards, document, notify } = smallPage(t);
  const asked = [];
  const line = createProofLine(app, { onAsk: is => asked.push(is) });
  line.setView({ title: 'Cosmic Web', summary: 'Almost every point here is a whole galaxy.' });
  line.show(answer('', 'measured', 'drawn'));
  const btn = node.querySelector('#viewInfoBtn'), panel = node.querySelector('#viewInfoPanel'), closeBtn = node.querySelector('#viewInfoClose');

  // 1. Open and close with the "i" button itself.
  btn.click();
  assert.deepEqual([line.open, panel.hidden, btn.getAttribute('aria-expanded')], [true, false, 'true']);
  btn.click();
  assert.deepEqual([line.open, panel.hidden, btn.getAttribute('aria-expanded')], [false, true, 'false']);

  // 2. Open with key I (toggle) and close with its own close button (focus returns to "i").
  assert.equal(line.toggle(true), true);
  assert.equal(line.open, true);
  assert.equal(document.activeElement, btn);
  closeBtn.click();
  assert.equal(line.open, false);
  assert.equal(document.activeElement, btn);

  // 3. Open and close with key I.
  assert.equal(line.toggle(true), true);
  assert.equal(line.open, true);
  assert.equal(line.toggle(true), true);
  assert.equal(line.open, false);

  // 4. Close with Escape (release), returning focus to "i" when focus was inside the panel.
  btn.click();
  closeBtn.focus();
  assert.equal(line.release(), true);
  assert.equal(line.open, false);
  assert.equal(document.activeElement, btn);
  assert.equal(line.release(), false);

  // 5. Dragging in the picture keeps the panel open; a click in the empty picture closes it.
  btn.click();
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 }));
  canvas.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 140, clientY: 110 }));
  canvas.click();
  assert.equal(line.open, true, 'dragging the picture does not close the panel');
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 }));
  canvas.click();
  assert.equal(line.open, false, 'clicking empty picture closes the panel');

  // 6. A flight closes the panel and releases any open class row.
  btn.click();
  node.querySelector('[data-class="measured"]').click();
  assert.equal(line.asked, 'measured');
  line.away();
  assert.deepEqual([line.open, panel.hidden, line.asked, btn.getAttribute('aria-expanded')], [false, true, null, 'false']);
  line.show(answer('', 'measured', 'drawn'));
  assert.equal(node.hidden, false);

  // 6b. Without a choice of stars in the panel the open row does not matter: a flight from elsewhere closes it.
  line.setStarSets({ visible: true, short: false });
  btn.click();
  line.away();
  assert.deepEqual([line.open, node.hidden], [false, true]);
  line.show(answer('', 'measured', 'drawn'));
  line.setStarSets({ visible: false });

  // 7. While #solarCard, #caseDrawer or #nebulaCard is open, the button hides and cannot be toggled.
  for (const [name, card] of Object.entries(cards)) {
    btn.click();
    node.querySelector('[data-class="measured"]').click();
    card.hidden = false;
    notify();
    assert.deepEqual([node.hidden, line.open, line.asked, line.toggle(true)], [true, false, null, false], name);
    card.hidden = true;
    notify();
    assert.equal(node.hidden, false, name + ' closed');
  }

  // 8. First flight and hiding HUD close the panel and release dimming.
  for (const [partNode, cls] of [[app, 'practising'], [document.body, 'hud-hidden'], [document.body, 'cinema-view']]) {
    btn.click();
    node.querySelector('[data-class="measured"]').click();
    partNode.classList.add(cls);
    notify();
    assert.deepEqual([line.open, line.asked], [false, null], cls);
    partNode.classList.remove(cls);
    notify();
  }

  // 9. Key I in main.js toggles the panel when available, and opens Methods when hidden (e.g. in the film).
  const main = await text('src/main.js'), keyI = part(main, "    if (k === 'i') {", "\n    if (k === 'f'");
  let modal = 0;
  const runI = (available, mode = 'film', bare = false) => {
    const dlg = { open: false, close() { this.open = false; }, showModal() { this.open = true; modal++; } };
    Function('k', 'ev', 'document', 'engine', keyI)('i', { repeat: false },
      { getElementById: () => dlg, querySelector: () => dlg.open ? dlg : null, body: { matches: () => bare } },
      { mode, proof: { line: { toggle: () => available } } });
    return dlg.open;
  };
  assert.equal(runI(true), false, 'panel handles key I when available');
  assert.equal(runI(false), true, 'Methods handles key I when button is hidden');
  assert.equal(runI(false, 'free'), false, 'no page of text over Explore, in flight or at rest');
  assert.equal(runI(false, 'case', true), false, 'nor over a bare picture');
  assert.equal(modal, 1);
  line.dispose();
});

test('Only one row is open at a time, absent classes have no row, and dimming happens only for class rows', t => {
  const { app, node, document } = smallPage(t);
  const asked = [], readMore = [];
  const line = createProofLine(app, { onAsk: is => asked.push(is), onReadMore: btn => readMore.push(btn) });
  line.setView({ title: 'Cosmic Web', summary: 'Almost every point here is a whole galaxy.', canReadMore: true, hasPhotos: true });
  line.show(answer('Stars: 1.', 'measured', 'drawn'));
  const btn = node.querySelector('#viewInfoBtn');
  btn.click();

  // First level visible immediately; all second-level rows start closed.
  assert.equal(node.querySelector('#viewInfoTitle').textContent, 'Cosmic Web');
  assert.equal(node.querySelector('#viewInfoSummary').textContent, 'Almost every point here is a whole galaxy.');
  assert.deepEqual(asked, [], 'opening the panel does not dim the picture');

  // Absent classes (rebuilt, supposed) have no visible row.
  const visibleRows = () => [...node.querySelectorAll('.vi-row')].filter(r => !r.hidden).map(r => r.dataset.row);
  assert.deepEqual(visibleRows(), ['measured', 'drawn', 'sources', 'more']);
  for (const key of ['measured', 'drawn', 'sources']) {
    const row = node.querySelector(`[data-row="${key}"]`);
    assert.equal(row.querySelector('button').getAttribute('aria-expanded'), 'false');
    assert.equal(row.querySelector('.vi-row-body').hidden, true);
  }

  // Open "What is measured" -> picture steps back.
  const openCount = () => [...node.querySelectorAll('.vi-row')].filter(r => r.classList.contains('is-open')).length;
  const mBtn = node.querySelector('[data-class="measured"]');
  const dBtn = node.querySelector('[data-class="drawn"]');
  const sBtn = node.querySelector('[data-panel="sources"]');
  const slot = node.querySelector('#starSets');
  const moreBtn = node.querySelector('#viewInfoMore');

  mBtn.click();
  assert.deepEqual([openCount(), line.asked, document.body.classList.contains('is-proving')], [1, 'measured', true]);
  assert.equal(mBtn.getAttribute('aria-expanded'), 'true');
  assert.match(node.querySelector('#viBody-measured').textContent, /Recorded by an instrument: measured\./);

  // Open "What is drawn" -> closes "What is measured", switches dimming to drawn.
  dBtn.click();
  assert.deepEqual([openCount(), line.asked, mBtn.getAttribute('aria-expanded'), dBtn.getAttribute('aria-expanded')], [1, 'drawn', 'false', 'true']);

  // Open "Sources and photographs" -> closes "What is drawn", ends dimming, shows photograph credit and source links.
  sBtn.click();
  assert.deepEqual([openCount(), line.asked, document.body.classList.contains('is-proving')], [1, null, false]);
  assert.equal(node.querySelector('.vi-photo-credit').hidden, false);
  assert.match(node.querySelector('.vi-photo-credit').textContent, /Photographs: Legacy Surveys/);
  assert.match(node.querySelector('.vi-sources').textContent, /measured source/);

  // Clicking an open row again closes it.
  sBtn.click();
  assert.equal(openCount(), 0);

  // At the Milky Way the choice of stars stands open above the rows. It adds no row and does not dim the picture.
  assert.equal(slot.hidden, true);
  line.setStarSets({ visible: true, short: false, choice: 'study', status: 'ready', count: 10, placed: 10, closer: 3, near: false, galaxies: false });
  assert.deepEqual([slot.hidden, visibleRows(), line.asked], [false, ['measured', 'drawn', 'sources', 'more'], null]);
  mBtn.click();
  assert.deepEqual([line.asked, slot.hidden], ['measured', false]);
  mBtn.click();
  line.setStarSets({ visible: true, short: true, choice: 'study', status: 'ready', count: 10, placed: 10, closer: 3, near: false, galaxies: false });
  assert.equal(slot.hidden, true);

  // Where the picture is not to scale, a row of its own says so. It goes away with the reason and does not dim the picture.
  line.setView({ title: 'Cosmic Web', summary: 'Almost every point here is a whole galaxy.', changed: 'The map is squeezed.', canReadMore: true, hasPhotos: true });
  assert.deepEqual(visibleRows(), ['measured', 'drawn', 'scale', 'sources', 'more']);
  node.querySelector('[data-panel="scale"]').click();
  assert.deepEqual([openCount(), line.asked, node.querySelector('#viBody-scale').textContent], [1, null, 'The map is squeezed.']);
  line.setView({ title: 'Cosmic Web', summary: 'Almost every point here is a whole galaxy.', canReadMore: true, hasPhotos: true });
  assert.deepEqual([visibleRows().includes('scale'), openCount()], [false, 0]);

  // Clicking "Read more" ends any class dimming and opens the longer explanation.
  mBtn.click();
  assert.equal(line.asked, 'measured');
  moreBtn.click();
  assert.deepEqual([line.asked, readMore.length, readMore[0]], [null, 1, moreBtn]);

  // Removing a class from the view closes its row and ends dimming.
  mBtn.click();
  assert.equal(line.asked, 'measured');
  line.show(answer('', 'drawn'));
  assert.deepEqual([visibleRows(), line.asked, openCount()], [['drawn', 'sources', 'more'], null, 0]);
  line.dispose();
});

test('Other stars chosen in the panel can start a flight and the panel stays open to compare them', t => {
  const { app, node } = smallPage(t), chosen = [];
  let pick, look;
  const line = createProofLine(app, { onAsk() {}, starSets: { choose: id => chosen.push(id), fromSun: () => chosen.push('sun') },
    makeSwitch: (_, choose, { fromSun }) => { pick = choose; look = fromSun; return { show() {}, close: () => false }; } });
  const title = () => node.querySelector('#viewInfoTitle').textContent;
  const arrive = (name, ...classes) => { line.setView({ title: name, summary: '' }); line.show(answer('', ...classes)); };
  line.setStarSets({ visible: true, short: false });
  arrive('Before', 'measured', 'drawn');
  node.querySelector('#viewInfoBtn').click();
  const slot = node.querySelector('#starSets'), measured = node.querySelector('[data-class="measured"]');
  for (const go of [() => pick('study'), () => look()]) {
    go();
    line.show(answer('', 'measured', 'drawn'));                       // the stars still load, the flight comes later
    line.away();
    line.setView({ title: '', summary: '' });                         // on the way nothing is explained
    assert.deepEqual([line.open, node.hidden, title() !== 'About this view'], [true, false, true]);
    measured.click();
    assert.deepEqual([line.asked, slot.hidden], [null, false], 'no question on the way');
    arrive('After', 'measured');
    assert.deepEqual([line.open, title(), slot.hidden], [true, 'After', false]);
  }
  assert.deepEqual(chosen, ['study', 'sun']);
  // The next flight comes from elsewhere, and one after a press outside the panel does too.
  line.away();
  assert.deepEqual([line.open, node.hidden], [false, true]);
  arrive('Again', 'measured');
  node.querySelector('#viewInfoBtn').click();
  pick('study');
  window.dispatchEvent(new Event('pointerdown'));
  line.away();
  assert.equal(line.open, false);
  // Leaving Explore ends it as well.
  arrive('Last', 'measured');
  node.querySelector('#viewInfoBtn').click();
  pick('study');
  line.away();
  line.hide();
  assert.deepEqual([line.open, node.hidden], [false, true]);
  line.dispose();
});

test('The panel keeps its scroll keys, stays away where the controls are hidden and leaves a flight when it is closed', t => {
  const { app, node, document, notify } = smallPage(t);
  let pick;
  const line = createProofLine(app, { onAsk() {}, starSets: { choose() {} }, makeSwitch: (_, choose) => { pick = choose; return { show() {}, close: () => false }; } });
  const btn = node.querySelector('#viewInfoBtn'), panel = node.querySelector('#viewInfoPanel');
  line.setStarSets({ visible: true, short: false });
  line.show(answer('', 'measured'));
  btn.click();
  // What scrolls or presses inside the panel does not fly the camera. The letters still do.
  for (const [key, stays] of [['ArrowDown', true], ['ArrowLeft', true], ['PageUp', true], ['End', true], [' ', true], ['w', false], ['i', false], ['Escape', false]]) {
    let stopped = false;
    panel.dispatchEvent(Object.assign(new Event('keydown'), { key, stopPropagation() { stopped = true; } }));
    assert.equal(stopped, stays, key);
  }
  // Without controls there is no button, and the I key opens nothing that nobody can see.
  for (const [where, name] of [[document.body, 'hud-hidden'], [document.body, 'cinema-view'], [app, 'practising']]) {
    where.classList.add(name);
    notify();
    assert.deepEqual([line.open, line.available, line.toggle(true), line.open], [false, false, false, false], name);
    where.classList.remove(name);
    notify();
    assert.deepEqual([line.open, line.available], [false, true], name + ' is over');
  }
  // Closed on the way, it is gone until the arrival.
  btn.click();
  pick('study');
  line.away();
  assert.deepEqual([line.open, line.available], [true, true]);
  node.querySelector('#viewInfoClose').click();
  assert.deepEqual([line.open, line.available, line.toggle(true), line.open], [false, false, false, false]);
  line.show(answer('', 'measured'));
  assert.deepEqual([line.open, line.available], [false, true]);
  line.dispose();
});

test('Where the switch of the stars has no place, their number and rule stay in the panel', t => {
  const { app, node } = smallPage(t), line = createProofLine(app, { onAsk() {} });
  const state = { visible: true, short: true, choice: 'study', status: 'ready', count: 46337, placed: 41275, near: false, rule: {}, galaxies: false };
  const note = () => node.querySelector('.vi-stars-note');
  line.show(answer('Stars: 1.', 'measured'));
  assert.equal(note().textContent, 'Stars: 1.');
  line.setStarSets(state);
  assert.match(note().textContent, /^41,275 of 46,337 stars of this study: .*below 20 per cent\.$/);
  assert.equal(note().hidden, false);
  line.setStarSets({ ...state, short: false });
  assert.equal(note().textContent, '');
  line.setStarSets({ visible: false });
  assert.equal(note().textContent, 'Stars: 1.');
  line.dispose();
});

test('Tab and screen reader order follow the button, heading, close button and second-level rows', t => {
  const { app, node } = smallPage(t);
  const line = createProofLine(app, { onAsk() {} });
  line.setView({ title: 'Milky Way', summary: 'The galaxy that is home to the Sun.', changed: 'The map is squeezed.', canReadMore: true, hasPhotos: false });
  line.setStarSets({ visible: true, short: false });
  line.show(answer('', 'measured', 'rebuilt', 'supposed', 'drawn'));
  const btn = node.querySelector('#viewInfoBtn'), panel = node.querySelector('#viewInfoPanel');
  btn.click();

  // Button precedes panel in DOM; panel is a labelled region.
  assert.equal(node.children[0], btn);
  assert.equal(node.children[1], panel);
  assert.equal(panel.getAttribute('role'), 'region');
  assert.equal(panel.getAttribute('aria-labelledby'), 'viewInfoTitle');

  // Exact Tab order of interactive buttons inside #proofLine.
  const tabButtons = node.all().filter(el => el.tagName === 'BUTTON' && !el.hidden && !el.parentElement?.hidden);
  assert.deepEqual(tabButtons.map(b => b.textContent), [
    'i', '×',
    CLASS_TITLES.measured, CLASS_TITLES.rebuilt, CLASS_TITLES.supposed, CLASS_TITLES.drawn,
    'What is not to scale', 'Sources and photographs', 'Read more'
  ]);

  // Each disclosure button sits directly before its controlled body.
  for (const key of ['measured', 'rebuilt', 'supposed', 'drawn', 'scale', 'sources']) {
    const row = node.querySelector(`[data-row="${key}"]`);
    assert.equal(row.children[0].getAttribute('aria-controls'), row.children[1].id);
  }
  line.dispose();
});

// Escape closes what lies on top. The panel lies below popovers/dialogs and above flights and the view.
test('Escape closes the topmost panel first, then the view info panel, then the view', async t => {
  const { app, node } = smallPage(t), line = createProofLine(app, { onAsk() {} }), open = new Set(), closed = [];
  line.show(answer('', 'measured', 'drawn'));
  const btn = node.querySelector('#viewInfoBtn');
  const judge = part(await text('src/judge.js'), '    const escape = event =>', '    window.addEventListener'), above = ['intro', 'dialog', 'help', 'audio'];
  const heard = Function('ABOVE', 'document', 'shut', judge + 'return escape;')('', { querySelector: () => above.some(name => open.has(name)) ? {} : null }, () => shut('judge'));
  const main = await text('src/main.js'), source = part(main, "    if (k === 'escape') {\n      if (hud.dismissMarker", '    // A modal <dialog>');
  const shut = name => open.has(name) && (open.delete(name), closed.push(name), true);
  const hud = { dismissMarker: () => shut('marker'), isExploreIntroOpen: () => open.has('intro'), hideExploreIntro: () => shut('intro'), isAudioPopoverOpen: () => open.has('audio'), closeAudioPopover: () => shut('audio'),
    leaveCinema: () => false, dismissHint: () => shut('hint') };
  const engine = { mode: 'free', proof: { line }, leaveExplore: () => closed.push('view') }, page = { querySelector: () => open.has('dialog') ? {} : null, body: { classList: { contains: () => false } } };
  const cascade = Function('k', 'tag', 'ev', 'hud', 'engine', 'document', 'helpPop', 'setHelpOpen', 'toggleHudVisibility', source);
  const press = () => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' });
    window.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
    if (open.has('judge')) heard(event);
    if (event.defaultPrevented) return;
    cascade('escape', 'BODY', event, hud, engine, page, { get hidden() { return !open.has('help'); } }, () => shut('help'));
    shut('dialog');
  };
  for (const name of ['marker', 'intro', 'dialog', 'help', 'audio', 'hint', 'judge']) {
    open.add(name);
    btn.click();
    node.querySelector('[data-class="measured"]').click();
    assert.deepEqual([line.open, line.asked], [true, 'measured']);
    closed.length = 0;
    press();
    assert.deepEqual([...closed, line.open, line.asked], [name, true, 'measured'], name);
    press();
    assert.deepEqual([...closed, line.open, line.asked], [name, false, null], name);
    press();
    assert.deepEqual(closed, [name, 'view'], name);
  }
  line.dispose();
});

test('Opening the panel at rest draws zero frames; only an open class row requests frames', async t => {
  const { app, node } = smallPage(t);
  const camera = look(vec(0, 0, 10), vec());
  const scene = world(ball(vec(-2, 0, 0), 1, measured('a star', FROM.gaia)), ball(vec(2, 0, 0), 1, drawn('dust')));
  let requests = 0;
  const canvas = app.querySelector('#view'), stage = { scene, canvas, disposed: false, renderer: {}, own: item => item, request: () => requests++ };
  const mode = createProofMode({
    app, stage, camera, glare: { count: 0 }, reduced: () => true, view: () => ({ key: 'a', away: false }), idle: act => act(), page: new EventTarget()
  });
  mode.recede.isReady = () => true;
  mode.sync(0);
  await new Promise(done => setTimeout(done, 400));
  assert.equal(requests, 0, 'zero frames before opening panel');
  node.querySelector('#viewInfoBtn').click();
  assert.equal(mode.line.open, true);
  assert.equal(requests, 0, 'zero frames with panel open at first level');
  node.querySelector('[data-panel="sources"]').click();
  assert.equal(requests, 0, 'zero frames with Sources row open');
  node.querySelector('[data-class="measured"]').click();
  assert.equal(requests, 1, 'class row dims the picture');
  assert.equal(mode.recede.focus, 'measured');
  node.querySelector('[data-class="measured"]').click();
  assert.equal(mode.recede.focus, null);
  mode.dispose();
});

test('An answer reads as plain sentences with a link for each page', () => {
  const pages = [{ label: 'One', url: 'https://example.org/1' }, { label: 'Two', url: 'https://example.org/2' }];
  assert.deepEqual(wordsOf({ sentence: 'A.', notes: ['B.', 'C.'], from: pages }), { text: 'A. B. C.', lead: 'Sources: ', pages });
  assert.equal(wordsOf({ sentence: 'A.', notes: [], from: pages.slice(1) }).lead, 'Source: ');
  const own = wordsOf({ sentence: 'A.', notes: [], from: [OWN] });
  assert.deepEqual(own.pages, []);
  assert.equal(own.lead, OWN.label + '.');
});

test('At rest the line asks for no frame, and the picture moves only while a class is asked for', async () => {
  const camera = look(vec(0, 0, 10), vec()), shown = [];
  const scene = world(ball(vec(-2, 0, 0), 1, measured('a star', FROM.gaia)), ball(vec(2, 0, 0), 1, drawn('dust')));
  let requests = 0, asks;
  const canvas = new EventTarget(), page = new EventTarget(), stage = { scene, canvas, disposed: false, renderer: {}, own: item => item, request: () => requests++ };
  const line = { asked: null, show: proof => shown.push(proof), away() { line.gone = true; }, hide() { line.gone = true; }, dispose() {} };
  let where = { key: 'a', away: false };
  const mode = createProofMode({
    app: null, stage, camera, glare: { count: 0 }, reduced: () => false, view: () => where, idle: act => act(), page,
    makeLine: (app, { onAsk }) => { asks = is => { line.asked = is; onAsk(is); }; return line; }
  });
  mode.recede.isReady = () => true;
  mode.sync(0);
  await new Promise(done => setTimeout(done, 400));
  assert.deepEqual(shown.map(proof => proof.classes.map(entry => entry.is)), [['measured', 'drawn']]);
  assert.equal(requests, 0);
  assert.equal(mode.recede.active, false);
  asks('measured');
  assert.equal(requests, 1);
  let frames = 0;
  while (frames < 200) { const before = requests; mode.before(1 / 60); frames++; if (requests === before) break; }
  assert.ok(frames > 10 && frames < 60, `the fade ends after ${frames} frames`);
  assert.equal(mode.recede.presence('measured'), 1);
  assert.ok(Math.abs(mode.recede.presence('drawn') - FLOOR) < 1e-6);
  // Nothing is prepared while a hand moves the picture. The next pause goes on with it.
  let yields;
  mode.recede.isReady = () => false;
  mode.recede.prepare = async (_, { shouldYield }) => { yields = shouldYield; return !shouldYield(); };
  mode.recede.setFocus(null);
  canvas.dispatchEvent(new Event('pointerdown'));
  asks('drawn');
  await null;
  assert.equal(yields(), true);
  await new Promise(done => setTimeout(done));
  assert.equal(mode.recede.focus, null);
  page.dispatchEvent(new Event('pointerup'));
  assert.equal(yields(), false);
  // Only a hand that moves the picture counts. The other buttons of a mouse do not, and a hand may let go anywhere.
  const hand = (target, name, pointerId, pointerType = 'touch', button = 0) => target.dispatchEvent(Object.assign(new Event(name), { pointerId, pointerType, button }));
  hand(canvas, 'pointerdown', 1, 'mouse', 2);
  assert.equal(yields(), false, 'the right button');
  for (const finger of [1, 2]) hand(canvas, 'pointerdown', finger);
  hand(page, 'pointerup', 1);
  assert.equal(yields(), true, 'the second finger still holds');
  hand(page, 'pointercancel', 2);
  assert.equal(yields(), false);
  hand(canvas, 'pointerdown', 3, 'mouse');
  assert.equal(yields(), true);
  page.dispatchEvent(new Event('blur'));
  assert.equal(yields(), false, 'the window lost the hand');
  asks('drawn');
  await new Promise(done => setTimeout(done));
  assert.equal(mode.recede.focus, 'drawn');
  // A flight starts: everything returns to its full light.
  where = { key: 'b', away: true };
  mode.sync(1);
  assert.equal(line.gone, true);
  where = null;
  mode.sync(0);
  assert.equal(mode.recede.active, false);
  mode.dispose();
});

test('A class that has only the sky or small things to show never leaves a nearly black picture', async () => {
  const camera = look(vec(0, 0, 10), vec()), sky = ball(vec(), 900, measured('the stars behind', FROM.sky, { back: true }));
  sky.userData.shows.radius = 0;
  // The camera is inside the sky. A planet with rings, a small drawn probe and a moon of more than a quarter of its size.
  const planet = ball(vec(), 2, rebuilt('a planet', FROM.scope)), probe = ball(vec(3, 0, 2), .1, drawn('a probe')), moon = ball(vec(-3, 0, 0), .6, supposed('a moon', FROM.s1));
  const slight = (...things) => Object.fromEntries(proofOf(world(...things), camera).classes.map(entry => [entry.is, entry.slight]));
  assert.deepEqual(slight(sky, planet, probe, moon), { measured: true, rebuilt: false, supposed: false, drawn: true });
  // The orbit of the moon spans more room than the planet, and still it is a thin line. Rings are a body.
  const orbit = new T.LineLoop(new T.BufferGeometry().setFromPoints([vec(-3, 0, 0), vec(0, 0, 3), vec(3, 0, 0)]), new T.LineBasicMaterial()), ring = new T.Mesh(new T.RingGeometry(3, 4), new T.MeshBasicMaterial());
  for (const part of [orbit, ring]) { part.geometry.computeBoundingSphere(); part.userData.proof = drawn('a part of the drawing'); }
  assert.deepEqual([slight(planet, orbit), slight(planet, orbit, ring)].map(({ drawn }) => drawn), [true, false]);
  // A ribbon says that it is a thin line. A shape counts from the first look, before the renderer has measured it.
  ring.userData.proof = drawn('a part of the drawing', undefined, { at: { thin: true } });
  assert.equal(slight(planet, ring).drawn, true);
  ring.userData.proof = drawn('a part of the drawing');
  ring.geometry.boundingSphere = null;
  assert.equal(slight(planet, ring).drawn, false);
  // The lens of a black hole fills the picture. Without it only the sky behind is left.
  const hole = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial());
  hole.frustumCulled = false;
  hole.position.copy(camera.position);
  hole.userData.proof = drawn('a black hole');
  assert.deepEqual(slight(sky, hole), { measured: true, drawn: false });
  // Stars that are counted blaze on their own, those of the sky behind do not.
  const points = back => { const stars = new T.Points(new T.BufferGeometry().setFromPoints([vec(1, 1, 0), vec(-1, 1, 0)]), new T.PointsMaterial()); stars.userData.shows = { proof: measured('stars', FROM.study, { back, stars: { name: 'Stars', parts: [[2, 'drawn']] } }) }; return stars; };
  assert.deepEqual([false, true].map(back => slight(planet, points(back)).measured), [false, true]);
  // A galaxy of points has no body, and neither has a picture where every body is small. Nothing there has a shape to keep.
  const galaxy = new T.Points(new T.BufferGeometry().setFromPoints([vec(1, 1, 0), vec(-1, 1, 0)]), new T.PointsMaterial());
  galaxy.userData.proof = rebuilt('the whole Milky Way', FROM.arms);
  assert.deepEqual([.1, 2].map(radius => slight(galaxy, ball(vec(), radius, measured('a nebula', FROM.scope))).rebuilt), [false, true]);
  // The same points drawn as triangles are a mesh below them, and still no body.
  const cloud = new T.Points(galaxy.geometry.clone(), new T.ShaderMaterial({ vertexShader: 'void main(){gl_Position=vec4(position,1.);gl_PointSize=2.;}', fragmentShader: 'void main(){gl_FragColor=vec4(gl_PointCoord,0.,1.);}' }));
  cloud.userData.proof = galaxy.userData.proof;
  const triangles = attachPointTriangles(cloud, { maxDiameterPx: 4 });
  assert.deepEqual([.1, 2].map(radius => slight(cloud, ball(vec(), radius, measured('a nebula', FROM.scope))).rebuilt), [false, true]);
  triangles.dispose();
  // Stars all around and nothing else: no body is there that could turn black.
  assert.deepEqual(slight(sky), { measured: false });
  // Size counts and not distance, so an approach to the planet changes nothing.
  for (const away of [4, 40, 400]) { camera.position.set(0, 0, away); camera.updateMatrixWorld(); assert.equal(slight(sky, planet).measured, true, away); }
  camera.position.set(0, 0, 10);
  camera.updateMatrixWorld();

  const time = clock(), scene = world(sky, planet, moon), stage = { scene, disposed: false, renderer: {}, own: item => item, request() {} };
  let asks, where = { key: 'a', away: false };
  const line = { asked: null, show: () => false, away() {}, hide() {}, dispose() {} };
  const mode = createProofMode({ app: null, stage, camera, glare: { count: 0 }, reduced: () => true, view: () => where, idle: act => act(), time, page: new EventTarget(),
    makeLine: (app, { onAsk }) => { asks = is => { line.asked = is; onAsk(is); }; return line; } });
  mode.recede.isReady = () => true;
  const run = seconds => { for (let i = 0; i < 60 * seconds; i++) { mode.sync(0); time.pass(1000 / 60); mode.before(1 / 60); } };
  const left = group => +mode.recede.presence(group).toFixed(6);
  run(1);
  assert.equal(left('rebuilt'), 1);
  asks('measured');
  run(1);
  assert.deepEqual(['measured', 'rebuilt', 'supposed'].map(left), [1, DIM, DIM]);
  asks('supposed');
  run(1);
  assert.deepEqual(['measured', 'rebuilt', 'supposed'].map(left), [FLOOR, FLOOR, 1]);
  // The planet grows while the camera comes closer, and the moon falls below the share. The light stays as it is until somebody asks again.
  camera.position.set(1, 0, 5);
  camera.updateMatrixWorld();
  run(8);
  assert.equal(proofOf(scene, camera).classes.find(({ is }) => is === 'supposed').slight, true);
  assert.equal(left('rebuilt'), FLOOR);
  // Another view decides again, also for a question that is kept.
  where = { key: 'b', away: false };
  run(2);
  assert.equal(left('rebuilt'), DIM);
  asks(null);
  run(1);
  assert.equal(mode.recede.active, false);
  mode.dispose();
});

test('Whatever ends a question also ends its preparation and everything that was planned', async () => {
  const camera = look(vec(0, 0, 10), vec()), scenes = [0, 1].map(() => world(ball(vec(-2, 0, 0), 1, measured('a star', FROM.gaia)), ball(vec(2, 0, 0), 1, drawn('dust'))));
  const ways = { 'the Story': s => { s.where = null; }, 'another scene': s => { s.stage.scene = scenes[1]; }, 'a flight': s => { s.where = { key: 'b', away: true }; }, 'a second tap': s => s.asks(null) };
  for (const [name, end] of Object.entries(ways)) for (const asked of [true, false]) for (const linked of asked ? [true, false] : [false]) {
    // Nobody asks: after a calm moment the first question is prepared. A second tap needs a question.
    if (!asked && name === 'a second tap') continue;
    const where = [name, asked && 'asked', linked && 'linked'].filter(Boolean).join(', '), time = clock(), s = { stage: { scene: scenes[0], disposed: false, renderer: {}, own: item => item, request() {} }, where: { key: 'a', away: false } }, jobs = [];
    let reads = 0;
    const line = { asked: null, show() { reads++; return false; }, away() { if (line.asked) s.asks(null); }, hide() { if (line.asked) s.asks(null); }, dispose() {} };
    const mode = createProofMode({ app: null, stage: s.stage, camera, glare: { count: 0 }, reduced: () => false, view: () => s.where, idle: act => act(), time, page: new EventTarget(),
      makeLine: (app, { onAsk }) => { s.asks = is => { line.asked = is; onAsk(is); }; return line; } });
    mode.recede.isReady = () => linked;
    mode.recede.prepare = (_, { shouldYield }) => new Promise(done => jobs.push({ shouldYield, done }));
    mode.sync(0);
    time.pass(300);
    if (asked) s.asks('measured'); else time.pass(3000);
    assert.equal(jobs.length, linked ? 0 : 1, where);
    if (linked) { mode.before(1 / 60); assert.equal(mode.recede.focus, 'measured'); } else assert.equal(jobs[0].shouldYield(), false, where);
    const before = reads;
    end(s);
    mode.sync(0);
    assert.equal(line.asked, null, where);
    if (!linked) assert.equal(jobs[0].shouldYield(), true, where + ': the preparation goes on');
    // An answer that comes late changes nothing.
    jobs[0]?.done(true);
    for (let i = 0; i < 4; i++) await null;
    assert.equal(mode.recede.focus, null, where);
    if (name !== 'another scene' && name !== 'a second tap') { time.pass(9000); assert.equal(reads, before, where + ': a look was still planned'); }
    // The words of another scene are read as soon as after an arrival.
    if (name === 'another scene') { assert.equal(mode.recede.active, false, where); time.pass(300); assert.equal(reads, before + 1, where); }
    for (let i = 0; i < 60; i++) mode.before(1 / 60);
    assert.equal(mode.recede.active, false, where);
    mode.dispose();
  }
});

test('One look at the scene serves the words and the picture', () => {
  const time = clock(), camera = look(vec(0, 0, 10), vec()), scene = world(ball(vec(-2, 0, 0), 1, measured('a star', FROM.gaia)), ball(vec(2, 0, 0), 1, drawn('dust')));
  const layer = scene.children[0].userData.shows, stage = { scene, disposed: false, renderer: {}, own: item => item, request() {} };
  let looks = 0, reads = 0, asks;
  scene.children[0].userData.shows = () => { looks++; return layer; };
  const line = { asked: null, show() { reads++; return true; }, away() {}, hide() {}, dispose() {} };
  const mode = createProofMode({ app: null, stage, camera, glare: { count: 0 }, reduced: () => true, view: () => ({ key: 'a', away: false }), idle: act => act(), time, page: new EventTarget(),
    makeLine: (app, { onAsk }) => { asks = is => { line.asked = is; onAsk(is); }; return line; } });
  mode.recede.isReady = () => true;
  mode.sync(0);
  time.pass(300);
  asks('drawn');
  looks = reads = 0;
  for (let i = 0; i < 4; i++) { mode.sync(0); time.pass(1300); }
  assert.deepEqual([reads, looks], [4, 4]);
  mode.dispose();
});

test('A picture that stays the same is read less and less often, and any change brings the reading back', () => {
  const time = clock(), camera = look(vec(0, 0, 10), vec()), scene = world(ball(vec(), 1, measured('a star', FROM.gaia)));
  const stage = { scene, disposed: false, renderer: {}, own: item => item, request() {} };
  let reads = 0, news = true, where = { key: 'a', away: false };
  const line = { asked: null, show() { reads++; return news; }, away() {}, hide() {}, dispose() {} };
  const mode = createProofMode({ app: null, stage, camera, glare: { count: 0 }, reduced: () => false, view: () => where, idle: act => act(), makeLine: () => line, time, page: new EventTarget() });
  mode.recede.isReady = () => true;
  // Sixty frames a second, as in every view where something moves.
  const run = (seconds, each = () => {}) => { const before = reads; for (let i = 0; i < 60 * seconds; i++) { each(); mode.sync(0); time.pass(1000 / 60); } return reads - before; };
  assert.equal(run(.5), 1);
  news = false;
  run(20);
  const calm = run(30), moving = run(30, () => { camera.position.x += .001; camera.updateMatrixWorld(); });
  assert.ok(calm >= 5 && calm <= 8, calm + ' reads in half a minute');
  assert.ok(moving >= 20 && moving <= 26, moving + ' reads while the camera moves');
  run(20);
  // Another view is read at once.
  where = { key: 'b', away: false };
  assert.equal(run(.5), 1);
  run(20);
  // So is something new in the same view, such as a map that has arrived.
  news = true;
  assert.ok(run(15) >= 8);
  mode.dispose();
});

test('A kept question is answered again after the graphics card was reset', async () => {
  const time = clock(), camera = look(vec(0, 0, 10), vec());
  const scene = world(ball(vec(-2, 0, 0), 1, measured('a star', FROM.gaia)), ball(vec(2, 0, 0), 1, drawn('dust')));
  let requests = 0, prepared = 0, ready = true;
  const stage = { scene, disposed: false, renderer: {}, own: item => item, request: () => requests++ };
  const line = { asked: null, show: () => false, away() {}, hide() {}, dispose() {} };
  const mode = createProofMode({ app: null, stage, camera, glare: { count: 0 }, reduced: () => true, view: () => ({ key: 'a', away: false }), idle: act => act(), makeLine: () => line, time, page: new EventTarget() });
  mode.recede.isReady = () => ready;
  mode.recede.prepare = async () => { prepared++; return ready = true; };
  const run = async seconds => { for (let i = 0; i < 60 * seconds; i++) { mode.sync(0); time.pass(1000 / 60); await null; } };
  await run(1);
  line.asked = 'measured';
  await run(6);
  assert.equal(mode.recede.focus, 'measured');
  assert.equal(prepared, 0);
  const calm = requests;
  await run(12);
  assert.equal(requests, calm, 'a question that is answered asks for no frame');
  // The programs are gone with the old context.
  ready = false;
  await run(6);
  assert.equal(prepared, 1);
  assert.ok(requests > calm);
  assert.equal(mode.recede.focus, 'measured');
  mode.dispose();
});

test('If something of another class cannot step back, the words answer alone and the picture stays as it is', () => {
  const time = clock(), camera = look(vec(0, 0, 10), vec()), scene = world(ball(vec(-2, 0, 0), 1, measured('a star', FROM.gaia)), ball(vec(2, 0, 0), 1, drawn('dust')));
  let requests = 0, asks, refused = scene.children[1];
  const stage = { scene, disposed: false, renderer: {}, own: item => item, request: () => requests++ }, line = { asked: null, show: () => false, away() {}, hide() {}, dispose() {} };
  const mode = createProofMode({ app: null, stage, camera, glare: { count: 0 }, reduced: () => true, view: () => ({ key: 'a', away: false }), idle: act => act(), time, page: new EventTarget(),
    makeLine: (app, { onAsk }) => { asks = is => { line.asked = is; onAsk(is); }; return line; } });
  mode.recede.isReady = () => true;
  mode.recede.keepsLight = object => object === refused;
  const run = seconds => { for (let i = 0; i < 60 * seconds; i++) { mode.sync(0); time.pass(1000 / 60); mode.before(1 / 60); } }, light = () => ['measured', 'drawn'].map(is => +mode.recede.presence(is).toFixed(6));
  run(1);
  asks('measured');
  run(6);
  assert.deepEqual([light(), mode.recede.active], [[1, 1], false]);
  const calm = requests;
  run(12);
  assert.equal(requests, calm, 'and it asks for no frame');
  // Its own class is no problem: everything else steps back.
  asks('drawn');
  run(1);
  assert.deepEqual(light(), [FLOOR, 1]);
  // The driver takes the program after all, or refuses one while the question is open.
  asks('measured');
  refused = null;
  run(6);
  assert.deepEqual(light(), [1, FLOOR]);
  refused = scene.children[1];
  run(6);
  assert.deepEqual(light(), [1, 1]);
  mode.dispose();
});

test('Every switch that changes the picture in place is a new view for the line', async () => {
  const engine = await text('src/engine.js'), state = { bootWarming: false, hud: {}, mode: 'free', caseFromFilm: false, activeSceneKey: 'cosmic', freeStopKey: 'milky-way', activeCaseObj: null, hypotheses: null,
    freeGlide: null, enteringStar: false, landing: null, leaving: null, dawn: -1, mapFilter: 'all', rings: false, discWarp: false, realGalaxiesVisible: false, activeCaseModelOverride: null, getGlobalStarFilter: () => 'true', solar: { venusView: 'natural' }, caseBare: false, cosmic: { starSets: { shown: '' } },
    getShownProximaView: () => 'control', proximaClimateState: name => name + ' loading' };
  const view = Function('state', `with (state) return ({ ${part(engine, 'view: veil => bootWarming', '\n  }));')} }).view;`)(state), keys = new Set([view(0).key]);
  const changes = { mapFilter: 'finds', realGalaxiesVisible: true, activeCaseModelOverride: 'dust-disk', getGlobalStarFilter: () => 'halpha', solar: { venusView: 'radar' }, activeCaseObj: { id: 'x' }, freeStopKey: 'saturn', getShownProximaView: () => 'rock', proximaClimateState: name => name + ' ready' };
  // The stand-ins above carry names that the module really has.
  for (const name of engine.match(/import \{([^}]+)\} from '\.\/proxima-climate\.js'/)[1].split(',')) assert.equal(typeof climate[name.trim()], 'function', name.trim() + ' is exported');
  for (const [name, value] of Object.entries(changes)) { state[name] = value; keys.add(view(0).key); assert.equal(keys.size, 2 + Object.keys(changes).indexOf(name), name); }
  for (const [name, value] of [['solar', { ...state.solar, jupiterView: 'cassini' }], ['rings', true], ['discWarp', true], ['cosmic', { starSets: { shown: 'closer' } }], ['cosmic', { starSets: { shown: 'study' } }]]) { const { size } = keys; state[name] = value; keys.add(view(0).key); assert.equal(keys.size, size + 1, name); }
  assert.equal(view(0).key, view(0).key);
  state.solar = null;
  assert.ok(view(0).key);
  assert.equal(view(.5).away, true);
  // The first flight asks for one thing at a time.
  state.hud.flightPractice = {};
  assert.equal(view(0), null);
  state.hud.flightPractice = null;
  assert.ok(view(0));
  // An open question about the cause hides the line, or it would name the answer.
  state.caseBare = true;
  assert.equal(view(0), null);
  state.caseBare = false;
  assert.ok(view(0));
  // A star page has its own words beside it. Nothing is prepared for a button that is not there.
  state.mode = 'case';
  assert.equal(view(0), null);
  state.mode = 'free';
  assert.ok(view(0));
  state.mode = 'film';
  assert.equal(view(0), null);
});
