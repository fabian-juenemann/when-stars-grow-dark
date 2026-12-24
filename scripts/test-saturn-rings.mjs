import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DISPLAY, makeRings, RING_CREDIT, RING_FRAGMENT, RING_LIGHT_GLSL, ringLayer, RINGS, VOYAGER, ringLight, ringProfile, ringTexture } from '../src/saturn-rings.js';

const file = await readFile(new URL('../assets/' + RINGS.asset, import.meta.url));
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const packed = ringProfile(bytes), simple = ringProfile(null);
const radius = i => RINGS.inner + (i + 0.5) * (RINGS.outer - RINGS.inner) / RINGS.steps;
const elevation = a => Math.abs(Math.cos(a * Math.PI / 180));
const voyager = (band, side) => {
  const [incidence, emission, phase] = VOYAGER[side];
  return ringLight(band, elevation(incidence), elevation(emission), phase * Math.PI / 180, side === 'lit');
};
const median = (profile, from, to, value) => {
  const list = [];
  for (let i = 0; i < RINGS.steps; i++) if (radius(i) > from && radius(i) < to) list.push(value(profile.slice(i * 3, i * 3 + 3)));
  return list.sort((a, b) => a - b)[list.length >> 1];
};
// The profiles hold noise of about 0.0001, which matters only where a ring is almost black.
const near = (value, expected, share, note) => assert.ok(Math.abs(value - expected) <= share * expected + 1e-4, `${note}: ${value}, expected ${expected}`);
const REGIONS = {
  'C ring': [74658, 91975, 0.0139, 0.0179], 'inner B ring': [92100, 99000, 0.0577, 0.0043], 'middle B ring': [104500, 110000, 0.0747, 0.0003],
  'outer B ring': [110000, 117500, 0.0723, 0.0017], 'A ring': [122100, 133400, 0.0534, 0.0105], 'outer A ring': [133750, 136480, 0.0583, 0.0115]
};

test('The light law returns the brightness that Voyager measured on both sides', () => {
  for (const [name, [from, to, lit, unlit]] of Object.entries(REGIONS)) {
    near(median(packed, from, to, band => voyager(band, 'lit')), lit, 0.03, name + ' lit');
    near(median(packed, from, to, band => voyager(band, 'unlit')), unlit, 0.12, name + ' unlit');
  }
});

test('Gaps are empty and lie where they were measured', () => {
  for (const [name, at] of [['Encke Gap', 133590], ['Keeler Gap', 136505], ['Huygens Gap', 117750]])
    assert.ok(median(packed, at - 14, at + 14, band => band[0]) < 0.03, name);
  assert.ok(median(packed, 137200, 139000, band => band[0]) < 0.004, 'outside the A ring');
});

test('Seen from the night side the rings turn inside out', () => {
  const at = (from, to) => median(packed, from, to, band => ringLight(band, 0.4, 0.4, 2, false));
  const c = at(...REGIONS['C ring']), b = at(...REGIONS['middle B ring']), a = at(...REGIONS['A ring']);
  assert.ok(c > 4 * b && a > 10 * b, `${c} ${b} ${a}`);
  const lit = (from, to) => median(packed, from, to, band => ringLight(band, 0.4, 0.4, 0.3, true));
  assert.ok(lit(...REGIONS['middle B ring']) > 3 * lit(...REGIONS['C ring']));
});

test('With the Sun behind them the rings get dark instead of glowing', () => {
  const at = phase => median(packed, 122100, 133400, band => ringLight(band, 0.3, 0.3, phase, false));
  assert.ok(at(2.9) < at(1.5) && at(1.5) < at(0.4));
});

test('The light law stays finite and smooth at every angle', () => {
  const band = [0.5, 0.1, 0.006];
  for (const sun of [0.001, 0.05, 0.3, 1]) for (const eye of [0.001, 0.05, 0.3, 1]) for (const side of [true, false])
    for (const held of [0.001, 0.5, 1]) assert.ok(ringLight([held, held / 4, 0.001], sun, eye, 1, side) >= 0);
  // The formula for the unlit side has a removable pole where both elevations agree.
  assert.ok(Math.abs(ringLight(band, 0.3, 0.30001, 1, false) / ringLight(band, 0.3, 0.3, 1, false) - 1) < 1e-3);
  for (let eye = 0.29; eye < 0.31; eye += 1e-4) assert.ok(Math.abs(ringLight(band, 0.3, eye + 1e-4, 1, false) / ringLight(band, 0.3, eye, 1, false) - 1) < 1e-3);
});

