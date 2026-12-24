// node --test scripts/test-neighbour-maps.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { deflateSync } from 'node:zlib';
import { Vector3 } from 'three';
import { DISTANT, toDisc, toSky } from './neighbours/pack-distant.mjs';
import { CLOUDS } from './neighbours/pack-clouds.mjs';
import { tangent } from './neighbours/util.mjs';
import { LMC, SMC } from './neighbours/fetch-gaia.mjs';
import { cone, pixel, separation } from './neighbours/healpix.mjs';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
globalThis.window = {};
const { LOCAL_GROUP_SPECS, buildLocalGroup, localAtlasSize, localStarShare } = await import('../src/local-group.js');
const { creditOf, GAIA } = await import('../src/picture-caption.js');
const { SOLAR_X, SOLAR_Y, SOLAR_Z } = await import('../src/config.js');
const { SOLAR_INFO } = await import('../src/solar-info.js');
const { NEIGHBOUR_MAPS, describeNeighbours, loadNeighbourMap, median, neighbourAtlas, neighbourStars, readNeighbourMap } = await import('../src/neighbour-maps.js');
hooks.deregister();
delete globalThis.window;
const network = globalThis.fetch;
after(() => { globalThis.fetch = network; });

const exact = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const files = new Map(await Promise.all(Object.entries(NEIGHBOUR_MAPS).map(async ([id, { file }]) =>
  [id, exact(await readFile(new URL('../assets/' + file, import.meta.url)))])));
const maps = new Map(await Promise.all([...files].map(async ([id, file]) => [id, await readNeighbourMap(file)])));
const spec = id => LOCAL_GROUP_SPECS.find(s => s.id === id);
const [OLD, YOUNG, DUST] = [0, 1, 2];
/** Mean byte of a plane in a small square around a point of the unit disc. */
function near({ size, planes }, plane, x, y, reach = 2) {
  const i = Math.floor((x + 1) * size / 2), j = Math.floor((y + 1) * size / 2);
  let sum = 0;
  for (let v = j - reach; v <= j + reach; v++) for (let u = i - reach; u <= i + reach; u++) sum += planes[(plane * size + v) * size + u];
  return sum / (2 * reach + 1) ** 2;
}
/** Mean byte along a circle, seen from the pole. */
const circle = (map, plane, r) => Array.from({ length: 360 }, (_, k) =>
  near(map, plane, r * Math.cos(k * Math.PI / 180), r * Math.sin(k * Math.PI / 180), 1)).reduce((a, b) => a + b) / 360;

function pack(size, planes, stars) {
  const area = size * size, body = Buffer.alloc(4 * area + 6 * stars.length);
  for (let p = 0; p < 4; p++) for (let i = 0; i < area; i++) {
    const at = k => planes[p * area + k], left = i % size ? at(i - 1) : 0, up = i >= size ? at(i - size) : 0;
    body[p * area + i] = at(i) - median(left, up, i % size && i >= size ? at(i - size - 1) : 0);
  }
  stars.forEach(([x, y, mag, hot], i) => {
    body.writeInt16LE(x, 4 * area + 4 * i); body.writeInt16LE(y, 4 * area + 4 * i + 2);
    body[4 * area + 4 * stars.length + 2 * i] = mag; body[4 * area + 4 * stars.length + 2 * i + 1] = hot;
  });
  const head = Buffer.alloc(12);
  head.write('NMP1'); head.writeUInt16LE(size, 4); head.writeUInt32LE(stars.length, 8);
  return exact(Buffer.concat([head, deflateSync(body)]));
}

