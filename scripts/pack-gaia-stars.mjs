// Packs the most luminous stars of Gaia DR4 with a well known distance for the app: data/gaia-luminous.bin, 9 bytes for each star.
//   node scripts/pack-gaia-stars.mjs fetch FOLDER    downloads the luminous stars, one patch of sky after another
//   node scripts/pack-gaia-stars.mjs fixes FOLDER    downloads the hot stars for which the main table has the wrong set of parameters
//   node scripts/pack-gaia-stars.mjs cuts FOLDER     looks for ranges of "fixes" that the archive cut. After a hit run "fixes" again
//   node scripts/pack-gaia-stars.mjs pack FOLDER [--check]    applies the rule and writes the file, or compares it with the one in data/
// The queries are anonymous and hold no word about their origin. The archive was asked on 22 December 2026. Rule, numbers and limits: STAR-POSITIONS.md.
// The recipe for "fixes" is on https://www.cosmos.esa.int/web/gaia/dr4-known-issues (71,213 sources). The same rows always give the same file.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { ask } from './gaia-archive.mjs';

const [what, folder, flag] = process.argv.slice(2), output = new URL('../data/gaia-luminous.bin', import.meta.url);
if (!['fetch', 'fixes', 'cuts', 'pack'].includes(what) || !folder || flag && flag !== '--check') throw Error('Run node scripts/pack-gaia-stars.mjs fetch|fixes|cuts|pack FOLDER [--check]');

// ---- Rule and file
// Absolute G magnitude of the Sun: Casagrande & VandenBerg 2018, MNRAS 479, L102, arXiv:1806.01953.
export const SUN_G = 4.67;
export const LY_PER_PC = 3.261563777;
/** Absolute G magnitude of a star that gives n times the light of the Sun. */
export const magnitudeOf = n => SUN_G - 2.5 * Math.log10(n);

