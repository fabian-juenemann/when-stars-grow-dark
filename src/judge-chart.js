// The chart of "Judge for yourself": which dots belong to a step, and how they are drawn. The numbers are the
// published ones. Only per cent from magnitudes and the medians of 30 days are worked out here (JUDGE-FOR-YOURSELF.md).
export const IVORY = '#f2f0ea', BLUE = '#8ec8f6', RED = '#e8a06a', GOLD = '#f5c451';
// A step without a second telescope leaves the six years after the last visit empty.
const DAY = 86400000, START = Date.UTC(2010, 0, 1), LATER = 6 * 365.25;
const ok = Number.isFinite;

export const median = list => {
  const v = list.filter(ok).sort((a, b) => a - b), n = v.length;
  return n ? (v[(n - 1) >> 1] + v[n >> 1]) / 2 : NaN;
};
export const visitDate = day => new Date(START + day * DAY)
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const TONES = { blue: BLUE, red: RED };
export const MEDIAN_DAYS = 30;
const pct = v => (v * 100).toFixed(1) + '%';

/** Medians of the nights of one band in fixed bins of 30 days, from 3 nights on. */
export function monthly(points, band, width = MEDIAN_DAYS, least = 3) {
  const bins = new Map();
  for (const p of points) {
    if (p.band !== band || !ok(p.t) || !ok(p.flux)) continue;
    const key = Math.floor(p.t / width);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(p);
  }
  return [...bins].sort((a, b) => a[0] - b[0]).filter(([, list]) => list.length >= least).map(([, list]) => ({
    t: list.reduce((sum, p) => sum + p.t, 0) / list.length, v: median(list.map(p => p.flux)), n: list.length
  }));
}

/**
 * What the four steps show. Each has its layers of dots, the time it covers and the key below the chart.
 * `ground` holds the nights of a telescope on Earth, `telescope` its bands as judge-for-yourself.json names them.
 */
export function chartSteps(curve, ground, telescope) {
  const { t_day: t, flux_g: g, flux_g_err: err, flux_bp: b, flux_rp: r, marked = [] } = curve;
  const rows = t.map((day, i) => i).filter(i => ok(t[i]));
  const span = [t[rows[0]] - 60, t[rows.at(-1)] + 60];
  const both = (i, one, other, names) => `${visitDate(t[i])}: ${names[0]} ${pct(one[i])}, ${names[1]} ${ok(other[i]) ? pct(other[i]) : 'not measured'}`;
  const white = said => ({ colour: IVORY, size: 3.4, dots: rows.filter(i => ok(g[i])).map(i => ({
    t: t[i], v: g[i], e: err?.[i], ring: said && !!marked[i],
    text: `${visitDate(t[i])}: ${pct(g[i])} of the usual light${ok(err?.[i]) ? ', give or take ' + pct(err[i]) : ''}${said && marked[i] ? '. Marked by the study' : ''}`
  })) });
  const plain = { span, layers: [white(false)], key: [['dot', IVORY, 'All light (Gaia G)']] };
  const colour = { span, key: [['dot', BLUE, 'Blue light (Gaia BP)'], ['diamond', RED, 'Red light (Gaia RP)']], layers: [
    { colour: BLUE, size: 3.2, dots: rows.filter(i => ok(b[i])).map(i => ({ t: t[i], v: b[i], text: both(i, b, r, ['blue', 'red']) })) },
    { colour: RED, size: 4, diamond: true, dots: rows.filter(i => ok(r[i])).map(i => ({ t: t[i], v: r[i], text: both(i, r, b, ['red', 'blue']) })) }
  ] };
  let earth;
  if (telescope && ground?.points?.length) {
    const bands = telescope.bands.map(b => ({ ...b, tone: TONES[b.colour], diamond: b.colour === 'red' }));
    const nights = b => ground.points.filter(p => p.band === b.band && ok(p.t) && ok(p.flux));
    const days = bands.flatMap(b => nights(b).map(p => p.t));
    earth = { ground: true, span: [Math.min(...days) - 60, Math.max(...days) + 60],
      key: bands.map(b => [b.diamond ? 'diamond' : 'dot', b.tone, b.key]), layers: [
        ...bands.map(b => ({ colour: b.tone, size: 1.3, faint: true, dots: nights(b).map(p => ({ t: p.t, v: p.flux })) })),
        ...bands.map(b => ({ colour: b.tone, size: b.diamond ? 4.6 : 3.8, diamond: b.diamond, dots: monthly(ground.points, b.band).map(p => ({
          t: p.t, v: p.v, text: `${MEDIAN_DAYS} days around ${visitDate(p.t)}: ${b.name} ${pct(p.v)}, median of ${p.n} nights` })) }))
      ] };
  } else earth = { ...plain, span: [span[0], span[1] + LATER], empty: t[rows.at(-1)] };
  const study = { span, layers: [white(true)], key: [['dot', IVORY, 'All light (Gaia G)'], ['ring', GOLD, 'Marked by the study']] };
  const steps = [plain, colour, earth, study];
  // One scale for all steps, so that depths compare. Lone blue and red spikes and single nights do not stretch it.
  const main = g.filter(ok), low = Math.min(...main), high = Math.max(...main), room = (high - low) * .6;
  const seen = [low, high];
  for (const s of steps) for (const l of s.layers) if (!l.faint) for (const d of l.dots) if (d.v > low - room && d.v < high + room) seen.push(d.v);
  const pad = (Math.max(...seen) - Math.min(...seen)) * .05;
  const scale = [Math.min(...seen) - pad, Math.max(...seen) + pad];
  for (const s of steps) {
    s.scale = scale;
    const dots = s.layers.filter(l => !l.faint).flatMap(l => l.dots);
    s.beyond = dots.filter(d => d.v < scale[0] || d.v > scale[1]).length;
    // The arrow keys read each visit once. Blue and red of one visit share a reading.
    const seenDays = new Set(s === colour ? s.layers[0].dots.map(d => d.t) : []);
    s.read = (s === colour ? [...s.layers[0].dots, ...s.layers[1].dots.filter(d => !seenDays.has(d.t))] : dots).sort((a, c) => a.t - c.t);
  }
  return steps;
}

