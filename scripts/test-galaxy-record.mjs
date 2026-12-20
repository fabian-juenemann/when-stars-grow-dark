// Run node --test scripts/test-galaxy-record.mjs for the offline checks.
// Run node scripts/test-galaxy-record.mjs --catalogues to verify the two
// exception lists against the HEASARC 2MRS catalogue in memory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';
import { decodeSurvey } from '../src/survey-catalogue.js';
import { matchShapes, readDesi } from '../src/survey-detail.js';
import { galaxyRecord, isGalaxyRecord, isSurveyTarget } from '../src/galaxy-record.js';

function asset(name) {
  const b = readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}
const { data: rgal, count } = decodeSurvey(asset('real-galaxies'), 'RGAL');
const shapes = matchShapes(asset('2mrs-shapes'), rgal);
const desi = readDesi(asset('desi-bright'));
const mag = new Uint8Array(asset('2mrs-ks'), 16);
const ks = new Uint8Array(3 * count).fill(255);
let k = 0;
for (let i = 0; i < count; i++) {
  if ((rgal[4 * i + 3] & 7) !== 1) continue;
  ks.set(mag.subarray(k, k + 3), 3 * i);
  k += 3;
}
assert.equal(k, mag.length);
const record = i => galaxyRecord('RGAL', i, rgal, shapes, ks);
const unit = 600 / 32767;
const deg = Math.PI / 180;
const c = 299792.458;
function near(a, b, tol) {
  if (!(Math.abs(a - b) <= tol)) assert.fail(a + ' differs from ' + b);
}

// Independent forward computation of the integral used in CLUSTERS.md.
function comoving(z) {
  let total = 0;
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const weight = i === 0 || i === n ? 1 : i % 2 ? 4 : 2;
    const a = 1 + z * i / n;
    total += weight / Math.sqrt(.315 * a * a * a + .685);
  }
  return (c / 67.4) * 3.26156378 * total * z / (3 * n);
}
function display(d) {
  return d < 54 ? 60 * (d / 54) ** .55 : 60 + 500 * Math.log(d / 54) / Math.log(46500 / 54);
}

test('all 97,319 RGAL rows are destinations and only galaxy rows pass the classification filter', () => {
  const counts = [0, 0, 0, 0, 0];
  let agn = 0, quasars = 0, adjusted = 0, maxResidual = 0;
  for (let i = 0; i < count; i++) {
    const kind = rgal[4 * i + 3] & 7;
    const active = kind === 1 && shapes[4 * i + 3] === 247;
    const expected = kind < 4 && !active;
    if (active) agn++;
    if (kind === 4) quasars++;
    assert.equal(isGalaxyRecord('RGAL', i, rgal, shapes), expected);
    assert.equal(isGalaxyRecord('RGAL', i, rgal), expected);
    assert.ok(isSurveyTarget('RGAL', i, rgal));
    const target = record(i);
    counts[kind]++;
    assert.equal(target.id, 'RGAL:' + i);
    assert.equal(target.seed, i + 1);
    assert.equal(target.kind, kind);
    assert.equal(target.x, rgal[i * 4] * unit);
    assert.equal(target.y, rgal[i * 4 + 1] * unit);
    assert.equal(target.z, rgal[i * 4 + 2] * unit);
    near(display(target.mapDistanceMly), Math.hypot(target.x, target.y, target.z), 1e-10);
    if (!expected) {
      const designation = active ? 'active' : 'quasar';
      const noExtras = galaxyRecord('RGAL', i, rgal);
      assert.equal(target.source, active ? '2MRS' : 'SDSS');
      assert.equal(target.morphology, active ? 'Quasar or active nucleus' : 'Quasar');
      assert.equal(target.type, active ? -9 : null);
      assert.equal(target.nucleus, designation);
      assert.equal(noExtras.nucleus, designation);
      assert.equal(noExtras.morphology, target.morphology);
      assert.equal(noExtras.id, target.id);
      assert.equal(noExtras.seed, target.seed);
      assert.equal(target.distanceKind, 'survey-map');
      assert.equal(target.mapDistanceMly, target.distanceMly);
      for (const key of ['family', 'early', 'redshift', 'radius', 'diameterLy', 'semiMajorArcsec',
        'axisRatio', 'paDeg', 'major', 'normal', 'thickness']) {
        assert.equal(target[key], null, target.id + ' ' + key);
        assert.equal(noExtras[key], null, target.id + ' ' + key);
      }
      assert.equal(noExtras.ksMag, null);
      assert.equal(noExtras.ksError, null);
      if (active) {
        near(target.ksMag * 1000, ks[i * 3] + 256 * ks[i * 3 + 1], 1e-8);
        near(target.ksError * 1000, ks[i * 3 + 2], 1e-8);
      } else {
        assert.equal(target.ksMag, null);
        assert.equal(target.ksError, null);
      }
      continue;
    }
    assert.equal(target.nucleus, null);
    if (target.distanceKind === 'virgo-adjusted') {
      adjusted++;
      assert.equal(kind, 1);
      near(54 + .28 * (target.distanceMly - 54), target.mapDistanceMly, 1e-10);
    } else assert.equal(target.distanceMly, target.mapDistanceMly);
    if (kind === 0 || kind === 3) {
      assert.equal(target.redshift, null);
      assert.equal(target.distanceKind, kind === 0 ? 'distance-modulus' : 'survey-map');
    } else {
      assert.ok(target.redshift > 0);
      maxResidual = Math.max(maxResidual, Math.abs(comoving(target.redshift) - target.distanceMly));
    }
    if (kind !== 1) {
      assert.equal(target.radius, null);
      assert.equal(target.diameterLy, null);
      assert.equal(target.type, null);
      assert.equal(target.family, null);
      assert.equal(target.major, null);
      assert.equal(target.ksMag, null);
    }
  }
  assert.deepEqual(counts, [871, 43448, 24000, 21000, 8000]);
  assert.deepEqual([agn, quasars, adjusted], [23, 8000, 188]);
  assert.ok(maxResidual < 1e-6);
  assert.equal(record(72700).distanceKind, 'comoving');
  assert.equal(record(72728).distanceKind, 'virgo-adjusted');
  near(record(72728).redshift * c, 1307, 1.3);
});

