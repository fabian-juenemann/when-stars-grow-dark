// One continuous universe: on the way from the edge of the map to the Sun no layer of
// real objects may end while its objects would still be visible to a sensitive camera.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { CLUSTER_POSITIONS } from '../src/cluster-positions.js';
import { LAST_SCATTER_RADIUS, mapLimits, scaleState, viewCaption } from '../src/cosmic-scale.js';
import { bodies, DESI_LIGHT, enlarged, exposure, glows, JOURNEY, journeyLight, MEMBERS, nearEdge, refines, ROW_LIGHT, rowLight, rowShown, shellLight, skyVeil, travelled, WEB_VIEW } from '../src/journey-light.js';
import { DARK, desiLight, journeyTable, LAYERS, layersAt, lightAt, readRows, SUN, way } from './distance-table.mjs';

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, a + ' differs from ' + b);
const text = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

test('No layer of real galaxies ends on the way, on a wide and on an upright screen', () => {
  for (const [width, height] of [[1920, 1080], [780, 1688]]) {
    const table = journeyTable(width, height), counts = [871, 43448, 24000, 21000, 8000, 300017];
    assert.equal(table.length, 24);
    for (const { c, pose, layers } of table) for (const [i, layer] of layers.entries()) {
      const at = `${layer.name} at ${c.toFixed(2)} on ${width} x ${height}`;
      assert.equal(layer.total, counts[i]);
      if (!layer.inside) continue;
      const sun = pose.camera.position.distanceTo({ x: SUN[0], y: SUN[1], z: SUN[2] });
      // The one place where a layer ends: near the Sun the measured sky itself outshines
      // the faintest galaxies of the map.
      if (layer.name === 'DESI' && skyVeil(sun) > .8) continue;
      assert.equal(layer.lit + layer.waits, layer.inside, `${at}: ${layer.lit} of ${layer.inside} are visible`);
      // Only the few rows between the models of the neighbourhood wait for the map.
      assert.ok(layer.waits <= (c < 83 ? layer.name === 'Cosmicflows-4' ? 230 : 330 : layer.name === 'Cosmicflows-4' && c < 205 ? 9 : 0), `${at}: ${layer.waits} wait`);
      assert.ok(layer.most < 2.7, `${at}: ${layer.most}`);
    }
    const [first] = table, web = table.find(row => row.c < 215);
    assert.ok(first.layers.every(({ inside, total }) => inside === total), 'From outside all surveys stand in the picture');
    assert.ok(web.layers[5].inside > 20000 && web.layers[1].inside > 7000, 'The DESI galaxies stand behind the near ones');
  }
});