test('A packed map returns every byte, and damaged files are refused', async () => {
  const size = 9, planes = Uint8Array.from({ length: 4 * size * size }, (_, i) => (i * i * 31 + i * 7) % 256);
  const stars = [[-32767, 32767, 255, 0], [12, -4000, 90, 255], [0, 0, 1, 97]], file = pack(size, planes, stars);
  const map = await readNeighbourMap(file);
  assert.equal(map.size, size);
  assert.deepEqual(Uint8Array.from(map.planes), planes);
  assert.deepEqual([...map.xy], stars.flatMap(s => s.slice(0, 2)));
  assert.deepEqual([...map.light], stars.flatMap(s => s.slice(2)));
  const atlas = neighbourAtlas(map, size);
  for (let i = 0; i < size * size; i++) for (let p = 0; p < 4; p++) assert.equal(atlas[4 * i + p], planes[p * size * size + i]);
  await assert.rejects(readNeighbourMap(file.slice(0, 8)));
  await assert.rejects(readNeighbourMap(file.slice(0, -20)));
  const other = file.slice(0); new Uint8Array(other)[0] ^= 1;
  await assert.rejects(readNeighbourMap(other), /Not a neighbour map/);
  const longer = file.slice(0); new DataView(longer).setUint32(8, 4, true);
  await assert.rejects(readNeighbourMap(longer), /Unexpected length/);
});

test('A smaller atlas keeps the light and the dust of each patch', async () => {
  const flat = await readNeighbourMap(pack(8, Uint8Array.from({ length: 256 }, (_, i) => i < 64 ? (i & 1 ? 200 : 0) : i < 192 ? 80 : i & 1 ? 200 : 0), []));
  const half = neighbourAtlas(flat, 4), five = neighbourAtlas(flat, 5);
  for (let i = 0; i < 16; i++) assert.deepEqual([...half.slice(4 * i, 4 * i + 4)], [141, 80, 80, 100]);   // 200 / sqrt 2 as light
  for (let i = 0; i < 25; i++) assert.deepEqual([...five.slice(4 * i + 1, 4 * i + 3)], [80, 80]);
});

test('The files in the app are the ones the page expects', async () => {
  let total = 0;
  for (const [id, { bytes, sha256, stars, faintest }] of Object.entries(NEIGHBOUR_MAPS)) {
    const file = files.get(id), map = maps.get(id), host = spec(id);
    assert.equal(file.byteLength, bytes, id);
    assert.equal(createHash('sha256').update(new Uint8Array(file)).digest('hex'), sha256, id);
    assert.equal(map.size, host.size, id);
    assert.equal(map.xy.length, 2 * stars, id);
    assert.equal(host.stars, stars, id);
    assert.ok(faintest.length === 2 && faintest[1] <= faintest[0] && faintest[0] <= 21, id);
    // Nothing reaches the edge of the volume.
    for (let p = 0; p < 4; p++) assert.equal(circle(map, p, .997) | 0, 0, id);
    total += bytes;
  }
  assert.ok(total < 1.8e6);
});

test('A wrong size, a wrong checksum and a missing file are refused', async () => {
  const { bytes, sha256 } = NEIGHBOUR_MAPS.SMC, body = files.get('SMC');
  const serve = answer => { globalThis.fetch = async () => answer; };
  serve(new Response(body));
  assert.equal((await loadNeighbourMap({ url: 'x', bytes, sha256 })).size, spec('SMC').size);
  serve(new Response(body.slice(1)));
  await assert.rejects(loadNeighbourMap({ url: 'x', bytes, sha256 }), /size/);
  const changed = body.slice(0); new Uint8Array(changed)[bytes >> 1] ^= 4;
  serve(new Response(changed));
  await assert.rejects(loadNeighbourMap({ url: 'x', bytes, sha256 }), /Unexpected neighbour map/);
  serve(new Response(null, { status: 404 }));
  await assert.rejects(loadNeighbourMap({ url: 'x', bytes, sha256 }), /unavailable/);
});

// R136, NGC 346, NGC 206 and NGC 604 in degrees, as in LOCAL-GROUP.md. Where that direction meets the bent disc, the maps must show the region.
const REGIONS = { LMC: [84.676667, -69.100833], SMC: [14.77125, -72.175833], M31: [10.140833, 40.739444], M33: [23.638333, 30.784722] };
const region = id => { const packed = CLOUDS[id] ?? DISTANT[id]; return toDisc(packed)(...tangent(packed.ra, packed.dec, ...REGIONS[id])); };

