// M31 and M33: measured planes of old light, young stars and dust, seen from the pole of the adopted disc.
import { csv, fits, blur, quantile, D } from './util.mjs';

const { sin, cos, tan, sqrt, exp, hypot, max, min, atan2, abs, floor, PI } = Math;
export const DISTANT = {
  M31: { file: 'm31', ra: 10.6846, dec: 41.2692, pa: 37.5, inc: 77.5, kpc: 2540000 / 3261.563777, radius: 25, bend: .012, size: 896,
    scale: 5.3, inner: 6.2, hideBulge: 2.6, mask: [[10.6743, 40.8652, .095, .03], [10.0921, 41.6853, .13, .13]], bright: [[-1.01, -.93, .125]], noise: .6 },
  M33: { file: 'm33', ra: 23.4621, dec: 30.66, pa: 22, inc: 54, kpc: 2730000 / 3261.563777, radius: 9.6, bend: -.05, size: 704,
    scale: 1.9, inner: 0, hideBulge: 0, mask: [], bright: [], noise: .5 }
};

/** Unit disc coordinates to gnomonic sky offsets in degrees, for a slightly warped disc at a finite distance. */
export function toSky({ pa, inc, kpc, radius, bend }) {
  const st = sin(pa * D), ct = cos(pa * D), si = sin(inc * D), ci = cos(inc * D), k = radius / kpc;
  return (x, y) => {
    const z = bend * (x * x + y * y - .18) * (.74 * x - .67 * y);
    // The frame of src/local-group.js with the sightline l and the line of nodes X: Y = (l x X) cos i - l sin i points
    // to the near side and Z = X x Y = (l x X) sin i + l cos i away from the Sun.
    const across = y * ci + z * si, depth = 1 - k * (y * si - z * ci), s = k / depth / D;
    return [(x * st - across * ct) * s, (x * ct + across * st) * s];
  };
}
/** The inverse for one direction, by iteration on the warp and the perspective. */
export function toDisc(spec) {
  const { pa, inc, kpc, radius, bend } = spec, st = sin(pa * D), ct = cos(pa * D), si = sin(inc * D), ci = cos(inc * D), k = radius / kpc;
  return (xi, eta) => {
    let x = 0, y = 0;
    for (let i = 0; i < 40; i++) {
      const z = bend * (x * x + y * y - .18) * (.74 * x - .67 * y), depth = 1 - k * (y * si - z * ci), s = depth * D / k;
      const nx = (xi * st + eta * ct) * s, across = (eta * st - xi * ct) * s, ny = (across - z * si) / ci;
      x += .6 * (nx - x); y += .6 * (ny - y);
      if (!(x * x + y * y < 9)) return [9, 9];
    }
    return [x, y];
  };
}

function median(data, w, h, r) {
  const out = new Float32Array(w * h), v = new Float32Array((2 * r + 1) ** 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0;
    for (let j = max(0, y - r); j <= min(h - 1, y + r); j += 1) for (let i = max(0, x - r); i <= min(w - 1, x + r); i += 1) v[n++] = data[j * w + i];
    out[y * w + x] = v.subarray(0, n).sort()[n >> 1];
  }
  return out;
}

/** Remove foreground stars: compact peaks of the 3.4 micron picture, then the same places at 12 micron. */
function clean(w1, w3, keep) {
  const { w, h } = w1, m1 = median(w1.data, w, h, 4), m3 = median(w3.data, w, h, 4);
  const noise = quantile(w1.data.map((v, i) => abs(v - m1[i])), .5) * 1.48;
  const star = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, excess = w1.data[i] - m1[i];
    if (excess < max(4 * noise, .12 * m1[i]) || keep(x, y)) continue;
    // Bright stars have wide wings.
    const r = min(9, 1 + Math.round(1.1 * Math.log2(1 + excess / (25 * noise))));
    for (let j = max(0, y - r); j <= min(h - 1, y + r); j++) for (let k = max(0, x - r); k <= min(w - 1, x + r); k++)
      if (hypot(k - x, j - y) <= r) star[j * w + k] = 1;
  }
  const a = w1.data.map((v, i) => star[i] ? m1[i] : v);
  // A real knot of warm dust is much brighter at 12 micron than a star. Only the starlike ones are replaced.
  const b = w3.data.map((v, i) => star[i] && w1.data[i] - m1[i] > .7 * (v - m3[i]) ? m3[i] : v);
  return [{ ...w1, data: a, at: w1.at }, { ...w3, data: b, at: w3.at }, star];
}
const sampler = (image, data) => (xi, eta) => {
  const { w, h, step, card } = image, x = -xi / step + +card.CRPIX1 - 1, y = eta / step + +card.CRPIX2 - 1;
  const i = floor(x), j = floor(y), u = x - i, v = y - j;
  if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 0;
  const k = j * w + i;
  return (data[k] * (1 - u) + data[k + 1] * u) * (1 - v) + (data[k + w] * (1 - u) + data[k + w + 1] * u) * v;
};

