// Aggregate Gaia DR3 for the four neighbour galaxies through the public ESA archive (TAP, anonymous).
// Usage: node scripts/neighbours/fetch-gaia.mjs OUTPUT_FOLDER lmc lmc-stars smc smc-stars m31 m33
// Selection for the Magellanic Clouds: Gaia Collaboration, Luri et al. (2021), sections 2.1 to 2.3, simplified.
//   Proper motions are projected with their equation 2. The accepted ellipse uses the medians and
//   dispersions of their table 1 and chi squared below 9.21, parallax over error below 5, G below 20.5.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cone } from './healpix.mjs';

// MIRROR=1 asks the copy of the same table at the GAVO data centre in Heidelberg (gaia.dr3lite) instead.
const TAP = process.env.MIRROR ? 'https://dc.g-vo.org/tap/async' : 'https://gea.esac.esa.int/tap-server/tap/async';
const rad = x => `RADIANS(${x})`;
// ADQL of the archive takes no AND inside IF_THEN_ELSE, so conditions are nested.
// Both results need the same type.
const n = (condition, value = '1', none = '0') => `SUM(${condition.split(' AND ').reduceRight((inner, c) => `IF_THEN_ELSE(${c}, ${inner}, ${none})`, value)})`;

function cloud({ centre, reach, pm: [mx, sx, my, sy], pole: [ra, dec], limit = 20.5 }, tight = 1) {
  const a = rad(`ra-${ra}`), d = rad('dec'), c = rad(dec);
  const x = `(pmra*COS(${a})-pmdec*SIN(${d})*SIN(${a}))`;
  const y = `(pmra*SIN(${c})*SIN(${a})+pmdec*(COS(${d})*COS(${c})+SIN(${d})*SIN(${c})*COS(${a})))`;
  return `1=CONTAINS(POINT('ICRS',ra,dec),CIRCLE('ICRS',${centre[0]},${centre[1]},${reach})) AND phot_g_mean_mag<${limit} ` +
    `AND parallax_over_error<5 AND POWER((${x}-${mx})/${sx * tight},2)+POWER((${y}-(${my}))/${sy * tight},2)<9.21`;
}
export const LMC = { centre: [80.8917, -69.7561], reach: 10.6, pole: [81.28, -69.78], pm: [1.7608, .4472, .3038, .6375] };
export const SMC = { centre: [13.1875, -72.8286], reach: 7.4, pole: [12.80, -73.15], pm: [.7321, .3728, -1.2256, .2992] };

// Colour limits after the polygons of section 2.3. G and BP-RP are not corrected for reddening.
const G = 'phot_g_mean_mag', C = 'bp_rp';
const young = (g1, g2, k) => ({   // k: colour of the red limit at g1, 18 and 20.5
  y1: `${G}<${g1} AND ${C}<${k[0]}-0.08*(${g1}-${G})`,
  y2: `${G}>=${g1} AND ${G}<${g2} AND ${C}<${k[0]}+${k[1]}*(${G}-${g1})`,
  y3: `${G}>=${g2} AND ${C}<${k[2]}+0.067*(${G}-${g2})`
});
const populations = { LMC: young(16, 18, [.18, .08, .34]), SMC: young(16.5, 18.5, [0, .12, .24]) };
const clump = { LMC: [18.25, .9, 1.6, .75, 1.35], SMC: [18.5, .8, 1.6, .6, 1.2] };

// The archive ends anonymous jobs after 50,000 rows or a short run time. HEALPix order 4 chunks stay below both,
// and source_id holds the HEALPix number (order 12) in its upper bits, so each chunk is one index range.
const ORDER = 4, STEP = 2 ** 35 * 4 ** (12 - ORDER);
const range = p => `source_id BETWEEN ${BigInt(p) * BigInt(STEP)} AND ${BigInt(p + 1) * BigInt(STEP) - 1n}`;
const chunks = ({ centre: [ra, dec], reach }) => cone(ORDER, ra, dec, reach);