test('The four circles on the sky are asked for as a whole', () => {
  for (const [order, ra, dec, reach] of [[4, ...LMC.centre, LMC.reach], [4, ...SMC.centre, SMC.reach], [5, 10.6847, 41.2688, 2.7], [5, 23.4621, 30.66, 1.15]]) {
    const asked = new Set(cone(order, ra, dec, reach)), n = 240;
    let tested = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const d = dec + ((j + .5) / n * 2 - 1) * reach, a = ra + ((i + .5) / n * 2 - 1) * reach / Math.cos(d * Math.PI / 180);
      if (separation(ra, dec, a, d) >= reach) continue;
      tested++;
      assert.ok(asked.has(pixel(order, a, d)), `${a.toFixed(3)}, ${d.toFixed(3)}`);
    }
    assert.ok(tested > 40000);
  }
});

test('Known regions lie at their catalogue places in the measured maps', () => {
  // The plane position of each region comes from its right ascension and declination, never from the map.
  // Dust and crowding hide the young stars of 30 Doradus from Gaia. There the warm dust and the dark lane must fit.
  const lmc = maps.get('LMC'), doradus = region('LMC');
  assert.ok(near(lmc, DUST, ...doradus, 8) > 1.35 * circle(lmc, DUST, Math.hypot(...doradus)));
  for (const id of ['SMC', 'M31', 'M33']) {
    const { radiusKpc } = spec(id), [x, y] = region(id), map = maps.get(id), r = Math.hypot(x, y);
    const here = near(map, YOUNG, x, y, Math.ceil(.12 / radiusKpc * map.size / 2)), around = circle(map, YOUNG, r);
    assert.ok(here > 1.35 * around, `${id}: ${here.toFixed(1)} against ${around.toFixed(1)} on the same circle`);
  }
});

test('The strongest glow lies on 30 Doradus, NGC 346 and NGC 604', () => {
  for (const id of ['LMC', 'SMC', 'M33']) {
    const { size: S, planes } = maps.get(id), { radiusKpc } = spec(id), [x, y] = region(id), glow = planes.subarray(3 * S * S), most = glow.reduce((a, b) => Math.max(a, b)), top = glow.indexOf(most);
    assert.ok(most < 255 && glow.lastIndexOf(most) === top, id + ' has no single brightest place');
    const apart = Math.hypot((top % S + .5) * 2 / S - 1 - x, (Math.floor(top / S) + .5) * 2 / S - 1 - y) * radiusKpc;
    assert.ok(apart < .06, `${id}: ${apart.toFixed(3)} kpc apart`);
  }
});

test('Andromeda has its ring near 10 kpc and Triangulum fades outwards', () => {
  const m31 = maps.get('M31'), at = kpc => circle(m31, DUST, kpc / spec('M31').radiusKpc);
  const profile = Array.from({ length: 37 }, (_, k) => [4 + k / 2, at(4 + k / 2)]), [ring] = profile.reduce((a, b) => b[1] > a[1] ? b : a);
  assert.ok(ring > 9.5 && ring < 12, 'ring at ' + ring + ' kpc');
  assert.ok(at(ring) > 1.6 * at(7) && at(ring) > 1.6 * at(18));
  const m33 = maps.get('M33');
  for (const [a, b] of [[1, 3], [3, 5], [5, 7]]) assert.ok(circle(m33, OLD, a / 9.6) > 1.3 * circle(m33, OLD, b / 9.6));
});

