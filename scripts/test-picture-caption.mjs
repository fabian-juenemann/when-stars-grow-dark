import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { bodyLayer, captionOf, CHANGED, CHANGED_3, CHANGED_NC, creditOf, earthLayer, GAIA, HEIGHTS, layersIn, licensed, SOURCES } from '../src/picture-caption.js';
import { starProof } from '../src/proof-causes.js';
import { checkedProof } from '../src/proof-cosmic.js';
import { viewCaption } from '../src/cosmic-scale.js';
import { pointInFrame } from '../src/picture-sight.js';
import { ICE_GIANTS, JUPITER_VIEWS, VENUS_VIEWS } from '../src/planet-views.js';
import { ringLayer } from '../src/saturn-rings.js';
import { makersOf } from './reading-files.mjs';
import { sunMaps } from '../src/sun-maps.js';
import { sunCorona, sunMissing, sunView, viewSunCorona } from '../src/sun-corona.js';
import { captureCanvasPng } from '../../salt-engine/engine/screenshot.js';

const root = new URL('../', import.meta.url);
const text = path => readFile(new URL(path, root), 'utf8');
function view(width = 1280, height = 800) {
  const camera = new T.PerspectiveCamera(50, width / height, .01, 5000);
  camera.updateMatrixWorld();
  return camera;
}
// A scene with one ball for each [centre, radius, what it shows].
function scene(...balls) {
  const all = new T.Scene();
  for (const [centre, radius, shows] of balls) {
    const ball = new T.Mesh(new T.SphereGeometry(radius));
    ball.position.set(...centre);
    ball.userData.shows = typeof shows === 'string' ? { key: shows, name: shows, radius, data: 'Maker of ' + shows } : shows;
    all.add(ball);
  }
  all.updateMatrixWorld(true);
  return all;
}
const subject = (balls, more, camera = view()) => captionOf(scene(...balls), camera, { place: 'nowhere', slug: 'place', ...more }).subject;

test('Every layer that the renderer draws is credited, and no other', () => {
  const credit = (all, camera = view()) => creditOf(layersIn(all, camera));
  // Its size makes no difference. A body behind the camera, beside the picture or
  // switched off is not drawn at all.
  assert.equal(credit(scene([[0, 0, -10], 2, 'near'], [[100, 0, -400], .1, 'dot'], [[0, 0, 10], 2, 'behind'], [[40, 0, -10], 2, 'beside'])),
    'Data in this scene: Maker of near · Maker of dot');
  const off = scene([[0, 0, -10], 2, 'off']);
  off.children[0].visible = false;
  assert.equal(credit(off), '');
  // A layer decides in each frame. One that failed to load says nothing.
  let map = null;
  const late = scene([[0, 0, -10], 2, () => map && { data: map }]);
  assert.equal(credit(late), '');
  map = 'NASA';
  assert.equal(credit(late), 'Data in this scene: NASA');
  // A part without words of its own belongs to the group above it, a hidden group hides all.
  const group = new T.Group(), part = new T.Mesh(new T.SphereGeometry(1)), drawn = new T.Mesh(new T.SphereGeometry(1));
  group.userData.shows = { data: ['A', 'B'], filled: 'Uranus' };
  drawn.userData.shows = [{ illustrated: 'rings' }, { illustrated: ['rings', 'haze'], words: 'Own words' }];
  group.add(part, drawn);
  group.position.z = -5;
  const nested = new T.Scene().add(group);
  nested.updateMatrixWorld(true);
  assert.equal(credit(nested), 'Own words · Data in this scene: A · B · Unmapped parts filled in: Uranus · Illustrated: rings, haze');
  part.visible = false;
  assert.equal(credit(nested), 'Own words · Illustrated: rings, haze');
  group.visible = false;
  assert.equal(credit(nested), '');
});

