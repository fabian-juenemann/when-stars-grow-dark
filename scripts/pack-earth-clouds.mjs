#!/usr/bin/env node
// Build the Earth cloud map from measured cloud optical thickness.
//
//   node scripts/pack-earth-clouds.mjs --raw=DIR            write the two maps
//   node scripts/pack-earth-clouds.mjs --raw=DIR --check    rebuild and compare, write nothing
//   node scripts/pack-earth-clouds.mjs --check              check the shipped files only
//   node scripts/pack-earth-clouds.mjs --small [--check]    the two copies for a small Earth
//
// DIR holds the six inputs named below. They are not in this repository
// (63 MB). SOURCE holds the exact requests, which returned these same bytes on
// 22 December 2026. Licence and limits: PLANET-IMAGERY.md, "Earth clouds".
// No network access. Encoded with Sharp 0.34.5 and libwebp 1.6.0.
//
// The value of each pixel is the reflectance of the cloud alone, R, for light
// from above over a black surface: R = (1-g)t / (2 + (1-g)t), with optical
// thickness t and asymmetry g = .85 (two-stream solution without absorption).
// R / PEAK is stored with the sRGB curve, which keeps fine steps in thin cloud
// and which the GPU undoes before it filters. A source pixel without a retrieved
// thickness is 0, whether the sky was clear or not. Where the cloud mask of the
// same satellite is less than 66 percent sure of a clear sky, that pixel is a
// gap. A gap inside a cloud takes the mean of its neighbours. Both shares, what
// was filled and what stays a gap, are counted through every step before the
// final blur and must match FILLED and GAPS, see countShare.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const LAYER = 'VIIRS_NOAA20_Cloud_Optical_Thickness', MASK = 'VIIRS_NOAA20_Clear_Sky_Confidence_Day';
const INPUT = {
  day: [`${LAYER}_2026-03-20_8192x4096.png`, '58d58bc5659064571d2fc941f04eeda9ed53203691e49a2070985e43a0ae323b'],
  before: [`${LAYER}_2026-03-19_8192x4096.png`, '6e0067a6485bf32b5c45b14a79d3ade3a1f5d76c359097e3b964adb91f8e06c0'],
  palette: ['MODIS_VIIRS_Cloud_Optical_Thickness.xml', 'f7e4bf3e5829cc0bfa3368fbf30f7e7372346f4ff0b2e034d4190f7841c4fa70'],
  dayMask: [`${MASK}_2026-03-20_8192x4096.png`, '11fe43eec8f610e012962254d7be87b67b4ceb2570b13e623ac3b9ce522b4a7f'],
  beforeMask: [`${MASK}_2026-03-19_8192x4096.png`, 'e450f373ee8fd7d5224688f80a05979e026da4873c6e6fa6afcbfa29c9ca3482'],
  maskPalette: ['VIIRS_Clear_Sky_Confidence.xml', 'eddb84f04f53a3eaefd2dafd8735128a2b220a2f6bf83c68fa37f097011e0ea8'],
};
// A gap is a pixel without a thickness where the mask is less than 66 percent
// sure of a clear sky. That does not confirm cloud. FILLED is the estimated
// share of the globe whose gaps were filled from their neighbours, GAPS the
// share of those that remain. Both count source pixels. The remaining ones add
// no reflectance, but averaging and blur can bring cloud there from neighbours.
export const FILLED = .0152;
export const GAPS = .1788;
export const OUTPUT = [
  { file: 'earth-clouds-20260320.webp', width: 4096, quality: 42, soften: .66, sha256: '0f51cf8639aae20f1088435b5cdaadd36c83abc9cc086c7c783831162df0b24a' },
  { file: 'earth-clouds-20260320-2k.webp', width: 2048, quality: 44, soften: .66, sha256: '5bfbdf0a94a98965fb952583aee0cad7a704dd6c939ab014ed4f7b7816a8a6b5' },
];
// Earth starts small in the size comparisons. These copies are made from the
// shipped 2K maps, averaged in linear light.
export const SMALL = [
  { file: 'earth-day-256.webp', from: 'earth-day-2k.webp', width: 256, quality: 80, sha256: 'ea24ca7c5ba653e886901bf8090946233130bcd98fa904347eb613bc1897df07' },
  { file: 'earth-clouds-20260320-256.webp', from: 'earth-clouds-20260320-2k.webp', width: 256, quality: 80, sha256: '854475d186dbeed66921989ccb61096800d56e75fedcd2ddc1b6c8411ae3389e' },
];
const GIBS = 'https://gibs.earthdata.nasa.gov/';
const image = (day, layer = LAYER) => GIBS + 'wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:4326&STYLES=' +
  `&LAYERS=${layer}&TIME=${day}&BBOX=-90,-180,90,180&WIDTH=8192&HEIGHT=4096&FORMAT=image/png&TRANSPARENT=TRUE`;
