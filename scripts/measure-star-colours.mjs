#!/usr/bin/env node
// Measure the display colours of real stars from their Gaia DR3 spectra and compare them with src/star-colours.js.
// Usage: node scripts/measure-star-colours.mjs DIRECTORY [--fetch]
// --fetch asks ESA's archive for the photometry and reads the spectra named in star-colour-sources.txt as a stream (1.9 GB).
// Only CIE XYZ and the noise of each star stay on disk (30 MB). See STELLAR-SURFACES.md.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { createGunzip } from 'node:zlib';
import { STAR_COLOURS } from '../src/star-colours.js';

const TAP = 'https://gea.esac.esa.int/tap-server/tap/sync';
const SPECTRA = 'https://cdn.gea.esac.esa.int/Gaia/gdr3/Spectroscopy/xp_sampled_mean_spectrum/XpSampledMeanSpectrum_';
export const SOURCES = readFileSync(new URL('star-colour-sources.txt', import.meta.url), 'utf8').trim().split(/\r?\n/).filter(l => l[0] !== '#')
  .map(l => l.split(' ')).map(([sample, range, bytes, sha256]) => ({ sample, range, bytes: +bytes, sha256 }));

// CIE 1931 standard observer after Wyman, Sloan and Shirley (2013), equation 4, on the grid of the spectra: 336 to 1020 nm.
const lobe = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
const OBSERVER = Array.from({ length: 343 }, (_, i) => 336 + 2 * i).map(l => [
  0.362 * lobe(l, 442, 0.0624, 0.0374) + 1.056 * lobe(l, 599.8, 0.0264, 0.0323) - 0.065 * lobe(l, 501.1, 0.0490, 0.0382),
  0.821 * lobe(l, 568.8, 0.0213, 0.0247) + 0.286 * lobe(l, 530.9, 0.0613, 0.0322),
  1.217 * lobe(l, 437, 0.0845, 0.0278) + 0.681 * lobe(l, 459, 0.0385, 0.0725)]);

/** X and Z relative to Y, and the relative error of Y, from a spectrum in W/m²/nm on the grid of the archive. */
export function spectrumToXYZ(flux, error) {
  const sum = [0, 0, 0];
  let noise = 0;
  flux.forEach((f, i) => { OBSERVER[i].forEach((o, k) => { sum[k] += f * o; }); noise += (error[i] * OBSERVER[i][1]) ** 2; });
  return [sum[0] / sum[1], sum[2] / sum[1], Math.sqrt(noise) / sum[1]];
}
/** Linear sRGB (white point D65), brightest channel 1. Colours outside the range of the display stay negative here. */
export function displayColour(X, Z) {
  const rgb = [3.2406 * X - 1.5372 - 0.4986 * Z, 1.8758 - 0.9689 * X + 0.0415 * Z, 0.0557 * X - 0.2040 + 1.0570 * Z];
  return rgb.map(v => v / Math.max(...rgb));
}

