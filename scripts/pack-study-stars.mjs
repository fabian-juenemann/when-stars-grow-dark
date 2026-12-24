// Packs all checked stars of the study with their measured direction, distance, brightness and colour: data/study-stars.bin.
//   node scripts/pack-study-stars.mjs fetch FOLDER RUN_LIST.csv                       asks ESA's Gaia archive for the measured values
//   node scripts/pack-study-stars.mjs pack FOLDER RUN_LIST.csv REVIEW.csv [--check]   writes the file, or compares it with the one in data/
// RUN_LIST.csv and REVIEW.csv: tables 15 and 16 of the study, v1.0.1, https://doi.org/10.5281/zenodo.25384688, CC BY-NC 4.0.
// The query holds the public source_id numbers of the run list and no other word about their origin.
// One rule for all, the rule of the study: a star gets a distance if its parallax is at least 5 times its error. The distance in parsecs
// is 1,000 divided by the published parallax. ESA's tentative correction for the bias of the parallax is not used: STAR-POSITIONS.md says
// what it would change. Stars with a distance come first, then the stars with a direction only. Inside each group the brightest come first.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ask, csv } from './gaia-archive.mjs';

const [what, folder, list, ...rest] = process.argv.slice(2), review = rest[0], flag = rest[1], sha = b => createHash('sha256').update(b).digest('hex');
if (!list || (what === 'pack' ? !review || flag && flag !== '--check' : what !== 'fetch')) throw Error('Run node scripts/pack-study-stars.mjs fetch FOLDER RUN_LIST.csv, or pack FOLDER RUN_LIST.csv REVIEW.csv [--check]');
if (sha(readFileSync(list)) !== 'f83de6b19917e5d3cc4c938a0c2a93f1691b8d1e4c510fe1871f8ca505f27de8') throw Error('Not the run list of version 1.0.1');

const num = v => v === '' || v == null || v === 'null' ? NaN : +v;
/**
 * One rule for every star, the rule of the study: the parallax as published, at least 5 times its error. Distance = 1,000 / parallax.
 * good: distance to 10 per cent. fair: to 20 per cent. weak: a parallax that gives no usable distance. none: no parallax.
 */
export const quality = s => {
  const e = num(s.parallax_error), x = num(s.parallax) / e;
  return !(e > 0) ? 'none' : !(x >= 5) ? 'weak' : x >= 10 ? 'good' : 'fair';
};
/** Distance in parsecs, or 0 for a star with a direction only. */
export const distance = s => num(s.parallax) / num(s.parallax_error) >= 5 ? 1000 / num(s.parallax) : 0;