test('What a nearer globe hides as a whole is not credited', () => {
  const near = [[0, 0, -10], 2, 'near'], at = (x, z = -30, radius = 1) => [[x, 0, z], radius, 'far'];
  const makers = (...balls) => layersIn(scene(...balls), view()).map(layer => layer.key);
  assert.deepEqual(makers(near, at(0)), ['near']);
  assert.deepEqual(makers(at(0), near), ['near'], 'the order in the scene does not matter');
  // Its edge looks out as soon as its centre stands beyond 30 tan(asin(1 / 5) - asin(1 / 30)).
  assert.deepEqual(makers(near, at(4.9)), ['near']);
  assert.deepEqual(makers(near, at(5.3)), ['near', 'far']);
  // In front of the globe, around it, or as large as a planet behind a moon, a body stays.
  assert.deepEqual(makers(near, at(0, -5, .5)), ['near', 'far']);
  assert.deepEqual(makers(near, at(0, -10, 3)), ['near', 'far']);
  assert.deepEqual(makers(near, at(0, -30, 9)), ['near', 'far']);
  // An open body hides nothing, and neither does one that still fades in. A flattened
  // one hides more beyond its equator than beyond its poles.
  const like = more => [near[0], near[1], { key: 'near', name: 'near', radius: 2, ...more }];
  assert.deepEqual(makers(like({ open: true }), at(0)), ['near', 'far']);
  assert.deepEqual(makers(like({ light: .9 }), at(0)), ['near', 'far']);
  assert.deepEqual(makers(like({ flatten: .9 }), at(0)), ['near']);
  const over = [[0, 4.6, -30], 1, 'far'], side = at(4.6), pole = new T.Vector3(1, 0, 0);
  assert.deepEqual([makers(near, side), makers(near, over)], [['near'], ['near']]);
  assert.deepEqual([makers(like({ flatten: .9 }), side), makers(like({ flatten: .9 }), over)], [['near'], ['near', 'far']]);
  assert.deepEqual([makers(like({ flatten: .9, axis: pole }), side), makers(like({ flatten: .9, axis: pole }), over)], [['near', 'far'], ['near']], 'lying on its side');
  // From inside, a globe hides nothing either.
  const around = scene([[0, 0, 0], 3, 'home'], at(0));
  around.children[0].material.side = T.BackSide;
  assert.deepEqual(layersIn(around, view()).map(layer => layer.key), ['home', 'far']);
  // A part of its own, such as haze or a ring, goes with the body or looks out from behind it.
  const halo = size => {
    const all = scene(near, at(0)), part = new T.Mesh(new T.SphereGeometry(size));
    part.userData.shows = { illustrated: 'haze' };
    all.children[1].add(part);
    all.updateMatrixWorld(true);
    return creditOf(layersIn(all, view()));
  };
  assert.equal(halo(1.1), 'Data in this scene: Maker of near');
  assert.equal(halo(8), 'Data in this scene: Maker of near · Illustrated: haze');
  // A layer goes only if all of its objects are hidden.
  const glow = scene(near, at(0)), light = new T.Mesh(new T.SphereGeometry(8));
  glow.children[1].add(light);
  glow.updateMatrixWorld(true);
  assert.equal(creditOf(layersIn(glow, view())), 'Data in this scene: Maker of near · Maker of far');
  assert.equal(captionOf(glow, view(), { held: 'far' }).subject, 'near', 'its glow is no subject');
  light.visible = false;
  assert.equal(creditOf(layersIn(glow, view())), 'Data in this scene: Maker of near');
  // The renderer never leaves this one out. It still counts as near its body, or as everywhere without one.
  glow.children[1].frustumCulled = false;
  assert.equal(creditOf(layersIn(glow, view())), 'Data in this scene: Maker of near');
  glow.children[1].userData.shows = { data: 'Maker of far' };
  assert.equal(creditOf(layersIn(glow, view())), 'Data in this scene: Maker of near · Maker of far');
});