async function ask(query) {
  for (let go = 1; ; go++) {
    try {
      const reply = await fetch(TAP, { method: 'POST', signal: AbortSignal.timeout(180000), body: new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', QUERY: query }) });
      const text = await reply.text();
      if (!reply.ok || text[0] === '<') throw Error('The archive answered ' + reply.status);
      return text;
    } catch (error) {
      if (go > 12) throw error;
      await new Promise(done => setTimeout(done, Math.min(60, 5 * go) * 1000));
    }
  }
}
const rows = text => text.trim().split(/\r?\n/).slice(1).map(l => l.replaceAll('"', '').split(','));

async function download(dir) {
  mkdirSync(dir, { recursive: true });
  const carbon = join(dir, 'carbon.csv');
  if (!existsSync(carbon)) writeFileSync(carbon, await ask(`select c.source_id from gaiadr3.gold_sample_carbon_stars as c join gaiadr3.gaia_source as g on g.source_id = c.source_id where g.has_xp_sampled = 't'`));
  for (const { sample, range, sha256 } of SOURCES) {
    const file = join(dir, range + '.csv');
    if (existsSync(file)) continue;
    // The first digits of a source_id are its HEALPix cell of level 8.
    const [first, last] = range.split('-').map(BigInt);
    const near = sample === 'dwarfs' ? ' and parallax > 10 and bp_rp > 1.4 and phot_g_mean_mag + 5 * log10(parallax) - 10 > 7' : '';
    const stars = new Map(rows(await ask(`select source_id, bp_rp, phot_g_mean_mag, parallax from gaiadr3.gaia_source where source_id between ${first << 43n} and ${((last + 1n) << 43n) - 1n} and has_xp_sampled = 't'${near}`)).map(r => [r[0], r]));
    const reply = await fetch(SPECTRA + range + '.csv.gz', { signal: AbortSignal.timeout(600000) });
    if (!reply.ok) throw Error(`${range}: ${reply.status}`);
    const raw = Readable.fromWeb(reply.body), hash = createHash('sha256'), out = ['bp_rp,g,parallax,X,Z,noise,carbon_id'];
    raw.on('data', part => hash.update(part));
    for await (const line of createInterface({ input: raw.pipe(createGunzip()) })) {
      const star = stars.get(line.slice(0, line.indexOf(',')));
      if (!star?.[1]) continue;
      const [flux, error] = line.match(/"[^"]*"/g).map(list => list.replace(/["()[\]]/g, '').split(',').map(Number));
      if (flux.length !== OBSERVER.length) throw Error(`${range}: unexpected spectrum`);
      out.push([...star.slice(1), ...spectrumToXYZ(flux, error).map(v => v.toFixed(5)), star[0]].join(','));
    }
    if (hash.digest('hex') !== sha256) throw Error(`${range}: the file at ESA has changed`);
    writeFileSync(file, out.join('\n') + '\n');
    console.log(range, out.length - 1, 'stars');
  }
}

const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];

export function measure(dir) {
  const carbon = new Set(rows(readFileSync(join(dir, 'carbon.csv'), 'utf8')).map(r => r[0]));
  const stars = SOURCES.flatMap(({ range }) => rows(readFileSync(join(dir, range + '.csv'), 'utf8')).map(r => {
    const [bpRp, g, parallax, X, Z, noise] = r.map(Number);
    const magnitude = parallax > 0.2 ? g + 5 * Math.log10(parallax) - 10 : NaN;
    return { bpRp, noise, family: carbon.has(r[6]) ? 'carbon' : magnitude > 7 ? 'dwarf' : 'ordinary', colour: displayColour(X, Z) };
  })).filter(s => s.noise < 0.02);
  const table = {};
  for (const [family, anchors] of Object.entries(STAR_COLOURS)) {
    const own = stars.filter(s => s.family === family);
    table[family] = anchors.map(([at]) => {
      const reach = family === 'carbon' ? 0.125 : at < 1.1 ? 0.05 : at < 2.4 ? 0.08 : 0.15;
      const close = own.filter(s => Math.abs(s.bpRp - at) < reach);
      return { at, stars: close.length, colour: [0, 1, 2].map(k => +Math.max(0.02, median(close.map(s => s.colour[k])) ?? NaN).toFixed(3)) };
    });
  }
  return { count: stars.length, families: Object.fromEntries(Object.keys(table).map(f => [f, stars.filter(s => s.family === f).length])), table };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv[2];
  if (!dir) throw Error('Name a directory for the measured stars.');
  if (process.argv.includes('--fetch')) await download(dir);
  const { count, families, table } = measure(dir);
  console.log(count, 'stars', JSON.stringify(families));
  let same = true;
  for (const [family, list] of Object.entries(table)) list.forEach(({ at, stars, colour }, i) => {
    const kept = STAR_COLOURS[family][i].slice(1), fits = colour.every((v, k) => v === kept[k]);
    same &&= fits;
    console.log(family.padEnd(8), at.toFixed(2).padStart(5), String(stars).padStart(6), `[${at}, ${colour.join(', ')}]`, fits ? '' : 'differs from ' + kept.join(', '));
  });
  if (!same) process.exitCode = 1;
}