test('DESI positions stay distinct by row, even when two sky positions round to the same words', () => {
  const targets = desi.length / 3;
  assert.equal(targets, 300017);
  let min = Infinity, max = 0;
  for (let i = 0; i < targets; i++) {
    assert.ok(isSurveyTarget('DESI', i, desi));
    assert.ok(isGalaxyRecord('DESI', i, desi));
    const r = galaxyRecord('DESI', i, desi, shapes, ks);
    assert.equal(r.id, 'DESI:' + i);
    assert.equal(r.seed, 0x10000001 + i);
    assert.equal(r.kind, 5);
    assert.equal(r.nucleus, null);
    assert.equal(r.radius, null);
    assert.equal(r.type, null);
    assert.equal(r.normal, null);
    assert.equal(r.ksMag, null);
    assert.equal(r.distanceKind, 'comoving');
    min = Math.min(min, r.redshift);
    max = Math.max(max, r.redshift);
    if (!(i % 251)) {
      near(display(comoving(r.redshift)), Math.hypot(r.x, r.y, r.z), 1e-6);
      near(r.x, desi[3 * i] * unit, 1e-12);
    }
  }
  // The packed angles and radii have finite precision.
  near(min, .1, .0001);
  near(max, .4, .0001);
  const a = galaxyRecord('DESI', 262670, desi);
  const b = galaxyRecord('DESI', 279262, desi);
  assert.deepEqual([a.x, a.y, a.z], [b.x, b.y, b.z]);
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.seed, b.seed);
});

