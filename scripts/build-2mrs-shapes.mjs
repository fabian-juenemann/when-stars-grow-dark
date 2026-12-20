// See 2MRS-SHAPES.md. Only --write or --check-source contacts the two
// public archives. The source catalogues are parsed in memory.
// Add --ks to process only the HEASARC Ks magnitudes and uncertainties.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeSurvey } from '../src/survey-catalogue.js';

const flags = process.argv.slice(2);
const photometry = flags.includes('--ks');
const modes = flags.filter(option => option !== '--ks');
const mode = modes[0] ?? '--check';
assert.ok(modes.length <= 1 && ['--write', '--check', '--check-source'].includes(mode), 'Unknown 2MRS build option');
const file = photometry ? '2mrs-ks.bin' : '2mrs-shapes.bin';
const magic = photometry ? 'M2KS' : 'M2SH';
const output = new URL('../assets/cosmos/' + file, import.meta.url);
const input = readFileSync(new URL('../assets/cosmos/real-galaxies.bin', import.meta.url));
const survey = decodeSurvey(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength), 'RGAL');
const count = 43448;
const stride = photometry ? 3 : 4;
const length = 16 + stride * count;
const step = 600 / 32767;
const rad = Math.PI / 180;
const c = 299792.458;
const tdatURL = 'https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_twomassrsc.tdat.gz';
const tapURL = new URL('https://irsa.ipac.caltech.edu/TAP/sync');
tapURL.search = new URLSearchParams({
  REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', MAXREC: '250000',
  QUERY: 'SELECT designation,sup_phi,sup_ba,r_k20fe,k_m_k20fe FROM fp_xsc WHERE k_m_k20fe < 12.5'
});

// RGAL is interleaved by source. Hash its actual bytes, including the
// flag and brightness bytes, and never rely on either archive's row order.
const indices = new Map();
let fnv = 2166136261;
for (let i = 0; i < survey.count; i++) {
  const offset = i * 4;
  if ((survey.data[offset + 3] & 7) !== 1) continue;
  const key = survey.data.subarray(offset, offset + 3).join(',');
  assert.ok(!indices.has(key), 'Duplicate packed 2MRS position');
  indices.set(key, indices.size);
  const start = 16 + i * 8;
  for (let j = start; j < start + 8; j++) fnv = Math.imul(fnv ^ input[j], 16777619) >>> 0;
}
assert.equal(indices.size, count);
assert.equal(fnv, 0x33078326, 'The RGAL subset has changed');

function direction(l, b) {
  return [-Math.cos(l * rad) * Math.cos(b * rad), Math.sin(b * rad), Math.sin(l * rad) * Math.cos(b * rad)];
}
const virgo = direction(283.80736873, 74.43686811);

function distance(z) {
  const n = 128;
  const f = q => 1 / Math.sqrt(.315 * (1 + q) ** 3 + .685);
  let sum = f(0) + f(z);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(i * z / n);
  return sum * z / (3 * n) * (c / 67.4) * 3.26156378;
}
function packed(v, d) {
  const r = d < 54 ? 60 * (d / 54) ** .55 : 60 + 500 * Math.log(d / 54) / Math.log(46500 / 54);
  return v.map(x => Math.round(x * r / step)).join(',');
}

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(180000), redirect: 'error' });
  assert.ok(response.ok, 'Catalogue request failed with HTTP ' + response.status);
  return response;
}

// HEASARC columns Ks_Mag_0 and Ks_Mag_0_Error carry up to three
// decimal places. Reject missing values or precision loss at source.
function millimagnitudes(text, upper) {
  assert.match(text, /^\d+(?:\.\d{1,3})?$/);
  const [whole, fraction = ''] = text.split('.');
  const value = Number(whole) * 1000 + Number(fraction.padEnd(3, '0'));
  assert.ok(value > 0 && value <= upper);
  return value;
}

async function matchSurvey() {
  const response = await get(tdatURL);
  const text = gunzipSync(await response.arrayBuffer(), { maxOutputLength: 32 * 1024 * 1024 }).toString();
  assert.ok(text.includes('table_name = heasarc_twomassrsc'));
  const lines = text.split('<DATA>')[1].split('<END>')[0].trim().split(/\r?\n/);
  assert.equal(lines.length, 44599);
  const rows = new Map(), used = new Set();
  let damped = 0;
  for (const line of lines) {
    const a = line.split('|');
    const velocity = +a[24];
    if (velocity < 400) continue;
    const name = a[0].slice(7);
    assert.match(a[0], /^2MASS J\d{8}[+-]\d{7}$/);
    const v = direction(+a[3], +a[4]), d = distance(velocity / c);
    let index = indices.get(packed(v, d));
    if (index === undefined) {
      // The same bounded Virgo correction as in test-clusters.mjs.
      const cosAngle = v.reduce((sum, x, i) => sum + x * virgo[i], 0);
      assert.ok(velocity < 2000 && cosAngle > Math.cos(10 * rad), name);
      index = indices.get(packed(v, 54 + .28 * (d - 54)));
      damped++;
    }
    assert.ok(index !== undefined && !used.has(index) && !rows.has(name), name);
    used.add(index);
    if (photometry) {
      rows.set(name, { index, ks: millimagnitudes(a[5], 65535), sigma: millimagnitudes(a[6], 255) });
      continue;
    }
    const logAxis = a[18] === '' ? null : Number(a[18]);
    const q = a[20] === '' ? null : Number(a[20]);
    const t = a[22].match(/^-?\d{1,2}/);
    assert.ok(logAxis === null || (logAxis >= 0 && Math.round(64 * logAxis) < 255), name);
    assert.ok(q === null || (q > 0 && q <= 1), name);
    rows.set(name, { index, logAxis, q, type: t ? +t[0] : 127, pa: null, matched: false });
  }
  assert.equal(rows.size, count);
  assert.equal(damped, 188);
  return rows;
}

