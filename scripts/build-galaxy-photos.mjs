// Builds assets/cosmos/galaxy-photos.webp and galaxy-photos.bin from public
// cutouts of the DESI Legacy Imaging Surveys. GALAXY-PHOTOS.md explains every step.
//
//   node scripts/build-galaxy-photos.mjs select RAW [--take=3600]
//   node scripts/build-galaxy-photos.mjs bricks RAW [--pause=1000] [--mb=400]
//   node scripts/build-galaxy-photos.mjs fetch  RAW [--limit=N] [--pause=1000] [--mb=400]
//   node scripts/build-galaxy-photos.mjs tiles  RAW [--limit=N] [--again=1]
//   node scripts/build-galaxy-photos.mjs atlas  RAW [FOLDER] [--quality=88]
//   node scripts/build-galaxy-photos.mjs proof  RAW OUT.jpg [--from=0] [--count=200] [--every=1]
//   node scripts/build-galaxy-photos.mjs sheet  RAW OUT.jpg [--rows=1,2,3]
//
// One run of fetch stops at its budget. Repeat it until it reports 0 places open:
// atlas refuses to write a file while a chosen galaxy has no recorded answer.
//
// atlas also writes galaxy-photo-sources.csv beside this script: the request, the
// day and the SHA-256 of the answer for every picture used. It is not part of
// the site. With FOLDER all three files go there and the repository stays as it is.
//
// RAW is a folder outside the repository. The downloads are untrusted numbers:
// this script only reads them and never runs anything from there.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, gunzipSync, inflateRawSync } from 'node:zlib';
import sharp from 'sharp';
import { PerspectiveCamera, Vector3 } from 'three';
import { CLUSTER_POSITIONS } from '../src/cluster-positions.js';
import { checksum } from '../src/galaxy-photos.js';
import { decodeSurvey } from '../src/survey-catalogue.js';

const [stage, raw, ...rest] = process.argv.slice(2);
const flag = (name, value) => Number(rest.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? value);
const words = rest.filter(a => !a.startsWith('--'));
const root = new URL('..', import.meta.url);
const asset = name => new URL('assets/cosmos/' + name, root);
const hash = data => createHash('sha256').update(data).digest('hex');
const json = name => JSON.parse(fs.readFileSync(path.join(raw, name), 'utf8'));
const save = (name, value) => fs.writeFileSync(path.join(raw, name), JSON.stringify(value));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const median = list => { const s = Float64Array.from(list).sort(); return s.length ? s[s.length >> 1] : 0; };

// ---------------------------------------------------------------- catalogue
// The app stores neither names nor sky coordinates for the 2MRS rows. The
// published table is matched to them exactly, as in build-2mrs-shapes.mjs.
export const TABLE = 'https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_twomassrsc.tdat.gz';
function catalogue() {
  const file = fs.readFileSync(asset('real-galaxies.bin'));
  const survey = decodeSurvey(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), 'RGAL');
  const shapes = fs.readFileSync(asset('2mrs-shapes.bin')).subarray(16);
  const ks = fs.readFileSync(asset('2mrs-ks.bin')).subarray(16);
  const byPosition = new Map(), order = new Map();
  for (let row = 0; row < survey.count; row++) if ((survey.data[4 * row + 3] & 7) === 1) {
    byPosition.set(survey.data.subarray(4 * row, 4 * row + 3).join(), row);
    order.set(row, order.size);
  }
  const rad = Math.PI / 180, step = 600 / 32767, c = 299792.458;
  const direction = (l, b) => [-Math.cos(l * rad) * Math.cos(b * rad), Math.sin(b * rad), Math.sin(l * rad) * Math.cos(b * rad)];
  const distance = z => {
    const n = 128, f = q => 1 / Math.sqrt(.315 * (1 + q) ** 3 + .685);
    let sum = f(0) + f(z);
    for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(i * z / n);
    return sum * z / (3 * n) * (c / 67.4) * 3.26156378;
  };
  const packed = (v, d) => {
    const r = d < 54 ? 60 * (d / 54) ** .55 : 60 + 500 * Math.log(d / 54) / Math.log(46500 / 54);
    return v.map(x => Math.round(x * r / step)).join();
  };
  // Folders from before December 2026 hold the table under its short name.
  const table = [path.basename(TABLE), 'twomassrsc.tdat.gz'].map(name => path.join(raw, name)).find(name => fs.existsSync(name));
  assert(table, 'Save ' + TABLE + ' in ' + raw + ' first');
  const text = gunzipSync(fs.readFileSync(table)).toString('latin1');
  const rows = [];
  for (const line of text.split('<DATA>')[1].split('<END>')[0].trim().split(/\r?\n/)) {
    const a = line.split('|');
    if (+a[24] < 400) continue;
    const v = direction(+a[3], +a[4]), d = distance(+a[24] / c);
    const row = byPosition.get(packed(v, d)) ?? byPosition.get(packed(v, 54 + .28 * (d - 54)));
    assert.notEqual(row, undefined, 'No packed row for ' + a[0]);
    const i = order.get(row);
    // The designation keeps 0.1 seconds of arc. The table columns keep 0.04.
    rows.push({
      row, name: a[0].slice(7), alt: a[28].replaceAll('_', ' '), ra: +a[1], dec: +a[2], lat: +a[4],
      x: survey.data[4 * row] * step, y: survey.data[4 * row + 1] * step, z: survey.data[4 * row + 2] * step,
      a: 2 ** (shapes[4 * i] * .051905126), q: shapes[4 * i + 1], pa: shapes[4 * i + 2],
      type: shapes[4 * i + 3] << 24 >> 24, ks: (ks[3 * i] | ks[3 * i + 1] << 8) / 1000
    });
  }
  assert.equal(new Set(rows.map(r => r.row)).size, 43448);
  return rows;
}

// ---------------------------------------------------------------- selection
// Views that a visitor really gets: the fixed stops, every named cluster,
// a slow turn around the web and the flights between those places.
function views() {
  const list = [], v = (...p) => new Vector3(...p), virgo = v(-221, 3338, -900).multiplyScalar(600 / 32767);
  const web = [v(130, 88, 145), v(-8, 6, -12)];
  const stops = [
    ['web', 8, ...web], ['virgo', 4, v(24, 76, 18), virgo],
    ['virgo_core', 3, virgo.clone().add(v(8.4, 8, 5.7)), virgo],
    ['local_group', 3, v(-16, 12, 48), v(12, -11, 20)]
  ];
  for (const [name, c] of Object.entries(CLUSTER_POSITIONS)) {
    const at = v(c.x, c.y, c.z), away = v(-c.x, -c.y + 12, -c.z + 18).normalize();
    stops.push([name, 1.5, at.clone().addScaledVector(away, 42), at]);
  }
  for (const [name, weight, eye, at] of stops) {
    list.push([name, weight, eye, at]);
    if (name !== 'web') for (const t of [.35, .6, .8, .92])
      list.push([name + ' ' + t, .4, web[0].clone().lerp(eye, t), web[1].clone().lerp(at, t)]);
  }
  for (const scale of [1, .6]) for (let i = 1; i < 12; i++) {
    const turn = web[0].clone().sub(web[1]).multiplyScalar(scale).applyAxisAngle(v(0, 1, 0), i * Math.PI / 6);
    list.push(['turn ' + i + ' ' + scale, .5, turn.add(web[1]), web[1]]);
  }
  return list;
}

