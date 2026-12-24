// The Gaia spacecraft: published dimensions, the two openings, shadow and light, and what is freed at the end.
// Run with node --test scripts/test-gaia-craft.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const shape = await import('../src/gaia-shape.js');
const { createGaiaCraft, createSightLines, craftHeight } = await import('../src/gaia-craft.js');
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
const { bodyLayer } = await import('../src/picture-caption.js');
const { skyReading } = await import('../src/sky-reading.js');
const { SOLAR_INFO } = await import('../src/solar-info.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const { GAIA, FRAMES, KINDS, PANEL, TRIANGLE, WINDOWS, craftShape, cellShape, hasPanel, ringCells } = shape;
const DEG = Math.PI / 180, close = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a} is not ${b}`);
const levels = [0, 1, 2].map(craftShape), cells = [0, 1, 2].map(cellShape);
const vertex = ({ place }, i) => [place[3 * i], place[3 * i + 1], place[3 * i + 2]];
const count = s => s.kind.length;

test('Three levels of detail stay within the budget and hold no broken number', () => {
  const triangles = levels.map((s, i) => (s.index.length + cells[i].index.length) / 3);
  assert.ok(triangles[0] <= 40000 && triangles[1] < triangles[0] / 3 && triangles[2] < triangles[1] / 5, triangles.join(' '));
  for (const s of levels) {
    assert.equal(s.place.length, 3 * count(s));
    assert.ok(count(s) < 65536 && s.index.every(i => i < count(s)));
    assert.ok([s.place, s.normal, s.along, s.foil].every(list => list.every(Number.isFinite)));
    assert.ok(s.kind.every(k => KINDS[k]));
    // Every normal has the length of one, and the direction along the foil never lies on it.
    for (let i = 0; i < count(s); i += 7) {
      const n = s.normal.slice(4 * i, 4 * i + 3), t = s.along.slice(4 * i, 4 * i + 3), l = Math.hypot(...n);
      close(l, 1, .02, 'normal');
      assert.ok(Math.abs(n[0] * t[0] + n[1] * t[1] + n[2] * t[2]) < .98 * Math.hypot(...t) + 1e-6, `along ${i}`);
    }
  }
});

// What do parallel rays from outside meet first, the front of a part or its back? One depth picture for each direction,
// with a ray every 14 mm. Returns for every part the number of rays on its front and on its back.
function firstFaces(s, c, directions = 16, wide = 800) {
  const place = [...s.place, ...c.place], index = [...s.index, ...c.index.map(i => i + count(s))], parts = [...s.parts, { name: 'solar cells', from: s.index.length }];
  const names = [...new Set(parts.map(p => p.name))], seen = names.map(() => [0, 0]), points = place.length / 3, step = 10.8 / wide;
  const [u, v, w] = [0, 1, 2].map(() => new Float64Array(points)), near = [0, 1].map(() => new Float32Array(wide * wide)), who = [0, 1].map(() => new Uint8Array(wide * wide));
  for (let i = 0; i < directions; i++) {
    const y = 1 - (2 * i + 1) / directions, r = Math.sqrt(1 - y * y), turn = i * 2.399963;
    const d = [r * Math.cos(turn), y, r * Math.sin(turn)], a = [Math.sin(turn), 0, -Math.cos(turn)], b = [y * a[2], d[2] * a[0] - d[0] * a[2], -y * a[0]];
    for (let k = 0; k < points; k++) {
      const p = place.slice(3 * k, 3 * k + 3), on = q => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      u[k] = on(a) / step + wide / 2; v[k] = on(b) / step + wide / 2; w[k] = on(d);
    }
    near.forEach(list => list.fill(-99));
    for (let t = 0, part = -1, name = 0; t < index.length; t += 3) {
      while (parts[part + 1]?.from <= t) name = names.indexOf(parts[++part].name);
      const p = index[t], q = index[t + 1], o = index[t + 2], area = (u[q] - u[p]) * (v[o] - v[p]) - (u[o] - u[p]) * (v[q] - v[p]);
      if (Math.abs(area) < 1e-6) continue;
      const side = area > 0 ? 0 : 1, depth = near[side], own = who[side];
      const i1 = Math.floor(Math.max(u[p], u[q], u[o])), j1 = Math.floor(Math.max(v[p], v[q], v[o]));
      for (let y = Math.ceil(Math.min(v[p], v[q], v[o])); y <= j1; y++) for (let x = Math.ceil(Math.min(u[p], u[q], u[o])); x <= i1; x++) {
        const e = ((u[q] - x) * (v[o] - y) - (u[o] - x) * (v[q] - y)) / area, f = ((u[o] - x) * (v[p] - y) - (u[p] - x) * (v[o] - y)) / area, g = 1 - e - f;
        if (e < 0 || f < 0 || g < 0) continue;
        const h = e * w[p] + f * w[q] + g * w[o], at = y * wide + x;
        if (h > depth[at]) { depth[at] = h; own[at] = name; }
      }
    }
    // Two faces within a millimetre of each other count as one.
    for (let at = 0; at < wide * wide; at++) {
      const back = near[1][at] > near[0][at] + .001 ? 1 : 0;
      if (near[back][at] > -99) seen[who[back][at]][back]++;
    }
  }
  return names.map((name, i) => [name, ...seen[i]]);
}

// Single sheets that the open rim of the shield shows from both sides. Their backs are drawn as dull foil on purpose.
const SHEETS = ['blanket facing the Sun', 'blanket in shadow', 'collar of the shield'];

test('From outside every closed part shows its front, at every distance', () => {
  for (const [detail, s] of levels.entries()) {
    assert.equal(s.parts[0].from, 0);
    const seen = firstFaces(s, cells[detail]), all = seen.map(([name]) => name);
    assert.ok(SHEETS.every(name => all.includes(name)));
    // A few rays slip through where two rims with different numbers of sides meet.
    const wrong = seen.filter(([name, front, back]) => !SHEETS.includes(name) && back > .03 * (front + back) + 9);
    assert.deepEqual(wrong.map(([name, front, back]) => `${name}: ${back} of ${front + back}`), [], `level ${detail}`);
  }
});

test('Large dimensions follow the published values at every distance', () => {
  for (const s of levels) {
    let reach = 0, top = -9;
    for (let i = 0; i < count(s); i++) {
      const p = vertex(s, i);
      if (Math.abs(p[1]) < .3) for (const a of FRAMES) reach = Math.max(reach, p[0] * Math.sin(a * DEG) + p[2] * Math.cos(a * DEG));
      top = Math.max(top, p[1]);
    }
    close(2 * reach, GAIA.across, .03, 'shield');
    assert.ok(top > GAIA.tentTo + .2 && top < GAIA.tentTo + .5, `top ${top}`);
  }
  assert.deepEqual([GAIA.across, GAIA.frames, GAIA.frameWidth, GAIA.frameLength, 2 * GAIA.tent, GAIA.angle], [10.2, 12, .8, 3.3, 3, 106.5]);
  close(GAIA.tentTo - GAIA.serviceTo, 2, 1e-9, 'tent');
  assert.equal(FRAMES.filter(hasPanel).length, GAIA.panels);

  // Foil of the blanket in shadow, and the whole shield with its middle.
  const flat = levels[2], silver = KINDS.indexOf('silver'), amber = KINDS.indexOf('amber');
  let foil = 0;
  for (let i = 0; i < flat.index.length; i += 3) {
    const [a, b, c] = flat.index.slice(i, i + 3), [p, q, r] = [a, b, c].map(j => vertex(flat, j));
    if (![silver, amber].includes(flat.kind[a]) || Math.min(p[1], q[1], r[1]) < .15 || flat.normal[4 * a + 1] < .5) continue;
    foil += Math.abs((q[0] - p[0]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[0] - p[0])) / 2;
  }
  const { innerHalf, innerAt, outerHalf, outerAt } = TRIANGLE, inner = GAIA.across / 2 - GAIA.frameLength;
  const whole = 12 * (GAIA.frameWidth * GAIA.frameLength + (innerHalf + outerHalf) * (outerAt - innerAt) + innerHalf * innerAt + GAIA.frameWidth / 2 * inner);
  assert.ok(foil > 65 && foil < 75, `foil ${foil}`);
  assert.ok(whole > 75 && whole < 82, `shield ${whole}`);
});

test('The side of the shield that faces the Sun is flat to ten millimetres', () => {
  const [s] = levels, amber = KINDS.indexOf('amber');
  let seen = 0, off = 0;
  for (let i = 0; i < count(s); i++) {
    const p = vertex(s, i);
    // Away from the seams, whose hems lie lower.
    if (s.kind[i] !== amber || p[1] > .06 || s.normal[4 * i + 1] > -.5 || s.normal[4 * i + 3] * .127 < .03 || Math.hypot(p[0], p[2]) < 1.8) continue;
    seen++; off = Math.max(off, Math.abs(p[1]));
  }
  assert.ok(seen > 500, `${seen} places`);
  assert.ok(off <= .01, `${1000 * off} mm`);
});

test('Solar cells cover the published area on the panels and nearly that of the ring', () => {
  const [pu, pv] = GAIA.pitch, { area, count: many, data } = ringCells();
  close(GAIA.panels * GAIA.columns * GAIA.rows * pu * pv, 5.5, .1, 'panels');
  assert.ok(PANEL.half[0] * 2 > GAIA.columns * pu && PANEL.half[1] * 2 > GAIA.rows * pv);
  assert.ok(area > 6.5 && area < GAIA.ringArea, `ring ${area}`);
  assert.equal(data.filter(Boolean).length, many);
  // All cells look at the Sun.
  for (const { place, index } of cells) for (let i = 0; i < index.length; i += 3) {
    const [p, q, r] = index.slice(i, i + 3).map(j => vertex({ place }, j));
    assert.ok((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) < 0, `cell face ${i}`);
  }
});

const sun = new T.Vector3(-.88, .18, .44).normalize();

test('Both lines of sight leave through the openings, and nothing stands in their way', () => {
  const craft = createGaiaCraft({ sun }), sight = createSightLines({ first: '#fff', second: '#fff', line: '#fff' });
  const spin = new T.Group().add(craft.root, sight.group);
  spin.updateMatrixWorld(true);
  const bars = sight.group.children.filter(o => o.geometry.type === 'BoxGeometry'), way = bar => new T.Vector3(0, 0, 1).transformDirection(bar.matrixWorld);
  assert.equal(bars.length, 2);
  close(way(bars[0]).angleTo(way(bars[1])) / DEG, 106.5, 1e-3, 'angle');
  for (const [i, bar] of bars.entries()) {
    const d = way(bar), azimuth = Math.atan2(d.x, d.z) / DEG, window = WINDOWS[i], size = bar.geometry.parameters;
    close(d.y, 0, 1e-6, 'square to the spin axis');
    close((window.from + window.to) / 2, azimuth, 1e-3, window.name);
    close((window.low + window.high) / 2, GAIA.openingY, 1e-9);
    assert.deepEqual([size.width, size.height], [...GAIA.mirror]);
    // From the main mirror on the far side of the tent out into space, over the whole width of the mirror.
    const across = new T.Vector3(d.z, 0, -d.x);
    for (const u of [-.49, -.25, 0, .25, .49]) for (const v of [-.49, 0, .49]) {
      const from = d.clone().multiplyScalar(-1.0).addScaledVector(across, u * size.width).setY(GAIA.openingY + v * size.height);
      const ray = new T.Raycaster(from.multiplyScalar(1 / GAIA.across).setY(craftHeight(GAIA.openingY + v * size.height)), d, 0, 40);
      for (const level of craft.root.children) assert.deepEqual(ray.intersectObject(level, true).map(hit => hit.distance), [], `${window.name} ${level.name} ${u} ${v}`);
    }
  }
  craft.dispose(); sight.dispose();
});

test('The part of the picture with smooth edges holds the whole spacecraft', () => {
  const craft = createGaiaCraft({ sun }), { center, radius } = craft.smooth.bounds;
  for (const s of [...levels, ...cells]) for (let i = 0; i < s.place.length; i += 3) {
    const far = Math.hypot(s.place[i] - center.x, s.place[i + 1] - center.y, s.place[i + 2] - center.z);
    assert.ok(far < radius, `${far} m from the middle`);
  }
  craft.dispose();
});

test('The shield keeps the whole payload in shadow at 45 degrees', () => {
  // Outline of the shield as a polygon that is hollow at the triangles, seen from any direction of the Sun.
  const outside = (x, z) => {
    const w = Math.atan2(x, z) / DEG, r = Math.hypot(x, z), turn = ((w % 30) + 30) % 30 - 15, rest = 15 - Math.abs(turn);
    return Math.max(r * Math.cos(turn * DEG) - GAIA.across / 2, r * Math.cos(rest * DEG) - TRIANGLE.outerAt + GAIA.draw * Math.max(0, 1 - (r * Math.sin(rest * DEG) / TRIANGLE.outerHalf) ** 2));
  };
  for (const [detail, s] of levels.entries()) {
    let most = -9;
    for (let i = 0; i < count(s); i++) {
      const [x, y, z] = vertex(s, i);
      if (y > .4) for (let a = 0; a < 360; a += 5) most = Math.max(most, outside(x + y * Math.sin(a * DEG), z + y * Math.cos(a * DEG)));
    }
    // The Sun is half a degree wide, so at the height of the roof the shadow has a soft edge of 2 cm on either side.
    assert.ok(most > -1 && most < -.04, `level ${detail}: the light passes ${most} m from the edge`);
  }
});

test('In the scene the Sun always stands 45 degrees from the spin axis, on the side of the shield', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  t.mock.method(console, 'warn', () => {});
  const s = await createEarthGaiaScene({ load: async () => new T.Texture() });
  t.after(() => s.dispose());
  const spin = s.gaiaGroup.getObjectByName('Gaia spin frame'), craft = spin.getObjectByName('Gaia spacecraft'), axis = new T.Vector3();
  const lines = spin.getObjectByName('Gaia lines of sight'), light = s.scene.getObjectsByProperty('isLight', true);
  assert.deepEqual([light.length, s.scene.environment], [0, null], 'the craft brings its own light');
  // The spacecraft with its smooth rims is laid in after the Earth and before the orbits and the lines of sight.
  const picture = spin.getObjectByName('Smooth edges'), lined = [];
  for (const name of ['Gaia L2 Lissajous orbit', 'L2 1.5M km reference line']) lined.push(s.scene.getObjectByName(name).renderOrder);
  lines.traverse(o => { if (o.material) lined.push(o.renderOrder); });
  assert.ok(lined.length > 4 && Math.min(...lined) > picture.renderOrder && picture.renderOrder > -200, `${picture.renderOrder} and ${lined}`);
  // Every line around the spacecraft is a steady band outside of it. Inside, it would be smoothed twice. The map of Europe has lines of its own.
  const bands = [], map = s.scene.getObjectByName('ESA Europe Tribute Overlay');
  s.scene.traverse(o => {
    if (map.getObjectById(o.id)) return;
    assert.ok(!o.isLine, `${o.name || o.material?.name} crawls in steps`);
    if (o.geometry?.attributes.saltLineEnd) bands.push([o.material.name, o.geometry.attributes.position.count / 4]);
  });
  const angle = 'Gaia angle between the lines of sight';
  assert.deepEqual(bands.sort(([a, m], [b, n]) => a.localeCompare(b) || m - n), [[angle, 2], [angle, 72], ['Gaia L2 Lissajous orbit loop', 192], ['L2 reference dotted line', 128], ['Lunar orbit arc', 192]]);
  craft.traverse(o => assert.ok(!o.geometry?.attributes.saltLineEnd));
  const camera = new T.PerspectiveCamera(50, 1.6, .001, 100);
  for (const free of [true, false]) for (const u of [.55, .7, .8, .95]) for (const time of [0, 7, 64, 900]) {
    s.update(u, time, { camera, free });
    s.scene.updateMatrixWorld(true);
    axis.set(0, 1, 0).transformDirection(craft.matrixWorld);
    close(axis.angleTo(sun) / DEG, 135, 1e-3, 'axis');
    assert.ok(axis.angleTo(new T.Vector3(0, 1, 0).transformDirection(lines.matrixWorld)) < 1e-6);
    // The levels of detail follow the size of the spacecraft in the picture.
    close(craft.levels[1].distance / craft.levels[2].distance, 50 / 220, 1e-6);
  }
});

test('The spacecraft leaves nothing on the graphics card, and its class is an illustration', () => {
  const craft = createGaiaCraft({ sun }), sight = createSightLines({ first: '#fff', second: '#fff', line: '#fff' }), open = new Set();
  const group = new T.Group().add(craft.root, craft.picture, sight.group);
  const watch = (part, name) => { if (open.has(part)) return; open.add(part); part.addEventListener('dispose', () => open.delete(part)); };
  group.traverse(({ geometry, material }) => {
    if (!material) return;
    watch(geometry); watch(material);
    for (const { value } of Object.values(material.uniforms)) if (value?.isTexture) watch(value);
  });
  assert.ok(open.size >= 12, `${open.size} parts`);
  // Words that GLSL ES 3.00 keeps for itself stop a shader on the graphics card, which no test here would see.
  for (const { fragmentShader } of open) if (fragmentShader) {
    assert.doesNotMatch(fragmentShader.replace(/\/\/.*$/gm, ''), /\b(?:long|short|half|fixed|input|output|filter|sample|common|active|partition|patch|using|this)\b/);
  }
  craft.dispose(); sight.dispose();
  assert.deepEqual([open.size, group.children.length], [0, 0]);
  const { proof, ...words } = bodyLayer('gaia');
  assert.deepEqual(words, { key: 'gaia', name: 'ESA Gaia', illustrated: 'spacecraft Gaia after published dimensions' });
  assert.equal(proof.is, 'drawn');
});

test('The parts are drawn from the side of the eye, so that hidden foil is not computed', () => {
  const craft = createGaiaCraft({ sun }), camera = new T.PerspectiveCamera(), solid = craft.root.getObjectsByProperty('name', 'Gaia foil and parts');
  craft.root.updateMatrixWorld(true);
  assert.equal(solid.length, 3);
  for (const [detail, mesh] of solid.entries()) {
    const list = levels[detail].index, all = list.length;
    // 'up' as the shape was built, 'down' the last triangle first. Every triangle keeps its front.
    const order = (x, y, z) => { // The place of the eye in metres in the frame of the spacecraft
      camera.position.set(x, y, z).applyMatrix4(craft.root.matrixWorld); camera.updateMatrixWorld();
      mesh.onBeforeRender(null, null, camera);
      const { start, count } = mesh.geometry.drawRange, { array } = mesh.geometry.index;
      if (count !== all || start + all > array.length) return `${start} and ${count} of ${array.length}`;
      if (list.every((v, i) => array[start + i] === v)) return 'up';
      return list.every((v, i) => array[start + all - 3 - i + 2 * (i % 3)] === v) ? 'down' : 'mixed';
    };
    assert.equal(order(3, -9, 4), 'up', 'from the Sun: the shield first');
    assert.equal(order(3, 9, 4), 'down', 'from the dark side: roof and tent first');
    // Beside the shield the order stays as it is, so it does not change with every picture.
    for (const y of [.4, .1, -.1, -.4, .3]) assert.equal(order(9, y, 0), 'down', `${y} m`);
    assert.equal(order(9, -2, 0), 'up');
    for (const y of [-.4, .1, .4]) assert.equal(order(9, y, 0), 'up', `${y} m`);
  }
  // The view draws the depth of every mesh with another material. The cells have one order and are always drawn whole.
  for (const mesh of craft.root.getObjectsByProperty('name', 'Gaia solar cells')) {
    mesh.material = craft.smooth.depth; mesh.onBeforeRender(null, null, camera);
    assert.deepEqual([mesh.geometry.drawRange.start, mesh.geometry.drawRange.count], [0, Infinity]);
  }
  assert.deepEqual(craft.triangles, levels.map((s, i) => (s.index.length + cells[i].index.length) / 3), 'and each triangle counts once');
  craft.dispose();
});

test('The list of dimensions has a row for every number of the model', () => {
  const list = readFileSync(new URL('../GAIA-SPACECRAFT.md', import.meta.url), 'utf8'), row = name => {
    const line = list.split('\n').find(l => l.startsWith(`| ${name} |`));
    assert.ok(line, name);
    return line.split('|')[2];
  };
  // A new size needs a row with its source or the word Estimated.
  const rows = {
    across: 'Sunshield, across', frames: 'Shield frames', frameWidth: 'One frame', frameLength: 'One frame', gap: 'Gap between the blankets',
    draw: 'Outer edge of the triangles, drawn in', panels: 'Panels of solar cells on the shield', columns: 'Cells on one panel', rows: 'Cells on one panel',
    pitch: 'Distance between two cells', ring: 'Ring plate, 12 sides', ringHole: 'Hole of the ring of cells', ringArea: 'Fixed ring of solar cells',
    service: 'Service module, size', serviceFrom: 'Service module, lower edge', serviceTo: 'Service module, size', tent: 'Thermal tent', tentTo: 'Thermal tent',
    roof: 'Roof of the tent', angle: 'Angle between the two openings', opening: 'Size of one opening', openingY: 'Middle of the openings', mirror: 'Main mirrors behind the openings',
    antennaPanel: 'Panel that carries the antenna', antenna: 'Size of the antenna', antennaSides: 'Phased array antenna', launcherRing: 'Launcher ring'
  };
  assert.deepEqual(Object.keys(rows).sort(), Object.keys(GAIA).sort());
  const classes = /^ *(Published|Counted|Estimated|Follows|Cells cut|Drawn smaller)/;
  for (const line of list.split('## Where sources')[0].split('\n').filter(l => /^\| (?!Part|---)/.test(l))) assert.match(line.split('|')[4], classes, line);
  for (const name of new Set(Object.values(rows))) row(name);
  // Published for the real antenna, but the model does not show them.
  assert.doesNotMatch(row('Phased array antenna'), /element/);
  assert.match(list.split('\n').find(l => l.startsWith('| Phased array antenna |')), /12 radiating elements.*\| Published.*left out/);
  const { area } = ringCells();
  for (const [name, ...numbers] of [
    ['Shield frames', GAIA.frames], ['Outer edge of the triangles, drawn in', GAIA.draw], ['Distance between two cells', ...GAIA.pitch.map(x => (100 * x).toFixed(2))],
    ['Hole of the ring of cells', (2 * GAIA.ringHole).toFixed(2)], ['Service module, lower edge', GAIA.serviceFrom.toFixed(2)], ['Middle of the openings', GAIA.openingY], ['Phased array antenna', GAIA.antennaSides],
    ['Sunshield, across', GAIA.across], ['One frame', GAIA.frameWidth, GAIA.frameLength], ['Gap between the blankets', GAIA.gap],
    ['Panels of solar cells on the shield', GAIA.panels], ['Cells on one panel', GAIA.columns, GAIA.rows], ['Fixed ring of solar cells', area.toFixed(1)],
    ['Ring plate, 12 sides', GAIA.ring], ['Service module, size', '3.0', (GAIA.serviceTo - GAIA.serviceFrom).toFixed(2)], ['Thermal tent', '3.0', '2.0'], ['Roof of the tent', GAIA.roof], ['Angle between the two openings', GAIA.angle],
    ['Size of one opening', ...GAIA.opening], ['Main mirrors behind the openings', '1.45', '0.50'], ['Panel that carries the antenna', GAIA.antennaPanel],
    ['Size of the antenna', ...GAIA.antenna], ['Launcher ring', GAIA.launcherRing]
  ]) for (const n of numbers) assert.ok(row(name).includes(String(n)), `${name} lacks ${n}`);
});

test('A spacecraft that is given back twice leaves the foil of another one alone', () => {
  const first = createGaiaCraft({ sun }), second = createGaiaCraft({ sun });
  const foil = craft => { let map; craft.root.traverse(({ material }) => { map ??= material?.uniforms.uFoil?.value; }); return map; };
  let gone = 0; foil(second).addEventListener('dispose', () => gone++);
  assert.ok(foil(first) === foil(second), 'both share one map');
  first.dispose(); first.dispose();
  assert.equal(gone, 0);
  second.dispose();
  assert.equal(gone, 1);
});

test('Neither shader asks for a direction that does not exist, or divides by zero', () => {
  // With the Sun exactly behind the spacecraft the two directions cancel out. One such pixel would spread as a blot.
  const craft = createGaiaCraft({ sun }), shaders = new Set();
  craft.root.traverse(({ material }) => { if (material) shaders.add(material.fragmentShader); });
  assert.equal(shaders.size, 2);
  for (const code of shaders) {
    assert.doesNotMatch(code, /normalize\(\s*uSun\s*\+/);
    assert.match(code, /vec3 between\(vec3 v\) \{ vec3 h = uSun \+ v; return h \/ max\(length\(h\), 1e-4\); \}/);
    assert.match(code, /h = between\(v\)/);
    // atan(0, 0) is undefined. The line along the Sun through the middle of the shield meets the tent.
    const turns = [...code.replace(/\/\/.*$/gm, '').matchAll(/\batan\(([^;]*)/g)].map(m => m[1]);
    assert.equal(turns.length, 1); assert.match(turns[0], /^p\.x, dot\(p, p\) < 1e-12 \? 1\. : p\.y\)/);
  }
  craft.dispose();
});

test('A single cell is looked up in the sharp level of its map', () => {
  // The number of the cell jumps at its border. A graphics card would read the jump as distance and blend with the neighbours.
  const craft = createGaiaCraft({ sun });
  let shader; craft.root.traverse(({ material }) => { if (material?.uniforms.uRing) shader = material.fragmentShader; });
  const looks = [...shader.matchAll(/(\w+)\(uRing, \((id|grid)\b[^)]*\) \/ size(, 0\.)?\)/g)].map(m => m.slice(1, 4).join(' ').trim());
  assert.deepEqual(looks, ['textureLod id , 0.', 'texture2D grid']);
  craft.dispose();
});

test('The added light on the shaded side stays weak, and the texts call it an addition', () => {
  const craft = createGaiaCraft({ sun });
  let shader; craft.root.traverse(({ material }) => { if (material?.name === 'Gaia foil and parts') shader = material.fragmentShader; });
  const number = pattern => Number(shader.match(pattern)[1]), soft = craft.uniforms.uSoft.value;
  // Strongest reflection of both lamps on the dark side against the Sun on the other one.
  const lamps = soft * (number(/\((\.\d+) \* s\.x/) + number(/\+ (\.\d+) \* s\.y/)), bright = number(/SUNLIGHT = vec3\((\d+)\./);
  assert.ok(lamps > .2 && lamps < .1 * bright, `${lamps} against ${bright}`);
  craft.dispose();
  const list = readFileSync(new URL('../GAIA-SPACECRAFT.md', import.meta.url), 'utf8'), { sections } = skyReading('gaia');
  const words = JSON.stringify(sections);
  for (const text of [list, words, SOLAR_INFO.gaia.highlight]) {
    assert.match(text, /aid to the eye/);
    assert.match(text, /estimated from photographs/);
  }
});
