// Run node --test scripts/test-quasar-index.mjs with the shipped catalogues.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { decodeSurvey } from '../src/survey-catalogue.js';
import { matchShapes, readDesi } from '../src/survey-detail.js';
import { browseGalaxies } from '../src/quasar-index.js';

function asset(name) {
  const b = readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}
const rgal = decodeSurvey(asset('real-galaxies'), 'RGAL').data;
const tables = { rgal, shapes: matchShapes(asset('2mrs-shapes'), rgal), desi: readDesi(asset('desi-bright')) };

test('All nuclei appear once with stable references and no inferred redshifts', () => {
  for (const [key, count, kind] of [['quasars', 8000, 'quasar'], ['active', 23, 'active']]) {
    const seen = new Set();
    for (let page = 0; page * 31 < count; page++) {
      const result = browseGalaxies({ rgal }, key, page, 31);
      assert.equal(result.total, count);
      assert.equal(result.page, page);
      for (const row of result.rows) {
        assert.equal(row.nucleus, kind);
        assert.equal(row.redshift, null);
        assert.equal(row.distanceKind, 'survey-map');
        assert(row.label.endsWith(row.id));
        assert(!seen.has(row.id));
        seen.add(row.id);
      }
    }
    assert.equal(seen.size, count);
  }
});

test('The celestial equator separates the two subsets and all rows are available', () => {
  let total = 0;
  for (const [category, first, n, s] of [
    ['quasars', 63735, 7378, 622], ['active', 2522, 12, 11],
    ['spirals', 1198, 6644, 6487], ['ellipticals', 1768, 2331, 2102],
    ['lenticulars', 1818, 4049, 3675], ['irregulars', 874, 61, 54],
    ['other', 0, 28220, 35673], ['desi', 120800, 226668, 73349]
  ]) {
    const all = browseGalaxies(tables, category);
    assert.equal(all.rows[0].index, first);
    assert.equal(all.total, n + s);
    total += all.total;
    for (const [sky, size] of [['north', n], ['south', s]]) {
      const last = browseGalaxies(tables, category, 999999, 8, sky);
      assert.equal(last.total, size);
      assert.equal(last.page, Math.ceil(size / 8) - 1);
      assert(last.rows.length && last.rows.every(r => r.direction.includes(sky)));
    }
  }
  assert.equal(total, rgal.length / 4 + tables.desi.length / 3);
  assert.equal(browseGalaxies(tables, 'quasars').rows[0].direction, '1\u00b0 south \u00b7 02h 49m');
});

test('Missing optional measurements do not hide nuclei or invent morphology', () => {
  const partial = { rgal };
  assert(!browseGalaxies(null, 'quasars').ready);
  assert(!browseGalaxies(partial, 'desi').ready);
  assert(!browseGalaxies(partial, 'irregulars').ready);
  assert.equal(browseGalaxies(partial, 'other').total, rgal.length / 4 - 8023);
  partial.shapes = tables.shapes;
  assert.equal(browseGalaxies(partial, 'other').total, 63893);
  assert.equal(browseGalaxies(partial, 'irregulars').total, 115);
  const empty = browseGalaxies({ rgal: new Int16Array(4) }, 'active');
  assert.deepEqual(empty, { ready: true, rows: [], total: 0, page: 0 });
});