// A selection numbers the rows of these tables and repeats their shapes. After any
// change a number can mean another galaxy, so every later stage compares first.
const tables = () => Object.fromEntries(['real-galaxies.bin', '2mrs-shapes.bin', '2mrs-ks.bin'].map(name => [name, hash(fs.readFileSync(asset(name)))]));
function selection() {
  const found = json('selection.json'), now = tables();
  for (const name in now) assert(found.tables?.[name] === now[name], 'The selection belongs to another ' + name + '. Run the stage select again');
  return found;
}
function select() {
  const all = catalogue(), counts = { matched: all.length };
  const measured = all.filter(r => r.a < 2 ** (254.5 * .051905126) && r.q > 0 && r.q < 255 && r.pa < 255 &&
    (r.type >= -7 && r.type <= 9 || r.type === 20));
  counts.measured = measured.length;
  const h = 800, w = 1280, p = new Vector3();
  for (const r of measured) { r.score = 0; r.best = 0; r.web = 0; }
  for (const [name, weight, eye, at] of views()) {
    const camera = new PerspectiveCamera(52, w / h, .01, 5000);
    camera.position.copy(eye); camera.lookAt(at); camera.updateMatrixWorld();
    const focal = .5 * h * camera.projectionMatrix.elements[5];
    for (const r of measured) {
      p.set(r.x, r.y, r.z);
      const range = p.length(), depth = -p.applyMatrix4(camera.matrixWorldInverse).z;
      if (depth < .2) continue;
      p.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(p.x) > 1.03 || Math.abs(p.y) > 1.03) continue;
      // The vertex shader of src/survey-field.js, in CSS pixels.
      const photo = 2 ** (.265754248 * (Math.min(254, Math.round((12000 - 1000 * r.ks) * .031)) / 31 - 1));
      const cue = focal * range * r.a / 206264.806 / depth * clamp(.5 + .48 * photo, .92, 1.55);
      const guide = smooth(.14, .37, cue);
      if (guide < .3) continue;
      const size = Math.min(48, 10 + 28 * cue);
      r.score += weight * guide * size * size;
      r.best = Math.max(r.best, size);
      if (name === 'web') r.web = size;
    }
  }
  const seen = measured.filter(r => r.score > 0).sort((a, b) => b.score - a.score);
  counts.recognisable = seen.length;
  counts.recognisableInWeb = seen.filter(r => r.web).length;
  // The imaging avoids the Milky Way. The nearest giants exceed one cutout.
  const sky = seen.filter(r => Math.abs(r.lat) >= 12);
  counts.awayFromMilkyWay = sky.length;
  const fits = sky.filter(r => r.a <= 1000);
  counts.fitsOneCutout = fits.length;
  const take = fits.slice(0, flag('take', 3600));
  counts.requested = take.length;
  take.forEach((r, i) => { r.tile = i < 24 ? 256 : r.best >= 47.9 && i < 420 || r.best >= 36 && i < 1500 ? 128 : 64; });
  save('selection.json', { counts, tables: tables(), rows: take });
  console.log(counts);
  console.log('Too large:', sky.filter(r => r.a > 1000).map(r => r.alt + ' ' + r.a.toFixed(0)).join(', '));
  for (const n of [500, 1000, 2000, 3000, 3600]) if (take[n - 1]) console.log(n, 'score', take[n - 1].score.toFixed(0), 'best', take[n - 1].best.toFixed(1));
}

// ----------------------------------------------------------------- download
// Documented on https://www.legacysurvey.org/dr11/description/ under "Obtaining
// Images and Raw Data".
const HALF = 3.2; // Half width of a cutout in Ks semi-major axes.
const cutout = r => {
  const size = r.tile * 1.5;
  const scale = Math.max(.262, 2 * HALF * r.a / size);
  return { size, scale, url: 'https://www.legacysurvey.org/viewer/fits-cutout?ra=' + r.ra.toFixed(5) + '&dec=' + r.dec.toFixed(5) +
    '&layer=ls-dr11&pixscale=' + scale.toFixed(3) + '&bands=grz&size=' + size };
};
function fits(buffer) {
  const cards = {};
  let end = 0;
  for (let i = 0; ; i += 80) {
    assert(i + 80 <= buffer.length, 'Unfinished FITS header');
    const card = buffer.toString('latin1', i, i + 80), key = card.slice(0, 8).trim();
    if (key === 'END') { end = Math.ceil((i + 80) / 2880) * 2880; break; }
    if (card[8] === '=') cards[key] = card.slice(10).split(' /')[0].replaceAll("'", '').trim();
  }
  const w = +cards.NAXIS1, h = +cards.NAXIS2, bands = +cards.NAXIS3;
  assert(cards.BITPIX === '-32' && w === h && bands === 3 && buffer.length >= end + 12 * w * h, 'Unexpected FITS layout');
  assert(+cards.CD1_1 < 0 && +cards.CD2_2 > 0, 'Unexpected orientation');
  const data = new Float32Array(3 * w * h);
  for (let i = 0; i < data.length; i++) data[i] = buffer.readFloatBE(end + 4 * i);
  return { size: w, data, version: cards.VERSION, bands: cards.BANDS };
}
// The working copy keeps nanomaggies as inverse hyperbolic sines in 16 bits.
// The step is below one part in a thousand, far under the noise of the sky.
const SOFT = .002, STEP = .0008;
const pack = data => deflateRawSync(Buffer.from(Int16Array.from(data, x => clamp(Math.round(Math.asinh(x / SOFT) / STEP), -32767, 32767)).buffer), { level: 6 });
const unpack = file => {
  const b = inflateRawSync(file), n = new Int16Array(b.buffer, b.byteOffset, b.length / 2);
  return Float32Array.from(n, x => Math.sinh(x * STEP) * SOFT);
};
// Every request leaves one line in requests.jsonl: the row, the address, the
// time, the status, and for a picture the SHA-256 of the FITS answer, the
// SHA-256 of its working copy and the number of pixels without light in each
// band, counted on that copy.
const requests = () => {
  const file = path.join(raw, 'requests.jsonl');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
};
const dark = data => [0, 1, 2].map(b => data.subarray(b * data.length / 3, (b + 1) * data.length / 3).reduce((n, v) => n + (v === 0), 0));
// The only rule for all stages. An entry counts for a row of the catalogue when
// the picture came from the address that this row has today and when the working
// copy on the disk is the one that this request wrote. Returns that copy.
const claims = (r, entry) => entry.row === r.row && entry.url === cutout(r).url && entry.status === 200 && !!entry.copy;
function valid(r, entry) {
  const file = path.join(raw, 'cutouts', r.row + '.bin');
  if (!entry || !claims(r, entry) || !fs.existsSync(file)) return null;
  const copy = fs.readFileSync(file);
  return hash(copy) === entry.copy ? copy : null;
}
// All chosen rows, each with its latest entry that claims a picture.
function chosen() {
  const { rows } = selection(), byRow = new Map(rows.map(r => [r.row, { ...r }]));
  for (const entry of requests()) { const r = byRow.get(entry.row); if (r && claims(r, entry)) r.log = entry; }
  return [...byRow.values()];
}
// Every request goes through here: one at a time, with a pause of at least a
// second and five times as long after an error. Twenty errors in a row, any sign
// of a rate limit or the end of the budget stop the run. A later run continues.
function visitor() {
  const pause = Math.max(1000, flag('pause', 1000)), most = 1e6 * flag('mb', 400), v = { count: 0, bytes: 0, failures: 0, why: '' };
  v.room = size => {
    if (!v.why && v.bytes + size > most) v.why = 'the next answer would pass ' + most / 1e6 + ' MB';
    return !v.why;
  };
  // `use` reads the answer and says whether it was one. What it throws is kept as a note.
  v.ask = async (entry, use) => {
    if (v.count++) await new Promise(resolve => setTimeout(resolve, v.failures ? 5 * pause : pause));
    const t = Date.now();
    let good = false;
    Object.assign(entry, { time: new Date().toISOString(), status: 0 });
    try {
      const response = await fetch(entry.url, { headers: { 'user-agent': 'sky-cutout-research/1.0' }, signal: AbortSignal.timeout(90000), redirect: 'error' });
      entry.status = response.status;
      const body = Buffer.from(await response.arrayBuffer());
      entry.bytes = body.length; v.bytes += body.length;
      good = use(body);
    } catch (error) { entry.note = String(error.message); }
    entry.ms = Date.now() - t;
    v.failures = good ? 0 : v.failures + 1;
    if ([403, 429, 503].includes(entry.status)) v.why = 'status ' + entry.status;
    else if (v.failures >= 20) v.why = '20 errors in a row, the last one ' + (entry.note ?? 'status ' + entry.status);
    return good;
  };
  v.end = (of, text) => {
    if (v.why) { console.log('Stopped:', v.why); process.exitCode = 2; }
    console.log('Finished', v.count, 'of', of, 'requests,', v.bytes, 'bytes,', text);
  };
  return v;
}

