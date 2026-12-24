#!/usr/bin/env node
// Reproduce the measured colours of the DESI galaxies, assets/cosmos/desi-colour.bin. See DESI.md.
// Usage: node scripts/pack-desi-colour.mjs [--check] [--data=DIRECTORY]
// Reads 47 MB of public files: from DIRECTORY when they are there, otherwise from their publishers, in memory only.
// --check rebuilds everything and compares it with the existing file. No third-party packages are needed.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bandFlux, displayColour, filterCurve, luminance, restColour, spectrumXYZ, steps } from './desi-colour-maths.mjs';
import { COUNT, HEADER, FILE_BYTES, TONES, checksum } from '../src/desi-colour.js';

const ADDRESS = {
  desi: n => `https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.2/BGS_BRIGHT-21.5_${n}_clustering.dat.fits`,
  filter: n => `https://raw.githubusercontent.com/desihub/speclite/v1.0.0/speclite/data/filters/${n}.ecsv`,
  atlas: n => `https://archive.stsci.edu/hlsps/galsedatlas/atlas/hlsp_galsedatlas_multi_multi_${n}_multi_v1_spec.dat`
};
const SOURCES = readFileSync(new URL('desi-colour-sources.txt', import.meta.url), 'utf8').trim().split(/\r?\n/).filter(l => l[0] !== '#')
  .map(l => l.split(' ')).map(([name, bytes, sha256]) => ({ name, bytes: +bytes, sha256 }));
const CAPS = { NGC: 217600, SGC: 82417 }, TOTAL = CAPS.NGC + CAPS.SGC;
const sha = (data, out = 'hex') => createHash('sha256').update(data).digest(out);

async function open({ name, bytes, sha256 }, dir) {
  const [kind, file] = name.split('/'), local = dir && join(dir, name);
  let data;
  if (local && existsSync(local)) data = readFileSync(local);
  else for (let go = 1; !data; go++) {
    try {
      const reply = await fetch(ADDRESS[kind](file), { signal: AbortSignal.timeout(300000), headers: { 'accept-encoding': 'identity' } });
      if (!reply.ok) throw Error('The archive answered ' + reply.status);
      data = Buffer.from(await reply.arrayBuffer());
    } catch (error) {
      if (go > 3) throw Error(name + ': ' + error.message);
      await new Promise(done => setTimeout(done, 3000 * go));
    }
  }
  if (data.length !== bytes || sha(data) !== sha256) throw Error(name + ' differs from the pinned version');
  return data;
}

/** The 129 measured spectra: their colour at rest, and g-r and r-z for both surveys on a grid of redshifts. */
export async function openAtlas(dir) {
  const text = async prefix => {
    const found = [];
    for (const s of SOURCES.filter(s => s.name.startsWith(prefix))) found.push([s.name.slice(prefix.length), (await open(s, dir)).toString('utf8').split(/\r?\n/).filter(l => /^\s*[\d.]/.test(l)).map(l => l.trim().split(/\s+/).map(Number))]);
    return found;
  };
  // The DECam curves are in nanometres, the others in angstroms.
  const curve = Object.fromEntries((await text('filter/')).map(([n, rows]) => [n, filterCurve(rows.map(([w, t]) => [n.startsWith('decam') ? w : w / 10, t]))]));
  const surveys = { N: ['BASS-g', 'BASS-r', 'MzLS-z'].map(n => curve[n]), S: ['decam2014-g', 'decam2014-r', 'decam2014-z'].map(n => curve[n]) };
  const spectra = (await text('atlas/')).map(([name, rows]) => {
    rows = rows.filter(r => r[0] > 2500 && r[0] < 10000);
    const nm = rows.map(r => r[0] / 10), flux = rows.map(r => r[1]);
    return { name, nm, flux, width: steps(nm), xyz: spectrumXYZ(nm, flux) };
  });
  const FROM = 0.095, STEP = 0.005, grid = {};
  for (const [survey, filters] of Object.entries(surveys)) grid[survey] = Array.from({ length: 63 }, (_, i) => spectra.flatMap(s => {
    const [g, r, z] = filters.map(f => bandFlux(s.nm, s.flux, s.width, f, FROM + STEP * i));
    return [2.5 * Math.log10(r / g), 2.5 * Math.log10(z / r)];
  }));
  return {
    surveys, spectra, colours: spectra.map(s => [s.xyz[0], s.xyz[2]]),
    /** g-r, r-z of every spectrum, one after the other, as this survey would measure them at this redshift. */
    at(survey, redshift) {
      const place = (redshift - FROM) / STEP, i = Math.floor(place), t = place - i, a = grid[survey][i], b = grid[survey][i + 1];
      return a.map((v, k) => v + (b[k] - v) * t);
    }
  };
}

