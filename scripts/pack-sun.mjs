#!/usr/bin/env node
// Build the two Sun maps from flattened SDO/HMI continuum quick-look images.
// Usage: node scripts/pack-sun.mjs INPUT_DIRECTORY [OUTPUT_DIRECTORY]
// Input: YYYYMMDD_HHMMSS_4096_HMIIF.jpg files covering one solar rotation. See STELLAR-SURFACES.md.
// Output: photosphere-4k.webp, faculae-2k.webp and ar13664-1k.webp, a close view at the sampling of the instrument.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const { PI, sin, cos, asin, atan2, sqrt, hypot, floor, round, abs, min, max } = Math;
const [input, output = 'assets/sun'] = process.argv.slice(2);
const RAD = PI / 180, N = 4096, DISTANCE = 215; // solar radii, close enough for the small perspective term
const CLOSE = { image: '20240509_000000', west: 332, north: -10.5, span: 30, width: 1024, height: 512 }; // degrees and pixels
const mod = (a, n) => ((a % n) + n) % n;
const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Luma of the published colour table against brightness relative to the quiet Sun.
// Matched to the grey quick-look image taken 4.6 minutes later on 8 May 2024, whose
// scale follows from the limb darkening of Hestroffer and Magnan (1998), equation 5.
const SCALE = [[0, 0], [2.5, .02], [25.3, .049], [82.5, .242], [116, .441], [132.5, .544], [144.8, .65], [151.9, .714],
  [158.3, .762], [165.3, .813], [178.4, .891], [183.6, .916], [190, .945], [197.5, .979], [202.3, 1], [206.9, 1.021],
  [211.2, 1.04], [218.6, 1.071], [224, 1.093], [228.2, 1.113], [231.5, 1.14], [255, 1.3]];
export const LUT = Float32Array.from({ length: 2551 }, (_, i) => { const x = i / 10; let k = 1; while (k < SCALE.length - 1 && SCALE[k][0] < x) k++;
  const [a, u] = SCALE[k - 1], [b, v] = SCALE[k]; return u + (v - u) * (x - a) / (b - a); });

/** Heliographic latitude and Carrington longitude of the disc centre, Meeus chapters 25 and 29. */
export function solarCentre(ms) {
  const jd = ms / 864e5 + 2440587.5 + 69.2 / 86400, t = (jd - 2451545) / 36525;
  const mean = 280.46646 + 36000.76983 * t, M = (357.52911 + 35999.05029 * t) * RAD;
  const lon = mean + (1.914602 - .004817 * t) * sin(M) + .019993 * sin(2 * M) + .000289 * sin(3 * M) - .00569;
  const K = 73.6667 + 1.3958333 * (jd - 2396758) / 36525, a = (lon - K) * RAD, I = 7.25 * RAD;
  return { B0: asin(sin(a) * sin(I)), L0: mod(atan2(-sin(a) * cos(I), -cos(a)) / RAD - (jd - 2398220) * 360 / 25.38, 360) };
}
/** Drift against the Carrington grid in degrees a day, Snodgrass and Ulrich (1990). */
export const drift = lat => { const s = sin(lat) ** 2; return 14.713 - 2.396 * s - 1.787 * s * s - 14.1844; };

/** The seam factor restores the fine grain that averaging two images removed. Spots and pores stay as they are. */
const grain = (v, seam = 1) => { const d = v - 1, a = abs(d); return 1 + d * (1 + (seam - 1) * (1 - smooth(.04, .09, a))); };

export function fitDisc(data) {
  const points = [];
  for (let k = 0; k < 720; k++) { const c = cos(k / 360 * PI), s = sin(k / 360 * PI);
    for (let r = N * .4985; r > N * .4; r -= .25) { const x = round(N / 2 + r * c), y = round(N / 2 + r * s), i = (y * N + x) * 3; if (data[i] + data[i + 1] > 40) { points.push([x, y]); break; } } }
  let use = points, cx = 0, cy = 0, R = 0;
  for (let pass = 0; pass < 4; pass++) {
    const n = use.length, mx = use.reduce((a, p) => a + p[0], 0) / n, my = use.reduce((a, p) => a + p[1], 0) / n;
    let uu = 0, vv = 0, uv = 0, su = 0, sv = 0;
    for (const [x, y] of use) { const u = x - mx, v = y - my, q = u * u + v * v; uu += u * u; vv += v * v; uv += u * v; su += u * q; sv += v * q; }
    const d = 2 * (uu * vv - uv * uv), a = (su * vv - sv * uv) / d, b = (sv * uu - su * uv) / d;
    cx = mx + a; cy = my + b; R = sqrt(a * a + b * b + (uu + vv) / n);
    use = points.filter(([x, y]) => abs(hypot(x - cx, y - cy) - R) < 3);
  }
  if (use.length < 650) throw Error('The solar limb is incomplete.');
  return { cx, cy, R };
}