// The survey keeps its images in bricks of a quarter of a degree: one folder for
// each brick, below one for each whole degree of right ascension. The folders
// are described on https://www.legacysurvey.org/dr11/files/. A place without a
// brick has no image. The server of the cutouts answers there with a blank
// picture or with an error, and an error alone could also be a fault.
const STORE = 'https://portal.nersc.gov/cfs/cosmo/data/legacysurvey/dr11/';
// Half the width of a brick in right ascension, at most. It grows towards the poles.
const halfBrick = dec => .125 / Math.cos(dec * Math.PI / 180);
// The viewer shows the northern telescopes above this line and north of the Milky Way.
// A brick near a pole is wider than one degree, so all the folders count in which the
// middle of a brick around this place can lie, also across 0 hours. The widest one
// stands in the last row towards the pole that still reaches the place.
function folders(r) {
  const wide = halfBrick(Math.min(89.9, Math.abs(r.dec) + .126));
  const first = Math.floor(r.ra - wide), last = Math.min(first + 359, Math.floor(r.ra + wide));
  return Array.from({ length: last - first + 1 }, (_, i) => (r.dec >= 32.375 && r.lat > 0 ? 'north' : 'south') +
    '/coadd/' + String((first + i + 360) % 360).padStart(3, '0') + '/');
}
const listings = () => new Map(fs.existsSync(path.join(raw, 'bricks.json')) ? json('bricks.json').map(l => [l.url, l]) : []);
// True, false, or undefined while a folder has not been read. The names give the
// middle of a brick, cut to a tenth of a degree. Its own row decides how far it
// reaches, and its edge counts as inside.
function covered(r, known) {
  const lists = folders(r).map(f => known.get(STORE + f));
  if (lists.includes(undefined)) return undefined;
  return lists.some(l => l.bricks.some(name => {
    const dec = (name[4] === 'm' ? -1 : 1) * Math.round(4 * (Number(name.slice(5)) / 10 + .025)) / 4;
    const east = ((r.ra - Number(name.slice(0, 4)) / 10 - .05) % 360 + 540) % 360 - 180;
    return Math.abs(r.dec - dec) <= .126 && Math.abs(east) <= halfBrick(dec) + .05;
  }));
}
// The answered places: a row has its own valid picture, or the survey has no brick
// there. Everything else is open, an error included, and a run has to come back.
const open = (r, known) => !valid(r, r.log) && covered(r, known) !== false;
const again = 'Repeat the stages bricks and fetch until fetch names no open place, then run tiles';
async function bricks() {
  const known = listings(), v = visitor();
  const need = [...new Set(chosen().filter(r => !valid(r, r.log)).flatMap(folders))].map(f => STORE + f).filter(url => !known.has(url)).sort();
  for (const url of need) {
    if (!v.room(1.5e5)) break;
    const entry = { url };
    // A degree without a folder has no brick at all.
    if (await v.ask(entry, body => {
      if (entry.status === 200) assert(body.includes('Index of '), 'Not a list of folders');
      entry.sha256 = hash(body);
      entry.bricks = entry.status === 200 ? [...new Set(body.toString('latin1').match(/\b\d{4}[pm]\d{3}(?=\/")/g) ?? [])] : [];
      return entry.status === 200 || entry.status === 404;
    })) known.set(url, entry);
    save('bricks.json', [...known.values()]);
    if (v.why) break;
  }
  v.end(need.length, known.size + ' folders known');
}

async function fetchAll() {
  const folder = path.join(raw, 'cutouts'), asked = new Map(), known = listings(), v = visitor();
  fs.mkdirSync(folder, { recursive: true });
  for (const entry of requests()) asked.set(entry.url, (asked.get(entry.url) ?? 0) + 1);
  const without = chosen().map((r, i) => ({ ...r, i })).filter(r => !valid(r, r.log)), missing = without.filter(r => r.i < flag('limit', 1e9));
  // Only the own picture of a galaxy or its own brick says whether its place
  // lies in the images. After an error a galaxy is asked for again, behind those
  // that were asked for less often.
  const tries = r => asked.get(cutout(r).url) ?? 0;
  const queue = missing.filter(r => covered(r, known) !== false).sort((a, b) => tries(a) - tries(b));
  let pictures = 0;
  for (const r of queue) {
    const { url, size, scale } = cutout(r), entry = { row: r.row, name: r.name, url };
    if (!v.room(12 * size * size + 5760)) break;
    if (await v.ask(entry, body => {
      if (entry.status !== 200) return false;
      const image = fits(body), copy = pack(image.data);
      assert.equal(image.size, size);
      // The file first: a run that ends here leaves no entry for it.
      fs.writeFileSync(path.join(folder, r.row + '.bin'), copy);
      Object.assign(entry, { sha256: hash(body), version: image.version, size, scale: +scale.toFixed(3), dark: dark(unpack(copy)), copy: hash(copy) });
      return true;
    })) pictures++;
    fs.appendFileSync(path.join(raw, 'requests.jsonl'), JSON.stringify(entry) + '\n');
    if (v.count % 50 === 0) console.log(v.count, 'requests', (v.bytes / 1e6).toFixed(0) + ' MB');
    if (v.why) break;
  }
  const left = without.filter(r => covered(r, known) !== false).length - pictures;
  v.end(queue.length, pictures + ' pictures, ' + (missing.length - queue.length) + ' places without images not asked for, ' + left + ' places open');
  if (left) console.log(again);
}

// ------------------------------------------------------------------- tiles
// One cutout becomes one square tile. Its horizontal axis is the published
// major axis and its vertical axis is that axis turned towards the short one,
// exactly as the vertex shader builds them, so a photograph drawn at the
// survey origin has the orientation of the sky.
const SATURATION = 2.3, CURVE = .9, CRISP = 1.1;
const BANDS = [2.1, 3.35, 6.4]; // z, r and g as red, green and blue.
function sample(field, size, x, y) {
  x = clamp(x, 0, size - 1.001); y = clamp(y, 0, size - 1.001);
  const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * size + i;
  return (field[k] * (1 - u) + field[k + 1] * u) * (1 - v) + (field[k + size] * (1 - u) + field[k + size + 1] * u) * v;
}
function blur(field, size, radius) {
  if (radius < 1) return field;
  let from = field;
  for (const [along, across] of [[1, size], [size, 1]]) {
    const to = new Float32Array(size * size);
    for (let line = 0; line < size; line++) {
      const first = line * across;
      let sum = 0, n = 0;
      for (let t = 0; t < radius; t++) { sum += from[first + t * along]; n++; }
      for (let t = 0; t < size; t++) {
        if (t + radius < size) { sum += from[first + (t + radius) * along]; n++; }
        if (t - radius > 0) { sum -= from[first + (t - radius - 1) * along]; n--; }
        to[first + t * along] = sum / n;
      }
    }
    from = to;
  }
  return from;
}
function prepare(r, dataIn) {
  const N = cutout(r).size, n2 = N * N, unit = cutout(r).scale / r.a, middle = (N - 1) / 2;
  const angle = Math.PI * r.pa / 254, c = Math.cos(angle), s = Math.sin(angle), q = clamp(r.q / 254, .16, 1);
  // Red, green, blue in one linear unit. The rows run from south to north.
  const rgb = [2, 1, 0].map((b, k) => Float32Array.from(dataIn.subarray(b * n2, b * n2 + n2), v => v * BANDS[k]));
  // The catalogue position can sit a pixel beside the optical nucleus. The turn
  // by 180 degrees needs the nucleus itself, so move it to the exact centre.
  {
    const box = Math.max(2, Math.round(.16 / unit)), near = blur(rgb[1], N, Math.max(1, Math.round(.03 / unit)));
    let best = -1, bx = middle, by = middle;
    for (let j = Math.floor(middle - box); j <= Math.ceil(middle + box); j++) for (let i = Math.floor(middle - box); i <= Math.ceil(middle + box); i++)
      if (near[j * N + i] > best) { best = near[j * N + i]; bx = i; by = j; }
    let sx = 0, sy = 0, sum = 0;
    const span = Math.max(2, Math.round(.06 / unit));
    for (let j = by - span; j <= by + span; j++) for (let i = bx - span; i <= bx + span; i++) {
      const v = Math.max(0, near[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)] - .6 * best);
      sx += v * i; sy += v * j; sum += v;
    }
    const dx = sum ? sx / sum - middle : 0, dy = sum ? sy / sum - middle : 0;
    if (best > 0 && Math.hypot(dx, dy) * unit < .11) for (const band of rgb) {
      const old = Float32Array.from(band);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) band[j * N + i] = sample(old, N, i + dx, j + dy);
    }
  }
  // Elliptical radius of every pixel in semi-major axes.
  const radius = new Float32Array(n2), soft = clamp(q * 1.15, .3, 1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const east = (middle - i) * unit, north = (j - middle) * unit;
    const u = north * c + east * s, v = east * c - north * s;
    radius[j * N + i] = Math.hypot(u, v / soft);
  }
  // Sky and noise from the outer frame, with three rounds of clipping.
  const outer = [];
  for (let i = 0; i < n2; i++) if (radius[i] > 2.7) outer.push(i);
  const noise = [], skies = [];
  for (const band of rgb) {
    let list = outer.map(i => band[i]), sky = 0, sigma = 0;
    for (let round = 0; round < 4; round++) {
      sky = median(list);
      sigma = 1.4826 * median(list.map(v => Math.abs(v - sky))) + 1e-7;
      list = list.filter(v => v > sky - 3 * sigma && v < sky + 2.2 * sigma);
    }
    for (let i = 0; i < n2; i++) band[i] -= sky;
    noise.push(sigma); skies.push(sky);
  }
  // In many northern pictures the reddest band looks too faint for a galaxy. Where
  // the middle band exceeds the mean of both others, red is reconstructed from
  // the other two bands. This is a heuristic: a galaxy can meet the rule by its
  // own colour. GALAXY-PHOTOS.md gives the likely number of false alarms.
  const total = rgb.map(b => { let t = 0; for (let i = 0; i < n2; i++) if (Math.hypot(i % N - middle, (i / N | 0) - middle) * unit < .9 * Math.sqrt(q)) t += b[i]; return t; });
  const twoBands = total[1] > 1.016 * Math.sqrt(Math.max(0, total[0]) * total[2]);
  if (twoBands) {
    const a = blur(rgb[1], N, Math.round(1.5 * N / 96)), b = blur(rgb[2], N, Math.round(1.5 * N / 96));
    for (let i = 0; i < n2; i++) rgb[0][i] = rgb[1][i] * clamp(1.08 * Math.max(a[i], noise[1]) / Math.max(b[i], noise[2]), .7, 2);
    noise[0] = noise[1]; skies[0] = 0;
  }
  // Gaps between detectors leave one band without light or noise while the others
  // go on. Fill that band from the others with the mean colour at that radius.
  const rings = Array.from({ length: 48 }, () => []);
  for (let i = 0; i < n2; i++) if (radius[i] < 4) rings[Math.min(47, radius[i] * 12 | 0)].push(i);
  const typical = band => rings.map(l => median(l.map(i => band[i])));
  const shade = rgb.map(typical);
  for (let k = 0; k < 48; k++) { const m = (shade[0][k] + shade[1][k] + shade[2][k]) / 3; for (const l of shade) l[k] = Math.max(l[k], .35 * m); }
  const gaps = rgb.map((b, k) => {
    const still = new Float32Array(n2);
    for (let i = 0; i < n2; i++) {
      const at = Math.min(47, radius[i] * 12 | 0);
      const others = [0, 1, 2].filter(o => o !== k).map(o => rgb[o][i] / Math.max(shade[o][at], noise[o]));
      still[i] = Math.abs(b[i] + skies[k]) < .12 * noise[k] ||
        Math.max(...[0, 1, 2].map(o => rgb[o][i] / noise[o])) > 8 && b[i] / Math.max(shade[k][at], noise[k]) < .16 * Math.max(...others) ? 1 : 0;
    }
    return blur(Float32Array.from(blur(still, N, 1), v => v > .6 ? 1 : 0), N, 2);
  });
  const missing = new Uint8Array(n2);
  if (gaps.some(g => g.some(v => v > 0))) {
    const mean = rgb.map((b, k) => {
      const l = Array.from({ length: 48 }, () => []);
      for (let i = 0; i < n2; i++) if (radius[i] < 4 && !gaps[k][i]) l[Math.min(47, radius[i] * 12 | 0)].push(b[i]);
      return l.map(v => median(v));
    });
    for (let i = 0; i < n2; i++) {
      const bad = [0, 1, 2].filter(k => gaps[k][i] > 0), good = [1, 2, 0].filter(k => !gaps[k][i]);
      if (!bad.length) continue;
      if (!good.length) { missing[i] = 1; continue; }
      const k = Math.min(47, radius[i] * 12 | 0), from = good[0];
      for (const b of bad) rgb[b][i] = rgb[from][i] * clamp(mean[b][k] / Math.max(mean[from][k], noise[from]), 0, 3);
    }
  }
  const light = new Float32Array(n2);
  for (let i = 0; i < n2; i++) light[i] = (rgb[0][i] + rgb[1][i] + rgb[2][i]) / 3;
  const sigma = Math.hypot(...noise) / 3;
  // Foreground stars and neighbours usually stand on one side only. A pixel is
  // replaced by its partner across the nucleus when it is far brighter than the
  // partner and than the typical light at its radius. Most arms and dust stay.
  const profile = typical(light);
  const ring = x => { const t = clamp(x * 12 - .5, 0, 46.999), i = t | 0; return profile[i] + (profile[i + 1] - profile[i]) * (t - i); };
  const calm = blur(light, N, 1), wide = blur(light, N, Math.max(3, N / 24 | 0));
  // An intruder needs a narrow peak that has no equal across the nucleus. Inside
  // 1.7 elliptical radii a peak bluer than its surroundings can be a young star
  // cluster, so it must be brighter to be replaced. This is a heuristic: a star in
  // front can stay, and a real cluster can go. A round galaxy of an early type is
  // smooth, so there a weaker peak is enough and its colour does not count.
  const even = r.type <= 0 && q > .5, dusty = !even && q < .5, grain = N / 96;
  const mask = new Float32Array(n2), limit = new Float32Array(n2), seeds = [];
  for (let i = 0; i < n2; i++) {
    const rr = radius[i], inside = smooth(1.5, .5, rr);
    mask[i] = missing[i];
    limit[i] = rr < .1 ? 1e9 : (even ? 1.06 : dusty ? 1.3 + .4 * inside : 1.2 + .3 * inside) * Math.max(calm[n2 - 1 - i], ring(rr), 0) + 2 * sigma;
  }
  for (const [reach, field] of [[2, light], [Math.max(3, Math.round(3 * grain)), calm], [Math.round(6 * grain), blur(light, N, Math.max(1, Math.round(1.5 * grain)))]])
    for (let y = reach; y < N - reach; y++) for (let x = reach; x < N - reach; x++) {
      const i = y * N + x, rr = radius[i], flat = Math.hypot(x - middle, y - middle) * unit;
      if (mask[i] || rr < .14 || flat < .1 || field[i] < 4 * sigma) continue;
      const partner = Math.max(field[n2 - 1 - i], 0);
      if (field[i] < 1.18 * partner + 3 * sigma) continue;
      const circle = [];
      let warm = 0;
      for (let t = 0; t < 12; t++) {
        const o = i + Math.round(reach * Math.sin(t * Math.PI / 6)) * N + Math.round(reach * Math.cos(t * Math.PI / 6));
        circle.push(field[o]); warm += rgb[0][o] / Math.max(rgb[2][o], sigma) / 12;
      }
      // Nearly every point around it must be fainter. A ridge or an arm goes on.
      const around = Math.max(0, circle.sort((a, b) => a - b)[10]);
      const blue = rgb[0][i] / Math.max(rgb[2][i], sigma) < .94 * warm && rr < 1.7;
      const factor = (even ? 1.04 : blue ? 1.9 : 1.14) + (even ? .1 : .6) * smooth(.4, .15, flat);
      if (field[i] > factor * around + 4 * sigma) seeds.push([i, clamp(Math.round(grain * (1.5 + 1.6 * Math.log2(field[i] / Math.max(limit[i], sigma)))), 1, Math.round(16 * grain))]);
    }
  // Follow each intruder outwards until its light joins that of the galaxy.
  const left = new Uint8Array(n2);
  for (const [i, d] of seeds) { mask[i] = 1; left[i] = Math.max(left[i], d); }
  for (let queue = seeds.map(v => v[0]); queue.length;) {
    const next = [];
    for (const i of queue) {
      const x = i % N, d = left[i] - 1;
      if (d < 1) continue;
      for (const o of [x ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N])
        if (o >= 0 && o < n2 && left[o] < d && calm[o] > limit[o]) { mask[o] = 1; left[o] = d; next.push(o); }
    }
    queue = next;
  }
  const grow = blur(mask, N, 1);
  for (let i = 0; i < n2; i++) grow[i] = clamp(grow[i] * 4, 0, 1);
  // Fill each group of masked pixels with the light across the nucleus, shifted
  // by a smooth membrane so that it meets its surroundings without a seam. Small
  // groups, and groups with a masked partner, get the membrane alone.
  let replaced = 0, body = 0, lost = 0;
  const clean = rgb.map(b => Float32Array.from(b)), seen = new Uint8Array(n2);
  const label = new Int32Array(n2), value = new Float32Array(n2);
  for (let i = 0; i < n2; i++) if (radius[i] < 1.2) { body++; replaced += mask[i] > 0; }
  const holeMask = Uint8Array.from(grow, v => v > .12 ? 1 : 0);
  const smoothRing = (shades, x) => { const t = clamp(x * 12 - .5, 0, 46.999), i = t | 0; return shades[i] + (shades[i + 1] - shades[i]) * (t - i); };
  const calmShade = rgb.map(band => {
    const l = rings.map(ringOf => median(ringOf.filter(i => !holeMask[i]).map(i => band[i])));
    return l.map((v, k) => v || l[k - 1] || 0);
  });
  let crowd = 0, frame = 0;
  for (let i = 0; i < n2; i++) if (radius[i] > 1.2 && radius[i] < 2.6) { frame++; crowd += holeMask[i]; }
  for (let start = 0; start < n2; start++) {
    if (!holeMask[start] || seen[start]) continue;
    const group = [start];
    seen[start] = 1;
    for (let g = 0; g < group.length; g++) {
      const i = group[g], x = i % N;
      for (const o of [x ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) if (o >= 0 && o < n2 && holeMask[o] && !seen[o]) { seen[o] = 1; group.push(o); }
    }
    if (group.every(i => radius[i] > 2.6)) continue;
    const large = group.length > 40 * grain * grain, mirror = large && !even && group.filter(i => holeMask[n2 - 1 - i]).length < .1 * group.length;
    if (!mirror && group.length > 60 * grain * grain) lost += group.filter(i => radius[i] < 1.2).length;
    // The four neighbours of every pixel; the edge of the cutout repeats itself.
    const around = new Int32Array(4 * group.length), count = group.length;
    for (let g = 0; g < count; g++) {
      const i = group[g], x = i % N;
      around.set([x ? i - 1 : i + 1, x < N - 1 ? i + 1 : i - 1, i >= N ? i - N : i + N, i < n2 - N ? i + N : i - N], 4 * g);
      label[i] = start + 1;
    }
    for (let b = 0; b < 3; b++) {
      const base = i => mirror ? rgb[b][n2 - 1 - i] : large ? smoothRing(calmShade[b], radius[i]) : 0;
      let edgeSum = 0, edgeCount = 0;
      for (const o of around) if (label[o] !== start + 1) { value[o] = rgb[b][o] - base(o); edgeSum += value[o]; edgeCount++; }
      for (const i of group) value[i] = edgeCount ? edgeSum / edgeCount : 0;
      for (let t = 0, turns = Math.min(120, 10 + 3 * Math.sqrt(count)); t < turns; t++) for (let n = 0; n < count; n++) {
        const g = t % 2 ? count - 1 - n : n, i = group[g], k = 4 * g;
        value[i] += 1.6 * ((value[around[k]] + value[around[k + 1]] + value[around[k + 2]] + value[around[k + 3]]) / 4 - value[i]);
      }
      for (const i of group) clean[b][i] = value[i] + base(i);
    }
  }
  // A saturated nucleus loses its red bands. Give it the colour next to it.
  const near = [0, 1, 2].map(b => median(Array.from(radius.keys()).filter(i => radius[i] > .1 && radius[i] < .2).map(i => clean[b][i])));
  for (let i = 0; i < n2; i++) if (radius[i] < .16) {
    const v = [0, 1, 2].map(b => clean[b][i] / near[b]), top = Math.max(...v);
    if (v[2] === top && Math.min(v[0], v[1]) < .86 * top || v[1] === top && v[0] < .86 * top) for (let b = 0; b < 3; b++) clean[b][i] = near[b] * top;
  }
  // A pixel whose colour is far from every neighbour lost or gained one band.
  // It keeps its middle value and takes the median colour around it.
  {
    const span = Math.max(2, Math.round(2 * grain)), ratio = [0, 1, 2].map(() => new Float32Array(n2));
    for (let i = 0; i < n2; i++) { const L = Math.max((clean[0][i] + clean[1][i] + clean[2][i]) / 3, sigma); for (let b = 0; b < 3; b++) ratio[b][i] = clean[b][i] / L; }
    for (let y = span; y < N - span; y++) for (let x = span; x < N - span; x++) {
      const i = y * N + x;
      if (radius[i] > 2.2 || light[i] < 3 * sigma) continue;
      const mid = ratio.map(l => { const near = []; for (let b = -span; b <= span; b += span / 2) for (let a = -span; a <= span; a += span / 2) near.push(l[i + Math.round(b) * N + Math.round(a)]); return median(near); });
      const t = [0, 1, 2].map(b => clean[b][i] / Math.max(mid[b], .05)).sort((a, b) => a - b);
      if (t[0] < .62 * t[2]) for (let b = 0; b < 3; b++) clean[b][i] = t[1] * mid[b];
    }
  }
  // Light on one side only, after all repairs: a large neighbour in the frame.
  let uneven = 0, even180 = 0;
  for (let i = 0; i < n2; i++) if (radius[i] > .9 && radius[i] < 1.9) {
    const a = clean[1][i], b = clean[1][n2 - 1 - i];
    uneven += Math.abs(a - b); even180 += Math.abs(a) + Math.abs(b);
  }
  // The tile ends where the mean light has fallen into the sky.
  const inner = [];
  for (let i = 0; i < n2; i++) if (radius[i] < 1) inner.push(Math.max(0, (clean[0][i] + clean[1][i] + clean[2][i]) / 3));
  const mean = inner.reduce((a, b) => a + b, 0) / inner.length;
  const cleaned = clean.map(typical), cleanProfile = cleaned[0].map((v, k) => (v + cleaned[1][k] + cleaned[2][k]) / 3);
  let edge = 47;
  while (edge > 14 && cleanProfile[edge] < Math.max(.04 * mean, .35 * sigma)) edge--;
  const reach = clamp((edge + 1.5) / 12, 1.4, 2.15);
  // The light at the rim becomes black, so no disc of haze has an outline.
  const rim = Math.max(0, cleanProfile[Math.min(47, reach * 10.8 | 0)]);
  const size = r.tile, out = new Float32Array(3 * size * size), sub = 3;
  const oval = clamp(q * 1.25 + .06, .34, 1);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sum = [0, 0, 0];
    for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) {
      const u = ((x + (a + .5) / sub) / size * 2 - 1) * reach, v = ((y + (b + .5) / sub) / size * 2 - 1) * reach;
      const north = u * c - v * s, east = u * s + v * c;
      const i = middle - east / unit, j = middle + north / unit;
      for (let k = 0; k < 3; k++) sum[k] += sample(clean[k], N, i, j);
    }
    const u = (x + .5) / size * 2 - 1, v = (y + .5) / size * 2 - 1;
    const rho = Math.hypot(u, v / oval), fade = r.type <= 0 ? Math.max(0, 1 - rho * rho) ** 1.7 : smooth(1, .62, rho);
    for (let k = 0; k < 3; k++) out[3 * (y * size + x) + k] = sum[k] / (sub * sub) * fade;
  }
  // One stretch for every galaxy: the mean light inside the published ellipse
  // sets the exposure, and the brightness alone is compressed. The three
  // bands keep their measured ratios.
  const tint = [0, 1, 2].map(k => { let t = 0; for (let i = 0; i < n2; i++) if (radius[i] < 1) t += clean[k][i]; return t / inner.length / mean; });
  // Arms, bars and dust lanes gain contrast against their surroundings in the
  // same picture. The gain fades where the sky noise takes over.
  const image = new Float32Array(out.length), black = (.8 * rim + .3 * sigma) / mean;
  const shape = Float32Array.from({ length: size * size }, (_, i) => Math.asinh(CURVE * Math.max(0, (out[3 * i] + out[3 * i + 1] + out[3 * i + 2]) / 3 / mean - black)));
  const around = blur(blur(shape, size, Math.max(1, Math.round(size / 24))), size, Math.max(1, Math.round(size / 24)));
  let peak = 0;
  for (let i = 0; i < size * size; i++) {
    const v = [0, 1, 2].map(k => out[3 * i + k]), I = (v[0] + v[1] + v[2]) / 3 / mean;
    if (I <= black) continue;
    const local = 1 + CRISP * (I - black) / (I - black + .25) * (clamp(shape[i] / around[i], .6, 1.5) - 1);
    const f = local * shape[i] / Math.asinh(CURVE * 14) / (I * mean), L = I * mean * f;
    // The faintest light has too much noise for a colour of its own.
    const own = (I - black) / (I - black + (r.type <= 2 ? .2 : .1)) * smooth(.5, .8, v[0] / (I * mean) / tint[0]);
    const chroma = [0, 1, 2].map(k => own * v[k] / (I * mean) + (1 - own) * tint[k] - 1);
    // Strong colours are raised less than faint ones, so none runs into its limit.
    const gain = SATURATION / (1 + Math.max(...chroma.map(Math.abs)));
    for (let k = 0; k < 3; k++) image[3 * i + k] = L * Math.max(.22, 1 + gain * chroma[k]);
    peak = Math.max(peak, I);
  }
  const central = median(Array.from(light.keys()).filter(i => radius[i] < .15).map(i => light[i]));
  return { image, size, reach, stats: { snr: mean / sigma, replaced: replaced / body, lost: lost / body, crowd: crowd / frame, uneven: uneven / even180, two: +twoBands, bands: total.map(v => +v.toPrecision(4)), central: central / mean, peak,
    colour: tint } };
}
const encode = v => Math.round(255 * clamp(v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055, 0, 1));

async function sheet() {
  const cell = flag('cell', 96), across = flag('across', 16), out = words[0], list = [];
  const only = rest.find(a => a.startsWith('--rows='))?.slice(7).split(',').map(Number);
  const all = chosen().filter(r => r.log && !reasons['gap in the survey'](coverage(r))).filter(r => only ? only.includes(r.row) : true);
  for (const r of all.slice(flag('from', 0), flag('from', 0) + flag('count', 200))) {
    const t = prepare(r, unpack(copyOf(r)));
    const rgb = Buffer.from(Array.from(t.image, encode));
    const px = await sharp(rgb, { raw: { width: t.size, height: t.size, channels: 3 } }).resize(cell, cell, { kernel: 'cubic' }).png().toBuffer();
    const label = '<svg width="' + cell + '" height="14"><text x="2" y="11" font-size="10" fill="#8a8" font-family="Arial">' + r.row + ' ' + t.stats.snr.toFixed(1) + '/' + (100 * t.stats.replaced).toFixed(0) + '</text></svg>';
    list.push({ px, label: Buffer.from(label), text: [r.row, r.name, r.alt, 'T' + r.type, 'a' + r.a.toFixed(0), 'q' + (r.q / 254).toFixed(2), 'reach' + t.reach.toFixed(2), JSON.stringify(t.stats, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v)].join(' ') });
  }
  const high = Math.ceil(list.length / across);
  const parts = list.flatMap((t, i) => [
    { input: t.px, left: i % across * cell, top: (i / across | 0) * cell },
    ...(flag('labels', 1) ? [{ input: t.label, left: i % across * cell, top: (i / across | 0) * cell + cell - 14 }] : [])]);
  await sharp({ create: { width: across * cell, height: high * cell, channels: 3, background: '#000' } }).composite(parts).jpeg({ quality: 92 }).toFile(out);
  if (flag('list', 0)) console.log(list.map(t => t.text).join('\n'));
}

// ------------------------------------------------------------------- tiles
// Judged by eye on the contact sheets, by the 2MASS name. The numbers below miss these.
const DROP = new Set(`
  12265062+0935028 12592127-1502318 06521236+7425372 09121949-2410213 10470999+7250228 11392237+5616146 14401087-4418526
  23190480-0829065 22472215-6503305 08491187+6013160 13002762-4043509 14420688-0900339 11254578-4808301 12572192-3021485
  16054458+1612118 11343752-0938475 13354968-2913487 12405626+2927564 15495732+2048186 06454530-5532026 12440527-3412073
  11242078-3500593 12260980-3907264 17561860+1849005 08553653-0311019 14023314-3323577 17374387-6343466 12444906-4042512
  10513369-3528311 12054008+2033201 13535843-2737234 10143487-2741339 11283132+5833417 04591738-1107071`.trim().split(/\s+/));
const reasons = {
  'outside the images': t => t.empty === 1 && t.blank,
  'gap in the survey': t => t.empty >= .02,
  'faint against the sky': t => t.snr < 3,
  'large repaired area': t => t.replaced > .3 || t.lost > .25,
  'crowded field': t => t.crowd > .7,
  'neighbour on one side': t => t.uneven > .6,
  'bright star or broken band': t => t.colour[0] > 1.4 || t.colour[0] < .72 || t.colour[2] > 1.5 || t.colour[2] < .32 || t.central < 1,
  'rejected by eye': t => DROP.has(t.name)
};
const verdict = t => Object.keys(reasons).find(k => reasons[k](t)) ?? '';

// A band without light in one part of the frame, as a share of the frame. It
// always comes from the log entry. The list of tiles only repeats it.
const coverage = r => {
  const n = cutout(r).size ** 2;
  return { empty: Math.max(...r.log.dark) / n, blank: r.log.dark.every(k => k === n) };
};
const copyOf = r => {
  const copy = valid(r, r.log);
  assert(copy, 'Row ' + r.row + ' has another cutout than its log entry. Run the stage fetch again');
  return copy;
};
// A finished tile belongs to one answer of the survey, one shape in the catalogue
// and one size. Returns its pixels while all of that still holds.
const origin = r => [r.log.sha256, r.log.copy, r.tile, r.a, r.q, r.pa, r.type].join(' ');
function finished(t, r) {
  if (t?.origin !== origin(r)) return null;
  if (!t.size) return coverage(r).empty < .02 ? null : Buffer.alloc(0);
  const file = path.join(raw, 'tiles', r.row + '.rgb'), pixels = fs.existsSync(file) && fs.readFileSync(file);
  return pixels && hash(pixels) === t.pixels ? pixels : null;
}

// Square roots in eight bits: red, green and blue of every tile.
function tiles() {
  const folder = path.join(raw, 'tiles'), file = path.join(raw, 'tiles.json');
  fs.mkdirSync(folder, { recursive: true });
  const known = new Map(fs.existsSync(file) && !flag('again', 0) ? json('tiles.json').map(t => [t.row, t]) : []);
  const all = chosen(), list = [], started = Date.now();
  let fresh = 0;
  for (const r of all.filter(r => r.log).slice(0, flag('limit', 1e9))) {
    const copy = copyOf(r);
    let t = known.get(r.row);
    if (!finished(t, r)) {
      t = { row: r.row, origin: origin(r), ...coverage(r) };
      if (t.empty < .02) {
        const made = prepare(r, unpack(copy)), pixels = Buffer.from(Array.from(made.image, v => Math.round(255 * Math.sqrt(clamp(v, 0, 1)))));
        fs.writeFileSync(path.join(folder, r.row + '.rgb'), pixels);
        t = { ...t, size: made.size, reach: +made.reach.toFixed(3), pixels: hash(pixels), ...made.stats };
      }
      fresh++;
    }
    list.push({ ...t, ...coverage(r) });
  }
  save('tiles.json', list);
  const folders = listings(), left = all.filter(r => !r.log && open(r, folders)).length;
  console.log(list.length, 'tiles,', fresh, 'new,', left, 'places open,', ((Date.now() - started) / 1000).toFixed(0), 's');
  if (left) console.log(again);
}

// ------------------------------------------------------------------- atlas
const WIDTH = 4096, HEIGHT = 3584, UNIT = 32;
const halve = (px, n) => {
  const out = Buffer.alloc(3 * n * n / 4);
  for (let y = 0; y < n / 2; y++) for (let x = 0; x < n / 2; x++) for (let k = 0; k < 3; k++) {
    let sum = 0;
    for (const o of [0, 1, n, n + 1]) sum += px[3 * (2 * y * n + 2 * x + o) + k] ** 2;
    out[3 * (y * n / 2 + x) + k] = Math.round(Math.sqrt(sum / 4));
  }
  return out;
};
async function atlas() {
  const { counts } = selection(), made = new Map(json('tiles.json').map(t => [t.row, t])), known = listings(), all = chosen(), lost = {}, use = [], left = [];
  const lose = why => { lost[why] = (lost[why] ?? 0) + 1; };
  // Every row is checked here, before the first file is written. None may be
  // left out without a recorded reason.
  for (const r of all) {
    const t = made.get(r.row);
    let why = 'outside the images';
    if (t || r.log) {
      assert(valid(r, r.log), 'Row ' + r.row + ' has no valid log entry for its cutout. Run the stages fetch and tiles again');
      const pixels = finished(t, r);
      assert(pixels, 'Row ' + r.row + ' has a tile from another cutout or none. Run the stage tiles again');
      why = verdict({ ...t, ...coverage(r), name: r.name });
      if (!why) use.push({ ...r, ...t, pixels });
    } else if (open(r, known)) left.push(r.row);
    if (why) lose(why);
  }
  assert(!left.length, left.length + ' of ' + all.length + ' chosen galaxies have neither a picture nor a recorded place without images: row ' + left.slice(0, 10).join(', ') + (left.length > 10 ? ' and more' : '') + '. ' + again);
  // The largest symbols keep 256 or 128 pixels. The least visible ones share
  // what is left of the atlas with 64 or 32 pixels.
  const cells = WIDTH * HEIGHT / UNIT ** 2, cost = n => (n / UNIT) ** 2;
  let spent = use.reduce((sum, t) => sum + cost(t.size), 0);
  for (let i = use.length - 1; i >= 0 && spent > cells; i--) if (use[i].size === 64) { use[i].size = 32; use[i].half = true; spent -= 3; }
  const small = use.filter(t => t.size === 32).length;
  while (spent > cells) { spent -= cost(use.pop().size); lose('no room in the atlas'); }
  assert.equal(use.length + Object.values(lost).reduce((a, b) => a + b, 0), all.length);
  // Tiles sit on a grid of their own size, so every mip level of a tile stays
  // inside it. The light ends before the edge, which keeps the borders black.
  const place = [...use].sort((a, b) => b.size - a.size);
  const pixels = Buffer.alloc(3 * WIDTH * HEIGHT), mask = new Uint8Array(cells), across = WIDTH / UNIT;
  let cursor = 0, last = 0;
  for (const t of place) {
    const n = t.size / UNIT;
    if (n !== last) { cursor = 0; last = n; }
    for (; ; cursor++) {
      const x = cursor % (across / n) * n, y = Math.floor(cursor / (across / n)) * n;
      assert((y + n) * UNIT <= HEIGHT, 'The atlas is full');
      if (mask[y * across + x]) continue;
      for (let b = 0; b < n; b++) mask.fill(1, (y + b) * across + x, (y + b) * across + x + n);
      t.x = x; t.y = y;
      break;
    }
    const px = t.half ? halve(t.pixels, 64) : t.pixels;
    for (let y = 0; y < t.size; y++) px.copy(pixels, 3 * ((t.y * UNIT + y) * WIDTH + t.x * UNIT), 3 * y * t.size, 3 * (y + 1) * t.size);
  }
  // Two channels: red and blue. The middle band follows their geometric mean.
  let up = 0, down = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    const g = (pixels[i + 1] / 255) ** 2, m = pixels[i] * pixels[i + 2] / 65025;
    up += g * m; down += m * m;
  }
  const green = up / down, pair = Buffer.alloc(pixels.length);
  for (let i = 0; i < pixels.length; i += 3) {
    pair[i] = pixels[i]; pair[i + 1] = pixels[i + 2]; pair[i + 2] = (pixels[i] + pixels[i + 2]) >> 1;
  }
  const image = (data, quality) => sharp(data, { raw: { width: WIDTH, height: HEIGHT, channels: 3 }, limitInputPixels: false })
    .webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
  const quality = flag('quality', 88), webp = await image(pair, quality);
  const records = decodeSurvey(fs.readFileSync(asset('real-galaxies.bin')).buffer.slice(0), 'RGAL').data;
  const head = 28, table = Buffer.alloc(head + 8 * use.length), ordered = [...use].sort((a, b) => a.row - b.row);
  let tag = checksum([]);
  table.write('GPHO', 0, 'latin1'); table.writeUInt32LE(2, 4); table.writeUInt32LE(use.length, 8);
  table.writeUInt16LE(WIDTH, 12); table.writeUInt16LE(HEIGHT, 14);
  ordered.forEach((t, i) => {
    const at = head + 8 * i;
    table.writeUInt32LE(t.row, at);
    table.set([t.x, t.y, t.size / UNIT, Math.round(100 * t.reach)], at + 4);
    tag = checksum(new Uint8Array(records.buffer, records.byteOffset + 8 * t.row, 6), tag);
  });
  table.writeUInt32LE(tag, 16);
  // The browser compares these two with the picture file before it shows one.
  table.writeUInt32LE(webp.length, 20); table.writeUInt32LE(checksum(webp), 24);
  const lines = ordered.map(t => {
    const { url, version, sha256, time } = t.log, at = new URL(url), q = k => at.searchParams.get(k);
    assert(url === at.origin + at.pathname + '?ra=' + q('ra') + '&dec=' + q('dec') + '&layer=ls-dr11&pixscale=' + q('pixscale') + '&bands=grz&size=' + q('size'));
    assert(!Number.isNaN(Date.parse(time)), 'Row ' + t.row + ' has no time in its log entry');
    return [t.row, q('ra'), q('dec'), q('pixscale'), q('size'), version, time, sha256].join();
  });
  const target = (name, usual) => words[0] ? path.resolve(words[0], name) : fileURLToPath(usual);
  const picture = { file: target('galaxy-photos.webp', asset('galaxy-photos.webp')), sha256: hash(webp) };
  fs.writeFileSync(picture.file, webp);
  fs.writeFileSync(target('galaxy-photos.bin', asset('galaxy-photos.bin')), table);
  fs.writeFileSync(target('galaxy-photo-sources.csv', new URL('galaxy-photo-sources.csv', import.meta.url)), [
    '# https://www.legacysurvey.org/viewer/fits-cutout?ra={ra}&dec={dec}&layer=ls-dr11&pixscale={pixscale}&bands=grz&size={size}',
    '# row: line in assets/cosmos/real-galaxies.bin, from 0. time: of the request in UTC, or its day alone. sha256: of the FITS answer. See GALAXY-PHOTOS.md',
    'row,ra,dec,pixscale,size,release,time,sha256', ...lines].join('\n') + '\n');
  // The price of two channels and of the compression, in steps of 255.
  const back = await sharp(webp).raw().toBuffer(), show = v => encode(clamp(v, 0, 1));
  const error = { twoChannels: 0, compression: 0 };
  let lit = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 60) continue;
    const true3 = [0, 1, 2].map(k => show((pixels[i + k] / 255) ** 2));
    const two = [pixels[i], 0, pixels[i + 2]].map(v => v / 255), web = [back[i], 0, back[i + 1]].map(v => v / 255);
    two[1] = Math.sqrt(green * two[0] * two[2]); web[1] = Math.sqrt(green * web[0] * web[2]);
    for (let k = 0; k < 3; k++) { const a = show(two[k] ** 2); error.twoChannels += (a - true3[k]) ** 2; error.compression += (show(web[k] ** 2) - a) ** 2; }
    lit += 3;
  }
  for (const k in error) error[k] = +Math.sqrt(error[k] / lit).toFixed(2);
  const report = { ...counts, lost, used: use.length, sizes: Object.fromEntries([256, 128, 64, 32].map(n => [n, use.filter(t => t.size === n).length])), shrunk: small,
    green: +green.toFixed(4), quality, webp: webp.length, table: table.length, gpuMB: +(WIDTH * HEIGHT * 2 * 4 / 3 / 2 ** 20).toFixed(1),
    rgbWebp: flag('compare', 0) ? (await image(pixels, quality)).length : undefined, rgbaMB: +(WIDTH * HEIGHT * 4 * 4 / 3 / 2 ** 20).toFixed(1), error,
    sha256: { webp: picture.sha256, table: hash(table) } };
  fs.writeFileSync(path.join(raw, 'atlas.json'), JSON.stringify({ report, picture, use: use.map(({ row, name, alt, type, x, y, size, reach, snr, replaced, crowd, uneven, colour, central, best }) => ({ row, name, alt, type, x, y, size, reach, snr, replaced, crowd, uneven, colour, central, best })) }, null, 1));
  console.log(report);
}