test('The oldest light has its name on the rim of the sphere, and only from outside', () => {
  const source = text('scene-cosmic.js'), from = source.indexOf('projectOldestLight(camera'), to = source.indexOf('\n    },', from);
  assert.ok(from > 0 && to > from);
  const obsGroup = { visible: true }, cmbMesh = { visible: true };
  const { projectOldestLight } = new Function('R_CMB', 'skyPin', 'clamp', 'obsGroup', 'cmbMesh', 'return {' + source.slice(from, to) + '\n}}')(
    LAST_SCATTER_RADIUS, {}, (x, a, b) => Math.min(b, Math.max(a, x)), obsGroup, cmbMesh);
  // How far the line of sight through a place on the screen lies outside the rim, in
  // radians. Below zero it meets the sphere.
  const beyond = (camera, x, y, width, height) => {
    const ray = new Vector3(2 * x / width - 1, 1 - 2 * y / height, .5).unproject(camera).sub(camera.position);
    return ray.angleTo(camera.position.clone().negate()) - Math.asin(LAST_SCATTER_RADIUS / camera.position.length());
  };
  let rims = 0, edges = 0, close = 0;
  for (const [width, height] of [[1920, 1080], [1280, 600], [390, 844], [844, 390]]) for (const { c, camera } of way(width / height)) {
    const padding = height < 480 ? 86 : 108, seen = projectOldestLight(camera, width, height, padding);
    if (c <= LAST_SCATTER_RADIUS * 1.1) { assert.equal(seen, null); continue; }
    // The name stands a little inside the outline of the sphere.
    const outline = Math.asin(LAST_SCATTER_RADIUS / c), inner = outline - Math.atan(.985 * Math.tan(outline));
    // Straight at home, and with home far beside the middle or outside the picture.
    for (const [yaw, pitch] of [[0, 0], [.35, 0], [-.35, .1], [.6, 0], [0, .3], [0, -.3], [-.8, 0], [-.58, 0]]) {
      const eye = camera.clone(); eye.rotateY(yaw); eye.rotateX(pitch); eye.updateMatrixWorld();
      const at = `${width} x ${height}, ${c.toFixed(0)}, ${yaw}, ${pitch}`, free = (x, y) => x >= 29.99 && x <= width - 29.99 && y >= 91.99 && y <= height - padding - 21.99;
      const pin = projectOldestLight(eye, width, height, padding);
      if (!pin) {
        // No name only where no part of the rim is free either and the sphere does not fill the picture.
        for (let x = 45; x <= width - 45; x += 5) for (let y = 107; y <= height - padding - 37; y += 5) {
          assert.ok(beyond(eye, x, y, width, height) + inner > .002, `${at}: the sphere is free at ${x}, ${y}`);
        }
        continue;
      }
      assert.ok(free(pin.x, pin.y), `${at}: ${pin.x}, ${pin.y}`);
      const miss = beyond(eye, pin.x, pin.y, width, height);
      assert.ok(miss < 1e-9, `${at}: ${miss} beside the sphere`);
      if (miss > -inner - .001) rims++; else edges++;
      if (c < 640 && miss < -inner - .001) close++;
      if (miss < -inner - .001) assert.ok([pin.x - 30, width - 30 - pin.x, pin.y - 92, height - padding - 22 - pin.y].some(gap => Math.abs(gap) < .01), `${at}: neither at the rim nor at an edge`);
    }
  }
  assert.ok(rims > 20 && edges > 5 && close > 5, `${rims} on the rim, ${edges} at an edge, ${close} close by`);
  // Home straight above or below the camera, with the rim still in the picture.
  let upright = 0;
  for (const [width, height] of [[390, 844], [780, 1688]]) for (const c of [LAST_SCATTER_RADIUS * 1.11, 660, 700]) for (const pitch of [-Math.PI / 2, Math.PI / 2]) {
    const eye = new PerspectiveCamera(fitVerticalFov(52, width / height), width / height, .1, 3000), padding = 108;
    eye.position.set(0, 0, c); eye.rotation.x = pitch; eye.updateMatrixWorld();
    const free = [];
    for (let x = 45; x <= width - 45; x += 15) for (let y = 107; y <= height - padding - 37; y += 15) if (beyond(eye, x, y, width, height) < 0) free.push([x, y]);
    const pin = projectOldestLight(eye, width, height, padding), at = `${width} x ${height}, ${c.toFixed(0)}, ${pitch.toFixed(2)}`;
    if (free.length) { assert.ok(pin, `${at}: the sphere is free at ${free[0]}`); upright++; }
    if (pin) assert.ok(pin.x >= 29.99 && pin.x <= width - 29.99 && beyond(eye, pin.x, pin.y, width, height) < 1e-9, `${at}: ${pin.x}, ${pin.y}`);
  }
  assert.ok(upright > 2, `${upright} views with home above or below`);
  // Without the map of Planck, or behind a chosen galaxy, there is no sphere to name.
  const { camera } = way(1.6)[0];
  assert.ok(projectOldestLight(camera, 1280, 800, 108));
  for (const layer of [obsGroup, cmbMesh]) {
    layer.visible = false;
    assert.equal(projectOldestLight(camera, 1280, 800, 108), null);
    layer.visible = true;
  }
  assert.match(text('engine.js'), /projectOldestLight\(camera,cw,ch,padding\)/);
});