export const SOURCE = {
  day: image('2026-03-20'),
  before: image('2026-03-19'),
  palette: GIBS + 'colormaps/v1.3/MODIS_VIIRS_Cloud_Optical_Thickness.xml',
  dayMask: image('2026-03-20', MASK),
  beforeMask: image('2026-03-19', MASK),
  maskPalette: GIBS + 'colormaps/v1.3/VIIRS_Clear_Sky_Confidence.xml',
  // Only looked at, to recognise the reflection of the Sun. See GLINT.
  glint: GIBS + 'wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:4326&STYLES=' +
    '&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&TIME=2026-03-20&BBOX=-20,60,20,100&WIDTH=1000&HEIGHT=1000&FORMAT=image/jpeg',
};
const G = .85;
export const PEAK = .92;
const W = 4096, H = 2048, DEG = W / 360;
const ORBIT = 25.36 * DEG;          // spacing of neighbouring NOAA-20 day passes
const media = new URL('../vendor-media/space/', import.meta.url);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = x => ((x % W) + W) % W;

// The sRGB transfer curve, for values from 0 to 1.
export const toSRGB = v => v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055;
export const toLinear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;

// Size and XMP credit from the header of a WebP file, without a decoder.
export function readWebP(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') throw Error('Not a WebP file');
  const info = { width: 0, height: 0, xmp: '' };
  for (let at = 12; at + 8 <= bytes.length;) {
    const kind = bytes.toString('latin1', at, at + 4), size = bytes.readUInt32LE(at + 4), body = at + 8;
    if (kind === 'VP8X') { info.width = bytes.readUIntLE(body + 4, 3) + 1; info.height = bytes.readUIntLE(body + 7, 3) + 1; }
    else if (kind === 'VP8 ') { info.width = bytes.readUInt16LE(body + 6) & 16383; info.height = bytes.readUInt16LE(body + 8) & 16383; }
    else if (kind === 'XMP ') info.xmp = bytes.toString('utf8', body, body + size);
    at = body + size + (size & 1);
  }
  return info;
}

export function reflectance(thickness, g = G) {
  const scaled = (1 - g) * thickness;
  return scaled / (2 + scaled);
}

// The official table lists, for each colour, the range of optical thickness it
// stands for. The geometric middle of the range is used.
export function readPalette(xml) {
  const table = new Map();
  const row = /<ColorMapEntry rgb="(\d+),(\d+),(\d+)" transparent="false"[^>]*?\svalue="\[([\d.]+),([\d.]+)[)\]]"/g;
  for (const [, r, g, b, low, high] of xml.matchAll(row)) {
    table.set((+r << 16) | (+g << 8) | +b, Math.sqrt(Math.max(.3, +low) * +high));
  }
  return table;
}