if (process.argv[1]?.endsWith('pack-sun.mjs')) {
  if (!input) throw Error('Name the folder with the SDO/HMI images.');
  const names = (await readdir(input)).filter(n => /^\d{8}_\d{6}_4096_HMIIF\.jpg$/.test(n)).sort(), hash = createHash('sha256');
  const shots = names.map(n => ({ n, ms: Date.UTC(+n.slice(0, 4), +n.slice(4, 6) - 1, +n.slice(6, 8), +n.slice(9, 11), +n.slice(11, 13), +n.slice(13, 15)) }));
  let turn = 0; shots.forEach((s, i) => { Object.assign(s, solarCentre(s.ms)); if (i && s.L0 > shots[i - 1].L0) turn -= 360; s.at = s.L0; s.cm = s.L0 + turn; });
  // The central meridian moves to lower longitudes. SEAM is the unwrapped longitude where the rotation starts.
  const SEAM = shots[0].cm - Number(process.env.SUN_SEAM ?? 30), W = 4096, H = 2048, FW = 2048, FH = 1024;
  let close = null, closeAt = null;
  const spot = new Float32Array(W * H), weight = new Float32Array(W * H), square = new Float32Array(W * H), fac = new Float32Array(FW * FH), facW = new Float32Array(FW * FH);
  for (let k = 0; k < shots.length; k++) {
    const s = shots[k], bytes = await readFile(join(input, s.n)); hash.update(bytes);
    const { data } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true }), { cx, cy, R } = fitDisc(data);
    const sb = sin(s.B0), cb = cos(s.B0), scale = R * sqrt(DISTANCE * DISTANCE - 1);
    const sample = (dl, lat) => { // contrast at a longitude offset from the central meridian
      const cl = cos(lat), x = cl * sin(dl), yy = sin(lat), zz = cl * cos(dl), y = yy * cb - zz * sb, z = yy * sb + zz * cb;
      if (z < .12) return -1; const f = scale / (DISTANCE - z), px = round(cx + x * f), py = round(cy - y * f);
      if (px < 0 || py < 0 || px >= N || py >= N) return -1;
      const i = (py * N + px) * 3; return LUT[round((.299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2]) * 10)]; };
    const muOf = (dl, lat) => sin(lat) * sb + cos(lat) * cos(dl) * cb;
    // Photosphere: the narrow strip that crosses the central meridian closest to this moment.
    const left = k + 1 < shots.length ? (s.cm - shots[k + 1].cm) / 2 : 1.65, right = k ? (shots[k - 1].cm - s.cm) / 2 : 1.65;
    for (let c = Math.ceil((s.cm - left - .2) / 360 * W); c <= (s.cm + right + .2) / 360 * W; c++) {
      const L = (c + .5) / W * 360; if (L > SEAM + .2 || L < SEAM - 360 - .2) continue;
      const d = L - s.cm, w = smooth(-left - .2, -left + .2, d) * (1 - smooth(right - .2, right + .2, d)) * (1 - smooth(SEAM - .2, SEAM + .2, L)) * smooth(SEAM - 360.2, SEAM - 359.8, L);
      if (w <= 0) continue; const X = mod(c, W);
      for (let r = 0; r < H; r++) { const lat = (.5 - (r + .5) / H) * PI; let sum = 0, n = 0;
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const v = sample((d + a / 3 * 360 / W) * RAD, lat + b / 3 * PI / H); if (v >= 0) { sum += v; n++; } }
        if (n) { spot[r * W + X] += w * sum / n; weight[r * W + X] += w; square[r * W + X] += w * w; } }
    }
    // Faculae: bright magnetic patches seen obliquely, followed with the surface rotation.
    for (let r = 0; r < FH; r++) { const lat = (.5 - (r + .5) / FH) * PI, rate = drift(lat);
      for (let c = 0; c < FW; c++) { let L = (c + .5) / FW * 360; L += 360 * Math.ceil((SEAM - 360 - L) / 360); if (L > SEAM) continue;
        const crossing = (s.cm - L) / 13.2, d = L + rate * crossing * -1 - s.cm; if (abs(d) > 82) continue;
        const mu = muOf(d * RAD, lat); if (mu < .2 || mu > .55) continue;
        const step = 360 / FW / 3; let sum = 0, n = 0;
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const v = sample((d + a * step) * RAD, lat + b * PI / FH / 3); if (v > .93) { sum += v - 1; n++; } }
        if (n > 5) { fac[r * FW + c] += sum / n; facW[r * FW + c]++; } } }
    // The great active region of May 2024 comes from one image, so its spots belong to a single moment.
    if (s.n.startsWith(CLOSE.image)) {
      const { west, north, span, width, height } = CLOSE, step = span / width; close = new Float32Array(width * height);
      const read = (L, lat) => { let d = L - mod(s.cm, 360); d -= 360 * round(d / 360); let sum = 0;
        for (const a of [-.25, .25]) for (const b of [-.25, .25]) sum += sample((d + a * step) * RAD, (lat + b * step) * RAD); return sum / 4; };
      for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) close[r * width + c] = read(west + (c + .5) * step, north - (r + .5) * step);
      closeAt = (L, lat) => { const c = (mod(L - west + 180, 360) - 180) / step, r = (north - lat) / step, edge = min(c, width - c, r, height - r);
        if (edge <= 1.5) return null; let sum = 0, n = 0;
        for (let y = floor(r - 1); y < r + 1; y++) for (let x = floor(c - 1); x < c + 1; x++) { sum += close[y * width + x]; n++; }
        return [sum / n, smooth(1.5, 70, edge)]; };
    }
    if (k % 20 === 0) console.log(s.n, 'B0', (s.B0 / RAD).toFixed(2), 'L0', s.L0.toFixed(2), 'R', R.toFixed(1));
  }
  // Beyond the measured latitudes the map returns to the quiet Sun.
  const bright = new Uint8Array(W * H), glow = new Uint8Array(FW * FH); let covered = 0;
  for (let i = 0; i < W * H; i++) { const lat = abs(90 - (floor(i / W) + .5) / H * 180), w = min(1, weight[i]) * (1 - smooth(74, 80, lat)); let v = weight[i] ? grain(spot[i] / weight[i], weight[i] / sqrt(square[i])) : 1; covered += w > .99;
    const near = closeAt?.((i % W + .5) / W * 360, 90 - (floor(i / W) + .5) / H * 180); if (near) v += (grain(near[0]) - v) * near[1];
    bright[i] = round(min(1, max(.05, 1 + (v - 1) * w) / 1.2) * 255); }
  for (let i = 0; i < FW * FH; i++) { const lat = abs(90 - (floor(i / FW) + .5) / FH * 180); glow[i] = facW[i] > 2 ? round(min(1, max(0, (fac[i] / facW[i] - .006) / .15) * (1 - smooth(66, 76, lat))) * 255) : 0; }
  if (!close) throw Error('The image of the close view is missing.');
  const fine = Uint8Array.from(close, v => round(min(1, max(.05, grain(v)) / 1.2) * 255));
  await mkdir(output, { recursive: true });
  const report = { images: names.length, first: names[0], last: names.at(-1), input: hash.digest('hex'), seam: mod(SEAM, 360).toFixed(2), covered: (covered / W / H).toFixed(4), close: CLOSE };
  for (const [name, data, width, height, quality] of [['photosphere-4k', bright, W, H, 84], ['faculae-2k', glow, FW, FH, 76],
    ['ar13664-1k', fine, CLOSE.width, CLOSE.height, 88]]) {
    if (process.env.SUN_PNG) await sharp(data, { raw: { width, height, channels: 1 } }).png().toFile(join(output, name + '.png'));
    const bytes = await sharp(data, { raw: { width, height, channels: 1 } }).webp({ quality, effort: 6 }).toBuffer();
    await writeFile(join(output, name + '.webp'), bytes); report[name] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }
  console.log(JSON.stringify(report, null, 2));
}