test('A disc of a few pixels draws no more frames at rest', () => {
  const focal = height => .5 * height / Math.tan(26 * Math.PI / 180), web = Math.hypot(...WEB_VIEW.slice(0, 3));
  assert.equal(refines(web, focal(1080)), false, 'The Cosmic Web, a disc of 11 pixels');
  for (const height of [720, 1080, 2160]) for (const c of [.6, 2.4, 20, 52]) assert.equal(refines(c, focal(height)), true, `${c} at ${height}`);
  const scene = text('scene-cosmic.js');
  assert.match(scene, /galaxyFine = !journey \|\| refines\(camDistGC, focal\);/, 'The film keeps all of its samples');
  assert.match(scene, /get galaxyRefining\(\) \{ return galaxyFine && galaxy\.refining; \}/);
  // A small disc at rest keeps the image of the flight, so a saved picture marches it once. See savedView.
  const settled = new Function('galaxy', 'galaxyFine', /get galaxySettled\(\) \{ (return [^}]*) \}/.exec(scene)[1]);
  for (const resting of [true, false]) for (const refining of [true, false]) for (const fine of [true, false])
    assert.equal(settled({ resting, refining }, fine), resting && fine && !refining, `${resting}, ${refining}, ${fine}`);
  // The real step before a frame, on a slow device. The load of the map must not lower the volume.
  const cut = (from, to) => { const i = scene.indexOf(from), j = scene.indexOf(to, i); assert.ok(i > 0 && j > i, from); return scene.slice(i, j); };
  for (const fine of [true, false]) {
    const asked = [], galaxy = { root: { visible: true }, volume: { visible: true }, marched: true, resting: false, sample() {}, prepare: (...a) => asked.push(a) };
    const app = new Function('clamp', 'galaxy', 'survey', 'chart', 'starSets', 'lean', 'fine', cut('  let galaxyScale = 1;', '  let galaxyOpacity = ').replace('let galaxyFine = true', 'let galaxyFine = fine') +
      'let galaxyOpacity = 1, galaxyVol = 1, galaxyStars = 1; return {' + cut('    before(time,', '    // Another scene takes the screen') + 'gov: galaxyGov, get stale() { return galaxyReadingsStale; }};')(
      (x, a, b) => Math.min(b, Math.max(a, x)), galaxy, { prepare() {} }, { wantsPhotographs: () => false }, { draw() {} }, false, fine);
    for (let i = 0; i < 300; i++) app.before(i / 60, { renderer: null, camera: { position: new Vector3(0, 0, 200) }, dimensions: { x: 1920, y: 1080 }, frameMs: 33, gpuMs: 30 });
    assert.equal(app.gov.factor < 1, fine, fine ? 'The volume gives way' : 'The volume keeps its size');
    assert.equal(app.gov.active, fine, 'Level 1 has nothing to give');
    assert.ok(asked.every(a => a[7] === fine), 'No further samples for a disc of a few pixels');
    if (!fine) assert.ok(!app.stale && asked.every(a => a[5] === true), 'A view at rest reuses its image');
  }
});

test('The way home is shown at every distance', () => {
  const engine = text('engine.js'), from = engine.indexOf('    if (freeSky && !realGalaxiesVisible && !freeGlide'), to = engine.indexOf('    // Only the destination can teach', from);
  assert.ok(from > 0 && to > from);
  const beacon = (radius, onScreen = false) => {
    let shown;
    new Function('freeSky', 'realGalaxiesVisible', 'freeGlide', 'hud', 'freePos', 'cosmic', 'ch', 'camera', 'cw', 'curCamX', 'curCamY', 'curCamZ', 'scaleInfo', 'localText', 'chart', engine.slice(from, to))(
      true, false, null, { exploreLabels: true, updateMwBeacon: at => { shown = at; } }, new Vector3(0, 0, radius), { projectMilkyWayBeacon: () => ({ onScreen, distUnits: radius }) }, 800, null, 1280, 0, 0, radius,
      scaleState(0, 0, radius, 'observable', false, false), String, { current: null });
    return shown;
  };
  for (const radius of [4, 200, 559, 561, 1632]) assert.ok(beacon(radius)?.distText, 'No way home from ' + radius);
  assert.equal(beacon(1632).distText, 'Overview');
  assert.equal(beacon(1632, true), null, 'In the picture its own label is enough');
  assert.equal(beacon(3), null);
});

test('Light changes smoothly along the whole way', () => {
  // Steps of about one per cent of the distance. The scale of the map switches at a
  // fixed place and survey.compression() eases that over 600 ms, so both sides count.
  for (const compression of [0, .5, 1]) {
    let last = null;
    for (let c = 1700; c > .001; c /= 1.01) {
      const now = journeyLight({ c, sun: Math.max(0, Math.hypot(c, .53) - .53), compression, focal: 1107, height: 1080 });
      const values = [now.exposure, now.shell * now.exposure + .003, now.disc + .1, now.home + .02, 1.05 - now.members, 1.05 - now.local, now.enlarged + .1, now.glows + .1, now.near[0] + 3, now.near[1] + 3];
      last?.forEach((v, i) => assert.ok(Math.abs(Math.log(values[i] / v)) < .3, `value ${i} jumps at ${c}: ${v} to ${values[i]}`));
      if (last) assert.ok(Math.abs(Math.log(values[0] / last[0])) < .04, 'The exposure must not flicker at ' + c);
      last = values;
    }
  }
});