const names = 'source_id,l,b,plx,err,bias,g,bprp,ag,e,ruwe,teff,odd';
/** One star per downloaded row, in the order of source_id. Empty cells become NaN. */
export function readRows(folder) {
  const stars = new Map(), files = readdirSync(folder).filter(f => f.endsWith('.csv.gz')).sort().map(f => join(folder, f));
  // The archive gives the wrong parameters for some hot stars. extras.mjs fetched the right ones: these rows replace the first.
  const fixes = join(folder, '../fixes.csv.gz');
  for (const file of existsSync(fixes) ? [...files, fixes] : files) {
    const lines = gunzipSync(readFileSync(file)).toString().split('\n');
    if (lines[0].trim() !== names) throw Error('Unexpected columns in ' + file);
    for (const line of lines.slice(1)) {
      if (!line) continue;
      const v = line.trim().split(','), n = v.map(x => x === '' ? NaN : +x);
      const parallax = n[3] - n[5];
      stars.set(v[0], { id: v[0], l: n[1], b: n[2], parallax, error: n[4], pc: 1000 / parallax, raw: 1000 / n[3], g: n[6], bpRp: n[7], ag: n[8], e: n[9],
        ruwe: n[10], teff: n[11], odd: v[12] === 'true', M: n[6] + 5 * Math.log10(parallax) - 10 - n[8] });
    }
  }
  return [...stars.values()].sort((a, b) => a.id.length - b.id.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export const LIMITS = { nearLy: 30, farLy: 100000, brightest: -11, faintest: 1, bluest: -1, reddest: 7, mostDust: 5 };
const unit = (x, a, b, steps) => Math.min(steps, Math.max(0, Math.round((x - a) / (b - a) * steps)));

/** The rules one after the other, each with the number of stars that remain. */
export function choose(stars, { times = 300, pc = 100 } = {}) {
  const limit = magnitudeOf(times), funnel = [];
  const keep = (what, test) => { stars = stars.filter(test); funnel.push({ what, left: stars.length }); };
  keep('downloaded: distance known to 10 per cent, luminous or hot', () => true);
  keep(`at least ${times} times the light of the Sun (M_G <= ${limit.toFixed(3)} after dust)`, s => s.M <= limit);
  // A group of stars is drawn as a streak as long as the error of its distances. This limit is a length, the same everywhere.
  keep(`distance uncertain by at most ${pc} parsecs`, s => s.pc * s.error / s.parallax <= pc);
  keep('RUWE below 1.4: the star moves like a single point of light', s => s.ruwe < 1.4);
  keep('astrometry not flagged as unreliable', s => !s.odd);
  keep('colour and reddening published', s => Number.isFinite(s.bpRp) && Number.isFinite(s.e));
  return { stars, funnel, limit };
}

/** Header of 32 bytes, then one column after the other. The most luminous star comes first. */
export function pack(stars, pc) {
  if (!(Number.isInteger(pc) && pc > 0 && pc < 256)) throw Error('The label needs the limit on the error of the distances, in whole parsecs up to 255');
  const L = LIMITS, n = stars.length;
  const order = stars.map((s, i) => [s, i]).sort((a, b) => a[0].M - b[0].M || a[1] - b[1]).map(x => x[0]);
  const file = Buffer.alloc(32 + 9 * n), u16 = (at, v) => file.writeUInt16LE(v, at);
  file.write('GSTR', 0, 'latin1');
  file.writeUInt32LE(1, 4); file.writeUInt32LE(n, 8);
  [L.nearLy, L.farLy, L.brightest, L.faintest].forEach((v, i) => file.writeFloatLE(v, 12 + 4 * i));
  file.writeInt8(L.bluest, 28); file.writeInt8(L.reddest, 29); file.writeInt8(L.mostDust, 30); file.writeUInt8(pc, 31);
  const [a, b] = [Math.log(L.nearLy), Math.log(L.farLy)];
  order.forEach((s, i) => {
    const ly = s.pc * LY_PER_PC;
    if (!(ly >= L.nearLy && ly <= L.farLy)) throw Error('Distance outside the range of the file: ' + ly);
    u16(32 + 2 * i, Math.round(s.l / 360 * 65536) & 65535);
    u16(32 + 2 * n + 2 * i, unit(s.b, -90, 90, 65535));
    u16(32 + 4 * n + 2 * i, unit(Math.log(ly), a, b, 65535));
    file[32 + 6 * n + i] = unit(s.M, L.brightest, L.faintest, 255);
    file[32 + 7 * n + i] = unit(s.bpRp, L.bluest, L.reddest, 255);
    file[32 + 8 * n + i] = unit(s.e, 0, L.mostDust, 255);
  });
  return file;
}


if (what === 'pack') {
  const pc = 100, { stars, funnel } = choose(readRows(join(folder, 'chunks')), { times: 300, pc }), file = pack(stars, pc);
  console.log(JSON.stringify({ stars: stars.length, bytes: file.length, sha256: createHash('sha256').update(file).digest('hex'), funnel }, null, 1));
  if (!flag) writeFileSync(output, file);
  else if (!file.equals(readFileSync(output))) throw Error('These rows give another file than the one in data/');
}

// ---- Downloads. A patch is a HEALPix pixel of order 2, read as a range of source_id. A patch that the archive refuses (50,000 rows
// at most for a visitor without a login, or too slow) is asked for again in quarters.
const chunks = join(folder, 'chunks');
const size = order => 2n ** 35n * 4n ** BigInt(12 - order);
// tentative_parallax_bias is subtracted, as the archive documentation says. M is the absolute G magnitude
// after the published extinction. A star without ag has no M and falls out here.
const M = 'phot_g_mean_mag + 5*LOG10(parallax - tentative_parallax_bias) - 10 - ag';
export const query = (order, p) => `SELECT source_id, ROUND(l,5) AS l, ROUND(b,5) AS b, ROUND(parallax,5) AS plx, ROUND(parallax_error,5) AS err, ROUND(tentative_parallax_bias,5) AS bias, ROUND(phot_g_mean_mag,3) AS g, ROUND(bp_rp,3) AS bprp, ROUND(ag,3) AS ag, ROUND(ebpminrp,3) AS e, ROUND(ruwe,2) AS ruwe, ROUND(teff,0) AS teff, unreliable_astrometry AS odd FROM gaiadr4.gaia_source WHERE source_id BETWEEN ${BigInt(p) * size(order)} AND ${BigInt(p + 1) * size(order) - 1n} AND parallax_over_error > 5 AND phot_g_mean_mag < 17.5 AND parallax - tentative_parallax_bias > 10*parallax_error AND (${M} < -1.4 OR (teff > 10000 AND ${M} < 0))`;

async function patch(order, p) {
  const file = join(chunks, `o${order}-${String(p).padStart(5, '0')}.csv.gz`);
  if (existsSync(file)) return;
  const t = Date.now();
  let csv, reason;
  try { csv = await ask(query(order, p)); } catch (e) { reason = e.message.slice(0, 120); }
  const rows = csv ? csv.trim().split('\n').length - 1 : 0;
  const line = `${new Date().toISOString()} o${order} ${p} ${csv ? rows : 'REFUSED ' + reason} ${((Date.now() - t) / 1000).toFixed(0)}s`;
  console.log(line); appendFileSync(join(folder, 'fetch.log'), line + '\n');
  if (!csv || rows >= 50000) {
    if (order > 5) throw Error('A small patch was refused: ' + line);
    for (let q = 0; q < 4; q++) await patch(order + 1, p * 4 + q);
    return;
  }
  writeFileSync(file, gzipSync(csv, { level: 9 }));
  await new Promise(r => setTimeout(r, 1500));
}
if (what === 'fetch') { mkdirSync(chunks, { recursive: true }); for (let p = 0; p <= 191; p++) await patch(2, p); }

const near = 'gs.parallax - gs.tentative_parallax_bias > 10*gs.parallax_error AND gs.phot_g_mean_mag < 17.5';
const hot = `gs.ap_origin = 'ap_hot' AND ${near} AND 5*gs.parallax_error <= POWER(gs.parallax - gs.tentative_parallax_bias, 2)`;
if (what === 'cuts') {
  // The inner SELECT TOP 45000 drops the rest of a range without a word. Count what it had to choose from. A range that was cut
  // is marked for the next run of "fixes", which asks for its quarters.
  const log = join(folder, 'cuts.log'), known = existsSync(log) ? readFileSync(log, 'utf8') : '';
  const parts = readdirSync(join(folder, 'fixes')).filter(n => n.endsWith('.csv')).map(n => n.slice(0, -4).split('-').map(BigInt)).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const count = async (from, size) => {
    try { return +(await ask(`SELECT COUNT(*) AS n FROM gaiadr4.gaia_source AS gs WHERE gs.source_id BETWEEN ${from} AND ${from + size - 1n} AND ${hot}`)).trim().split('\n')[1]; }
    catch (e) {
      if (!/^(ABORTED|500)/.test(e.message) || size < 2n ** 50n) throw e;
      let sum = 0;
      for (let k = 0n; k < 4n && sum < 45000; k++) { await new Promise(r => setTimeout(r, 1500)); sum += await count(from + k * size / 4n, size / 4n); }
      return sum;
    }
  };
  let cut = 0;
  for (const [from, size] of parts) {
    if (known.includes(` ${from}-${size}: `)) continue;
    const n = await count(from, size), full = n >= 45000;
    if (!Number.isFinite(n)) throw Error('No number');
    const file = join(folder, 'fixes', `${from}-${size}.csv`), line = `${new Date().toISOString()} ${from}-${size}: ${n} stars before the join${full ? ', CUT, asked for again in quarters' : ''}`;
    if (full) { cut++; rmSync(file); writeFileSync(file + '.split', ''); }
    appendFileSync(log, line + '\n'); console.log(line);
    await new Promise(r => setTimeout(r, 1500));
  }
  console.log(cut + ' ranges were cut');
  // The caller asks again until nothing is left.
  if (cut) process.exitCode = 3;
}
if (what === 'fixes') {
  // The archive stops a visitor's question after a minute. The sky goes out in 48 ranges of source_id, one after the
  // other, and a range that takes too long in quarters. A finished range is kept and not asked for again.
  const lines = [], keep = join(folder, 'fixes');
  let head;
  mkdirSync(keep, { recursive: true });
  const part = async (from, size) => {
    const file = join(keep, `${from}-${size}.csv`), range = t => `${t}.source_id BETWEEN ${from} AND ${from + size - 1n}`;
    if (!existsSync(file) && !existsSync(file + '.split')) {
      try {
        // The inner SELECT TOP makes the archive narrow the main table first. Without it the three tables are joined whole, which took up to an hour for
        // one range. For the file in data/ the ranges 0 to 29 were asked without it and without the limit of 200 parsecs on the error of the distance.
        // The rule below is stricter than that limit, so the chosen stars are the same.
        const csv = await ask(`SELECT gs.source_id, ROUND(gs.l,5) AS l, ROUND(gs.b,5) AS b, ROUND(gs.parallax,5) AS plx, ROUND(gs.parallax_error,5) AS err, ROUND(gs.tentative_parallax_bias,5) AS bias, ROUND(gs.phot_g_mean_mag,3) AS g, ROUND(gs.bp_rp,3) AS bprp, ROUND(xp.ag_gspphot,3) AS ag, ROUND(xp.ebpminrp_gspphot,3) AS e, ROUND(gs.ruwe,2) AS ruwe, ROUND(xp.teff_gspphot,0) AS teff, gs.unreliable_astrometry AS odd FROM (SELECT TOP 45000 source_id, l, b, parallax, parallax_error, tentative_parallax_bias, phot_g_mean_mag, bp_rp, ruwe, unreliable_astrometry FROM gaiadr4.gaia_source AS gs WHERE ${range('gs')} AND ${hot}) AS gs INNER JOIN gaiadr4.ap_hot AS hs ON hs.source_id = gs.source_id INNER JOIN gaiadr4.ap_xp AS xp ON xp.source_id = gs.source_id WHERE hs.flags_esphs <> '0'`);
        if (csv.trim().split('\n').length > 50000) throw Error('ABORTED: cut at the limit of the archive');
        writeFileSync(file, csv);
      } catch (e) {
        // Error 500 sometimes concerns one range only. Its quarters then pass. A pause first, in case the archive is in trouble.
        if (!/^(ABORTED|500)/.test(e.message) || size < 2n ** 50n) throw e;
        if (e.message.startsWith('500')) await new Promise(r => setTimeout(r, 60000));
        writeFileSync(file + '.split', '');
      }
      await new Promise(r => setTimeout(r, 1500));
    }
    if (existsSync(file + '.split')) { for (let k = 0n; k < 4n; k++) await part(from + k * size / 4n, size / 4n); return; }
    const [first, ...rows] = readFileSync(file, 'utf8').trim().split('\n');
    head = first; lines.push(...rows);
    console.log(new Date().toISOString(), from / (2n ** 57n), size, rows.length);
  };
  for (let k = 0n; k < 48n; k++) await part(k * 2n ** 57n, 2n ** 57n);
  console.log(lines.length + ' stars with the right parameters');
  writeFileSync(join(folder, 'fixes.csv.gz'), gzipSync([head, ...lines].join('\n') + '\n', { level: 9 }));
}
