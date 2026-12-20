// Run node scripts/build-giant-tracers.mjs --check-source to repeat the
// catalogue selection in GIANTS.md. The input tables never touch the disk.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';

const output = new URL('../src/giant-tracers.js', import.meta.url);
const mode = process.argv[2] ?? '--check-source';
assert.ok(['--write', '--check-source'].includes(mode));
const c = 299792.458;
const deg = Math.PI / 180;
const scale = 32767 / 1.25;

async function read(url, maxBytes, init = {}) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(120000), redirect: 'error' });
  assert.equal(response.status, 200);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    assert.ok(size <= maxBytes, 'Unexpected catalogue size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

function distance(z, H0, matter) {
  // Composite Simpson rule for line of sight comoving distance in Mpc.
  const n = 128;
  const f = q => 1 / Math.sqrt(matter * (1 + q) ** 3 + 1 - matter);
  let sum = f(0) + f(z);
  for (let k = 1; k < n; k++) sum += (k % 2 ? 4 : 2) * f(k * z / n);
  return c * z * sum / (3 * H0 * n);
}

function xyz(ra, dec, d) {
  const r = d * Math.cos(dec * deg);
  return new Vector3(r * Math.cos(ra * deg), r * Math.sin(ra * deg), d * Math.sin(dec * deg));
}

function pack(tracers, stride) {
  const bytes = Buffer.alloc(tracers.length * stride);
  const ids = new Set(), positions = new Set();
  tracers.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  tracers.forEach(({ id, p, value }, i) => {
    assert.ok(!ids.has(id));
    ids.add(id);
    const coord = p.toArray().map(x => Math.round(scale * x));
    assert.ok(!positions.has(coord.join(',')), 'Duplicate display coordinates');
    positions.add(coord.join(','));
    for (let j = 0; j < 3; j++) {
      assert.ok(Math.abs(coord[j]) <= 32767);
      bytes.writeInt16LE(coord[j], stride * i + 2 * j);
    }
    if (stride === 7) {
      assert.ok(Number.isInteger(value) && value >= 0 && value <= 255);
      bytes[7 * i + 6] = value;
    }
  });
  return bytes.toString('base64');
}

async function quipu() {
  const viz = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=J/A%2BA/695/A59/clusters&SSID=1&-out=RAJ2000,DEJ2000,z,LX500,M200&-out.max=200';
  const lines = (await read(viz, 60000)).toString().split(/\r?\n/);
  const clusters = lines.filter(r => /^\s*\d+\.\d+\t/.test(r)).map(r => {
    const [ra, dec, z] = r.split('\t').map(Number);
    return xyz(ra, dec, distance(z, 70, .3));
  });
  assert.equal(clusters.length, 68);

  // The same midpoint and principal transverse direction as the 68 cores.
  const first = clusters[12], last = clusters[38];
  const mid = first.clone().lerp(last, .5);
  const half = first.distanceTo(last) * .5;
  assert.ok(Math.abs(half - 213.84) < .01);
  const mean = clusters.reduce((s, p) => s.add(p), new Vector3());
  const x = last.clone().sub(first).normalize();
  const y = x.clone().cross(mean).normalize();
  const z = x.clone().cross(y);
  let yz = 0, yyzz = 0;
  for (const centre of clusters) {
    const p = centre.clone().sub(mid);
    const a = p.dot(y), b = p.dot(z);
    yz += 2 * a * b;
    yyzz += a * a - b * b;
  }
  const w = .5 * Math.atan2(yz, yyzz);
  const up = y.clone().multiplyScalar(Math.cos(w)).addScaledVector(z, Math.sin(w));
  const front = z.clone().multiplyScalar(Math.cos(w)).addScaledVector(y, -Math.sin(w));
  function project(position) {
    const p = position.clone().sub(mid).divideScalar(half);
    return new Vector3(p.dot(x), p.dot(up), p.dot(front));
  }
  const input = await read('https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_twomassrsc.tdat.gz', 8500000);
  const text = gunzipSync(input, { maxOutputLength: 32 * 1024 * 1024 }).toString();
  assert.ok(text.includes('table_name = heasarc_twomassrsc'));
  const all = text.split('<DATA>')[1].split('<END>')[0].trim().split(/\r?\n/);
  assert.equal(all.length, 44599);
  const tracers = [];
  for (const line of all) {
    const r = line.split('|');
    const rz = Number(r[24]) / c;
    if (rz < .03 || rz > .06) continue;
    const g = xyz(+r[1], +r[2], distance(rz, 70, .3));
    if (!clusters.some(p => p.distanceToSquared(g) <= 400)) continue;
    assert.match(r[0], /^2MASS J\d{8}[+-]\d{7}$/);
    const value = Math.round((12 - Number(r[5])) * 31);
    tracers.push({ id: r[0], p: project(g), value });
  }
  assert.equal(tracers.length, 1752);
  return { observer: project(new Vector3()).toArray().map(x => +x.toFixed(7)), data: pack(tracers, 7) };
}

// Einasto et al. (2010), Table 1, in the same order as the stage.
const anchors = [
  [206.6, 159.8, 5.2], [228.4, 168.6, 2.3], [226.0, 179.3, 5.1],
  [230.3, 184.4, 3.7], [249.8, 194.7, -1.7], [253.4, 195.3, -3.5],
  [246.7, 195.6, -2.6], [256.4, 202.7, -1.9], [230.6, 205.6, 2.3],
  [236.5, 208.3, 5.2]
];

function redshift(d) {
  let lo = 0, hi = .15;
  for (let i = 0; i < 40; i++) {
    const z = .5 * (lo + hi);
    if (distance(z, 67.4, .315) < d) lo = z;
    else hi = z;
  }
  return .5 * (lo + hi);
}

async function sloan() {
  const radius = 12;
  const records = new Map();
  let total = 0, bytes = 0;
  const centres = anchors.map(([dist, ra, dec]) => xyz(ra - 170, dec, dist / .674));
  for (const [dist, ra, dec] of anchors) {
    const mid = dist / .674;
    const dx = Math.asin(radius / mid / Math.cos(dec * deg)) / deg;
    const dy = Math.asin(radius / mid) / deg;
    const range = (key, a, b, step) => [key, Math.floor(a * step) / step, Math.ceil(b * step) / step];
    const query = {
      outfields: ['ra', 'dec', 'redshift', 'redshift_err', 'targetid'],
      search: [
        ['data_release', 'DESI-DR1'], range('ra', ra - dx, ra + dx, 1000),
        range('dec', dec - dy, dec + dy, 1000),
        range('redshift', redshift(mid - radius), redshift(mid + radius), 1000000),
        ['spectype', 'GALAXY'], ['redshift_warning', 0], ['specprimary', true]
      ]
    };
    const response = await read('https://astrosparcl.datalab.noirlab.edu/api/find/?limit=2500', 450000, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query)
    });
    bytes += response.length;
    // Preserve all digits of the integer DESI identifier before JSON parsing.
    const text = response.toString().replace(/"targetid":\s*(\d+)/g, '"targetid":"$1"');
    const [header, ...rows] = JSON.parse(text);
    assert.ok(header.META && rows.length < 2500);
    total += rows.length;
    for (const g of rows) {
      assert.equal(g._dr, 'DESI-DR1');
      assert.match(g.targetid, /^\d+$/);
      assert.ok([g.ra, g.dec, g.redshift, g.redshift_err].every(Number.isFinite));
      if (g.redshift_err <= 0 || g.redshift_err > .0001) continue;
      const pos = xyz(g.ra - 170, g.dec, distance(g.redshift, 67.4, .315));
      if (!centres.some(x => x.distanceToSquared(pos) <= radius ** 2)) continue;
      const p = new Vector3(pos.y, pos.x - 310, pos.z).divideScalar(225);
      const old = records.get(g.targetid);
      if (old) {
        assert.ok(old.p.distanceTo(p) < 1e-10 && old.sigma === g.redshift_err);
        continue;
      }
      records.set(g.targetid, {
        id: g.targetid, p, sky: g.ra + ',' + g.dec, z: g.redshift, sigma: g.redshift_err
      });
    }
  }
  assert.equal(total, 10185);
  assert.equal(records.size, 5775);
  // A single target may appear in several windows. A single sightline
  // may have several distinct identifiers. Omit discordant redshifts.
  const sightlines = new Map();
  for (const g of records.values()) {
    if (!sightlines.has(g.sky)) sightlines.set(g.sky, []);
    sightlines.get(g.sky).push(g);
  }
  assert.equal(sightlines.size, 5518);
  const tracers = [];
  let discordant = 0;
  for (const group of sightlines.values()) {
    group.sort((a, b) => a.sigma - b.sigma || (a.id < b.id ? -1 : 1));
    const first = group[0];
    if (group.some(g => Math.abs(g.z - first.z) > 3 * Math.hypot(g.sigma, first.sigma))) {
      discordant++;
      continue;
    }
    tracers.push(first);
  }
  assert.equal(discordant, 35);
  // One pair of distinct directions rounds to a single display cell.
  // Keep the better measured target in that cell without displacing either.
  const positions = new Map();
  for (const g of tracers) {
    const key = g.p.toArray().map(x => Math.round(x * scale)).join(',');
    const old = positions.get(key);
    if (!old || g.sigma < old.sigma || (g.sigma === old.sigma && g.id < old.id)) positions.set(key, g);
  }
  assert.equal(positions.size, 5482);
  assert.ok(bytes < 2200000);
  return [...positions.values()];
}

function literal(data) {
  return data.match(/.{1,112}/g).map(s => "'" + s + "'").join(' +\n  ');
}

const s = await sloan();
const q = await quipu();
const file = [
  '// Generated by scripts/build-giant-tracers.mjs. See GIANTS.md for the source catalogues.',
  '// Sloan positions adapted from DESI DR1 under CC BY 4.0. See DESI.md for the required credits.',
  '// Per galaxy, three signed little-endian coordinates. Quipu adds a Ks display value.',
  'export const QUIPU_OBSERVER = [' + q.observer.join(', ') + '];',
  'export const QUIPU_TRACERS =\n  ' + literal(q.data) + ';',
  'export const SLOAN_COUNT = ' + s.length + ';',
  'export const SLOAN_TRACERS =\n  ' + literal(pack(s, 6)) + ';',
  ''
].join('\n');

if (mode === '--write') writeFileSync(output, file);
else assert.ok(readFileSync(output, 'utf8').replace(/\r/g, '') === file, 'Different giant tracer table');
console.log(Buffer.from(q.data, 'base64').length / 7 + ' galaxies near Quipu and ' + s.length + ' near the Sloan anchors');