const n = v => v.toFixed(1);
/** The drawing for a box of w by h pixels. Returns the inside of an svg element and the places of the dots. */
export function drawChart(step, w, h, { span = step.span, selected = null } = {}) {
  const [lo, hi] = step.scale, L = 44, R = w - 10, T = 12, B = h - 24;
  const x = day => L + (day - span[0]) / (span[1] - span[0]) * (R - L);
  const y = v => B - (v - lo) / (hi - lo) * (B - T);
  const places = [];
  let s = '';
  const gap = [.01, .02, .05, .1, .2].find(v => (hi - lo) / v <= 6.5) ?? .5;
  for (let k = Math.ceil(lo / gap - 1e-6); k * gap <= hi + 1e-9; k++) {
    const v = k * gap, usual = Math.abs(v - 1) < 1e-6, Y = n(y(v));
    s += `<path d="M${L} ${Y}H${n(R)}" stroke="rgba(242,240,234,${usual ? .4 : .1})"${usual ? ' stroke-dasharray="3 4"' : ''}/>` +
      `<text x="${L - 7}" y="${n(y(v) + 4)}" text-anchor="end">${Math.round(v * 100)}%</text>`;
  }
  const years = (span[1] - span[0]) / 365.25, every = Math.ceil(years * 44 / (R - L));
  const first = new Date(START + span[0] * DAY).getUTCFullYear(), last = new Date(START + span[1] * DAY).getUTCFullYear();
  for (let year = first; year <= last; year++) {
    const day = (Date.UTC(year, 0, 1) - START) / DAY;
    if (day < span[0] || day > span[1]) continue;
    s += `<path d="M${n(x(day))} ${B}v5" stroke="rgba(242,240,234,.4)"/>`;
    if (year % every === 0) s += `<text x="${n(Math.min(x(day), R - 12))}" y="${B + 18}" text-anchor="middle">${year}</text>`;
  }
  if (step.empty && span[1] > step.empty) {
    const from = Math.max(L, x(step.empty) + 8);
    s += `<rect x="${n(from)}" y="${T}" width="${n(Math.max(0, R - from))}" height="${n(B - T)}" fill="rgba(242,240,234,.05)"/>`;
    if (R - from > 90) s += `<text x="${n((from + R) / 2)}" y="${n((T + B) / 2)}" text-anchor="middle"><tspan>No data in</tspan><tspan x="${n((from + R) / 2)}" dy="16">the study</tspan></text>`;
  }
  for (const layer of step.layers) {
    let marks = '', bars = '', rings = '', beyond = '';
    for (const d of layer.dots) {
      if (d.t < span[0] || d.t > span[1]) continue;
      const out = d.v < lo || d.v > hi;
      if (out && layer.faint) continue;
      const X = x(d.t), Y = Math.min(B - 6, Math.max(T + 2, y(d.v))), q = layer.size;
      if (out) beyond += d.v > hi ? `M${n(X - 4)} ${T + 6}l4 -6l4 6` : `M${n(X - 4)} ${B - 8}l4 6l4 -6`;
      else if (layer.diamond) marks += `M${n(X)} ${n(Y - q)}l${q} ${q}l${-q} ${q}l${-q} ${-q}z`;
      else marks += `M${n(X - q)} ${n(Y)}a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0`;
      if (!out && ok(d.e)) bars += `M${n(X)} ${n(Math.min(B, y(d.v - d.e)))}V${n(Math.max(T, y(d.v + d.e)))}`;
      if (!out && d.ring) rings += `<circle cx="${n(X)}" cy="${n(Y)}" r="7.5" fill="none" stroke="${GOLD}" stroke-width="1.6"/>`;
      if (!layer.faint) places.push({ x: X, y: Y, dot: d });
    }
    s += `<path d="${bars}" stroke="${layer.colour}" opacity=".5"/><path d="${marks}" fill="${layer.colour}" opacity="${layer.faint ? .36 : .95}"/>` +
      `<path d="${beyond}" fill="none" stroke="${layer.colour}" stroke-width="1.6"/>` + rings;
  }
  const chosen = places.find(p => p.dot === selected);
  if (chosen) s += `<circle cx="${n(chosen.x)}" cy="${n(chosen.y)}" r="10.5" fill="none" stroke="#fff" stroke-width="2"/>`;
  return { svg: s, places };
}