// The table of the cloud mask: the confidence of a clear sky for each colour.
export function readConfidence(xml) {
  const table = new Map();
  for (const [, r, g, b, low] of xml.matchAll(/<ColorMapEntry rgb="(\d+),(\d+),(\d+)" transparent="false"[^>]*?\svalue="\[([\d.]+)/g)) {
    const key = (+r << 16) | (+g << 8) | +b;
    if (!table.has(key)) table.set(key, +low);
  }
  return table;
}

// True where the map has no reflectance and the mask is less than 66 percent
// sure of a clear sky. No mask means no statement, so that is no gap.
export const isGap = (value, confidence) => value === 0 && confidence < .66;

// The value for a gap inside a cloud: the mean of its eight neighbours, if at
// least six of them hold a thickness. Otherwise 0, and always 0 where the mask
// is sure of a clear sky or silent.
export function fillGap(map, x, y, w, h, confidence) {
  if (y < 1 || y > h - 2 || !isGap(map[y * w + x], confidence)) return 0;
  let sum = 0, n = 0;
  for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
    const q = map[(y + v) * w + (x + u + w) % w];
    if (q) { sum += q; n++; }
  }
  return n < 6 ? 0 : sum / n;
}

// Mean over the sphere of a map with equal steps of latitude and longitude.
export function globalMean(map, w = W, h = H) {
  let sum = 0;
  for (let y = 0; y < h; y++) { const c = Math.cos(((y + .5) / h - .5) * Math.PI); for (let x = 0; x < w; x++) sum += c * map[y * w + x]; }
  return sum / (w * h * 2 / Math.PI);
}

// The map cannot tell a gap or a filled pixel from the rest, so both shares are
// recorded here and named in PLANET-IMAGERY.md. Another share stops the build.
export function countShare(share, recorded) {
  if (!(Math.abs(share - recorded) <= .00005)) throw Error(`${share} of the globe is counted, ${recorded} is recorded`);
  return +share.toFixed(4);
}

// One day as reflectance at half the source width, the two counts, and the rows
// with data. Every later step moves the counts along with the clouds.
const COUNTED = ['gaps', 'filled'];
async function readDay(bytes, palette, maskBytes, maskPalette) {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  if (w !== 2 * W || h !== 2 * H) throw Error('Expected an 8192 by 4096 map');
  const fine = new Float32Array(w * h);
  let retrieved = 0, first = h, last = 0;
  for (let i = 0; i < w * h; i++) {
    if (data[4 * i + 3] < 128) continue;
    const t = palette.get((data[4 * i] << 16) | (data[4 * i + 1] << 8) | data[4 * i + 2]);
    if (t === undefined) throw Error('A colour is not in the official table');
    fine[i] = reflectance(t);
    retrieved++;
    const y = i / w | 0;
    if (y < first) first = y;
    if (y > last) last = y;
  }
  const mask = await sharp(maskBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (mask.info.width !== w || mask.info.height !== h) throw Error('Expected a mask of 8192 by 4096');
  // Fill from the retrieved values only, so that no filled pixel feeds the next.
  const source = Float32Array.from(fine), gaps = new Float32Array(W * H), filled = new Float32Array(W * H);
  for (let i = 0; i < w * h; i++) {
    if (mask.data[4 * i + 3] < 128) continue;
    const confidence = maskPalette.get((mask.data[4 * i] << 16) | (mask.data[4 * i + 1] << 8) | mask.data[4 * i + 2]);
    if (confidence === undefined) throw Error('A colour of the mask is not in its official table');
    if (!isGap(source[i], confidence)) continue;
    fine[i] = fillGap(source, i % w, i / w | 0, w, h, confidence);
    (fine[i] ? filled : gaps)[(i / w >> 1) * W + (i % w >> 1)] += 1 / 4;
  }
  // Average reflectance, not thickness: this is what a distant camera sees.
  const map = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = 2 * y * w + 2 * x;
    map[y * W + x] = (fine[i] + fine[i + 1] + fine[i + w] + fine[i + w + 1]) / 4;
  }
  return { map, gaps, filled, top: Math.ceil(first / 2), bottom: Math.floor(last / 2), retrieved: retrieved / (w * h) };
}