test('Looking straight at the Sun through the rings gives no light instead of an undefined value', () => {
  // The line of the shader itself, with the angles that different graphics cards return for acos(-1).
  const line = RING_LIGHT_GLSL.match(/float scatter = (.*);/)[1], scatter = Function('band', 'phase', 'max', 'pow', 'return ' + line);
  for (const phase of [3.14159, Math.fround(Math.PI), 3.14165]) {
    const light = scatter({ r: .1, a: .5 }, phase, Math.max, Math.pow);
    assert.ok(light >= 0 && light < 1e-12, `${phase}: ${light}`);
    assert.ok(ringLight([.5, .1, .006], .3, .3, phase, false) > 0, 'only the light of several scatterings is left');
  }
  assert.ok(Math.abs(scatter({ r: .1, a: .5 }, 1, Math.max, Math.pow) - .2 * ((Math.PI - 1) / (Math.PI - VOYAGER.lit[2] * Math.PI / 180)) ** 3.301) < 1e-6);
});

test('The stand-in keeps the regions of the measured table', () => {
  for (const [name, [from, to]] of Object.entries(REGIONS)) {
    near(median(simple, from, to, band => band[0]), median(packed, from, to, band => band[0]), 0.12, name);
    near(median(simple, from, to, band => voyager(band, 'lit')), median(packed, from, to, band => voyager(band, 'lit')), 0.12, name);
  }
});

test('Mipmaps keep the mean light and the texture can take new values', () => {
  const map = ringTexture(simple);
  assert.equal(map.mipmaps.length, 13);
  assert.deepEqual(map.mipmaps.map(level => level.data.length), Array.from({ length: 13 }, (_, k) => 4 * (4096 >> k)));
  const version = map.version;
  assert.equal(ringTexture(packed, map), map);
  assert.equal(map.version, version + 1);
  assert.throws(() => ringProfile(new ArrayBuffer(10)), /size/);
});

test('The rings start with the medians, take the table once and ask again after a failure', async () => {
  let asked = 0, answer = () => Promise.reject(Error('offline'));
  const rings = makeRings(() => { asked++; return answer(); }), { map } = rings, first = map.version;
  assert.equal(asked, 0, 'nothing is asked for before it is needed');
  await rings.load();
  assert.deepEqual([rings.asked, rings.missed, rings.measured, map.version], [true, true, false, first]);
  answer = async () => new ArrayBuffer(12);
  await rings.load();
  assert.deepEqual([rings.measured, map.version], [false, first], 'a damaged table changes nothing');
  answer = async () => bytes;
  await Promise.all([rings.load(), rings.load()]);
  assert.deepEqual([asked, rings.missed, rings.measured, map.version, rings.map], [3, false, true, first + 1, map]);
  await rings.load();
  assert.equal(asked, 3);
  // A scene that has closed takes no late answer.
  let settle;
  const closed = makeRings(() => new Promise(done => { settle = done; })), wait = closed.load(), version = closed.map.version;
  assert.deepEqual([closed.asked, closed.missed], [true, false], 'an arrival may wait for the first request');
  closed.dispose();
  settle(bytes);
  await wait;
  assert.deepEqual([closed.measured, closed.map.version], [false, version]);
});

test('The caption calls the rings a measurement only when the table is on screen', () => {
  const [table, sketch] = [true, false].map(measured => { const { proof, ...layer } = ringLayer(measured); return [layer, proof.is]; });
  assert.deepEqual(table, [{ data: RING_CREDIT }, 'rebuilt']);
  assert.deepEqual(sketch, [{ illustrated: 'rings of Saturn' }, 'drawn']);
});

test('Globe and rings share one scale of brightness, and nothing glows against the Sun', () => {
  // .4295 is the mean luminance of the disc of this scene at full phase, .499 the measured geometric albedo.
  assert.ok(Math.abs(DISPLAY - 0.8607) < 1e-3);
  assert.ok(RING_FRAGMENT.includes(DISPLAY.toFixed(4) + ' * light'));
  // The colour follows the slopes of Cassini VIMS (arXiv:1203.6230): the B ring is the reddest region. Blue keeps the measured light.
  assert.ok(RING_FRAGMENT.includes('km > 122050. ? vec3(1.158, 1., 0.736) : km > 91975. && km < 117570. ? vec3(1.179, 1., 0.702) : vec3(1.133, 1., 0.779);'));
  assert.ok(RING_FRAGMENT.includes(' * light / tint.b * tint, cover)'));
  assert.match(RING_FRAGMENT, /ringLight\(band, sun, look, dot\(v, L\), sunlit\) \* globeVisibility\(vLocal\) \* moonVisibility\(vLocal\)/);
  assert.doesNotMatch(RING_FRAGMENT, /back|\.008/);
});
