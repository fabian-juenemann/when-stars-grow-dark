// The packets of the light curves hold the whole table, each star once and unchanged.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CURVE_PACKETS, curvePackets, packetFile, packetOf } from '../src/curve-packets.js';

const read = name => JSON.parse(readFileSync(new URL('../data/' + name, import.meta.url)));
test('every curve is in the packet that a visit to its star asks for, and nowhere else', () => {
  const { stars } = read('lightcurves_1914.json'), packets = curvePackets(stars), seen = new Set();
  assert.equal(packets.length, CURVE_PACKETS);
  packets.forEach((packet, n) => {
    for (const [id, curve] of Object.entries(packet.stars)) {
      assert.equal(packetOf(id), n);
      assert.ok(!seen.has(id));
      seen.add(id);
      assert.equal(curve, stars[id]);
    }
  });
  assert.equal(seen.size, Object.keys(stars).length);
  for (const { source_id: id } of read('walkable_1914_public.json').stars) assert.ok(seen.has(String(id)), id);
});
test('one visit loads little', () => {
  const sizes = curvePackets(read('lightcurves_1914.json').stars).map(packet => JSON.stringify(packet).length);
  assert.ok(Math.max(...sizes) < 400000, 'largest ' + Math.max(...sizes));
});
test('places without a Gaia number have no packet', () => {
  for (const id of ['', 'SGR_A', 'M31', 'undefined', '12']) assert.equal(packetOf(id), -1);
  assert.equal(new Set(Array.from({ length: CURVE_PACKETS }, (_, n) => packetFile(n))).size, CURVE_PACKETS);
});