test('The rule of light keeps the flux of a galaxy and thins it with the distance', () => {
  // Seen from home every galaxy has the light of its measured flux.
  for (const r of [20, 150, 340]) near(rowLight(1, 1.7, r, r), JOURNEY.base * 1.7);
  // Twice as far away: a quarter of the flux, of which the picture shows the fifth root.
  near(rowLight(1, 1, 100, 200) / rowLight(1, 1, 100, 100), .25 ** .2);
  near(rowLight(1, 1, 100, 50) / rowLight(1, 1, 100, 100), 4 ** .2);
  near(travelled(300, 1e-3), JOURNEY.most); near(travelled(10, 1600), JOURNEY.least);
  // Rows without a flux of their own take the limit of their survey, fainter for deeper surveys.
  near(ROW_LIGHT[0], 10 ** (-.4 * .2 * .75), 1e-12);
  assert.ok(ROW_LIGHT[0] > ROW_LIGHT[2] && ROW_LIGHT[2] > ROW_LIGHT[3] && ROW_LIGHT[3] > ROW_LIGHT[4] && ROW_LIGHT[4] > DESI_LIGHT);
  // The level that the DESI layer has always had fits this row of limits within a factor of two.
  const drawn = .19 * shellLight(200, 5.5, 1080) / JOURNEY.base;
  assert.ok(drawn / DESI_LIGHT > .5 && drawn / DESI_LIGHT < 1, drawn / DESI_LIGHT);
  assert.ok(exposure(.53, 0) < exposure(2) && exposure(2) < exposure(50) && exposure(50) < exposure(150));
});

test('Doubles of the neighbourhood wait, and nothing else', () => {
  // From within the Milky Way only the members of the Local Group have a model of their own.
  assert.equal(rowShown(MEMBERS[0], nearEdge(.5), 1, 1), 0);
  assert.equal(rowShown(MEMBERS[1], nearEdge(.5), 1, 1), 1);
  // On the map every row stands at its place, and the members return as their models leave.
  assert.equal(rowShown(11, nearEdge(210), 0, 0), 1);
  assert.equal(journeyLight({ c: 210, sun: 210, compression: 1, focal: 1107, height: 1080 }).members, 0);
  // Beside Andromeda the rows nearer than that wait. Virgo at 60 units and all behind it stay.
  const [a, b] = nearEdge(50);
  near(a, 23); assert.equal(b, 59);
  assert.equal(rowShown(23, [a, b], 1, 1), 0); assert.equal(rowShown(60, [a, b], 1, 1), 1);
  // The shader works with the square of the distance, and so must all who ask what it draws.
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let r = 15.9; r < 18.1; r += .01) near(rowShown(r, [a, b], 0, 1), (v => v < .001 ? 0 : v)(step(MEMBERS[0] ** 2, MEMBERS[1] ** 2, r * r)), 1e-9);
  assert.deepEqual(nearEdge(300), nearEdge(50));
});

test('The enlarged galaxies shrink with the distance and are points beside the Local Group', () => {
  // The arrival at Virgo has the full size, the one at the Local Group has points.
  assert.equal(enlarged(81.7), 1); assert.equal(enlarged(200), 1); assert.equal(enlarged(52), 0);
  assert.equal(enlarged(560), 0);
  assert.equal(glows(81.7), 1); assert.equal(glows(52), 0);
  // The change of scale at 77 units on the way in, and at 37 on the way out, moves neither.
  for (const c of [37, 60, 77, 90]) {
    const [map, line] = [1, 0].map(compression => journeyLight({ c, sun: c, compression, focal: 1107, height: 1080 }));
    assert.equal(map.enlarged, line.enlarged); assert.equal(map.glows, line.glows);
  }
  // Around a chosen galaxy of the survey the map stays as it is, however close to home.
  assert.equal(enlarged(11, true), 1); assert.equal(glows(56, true), 1);
  // On an upright screen the Local Group starts further out. Its caption says that galaxies are still enlarged.
  for (const aspect of [16 / 9, 390 / 844]) {
    const { c, camera: { position: { x, y, z } } } = way(aspect).findLast(({ stop }) => stop === 'local_group');
    assert.equal(/drawn larger/.test(viewCaption('local_group', scaleState(x, y, z, 'local_group', false, false), false, {}).changed), enlarged(c) > 0, 'Aspect ' + aspect);
  }
});