// Neighbouring passes are about 100 minutes apart, so clouds jump where the
// later pass lies on top of the earlier one. That line is the eastern edge of
// the later swath. Its shape follows from the orbit: inclination 98.7 degrees
// and 25.36 degrees of Earth rotation per turn. The distance from the ground
// track, 14.5 degrees, is the value that fits the jumps of both days best.
export function swathEdge(inclination = 98.7, reach = 14.5) {
  const rad = Math.PI / 180, i = inclination * rad, b = reach * rad, edge = new Float32Array(H).fill(NaN), points = [];
  for (let u = -89; u <= 89; u += .05) {
    const a = u * rad, side = Math.sin(b);
    const x = Math.cos(a) * Math.cos(b), y = Math.sin(a) * Math.cos(i) * Math.cos(b) + Math.sin(i) * side;
    const z = Math.sin(a) * Math.sin(i) * Math.cos(b) - Math.cos(i) * side;
    points.push([Math.asin(z) / rad, Math.atan2(y, x) / rad - u / 360 * 25.36]);
  }
  for (let y = 0; y < H; y++) {
    const latitude = 90 - (y + .5) * 180 / H;
    let near = .2;
    for (const [lat, lon] of points) if (Math.abs(lat - latitude) < near) { near = Math.abs(lat - latitude); edge[y] = lon * DEG; }
  }
  return edge;
}

// Width of the taper on the brighter side of a border, in pixels of the map.
const TAPER = 60;

// Thin the brighter side of each border towards the darker one. The taper is
// one smooth curve of the distance alone, so it draws no pattern of its own.
// Cloud is only ever taken away, never added.
export function easeOrbits(day) {
  const { map } = day, shape = swathEdge(), rows = [];
  for (let y = day.top; y <= day.bottom; y++) if (!Number.isNaN(shape[y])) rows.push(y);
  const y0 = rows[0], y1 = rows[rows.length - 1], T = 8, blocks = Math.floor((y1 - y0 + 1) / T);
  const value = (y, x) => map[y * W + wrap(x)];
  // Mean jump over 24 rows along the leaning line, for one offset.
  const jumpAt = (b, offset) => {
    let l = 0, r = 0, n = 0;
    for (let y = Math.max(y0, y0 + b * T - 8); y < Math.min(y1, y0 + b * T + 16); y++) {
      const x = Math.round(offset + shape[y]);
      if (wrap(x) < 6 || wrap(x) > W - 6) continue; // the date line, see below
      l += value(y, x - 1) + value(y, x - 2); r += value(y, x) + value(y, x + 1); n += 2;
    }
    return n ? Math.abs(l - r) / n : 0;
  };
  let best = 0, start = 0, total = 0, n = 0;
  for (let x0 = 0; x0 < ORBIT; x0++) {
    let score = 0;
    for (let k = 0; k < 14; k++) for (let b = 6; b < blocks - 6; b += 3) score += jumpAt(b, x0 + k * ORBIT);
    total += score; n++;
    if (score > best) { best = score; start = x0; }
  }
  const out = Float32Array.from(map), R = 12, span = 2 * R + 1;
  for (let k = 0; k < 15; k++) {
    // Follow the line from north to south within one degree of the model.
    const centre = start + k * ORBIT;
    if (centre - ORBIT * 14 > start - 8) break;
    const cost = new Float32Array(blocks * span), from = new Int16Array(blocks * span);
    for (let b = 0; b < blocks; b++) for (let i = 0; i < span; i++) {
      let low = b ? Infinity : 0;
      if (b) for (let s = -2; s <= 2; s++) {
        if (i + s < 0 || i + s >= span) continue;
        const c = cost[(b - 1) * span + i + s] + .02 * Math.abs(s);
        if (c < low) { low = c; from[b * span + i] = i + s; }
      }
      cost[b * span + i] = low - jumpAt(b, centre + i - R) + .001 * Math.abs(i - R);
    }
    const line = new Float32Array(blocks);
    let i = 0;
    for (let q = 1; q < span; q++) if (cost[(blocks - 1) * span + q] < cost[(blocks - 1) * span + i]) i = q;
    for (let b = blocks - 1; b >= 0; b--) { line[b] = centre + i - R; i = from[b * span + i]; }

    const left = new Float32Array(H), right = new Float32Array(H), at = new Int32Array(H);
    for (const y of rows) {
      const b = clamp((y - y0) / T - .5, 0, blocks - 1), b0 = Math.floor(b), b1 = Math.min(blocks - 1, b0 + 1);
      const x = at[y] = Math.round(line[b0] + (line[b1] - line[b0]) * (b - b0) + shape[y]);
      for (let s = 2; s < 12; s++) { left[y] += value(y, x - 1 - s) / 10; right[y] += value(y, x + s) / 10; }
    }
    for (const y of rows) {
      let l = 0, r = 0, weight = 0;
      for (let v = -18; v <= 18; v++) {
        if (y + v < y0 || y + v > y1) continue;
        const g = Math.exp(-v * v / 98);
        l += g * left[y + v]; r += g * right[y + v]; weight += g;
      }
      l = l / weight + .01; r = r / weight + .01;
      const keep = Math.min(l, r) / Math.max(l, r), side = l > r ? -1 : 1;
      if (keep > .97) continue;
      // Four columns on the darker side can hold spill from the brighter pass.
      for (let d = -4; d < 0; d++) {
        const j = y * W + wrap(at[y] + (side > 0 ? d : -1 - d));
        out[j] = Math.min(out[j], 1.25 * Math.min(l, r));
      }
      for (let d = 0; d < TAPER; d++) {
        const j = y * W + wrap(at[y] + (side > 0 ? d : -1 - d));
        out[j] = Math.min(out[j], map[j] * (keep + (1 - keep) * smooth(0, TAPER, d)));
      }
    }
  }
  day.map = out;
  // How much of the reflected light of the whole map this takes away.
  const thinned = +(1 - globalMean(out) / globalMean(map)).toFixed(4);
  return { firstBorder: +(start / DEG).toFixed(1), jumpAgainstMean: +(best * n / total).toFixed(2), thinned };
}

