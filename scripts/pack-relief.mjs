#!/usr/bin/env node
// Pack the heights of Mars (MOLA) and the Moon (LOLA) as one lossless WebP each. The format is in src/relief-format.js.
//   node scripts/pack-relief.mjs FOLDER             FOLDER holds megt90n000eb.img and ldem_16_uint.tif
//   node scripts/pack-relief.mjs --check [FOLDER]   read only: verify the files, with FOLDER also every height
// Steps: Lanczos reduction from 16 pixels per degree to 2048 x 1024, a box along the rows near the poles,
// two bands of 8 bits. The vertical scale stays 1. Nothing is sharpened or filled in. No network.
// PLANET-IMAGERY.md names the addresses of both grids.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RELIEF, WIDTH, HEIGHT, ROWS, BASE_WIDTH, BASE_HEIGHT } from '../src/relief-format.js';
import { baseHeights, decodeHeights, spreadBase } from './relief-cpu.mjs';

// Sharp is a tool for this script and no dependency of the app.
const sharp = await import('sharp').then(m => m.default, error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  console.error('This script needs the package sharp, version 0.34.5, and could not find it. Nothing was written.');
  process.exit(1);
});
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Two public height grids. After reading, heights are metres, rows run from north to south, the prime meridian lies
// in the middle column and longitude grows to the east. Pixel centres, no pole row.
const GRIDS = {
  // MOLA MEGDR, 16 pixels per degree, metres above the areoid, big endian, 0 to 360 degrees east.
  mars: { sha256: 'd18d9b9ab8c5516d02e157dd2cde0f1d0d160c21940e953ba22391269a545e7b', width: 5760, height: 2880, radius: 3389500 },
  // LOLA grid of the NASA CGI Moon Kit, 16 pixels per degree, half metres above 1,727,400 m.
  moon: { sha256: '45a2b32d56e81ed30db07fead8abc842b249b6511219d9ca2c53f81bc2dc5d62', width: 5760, height: 2880, radius: 1737400 }
};

async function readGrid(body, path) {
  const grid = GRIDS[body], bytes = await readFile(path);
  if (sha256(bytes) !== grid.sha256) throw Error(body + ': not the credited height grid');
  const { width: W, height: H } = grid, out = new Float32Array(W * H);
  if (body === 'mars') {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + (x + W / 2) % W] = bytes.readInt16BE(2 * (y * W + x));
    return out;
  }
  // The strips of this TIFF are plain 16 bit samples. Read the few tags that say where they lie.
  const little = bytes.toString('latin1', 0, 2) === 'II', u16 = o => little ? bytes.readUInt16LE(o) : bytes.readUInt16BE(o), u32 = o => little ? bytes.readUInt32LE(o) : bytes.readUInt32BE(o);
  const tag = {}, at = u32(4);
  for (let i = 0, n = u16(at); i < n; i++) {
    const e = at + 2 + 12 * i, type = u16(e + 2);
    if (type !== 3 && type !== 4) continue; // whole numbers only
    const size = type === 3 ? 2 : 4, count = u32(e + 4), from = size * count > 4 ? u32(e + 8) : e + 8;
    tag[u16(e)] = Array.from({ length: Math.min(count, 1e5) }, (_, k) => size === 2 ? u16(from + 2 * k) : u32(from + 4 * k));
  }
  if (tag[256][0] !== W || tag[257][0] !== H || tag[258][0] !== 16 || (tag[259]?.[0] ?? 1) !== 1) throw Error('Unexpected TIFF layout');
  let k = 0;
  tag[273].forEach((from, i) => { for (let o = from; o < from + tag[279][i]; o += 2) out[k++] = u16(o) * .5 - 10000; });
  if (k !== W * H) throw Error('Unexpected TIFF size');
  return out;
}

// Lanczos reduction, periodic in longitude, mirrored over the poles.
function reduce(src, W, H, w, h, lobes = 3) {
  const kernel = x => { x = Math.abs(x); if (x < 1e-9) return 1; if (x >= lobes) return 0; const p = Math.PI * x; return lobes * Math.sin(p) * Math.sin(p / lobes) / (p * p); };
  const weights = (from, to) => Array.from({ length: to }, (_, i) => {
    const s = from / to, c = (i + .5) * s - .5, a = Math.ceil(c - lobes * s), b = Math.floor(c + lobes * s), list = [];
    let t = 0;
    for (let k = a; k <= b; k++) { const q = kernel((k - c) / s); list.push([k, q]); t += q; }
    return list.map(([j, q]) => [j, q / t]);
  });
  const across = weights(W, w), down = weights(H, h), mid = new Float32Array(w * H), out = new Float32Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { let s = 0; for (const [k, q] of across[x]) s += q * src[y * W + ((k % W) + W) % W]; mid[y * w + x] = s; }
  for (let y = 0; y < h; y++) for (const [k, q] of down[y]) {
    // Past a pole the meridian continues on the other side of the globe.
    const over = k < 0 || k >= H, row = k < 0 ? -1 - k : k >= H ? 2 * H - 1 - k : k, turn = over ? w / 2 : 0;
    for (let x = 0; x < w; x++) out[y * w + x] += q * mid[row * w + (x + turn) % w];
  }
  return out;
}