test('2MRS profiles recover axes, aperture photometry and proper isophotal sizes without invented fields', () => {
  const families = {};
  let angleMissing = 0, known = 0;
  for (let i = 0; i < count; i++) {
    if ((rgal[i * 4 + 3] & 7) !== 1) continue;
    const r = record(i);
    if (r.nucleus) continue;
    families[r.family] = (families[r.family] ?? 0) + 1;
    assert.equal(r.early, r.family === null ? null : ['elliptical', 'lenticular'].includes(r.family));
    near(r.ksMag * 1000, ks[i * 3] + 256 * ks[i * 3 + 1], 1e-8);
    near(r.ksError * 1000, ks[i * 3 + 2], 1e-8);
    const direction = new Vector3(r.x, r.y, r.z);
    const theta = r.semiMajorArcsec * deg / 3600;
    near(r.radius, direction.length() * theta, 1e-12);
    near(r.diameterLy, 2 * r.distanceMly * 1e6 * theta / (1 + r.redshift), 1e-7);
    if (r.paDeg === null || r.axisRatio === null) {
      angleMissing++;
      assert.equal(r.normal, null);
      assert.equal(r.major, null);
      assert.equal(r.thickness, null);
      continue;
    }
    known++;
    direction.normalize();
    const major = new Vector3().copy(r.major), normal = new Vector3().copy(r.normal);
    near(major.length(), 1, 1e-11);
    near(normal.length(), 1, 1e-11);
    near(major.dot(direction), 0, 1e-11);
    near(major.dot(normal), 0, 1e-11);
    const q0 = r.thickness;
    near(Math.sqrt(q0 * q0 + (1 - q0 * q0) * normal.dot(direction) ** 2), r.axisRatio, 1e-11);
    const compared = direction.clone().cross(normal);
    if (compared.lengthSq() > 1e-12) near(compared.normalize().dot(major), 1, 1e-10);
  }
  assert.deepEqual(families, { spiral: 13131, irregular: 115, elliptical: 4433, null: 18022, lenticular: 7724 });
  assert.deepEqual([angleMissing, known], [101, 43324]);
  assert.equal(record(72766).paDeg, null);
  assert.equal(record(72748).paDeg, 0);
  assert.equal(record(18299).axisRatio, null);
  assert.equal(record(72728).ksMag, 5.896);
  assert.equal(record(72728).ksError, .016);
});

test('position angles point east from north in the compressed survey frame', () => {
  // J2000 to Galactic pole and plane from the ICRS rotation in config.js.
  function sky(ra, dec) {
    const x = Math.cos(ra * deg) * Math.cos(dec * deg);
    const y = Math.sin(ra * deg) * Math.cos(dec * deg);
    const z = Math.sin(dec * deg);
    return new Vector3(
      .0548755604 * x + .8734370902 * y + .4838350155 * z,
      -.8676661490 * x - .1980763734 * y + .4559837762 * z,
      .4941094279 * x - .4448296300 * y + .7469822445 * z
    );
  }
  for (const [i, ra, dec, angle] of [
    [871, 25.40555, -89.33452, 85],
    [2583, 231.89603, -64.17095, 107],
    [71862, 196.36366, -49.4679, 43],
    [72728, 187.70593, 12.3911, -22],
    [72744, 186.26575, 12.88696, -37],
    [72748, 186.91875, 13.079, 0]
  ]) {
    const east = sky(ra + .001, dec).sub(sky(ra - .001, dec)).normalize();
    const north = sky(ra, dec + .001).sub(sky(ra, dec - .001)).normalize();
    const expected = north.multiplyScalar(Math.cos(angle * deg)).addScaledVector(east, Math.sin(angle * deg));
    const r = record(i);
    assert.ok(Math.abs(expected.dot(r.major)) > Math.cos(.36 * deg));
  }
});