// Position on the map, as in scripts/pack-desi.py. It proves the order of the records.
const KNOTS = [[0.1834346424956498, 0.362683783378362], [0.525532409916329, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]];
export function position(ra, dec, redshift) {
  const half = 0.5 * redshift, rad = Math.PI / 180;
  let sum = 0;
  for (const [x, w] of KNOTS) sum += w * (1 / Math.sqrt(0.315 * (1 + half * (1 - x)) ** 3 + 0.685) + 1 / Math.sqrt(0.315 * (1 + half * (1 + x)) ** 3 + 0.685));
  const distance = half * sum * (299792.458 / 67.4) * 3.26156378;
  const x = Math.cos(dec * rad) * Math.cos(ra * rad), y = Math.cos(dec * rad) * Math.sin(ra * rad), z = Math.sin(dec * rad);
  const gx = -0.0548755604 * x - 0.8734370902 * y - 0.4838350155 * z, gy = 0.4941094279 * x - 0.4448296300 * y + 0.7469822445 * z;
  const gz = -0.8676661490 * x - 0.1980763734 * y + 0.4559837762 * z;
  const lon = Math.atan2(gy, gx), lat = Math.asin(gz), radius = 60 + 500 * Math.log(distance / 54) / Math.log(46500 / 54);
  return [-Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)].map(v => Math.floor(v * radius * 32767 / 600 + 0.5));
}

/** The needed columns of both files, in the order of assets/cosmos/desi-bright.bin. */
export async function openGalaxies(dir, bright) {
  const caps = [];
  for (const [cap, count] of Object.entries(CAPS)) {
    const data = await open(SOURCES.find(s => s.name === 'desi/' + cap), dir), card = {}, at = {};
    for (let i = 2880; i < 8640; i += 80) card[data.toString('latin1', i, i + 8).trim()] = data.toString('latin1', i + 10, i + 80).split('/')[0].replaceAll("'", '').trim();
    let width = 0;
    for (let i = 1; i <= +card.TFIELDS; i++) { at[card['TTYPE' + i]] = [width, card['TFORM' + i]]; width += { K: 8, D: 8, E: 4, '1A': 1 }[card['TFORM' + i]]; }
    if (+card.NAXIS2 !== count || +card.NAXIS1 !== width || card.DESIDR !== 'dr1') throw Error('Unexpected table in ' + cap);
    const read = (row, name, form) => {
      const [offset, own] = at[name] ?? [], o = 8640 + row * width + offset;
      if (own !== form) throw Error('Unexpected column ' + name);
      return form === 'D' ? data.readDoubleBE(o) : form === 'E' ? data.readFloatBE(o) : form === 'K' ? data.subarray(o, o + 8) : String.fromCharCode(data[o]);
    };
    caps.push(Array.from({ length: count }, (_, i) => ({
      key: sha(read(i, 'TARGETID', 'K'), 'latin1'), redshift: read(i, 'Z', 'D'), survey: read(i, 'PHOTSYS', '1A'), ra: read(i, 'RA', 'D'), dec: read(i, 'DEC', 'D'),
      flux: ['g', 'r', 'z'].map(b => read(i, `flux_${b}_dered`, 'E'))
    })).sort((a, b) => a.key < b.key ? -1 : 1));
  }
  const rows = [], next = [0, 0];
  let furthest = 0, moved = 0;
  for (let n = 1; n <= TOTAL; n++) {
    const cap = Math.floor((n * CAPS.NGC + (TOTAL >> 1)) / TOTAL) > next[0] ? 0 : 1, row = caps[cap][next[cap]++];
    if (!(row.flux.every(f => f > 0) && row.redshift > 0.1 && row.redshift < 0.4 && /[NS]/.test(row.survey))) throw Error('Incomplete record ' + n);
    const miss = Math.max(...position(row.ra, row.dec, row.redshift).map((v, k) => Math.abs(v - bright.readInt16LE(16 + 6 * (n - 1) + 2 * k))));
    furthest = Math.max(furthest, miss);
    moved += miss > 0;
    rows.push(row);
  }
  // One unit of the stored grid allows for the last digit of another maths library.
  if (furthest > 1 || moved > 5) throw Error(`The order differs from desi-bright.bin: ${moved} positions, up to ${furthest} units`);
  return { rows, moved };
}