// Near a pole the grid is far finer along a parallel than along a meridian. Even that out:
// a box of 1 / cos(latitude) pixels along the row. It removes only detail that no neighbour row shares.
function evenPoles(map, w, h) {
  const out = new Float32Array(map.length);
  for (let y = 0; y < h; y++) {
    const half = Math.min(w / 4, .5 / Math.cos(((y + .5) / h - .5) * Math.PI)), n = Math.floor(half - .5 + 1e-6), rest = half - .5 - n;
    if (half < .75) { out.set(map.subarray(y * w, y * w + w), y * w); continue; }
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -n; k <= n; k++) s += map[y * w + (x + k + w) % w];
      s += rest * (map[y * w + (x + n + 1) % w] + map[y * w + (x - n - 1 + w) % w]);
      out[y * w + x] = s / (2 * n + 1 + 2 * rest);
    }
  }
  return out;
}

const LIMIT = 1e6;
const RAW = { mars: 'megt90n000eb.img', moon: 'ldem_16_uint.tif' };
const credit = {
  mars: ['Mars heights, MOLA', 'https://pds-geosciences.wustl.edu/missions/mgs/megdr.html', 'NASA/JPL/GSFC, Mars Global Surveyor MOLA Science Team, NASA PDS Geosciences Node. MEGDR version 2.0.'],
  moon: ['Lunar heights, LOLA', 'https://science.nasa.gov/svs/cgi-moon-kit/', 'NASA/GSFC, Scientific Visualization Studio, Ernie Wright (USRA), Lunar Reconnaissance Orbiter LOLA team.']
};
const xmp = body => `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${credit[body][0]}</rdf:li></rdf:Alt></dc:title><dc:source>${credit[body][1]}</dc:source><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${credit[body][2]}</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta>`;

async function reducedHeights(body, folder) {
  const g = GRIDS[body];
  return evenPoles(reduce(await readGrid(body, join(folder, RAW[body])), g.width, g.height, WIDTH, HEIGHT), WIDTH, HEIGHT);
}
async function build(body, folder) {
  const heights = await reducedHeights(body, folder), spec = RELIEF[body], block = WIDTH / BASE_WIDTH;
  const mean = new Float32Array(BASE_WIDTH * BASE_HEIGHT), levels = new Uint8Array(WIDTH * ROWS);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) mean[(y / block | 0) * BASE_WIDTH + (x / block | 0)] += heights[y * WIDTH + x] / block ** 2;
  const base = Uint8Array.from(mean, v => Math.min(255, Math.max(0, Math.round((v - spec.low) / (spec.high - spec.low) * 255))));
  const wide = spreadBase(baseHeights(base, spec));
  for (let i = 0; i < heights.length; i++) {
    const d = (heights[i] - wide[i]) / spec.span;
    if (Math.abs(d) > 1) throw Error(body + ': the detail leaves its span');
    levels[i] = Math.round(128 + 127 * Math.sign(d) * Math.abs(d) ** spec.power);
  }
  levels.set(base, WIDTH * HEIGHT);
  const bytes = await sharp(levels, { raw: { width: WIDTH, height: ROWS, channels: 1 } }).withXmp(xmp(body)).webp({ lossless: true, effort: 6 }).toBuffer();
  return { bytes, heights };
}

export async function levelsOf(bytes) { return sharp(bytes).extractChannel(0).raw().toBuffer(); }
export async function inspect(body, bytes) {
  const spec = RELIEF[body], meta = await sharp(bytes).metadata();
  if (meta.format !== 'webp' || meta.width !== WIDTH || meta.height !== ROWS || meta.hasAlpha) throw Error(body + ': unexpected format');
  if (bytes.length > LIMIT) throw Error(body + ': larger than 1 MB');
  if (!meta.xmp?.toString('utf8').includes(credit[body][2])) throw Error(body + ': the credit is missing');
  if (sha256(bytes) !== spec.sha256) throw Error(body + ': SHA-256 differs');
  return { file: spec.file, bytes: bytes.length, sha256: spec.sha256 };
}

const direct = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (direct) {
  const args = process.argv.slice(2), check = args[0] === '--check', folder = check ? args[1] : args[0];
  if (!check && !folder) throw Error('Run node scripts/pack-relief.mjs FOLDER, or --check [FOLDER]');
  for (const body of Object.keys(RELIEF)) {
    const path = new URL('../assets/planets/' + RELIEF[body].file, import.meta.url), made = folder ? await build(body, folder) : null;
    if (!check) await writeFile(path, made.bytes, { flag: 'wx' }).catch(e => { if (e.code !== 'EEXIST') throw e; });
    const bytes = await readFile(path);
    if (made && !bytes.equals(made.bytes)) throw Error(body + ' differs from the regenerated bytes and was left untouched');
    const report = await inspect(body, bytes), heights = decodeHeights(await levelsOf(bytes), body);
    report.lowest = Math.round(heights.reduce((a, v) => Math.min(a, v))); report.highest = Math.round(heights.reduce((a, v) => Math.max(a, v)));
    if (made) { let s = 0, m = 0; heights.forEach((v, i) => { const e = Math.abs(v - made.heights[i]); s += e * e; m = Math.max(m, e); }); report.rmsMetres = +Math.sqrt(s / heights.length).toFixed(1); report.worstMetres = +m.toFixed(0); }
    console.log(JSON.stringify(report));
  }
}