test('The Clouds keep their bar, their wing and their places on the sky', () => {
  // Principal axis of the brightest old light, turned back from the plane to the sky.
  const axis = (id, level) => {
    const { size, planes } = maps.get(id), { pa, inc } = spec(id), t = pa * Math.PI / 180, tilt = Math.cos(inc * Math.PI / 180);
    const top = planes.subarray(0, size * size).reduce((a, b) => Math.max(a, b)), p = [];
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      if (planes[j * size + i] < level * top) continue;
      const x = i - size / 2, y = (j - size / 2) * tilt;
      p.push([x * Math.sin(t) - y * Math.cos(t), x * Math.cos(t) + y * Math.sin(t)]);
    }
    const mean = k => p.reduce((s, v) => s + v[k], 0) / p.length, e = mean(0), n = mean(1);
    let ee = 0, nn = 0, en = 0;
    for (const [a, b] of p) { ee += (a - e) ** 2; nn += (b - n) ** 2; en += (a - e) * (b - n); }
    const angle = Math.atan2(2 * en, nn - ee) / 2, root = Math.hypot(nn - ee, 2 * en);
    return { angle: (angle * 180 / Math.PI + 180) % 180, ratio: Math.sqrt((ee + nn - root) / (ee + nn + root)) };
  };
  // Rathore et al. (2024) give 121.3 degrees and an axis ratio of .54 for the bar of the LMC.
  const bar = axis('LMC', .8);
  assert.ok(Math.abs(bar.angle - 121.3) < 12 && bar.ratio < .7, `LMC bar ${bar.angle.toFixed(1)} ${bar.ratio.toFixed(2)}`);
  // The body of the SMC runs from the north-east to the south-west.
  const body = axis('SMC', .7);
  assert.ok(body.angle > 20 && body.angle < 75 && body.ratio < .85, `SMC ${body.angle.toFixed(1)} ${body.ratio.toFixed(2)}`);
  // The Wing: many young stars on the side of the LMC, few on the opposite side.
  const smc = spec('SMC'), wing = spec('LMC').centre.clone().sub(smc.centre), to = [wing.dot(smc.basis.x), wing.dot(smc.basis.y)], l = Math.hypot(...to);
  let ahead = 0, behind = 0;
  const { xy, light } = maps.get('SMC');
  for (let i = 0; i < light.length / 2; i++) {
    const x = xy[2 * i] / 32767, y = xy[2 * i + 1] / 32767, r = Math.hypot(x, y), c = (x * to[0] + y * to[1]) / l / r;
    if (light[2 * i + 1] < 158 || r < .4) continue;
    if (c > .8) ahead++; else if (c < -.8) behind++;
  }
  assert.ok(ahead > 3 * behind, `${ahead} young stars towards the LMC, ${behind} away from it`);
});

test('Points are catalogue stars, brightest first, and stay on their measured sightline', () => {
  for (const host of LOCAL_GROUP_SPECS) {
    const { basis, bend } = host, away = host.distLy / 3261.563777 / host.radiusKpc, sun = ['x', 'y', 'z'].map(k => -away * basis.los.dot(basis[k]));
    const depth = { young: [], old: [] };
    const map = maps.get(host.id), all = neighbourStars(map, host), some = neighbourStars(map, host, .46), n = all.light.length / 2;
    assert.equal(n, NEIGHBOUR_MAPS[host.id].stars);
    assert.equal(some.light.length / 2, Math.round(.46 * n));
    assert.deepEqual(some.position, all.position.slice(0, some.position.length));
    for (let i = 0; i < n; i++) {
      // Seen from the Sun, the lifted star and its place in the plane share one direction.
      const x = map.xy[2 * i] / 32767, y = map.xy[2 * i + 1] / 32767, z = bend * (x * x + y * y - .18) * (.74 * x - .67 * y);
      const a = [x, y, z].map((v, k) => v - sun[k]), b = [0, 1, 2].map(k => all.position[3 * i + k] / 32767 - sun[k]);
      const cross = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / Math.hypot(...a) / Math.hypot(...b);
      assert.ok(cross * away < 1e-4, `${host.id} star ${i} is ${cross} off its sightline`);
      if (i) assert.ok(all.light[2 * i] <= all.light[2 * i - 2]);
      const colour = all.light[2 * i + 1];
      assert.ok(colour <= 97 || colour >= 158);   // the gap belongs to the generated clusters
      depth[colour > 127 ? 'young' : 'old'].push((b[2] - a[2]) * host.radiusKpc * 1000);
    }
    // Standard deviation of the height in parsecs. The supergiants of M31 and M33 share one thin layer, whatever their colour.
    const [young, old] = [depth.young, depth.old].map(list => Math.sqrt(list.reduce((sum, v) => sum + v * v, 0) / list.length));
    if (host.id === 'M31' || host.id === 'M33') for (const v of [young, old]) assert.ok(Math.abs(v - 60) < 2, `${host.id} ${v} pc`);
    else assert.ok(young > 90 && young < 140 && old > 3 * young, `${host.id} ${young} and ${old} pc`);
  }
});

