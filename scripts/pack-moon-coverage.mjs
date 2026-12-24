#!/usr/bin/env node
// Replace the fill in the unseen north of seven moon maps by one plain tone with a soft edge.
//   node scripts/pack-moon-coverage.mjs [--check] FOLDER
// FOLDER holds the seven maps of version 1.1.2: git show 6ff3ce4:assets/planets/moons/triton.webp and so on.
// The tone is the mean colour of the photographed ground beside the unseen part, from the end of the soft edge to 20
// degrees of arc, weighted by area, in linear light. The photographed part keeps its pixels outside the soft edge. On
// Deimos the two straight brightness steps of the drawing are evened out.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Sharp is a tool for this script and no dependency of the app.
const sharp = await import('sharp').then(m => m.default, error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  console.error('This script needs the package sharp, version 0.34.5, and could not find it. Nothing was written.');
  process.exit(1);
});
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// edge holds the first photographed row of a 1024 x 512 map at every 32nd column, traced on the maps of version 1.1.2.
// Everything above it is fill in the source map. Row to latitude: 90 - (row / 512) * 180.
// source is the SHA-256 of the traced map, sha256 the one of the map in the app.
export const COVERAGE = {
  triton: {
    source: 'e3ae513a31328fbccdab50685b72227af73e58fb74692e4be1b89a700d924594', sha256: 'beb3dd085356350cebe559f7555e5ebf0d7c71c99ecc742634ba6ae5c63ede6c',
    edge: [241, 239, 236, 227, 223, 225, 225, 218, 207, 200, 181, 162, 148, 138, 135, 133, 135, 142, 153, 168, 189, 215, 234, 232, 224, 219, 224, 232, 240, 250, 249, 246]
  },
  miranda: {
    source: 'c09e28f5850c1c0c6b54928b4b981190bb14b6fbf16b000f6843594140e417eb', sha256: 'e0865f829909dcceda4848bd90d05b30f674e8248c60545661424f797cb56461',
    edge: [326, 326, 317, 303, 296, 292, 290, 294, 300, 302, 303, 297, 298, 299, 302, 302, 281, 278, 295, 296, 293, 287, 273, 267, 274, 288, 293, 300, 305, 312, 313, 322]
  },
  ariel: {
    source: '6cb20e913b1e94a54bd36350c689d6bfe56f2277856a8f49ad673a002268aff5', sha256: '8ed15a32dbd52d4a120d1af49cd0afad20bbacc2035064684f87afa41554002c',
    edge: [422, 413, 387, 352, 308, 270, 284, 290, 273, 275, 274, 278, 279, 279, 271, 272, 273, 273, 273, 286, 302, 311, 318, 342, 346, 348, 349, 346, 363, 373, 395, 418]
  },
  umbriel: {
    source: '43061ce4cc8f06fb4066473ec280c33dd338d37ac38f4a602a8f4b133df6b4b0', sha256: '90b5efc4019aa9860a50537cfdfc4c0e2428a56bf1c4968fc6fa8c064ea1c060',
    edge: [339, 336, 332, 321, 308, 298, 287, 283, 278, 257, 254, 252, 249, 255, 259, 266, 266, 274, 281, 289, 291, 294, 313, 345, 353, 374, 374, 363, 361, 354, 347, 342]
  },
  titania: {
    source: '1b61c0dfb5b2e4e68a87ff7a778e7c797768b1a32119b47e9b80676c402b5162', sha256: 'c2bffb0e84d5bfb89e905a57db2116fcab4cbefb1462de876fec8e948b515385',
    edge: [379, 375, 365, 354, 338, 330, 319, 304, 288, 288, 293, 292, 292, 288, 292, 292, 287, 281, 276, 273, 275, 296, 305, 314, 332, 352, 368, 374, 380, 381, 381, 379]
  },
  oberon: {
    source: 'fc84237ea7dd2c465eaecbdc4024b9eb03033d59c1d0bc6b250ec32d6c204295', sha256: '50d686ba6f48a55dc71c39f788a1c014cabe75249595a95a4c1e11788056686f',
    edge: [400, 402, 400, 387, 385, 380, 380, 371, 357, 340, 318, 299, 287, 270, 269, 262, 260, 260, 260, 259, 258, 258, 258, 260, 267, 273, 300, 325, 333, 373, 385, 395]
  },
  deimos: {
    source: '9fc443400b5ef43b6a68d4f027b99f33f1180bb204260829fd17f1fa568a8131', sha256: '79e583766d3004905d1091990c67dc8437a98cd4fef783d0e457435691136dc6',
    edge: [285, 259, 227, 70, 40, 29, 29, 26, 27, 27, 28, 31, 33, 36, 41, 47, 58, 74, 96, 97, 95, 93, 95, 93, 93, 104, 123, 144, 176, 200, 224, 253]
  }
};
export const FEATHER = 6; // degrees over which the picture fades in, inside the photographed part
const BESIDE = 20; // the ground up to here gives the tone