export const CLASSES = ['SINGLE_EVENT_UNCONFIRMED', 'NOT_A_DIP', 'UNCLASSIFIED', 'TIER_B', 'TIER_A_PARTIAL', 'TIER_A_COMPLETE'];
/** Bits beside the class: a star to visit, distance known to 10 per cent, already known to change. */
export const MARK = { visit: 8, good: 16, known: 32 };
const G = [2, 22], COLOUR = [-1, 6], clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** stars: { id, l, b, pc or 0, g, bpRp or NaN, cls, marks, flags } */
export function packStudy(stars) {
  const order = [...stars].sort((a, b) => (b.pc > 0) - (a.pc > 0) || a.g - b.g || (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
  const n = order.length, placed = order.filter(s => s.pc > 0).length, d = order.slice(0, placed).map(s => s.pc);
  const near = Math.fround(d.reduce((a, b) => Math.min(a, b), Infinity) * .999), far = Math.fround(d.reduce((a, b) => Math.max(a, b), 0) * 1.001);
  const file = Buffer.alloc(32 + 8 * n + 2 * placed);
  file.write('GSTD'); [2, n, placed].forEach((v, i) => file.writeUInt32LE(v, 4 + 4 * i));
  [near, far].forEach((v, i) => file.writeFloatLE(v, 16 + 4 * i));
  [...G, ...COLOUR].forEach((v, i) => file.writeInt8(v, 24 + i));
  const at = { l: 32, b: 32 + 2 * n, pc: 32 + 4 * n, g: 32 + 4 * n + 2 * placed };
  order.forEach((s, i) => {
    file.writeUInt16LE(Math.round(s.l / 360 * 65536) % 65536, at.l + 2 * i);
    file.writeUInt16LE(Math.round((s.b / 180 + .5) * 65535), at.b + 2 * i);
    if (i < placed) file.writeUInt16LE(Math.round(Math.log(s.pc / near) / Math.log(far / near) * 65535), at.pc + 2 * i);
    file[at.g + i] = Math.round(clamp((s.g - G[0]) / (G[1] - G[0]), 0, 1) * 255);
    file[at.g + n + i] = Number.isFinite(s.bpRp) ? Math.round(clamp((s.bpRp - COLOUR[0]) / (COLOUR[1] - COLOUR[0]), 0, 1) * 254) : 255;
    file[at.g + 2 * n + i] = s.cls | s.marks;
    file[at.g + 3 * n + i] = s.flags;
  });
  return file;
}

if (what === 'pack') {
  const archive = join(folder, 'study-stars.csv'), output = new URL('../data/study-stars.bin', import.meta.url), walkable = new URL('../data/walkable_1914_public.json', import.meta.url);
  if (sha(readFileSync(review)) !== 'b3503539ab52ca02452f24bb29eda529e5f9ebb4536720a2f5b5e809059a6896') throw Error('Not the review table of version 1.0.1');
  const run = csv(list), measured = new Map(csv(archive).map(r => [r.source_id, r])), read = new Map(csv(review).map(r => [r.source_id, r]));
  // Set aside before the review because the star is a known pair or changes in a known way.
  const known = r => /^(P_kn_|excluded_triage_step1$|A1_|A2R_|A2V_)/.test(r.followup_bucket);
  const visit = new Map(JSON.parse(readFileSync(walkable, 'utf8')).stars.map(s => [s.source_id, s]));
  const stars = run.map(r => {
    const a = measured.get(r.source_id), w = visit.get(r.source_id), q = a && quality(a), cls = CLASSES.indexOf(r.candidate_class);
    // The page of a star and its point on the map must name the same distance, to the rounding of the page.
    if (w && !(Math.abs(distance(a) - (+w.distance_pc || 0)) <= .006 * distance(a))) throw Error('The app names another distance for ' + r.source_id);
    if (!a || cls < 0 || !(+a.phot_g_mean_mag > 0)) throw Error('Incomplete star ' + r.source_id);
    return { id: r.source_id, l: +a.l, b: +a.b, g: +a.phot_g_mean_mag, bpRp: a.bp_rp === '' ? NaN : +a.bp_rp, cls,
      pc: distance(a),
      marks: (w ? MARK.visit : 0) | (q === 'good' ? MARK.good : 0) | (known(r) ? MARK.known : 0),
      // The bits of the old catalog.bin. 1: core of the review, 8: a story, 32: a fault of the telescope, 64: on the shortlist.
      // The film's sets of 1,066 and 609 stars are not in the published tables. The nearest published sets stand in:
      // 2: 1,144 without a fault, 4: 613 that both readers found worth a closer look.
      flags: (r.in_core_1535 === '1' ? 1 : 0) | (w?.in_1144 ? 2 : 0) | (read.get(r.source_id)?.consensus === 'both_worth' ? 4 : 0) | (w?.is_showcase ? 8 : 0) | (w?.is_artefact ? 32 : 0) | (w?.in_575 ? 64 : 0) };
  });
  const file = packStudy(stars), n = f => stars.filter(f).length;
  if (flag !== '--check') writeFileSync(output, file);
  else if (!file.equals(readFileSync(output))) throw Error('These rows give another file than the one in data/');
  const out = { bytes: file.length, sha256: sha(file), checked: stars.length, placed: n(s => s.pc > 0), within10: n(s => s.marks & MARK.good), directionOnly: n(s => !s.pc),
    toVisit: n(s => s.marks & MARK.visit), toVisitPlaced: n(s => s.marks & MARK.visit && s.pc > 0), stories: n(s => s.flags & 8), storiesPlaced: n(s => s.flags & 8 && s.pc > 0), known: n(s => s.marks & MARK.known),
    classes: Object.fromEntries(CLASSES.map((c, k) => [c, [n(s => s.cls === k), n(s => s.cls === k && s.pc > 0)]])), magnitudes: [Math.min(...stars.map(s => s.g)), Math.max(...stars.map(s => s.g))] };
  console.log(JSON.stringify(out, null, 1));
}

if (what === 'fetch') {
  const all = readFileSync(list, 'utf8').trim().split(/\r?\n/).slice(1).map(r => r.slice(0, r.indexOf(',')));
  if (all.length !== 46337 || !all.every(id => /^\d{12,19}$/.test(id))) throw Error('Unexpected list');
  mkdirSync(folder, { recursive: true });
  // One query for all numbers was cancelled by the archive. They go out in ten parts, and a finished part is kept and not asked for again.
  const votable = ids => `<?xml version="1.0"?>\n<VOTABLE version="1.3" xmlns="http://www.ivoa.net/xml/VOTable/v1.3"><RESOURCE><TABLE><FIELD name="source_id" datatype="long"/><DATA><TABLEDATA>\n${ids.map(i => `<TR><TD>${i}</TD></TR>`).join('\n')}\n</TABLEDATA></DATA></TABLE></RESOURCE></VOTABLE>\n`;
  const columns = ['source_id', 'designation', 'ref_epoch', 'ra', 'dec', 'l', 'b', 'parallax', 'parallax_error', 'parallax_over_error', 'tentative_parallax_bias',
    'astrometric_params', 'nu_eff_used_in_astrometry', 'pseudocolour', 'ecl_lat', 'phot_g_mean_mag', 'bp_rp', 'ruwe'];
  const query = `SELECT ${columns.map(c => 'g.' + c).join(', ')} FROM tap_upload.ids AS u JOIN gaiadr4.gaia_source AS g ON g.source_id = u.source_id`;
  const save = (name, csv, facts) => {
    const rows = csv.trim().split('\n').length - 1;
    writeFileSync(join(folder, name + '.csv'), csv);
    writeFileSync(join(folder, name + '.json'), JSON.stringify({ service: 'https://gea.esac.esa.int/tap-server/tap/async', query, ...facts, rows, bytes: Buffer.byteLength(csv), sha256: sha(csv) }, null, 1) + '\n');
    console.log(new Date().toISOString(), name, rows, 'rows, sha256', sha(csv));
  };
  const run = async (name, ids) => {
    const began = new Date().toISOString(), csv = await ask(query, { name: 'ids', table: votable(ids) });
    save(name, csv, { sent: ids.length + ' source_id', began, ended: new Date().toISOString() });
  };
  const step = Math.ceil(all.length / 10), names = [];
  for (let k = 0; k * step < all.length; k++) {
    const name = `part-${step}-${String(k).padStart(2, '0')}`; names.push(name);
    if (existsSync(join(folder, name + '.json'))) continue;
    await run(name, all.slice(k * step, (k + 1) * step));
    await new Promise(r => setTimeout(r, 5000));
  }
  const text = names.map(n => readFileSync(join(folder, n + '.csv'), 'utf8').trim().split('\n'));
  save('study-stars', [text[0][0], ...text.flatMap(t => t.slice(1))].join('\n') + '\n', { sent: all.length + ' source_id', parts: names.map(n => { const f = JSON.parse(readFileSync(join(folder, n + '.json'), 'utf8')); return { name: n, sent: f.sent, began: f.began, ended: f.ended, rows: f.rows, sha256: f.sha256 }; }) });
}