function cells(name, spec, p) {
  const { y1, y2, y3 } = populations[name], [g, c0, c1, slope, depth] = clump[name];
  const rc = `${C}>${c0} AND ${C}<${c1} AND ${G}>${g}+${slope}*(${C}-${c0}) AND ${G}<${g + depth}+0.43*(${C}-${c0})`;
  const giant = `${C}>${c0} AND ${G}<${g}+${slope}*(${C}-${c0})`;
  const light = m => `FLOOR(SUM(POWER(10,-0.4*(${m}-20))))`;   // 1 equals one star of magnitude 20
  return `SELECT gaia_healpix_index(11, source_id) AS h, COUNT(*) AS n, ${n(y1)} AS y1, ${n(y2)} AS y2, ${n(y3)} AS y3, ${n(giant)} AS rg, ` +
    `${n(rc)} AS rc, FLOOR(100*${n(rc, C, `${C}-${C}`)}) AS rcc, ${light(G)} AS f, ${light('phot_bp_mean_mag')} AS fb, ${light('phot_rp_mean_mag')} AS fr ` +
    `FROM gaiadr3.gaia_source_lite WHERE ${range(p)} AND ${cloud(spec)} AND ${C} IS NOT NULL AND ${G}>11 GROUP BY h`;
}
const brightest = (spec, p, limit) => `SELECT ra, dec, ${G} AS g, ${C} AS c FROM gaiadr3.gaia_source_lite ` +
  `WHERE ${range(p)} AND ${cloud({ ...spec, limit }, .6)} AND ${C} IS NOT NULL`;
// Members of M31 and M33 show neither parallax nor proper motion within the errors of Gaia.
const distant = p => `SELECT ra, dec, ${G} AS g, ${C} AS c FROM gaiadr3.gaia_source_lite WHERE ${range(p)} AND parallax_over_error<4 ` +
  `AND POWER(pmra/pmra_error,2)+POWER(pmdec/pmdec_error,2)<11.8`;

export const jobs = {
  'lmc': chunks(LMC).map(p => [p, cells('LMC', LMC, p)]), 'smc': chunks(SMC).map(p => [p, cells('SMC', SMC, p)]),
  'lmc-stars': chunks(LMC).map(p => [p, brightest(LMC, p, 16)]), 'smc-stars': chunks(SMC).map(p => [p, brightest(SMC, p, 16.5)]),
  'm31': cone(5, 10.6847, 41.2688, 2.7).map(p => [p, distant(p).replace(range(p), range5(p))]),
  'm33': cone(5, 23.4621, 30.66, 1.15).map(p => [p, distant(p).replace(range(p), range5(p))])
};
function range5(p) { const s = BigInt(STEP / 4); return `source_id BETWEEN ${BigInt(p) * s} AND ${BigInt(p + 1) * s - 1n}`; }

