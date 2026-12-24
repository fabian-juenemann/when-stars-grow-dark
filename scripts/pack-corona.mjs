#!/usr/bin/env node
// Turn a photograph of the total eclipse of 8 April 2024 into maps of the Sun's corona and prominences.
// Usage: node scripts/pack-corona.mjs PHOTOGRAPH [OUTPUT_DIRECTORY] [--check]
// Input: Corona-6-C.jpg by Carolin Liefke, CC BY 4.0. See STELLAR-SURFACES.md.
// Columns run from solar north through east. Rows of the corona run outwards in equal ratios, rows of the prominences in equal steps.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { CORONA, PROMINENCES } from '../src/sun-corona.js';

// Pixels. The Moon hides the edge of the Sun, so its centre stands in for the centre of the Sun.
export const PHOTO = {
  sha256: '5d0752cef609118005a99d6eac28d0cb042bb3a2a4cd05791647c81edafe21f4',
  x: 2795.8, y: 1909.7, moon: 436.6, moonInSuns: 1.053,
  north: 11.5, // degrees clockwise from the top of the picture
  dust: [[1613, 1282], [1860, 2662], [3610, 3266]], dustRadius: 38 // shadows of dust on the sensor
};
const { PI, sin, cos, exp, log, log2, floor, round, min, max, abs, hypot } = Math;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const SUN = PHOTO.moon / PHOTO.moonInSuns;
const linear = Float32Array.from({ length: 256 }, (_, i) => i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4);

/** Pixel of the photograph at a position angle in degrees and a distance in solar radii. East lies to the left of north. */
export function pixel(angle, distance) {
  const turn = (angle - PHOTO.north) * PI / 180;
  return [PHOTO.x - distance * SUN * sin(turn), PHOTO.y - distance * SUN * cos(turn)];
}