// Rows of the Gaia DR3 archive, table gaiadr3.gaia_source: ra and dec in degrees (ICRS, epoch 2016), G, and BP - RP.
// One of the outermost members in each of twelve sectors of every galaxy. The warp of the disc is largest there.
const MEMBERS = {
  LMC: [
    [68.16418, -62.835, 13.61278, -0.00741], [60.61155, -68.80237, 14.7325, 1.82277], [62.81224, -72.14705, 14.35323, 1.38338], [64.88063, -73.95083, 12.8958, 1.6089],
    [88.01918, -76.67989, 13.7414, 0.06604], [96.20991, -77.12792, 14.77393, 1.37053], [106.50116, -73.82429, 13.60331, 1.90386], [103.70834, -70.89537, 13.39892, 1.72704],
    [100.592, -66.78181, 13.81241, 1.97888], [88.60156, -62.63658, 14.73757, 1.11774], [83.072, -61.49649, 14.63252, 1.25301], [71.12104, -61.706, 14.71393, 2.25992]
  ],
  SMC: [
    [5.95925, -68.01797, 15.50648, 2.35712], [3.61446, -69.54955, 15.64999, 2.15772], [1.57441, -73.02599, 15.52434, 1.20463], [2.87518, -74.23115, 15.47231, 2.22864],
    [7.4438, -76.63171, 15.70296, 1.71008], [23.86931, -77.5786, 15.60329, 1.92291], [30.45627, -75.98621, 15.07088, 1.83846], [28.35298, -74.0134, 14.26064, 1.35578],
    [29.31256, -73.44682, 15.41894, 0.03694], [22.81118, -70.45778, 15.14806, 2.27305], [14.73767, -67.65789, 15.54824, 1.85328], [10.63918, -67.26271, 14.28538, 1.79927]
  ],
  M31: [
    [9.61348, 39.91801, 20.48711, 1.31428], [9.7856, 40.0202, 20.81456, 0.55526], [10.8197, 40.81217, 20.68727, 1.32182], [11.17047, 41.15838, 19.94829, 1.32158],
    [12.05963, 42.2416, 20.8704, 0.20911], [12.16133, 42.49623, 20.93544, 1.84144], [11.98942, 42.69409, 19.4377, 1.69872], [11.72182, 42.5979, 20.61051, 1.37239],
    [10.59387, 41.79284, 20.449, 1.78159], [9.97524, 41.17795, 18.39626, 1.24452], [9.39499, 40.40886, 19.50605, 0.30149], [9.24414, 40.10017, 20.43007, 1.25779]
  ],
  M33: [
    [23.37762, 30.13621, 20.50016, 1.96121], [23.50653, 30.17424, 19.74268, 1.75403], [23.70851, 30.2895, 18.92852, 1.11955], [23.79431, 30.55412, 19.79349, -0.01829],
    [23.92152, 30.92532, 20.82662, 0.57915], [23.89774, 31.13294, 20.14007, 2.13465], [23.71997, 31.24708, 18.26637, 0.38092], [23.49729, 31.23385, 20.37314, 0.77468],
    [23.19295, 31.00246, 20.33274, 1.00456], [23.02122, 30.7516, 20.87124, 1.78794], [22.98497, 30.29841, 20.45682, 0.66747], [23.1269, 30.10691, 20.31801, 1.67084]
  ]
};
// ICRS to the axes of the scene: minus Galactic X, Galactic Z and Galactic Y. Matrix of ERFA, src/icrs2g.c.
const ICRS = [[.0548756, .8734371, .4838350], [-.8676661, -.1980764, .4559838], [.4941094, -.4448296, .7469822]];
const towards = (ra, dec) => {
  const a = ra * Math.PI / 180, d = dec * Math.PI / 180, v = [Math.cos(a) * Math.cos(d), Math.sin(a) * Math.cos(d), Math.sin(d)];
  return new Vector3(...ICRS.map(row => row[0] * v[0] + row[1] * v[1] + row[2] * v[2])).normalize();
};
const arcmin = (a, b) => 2 * Math.asin(Math.min(1, a.distanceTo(b) / 2)) * 60 * 180 / Math.PI;
const SUN = new Vector3(SOLAR_X, SOLAR_Y, SOLAR_Z);

