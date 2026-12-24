// Run node --test scripts/test-desi-colour.mjs offline. DESI.md describes the source, the correction and its error.
// With DESI_COLOUR_DATA set to a folder with the source files, the full reproduction and the redshift bins run as well.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BRIGHTNESS, COUNT, FILE_BYTES, HEADER, NEUTRAL, TONES, checksum, desiToneUniforms, readDesiColour, showTones, toneOf } from '../src/desi-colour.js';
import { bandFlux, displayColour, filterCurve, luminance, restColour, spectrumXYZ, steps } from './desi-colour-maths.mjs';
import { REDDEST, STEP, blueness, encode, levelOf, measure, openAtlas, openGalaxies, position } from './pack-desi-colour.mjs';

const asset = name => readFileSync(new URL(`../assets/cosmos/${name}.bin`, import.meta.url));
const file = asset('desi-colour'), bright = asset('desi-bright');
const bytes = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const near = (a, b, by, note) => assert.ok(Math.abs(a - b) <= by, `${note ?? ''} ${a} against ${b}`);
const middle = v => v.sort((a, b) => a - b)[v.length >> 1];
const { levels, tones } = readDesiColour(bytes(file));
const wave = Array.from({ length: 4601 }, (_, i) => 300 + 0.1 * i);
const BINS = [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4];

test('One level per galaxy of the pinned position file', () => {
  const sha = b => createHash('sha256').update(b).digest('hex');
  assert.equal(sha(bright), 'a02c529bd666c1f63c1884f8e808628f57f0eb14fc880611a41994a9026fc579');
  assert.equal(sha(file), '3a21e14240945a017b4bf5527fb7a1224e2f529873e936731bcdbcb99af26e14');
  assert.equal(file.length, FILE_BYTES);
  assert.equal(levels.length, COUNT);
  assert.equal(bright.readUInt32LE(8), COUNT);
  assert.equal(levels.byteLength, levels.buffer.byteLength, 'The download itself is released');
});

// Right ascension, declination and redshift from the catalogue, and the level, for twelve rows across the file.
// Rows 238 and 52904 are the reddest and the bluest galaxy. Rows 262670 and 279262 share one rounded position.
test('Catalogue rows stand at the same place in both files', () => {
  for (const [row, ra, dec, z, level] of [
    [0, 172.1555016117343, 35.900531336839514, 0.2031978010496384, 73],
    [1, 340.2758665588495, -6.2543307495221825, 0.27274013563212857, 27],
    [2, 176.60020925529074, 4.5042585660017425, 0.3376263514035093, 72],
    [238, 59.31301792463903, -14.626289215932552, 0.27519560652716074, 0],
    [37506, 186.65074195108892, 35.78740942442059, 0.33932463838683385, 48],
    [52904, 161.21847837066636, 49.43876775081277, 0.23015366848929322, 253],
    [120800, 167.0877350350473, 10.126509913682602, 0.379243639292155, 49],
    [150008, 334.66471777737485, 30.264440540391487, 0.19405023874920835, 48],
    [199999, 343.77745515175866, 19.947179293069286, 0.2701995665746534, 51],
    [262670, 351.8267146717639, 7.361007438641532, 0.3250102950990378, 61],
    [279262, 351.826951389065, 7.3607087099976765, 0.3249879114695013, 35],
    [300016, 175.20929567827181, 67.04584850411321, 0.3635871546522117, 39]
  ]) {
    assert.deepEqual(position(ra, dec, z), [0, 1, 2].map(k => bright.readInt16LE(16 + 6 * row + 2 * k)), 'row ' + row);
    assert.equal(levels[row], level, 'row ' + row);
  }
});

test('The levels follow the measured sequence and are not stretched', () => {
  const sorted = levels.slice().sort(), at = p => sorted[Math.floor(p * (COUNT - 1))];
  assert.deepEqual([0, 0.05, 0.5, 0.95, 1].map(at), [0, 36, 55, 102, 253]);
  // Level 0 holds the galaxies at or beyond the reddest measured spectrum. Nothing is cut off at the blue end.
  assert.ok(sorted.lastIndexOf(0) + 1 < 250 && sorted.lastIndexOf(255) === -1);
});