// The left edge of the map is 24 hours later than the right edge. The left
// edge of the day before fits. Change over along the path of least difference.
function closeDateLine(day, before) {
  const from = 14, to = 330, span = to - from;
  const cost = new Float32Array(H * span), back = new Int16Array(H * span);
  const blur = new Float32Array(H * to);
  for (let y = 0; y < H; y++) for (let x = from; x < to; x++) {
    let s = 0;
    for (let u = -3; u <= 3; u++) s += Math.abs(day.map[y * W + x + u] - before.map[y * W + x + u]);
    blur[y * to + x] = s / 7;
  }
  for (let y = 0; y < H; y++) for (let i = 0; i < span; i++) {
    let low = y ? Infinity : 0;
    if (y) for (let s = -2; s <= 2; s++) {
      if (i + s < 0 || i + s >= span) continue;
      const c = cost[(y - 1) * span + i + s] + .002 * Math.abs(s);
      if (c < low) { low = c; back[y * span + i] = i + s; }
    }
    cost[y * span + i] = low + blur[y * to + i + from] + .004;
  }
  let i = 0;
  for (let q = 1; q < span; q++) if (cost[(H - 1) * span + q] < cost[(H - 1) * span + i]) i = q;
  const out = Float32Array.from(day.map);
  let used = 0;
  for (let y = H - 1; y >= 0; y--) {
    // Keep the same width on the ground towards the poles.
    const x0 = i + from, half = Math.min(90, 14 / Math.cos((y / H - .5) * Math.PI));
    for (let x = 0; x < x0 + half; x++) {
      const share = smooth(half, -half, x - x0), j = y * W + x;
      out[j] = day.map[j] + (before.map[j] - day.map[j]) * share;
      for (const key of COUNTED) day[key][j] += (before[key][j] - day[key][j]) * share;
      if (share > .5) used += Math.cos((y / H - .5) * Math.PI);
    }
    i = back[y * span + i];
  }
  day.map = out;
  return used / (W * H * 2 / Math.PI);
}