test('The open card names the picture, otherwise the largest body in it does', () => {
  const near = [[-3, 0, -10], 2, 'near'], far = [[5, 0, -20], 2, 'far'];
  assert.equal(subject([far, near]), 'near');
  assert.equal(subject([far, near], { held: 'far', title: 'Act' }), 'Act · far');
  assert.equal(subject([far, near], { held: 'elsewhere' }), 'near');
  // A dot is no subject unless its card is open. Outside the frame it never is one.
  assert.equal(subject([[[0, 0, -400], 2, 'dot']]), 'nowhere');
  assert.equal(subject([[[0, 0, -400], 2, 'dot']], { held: 'dot' }), 'dot');
  assert.equal(subject([[[0, 0, 400], 2, 'dot']], { held: 'dot' }), 'nowhere');
  // An upright picture cuts off what stands at the side.
  assert.equal(subject([[[5, 0, -10], 1, 'side']], {}, view(1600, 800)), 'side');
  assert.equal(subject([[[5, 0, -10], 1, 'side']], {}, view(390, 844)), 'nowhere');
  // A globe hides what is behind it, a spacecraft or a galaxy does not.
  const back = [[0, 0, -30], 2, 'back'], front = [[0, 0, -10], 2, 'front'];
  assert.equal(subject([front, back], { held: 'back' }), 'front');
  assert.equal(subject([[...front.slice(0, 2), { key: 'open', name: 'open', radius: 2, open: true }], back], { held: 'back' }), 'back');
  assert.equal(subject([front, [[0, 0, -30], 9, 'back']], { held: 'back' }), 'back', 'its edge looks out');
  // From inside, a body is the place.
  const inside = scene([[0, 0, 0], 3, { key: 'home', name: 'home', radius: 3, place: 'inside home' }]);
  inside.children[0].material.side = T.BackSide;
  assert.deepEqual(captionOf(inside, view(), { place: 'nowhere', slug: 'place' }), { slug: 'home', subject: 'inside home', credit: '' });
  // The file is named after the same thing as the picture, in the film as well.
  const act = { title: 'Act', place: 'nowhere', slug: 'act-1' }, name = (...balls) => { const { slug, subject } = captionOf(scene(...balls), view(), act); return [slug, subject]; };
  assert.deepEqual(name(near), ['near', 'Act · near']);
  assert.deepEqual(name([[0, 0, -10], 2, { key: 'c1', place: 'Case 1' }]), ['c1', 'Act · Case 1']);
  assert.deepEqual(name([[0, 0, -10], 2, { data: 'stars' }]), ['act-1', 'Act · nowhere']);
});