// The mirror knows neither IF_THEN_ELSE nor the shortcuts of the archive. A condition a<b becomes a factor 0 or 1 there.
const step = c => { const [, a, sign, b] = c.match(/^(.*?)(>=|<|>)(.*)$/), d = sign === '<' ? `(${b})-(${a})` : `(${a})-(${b})`; return `((1+(${d})/(ABS(${d})+1e-9))/2)`; };
function mirrored(query) {
  const product = body => {
    const factors = [];
    for (let m; (m = body.match(/^IF_THEN_ELSE\((.*?), (.*), ([^,]*)\)$/)); body = m[2]) factors.push(step(m[1]));
    return `SUM(${factors.join('*')}*(${body}))`;
  };
  const plain = query.replace(/FLOOR\(100\*SUM\((.*?)\)\) AS rcc/, (all, body) => `FLOOR(100*${product(body)}) AS rcc`)
    .replace(/SUM\((IF_THEN_ELSE\(.*?)\) AS (\w+)/g, (all, body, name) => `ROUND(${product(body)}) AS ${name}`);
  return plain.replace(/1=CONTAINS\(POINT\('ICRS',ra,dec\),CIRCLE\('ICRS',([-.\d]+),([-.\d]+),([-.\d]+)\)\)/,
      'SIN(RADIANS(dec))*SIN(RADIANS($2))+COS(RADIANS(dec))*COS(RADIANS($2))*COS(RADIANS(ra-$1))>COS(RADIANS($3))')
    .replace('gaia_healpix_index(11, source_id)', `source_id/${2n ** 37n}`).replaceAll('gaiadr3.gaia_source_lite', 'gaia.dr3lite')
    .replaceAll('parallax_over_error', '(parallax/parallax_error)').replaceAll('bp_rp', '(phot_bp_mean_mag-phot_rp_mean_mag)')
    .replace('(phot_bp_mean_mag-phot_rp_mean_mag) IS NOT NULL', 'phot_bp_mean_mag IS NOT NULL AND phot_rp_mean_mag IS NOT NULL');
}
const pause = s => new Promise(r => setTimeout(r, s * 1000));
async function call(url, options = {}) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { ...options, signal: AbortSignal.timeout(280000) });
      if (r.ok || r.status === 303) return r;
      const text = (await r.text()).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(-400);
      if (r.status !== 503 || k > 5) throw Error(r.status + ' ' + text);
    } catch (e) { if (k > 5 || /^4\d\d/.test(e.message)) throw e; }
    await pause(12 + 10 * k);
  }
}
// A chunk that runs out of time is asked for again in quarters. The rows of two quarters never share a pixel.
async function answer(query, depth = 0) {
  try { return await ask(query); } catch (e) {
    if (!/^ABORTED/.test(e.message) || depth > 2) throw e;
    const [, a, b] = query.match(/source_id BETWEEN (\d+) AND (\d+)/), from = BigInt(a), step = (BigInt(b) + 1n - from) / 4n;
    let text = '';
    for (let i = 0n; i < 4n; i++) {
      const part = await answer(query.replace(`BETWEEN ${a} AND ${b}`, `BETWEEN ${from + i * step} AND ${from + (i + 1n) * step - 1n}`), depth + 1);
      // Every quarter repeats the header line, and one without stars may hold nothing else.
      const head = part.indexOf('\n');
      if (!text) text = head < 0 ? part + '\n' : part;
      else if (head >= 0) text += (text.endsWith('\n') ? '' : '\n') + part.slice(head + 1);
    }
    return text;
  }
}
async function ask(query) {
  const start = await call(TAP, { method: 'POST', redirect: 'manual', body: new URLSearchParams({
    REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', PHASE: 'RUN', MAXREC: '60000', QUERY: process.env.MIRROR ? mirrored(query) : query }) });
  const job = start.headers.get('location');
  if (!job) throw Error('No job: ' + (await start.text()).slice(0, 500));
  for (let k = 0; ; k++) {
    await pause(k < 3 ? 3 : 7);
    const phase = (await (await call(job + '/phase')).text()).trim();
    if (phase === 'COMPLETED') return (await call(job + '/results/result')).text();
    if (!/QUEUED|EXECUTING|PENDING/.test(phase)) throw Error(phase + ' ' + (await (await call(job + '/error')).text()).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/^(.{90}).*(.{500})$/, '$1 ... $2'));
  }
}
export { ask, answer, mirrored };
if (process.argv[1]?.endsWith('fetch-gaia.mjs')) {
  // One file per list. A chunk that is already there is kept, so an interrupted run can go on.
  const [out, ...names] = process.argv.slice(2);
  mkdirSync(join(out, 'chunks'), { recursive: true });
  for (const name of names) {
    let head = '', rows = [];
    const t = Date.now();
    // A second run with REVERSE=1 may help from the other end of the list.
    for (const [p, query] of process.env.REVERSE ? jobs[name].toReversed() : jobs[name]) {
      const file = join(out, 'chunks', name + '-' + p + '.csv');
      const s = Date.now();
      if (!existsSync(file)) {
        writeFileSync(file, await answer(query));
        console.log(name, p, ((Date.now() - s) / 1000).toFixed(0) + ' s', readFileSync(file).length, 'bytes');
      }
      const [h, ...r] = readFileSync(file, 'utf8').trim().split('\n');
      if (r.length >= 50000) throw Error('Row limit reached in ' + file);
      head = h; rows = rows.concat(r);
    }
    const body = head + '\n' + rows.sort().join('\n') + '\n';
    writeFileSync(join(out, name + '.csv'), body);
    const sha = createHash('sha256').update(body).digest('hex');
    writeFileSync(join(out, name + '.query.txt'), `${name}.csv ${body.length} bytes, ${rows.length} rows, sha256 ${sha}, finished ${new Date().toISOString()}\n` +
      `gaiadr3.gaia_source_lite, ${jobs[name].length} chunks, first query:\n${jobs[name][0][1]}\n`);
    console.log(name, rows.length, 'rows', body.length, 'bytes', ((Date.now() - t) / 1000).toFixed(0) + ' s', sha);
  }
}