test('A caption speaks of enlarged galaxies exactly where the map enlarges them', () => {
  const stats = { loaded: true }; let on = 0, off = 0;
  for (const stop of ['web', 'virgo', 'cmb', 'CL_COMA', 'CL_SHAPLEY', 'local_group', null]) for (const chosen of [false, true]) for (let r = 20; r < 600; r += .5) {
    // Away from the neighbourhood of Andromeda, and towards it.
    for (const [x, y, z] of [[0, 0, -r], [r / Math.sqrt(3), -r / Math.sqrt(3), r / Math.sqrt(3)]]) {
      const caption = viewCaption(stop, scaleState(x, y, z, stop, chosen, false), false, stats);
      if (!caption || !['Cosmic Web', 'Local Group', 'Changing scale', 'Virgo Cluster', 'Oldest light'].includes(caption.scale)) continue;
      const really = enlarged(r, chosen ? 1 : 0) > 0;
      assert.equal(/drawn larger/.test(mapLimits(scaleState(x, y, z, stop, chosen, false))), really, 'around a chosen galaxy at ' + r);
      assert.equal(/drawn larger/.test(caption.changed), really, `${stop} at ${r}, ${chosen ? 'with' : 'without'} a chosen galaxy: ${caption.changed}`);
      if (really) on++; else off++;
    }
  }
  assert.ok(on > 100 && off > 100, `${on} with, ${off} without`);
});

test('Every cosmic scale caption has a plain title and one short sentence of at most 15 words', () => {
  const stats = { loaded: true, count: 97319, desi: 300017, clusters: 1743 };
  const samples = [
    viewCaption('web', scaleState(0, 0, 200, 'web', true, false), true, stats),
    viewCaption('web', scaleState(0, 0, 200, 'web', true, false), true, { loaded: false }),
    viewCaption('web', scaleState(0, 0, 200, 'web', true, false), true, { failed: true }),
    viewCaption('solar_sky', scaleState(0, 0, 1, 'solar_sky', false, false), false, stats, false, { title: 'Test star', raDeg: 10, decDeg: 20 }),
    viewCaption('observable', scaleState(0, 0, 700, 'observable', false, false), false, stats),
    viewCaption('web', scaleState(0, 0, 62, null, false, false), false, stats),
    viewCaption('cmb', scaleState(0, 0, 420, 'cmb', false, false), false, stats),
    viewCaption('virgo', scaleState(0, 0, 100, 'virgo', false, false), false, stats),
    viewCaption('web', scaleState(0, 0, 200, 'web', false, false), false, stats),
    viewCaption('web', scaleState(0, 0, 340, 'web', false, false), false, stats),
    viewCaption('discover', scaleState(0, 0, 2, 'discover', false, false), false, stats),
    viewCaption('study', scaleState(0, 0, 2, 'study', false, false), false, stats),
    viewCaption('solar_sky', scaleState(0, 0, 1, 'solar_sky', false, false), false, stats),
    viewCaption('lmc', scaleState(0, 0, 4, 'lmc', false, false), false, stats),
    viewCaption('local_group', scaleState(0, 0, 25, 'local_group', false, false), false, stats),
    viewCaption('local_group', scaleState(0, 0, 60, 'local_group', false, false), false, stats),
    viewCaption(null, scaleState(0, 0, 5, null, false, false), false, stats)
  ];
  for (const caption of samples) {
    assert.ok(caption && caption.scale && caption.note);
    const words = caption.note.trim().split(/\s+/).length;
    assert.ok(words <= 15, `${caption.scale}: ${words} words (${caption.note})`);
    assert.doesNotMatch(caption.scale + ' ' + caption.note + ' ' + (caption.changed ?? ''), /[\u2013\u2014]|\b(we|our|us|my|I)\b/, caption.scale);
    // The first sentence is for everybody. Words of the trade wait in the row below.
    assert.doesNotMatch(caption.note, /survey map|compressed|squeezed|Planck|false colour|catalogue/i, caption.scale);
    if (/Web|Universe|Virgo|Local|Oldest/.test(caption.scale)) assert.match(caption.changed, /squeezed/, caption.scale);
  }
});

