// LMC and SMC: planes of old light, young stars and dust from Gaia DR3 counts per HEALPix cell.
import { readdirSync } from 'node:fs';
import { blur, csv, fits, quantile, settle, tangent, D } from './util.mjs';
import { centre } from './healpix.mjs';
import { toDisc, toSky } from './pack-distant.mjs';

const { max, min, hypot, floor, PI, exp, log2, abs } = Math;
export const CLOUDS = {
  LMC: { file: 'lmc', ra: 80.89, dec: -69.756, pa: 139.1, inc: 34, kpc: 163000 / 3261.563777, radius: 8.2, bend: .03, size: 640, reach: 10.4, step: .02, quiet: 700 },
  SMC: { file: 'smc', ra: 13.1875, dec: -72.8286, pa: 155.3, inc: 45, kpc: 200000 / 3261.563777, radius: 6.4, bend: 0, size: 512, reach: 7.2, step: .02, quiet: 260 }
};

export const table = (raw, name) => csv(`${raw}/gaia/${name}.csv`);

/** Counts per square degree on a tangent plane, east to the left. */
export function skyMaps(id, raw) {
  const spec = CLOUDS[id], cells = table(raw, spec.file), { reach, step } = spec, N = 2 * Math.round(reach / step);
  const keys = ['n', 'y1', 'y2', 'y3', 'rg', 'rc', 'rcc', 'f', 'fb', 'fr'], maps = Object.fromEntries(keys.map(k => [k, new Float32Array(N * N)]));
  // Each cell of 1.7 arcminutes is spread over 9 points inside its outline.
  const inner = [1 / 6, .5, 5 / 6], share = 1 / 9 / step / step;
  for (let i = 0; i < cells.length; i++) for (const u of inner) for (const v of inner) {
    const [xi, eta] = tangent(spec.ra, spec.dec, ...centre(11, cells.h[i], u, v));
    const x = floor(N / 2 - xi / step), y = floor(N / 2 + eta / step);
    if (x < 0 || y < 0 || x >= N || y >= N) continue;
    for (const k of keys) maps[k][y * N + x] += cells[k][i] * share;
  }
  return { spec, N, step, maps, at: (m, xi, eta) => { const x = N / 2 - xi / step - .5, y = N / 2 + eta / step - .5, i = floor(x), j = floor(y), u = x - i, v = y - j;
    if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return 0; const k = j * N + i;
    return (m[k] * (1 - u) + m[k + 1] * u) * (1 - v) + (m[k + N] * (1 - u) + m[k + N + 1] * u) * v; } };
}
/** Warm dust at 22 micron marks the regions where stars form now. The tiles of the survey are joined on the sky grid. */
function warm(spec, raw, N, step) {
  const s0 = Math.sin(spec.dec * D), c0 = Math.cos(spec.dec * D), sum = new Float32Array(N * N), weight = new Float32Array(N * N);
  for (const file of readdirSync(`${raw}/wise22`).filter(f => f.startsWith(spec.file) && f.endsWith('.fits'))) {
    const tile = fits(`${raw}/wise22/${file}`);
    // The centre of 30 Doradus is saturated and empty in the survey. It takes the brightest value beside it.
    const empty = [...tile.data.keys()].filter(i => !Number.isFinite(tile.data[i])), beside = i => [-1, 0, 1].flatMap(j => [-1, 0, 1].map(k => tile.data[i + j * tile.w + k])).filter(Number.isFinite);
    for (const [i, v] of empty.map(i => [i, max(0, ...beside(i))])) tile.data[i] = v;
    const level = quantile(tile.data.filter(v => v > 0), .5), half = tile.w * tile.step / 2;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (N / 2 - i - .5) * step * D, y = (j + .5 - N / 2) * step * D, q = c0 - y * s0;
      const [xi, eta] = tangent(tile.ra, tile.dec, spec.ra + Math.atan2(x, q) / D, Math.atan2(s0 + y * c0, hypot(x, q)) / D);
      const w = min(1, (half - .02 - max(abs(xi), abs(eta))) / .25);   // tiles fade into each other
      if (!(w > 0)) continue;
      const v = tile.at(xi, eta);
      if (v > 0) { sum[j * N + i] += w * (v - level); weight[j * N + i] += w; }
    }
  }
  // Its brightness spans a factor of a thousand. The power keeps 30 Doradus in front and the other regions visible.
  const joined = sum.map((v, i) => weight[i] ? v / weight[i] : 0), wide = blur(joined.map(v => min(v, spec.quiet)), N, N, 14);
  return blur(joined.map((v, i) => max(0, v - max(0, wide[i]) - spec.quiet) ** .6), N, N, .7);
}
/** Planes seen from the pole of the adopted plane, and the brightest members. */
export function cloud(id, raw) {
  const { spec, N, step, maps, at } = skyMaps(id, raw), S = spec.size, sky = toSky(spec), disc = toDisc(spec);
  const plane = m => { const out = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = 2 * (i + .5) / S - 1, y = 2 * (j + .5) / S - 1; if (hypot(x, y) < 1.02) out[j * S + i] = at(m, ...sky(x, y)); } return out; };
  // Level of the remaining foreground: the median along the rim of the disc.
  const rim = m => { const v = []; for (let k = 0; k < 720; k++) { const a = k * PI / 360, q = at(m, ...sky(.99 * Math.cos(a), .99 * Math.sin(a))); if (q > 0) v.push(q); } return v.length ? quantile(v, .4) : 0; };
  const less = (m, sigmas, need, counts = m) => { const b = settle(m, counts, N, N, step, need, sigmas), e = rim(b); return b.map(v => max(0, v - e)); };
  // Old stars: red clump and red giants. Giants are brighter and lose fewer stars to crowding in the bar.
  const giants = less(maps.rg, [1.2, 1.8, 2.8, 4.5, 7, 11], 90), clump = less(maps.rc, [1.2, 1.8, 2.8, 4.5, 7, 11], 90), sum = m => m.reduce((a, b) => a + b, 0), g = sum(clump) / max(1, sum(giants));
  const old = giants.map((v, i) => .6 * g * v + .4 * clump[i]);
  // Young stars: the three age groups of Luri et al. (2021), weighted by the light of a typical star of each.
  const young = less(maps.y1.map((v, i) => 7 * v + 2.2 * maps.y2[i] + .55 * maps.y3[i]), [1.1, 1.7, 2.6, 4, 6, 9, 13], 14, maps.y1.map((v, i) => 2 * v + 1.5 * maps.y2[i] + maps.y3[i]));
  // Dust: mean colour of the red clump, averaged over at least 60 stars. Clump stars lie on both sides of the dust,
  // so their mean shows about half of the reddening. Only the pattern is used, the depth in the volume is a model.
  let need = 60, colour = new Float32Array(N * N), done = new Uint8Array(N * N), seen = new Float32Array(N * N);
  for (const sigma of [1.2, 1.8, 2.7, 4, 6, 9, 14]) {
    const c = blur(maps.rc, N, N, sigma), cc = blur(maps.rcc, N, N, sigma), stars = 4 * PI * (sigma * step) ** 2;
    for (let i = 0; i < c.length; i++) if (!done[i] && c[i] * stars > need) { colour[i] = cc[i] / 100 / c[i]; seen[i] = 1; done[i] = 1; }
  }
  const dense = blur(maps.rc, N, N, 4), top = quantile(dense.filter(v => v > 0), .995);
  const zero = quantile(colour.filter((v, i) => seen[i] && dense[i] > .06 * top), .12);
  const redder = colour.map((v, i) => seen[i] ? max(0, v - zero - .012) * min(1, max(0, (dense[i] / top - .015) / .06)) : 0);
  const dust = blur(redder, N, N, .7);
  const list = table(raw, spec.file + '-stars'), stars = [];
  for (let i = 0; i < list.length; i++) {
    const [xi, eta] = tangent(spec.ra, spec.dec, list.ra[i], list.dec[i]), [x, y] = disc(xi, eta);
    if (hypot(x, y) < .97) stars.push({ x, y, g: list.g[i], c: list.c[i] });
  }
  return { id, spec, size: S, old: plane(old), young: plane(young), dust: plane(dust), glow: plane(warm(spec, raw, N, step)), stars,
    note: `clump zero ${zero.toFixed(3)}` };
}