// The finished tiles as the shader sees them, cut from the picture that the last
// stage atlas wrote, and only while that file is unchanged.
async function proof() {
  const { report, picture, use } = json('atlas.json'), cell = flag('cell', 96), across = flag('across', 16);
  const file = picture && fs.existsSync(picture.file) ? fs.readFileSync(picture.file) : '';
  assert(hash(file) === picture?.sha256, 'The picture that atlas.json describes is missing or another one. Run the stage atlas again');
  const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const parts = [], count = flag('count', 200), step = flag('every', 1);
  const wanted = use.filter((t, i) => i % step === 0).slice(flag('from', 0), flag('from', 0) + count);
  for (const [i, t] of wanted.entries()) {
    const n = t.size, px = Buffer.alloc(3 * n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const at = 3 * ((t.y * UNIT + y) * WIDTH + t.x * UNIT + x), a = data[at] / 255, b = data[at + 1] / 255;
      px.set([a * a, report.green * a * b, b * b].map(encode), 3 * (y * n + x));
    }
    const left = i % across * cell, top = (i / across | 0) * cell;
    parts.push({ input: await sharp(px, { raw: { width: n, height: n, channels: 3 } }).resize(cell, cell, { kernel: 'cubic' }).png().toBuffer(), left, top });
    if (flag('labels', 1)) parts.push({ left, top: top + cell - 13, input: Buffer.from('<svg width="' + cell + '" height="13"><text x="2" y="10" font-size="9" fill="#7a8" font-family="Arial">' + t.row + (t.half ? ' h' : '') + '</text></svg>') });
  }
  await sharp({ create: { width: across * cell, height: Math.ceil(wanted.length / across) * cell, channels: 3, background: '#000' } }).composite(parts).jpeg({ quality: 92 }).toFile(words[0]);
}

const stages = { select, bricks, fetch: fetchAll, sheet, tiles, atlas, proof };
await (stages[stage] ?? (() => { throw Error('Unknown stage ' + stage); }))();
