import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { CLUSTER_POSITIONS as targets } from '../src/cluster-positions.js';
import { decodeSurvey } from '../src/survey-catalogue.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { skyReading } from '../src/sky-reading.js';

// The site configuration reads its optional browser asset paths at import.
const previous = globalThis.window;
globalThis.window ??= {};
const { equToGal, galToGalaxyUnits } = await import('../src/config.js');
if (previous === undefined) delete globalThis.window;
else globalThis.window = previous;

const speed = 299792.458;
const hubble = 67.4;
const lyPerPc = 3.26156378;
const step = 600 / 32767;
const rad = Math.PI / 180;
const fingerprint = '0bf93233fae920f037464af2e96226c71a88239cea1036ddf039a913ab93203f';

// Public MCXC-I designations, zero-based RCLU rows, Galactic degrees and redshift.
const anchors = {
  VIRGO:      ['J1230.7+1220',  925, 283.80736873,  74.43686811, .0036],
  FORNAX:     ['J0338.4-3526',  272, 236.71249398, -53.63971156, .0051],
  CENTAURUS:  ['J1248.7-4118',  198, 302.39892780,  21.56123928, .0114],
  HYDRA:      ['J1036.6-2731',  379, 269.59633504,  26.48814536, .0126],
  NORMA:      ['J1614.3-6052',   44, 325.25545702,  -7.12804935, .0157],
  PERSEUS:    ['J0319.7+4130', 1378, 150.57247177, -13.26173559, .0179],
  LEO:        ['J1144.6+1945', 1031, 235.08410578,  73.01502702, .0214],
  COMA:       ['J1259.7+2756', 1166,  57.22739512,  87.99348662, .0231],
  HERCULES:   ['J1604.5+1743',  999,  31.47793686,  44.65865557, .0370],
  SHAPLEY:    ['J1327.9-3130',  319, 311.98704035,  30.72630595, .0480],
  HOROLOGIUM: ['J0431.4-6126',   42, 272.12722515, -40.13461457, .0589],
  SLOAN:      ['J1330.8-0152',  714, 322.60675688,  59.48574233, .0852],
  CORONA_BOR: ['J1522.4+2742', 1162,  42.83673098,  56.61797036, .0723],
  BULLET:     ['J0658.5-5556',   74, 266.02520575, -21.24751058, .2965],
  PANDORA:    ['J0014.3-3023',  333,   8.93653044, -81.24031959, .3066],
  MACS0717:   ['J0717.5+3745', 1315, 180.24447152,  21.04768978, .5460]
};

function readSurvey(file, magic) {
  const b = readFileSync(new URL('../assets/cosmos/real-' + file + '.bin', import.meta.url));
  const { count, stride, data } = decodeSurvey(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), magic);
  return Array.from({ length: count }, (_, i) => data.subarray(i * stride, (i + 1) * stride));
}
const clusters = readSurvey('clusters', 'RCLU');
const galaxies = readSurvey('galaxies', 'RGAL');
const key = row => [row[0], row[1], row[2]].join(',');
const words = row => [row[0], row[1], row[2]];
const digest = keys => createHash('sha256').update([...keys].sort().join('\n')).digest('hex');
const xyz = ({ x, y, z }) => [x, y, z];
const radius = d => d < 54 ? 60 * (d / 54) ** .55 : 60 + 500 * Math.log(d / 54) / Math.log(46500 / 54);
function direction(l, b) {
  const c = Math.cos(b * rad);
  return [-c * Math.cos(l * rad), Math.sin(b * rad), c * Math.sin(l * rad)];
}
function angle(a, b) {
  const la = Math.hypot(...a), lb = Math.hypot(...b);
  return 2 * Math.asin(Math.hypot(...a.map((v, i) => v / la - b[i] / lb)) / 2) / rad;
}
function comoving(z) {
  // Simpson integration of the flat matter and cosmological constant model.
  const f = u => 1 / Math.sqrt(.315 * (1 + u) ** 3 + .685);
  const n = 128;
  let sum = f(0) + f(z);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(i * z / n);
  return z * sum / (3 * n) * speed / hubble * lyPerPc;
}
const packed = (d, mly) => d.map(v => Math.round(v * radius(mly) / step));
function closeTo(id, p) {
  xyz(targets[id]).forEach((v, i) => assert(Math.abs(v - p[i]) < 1e-7, id + ' component ' + i));
}

test('All 19 landmarks have finite, distinct positions and captions', () => {
  const ids = [...Object.keys(anchors), 'LOCAL_GRP', 'LANIAKEA', 'BOOTES_VOID'];
  assert.deepEqual(Object.keys(targets).sort(), ids.sort());
  for (const id of ids) {
    assert(xyz(targets[id]).every(Number.isFinite), id);
    assert(targets[id].sub.trim(), id);
  }
  assert.equal(new Set(ids.map(id => key(xyz(targets[id])))).size, 19);
});