test('The table runs from red to blue at constant luminance', () => {
  for (let k = 0; k < TONES; k++) {
    const rgb = tones.subarray(3 * k, 3 * k + 3), last = tones.subarray(3 * k - 3, 3 * k);
    near(luminance(rgb), 1, 1e-6);
    near(blueness(rgb), REDDEST + 15 * STEP * k, 1e-6);
    if (k) assert.ok(rgb[0] < last[0] && rgb[2] > last[2] && rgb[1] / rgb[0] > last[1] / last[0], 'tone ' + k);
    // Galaxies are pale. Two channels never differ by more than a factor of 2.2.
    assert.ok(Math.max(...rgb) / Math.min(...rgb) < 2.2);
  }
  for (let level = 0; level < 256; level++) {
    near(luminance(toneOf(tones, level)), 1, 1e-6);
    near(levelOf(toneOf(tones, level)), level, 1);
  }
});

test('The points keep the luminance of their neutral light', () => {
  const uniforms = desiToneUniforms();
  assert.equal(uniforms.uMeasured.value, 0);
  assert.equal(uniforms.uTones.value.length, TONES * 3);
  showTones(uniforms, tones);
  assert.equal(uniforms.uMeasured.value, 1);
  near(BRIGHTNESS, luminance(NEUTRAL), 0);
  for (let k = 0; k < TONES; k++) near(luminance(uniforms.uTones.value.subarray(3 * k, 3 * k + 3)), luminance(NEUTRAL), 1e-6);
});

test('Known light gets its known colour', () => {
  // Equal energy at every wavelength lies at x = y = 1/3.
  const flat = spectrumXYZ(wave, wave.map(() => 1));
  flat.forEach(v => near(v / flat.reduce((a, b) => a + b), 1 / 3, 0.002, 'equal energy'));
  // Black bodies: x, y from the CIE 1931 table of the 2 degree observer (doi 10.25039/CIE.DS.xvudnb9b).
  for (const [kelvin, x, y] of [[3000, 0.4369, 0.4041], [5000, 0.3451, 0.3516], [10000, 0.2807, 0.2884]]) {
    const xyz = spectrumXYZ(wave, wave.map(l => (560 / l) ** 5 / Math.expm1(1.438777e7 / (l * kelvin)))), sum = xyz[0] + xyz[1] + xyz[2];
    near(xyz[0] / sum, x, 0.003, kelvin + ' K x');
    near(xyz[1] / sum, y, 0.003, kelvin + ' K y');
  }
  // The white of the display is neutral.
  displayColour([0.9505, 1, 1.089]).forEach(v => near(v, 1, 0.002, 'white'));
});

test('Filters measure AB colours of a shifted spectrum', () => {
  const box = (a, b) => filterCurve([[a, 1], [b, 1]]), blue = box(450, 500), red = box(600, 650);
  // Constant flux per unit frequency has colour 0 at every redshift. Per unit wavelength that is one over wavelength squared.
  const level = wave.map(l => 1 / l ** 2), width = steps(wave);
  for (const z of [0, 0.1, 0.4]) near(2.5 * Math.log10(bandFlux(wave, level, width, red, z) / bandFlux(wave, level, width, blue, z)), 0, 0.003, 'z ' + z);
  // A step at 500 nm at rest leaves the blue band and enters the red one at redshift 0.3.
  const rising = wave.map(l => l < 500 ? 0.1 : 1);
  assert.ok(bandFlux(wave, rising, width, red, 0.3) < bandFlux(wave, rising, width, red, 0) / 5);
});