async function angles(rows) {
  const text = await (await get(tapURL)).text();
  const lines = text.trim().split(/\r?\n/);
  assert.equal(lines.shift(), 'designation,sup_phi,sup_ba,r_k20fe,k_m_k20fe');
  assert.equal(lines.length, 131706, 'Unexpected or truncated XSC result');
  let matches = 0;
  for (const line of lines) {
    const [designation, angle, axisRatio, radius] = line.split(',');
    const row = rows.get(designation);
    if (!row) continue;
    assert.ok(!row.matched, designation);
    row.matched = true;
    matches++;
    // Two independent catalogue fields must agree at the precision
    // published by 2MRS. Never guess a position angle from a neighbour.
    assert.equal(row.q, axisRatio === '' ? null : +axisRatio, designation);
    assert.ok(row.logAxis !== null && Math.abs(Math.log10(+radius) - row.logAxis) <= .00051, designation);
    if (angle === '') continue;
    assert.ok(Number.isInteger(+angle) && Math.abs(+angle) <= 180, designation);
    row.pa = (+angle + 180) % 180;
  }
  assert.equal(matches, 43347);
}

async function build() {
  const rows = await matchSurvey();
  if (!photometry) await angles(rows);
  const bytes = Buffer.alloc(length);
  bytes.write(magic, 0, 'ascii');
  bytes.writeUInt32LE(1, 4);
  bytes.writeUInt32LE(count, 8);
  bytes.writeUInt32LE(fnv, 12);
  for (const row of rows.values()) {
    const offset = 16 + stride * row.index;
    if (photometry) {
      bytes.writeUInt16LE(row.ks, offset);
      bytes[offset + 2] = row.sigma;
      continue;
    }
    const { logAxis, q, type, pa } = row;
    bytes[offset] = logAxis === null ? 255 : Math.round(logAxis * 64);
    bytes[offset + 1] = q === null ? 255 : Math.round(q * 254);
    bytes[offset + 2] = pa === null ? 255 : Math.round(pa * 254 / 180);
    bytes.writeInt8(type, offset + 3);
  }
  return bytes;
}

function verify(bytes) {
  assert.equal(bytes.length, length);
  assert.equal(bytes.toString('ascii', 0, 4), magic);
  assert.equal(bytes.readUInt32LE(4), 1);
  assert.equal(bytes.readUInt32LE(8), count);
  assert.equal(bytes.readUInt32LE(12), fnv);
  if (photometry) {
    const ks = new Uint16Array(count), sigma = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const offset = 16 + stride * i;
      ks[i] = bytes.readUInt16LE(offset);
      sigma[i] = bytes[offset + 2];
    }
    ks.sort();
    sigma.sort();
    assert.deepEqual([ks[0], ks[count / 2], ks.at(-1)], [3948, 11228, 11754]);
    assert.deepEqual([sigma[0], sigma[count / 2], sigma.at(-1)], [4, 56, 207]);
    console.log(count + ' 2MRS Ks magnitudes with errors, ' + bytes.length + ' bytes, RGAL 0x' + fnv.toString(16));
    return;
  }
  const missing = [0, 0, 0, 0];
  const types = new Set([-9, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 19, 20, 98, 99]);
  for (let p = 16; p < bytes.length; p += 4) {
    for (let k = 0; k < 4; k++) if (bytes[p + k] === (k === 3 ? 127 : 255)) missing[k]++;
    assert.ok(bytes[p] >= 48 && bytes[p] <= 168);
    assert.ok(bytes[p + 1] >= 25);
    assert.ok(types.has(bytes.readInt8(p + 3)));
  }
  assert.deepEqual(missing, [0, 1, 102, 0]);
  console.log(count + ' 2MRS shapes, ' + bytes.length + ' bytes, 43,346 position angles, RGAL 0x' + fnv.toString(16));
}

if (mode === '--check') verify(readFileSync(output));
else {
  const bytes = await build();
  verify(bytes);
  if (mode === '--write') writeFileSync(output, bytes);
  else assert.ok(bytes.equals(readFileSync(output)), 'Archive values differ from ' + file);
}