test('Each body has a source, and without its map it is an illustration without a credit', async t => {
  const licences = await text('THIRD_PARTY_LICENSES.md');
  // The makers that the scenes name themselves are in the same list.
  const scenes = await Promise.all(['scene-cosmic', 'survey-field', 'virgo-field', 'black-hole-stage', 'engine', 'stage-scale-giants'].map(name => text(`src/${name}.js`)));
  const named = scenes.flatMap(source => [...source.matchAll(/data: ?(\[[^\]]+\]|'[^']+')/g)].flatMap(([, list]) => [...list.matchAll(/'([^']+)'/g)].map(([, maker]) => maker)));
  named.push('Cosmicflows-4', '2MRS', '6dFGS', 'SDSS', 'Blue Marble');
  assert.ok(named.length > 13 && named.includes('NASA/ESA Hubble, Meyer et al. (2013)') && named.includes('MCXC') && named.includes('ESA/Planck Collaboration, ESA Standard Licence'));
  for (const credit of [...Object.values(SOURCES), ...Object.values(VENUS_VIEWS).map(o => o.credit), GAIA, ...named]) {
    for (const words of makersOf(credit)) {
      assert.ok(licences.includes(words), words + ' is not in THIRD_PARTY_LICENSES.md');
    }
  }
  for (const key of Object.keys(SOURCES)) {
    const real = bodyLayer(key), { proof, ...plain } = bodyLayer(key, false);
    assert.equal(real.data, SOURCES[key]);
    assert.deepEqual(plain, { key, name: plain.name, illustrated: plain.name });
    assert.doesNotMatch(JSON.stringify([real, plain, proof]), /[\u2010-\u2015]|undefined/);
  }
  assert.equal(creditOf([bodyLayer('halley')]), 'Illustrated: ' + bodyLayer('halley').name);
  // No camera has seen all of Uranus. The caption says so for every direction.
  for (const key of ['uranus', 'neptune']) {
    assert.equal(creditOf([bodyLayer(key)]), `Data in this scene: ${ICE_GIANTS[key].credit} · Unmapped parts filled in: ${bodyLayer(key, false).name}`);
    assert.equal(bodyLayer(key).name, ICE_GIANTS[key].caption);
  }
  // The clouds of Earth are credited only while they are drawn.
  assert.equal(creditOf([earthLayer(true)]), 'Data in this scene: NASA Earth Observatory · NASA VIIRS Atmosphere SIPS, clouds mainly of 20 March 2026 · Unmapped parts filled in: clouds at the poles of Earth');
  assert.deepEqual(earthLayer(false), bodyLayer('earth_solar'));
  assert.deepEqual(earthLayer(false, false), bodyLayer('earth_solar', false));
  // The clouds can arrive before the daylight. The globe below them is then drawn, and they are not.
  assert.equal(creditOf([earthLayer(true, false)]), `Data in this scene: NASA VIIRS Atmosphere SIPS, clouds mainly of 20 March 2026 · Unmapped parts filled in: clouds at the poles of Earth · Illustrated: ${bodyLayer('earth_solar').name}`);
  assert.equal(earthLayer(true, false).proof.is, 'drawn');
  // "How do we know?" names both maps, and says where the clouds were changed.
  assert.deepEqual(earthLayer(true).proof.from.map(source => source.label), ['NASA Blue Marble', 'NOAA-20 clouds']);
  assert.match(earthLayer(true).proof.note, /20 March 2026, filled in at the poles\.$/);
  assert.match(earthLayer(true, true, true).proof.note, /20 March 2026, left out over Europe\.$/);
  // The radar map does not depend on the clouds. The other views do.
  for (const name of Object.keys(VENUS_VIEWS)) {
    const { caption, credit } = VENUS_VIEWS[name], shown = bodyLayer('venus', true, name);
    assert.deepEqual([shown.name, shown.data, shown.filled, shown.reconstructed], [caption, credit, 'Venus', name !== 'radar' && 'Venus']);
    const { proof, ...plain } = bodyLayer('venus', false, name);
    assert.deepEqual(name === 'radar' ? { ...plain, proof } : plain, name === 'radar' ? shown : { key: 'venus', name: 'Venus', illustrated: 'Venus' });
  }
  // Both views of Jupiter join many images. Each names its own source, and an unknown view is the first one.
  for (const name of Object.keys(JUPITER_VIEWS)) {
    const { caption, credit } = JUPITER_VIEWS[name], { proof, ...words } = bodyLayer('jupiter', true, name);
    assert.deepEqual(words, { key: 'jupiter', name: caption, data: credit, reconstructed: 'Jupiter' });
    // "How do we know?" opens the page of the view and tells what was changed.
    assert.match(proof.from[0].label + proof.note, name === 'cassini' ? /^Cassini and Juno.*raised 1\.5 times\.$/ : /^Hubble.*strengthened\.$/);
  }
  assert.deepEqual(bodyLayer('jupiter'), bodyLayer('jupiter', true, 'hubble'));
  // The view by Cassini has a map of its own and does not need the first one.
  assert.deepEqual(bodyLayer('jupiter', false, 'cassini'), bodyLayer('jupiter', true, 'cassini'));
  const { proof: plain, ...missing } = bodyLayer('jupiter', false, 'hubble');
  assert.deepEqual([missing, plain.is], [{ key: 'jupiter', name: 'Jupiter', illustrated: 'Jupiter' }, 'drawn']);
  assert.match(creditOf([bodyLayer('jupiter', true, 'cassini')]), /Björn Jónsson, CC BY 3\.0 · Reconstructed: Jupiter$/);
  // Two looks of the Sun are drawn, one of them without its maps.
  assert.match(creditOf([bodyLayer('sun', true, 'halpha')]), /^Data in this scene: NASA\/SDO.* · Illustrated: hydrogen light/);
  assert.equal(creditOf([bodyLayer('sun', false, 'coronagraph')]), 'Illustrated: corona of the Sun');
  assert.equal(creditOf([bodyLayer('sun', true, 'coronagraph')]), 'Data in this scene: Eclipse of 8 April 2024: C. Liefke, CC BY 4.0 · Illustrated: brightness and direction of the corona of the Sun');
  assert.match(licences, /8 April 2024 by Carolin Liefke/);
  // Each view of the Sun waits for its own maps.
  const views = ['true', 'halpha', 'coronagraph'], real = () => views.map(sunMissing);
  t.after(() => { sunMaps.uSunMaps.value = sunCorona.uCoronaMaps.value = 0; });
  assert.deepEqual(real(), ['map', 'map', 'photo']);
  sunMaps.uSunMaps.value = 1;
  assert.deepEqual(real(), ['', '', 'photo']);
  sunCorona.uCoronaMaps.value = 1;
  assert.deepEqual(real(), ['', '', '']);
  // A saved picture credits the photograph only where the view shows it: not above a pole, not with the open disc.
  t.after(() => viewSunCorona(true, 1));
  const credit = (covered, side) => (viewSunCorona(covered, side), creditOf([bodyLayer('sun', !sunMissing('coronagraph'), sunView('coronagraph'))]));
  assert.match(credit(true, 1), /C\. Liefke/);
  assert.equal(credit(true, .09), 'Illustrated: corona of the Sun');
  assert.match(credit(true, .28), /C\. Liefke/);
  assert.equal(credit(false, 1), creditOf([bodyLayer('sun', true, 'true')]));
  assert.doesNotMatch(credit(false, 1), /Liefke|covered/);
  assert.deepEqual(views.map(sunView), ['true', 'halpha', 'true']);
  sunMaps.uSunMaps.value = 0;
  assert.equal(sunMissing('coronagraph'), 'map');
});