export function measure(rows, atlas) {
  return rows.map(row => {
    const [g, r, z] = row.flux, fit = restColour(atlas.at(row.survey, row.redshift), atlas.colours, 2.5 * Math.log10(r / g), 2.5 * Math.log10(z / r));
    return { ...fit, rgb: displayColour(fit.xyz) };
  });
}

// One byte: the natural logarithm of blue over red in linear display light. Level 0 is as red as the reddest measured spectrum.
export const REDDEST = -0.765, STEP = 0.0054;
export const blueness = ([r, , b]) => Math.log(b / r);
export const levelOf = rgb => Math.min(255, Math.max(0, Math.round((blueness(rgb) - REDDEST) / STEP)));

/** The table: at every 15th level the median green over red of the galaxies around it, as linear light of luminance 1. */
export function toneTable(found) {
  const every = 255 / (TONES - 1), near = Array.from({ length: TONES }, () => []);
  for (const { rgb } of found) {
    const at = (blueness(rgb) - REDDEST) / STEP / every, k = Math.round(at);
    if (k >= 0 && k < TONES) near[k].push(Math.log(rgb[1] / rgb[0]));
  }
  const green = near.map(v => v.length < 30 ? NaN : v.sort((a, b) => a - b)[v.length >> 1]);
  // Fewer than 30 galaxies are no median. The blue end continues the last step of the line.
  for (let k = 2; k < TONES; k++) if (Number.isNaN(green[k])) green[k] = 2 * green[k - 1] - green[k - 2];
  return Float32Array.from(green.flatMap((g, k) => {
    const rgb = [1, Math.exp(g), Math.exp(REDDEST + STEP * every * k)], light = luminance(rgb);
    return rgb.map(v => v / light);
  }));
}

export function encode(found) {
  const file = Buffer.alloc(FILE_BYTES), tones = toneTable(found);
  file.write('DSCL', 'latin1');
  file.writeUInt32LE(1, 4);
  file.writeUInt32LE(COUNT, 8);
  tones.forEach((v, i) => file.writeFloatLE(v, HEADER + 4 * i));
  found.forEach(({ rgb }, i) => { file[FILE_BYTES - COUNT + i] = levelOf(rgb); });
  file.writeUInt32LE(checksum(file.subarray(HEADER)), 12);
  return file;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv.find(a => a.startsWith('--data='))?.slice(7);
  const folder = new URL('../assets/cosmos/', import.meta.url), target = new URL('desi-colour.bin', folder);
  const bright = readFileSync(new URL('desi-bright.bin', folder));
  const { rows, moved } = await openGalaxies(dir, bright);
  console.log(`${rows.length} galaxies in the order of desi-bright.bin, ${moved} positions differ in the last digit`);
  const file = encode(measure(rows, await openAtlas(dir)));
  if (process.argv.includes('--check')) {
    if (!readFileSync(target).equals(file)) throw Error('desi-colour.bin differs from its sources');
    console.log('desi-colour.bin is reproduced byte for byte');
  } else {
    mkdirSync(folder, { recursive: true });
    writeFileSync(target, file);
  }
  console.log(`${file.length} bytes, SHA-256 ${sha(file)}`);
}