test('The scene sees the place and the lens of the frame it is about to draw', () => {
  const engine = text('engine.js'), at = engine.indexOf('  function aimCamera('), end = engine.indexOf('\n  }\n', at);
  assert.ok(at > 0, 'One function sets the camera before anything reads it');
  // A phone turns from landscape to portrait and back. The lens fits at once, and asking twice changes nothing.
  const camera = new PerspectiveCamera(fitVerticalFov(52, 844 / 390), 844 / 390, .001, 3000);
  const aim = new Function('camera', 'fitVerticalFov', engine.slice(at, end + 4) + 'return aimCamera;')(camera, fitVerticalFov);
  for (const aspect of [390 / 844, 844 / 390, 16 / 9]) {
    camera.aspect = aspect; camera.fov = 52; camera.position.set(1, 2, 700 * aspect);
    for (let i = 0; i < 3; i++) aim();
    near(camera.projectionMatrix.elements[5], 1 / Math.tan(fitVerticalFov(52, aspect) * Math.PI / 360), 1e-12);
    assert.equal(camera.fov, 52, 'The end of the frame fits the lens once');
    near(camera.matrixWorldInverse.elements[14], -700 * aspect, 1e-9);
  }
  // Every scene of the universe follows it, in the film and in Explore.
  const frame = engine.slice(0, engine.indexOf('    settleLens(sec);\n')), calls = frame.split(/^ +cosmic\.update\(\{/m).slice(0, -1);
  assert.equal(calls.length, 8);
  for (const before of calls) assert.match(before.trimEnd().split('\n').at(-1), /^\s*aimCamera\(\);$/);
  const free = frame.slice(frame.indexOf("    } else if (mode === 'free') {\n      // Scale-aware")), cosmic = free.slice(free.indexOf("mountScene('cosmic', cosmic.scene, {"));
  assert.match(cosmic, /^mountScene\('cosmic', cosmic\.scene, \{ veil: leaving \|\| hop \|\| freeGlide\?\.hop \? 0 : 1 \}\);\n(?: +\/\/.*\n)* +camera\.fov = 52;\n +aimCamera\(\);\n/, 'Before a flight or a chosen galaxy asks for the size of a body');
});

test('The measured profiles in Virgo and the jet of M87 keep their light on a free approach', () => {
  // NGC 4435, M84, M87 and NGC 4477, with the camera just in front of each of them.
  for (const c of [56.5, 58.7, 62.9, 63.8]) {
    const light = journeyLight({ c, sun: c, compression: 1, focal: 1107, height: 1080 });
    assert.ok(light.exposure * light.bodies * 1.24 > 1, `${light.exposure * light.bodies * 1.24} at ${c}`);
  }
  assert.equal(bodies(24), 0);
  assert.match(text('scene-cosmic.js'), /const virgoGain=pure\?0:journey\?gain\*journey\.bodies\*1\.24:clusterGain;\n\s*virgo\.update\(camera,dimensions\.y,virgoGain\*/);
});

test('The table counts the light of a DESI galaxy as the shader draws it', () => {
  const eye = new Vector3(0, 0, 1600);
  // Far away and near the camera on the map, then in front of home and behind it from outside.
  near(desiLight(0, 0, 100, 200, eye, 0), .19); near(desiLight(0, 0, 100, 4, eye, 0), .56); near(desiLight(0, 0, 100, .04, eye, 0), 0);
  near(desiLight(0, 0, 100, 1500, eye, 1), .19 * .3); near(desiLight(0, 0, -100, 1700, eye, 1), .19);
  const shader = text('survey-detail.js');
  for (const line of ['float close=1.-smoothstep(4.,155.,z);', '.19+.37*close', 'smoothstep(.04,1.3,z)', 'smoothstep(-.35,.35,side)']) assert.ok(shader.includes(line), line);
  assert.match(text('survey-field.js'), /u\.uNear\.value=ruled\?1-\.7\*overview:1;/);
});

test('Home stays in the picture: the disc hands over to one point of light', () => {
  const at = c => journeyLight({ c, sun: c, compression: c > 60 ? 1 : 0, focal: 1107, height: 1080 });
  for (let c = 1700; c > .6; c /= 1.05) {
    const { disc, home } = at(c);
    assert.ok(disc >= 1 || home > 0, 'Nothing at home from ' + c);
    near(disc + home / (JOURNEY.base * travelled(193, c)), 1);
  }
  assert.equal(at(300).disc, 1); assert.equal(at(300).home, 0); assert.equal(at(1000).disc, 0);
  // The caption of a saved picture says that this point is drawn, and only where it is in the frame.
  assert.match(text('scene-cosmic.js'), /home\.userData\.shows = camera => pointInFrame\(camera, home\) && \{[^}]*illustrated: 'Milky Way as a point of light'/);
  // A galaxy of the survey under the crosshair keeps the map around it, close to home as well.
  const chosen = journeyLight({ c: 11, sun: 11, compression: 0, focal: 1107, height: 1080, charted: true });
  assert.ok(chosen.local === 0 && chosen.members === 0 && chosen.exposure >= .42);
});

test('Known places stay in the picture on arrival, and the way there turns calmly', () => {
  // Label, first and last distance of every landmark, as the scene lists them.
  const marks = [...text('scene-cosmic.js').matchAll(/\.\.\.CLUSTER_POSITIONS\.(\w+), minD: +(\d+), maxD: +(\d+)/g)].map(([, id, from, to]) => ({ ...CLUSTER_POSITIONS[id], id, from: +from, to: +to }));
  assert.ok(marks.length > 15);
  for (const [aspect, least] of [[16 / 9, 9], [390 / 844, 6]]) {
    const path = way(aspect), arrival = path.findLast(({ stop }) => stop === 'web'), point = new Vector3();
    near(arrival.c, Math.hypot(...WEB_VIEW.slice(0, 3)), 1e-6);
    const seen = marks.filter(({ x, y, z, from, to }) => {
      if (arrival.c < from || arrival.c > to) return false;
      point.set(x, y, z).project(arrival.camera);
      return Math.abs(point.x) < .95 && Math.abs(point.y) < .92 && point.z < 1;
    }).map(({ id }) => id);
    assert.ok(seen.length >= least, `${aspect.toFixed(2)}: ${seen}`);
    for (const id of ['VIRGO', 'LANIAKEA']) assert.ok(seen.includes(id), `${aspect.toFixed(2)}: ${id} is not among ${seen}`);
    // The flights last 1.7 to 3.1 s in 240 steps. 110 degrees a second is the fastest turn.
    for (let i = 1; i < path.length; i++) if (path[i].stop === path[i - 1].stop && path[i].stop !== 'solar_sky') {
      const turn = path[i].camera.quaternion.angleTo(path[i - 1].camera.quaternion) * 180 / Math.PI;
      assert.ok(turn < 110 * path[i].seconds, `${path[i].stop} at ${path[i].c.toFixed(1)} turns ${(turn / path[i].seconds).toFixed(0)} degrees a second`);
    }
  }
});

test('The shader follows the same rule, and the film and Survey Only keep their light', () => {
  const shader = text('survey-field.js'), scene = text('scene-cosmic.js'), engine = text('engine.js');
  for (const line of ['float peak=uRule<.5?seed:metered?', 'gain=${px5(JOURNEY.base)}*level*clamp(pow(home/(d*d),.2),${px5(JOURNEY.least)},${px5(JOURNEY.most)});',
    'shown=1.-local*(1.-smoothstep(uNearby.x,uNearby.y,home));', 'gain*=shown;', 'shown*=1.-uNearby.z*(1.-smoothstep(${px5(MEMBERS[0]**2)},${px5(MEMBERS[1]**2)},home));',
    'if(uRule>.5)glow=${px5(JOURNEY.crowd)}*level*(kind==4u?1.:flux);', 'float flux=mix(.16,1.,smoothstep(.10,.51,pitch));', 'const ruled=!!journey&&!pure;', 'gal.uniforms.uRule.value=ruled?1:0;']) assert.ok(shader.includes(line), line);
  assert.match(scene, /const journey=explore&&!pure\?journeyLight\(/);
  // The Milky Way is no row of a survey, so its point does not fade in with their file.
  assert.match(scene, /uGain\.value = journey \? journey\.exposure \* lerp\(journey\.home,/);
  assert.match(engine, /sky\.set\(realGalaxiesVisible\?0:\.64\*skyVeil\(freeDistToSun\)\);/);
  assert.match(engine, /localGroupOp: \(1 - skyVeil\(freeDistToSun\)\) \* 0\.98,/);
});
