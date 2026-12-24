// Run with node --test scripts/test-positions.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { indexFieldNotes } from '../src/field-notes.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (name !== '/saltkit/engine/math.js') return next(name, context);
    return { url: new URL('../../salt-engine/engine/math.js', import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { STATS, GALAXY_RADIUS_LY, equToGal, galToGalaxyUnits, galToSunLy } = await import('../src/config.js');
const { SUN_LANDMARK: sun, ESA_CONTEXT } = await import('../src/esa-context.js');
const { normalizeWalkableStars, resolveStarDistance } = await import('../src/pk1895-data.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const file = name => readFileSync(name.startsWith('data/') ? firstData(name) : new URL('../' + name, import.meta.url));
const json = name => JSON.parse(file(name + '.json'));
const manifest = json('data/manifest');
const raw = JSON.parse(file('data/' + manifest.walkableFile));
const stars = normalizeWalkableStars(raw, JSON.parse(file('data/' + manifest.showcaseMetaFile))).all1915;
const film = [5, 2, 19].map(rank => stars.find(s => s.showcase_index === rank));
const origin = [sun.x, sun.y, sun.z];
const rad = Math.PI / 180;
const valid = (a, b) => Number.isFinite(a) && a >= 0 && a < 360 && Number.isFinite(b) && Math.abs(b) <= 90;
const ray = (l, b) => [-Math.cos(l * rad) * Math.cos(b * rad), Math.sin(b * rad), Math.sin(l * rad) * Math.cos(b * rad)];
const arcsec = (u, v) => 7200 * Math.asin(Math.hypot(...u.map((x, i) => x - v[i])) / 2) / rad;

// Gaia DR4 section 4.1.10. Use spherical angles independently of the app's matrix.
function fromICRS(ra, dec) {
  assert.ok(valid(ra, dec));
  const a = (ra - 192.85948) * rad, d = dec * rad, p = 27.12825 * rad;
  const north = Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(a);
  const east = Math.cos(d) * Math.sin(a);
  const pole = Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(p) * Math.cos(a);
  const u = ray(90 + 32.93192 - Math.atan2(east, north) / rad, Math.atan2(pole, Math.hypot(north, east)) / rad);
  assert.ok(arcsec(u, galToSunLy(...equToGal(ra, dec), 1)) < 0.00005);
  return u;
}

test('The Sun, the three axes and all 1,915 catalogue sightlines agree', t => {
  assert.equal(manifest.doiUrl, 'https://doi.org/10.5281/zenodo.25384688');
  assert.equal(stars.length, manifest.walkableCount);
  assert.equal(sun.source_id, null);
  assert.deepEqual(origin, [0.53, 0.0013, 0]);
  assert.deepEqual(galToGalaxyUnits(0, 0, sun.distLy), origin);
  assert.deepEqual(galToGalaxyUnits(0, 0, 26500), [0, sun.y, 0]);
  assert.equal(galToGalaxyUnits(90, 0, 50000)[2], 1);
  assert.equal(galToGalaxyUnits(0, 90, 50000)[1], 1 + sun.y);
  assert.equal(stars.length, 1915);
  assert.equal(stars.filter(s => s.is_benchmark_only).length, 1);
  assert.equal(new Set(stars.map(s => s.id)).size, stars.length);
  assert.equal(new Set(stars.map(s => [s.ra, s.dec].join())).size, stars.length);
  let worst = 0;
  const byId = new Map(raw.stars.map(r => [r.source_id, r]));
  assert.equal(raw.stars.length, stars.length);
  assert.equal(byId.size, stars.length);
  for (const s of stars) {
    const r = byId.get(s.id);
    assert.match(r.source_id, /^\d+$/);
    assert.deepEqual([s.id, s.ra, s.dec, s.gal_l, s.gal_b, s.ref_epoch],
      [r.source_id, r.ra_deg, r.dec_deg, r.gal_l, r.gal_b, 2017.5]);
    assert.ok(valid(s.gal_l, s.gal_b) && Number.isFinite(s.distLy) && s.distLy > 0);
    const point = galToGalaxyUnits(s.gal_l, s.gal_b, s.distLy);
    const unit = point.map((x, j) => (x - origin[j]) * 50000 / s.distLy);
    assert.ok(Math.abs(Math.hypot(...unit) - 1) < 1e-11);
    worst = Math.max(worst, arcsec(unit, fromICRS(s.ra, s.dec)));
  }
  // Half a last place per axis in both coordinate pairs, allowing for both axes.
  assert.ok(worst <= 3600 * Math.SQRT2 * (0.00005 + 0.0000005));
  t.diagnostic('Largest angular difference ' + worst.toFixed(4) + ' arcsec');
});

test('Three known stars keep their own positions', () => {
  assert.deepEqual(film.map(s => [s.showcase_index, s.ra, s.dec, s.gal_l, s.gal_b, Math.round(s.distLy)]), [
    [5, 329.097963, 55.541331, 99.8917, 0.704, 23197],
    [2, 286.207641, 26.366214, 58.0383, 8.971, 10364],
    [19, 131.778705, -62.291427, 278.3686, -11.7463, 53556]
  ]);
});

test('Parallax estimates, nominal depths and Magellanic Cloud fields stay distinct', () => {
  const count = { inverse: 0, acceleration: 0, missing: 0, weak: 0, nonpositive: 0, LMC: 0, SMC: 0 };
  for (const s of stars) {
    const { parallax: p, parallax_error: e, distance_pc: pc, lmc_smc_region: field } = s;
    if (field) {
      const centre = ESA_CONTEXT.find(c => c.id === field);
      assert.ok(p < 0 && pc === null && s.distUncertain && s.distField === field && centre.isContext);
      assert.equal(s.distLy, centre.distLy);
      assert.equal(s.distLy, field === 'LMC' ? 163000 : 200000);
      assert.match(s.distShort, /field/i);
      assert.match(s.distLabel, /field/i);
      assert.match(s.distNote, /membership is unconfirmed/i);
      const offset = arcsec(ray(s.gal_l, s.gal_b), ray(centre.gal_l, centre.gal_b)) / 3600;
      assert.ok(offset < (field === 'LMC' ? 4.3 : 2.3)); // Sample bounds only.
      count[field]++;
    } else if (p > 0 && e > 0 && p / e >= 5) {
      assert.ok(pc > 0 && Math.abs(s.distPc - 1000 / p) < 1e-8);
      assert.ok(Math.abs(s.distLy / s.distPc - 3.261563777) < 0.000004);
      // The public fields round parallax to 0.0001 mas and distance to 0.1 pc.
      assert.ok(Math.abs(p - 1000 / pc) <= 0.00005 + 50 / (pc * (pc - 0.05)));
      assert.equal(s.distUncertain, s.has_acc);
      if (s.has_acc) {
        count.acceleration++;
        assert.match(s.distNote, /acceleration|orbital/i);
      }
      count.inverse++;
    } else {
      assert.ok(s.distUncertain && s.distPc === null && pc === null && s.distNote);
      assert.ok(s.distLy >= 9000 && s.distLy <= 16000);
      assert.equal(s.distLy, resolveStarDistance(s).distLy);
      assert.doesNotMatch(s.distLabel + ' ' + s.distShort, /\d[\d,]* (ly|pc)\b/i);
      count[p === null ? 'missing' : p > 0 ? 'weak' : 'nonpositive']++;
    }
  }
  assert.deepEqual(count, { inverse: 1690, acceleration: 4, missing: 111, weak: 74, nonpositive: 30, LMC: 8, SMC: 2 });
  for (const [p, e] of [[1, 0], [1, NaN], [0.499, 0.1], [-1, 0.1]]) {
    assert.equal(resolveStarDistance({ parallax: p, parallax_error: e }).distPc, null);
  }
  assert.equal(resolveStarDistance({ parallax: 0.5, parallax_error: 0.1 }).distPc, 2000);
});

// Replay six draws per record from the legacy population importer. The cell
// and distance bin are inferred, never used to assign an identity to a point.
function populationSampler() {
  let seed = 20261216;
  function draw() {
    seed = (seed + 0x6d2b79f5) | 0;
    let v = Math.imul(seed ^ (seed >>> 15), seed | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  }
  return (l, b, d, g, colour) => {
    const lon = 10 * (Math.floor(l / 10) + draw());
    const b0 = Math.floor(b / 10) * 10, y0 = Math.sin(b0 * rad);
    const lat = Math.asin(y0 + draw() * (Math.sin((b0 + 10) * rad) - y0)) / rad;
    const q = draw();
    let mag = 10.2 + draw() ** 0.58 * 6.25;
    if (mag > 12.8 && mag < 13.2) mag += 0.42;
    const noise = Math.sqrt(-2 * Math.log(Math.max(1e-6, draw()))) * Math.cos(6.2831853 * draw());
    const bpRp = Math.max(-0.3, Math.min(3.3, 0.98 + noise * 0.55 + (Math.abs(lat) < 6 ? 0.35 : 0)));
    if (Math.fround(lon) !== l || Math.fround(lat) !== b || Math.fround(mag) !== g || Math.fround(bpRp) !== colour) return -1;
    const pc = [25 + 225*q, 250 + 250*q, 500 + 500*q, 1000 + 1000*q, 2000 + 2000*q, 4000 + 9500*q**1.65, 4500 + 14000*q**1.15];
    return pc.findIndex(value => Math.fround(value * 3.261563777) === d);
  };
}

test('The 46,337 background records encode a population, including a small set of close directions', t => {
  const data = file('data/catalog.bin'), meta = json('data/catalog-meta');
  assert.equal(meta.count, 46337);
  assert.equal(meta.count, STATS.runList);
  assert.equal(data.length, 32 * meta.count);
  const classes = ['SINGLE_EVENT_UNCONFIRMED', 'NOT_A_DIP', 'UNCLASSIFIED', 'TIER_B', 'TIER_A_PARTIAL', 'TIER_A_COMPLETE'];
  const totals = classes.map(() => 0), tierA = [0, 0, 0, 0];
  const sample = populationSampler(), close = new Set();
  let generated = 0, unknown = 0;
  for (let i = 0; i < data.length; i += 32) {
    const [l, b, d, g, colour] = [0, 4, 8, 12, 16].map(k => data.readFloatLE(i + k));
    const cls = data[i + 20], known = data[i + 21], flags = data.readUInt16LE(i + 22);
    assert.ok(valid(l, b) && d > 0 && d < 1e6 && g > 0 && g < 25 && colour > -2 && colour < 8);
    assert.ok(cls < classes.length && known <= 3 && flags < 128 && data.readBigUInt64LE(i + 24) <= 1n);
    totals[cls]++;
    if (!known) unknown++;
    if (cls >= 4) tierA[known]++;
    const bin = sample(l, b, d, g, colour);
    if (bin >= 0) {
      assert.equal(data[i + 24], Number(bin === 6));
      generated++;
      continue;
    }
    const near = stars.filter(s => Math.abs(s.gal_b - b) < 0.001 && arcsec(fromICRS(s.ra, s.dec), ray(l, b)) < 1);
    assert.ok(near.length <= 1);
    if (!near.length) continue;
    const [s] = near;
    assert.ok(!close.has(s.id) && Math.abs(s.g_mag - g) < 0.00101 && Math.abs(s.bp_rp - colour) < 0.00101);
    assert.equal(s.candidate_class, classes[cls]);
    close.add(s.id);
  }
  assert.deepEqual(totals, [STATS.singleEvent, STATS.notADip, STATS.unclassified, STATS.tierB, STATS.tierAPartial, STATS.tierAComplete]);
  assert.deepEqual(totals, classes.map(cls => meta.classCounts[cls.replace('_UNCONFIRMED', '')]));
  assert.deepEqual([generated, close.size, meta.count - generated - close.size], [46010, 326, 1]);
  assert.deepEqual(film.map(s => close.has(s.id)), [true, false, true]);
  t.diagnostic('Legacy unknown code ' + unknown + ', metadata ' + meta.unknownTotal +
    '. Tier A unknown code ' + tierA[0] + ', public count ' + STATS.tierAUnknown + '.');
});

test('Only the 100 landmarks among the 300 Field notes supply sky directions', () => {
  const counts = { object: 0, field: 0 };
  for (const key of ['landmarks', 'images', 'discoveries']) {
    const rows = json('research-' + key);
    // The preview exports research-discoveries.json under the reading key "ideas".
    const entries = indexFieldNotes(key === 'discoveries' ? 'ideas' : key, rows)();
    assert.equal(entries.length, 100);
    for (const [i, { row }] of entries.entries()) {
      assert.equal(row, rows[i]);
      if (key !== 'landmarks') {
        assert.ok(row.raDeg == null && row.decDeg == null);
        continue;
      }
      assert.ok(row.anchor && row.positionSource);
      assert.equal(new URL(row.positionSource).protocol, 'https:');
      // Reproduce the sky_direction camera target. A unit sightline has no physical depth.
      const target = galToGalaxyUnits(...equToGal(row.raDeg, row.decDeg), GALAXY_RADIUS_LY);
      const sightline = target.map((x, j) => x - origin[j]);
      assert.ok(arcsec(fromICRS(row.raDeg, row.decDeg), sightline) < 0.00005);
      counts[row.positionKind]++;
    }
  }
  assert.deepEqual(counts, { object: 66, field: 34 });
});