test('A licence that asks for its address and for a word on changes gets both', async () => {
  const front = shows => captionOf(scene([[0, 0, -10], 2, { key: 'it', name: 'It', ...shows }]), view());
  assert.equal(CHANGED, 'Changed for this view. CC BY 4.0: https://creativecommons.org/licenses/by/4.0/');
  assert.equal(front({ data: 'ESA, CC BY 4.0', illustrated: 'haze' }).credit, 'Data in this scene: ESA, CC BY 4.0 · Illustrated: haze · ' + CHANGED);
  assert.equal(front({ words: 'ESO · CC BY 4.0' }).credit, 'ESO · CC BY 4.0 · ' + CHANGED);
  assert.equal(CHANGED_3, 'Changed for this view. CC BY 3.0: https://creativecommons.org/licenses/by/3.0/');
  assert.equal(front({ data: 'Maker, CC BY 3.0' }).credit, 'Data in this scene: Maker, CC BY 3.0 · ' + CHANGED_3);
  assert.equal(CHANGED_NC, 'Changed for this view. CC BY-NC 3.0 IGO: https://creativecommons.org/licenses/by-nc/3.0/igo/');
  assert.equal(front({ data: GAIA }).credit, 'Data in this scene: ' + GAIA + ' · ' + CHANGED_NC);
  assert.equal(front({ data: ['Maker, CC BY 3.0', 'ESA, CC BY 4.0'] }).credit, 'Data in this scene: Maker, CC BY 3.0 · ESA, CC BY 4.0 · ' + CHANGED + ' · CC BY 3.0: https://creativecommons.org/licenses/by/3.0/', 'changed stands once');
  assert.equal(front({}).credit, '');
  // Up to two telescope images name their makers. More of them share one address.
  const image = n => [[n - 2, 0, -10], .2, { key: 'n' + n, name: 'N' + n, album: true, telescope: ['NASA/ESA Hubble', 'NASA/ESA/CSA Webb', 'NASA/ESA Hubble and LBT', 'NASA Spitzer'][n],
    data: 'Maker ' + n + (n === 3 ? ', Spitzer Image Use Policy' : ', CC BY 4.0'), open: true, radius: .2 }];
  const credit = count => captionOf(scene(...Array.from({ length: count }, (_, n) => image(n)), [[0, 2, -10], .2, { data: 'DESI DR1 (CC BY 4.0)' }]), view()).credit;
  assert.equal(credit(2), 'Data in this scene: Maker 0, CC BY 4.0 · Maker 1, CC BY 4.0 · DESI DR1 (CC BY 4.0) · ' + CHANGED);
  const address = 'https://fabian-juenemann.github.io/when-stars-grow-dark/THIRD_PARTY_LICENSES.md';
  // Only telescopes in the picture are named, and the licence keeps its address and the word on changes.
  assert.equal(credit(3), 'Data in this scene: Telescope images: Hubble, LBT and Webb, CC BY 4.0, credits and licences at ' + address + ' · DESI DR1 (CC BY 4.0) · ' + CHANGED);
  assert.equal(credit(4), 'Data in this scene: Telescope images: Hubble, LBT, Spitzer and Webb, in part CC BY 4.0, credits and licences at ' + address + ' · DESI DR1 (CC BY 4.0) · ' + CHANGED);
  assert.ok((await text('index.html')).includes(new URL('.', address).href));
  const { TELESCOPE_FIELDS } = await import('../src/telescope-fields.js'), records = await text('THIRD_PARTY_LICENSES.md');
  for (const field of TELESCOPE_FIELDS) {
    assert.ok(records.includes(field.source), field.id);
    assert.match(field.telescope, /^\S+ \S/, 'agency and telescope');
  }
  assert.match(await text('src/scene-nebulae.js'), /userData\.shows = \(\) => \(\{ album: true, telescope,/);
});

test('A star or a black hole is drawn, and only the catalogue is credited', async t => {
  const previous = globalThis.window, hooks = registerHooks({ resolve: (name, context, next) => next(
    name.startsWith('/saltkit/') ? new URL('../../salt-engine/' + name.slice(9), import.meta.url).href : name, context) });
  globalThis.window ??= {};
  t.after(() => {
    hooks.deregister();
    if (previous === undefined) delete globalThis.window;
  });
  const { ALPHA_CEN_LANDMARK, ESA_CONTEXT, SUN_LANDMARK } = await import('../src/esa-context.js');
  const engine = await text('src/engine.js'), source = engine.slice(engine.indexOf('function caseLayer()'), engine.indexOf('sky.root.userData.shows ='));
  const shown = (item, model = null, maps = 1) => Function('activeCaseObj', 'activeCaseModelOverride', 'MODEL_LABELS', 'GAIA', 'bodyLayer', 'sunMissing', 'sunView', 'getGlobalStarFilter', 'starProof',
    source + 'return caseLayer();')(item, model, { disc: 'Dusty disc' }, GAIA, bodyLayer, view => (assert.equal(view, 'true'), maps ? '' : 'map'), view => view, () => 'true', starProof);
  const star = { id: 'c1', publicId: 'Case 1', source_id: '1', shortName: 'A long eclipse' }, name = 'A long eclipse (Case 1)';
  assert.deepEqual(shown(star), { key: 'c1', place: name, proof: starProof(star, star.shortName), data: GAIA, illustrated: name });
  assert.equal(creditOf([shown(star, 'disc')]), `Data in this scene: ${GAIA} · Illustrated: ${name} as one model, Dusty disc`);
  assert.equal(shown(null), null);
  assert.deepEqual([shown(SUN_LANDMARK).place, shown(SUN_LANDMARK).data], ['The Sun', SOURCES.sun]);
  assert.equal(creditOf([shown(SUN_LANDMARK, null, 0)]), 'Illustrated: The Sun');
  const list = [ALPHA_CEN_LANDMARK, ...ESA_CONTEXT].map(item => [item, shown(item)]);
  for (const [item, { place, data, illustrated }] of list) {
    assert.ok(place && illustrated === place);
    assert.equal(!!data, !!item.source_id, place);
  }
  assert.ok(list.some(([, o]) => o.data) && list.some(([, o]) => !o.data));

  // The stars of Alpha Centauri credit Gaia for their natural colour, and only while a star is in the picture.
  const { buildAlphaCentauriStage } = await import('../src/stage-alpha-cen.js'), { setGlobalStarFilter } = await import('../src/star-assets.js');
  const kept = [], stage = buildAlphaCentauriStage(true, item => { kept.push(item); return item; }), root = new T.Group().add(stage.group);
  t.after(() => { setGlobalStarFilter('true'); kept.forEach(item => item.dispose?.()); });
  root.userData.shows = () => shown(ALPHA_CEN_LANDMARK);
  const body = stage.group.getObjectByName('Alpha Centauri A Body'), camera = view();
  camera.near = 1e-4; camera.updateProjectionMatrix();
  const lookFrom = away => {
    stage.update(0, 1, null, camera, 720, 1280);
    root.updateMatrixWorld(true);
    body.getWorldPosition(camera.position).z += away;
    camera.lookAt(body.getWorldPosition(new T.Vector3()));
    camera.updateMatrixWorld(true);
    stage.update(0, 1, null, camera, 720, 1280);
    root.updateMatrixWorld(true);
    return captionOf(root, camera, { place: 'star', slug: 'star' });
  };
  const gaia = 'Data in this scene: ' + GAIA;
  assert.deepEqual(lookFrom(6), { slug: 'ALPHA_CEN', subject: 'Alpha Centauri', credit: gaia + ' · Illustrated: Alpha Centauri · ' + CHANGED_NC });
  // Far enough out that no glow reaches the camera, and then turned away from all three stars.
  assert.ok(lookFrom(400).credit.includes(gaia), 'the stars from afar');
  camera.rotateY(Math.PI); camera.updateMatrixWorld(true);
  assert.ok(!captionOf(root, camera).credit.includes(GAIA), 'no star in the frame');
  for (const filter of ['halpha', 'coronagraph']) {
    setGlobalStarFilter(filter);
    assert.deepEqual(lookFrom(6), { slug: 'ALPHA_CEN', subject: 'Alpha Centauri', credit: 'Illustrated: Alpha Centauri' }, filter);
  }
});

test('The first catalogue to arrive names its own stars, and so does the one after it', async () => {
  const cosmic = await text('src/scene-cosmic.js'), all = new T.Scene();
  const source = cosmic.slice(cosmic.indexOf('  function applyCatalog(cat) {'), cosmic.indexOf('  // The release waits for the real catalogue before its first draw.'));
  const stars = Function('T', 'GAIA', 'scene', 'starMat', 'checkedProof', 'pointInFrame', `let catalog = null, starPoints = null, starGeo = null;
    const projectedView = {}, walkableEntries = [1], random = () => () => 0, splitDS = v => [v, 0], bpRpToRgb = () => [1, 1, 1];
    ${source} return mode => { applyCatalog({ mode, count: 1, posX: [0], posY: [0], posZ: [-5], bpRp: [1], cls: [0], known: [0], flags: [0], gMag: [9] }); return catalog.mode; };`)(
    T, GAIA, all, new T.ShaderMaterial({ uniforms: { uReveal: { value: 1 }, uMapMode: { value: -1 } } }), checkedProof, pointInFrame);
  // The release has no catalogue at all before the first one. Its stars stand at their measured places (STAR-POSITIONS.md).
  const cloud = `Data in this scene: ${GAIA}`;
  for (const [mode, credit] of [['catalogue', cloud], ['preview', 'Illustrated: stars'], ['catalogue', cloud]]) {
    assert.equal(stars(mode), mode);
    assert.equal(creditOf(layersIn(all, view())), credit);
  }
});

test('A saved picture keeps every word of its caption, upright on a phone too', async t => {
  const before = globalThis.document;
  t.after(() => { globalThis.document = before; });
  async function drawn(width, height, caption) {
    const words = [];
    globalThis.document = { createElement: () => ({ toBlob: done => done(null), getContext: () => ({
      createLinearGradient: () => ({ addColorStop() {} }), drawImage() {}, fillRect() {}, font: '',
      // A letter of a monospaced font is about .6 wide.
      measureText(word) { return { width: word.length * .602 * Number(this.font.match(/([\d.]+)px/)[1]) }; },
      fillText(word, x, y) { words.push({ word, x, y, end: x + this.measureText(word).width }); }
    }) }) };
    await captureCanvasPng({ width, height }, { prefix: 'WHEN STARS GROW DARK', ...caption, withCaption: true });
    return words;
  }
  const letters = value => value.replace(/\s+/g, '');
  const one = layer => ({ subject: layer.name, credit: licensed(creditOf([layer])) });
  const { TELESCOPE_FIELDS } = await import('../src/telescope-fields.js');
  // The two telescope images with the longest credits, and the photograph of a visited galaxy among the surveys.
  const images = TELESCOPE_FIELDS.map(({ publicId: name, credit, licence }) => ({ name, data: credit + ', ' + licence })).sort((a, b) => b.data.length - a.data.length);
  const pair = { subject: 'Milky Way', credit: licensed(creditOf([...images.slice(0, 2), { data: GAIA, illustrated: 'stars' }])) };
  const visited = { subject: 'Elliptical galaxy RGAL:72728, photograph', credit: creditOf([{ data: ['Cosmicflows-4', '2MRS', '6dFGS', 'SDSS', 'MCXC', 'DESI DR1 (CC BY 4.0)', 'Legacy Surveys / D. Lang (Perimeter Institute), CC BY 4.0'], reconstructed: 'elliptical galaxy' }]) + ' · ' + CHANGED };
  // The longest list that a view of the Solar System can bring together.
  const every = { subject: 'Outward · ' + ICE_GIANTS.uranus.caption, credit: licensed(creditOf([...['sun', 'mercury', 'venus', 'moon', 'mars', 'jupiter', 'saturn',
    'uranus', 'neptune', 'pluto', 'ceres'].map(key => bodyLayer(key)), earthLayer(true), { data: Object.values(HEIGHTS) }, ringLayer(true), { illustrated: ['limb haze', 'rings of Uranus', 'asteroid belt', 'Kuiper Belt', 'auroras'] }])) };
  const sizes = [[390, 844], [792, 1712], [844, 390], [1280, 720], [1920, 1000]];
  const all = [...['uranus', 'neptune', 'jupiter', 'venus'].map(key => one(bodyLayer(key))), one(bodyLayer('jupiter', true, 'cassini')), one(bodyLayer('neptune', false)), pair, visited, every];
  for (const [width, height] of [...sizes, [320, 180]]) for (const caption of height === 180 ? all.filter(o => o !== pair && o !== every) : all) {
    const words = await drawn(width, height, caption), said = letters(words.map(o => o.word).join(''));
    for (const part of [caption.subject, caption.credit]) assert.ok(said.includes(letters(part)), `${width} x ${height}: ${part}`);
    assert.ok(words.every(o => o.x >= 0 && o.end <= width && o.y <= height));
  }
  // The smallest picture has no room for the longest lists. It says so and never cuts a credit off.
  for (const caption of [pair, every]) await assert.rejects(drawn(320, 180, caption), RangeError);
  assert.ok(letters((await drawn(480, 270, pair)).map(o => o.word).join('')).includes(letters(pair.credit)));
  // Nothing takes the place of an empty credit.
  assert.equal(letters((await drawn(1280, 720, { subject: 'Neptune', credit: '' })).map(o => o.word).join('')), letters('WHEN STARS GROW DARK · Neptune'));
  // A smaller picture grows until its caption has room.
  assert.ok(letters((await drawn(300, 170, all[0])).map(o => o.word).join('')).includes(letters(all[0].credit)));
});

test('The picture is drawn before its caption is made, and no other text stands in', async () => {
  const engine = await text('src/engine.js');
  const save = engine.slice(engine.indexOf('async captureScreenshot('), engine.indexOf('async ensureAllScenes('));
  assert.ok(save.indexOf('savedFrame()') > 0 && save.indexOf('savedFrame()') < save.indexOf('pictureCaption()'));
  assert.ok(save.indexOf('pictureCaption()') < save.indexOf('captureCanvasPng('));
  assert.doesNotMatch(save, /credit\s*(?:\|\||\?\?)|ESA|await[^;]*pictureCaption/);
  // A window without room for the credit saves nothing and says so.
  assert.match(save, /if \(!\(error instanceof RangeError\)\) throw error;\s+hud\.flashScreenshot\?\.\('', '[^']+'\);\s+\}\);\s+if \(!res\) return null;/);
  // Nothing else in the app writes a picture of the canvas.
  assert.equal(engine.match(/captureCanvasPng\(/g).length, 1);
  assert.doesNotMatch(engine, /preserveDrawingBuffer: true/);
  const words = engine.slice(engine.indexOf('function pictureCaption()'), engine.indexOf('function caseLayer()'));
  // The act or the place names the file only where nothing in the picture does.
  const file = (mode, scene, camera = 0) => Function('mode', 'activeSceneKey', 'curCamX', 'findAct', 'captionOf',
    `const HORIZON_RADIUS = 560, time = 0, curCamY = 0, curCamZ = 0, camera = null, stage = {}, solarFocus = null; ${words} return pictureCaption();`)(
    mode, scene, camera, () => ({ act: { id: 'act-1', title: 'Act' } }), (_, __, more) => [more.slug, more.title]);
  assert.deepEqual([file('film', 'solar'), file('map', 'cosmic', 600), file('free', 'solar'), file('free', 'hypotheses'), file('free', 'cosmic', 200)],
    [['act-1', 'Act'], ['star-map', undefined], ['solar-system', undefined], ['star', undefined], ['cosmic-web', undefined]]);
  assert.doesNotMatch(words, /freeDomain|freeStopKey|freeGlide|focusNeighbour|focusNebula/, 'a destination is no subject');
  // The line above the scene drops the Planck map with it.
  const sourced = engine.match(/const sourced = (label => [\s\S]*?);\n/)[1];
  const line = new Function('cosmic', 'return ' + sourced);
  const label = { scale: 'OLDEST LIGHT', note: 'Planck · temperature differences in false colour' };
  assert.equal(line({ planckNote: '' })(label), label);
  assert.deepEqual(line({ planckNote: 'No map' })(label), { scale: 'OLDEST LIGHT', note: 'No map' });
  // In Explore the words for everybody do not name the map, so the label says that it needs it.
  for (const [r, stop] of [[700, 'observable'], [420, 'cmb']]) {
    const view = viewCaption(stop, { radius: r, beyond: r > 560, compressed: true }, false, { loaded: true });
    assert.deepEqual([line({ planckNote: 'No map' })(view).note, line({ planckNote: 'No map' })(view).changed], ['No map', view.changed]);
    assert.equal(line({ planckNote: '' })(view).note, view.note);
    assert.match(line({ planckNote: '' })(view).changed, /squeezed.* false colours\.$/);
    assert.doesNotMatch(view.changed, /false colours/);
  }
  const other = { scale: 'COSMIC WEB', note: 'Loading surveys…' };
  assert.equal(line({ planckNote: 'No map' })(other), other);
  assert.equal(line({ planckNote: 'No map' })(null), null);
});
