// Small helpers for the pack: FITS images, tangent plane, blur, pictures to look at.
import { readFileSync } from 'node:fs';
export const D = Math.PI / 180;
export function csv(file) {
  const [head, ...rows] = readFileSync(file, 'utf8').trim().split('\n'), names = head.split(',');
  const table = Object.fromEntries(names.map(n => [n, new Float64Array(rows.length)]));
  rows.forEach((r, i) => r.split(',').forEach((v, k) => { table[names[k]][i] = v === '' || v === 'null' ? NaN : +v; }));
  return { length: rows.length, ...table };
}
/** First image of a FITS file with 32 bit floats, header read as text only. */
export function fits(file) {
  const b = readFileSync(file), card = {};
  let at = 0, end = false;
  while (!end) for (let k = 0; k < 36; k++, at += 80) {
    const c = b.toString('latin1', at, at + 80), key = c.slice(0, 8).trim();
    if (key === 'END') end = true; else if (!end && c[8] === '=' && !(key in card)) card[key] = c.slice(10).split('/')[0].trim();
  }
  if (+card.BITPIX !== -32) throw Error('Expected 32 bit floats in ' + file);
  const w = +card.NAXIS1, h = +card.NAXIS2, data = new Float32Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = b.readFloatBE(at + 4 * i);
  const ra = +card.CRVAL1, dec = +card.CRVAL2, step = +card.CDELT2;
  return { w, h, data, ra, dec, step, card,
    // xi to the east and eta to the north in degrees on the tangent plane of the picture
    at(xi, eta) { return bilinear(data, w, h, -xi / step + +card.CRPIX1 - 1, eta / step + +card.CRPIX2 - 1); } };
}
export function bilinear(data, w, h, x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 0;
  const k = j * w + i;
  return (data[k] * (1 - u) + data[k + 1] * u) * (1 - v) + (data[k + w] * (1 - u) + data[k + w + 1] * u) * v;
}
/** Gnomonic projection: east and north of the centre in degrees. */
export function tangent(ra0, dec0, ra, dec) {
  const a = (ra - ra0) * D, s = Math.sin(dec * D), c = Math.cos(dec * D), s0 = Math.sin(dec0 * D), c0 = Math.cos(dec0 * D);
  const q = s0 * s + c0 * c * Math.cos(a);
  return [c * Math.sin(a) / q / D, (c0 * s - s0 * c * Math.cos(a)) / q / D];
}
export function blur(map, w, h, sigma) {
  if (sigma < .2) return Float32Array.from(map);
  const r = Math.ceil(sigma * 3), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-(((i - r) / sigma) ** 2) / 2));
  const sum = k.reduce((a, b) => a + b); k.forEach((v, i) => { k[i] = v / sum; });
  const pass = (src, dst, step, other, len, lines) => {
    for (let l = 0; l < lines; l++) for (let i = 0; i < len; i++) {
      let v = 0;
      for (let q = -r; q <= r; q++) { const p = i + q; if (p >= 0 && p < len) v += src[l * other + p * step] * k[q + r]; }
      dst[l * other + i * step] = v;
    }
  };
  const a = new Float32Array(w * h), b = new Float32Array(w * h);
  pass(map, a, 1, w, w, h); pass(a, b, w, 1, h, w);
  return b;
}
export function quantile(values, q) { const v = Float32Array.from(values).sort(); return v[Math.min(v.length - 1, Math.floor(q * v.length))]; }
/** Grey or colour preview, one array per channel, values 0 to 1. */
export async function picture(sharp, file, w, h, channels, flip = true) {
  const n = channels.length, out = Buffer.alloc(w * h * n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < n; c++)
    out[((flip ? h - 1 - y : y) * w + x) * n + c] = 255 * Math.max(0, Math.min(1, channels[c][y * w + x]));
  await sharp(out, { raw: { width: w, height: h, channels: n } }).png().toFile(file);
}
/** Blur each place just as far as it takes to gather a given number of stars. counts and map are per square degree. */
export function settle(map, counts, w, h, step, need, sigmas) {
  const out = new Float32Array(w * h), weight = new Float32Array(w * h);
  let last = null;
  for (const sigma of sigmas) {
    const m = blur(map, w, h, sigma), c = blur(counts, w, h, sigma), area = 4 * Math.PI * (sigma * step) ** 2;
    // Two neighbouring widths are mixed, so that no border shows between them.
    for (let i = 0; i < m.length; i++) { const t = Math.min(1 - weight[i], Math.max(0, 1.6 * c[i] * area / need - .6)); out[i] += t * m[i]; weight[i] += t; }
    last = m;
  }
  for (let i = 0; i < out.length; i++) out[i] += (1 - weight[i]) * last[i];
  return out;
}