export function edgeRow(key, u) {
  const e = COVERAGE[key].edge, x = (u - Math.floor(u)) * e.length, i = Math.floor(x), t = x - i;
  return (e[i] * (1 - t) + e[(i + 1) % e.length] * t) / 512;
}

const toLinear = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const toByte = v => Math.round(255 * clamp(v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055, 0, 1));
const RAD = Math.PI / 180;

// Distance of every pixel from the unseen part, in degrees of arc. 0 inside it.
function distances(key, W, H) {
  const out = new Float32Array(W * H), steps = 720, border = [];
  for (let i = 0; i < steps; i++) {
    const lat = (90 - edgeRow(key, i / steps) * 180) * RAD, lon = i / steps * 360 * RAD;
    border.push([Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]);
  }
  for (let x = 0; x < W; x++) {
    const edge = edgeRow(key, (x + .5) / W), lon = (x + .5) / W * 360 * RAD;
    for (let y = 0; y < H; y++) {
      const v = (y + .5) / H;
      if (v <= edge) continue;
      const lat = (.5 - v) * Math.PI, a = Math.cos(lat) * Math.cos(lon), b = Math.cos(lat) * Math.sin(lon), c = Math.sin(lat);
      let best = -1;
      for (const p of border) { const d = p[0] * a + p[1] * b + p[2] * c; if (d > best) best = d; }
      out[y * W + x] = Math.acos(Math.min(1, best)) / RAD;
    }
  }
  return out;
}

function evenSteps(data, W, H, C) {
  for (const [row, side] of [[Math.round(H * 114 / 512), -1], [Math.round(H * 398 / 512), 1]]) for (let c = 0; c < C; c++) {
    const jump = new Float32Array(W), from = Float32Array.from(data);
    for (let x = 0; x < W; x++) for (let k = 3; k < 8; k++) jump[x] += (from[((row - side * k) * W + x) * C + c] - from[((row + side * k) * W + x) * C + c]) / 5;
    for (let x = 0; x < W; x++) {
      let mean = 0;
      for (let d = -20; d <= 20; d++) mean += jump[(x + d + W) % W] / 41;
      for (let k = 0; k < 70; k++) { const i = ((row + side * k) * W + x) * C + c; data[i] = clamp(Math.round(data[i] + mean * (1 - smoothstep(0, 70, k))), 0, 255); }
      // The step itself is a line three rows wide. Bridge it from the rows beside it.
      const a = data[((row - 3) * W + x) * C + c], b = data[((row + 3) * W + x) * C + c];
      for (let k = -2; k < 3; k++) data[((row + k) * W + x) * C + c] = Math.round(a + (b - a) * (k + 3) / 6);
    }
  }
}

async function build(key, original) {
  if (sha256(original) !== COVERAGE[key].source) throw Error(key + ': the map in the app has changed, trace its edge again');
  const { data, info } = await sharp(original).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info, away = distances(key, W, H), sum = [0, 0, 0];
  let weight = 0;
  if (key === 'deimos') evenSteps(data, W, H, C);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (away[y * W + x] >= FEATHER && away[y * W + x] <= BESIDE) {
    const w = Math.cos((.5 - (y + .5) / H) * Math.PI);
    weight += w;
    for (let c = 0; c < 3; c++) sum[c] += w * toLinear[data[(y * W + x) * C + c]];
  }
  const mean = sum.map(v => v / weight);
  for (let i = 0; i < W * H; i++) if (away[i] < FEATHER) {
    const share = smoothstep(0, FEATHER, away[i]);
    for (let c = 0; c < 3; c++) data[i * C + c] = toByte(mean[c] + (toLinear[data[i * C + c]] - mean[c]) * share);
  }
  let seen = 0, all = 0;
  for (let y = 0; y < H; y++) { const w = Math.cos((.5 - (y + .5) / H) * Math.PI); for (let x = 0; x < W; x++) { all += w; if ((y + .5) / H > edgeRow(key, (x + .5) / W)) seen += w; } }
  const bytes = await sharp(data, { raw: { width: W, height: H, channels: C } }).webp({ quality: 90, effort: 6, smartSubsample: true }).toBuffer();
  return { bytes, mean: mean.map(toByte), share: seen / all, width: W, height: H };
}

const direct = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (direct) {
  const check = process.argv[2] === '--check', folder = process.argv[check ? 3 : 2];
  if (!folder) throw Error('Run node scripts/pack-moon-coverage.mjs [--check] FOLDER');
  for (const key of Object.keys(COVERAGE)) {
    const path = new URL(`../assets/planets/moons/${key}.webp`, import.meta.url), made = await build(key, await readFile(join(folder, key + '.webp')));
    if (!check) await writeFile(path, made.bytes);
    else if (!(await readFile(path)).equals(made.bytes) || sha256(made.bytes) !== COVERAGE[key].sha256) throw Error(key + ' differs from the regenerated bytes');
    console.log(JSON.stringify({ key, bytes: made.bytes.length, tone: made.mean, mappedShare: +made.share.toFixed(3), size: [made.width, made.height], sha256: sha256(made.bytes) }));
  }
}