export async function pack(bytes) {
  const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const read = (x, y, k) => {
    const i = floor(x), j = floor(y), u = x - i, v = y - j, at = (a, b) => linear[data[((j + b) * info.width + i + a) * 3 + k]];
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  };
  // Average the light over each cell. Hydrogen makes the prominences red, the corona is white.
  const unwrap = (width, height, edge) => {
    const white = new Float32Array(width * height), red = new Float32Array(width * height);
    for (let r = 0; r < height; r++) {
      const near = edge(r), far = edge(r + 1), across = 1 + round(2 * PI * near * SUN / width), along = 1 + round((far - near) * SUN);
      for (let c = 0; c < width; c++) {
        let w = 0, e = 0;
        for (let a = 0; a < across; a++) for (let b = 0; b < along; b++) {
          const at = pixel((c + (a + 0.5) / across) / width * 360, near + (far - near) * (b + 0.5) / along);
          const green = read(...at, 1), excess = max(0, read(...at, 0) - green - 0.03) / (1 - PROMINENCES.tint[1]);
          w += max(0.001, green - PROMINENCES.tint[1] * excess); e += excess;
        }
        white[r * width + c] = w / across / along; red[r * width + c] = e / across / along;
      }
    }
    return { white, red };
  };
  const ringMean = (map, width, height, soft) => {
    const mean = Array.from({ length: height }, (_, r) => map.subarray(r * width, (r + 1) * width).reduce((a, b) => a + b) / width);
    return mean.map((_, r) => {
      let sum = 0, weight = 0;
      for (let k = max(0, r - 3 * soft); k <= min(height - 1, r + 3 * soft); k++) { const g = exp(-(((k - r) / soft) ** 2)); sum += log(mean[k]) * g; weight += g; }
      return exp(sum / weight);
    });
  };

  const { width: W, height: H, inner, outer, octaves } = CORONA, ratio = log(outer / inner);
  const radius = r => inner * exp(r / H * ratio), { white, red } = unwrap(W, H, radius), mean = ringMean(white, W, H, 10);
  const pattern = white.map((v, i) => log2(v / mean[floor(i / W)]));
  // The brightest gas is overexposed and turns white. Nothing else next to the Moon is that bright.
  const gas = (red, white, level) => max(red / level, min(1.5, max(0, white / level - 1.35) * 4));
  // The corona behind a prominence is unknown. Bridge it around the Sun.
  let bridged = 0;
  for (let r = 0; r < H && radius(r) < PROMINENCES.outer; r++) {
    const row = r * W, behind = Uint8Array.from({ length: W }, (_, c) => {
      for (let k = -4; k <= 4; k++) { const i = row + (c + k + W) % W; if (gas(red[i], white[i], mean[r]) > 0.06) return 1; }
      return 0;
    });
    const start = behind.indexOf(0);
    for (let n = 1; n < W; n++) {
      let length = 0; while (length < W && behind[(start + n + length) % W]) length++;
      if (!length) continue;
      const from = pattern[row + (start + n - 1) % W], to = pattern[row + (start + n + length) % W];
      for (let k = 0; k < length; k++) { pattern[row + (start + n + k) % W] = from + (to - from) * (k + 1) / (length + 1); bridged++; }
      n += length;
    }
  }
  // Bridge the dust outwards, along the streamers.
  const hidden = (c, r) => { const [x, y] = pixel((c + 0.5) / W * 360, radius(r + 0.5)); return PHOTO.dust.some(d => hypot(x - d[0], y - d[1]) < PHOTO.dustRadius); };
  for (let c = 0; c < W; c++) for (let r = 1; r < H - 1; r++) if (hidden(c, r)) {
    let end = r; while (end < H - 1 && hidden(c, end)) end++;
    const from = pattern[(r - 1) * W + c], to = pattern[end * W + c];
    for (let k = r; k < end; k++) { pattern[k * W + c] = from + (to - from) * (k - r + 1) / (end - r + 1); bridged++; }
    r = end;
  }
  // Stars and hot pixels stand out from their neighbours. The outer corona is faint, so its grain is averaged.
  const at = (map, c, r) => map[min(H - 1, max(0, r)) * W + (c + W) % W];
  let mended = 0;
  const clean = pattern.map((v, i) => {
    const c = i % W, r = floor(i / W), near = [];
    for (let y = -12; y <= 12; y += 4) for (let x = -24; x <= 24; x += 6) near.push(at(pattern, c + x, r + y));
    near.sort((a, b) => a - b);
    const middle = near[31], spread = near[53] - near[10];
    if (abs(v - middle) <= max(0.16, 2.2 * spread)) return v;
    mended++; return middle;
  });
  const smooth = clean.map((v, i) => {
    const c = i % W, r = floor(i / W), reach = 2.4 * min(1, max(0, (radius(r) - 2) / 2));
    if (reach < 0.2) return v;
    let sum = 0, weight = 0;
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const g = exp(-(x * x + y * y / 4) / (2 * reach * reach)); sum += g * at(clean, c + x, r + y); weight += g; }
    return sum / weight;
  });
  let clipped = 0;
  const corona = Uint8Array.from(smooth, v => { const s = round(127.5 + 127.5 * v / octaves); if (s < 0 || s > 255) clipped++; return min(255, max(0, s)); });

  const { width: PW, height: PH, inner: low, outer: high, scale } = PROMINENCES;
  const close = unwrap(PW, PH, r => low + (high - low) * r / PH), level = ringMean(close.white, PW, PH, 4);
  const prominences = Uint8Array.from(close.red, (v, i) => round(255 * min(1, gas(v, close.white[i], level[floor(i / PW)]) / scale)));
  const save = (map, width, height, quality) => sharp(map, { raw: { width, height, channels: 1 } }).webp({ quality, effort: 6 }).toBuffer();
  return { 'corona-4k': await save(corona, W, H, 82), 'prominences-2k': await save(prominences, PW, PH, 90), report: { bridged, mended, clipped } };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [input, output = 'assets/sun'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
  if (!input) throw Error('Name the photograph.');
  const bytes = await readFile(input);
  if (sha(bytes) !== PHOTO.sha256) throw Error('This is not the photograph described in STELLAR-SURFACES.md.');
  const { report, ...maps } = await pack(bytes);
  for (const [name, file] of Object.entries(maps)) {
    const path = join(output, name + '.webp');
    if (!process.argv.includes('--check')) await writeFile(path, file);
    else if (sha(await readFile(path)) !== sha(file)) throw Error(path + ' differs from the photograph.');
    console.log(name, file.length, 'bytes', sha(file));
  }
  console.log(report);
}