test('The fit returns its own spectra, follows a plane exactly and does not extrapolate', () => {
  const templates = [], colours = [];
  for (let gr = 0.4; gr < 1.61; gr += 0.05) for (let rz = 0.2; rz < 0.91; rz += 0.1) { templates.push(gr, rz); colours.push([0.8 + 0.2 * gr - 0.1 * rz, 1.2 - 0.4 * gr + 0.1 * rz]); }
  for (const [gr, rz] of [[0.9, 0.5], [1.23, 0.61], [0.77, 0.38]]) {
    const { xyz, wide } = restColour(templates, colours, gr, rz);
    near(xyz[0], 0.8 + 0.2 * gr - 0.1 * rz, 1e-4);
    near(xyz[2], 1.2 - 0.4 * gr + 0.1 * rz, 1e-4);
    assert.deepEqual([xyz[1], wide], [1, 1]);
  }
  const far = restColour(templates, colours, 5, -3).xyz;
  assert.ok(far.every(Number.isFinite) && far[0] <= 1.12 && far[2] >= 0.57);
});

test('A missing, foreign or damaged file is refused', () => {
  const page = new TextEncoder().encode('<!doctype html>').buffer;
  for (const bad of [null, undefined, new ArrayBuffer(0), page, bytes(bright), bytes(file.subarray(0, -1)), new ArrayBuffer(FILE_BYTES)]) assert.throws(() => readDesiColour(bad), /DESI colours/);
  for (const at of [0, 4, 8, 12, HEADER, HEADER + 100, HEADER + TONES * 12, 150000, FILE_BYTES - 1]) {
    const broken = bytes(file);
    new Uint8Array(broken)[at] ^= 1;
    assert.throws(() => readDesiColour(broken), /Damaged DESI colours/, 'byte ' + at);
  }
  assert.equal(checksum(new Uint8Array(0)), 0x811c9dc5);
});

test('The colour hardly changes with distance', t => {
  const radius = z => Math.hypot(...position(0, 0, z)), edges = BINS.map(radius), bins = edges.slice(1).map(() => []);
  for (let i = 0; i < COUNT; i++) {
    const r = Math.hypot(bright.readInt16LE(16 + 6 * i), bright.readInt16LE(18 + 6 * i), bright.readInt16LE(20 + 6 * i));
    bins[Math.max(0, edges.findLastIndex((e, k) => k < bins.length && r >= e))].push(levels[i]);
  }
  const mid = bins.map(middle);
  mid.forEach((m, k) => t.diagnostic(`z ${BINS[k]} to ${BINS[k + 1]}: ${bins[k].length} galaxies, median level ${m}, ln(B/R) ${(REDDEST + STEP * m).toFixed(3)}`));
  // Seven levels are four per cent in blue over red. The whole sample spans 253 levels.
  assert.ok(Math.max(...mid) - Math.min(...mid) <= 8, mid.join(' '));
});

const data = process.env.DESI_COLOUR_DATA;
test('The sources reproduce the file, and the correction removes the reddening with redshift', { skip: data ? false : 'DESI_COLOUR_DATA is not set' }, async t => {
  const { rows, moved } = await openGalaxies(data, bright);
  assert.equal(moved, 0);
  const atlas = await openAtlas(data), found = measure(rows, atlas);
  assert.equal(atlas.spectra.length, 129);
  assert.ok(encode(found).equals(file));
  const seen = [], rest = [];
  for (let k = 0; k < BINS.length - 1; k++) {
    const some = rows.map((_, i) => i).filter(i => rows[i].redshift >= BINS[k] && rows[i].redshift < BINS[k + 1]);
    seen.push(middle(some.map(i => 2.5 * Math.log10(rows[i].flux[1] / rows[i].flux[0]))));
    rest.push(middle(some.map(i => blueness(found[i].rgb))));
    t.diagnostic(`z ${BINS[k]} to ${BINS[k + 1]}: ${some.length} galaxies, observed g-r ${seen[k].toFixed(3)}, rest frame ln(B/R) ${rest[k].toFixed(3)}`);
  }
  assert.ok(seen.at(-1) - seen[0] > 0.6);
  assert.ok(Math.max(...rest) - Math.min(...rest) < 0.04);
});