// South of India the retrieval took the mirror image of the Sun on calm water
// for cloud. This was identified by eye in SOURCE.glint, the true-colour daily
// mosaic of the same satellite and day (283,519 bytes on 22 December 2026,
// SHA-256 1c1ce55fd9db38f34dcdb964720a63ee914c962ec7521ac84c6d2deb905f2747).
// It shows a smooth grey streak from the strait between India and Sri Lanka to
// 8 degrees south, and the thickness map has a strip along the same path. The
// outline below was drawn by hand. The day before, the reflection lay
// elsewhere, so its values are used.
const GLINT = [[2938, 905, 26], [2950, 985, 30], [2968, 1050, 28], [2982, 1118, 26]];
function removeGlint(day, before) {
  let used = 0;
  for (let y = 870; y < 1150; y++) {
    let k = 0;
    while (k < GLINT.length - 2 && y > GLINT[k + 1][1]) k++;
    const [xa, ya, ra] = GLINT[k], [xb, yb, rb] = GLINT[k + 1], t = clamp((y - ya) / (yb - ya), 0, 1);
    const centre = xa + (xb - xa) * t, radius = ra + (rb - ra) * t;
    const ends = smooth(880, 905, y) * smooth(1140, 1118, y);
    for (let x = 2880; x < 3050; x++) {
      const share = ends * smooth(radius + 12, radius, Math.abs(x - centre)), j = y * W + x;
      if (!share) continue;
      day.map[j] += (before.map[j] - day.map[j]) * share;
      for (const key of COUNTED) day[key][j] += (before[key][j] - day[key][j]) * share;
      used += share * Math.cos((y / H - .5) * Math.PI);
    }
  }
  return used / (W * H * 2 / Math.PI);
}

// No daylight, no optical thickness: on this date the data end near 80 degrees.
// Each cap is covered by a disc of measured clouds copied from next to it, but
// from the day before. The same day would show each cloud twice, side by side.
// The disc is chosen for the smallest difference along the join.
function fillPole(day, before, north) {
  const polar = (map, c, lon) => {           // colatitude and longitude, degrees
    const y = clamp((north ? c : 180 - c) * DEG - .5, 0, H - 1), x = wrap((lon + 180) * DEG - .5);
    const y0 = Math.floor(y), x0 = Math.floor(x), v = y - y0, u = x - x0, y1 = Math.min(H - 1, y0 + 1), x1 = wrap(x0 + 1);
    return (map[y0 * W + x0] * (1 - u) + map[y0 * W + x1] * u) * (1 - v) + (map[y1 * W + x0] * (1 - u) + map[y1 * W + x1] * u) * v;
  };
  const rad = Math.PI / 180, edge = (north ? day.top : H - 1 - day.bottom) / DEG + .35, join = 2.6;
  const map = Float32Array.from(day.map), source = before.map;
  // Rotate the cap onto a disc centred at colatitude c0 and longitude l0, then
  // turn it by a. A rotation of the sphere keeps size and shape.
  const place = (c, lon, c0, l0, a) => {
    const s = Math.sin(c * rad), p = [s * Math.cos((lon + a) * rad), s * Math.sin((lon + a) * rad), Math.cos(c * rad)];
    const q = [p[0] * Math.cos(c0 * rad) + p[2] * Math.sin(c0 * rad), p[1], p[2] * Math.cos(c0 * rad) - p[0] * Math.sin(c0 * rad)];
    return [Math.acos(clamp(q[2], -1, 1)) / rad, Math.atan2(q[1], q[0]) / rad + l0];
  };
  // Longitudes near the date line stay out: that strip is already in use.
  let best = Infinity, pose = null;
  for (const c0 of [edge * 2 + join + 1, edge * 2 + join + 5]) for (let l0 = -110; l0 <= 140; l0 += 5) for (let a = 0; a < 360; a += 15) {
    let sum = 0;
    for (let lon = -180; lon < 180; lon += 4) for (const d of [.5, 1.3, 2.1]) {
      const [c, l] = place(edge + d, lon, c0, l0, a);
      sum += (polar(source, c, l) - polar(map, edge + d, lon)) ** 2;
    }
    if (sum < best) { best = sum; pose = [c0, l0, a]; }
  }
  let filled = 0;
  for (let y = 0; y < (edge + join) * DEG; y++) {
    const c = (y + .5) / DEG, row = north ? y : H - 1 - y;
    for (let x = 0; x < W; x++) {
      const lon = (x + .5) / DEG - 180;
      const share = smooth(edge + join, edge + .3, c);
      if (!share) continue;
      const [cs, ls] = place(c, lon, ...pose);
      const j = row * W + x;
      day.map[j] = map[j] + (polar(source, cs, ls) - map[j]) * share;
      for (const key of COUNTED) day[key][j] += (polar(before[key], cs, ls) - day[key][j]) * share;
      if (share > .5) filled += Math.sin(c * rad);
    }
  }
  return {
    share: filled / (W * H * 2 / Math.PI), edgeLatitude: +((north ? 1 : -1) * (90 - edge)).toFixed(1),
    copiedFrom: { latitude: +((north ? 1 : -1) * (90 - pose[0])).toFixed(1), longitude: pose[1], turn: pose[2] },
  };
}