test('missing metadata, reserved values and malformed requests cannot invent a galaxy or an axis', () => {
  const unknown = galaxyRecord('RGAL', 72728, rgal);
  assert.equal(unknown.ksMag, null);
  assert.equal(unknown.radius, null);
  assert.equal(unknown.normal, null);
  assert.equal(unknown.type, null);
  assert.equal(unknown.early, null);
  const photo = galaxyRecord('RGAL', 72728, rgal, shapes.subarray(4), ks);
  assert.equal(photo.ksMag, 5.896);
  assert.equal(photo.type, null);
  const partial = galaxyRecord('RGAL', 72728, rgal, shapes, ks.subarray(3));
  assert.equal(partial.ksMag, null);
  assert.equal(partial.type, -4);
  const row = Int16Array.of(1324, -750, 890, 1);
  const blank = Uint8Array.of(255, 255, 255, 127);
  const absent = galaxyRecord('RGAL', 0, row, blank, Uint8Array.of(255, 255, 255));
  assert.equal(absent.type, null);
  assert.equal(absent.diameterLy, null);
  assert.equal(absent.ksMag, null);
  assert.equal(absent.ksError, null);
  // A signed -1 has the same byte as an unsigned missing measurement.
  const s0 = galaxyRecord('RGAL', 0, row, Uint8Array.of(100, 145, 0, 255));
  assert.equal(s0.type, -1);
  assert.equal(s0.family, 'lenticular');
  assert.equal(s0.thickness, .25);
  for (const type of [15, 19, 98, 99, 127]) {
    const r = galaxyRecord('RGAL', 0, row, Uint8Array.of(100, 145, 0, type));
    assert.equal(r.family, null);
    assert.equal(r.early, null);
  }
  const active = ['RGAL', 0, row, Uint8Array.of(100, 145, 0, 247)];
  assert.ok(isSurveyTarget(...active));
  assert.equal(isGalaxyRecord(...active), false);
  assert.equal(galaxyRecord(...active).nucleus, 'active');
  assert.equal(galaxyRecord(...active).normal, null);
  const quasar = ['RGAL', 0, Int16Array.of(2000, -450, 710, 4), Uint8Array.of(100, 145, 0, 5)];
  assert.ok(isSurveyTarget(...quasar));
  assert.equal(isGalaxyRecord(...quasar), false);
  assert.equal(galaxyRecord(...quasar).nucleus, 'quasar');
  assert.equal(galaxyRecord(...quasar).family, null);
  for (const args of [
    ['RGAL', -1, rgal], ['RGAL', count, rgal], ['RGAL', 0, Int16Array.of(10, 20, 30, 132)],
    ['RGAL', .5, rgal], ['RGAL', '0', rgal], ['RGAL', 0, null], ['RGAL', 0, rgal.subarray(1)],
    ['RGAL', 0, Int16Array.of(1, 0, 1, 7)], ['RCLU', 0, row], ['DESI', 0, new Int16Array(3)],
    ['DESI', 0, Int16Array.of(32767, 1, 1)], ['DESI', desi.length / 3, desi], ['DESI', 0, new Float32Array(3)]
  ]) {
    assert.equal(isSurveyTarget(...args), false);
    assert.equal(isGalaxyRecord(...args), false);
    assert.equal(galaxyRecord(...args), null);
  }
});

if (process.argv.includes('--catalogues')) {
  test('the complete HEASARC subset recovers both RGAL exception lists without an angular heuristic', async () => {
    const url = 'https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_twomassrsc.tdat.gz';
    const response = await fetch(url, { signal: AbortSignal.timeout(120000), redirect: 'error' });
    assert.equal(response.status, 200);
    const catalogue = gunzipSync(await response.arrayBuffer(), { maxOutputLength: 32 * 1024 * 1024 }).toString();
    const rows = catalogue.split('<DATA>')[1].split('<END>')[0].trim().split(/\r?\n/);
    const keys = new Map();
    for (let i = 0; i < count; i++) {
      if ((rgal[4 * i + 3] & 7) === 1) keys.set(rgal.subarray(i * 4, i * 4 + 3).join(','), i);
    }
    assert.equal(keys.size, 43448);
    let virgo = 0, agn = 0;
    for (const line of rows) {
      const fields = line.split('|');
      const velocity = +fields[24];
      if (velocity < 400) continue;
      const l = +fields[3] * deg, b = +fields[4] * deg;
      const direction = [-Math.cos(l) * Math.cos(b), Math.sin(b), Math.sin(l) * Math.cos(b)];
      const key = d => direction.map(x => Math.round(x * display(d) / unit)).join(',');
      const d = comoving(velocity / c);
      const adjusted = !keys.has(key(d));
      const position = key(adjusted ? 54 + .28 * (d - 54) : d);
      const i = keys.get(position);
      assert.ok(i !== undefined && keys.delete(position));
      const active = /^-9/.test(fields[22]);
      assert.equal(isGalaxyRecord('RGAL', i, rgal), !active);
      const r = record(i);
      if (active) {
        agn++;
        assert.equal(r.nucleus, 'active');
        assert.equal(r.type, -9);
        assert.equal(r.redshift, null);
        assert.equal(r.diameterLy, null);
        near(r.ksMag, +fields[5], 1e-8);
        near(r.ksError, +fields[6], 1e-8);
        continue;
      }
      assert.equal(r.nucleus, null);
      if (adjusted) virgo++;
      assert.equal(r.distanceKind === 'virgo-adjusted', adjusted);
      near(r.ksMag, +fields[5], 1e-8);
      near(r.ksError, +fields[6], 1e-8);
      const diameter = 2e6 * d * 10 ** (+fields[18]) * deg / 3600 / (1 + velocity / c);
      assert.ok(Math.abs(r.diameterLy / diameter - 1) < .023);
    }
    assert.deepEqual([keys.size, virgo, agn], [0, 188, 23]);
  });
}