test('Seen from the Sun, outer member stars stand at their catalogue right ascension and declination', t => {
  // From the raw row through the packed file, the loader and the scene graph. The plane places in the file prove nothing here.
  const ready = new Map(LOCAL_GROUP_SPECS.map(s => [s.id, { pixels: neighbourAtlas(maps.get(s.id), localAtlasSize(s, false)), catalogue: neighbourStars(maps.get(s.id), s) }]));
  const scene = buildLocalGroup({ atlasPreload: { collect: () => ready } }), said = [];
  try {
    scene.group.updateMatrixWorld(true);
    for (const [id, rows] of Object.entries(MEMBERS)) {
      const points = scene.group.getObjectByName(spec(id).name).children.find(o => o.isPoints), { position, aStar } = points.geometry.attributes;
      const drawn = Array.from({ length: NEIGHBOUR_MAPS[id].stars }, (_, i) =>
        ({ colour: aStar.array[2 * i + 1], at: new Vector3().fromBufferAttribute(position, i).applyMatrix4(points.matrixWorld).sub(SUN).normalize() }));
      assert.equal(rows.length, 12);
      let most = 0;
      for (const [ra, dec, , c] of rows) {
        const colour = c < .55 ? 158 + 97 * Math.min(1, (.55 - c) / .8) : 97 * (1 - Math.min(1, (c - .55) / 1.6)), place = towards(ra, dec);
        const apart = Math.min(...drawn.filter(s => Math.abs(s.colour - colour) < .51).map(s => arcmin(s.at, place)));
        // The LMC has .04 arcminutes of rounding in its catalogue centre.
        assert.ok(apart < .1, `${id} ${ra} ${dec}: ${apart.toFixed(2)} arcminutes away`);
        most = Math.max(most, apart);
      }
      said.push(`${id} ${most.toFixed(3)}`);
    }
  } finally { scene.dispose(); }
  t.diagnostic('Largest difference in arcminutes, ' + said.join(', ') + '.');
});

test('The packer and the scene bend each disc the same way', () => {
  for (const [id, packed] of Object.entries({ ...CLOUDS, ...DISTANT })) {
    const { basis, centre, radius, bend } = spec(id), sky = toSky(packed), disc = toDisc(packed), line = centre.clone().sub(SUN).normalize();
    // East and north in the tangent plane, from the line of nodes at its position angle.
    const side = new Vector3().crossVectors(line, basis.x), pa = packed.pa * Math.PI / 180;
    const north = basis.x.clone().multiplyScalar(Math.cos(pa)).addScaledVector(side, Math.sin(pa)), east = basis.x.clone().multiplyScalar(Math.sin(pa)).addScaledVector(side, -Math.cos(pa));
    for (let k = 0; k < 24; k++) for (const r of [.3, .7, .96]) {
      const x = r * Math.cos(k * Math.PI / 12), y = r * Math.sin(k * Math.PI / 12), z = bend * (x * x + y * y - .18) * (.74 * x - .67 * y);
      const seen = centre.clone().addScaledVector(basis.x, x * radius).addScaledVector(basis.y, y * radius).addScaledVector(basis.z, z * radius).sub(SUN);
      const [xi, eta] = sky(x, y).map(v => v * Math.PI / 180), depth = seen.dot(line);
      const apart = Math.hypot(seen.dot(east) / depth - xi, seen.dot(north) / depth - eta) * 180 / Math.PI * 60;
      assert.ok(apart < .005, `${id} ${x.toFixed(2)} ${y.toFixed(2)}: ${apart.toFixed(3)} arcminutes`);
      const back = disc(...sky(x, y));
      assert.ok(Math.hypot(back[0] - x, back[1] - y) < 1e-5, id);
    }
  }
});

test('The build refuses an engine that would scatter invented points in place of the catalogue', async () => {
  const build = await readFile(new URL('build-dist.mjs', import.meta.url), 'utf8');
  const features = Function('return ' + build.match(/const ENGINE_FEATURES = (\{[\s\S]*?\n\});/)[1])();
  assert.deepEqual(features['engine/galaxy-volume.js'], ['function validCatalogue(']);
  for (const [file, parts] of Object.entries(features)) {
    const source = await readFile(new URL('../../salt-engine/' + file, import.meta.url), 'utf8');
    for (const part of parts) assert.ok(source.includes(part), file + ' ' + part);
  }
});