test('The full RCLU position set matches the fingerprint projected from MCXC-I', () => {
  assert.equal(clusters.length, 1743);
  assert.equal(digest(clusters.map(key)), fingerprint);
  assert.equal(new Set(clusters.map(key)).size, clusters.length);
  for (const [id, [, index, l, b, z]] of Object.entries(anchors)) {
    const row = words(clusters[index]);
    assert.deepEqual(row, packed(direction(l, b), comoving(z)), id);
    closeTo(id, row.map(v => v * step));
  }
});

test('Short cards identify the marked distance and redshift on each scale', () => {
  for (const [id, target] of Object.entries(targets)) {
    const key = 'CL_' + id;
    const card = SOLAR_INFO[key];
    if (id !== 'LOCAL_GRP') assert.equal(card.stats[0].v, target.sub.split(' · ')[0], id);
    if (anchors[id]) {
      const z = card.stats.find(s => s.k === 'Redshift');
      assert.equal(Number(z.v), anchors[id][4], id);
      if (id !== 'SLOAN') assert.ok(skyReading(key).sections.some(s => s.heading.includes('M500')), id);
    }
  }
  assert.equal(SOLAR_INFO.CL_SLOAN.stats[1].v, '~1.47 Gly');
});

test('M31 midpoint, Great Attractor model and historical Bootes sphere use their own reference points', () => {
  const m31 = equToGal(15 * (42 / 60 + 44.3 / 3600), 41 + 16 / 60 + 9 / 3600);
  closeTo('LOCAL_GRP', galToGalaxyUnits(...m31, 2540000).map(v => v / 2));
  closeTo('LANIAKEA', direction(307, 9).map(v => v * radius(4350 / hubble * lyPerPc)));
  closeTo('BOOTES_VOID', direction(79.0083, 59.745).map(v => v * radius(comoving(15500 / speed))));
  // SIMBAD also gives a J2000 sightline, rounded to the nearest arcsecond in declination.
  const bootes = equToGal(15 * (14 + 51 / 60 + 47 / 3600), 45 + 47 / 60 + 44 / 3600);
  assert(angle(direction(...bootes), xyz(targets.BOOTES_VOID)) * 3600 < 1);
  const m87 = equToGal(15 * (12 + 30 / 60 + 49.42 / 3600), 12 + 23 / 60 + 28.04 / 3600);
  const [, , l, b] = anchors.VIRGO;
  assert(Math.abs(angle(direction(...m87), direction(l, b)) * 60 - 3.292) < .001);
});

test('RGAL counts rows by survey and preserves overlapping positions', () => {
  const counts = [0, 0, 0, 0, 0];
  const unique = new Set();
  for (const row of galaxies) {
    counts[row[3] & 7]++;
    unique.add(key(row));
  }
  assert.deepEqual(counts, [871, 43448, 24000, 21000, 8000]);
  assert.equal(unique.size, 95496);
  // PGC 2557 in Cosmicflows-4 is on the survey scale, independent of local M31.
  assert.deepEqual(words(galaxies[13]), packed(direction(121.1744, -21.5731), lyPerPc * 10 ** ((24.366 - 25) / 5)));
});

// Network checks are opt-in. Only fixed public GET requests are made.
// The original tables stay in memory and never enter the application bundle.
async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000), redirect: 'error' });
  assert(response.ok, 'Catalogue request failed with HTTP ' + response.status);
  return response;
}
async function heasarc(table, count) {
  const response = await get('https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_' + table + '.tdat.gz');
  const text = gunzipSync(await response.arrayBuffer(), { maxOutputLength: 32 * 1024 * 1024 }).toString();
  assert(text.includes('table_name = heasarc_' + table));
  const rows = text.split('<DATA>')[1].split('<END>')[0].trim().split(/\r?\n/);
  assert.equal(rows.length, count, table);
  return rows;
}
function report(t, name, errors) {
  errors.sort((a, b) => a - b);
  const p = q => errors[Math.floor(q * (errors.length - 1))].toFixed(7);
  t.diagnostic(name + ' rows ' + errors.length + ', angular error in degrees, median ' + p(.5) + ', p95 ' + p(.95) + ', maximum ' + p(1));
}