export function distant(id, raw) {
  const spec = DISTANT[id], { size: S } = spec, sky = toSky(spec);
  const w1 = fits(`${raw}/wise/${spec.file}-w1.fits`), w3 = fits(`${raw}/wise/${spec.file}-w3.fits`);
  const c0 = w1.w / 2, core = (id === 'M31' ? .32 : .02) / w1.step;
  const [c1, c3] = clean(w1, w3, (x, y) => hypot(x - c0, y - c0) < core);
  const s1 = sampler(w1, c1.data), s3 = sampler(w3, c3.data);
  const plane = f => { const m = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = 2 * (i + .5) / S - 1, y = 2 * (j + .5) / S - 1; m[j * S + i] = f(x, y, hypot(x, y)); } return m; };
  const covered = spec.mask.map(([ra, dec, r, uv]) => { const a = (ra - spec.ra) * D, q = cos(dec * D) * sin(a) / D; return [q, dec - spec.dec, r, uv]; });
  const blocked = (a, b) => covered.some(([x, y, r]) => hypot(a - x, b - y) < r);
  // M32 and M110 are drawn as bodies of their own. Their light is replaced by the opposite side of the disc.
  const take = s => plane((x, y, r) => { if (r > 1.35) return 0; const p = sky(x, y); return blocked(...p) ? s(...sky(-x, -y)) : s(...p); });
  let old = take(s1), dust = take(s3);
  const at = (m, x, y) => m[min(S - 1, max(0, floor((y + 1) * S / 2))) * S + min(S - 1, max(0, floor((x + 1) * S / 2)))];
  // Sky level outside of the disc.
  const edge = m => { const v = []; for (let k = 0; k < 720; k++) { const a = k * PI / 360; v.push(at(m, .985 * cos(a), .985 * sin(a))); } return quantile(v, .3); };
  const e1 = edge(old), e3 = edge(dust);
  old = old.map(v => max(0, v - e1)); dust = dust.map(v => max(0, v - e3));
  // Mean profile of the old disc. Near the centre of M31 only the major axis is free of the bulge.
  const bins = 200, profile = new Float64Array(bins);
  for (let b = 0; b < bins; b++) {
    const r = (b + .5) / bins, R = r * spec.radius, v = [], narrow = R < spec.inner ? .16 : R < 1.6 * spec.inner ? .5 : 1.6;
    for (let k = -60; k <= 60; k++) for (const side of [0, PI]) { const a = side + k / 60 * narrow; v.push(at(old, r * cos(a), r * sin(a))); }
    profile[b] = quantile(v, .5);
  }
  const mean = r => { const q = min(bins - 1.001, max(0, r * bins - .5)), i = floor(q), t = q - i; return profile[i] * (1 - t) + profile[i + 1] * t; };
  if (spec.hideBulge) {   // continue the exponential disc below the bulge
    const b0 = floor(spec.hideBulge * 1.9 / spec.radius * bins), base = profile[b0];
    for (let b = 0; b < b0; b++) profile[b] = min(profile[b], base * exp((b0 - b) / bins * spec.radius / spec.scale));
  }
  const measured = blur(old, S, S, id === 'M31' ? 2.2 : 1.6), unit = mean(8 / 25 * (id === 'M31' ? 1 : .6));
  // The disc of M31 has a height, and its light is stretched 4.6 times along Y here. Far from the major axis the
  // spheroid and that height hide the plane, so the mean profile takes over there.
  old = plane((x, y, r) => {
    if (r > 1) return 0;
    const R = r * spec.radius, m = mean(r), v = at(measured, x, y);
    const free = spec.inner ? min(1, max(0, (R - .75 * spec.inner) / (.6 * spec.inner))) * min(1, max(0, (abs(x) / max(r, 1e-6) - .45) / .35)) : 1;
    return (m * (1 - free) + free * min(v, 1.7 * m + .02 * unit)) / unit;
  });
  // Starlight contributes a little at 12 micron.
  const share = quantile(Array.from({ length: 720 }, (_, k) => { const a = k * PI / 360, r = .1 * spec.scale / spec.radius * 5; return at(dust, r * cos(a), r * sin(a)) / max(1e-6, at(measured, r * cos(a), r * sin(a))); }), .08);
  dust = dust.map((v, i) => max(0, v - share * measured[i]));

  // Stars of the galaxy in Gaia: no parallax and no proper motion. The remaining foreground is measured beyond the disc.
  const g = csv(`${raw}/gaia/${spec.file}.csv`), disc = toDisc(spec), stars = [];
  const ringSky = id === 'M31' ? [1.95, 2.6] : [.8, 1.1];
  const groups = [[-Infinity, .5], [.5, 1.1], [1.1, 1.6], [1.6, Infinity]], back = groups.map(() => 0);
  const area = PI * (ringSky[1] ** 2 - ringSky[0] ** 2);
  const cell = id === 'M31' ? .06 : .03, tally = new Map(), list = [];
  for (let i = 0; i < g.length; i++) {
    const a = (g.ra[i] - spec.ra) * D, sd = sin(g.dec[i] * D), cd = cos(g.dec[i] * D), s0 = sin(spec.dec * D), k0 = cos(spec.dec * D);
    const q = s0 * sd + k0 * cd * cos(a), xi = cd * sin(a) / q / D, eta = (k0 * sd - s0 * cd * cos(a)) / q / D, d = hypot(xi, eta);
    const c = Number.isFinite(g.c[i]) ? g.c[i] : 1, k = groups.findIndex(([lo, hi]) => c >= lo && c < hi);
    const [x, y] = disc(xi, eta), inside = hypot(x, y) < .985;
    if (!inside && d > ringSky[0] && d < ringSky[1]) back[k]++;
    if (!inside || blocked(xi, eta)) continue;
    const key = k + '/' + floor(xi / cell) + '/' + floor(eta / cell); tally.set(key, (tally.get(key) || 0) + 1);
    list.push({ x, y, g: g.g[i], c, k, key, id: i });
  }
  const level = back.map(n => n / area * cell * cell);
  // Statistical cleaning: a star stays with the probability that it is not part of the foreground.
  for (const s of list) { const chance = 1 - level[s.k] / tally.get(s.key), dice = (Math.sin(s.id * 12.9898) * 43758.5453) % 1; if (abs(dice) < chance) stars.push(s); }
  // Young stars shine in the far ultraviolet. The bulge of M31 does too, with old hot stars, so it is faded out.
  const uv = fits(`${raw}/galex/${spec.file}-fuv.fits`), near = fits(`${raw}/galex/${spec.file}-nuv.fits`), lit = uv.data.map(v => v > 0 ? v : 0);
  for (const [xi, eta, r] of spec.bright) { const x0 = -xi / uv.step + +uv.card.CRPIX1 - 1, y0 = eta / uv.step + +uv.card.CRPIX2 - 1, q = r / uv.step;
    for (let y = max(0, floor(y0 - q)); y <= min(uv.h - 1, y0 + q); y++) for (let x = max(0, floor(x0 - q)); x <= min(uv.w - 1, x0 + q); x++) if (hypot(x - x0, y - y0) < q) lit[y * uv.w + x] = 0; }
  // The two companions leave holes in the ultraviolet picture. They close smoothly from their edges, without new structure.
  for (const [xi, eta, , r] of covered) {
    const x0 = -xi / uv.step + +uv.card.CRPIX1 - 1, y0 = eta / uv.step + +uv.card.CRPIX2 - 1, q = r / uv.step, hole = [], edge = [];
    for (let y = floor(y0 - q - 3); y <= y0 + q + 3; y++) for (let x = floor(x0 - q - 3); x <= x0 + q + 3; x++) { const d = hypot(x - x0, y - y0); if (d < q + 3) (d < q ? hole : edge).push(y * uv.w + x); }
    const level = quantile(edge.map(i => lit[i]), .5);
    for (const i of hole) lit[i] = level;
    for (let pass = 0; pass < 300; pass++) for (const i of hole) lit[i] = (lit[i - 1] + lit[i + 1] + lit[i - uv.w] + lit[i + uv.w]) / 4;
  }
  const width = 1.2, W = uv.w, place = i => [-(i % W - uv.card.CRPIX1 + 1) * uv.step, (floor(i / W) - uv.card.CRPIX2 + 1) * uv.step];
  const peaks = (m, ground, grain) => { const found = [];
    for (let y = 9; y < uv.h - 9; y++) for (let x = 9; x < W - 9; x++) {
      const i = y * W + x, v = m[i], excess = v - ground[i];
      if (excess < 1.2 * grain || excess < .25 * ground[i]) continue;
      let peak = true;
      for (let j = -1; j <= 1 && peak; j++) for (let k = -1; k <= 1; k++) if (m[i + j * W + k] > v) { peak = false; break; }
      if (peak) found.push([i, excess]);
    }
    return found; };
  // Stars of the Milky Way are taken out first. Far minus near ultraviolet in AB magnitudes: young groups lie near 0
  // whatever the dust in front of them, foreground stars are redder than .9. A few hot ones share the colour of young
  // groups. They are single points, yet brighter than any group could be at that distance. Nothing young is bluer
  // than -.8 either. The zero points hold for pixels of 1.5 arcseconds. The averaged ones cover 100 times that area in
  // M31 and 23 times in M33, so true magnitudes are smaller by 5.0 and 3.4. The colour is right as it is.
  const soft = blur(lit, W, uv.h, 1), grain = quantile(soft.filter(v => v > 0), .3), broad = blur(soft, W, uv.h, 3.5);
  const soft2 = blur(near.data.map(v => v > 0 ? v : 0), W, uv.h, 1), broad2 = blur(soft2, W, uv.h, 3.5), strangers = [];
  for (const [i, v] of peaks(soft, broad, grain)) {
    const colour = -2.5 * Math.log10(v / max(1e-9, soft2[i] - broad2[i])) + 18.82 - 20.08, p = disc(...place(i));
    let sum = 0, most = 0, ring = [];
    for (let j = -7; j <= 7; j++) for (let k = -7; k <= 7; k++) { const d = hypot(j, k); if (d > 5 && d <= 7) ring.push(lit[i + j * W + k]); }
    const base = quantile(ring, .5);
    for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) { const q = lit[i + j * W + k] - base; sum += q; most = max(most, q); }
    const magnitude = 18.82 - 2.5 * Math.log10(max(1e-9, sum)), compact = most / sum;
    if (hypot(...p) < .02 || !(colour > .9 || colour < -.8 || magnitude < 14.3 && compact > .3)) continue;
    strangers.push([...p, colour, magnitude, compact]);
    const r = min(7, 2.5 + .55 * Math.log2(v / grain));
    for (let j = -7; j <= 7; j++) for (let k = -7; k <= 7; k++) if (hypot(j, k) <= r) lit[i + j * W + k] = min(lit[i + j * W + k], base);
  }
  // Compact groups of young stars. Read straight off the sky they would lie in the plane as streaks along Y,
  // so each is taken out of the picture and put back as a round spot of equal brightness and equal area.
  const rest = blur(lit, W, uv.h, 1), knots = [];
  for (let pass = 0; pass < 6; pass++) for (const [i, excess] of peaks(rest, blur(rest, W, uv.h, 3.5), grain)) {
    const v = .8 * excess, p = disc(...place(i));
    for (let j = -5; j <= 5; j++) for (let k = -5; k <= 5; k++) rest[i + j * W + k] -= v * exp(-(j * j + k * k) / (2 * width * width));
    if (hypot(...p) < 1) knots.push([...p, v]);
  }
  const glare = sampler(uv, blur(rest.map(v => max(0, v)), uv.w, uv.h, .7)), far = plane((x, y, r) => r > 1.35 ? 0 : glare(...sky(x, y))), sky0 = edge(blur(far, S, S, 3)), noise = spec.noise * sky0;
  let young = far.map(v => max(0, v - sky0 - noise));
  if (spec.inner) young = blur(young, S, S, 1.6);
  const spot = width * uv.step * D * spec.kpc / sqrt(cos(spec.inc * D)) / spec.radius * S / 2, reach = Math.ceil(3 * spot);
  for (const [x, y, v] of knots) {
    const px = (x + 1) * S / 2 - .5, py = (y + 1) * S / 2 - .5;
    for (let j = max(0, Math.round(py) - reach); j <= min(S - 1, Math.round(py) + reach); j++) for (let i = max(0, Math.round(px) - reach); i <= min(S - 1, Math.round(px) + reach); i++)
      young[j * S + i] += v * exp(-((i - px) ** 2 + (j - py) ** 2) / (2 * spot * spot));
  }
  young = plane((x, y, r) => r > 1 ? 0 : at(young, x, y) * (spec.inner ? min(1, max(0, (r * spec.radius - 1.2) / 3)) ** 2 : 1));
  if (spec.inner) {
    // Near the centre the height of the dust layer is stretched along Y as well. Averaging hides the false streaks.
    const wide = blur(dust, S, S, 11), mid = blur(dust, S, S, 4);
    dust = plane((x, y, r) => { const R = r * spec.radius, a = min(1, max(0, (R - 2) / 3)), b = min(1, max(0, (R - 5) / 3)); return (at(wide, x, y) * (1 - a) + at(mid, x, y) * a) * (1 - b) + at(dust, x, y) * b; });
  }
  return { id, spec, size: S, old, young, dust, stars, members: stars.length, listed: list.length, back, profile, note: `knots ${knots.length} foreground ${strangers.length} spot ${spot.toFixed(2)} px` };
}