const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
  `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">` +
  `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">Earth clouds, 20 March 2026, VIIRS on NOAA-20</rdf:li></rdf:Alt></dc:title>` +
  `<dc:source>https://doi.org/10.5067/VIIRS/CLDPROP_L2_VIIRS_NOAA20.011</dc:source>` +
  `<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">NASA data, no restrictions on use or redistribution. Imagery from NASA GIBS, part of ESDIS.</rdf:li></rdf:Alt></dc:rights>` +
  `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">Cloud reflectance from measured optical thickness, sRGB transfer curve. Mainly 20 March 2026. A strip along the date line and one south of India are from 19 March. Beyond about 80 degrees latitude the clouds are filled in from 19 March, not measured there. Processed by scripts/pack-earth-clouds.mjs.</rdf:li></rdf:Alt></dc:description>` +
  `</rdf:Description></rdf:RDF></x:xmpmeta>`;

// A short Gaussian in both directions. It takes out the grain of single
// pixels, which costs most of the file size and flickers on a moving globe.
function blur(map, sigma) {
  const k = [-2, -1, 0, 1, 2].map(d => Math.exp(-d * d / (2 * sigma * sigma)));
  const sum = k.reduce((a, b) => a + b), mid = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let d = -2; d <= 2; d++) s += k[d + 2] * map[y * W + wrap(x + d)];
    mid[y * W + x] = s / sum;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let d = -2; d <= 2; d++) s += k[d + 2] * mid[clamp(y + d, 0, H - 1) * W + x];
    out[y * W + x] = s / sum;
  }
  return out;
}

async function encode(map, { width, quality, soften }) {
  if (soften) map = blur(map, soften);
  const step = W / width, height = width / 2;
  const grey = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let s = 0;
    for (let v = 0; v < step; v++) for (let u = 0; u < step; u++) s += map[(y * step + v) * W + x * step + u];
    grey.fill(Math.round(255 * toSRGB(clamp(s / step / step / PEAK, 0, 1))), 3 * (y * width + x), 3 * (y * width + x) + 3);
  }
  const bytes = await sharp(grey, { raw: { width, height, channels: 3 } })
    .withXmp(xmp).webp({ quality, effort: 6, smartDeblock: true }).toBuffer();
  const { data } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  let squared = 0;
  for (let i = 0; i < width * height; i++) squared += (data[3 * i] - grey[3 * i]) ** 2;
  return { bytes, psnr: 10 * Math.log10(255 ** 2 * width * height / squared) };
}

