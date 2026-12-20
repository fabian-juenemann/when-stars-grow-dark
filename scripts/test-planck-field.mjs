// Offline checks for the native Planck PR3 SMICA field.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  PLANCK_FIELD, decodePlanckField, loadPlanckField, planckColour, planckPixel, planckSample
} from '../src/planck-field.js';

const bytes = readFileSync(new URL('../assets/cosmos/planck-smica-240.bin', import.meta.url));
const field = decodePlanckField(bytes);
const digest = '1225cafc030cc6c86bc42d596bde47855d3e1582aa7e76160f576ca0ca45a844';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} differs from ${b}`);

test('The little-endian raster contains the 16,384 original temperature samples', () => {
  assert.equal(bytes.length, 65536);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
  assert.equal(PLANCK_FIELD.sha256, digest);
  assert.equal(PLANCK_FIELD.maskedCount, 0);
  assert.equal(field.length, 16384);
  assert.equal(PLANCK_FIELD.side, 128);
  assert.equal(PLANCK_FIELD.nside, 2048);
  assert.equal(PLANCK_FIELD.parentNside, 16);
  assert.equal(PLANCK_FIELD.parent, 240);
  assert.equal(PLANCK_FIELD.firstNested, 3932160);
  assert.match(PLANCK_FIELD.source, /COM_CMB_IQU-smica_2048_R3\.00_full\.fits$/);
  for (let i = 0; i < field.length; i++) {
    assert.equal(field[i], bytes.readFloatLE(i * 4));
    assert.ok(Number.isFinite(field[i]));
  }
  // Independent anchors from the FITS records in their original byte order.
  for (const [x, y, nested, bits, microK] of [
    [0, 0, 3937621, 0x393bee45, 179.22472034115344],
    [127, 0, 3948543, 0x38a52ab9, 78.75770825194195],
    [0, 127, 3932160, 0x38b6b6f8, 87.1251686476171],
    [127, 127, 3943082, 0x38ddf57b, 105.83825496723875],
    [56, 100, 3935173, 0xb894ac15, -70.89242717484012],
    [89, 21, 3946182, 0x397b3b6c, 239.59361715242267]
  ]) {
    const s = planckSample(field, x, y);
    assert.equal(s.nested, nested);
    assert.equal(bytes.readUInt32LE(4 * s.index), bits);
    near(s.microK, microK);
    assert.equal(s.microK, s.kelvin * 1e6);
  }
  near(Math.min(...field) * 1e6, -199.02654457837343);
  near(Math.max(...field) * 1e6, 440.194271504879);
});

test('Every NESTED address maps to its independent polar ring position and back', () => {
  // Unpack face coordinates from the complete order 11 address. In the
  // northern polar cap, ring r contains 4r centres half a step from zero.
  function compact(word) {
    let value = 0;
    for (let bit = 10; bit >= 0; bit--) value = 2 * value + ((word >> (2 * bit)) & 1);
    return value;
  }
  for (let nested = 3932160; nested <= 3948543; nested++) {
    const u = compact(nested), v = compact(nested >> 1);
    const x = v - 1536, y = 1663 - u;
    const s = planckSample(field, x, y);
    assert.equal(s.index, 128 * y + x);
    assert.equal(s.nested, nested);
    assert.equal(s.masked, false);
    const ring = 4095 - u - v;
    const slot = (ring + u - v + 1) / 2;
    near(s.lDeg, (slot - 0.5) * 90 / ring);
    near(s.bDeg, 90 - Math.asin(ring / (2048 * Math.sqrt(6))) * 360 / Math.PI);
    assert.deepEqual(planckPixel(s.lDeg, s.bDeg), { x, y });
  }
});

test('Orientation, field edges, nominal beam and world direction stay distinct', () => {
  const { lDeg, bDeg, direction } = PLANCK_FIELD;
  near(lDeg, 45);
  near(bDeg, 69.42254649458222);
  near(PLANCK_FIELD.pixelArcmin, 1.717743205908703);
  assert.equal(PLANCK_FIELD.fwhmArcmin, 5);
  near(Math.hypot(...direction), 1);
  near(Math.atan2(direction[2], -direction[0]) * 180 / Math.PI, lDeg);
  near(Math.asin(direction[1]) * 180 / Math.PI, bDeg);
  near(planckSample(field, 0, 0).lDeg, 51.378348214285715);
  near(planckSample(field, 127, 0).bDeg, 72.36444540165476);
  near(planckSample(field, 0, 127).bDeg, 66.46686917206334);
  near(planckSample(field, 127, 127).lDeg, 38.621651785714285);
  for (const longitude of [45, 405, -315]) {
    assert.deepEqual(planckPixel(longitude, bDeg), { x: 64, y: 63 });
  }
  assert.deepEqual(planckPixel(45, bDeg - 1e-5), { x: 63, y: 64 });
  assert.deepEqual(planckPixel(45, bDeg + 1e-5), { x: 64, y: 63 });
  assert.deepEqual(planckPixel(45, 66.44353569089876), { x: 0, y: 127 });
  for (const [l, b] of [[45, 66.44], [45, 72.39], [45, 90], [38, bDeg], [52, bDeg],
    [225, bDeg], [45, -bDeg], [NaN, bDeg], [45, Infinity]]) {
    assert.equal(planckPixel(l, b), null);
  }
});

test('Out of bounds, malformed and masked data cannot appear as zero fluctuations', () => {
  for (const [x, y] of [[-1, 0], [127, 128], [128, 10], [0, -1], [1.25, 3], [3, NaN]]) {
    assert.equal(planckSample(field, x, y), null);
  }
  assert.equal(planckSample(null, 0, 0), null);
  assert.equal(planckSample(field.subarray(1), 0, 0), null);
  assert.throws(() => decodePlanckField(bytes.subarray(1)), RangeError);
  assert.throws(() => decodePlanckField(Buffer.concat([bytes, bytes])), RangeError);
  const padded = Buffer.concat([Buffer.of(1, 2, 3), bytes, Buffer.of(4, 5)]);
  assert.deepEqual(decodePlanckField(padded.subarray(3, -2)), field);
  const invalid = field.slice();
  for (const k of [NaN, Infinity, -Infinity, -1.6375e30]) {
    const corrupt = Buffer.from(bytes);
    corrupt.writeFloatLE(k, 0);
    assert.throws(() => decodePlanckField(corrupt), /Invalid Planck/);
    invalid[0] = k;
    const s = planckSample(invalid, 0, 0);
    assert.equal(s.masked, true);
    assert.equal(s.microK, null);
    assert.equal(s.kelvin, null);
  }
});

test('False colours cover the complete field on a fixed scale without changing the values', () => {
  assert.equal(PLANCK_FIELD.colourLimit, 450);
  const cold = planckColour(-450), hot = planckColour(450);
  assert.ok(cold[2] > cold[0] && hot[0] > hot[2]);
  assert.deepEqual(planckColour(-451), cold);
  assert.deepEqual(planckColour(451), hot);
  assert.deepEqual(planckColour(0), [245, 242, 217]);
  for (const bad of [null, undefined, NaN, Infinity]) assert.equal(planckColour(bad), null);
  const out = new Uint8Array(3);
  for (const k of field) {
    const value = 1e6 * k;
    assert.ok(Math.abs(value) < PLANCK_FIELD.colourLimit);
    assert.equal(planckColour(value, out), out);
    assert.deepEqual(planckColour(value), [...out]);
  }
  assert.deepEqual(decodePlanckField(bytes), field);
});

test('The reader uses only the packaged file and handles cancellation and damaged responses', async t => {
  const controller = new AbortController();
  const { signal } = controller;
  const calls = [];
  let response = new Response(bytes);
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push({ url, signal: opts.signal });
    return response;
  });
  assert.deepEqual(await loadPlanckField(), field);
  assert.deepEqual(calls[0], { url: './assets/cosmos/planck-smica-240.bin', signal: undefined });
  response = new Response(bytes);
  assert.deepEqual(await loadPlanckField('/local', { signal }), field);
  assert.deepEqual(calls[1], { url: '/local/cosmos/planck-smica-240.bin', signal });

  response = new Response(null, { status: 404 });
  await assert.rejects(loadPlanckField(), /unavailable/);
  response = new Response(bytes.subarray(4));
  await assert.rejects(loadPlanckField(), /size/);
  if (globalThis.crypto?.subtle) {
    const flipped = Buffer.from(bytes);
    flipped[2000] ^= 1;
    response = new Response(flipped);
    await assert.rejects(loadPlanckField(), /checksum/);
  }
  controller.abort();
  response = new Response(bytes);
  await assert.rejects(loadPlanckField('/local/', { signal }), { name: 'AbortError' });
});