if (process.argv.includes('--mcxc') || process.argv.includes('--catalogues')) {
  test('Reproject all 1,743 NASA HEASARC MCXC-I records independently of row order', async t => {
    const catalogue = await heasarc('mcxc', 1743);
    const byPosition = new Map(clusters.map((row, i) => [key(row), i]));
    const names = new Map();
    const masses = new Map();
    const errors = [];
    let moved = 0, massive = 0, maxRadial = 0;
    for (const [i, line] of catalogue.entries()) {
      const a = line.split('|');
      const name = a[0].slice(5);
      const d = direction(+a[5], +a[6]);
      assert(angle(d, direction(...equToGal(+a[3], +a[4]))) < .000003, name);
      const mly = comoving(+a[7]);
      const k = key(packed(d, mly));
      const index = byPosition.get(k);
      assert.notEqual(index, undefined, name);
      byPosition.delete(k);
      if (i !== index) moved++;
      const row = clusters[index];
      names.set(name, [index, +a[5], +a[6], +a[7]]);
      masses.set(name, Number(a[12]));
      const error = angle(words(row), d);
      errors.push(error);
      const actual = Math.hypot(...words(row)) * step;
      maxRadial = Math.max(maxRadial, Math.abs(actual - radius(mly)));
      assert.equal(row[5] >>> 8, Number(+a[12] > 4e14), name);
      massive += row[5] >>> 8;
    }
    assert.equal(byPosition.size, 0);
    assert.equal(names.size, 1743);
    assert.equal(massive, 264);
    assert(maxRadial < .014 && Math.max(...errors) < .013);
    for (const [id, [name, ...ref]] of Object.entries(anchors)) {
      assert.deepEqual(names.get(name), ref, name);
      if (id === 'SLOAN') continue;
      const mass = masses.get(name);
      const expected = mass >= 1e15 ? (mass / 1e15).toFixed(2) + ' quadrillion'
        : Math.round(mass / 1e12) + ' trillion';
      assert.equal(SOLAR_INFO['CL_' + id].stats[2].v, '~' + expected, name);
    }
    report(t, 'MCXC-I', errors);
    t.diagnostic('Different row indices ' + moved + ', maximum radial residual ' + maxRadial.toFixed(7));
  });
}

if (process.argv.includes('--catalogues')) {
  test('Check individual Cosmicflows-4 distances against Tully et al. table 2', async t => {
    const response = await get('https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=J/ApJ/944/94/table2&-out=PGC,GLON,GLAT,DM&DM=%3C33&-out.max=12000');
    const catalogue = (await response.text()).split(/\r?\n/).filter(s => /^\s*\d+\t/.test(s));
    const remaining = new Set(galaxies.filter(a => (a[3] & 7) === 0).map(key));
    const errors = [];
    for (const line of catalogue) {
      const [, l, b, modulus] = line.split('\t').map(Number);
      const d = direction(l, b);
      const row = packed(d, lyPerPc * 10 ** ((modulus - 25) / 5));
      if (remaining.delete(key(row))) errors.push(angle(row, d));
    }
    assert.equal(remaining.size, 0);
    assert.equal(errors.length, 871);
    report(t, 'Cosmicflows-4', errors);
  });

  test('Match 2MRS velocities and identify the compressed Virgo region', async t => {
    const catalogue = await heasarc('twomassrsc', 44599);
    const remaining = new Map(galaxies.filter(a => (a[3] & 7) === 1).map(a => [key(a), a]));
    const virgo = direction(anchors.VIRGO[2], anchors.VIRGO[3]);
    const errors = [];
    let damped = 0, active = 0;
    for (const line of catalogue) {
      const a = line.split('|');
      const v = +a[24];
      if (v < 400) continue;
      const d = direction(+a[3], +a[4]);
      const distance = comoving(v / speed);
      let k = key(packed(d, distance));
      if (!remaining.has(k)) {
        assert(v < 2000 && angle(d, virgo) < 10, a[0]);
        k = key(packed(d, 54 + .28 * (distance - 54)));
        damped++;
      }
      const row = remaining.get(k);
      assert(row, a[0]);
      remaining.delete(k);
      assert.equal(Boolean(row[3] & 128), a[22].startsWith('-') || a[22] === '0');
      if (a[22] === '-9') active++;
      errors.push(angle(words(row), d));
    }
    assert.equal(remaining.size, 0);
    assert.equal(errors.length, 43448);
    assert.equal(damped, 188);
    assert.equal(active, 23);
    report(t, '2MRS', errors);
  });

  test('Match all 24,000 sampled 6dFGS positions from the Final Release', async t => {
    const catalogue = await heasarc('sixdfgs', 124647);
    const remaining = new Map(galaxies.filter(a => (a[3] & 7) === 2).map(a => [key(a), a]));
    const errors = [];
    let roundedDifferently = 0;
    for (const line of catalogue) {
      const a = line.split('|');
      const v = +a[12];
      if (v < 6500 || v > 90000) continue;
      const d = direction(+a[3], +a[4]);
      const r = radius(comoving(v / speed));
      const p = d.map(x => x * r / step);
      const q = p.map(Math.round);
      // One component lands within 0.00004 of a half-integer boundary.
      if (!remaining.has(key(q)) && a[0] === '6dFGS gJ194835.5-363100') {
        q[0]--;
        assert(Math.abs(q[0] - p[0]) < .50004);
        roundedDifferently++;
      }
      const row = remaining.get(key(q));
      if (!row) continue;
      remaining.delete(key(q));
      errors.push(angle(words(row), d));
    }
    assert.equal(remaining.size, 0);
    assert.equal(errors.length, 24000);
    assert.equal(roundedDifferently, 1);
    report(t, '6dFGS', errors);
  });
}