async function shipped() {
  for (const { file, width, sha256: expected } of [...OUTPUT, ...SMALL]) {
    const bytes = await readFile(new URL(file, media)), meta = readWebP(bytes);
    if (sha256(bytes) !== expected) throw Error(`${file} does not match the recorded SHA-256`);
    if (meta.width !== width || meta.height !== width / 2) throw Error(`${file} has the wrong size`);
    if (file.includes('clouds') && !meta.xmp.includes('CLDPROP_L2_VIIRS_NOAA20')) throw Error(`${file} lost its credit`);
  }
}

async function shrink({ from, width, quality }) {
  const { data, info } = await sharp(await readFile(new URL(from, media))).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const step = info.width / width, height = info.height / step, out = Buffer.alloc(width * height * 3);
  const linear = Float64Array.from({ length: 256 }, (_, b) => toLinear(b / 255));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let v = 0; v < step; v++) for (let u = 0; u < step; u++) s += linear[data[3 * ((y * step + v) * info.width + x * step + u) + c]];
    out[3 * (y * width + x) + c] = Math.round(255 * toSRGB(s / step / step));
  }
  const image = sharp(out, { raw: { width, height, channels: 3 } });
  return (from.includes('clouds') ? image.withXmp(xmp) : image).webp({ quality, effort: 6 }).toBuffer();
}

async function main(args) {
  const raw = args.find(a => a.startsWith('--raw='))?.slice(6), check = args.includes('--check');
  const preview = args.find(a => a.startsWith('--preview='))?.slice(10);
  sharp.concurrency(2);
  if (args.includes('--small')) {
    for (const target of SMALL) {
      const bytes = await shrink(target), hash = sha256(bytes);
      if (!check) await writeFile(new URL(target.file, media), bytes);
      else if (hash !== target.sha256) throw Error(`${target.file} differs from the recorded SHA-256`);
      console.log(target.file, bytes.length, hash);
    }
    return;
  }
  if (!raw) {
    if (!check) throw Error('Run node scripts/pack-earth-clouds.mjs --raw=DIR [--check]');
    await shipped();
    console.log('The shipped cloud maps match their recorded SHA-256.');
    return;
  }
  const input = {};
  for (const [key, [name, hash]] of Object.entries(INPUT)) {
    input[key] = await readFile(path.join(raw, name));
    if (sha256(input[key]) !== hash) throw Error(`${name} has changed. Check its provenance first.`);
  }
  const palette = readPalette(input.palette.toString('utf8'));
  if (palette.size !== 252) throw Error('Expected 252 colours in the official table');
  const confidence = readConfidence(input.maskPalette.toString('utf8'));
  if (confidence.size !== 101) throw Error('Expected 101 colours in the official table of the mask');
  const day = await readDay(input.day, palette, input.dayMask, confidence);
  const before = await readDay(input.before, palette, input.beforeMask, confidence);
  const report = { retrievedShare: +day.retrieved.toFixed(4) };
  report.orbits = [easeOrbits(day), easeOrbits(before)];
  report.glintShare = +removeGlint(day, before).toFixed(5);
  report.dayBeforeShare = +closeDateLine(day, before).toFixed(4);
  report.north = fillPole(day, before, true);
  report.south = fillPole(day, before, false);
  report.meanReflectance = +globalMean(day.map).toFixed(4);
  report.filledShare = countShare(globalMean(day.filled), FILLED);
  report.gapShare = countShare(globalMean(day.gaps), GAPS);
  report.files = [];
  for (const target of OUTPUT) {
    const { bytes, psnr } = await encode(day.map, target), hash = sha256(bytes);
    report.files.push({ file: target.file, bytes: bytes.length, sha256: hash, psnrDb: +psnr.toFixed(2) });
    if (preview) await sharp(bytes).png().toFile(path.join(preview, target.file.replace('.webp', '.png')));
    else if (!check) await writeFile(new URL(target.file, media), bytes);
    else if (hash !== target.sha256) throw Error(`${target.file} differs from the recorded SHA-256`);
  }
  if (check) await shipped();
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