test('A star at the rim of the disc never leaves its volume, in x or in y', () => {
  // A thick layer at a small distance moves a star along its sightline by a few hundredths of the radius.
  const host = { ...spec('LMC'), bend: 0 }, ring = 720, xy = new Int16Array(2 * ring), light = new Uint8Array(2 * ring).fill(40);
  for (let i = 0; i < ring; i++) { xy[2 * i] = 32600 * Math.cos(i * Math.PI / 360); xy[2 * i + 1] = 32600 * Math.sin(i * Math.PI / 360); }
  const { position } = neighbourStars({ xy, light }, { ...host, stars: ring });
  for (let i = 0; i < ring; i++) assert.ok(Math.abs(position[3 * i]) < 32767 && Math.abs(position[3 * i + 1]) < 32767, 'star ' + i);
});

test('Each card counts its Gaia stars, names the rule and says what is generated', () => {
  const info = structuredClone(Object.fromEntries(Object.keys(NEIGHBOUR_MAPS).map(id => [id, SOLAR_INFO[id]])));
  for (const lean of [false, true]) {
    const drawn = new Map(LOCAL_GROUP_SPECS.map(s => [s.id, Math.round(s.stars * (lean ? .46 : 1))]));
    describeNeighbours(info, drawn, lean);
    for (const [id, { faintest }] of Object.entries(NEIGHBOUR_MAPS)) {
      const { stats, highlight } = info[id], count = drawn.get(id).toLocaleString('en-GB');
      assert.deepEqual(stats.at(-1), { ...stats.at(-1), k: 'Gaia stars', v: count });
      assert.ok(highlight.includes(count + ' brightest stars in Gaia DR3') && highlight.includes('magnitude ' + faintest[+lean].toFixed(1)));
      assert.match(highlight, /depth is reconstructed/);
      assert.equal(/generated/.test(highlight), id === 'LMC' || id === 'SMC');
    }
  }
  // One map is here, one is on its way, two have failed.
  describeNeighbours(info, new Map([['M31', 10]]), false, new Set(['M33']));
  assert.equal(info.M31.stats.at(-1).v, '10');
  for (const id of ['LMC', 'SMC', 'M33']) {
    const { stats, highlight } = info[id];
    assert.deepEqual([stats.at(-1).k, stats.at(-1).v], ['Points', 'Model']);
    assert.match(highlight, /The shape, the dust and every point in this view are a model\.$/);
    assert.ok(highlight.startsWith(id === 'M33' ? 'The measured map is still on its way.' : 'The measured map could not be loaded.'), id);
    assert.doesNotMatch(highlight, /Gaia|are measured/);
  }
});

test('A saved picture credits the maps of a neighbour only while they are drawn', () => {
  const lean = true, share = localStarShare(lean);
  const ready = new Map(LOCAL_GROUP_SPECS.map(s => [s.id, {
    pixels: neighbourAtlas(maps.get(s.id), localAtlasSize(s, lean)), catalogue: neighbourStars(maps.get(s.id), s, share) }]));
  ready.delete('M33');
  const scene = buildLocalGroup({ lean, atlasPreload: { collect: () => ready } });
  try {
    const said = id => scene.group.getObjectByName(spec(id).name).userData.shows();
    const model = 'Reconstructed: neighbouring galaxies';
    for (const id of ['LMC', 'SMC']) assert.equal(creditOf([said(id)]), 'Data in this scene: ' + GAIA + ' · NASA/JPL-Caltech/WISE · ' + model);
    assert.equal(creditOf([said('M31')]), 'Data in this scene: ' + GAIA + ' · NASA/JPL-Caltech/WISE · NASA/JPL-Caltech/GALEX · ' + model);
    // Without its file Triangulum is painted, and nobody measured that.
    assert.equal(creditOf([said('M33')]), model);
  } finally { scene.dispose(); }
});
