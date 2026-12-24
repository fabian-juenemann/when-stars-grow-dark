// Shape of the Gaia spacecraft, in metres. GAIA-SPACECRAFT.md lists the source and the class of every size.
//
// Axes: +Y points from the shield to the telescopes and is the spin axis, the Sun is on the side of -Y, and +Z is the
// middle between the two openings. An azimuth of 0 is +Z, 90 degrees is +X. The side of the shield that faces the Sun
// lies at y = 0. No part of this file needs a page or a graphics card.
import { clamp, lerp, smooth } from '/saltkit/engine/math.js';
import { drainBake } from './bake-slice.js';

const DEG = Math.PI / 180;

export const GAIA = Object.freeze({
  across: 10.2,           // Shield, from frame end to frame end
  frames: 12, frameWidth: .8, frameLength: 3.3,
  gap: .25,               // Between the two blankets
  draw: .09,              // How far the outer edge of a triangle is drawn in
  panels: 8, columns: 10, rows: 24, pitch: Object.freeze([.0745, .0388]),
  ring: 1.78,             // Fixed ring of cells, from the axis to a side
  ringHole: .86, ringArea: 7.3,
  service: 1.5, serviceFrom: .2, serviceTo: 1.35, // Low enough that the tent stays in shadow
  tent: 1.5, tentTo: 3.35, roof: .27,
  angle: 106.5,           // Between the two lines of sight, degrees
  opening: Object.freeze([1.7, .7]), openingY: 2.92,
  mirror: Object.freeze([1.45, .5]),
  antennaPanel: 1.5, antenna: Object.freeze([.52, .28]), antennaSides: 14,
  launcherRing: 1.65
});

/** Azimuths of the 12 frames, degrees. Two neighbours carry solar panels, the next one does not. */
export const FRAMES = Array.from({ length: GAIA.frames }, (_, k) => 15 + 30 * k);
export const hasPanel = azimuth => Math.abs(((azimuth + 45) % 90) - 45) < 20;

/** Materials. The order is the number that a vertex carries. */
export const KINDS = [
  'amber', 'silver', 'gold', 'black', 'carbon', 'metal', 'roof', 'wrap', 'radiator', 'ribs', 'ceramic', 'mirror',
  'dark', 'nozzle', 'trim'
];
const KIND = Object.fromEntries(KINDS.map((name, i) => [name, i]));

const INNER = GAIA.across / 2 - GAIA.frameLength, OUTER = GAIA.across / 2, HALF = GAIA.frameWidth / 2;
// A triangle of foil between two frames, seen from its own middle at 15 degrees from both.
const corner = r => {
  const turn = 15 * DEG - Math.atan2(HALF, r), far = Math.hypot(HALF, r);
  return [far * Math.sin(turn), far * Math.cos(turn)];
};
const [IN_HALF, IN_AT] = corner(INNER), [OUT_HALF, OUT_AT] = corner(OUTER);
export const TRIANGLE = Object.freeze({ innerHalf: IN_HALF, innerAt: IN_AT, outerHalf: OUT_HALF, outerAt: OUT_AT });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (x, y) => Math.sqrt(x * x + y * y); // Many times faster than Math.hypot
const unit = a => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const at = (azimuth, r, y, side = 0) => {
  const s = Math.sin(azimuth * DEG), c = Math.cos(azimuth * DEG);
  return [r * s + side * c, y, r * c - side * s];
};

function hash(i, j = 0) {
  let x = Math.imul(i | 0, 0x1f123bb5) ^ Math.imul(j | 0, 0x5f356495);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, seed) {
  const i = Math.floor(x), j = Math.floor(y), f = smooth(0, 1, x - i), g = smooth(0, 1, y - j);
  return 2 * lerp(lerp(hash(i + 57 * seed, j), hash(i + 1 + 57 * seed, j), f), lerp(hash(i + 57 * seed, j + 1), hash(i + 1 + 57 * seed, j + 1), f), g) - 1;
}
// The same without a step after a full turn.
const around = (degrees, y, seed, rate = 4) => noise(rate * Math.sin(degrees * DEG) + 17.3, rate * Math.cos(degrees * DEG) + y, seed);
const fold = x => Math.abs(2 * (x - Math.floor(x)) - 1) - .5; // A sharp zigzag from -.5 to .5

/** Collects triangles. A vertex has a place, a normal, a direction along the foil and its place on the foil. */
class Shape {
  constructor() { this.place = []; this.normal = []; this.along = []; this.foil = []; this.kind = []; this.index = []; this.parts = []; }
  // What follows belongs to this part. The tests ask each part whether it shows its front.
  part(name) { this.parts.push({ name, from: this.index.length }); }
  // `edge` is the distance to the border of a piece of foil in metres, `open` how much of the sky the place sees.
  vertex(p, n, t, uv, kind, edge = 1, open = 1) {
    this.place.push(...p); this.normal.push(...n, clamp(edge / .127)); this.along.push(...t, clamp(open));
    this.foil.push(...uv); this.kind.push(kind);
    return this.kind.length - 1;
  }
  point(i) { return this.place.slice(3 * i, 3 * i + 3); }
  // Turned so that the front is on the side of the normals. Triangles without an area are left out.
  face(a, b, c) {
    const n = cross(sub(this.point(b), this.point(a)), sub(this.point(c), this.point(a)));
    if (dot(n, n) < 1e-18) return;
    if (dot(n, this.normal.slice(4 * a, 4 * a + 3)) < 0) [b, c] = [c, b];
    this.index.push(a, b, c);
  }
  grid(rows) {
    for (let j = 1; j < rows.length; j++) for (let i = 1; i < rows[j].length; i++) {
      const a = rows[j - 1][i - 1], b = rows[j - 1][i], c = rows[j][i], d = rows[j][i - 1];
      this.face(a, b, c); this.face(a, c, d);
    }
  }
  // A surface by a function of two lengths. `out` tells which side is its front. Where the first one is an angle,
  // `across` is the length of one degree, so that the foil keeps its proportions. `level` lays the foil on as one flat
  // sheet instead. Around the tip of a cone the other way would turn its creases into a whirl.
  surface(us, vs, where, out, kind, { edge, open = 1, shift = [0, 0], across = 1, level = false, skip } = {}) {
    const e = .004, rows = vs.map(v => (typeof us === 'function' ? us(v) : us).map(u => {
      const pu = sub(where(u + e, v), where(u - e, v)), pv = sub(where(u, v + e), where(u, v - e));
      let n = unit(cross(pu, pv)); const p = where(u, v);
      if (dot(n, typeof out === 'function' ? out(p) : out) < 0) n = n.map(x => -x);
      return this.vertex(p, n, level ? [1, 0, 0] : unit(pu), level ? [p[0], -p[2]] : [u * across + shift[0], v + shift[1]], kind, edge ? edge(u, v) : 1, typeof open === 'function' ? open(p) : open);
    }));
    if (!skip) return this.grid(rows);
    for (let j = 1; j < vs.length; j++) for (let i = 1; i < us.length; i++) {
      if (skip((us[i - 1] + us[i]) / 2, (vs[j - 1] + vs[j]) / 2)) continue;
      const a = rows[j - 1][i - 1], b = rows[j - 1][i], c = rows[j][i], d = rows[j][i - 1];
      this.face(a, b, c); this.face(a, c, d);
    }
  }
  // One flat piece with four corners in order.
  quad(a, b, c, d, out, kind, { edge = 1, open = 1 } = {}) {
    let n = unit(cross(sub(c, a), sub(d, b)));
    if (dot(n, out) < 0) n = n.map(x => -x);
    const t = unit(sub(b, a)), s = cross(n, t);
    const [i, j, k, l] = [a, b, c, d].map(p => this.vertex(p, n, t, [dot(p, t), dot(p, s)], kind, edge, open));
    this.face(i, j, k); this.face(i, k, l);
  }
  // A box around `middle` with the directions x and y and half sizes. `without` leaves one side open.
  box(middle, x, y, half, kind, { open = 1, without = '' } = {}) {
    const z = cross(x, y), axes = [x, y, z];
    for (let k = 0; k < 3; k++) for (const sign of [-1, 1]) {
      if (without === (sign < 0 ? '-' : '+') + 'xyz'[k]) continue;
      const u = axes[(k + 1) % 3], v = axes[(k + 2) % 3], hu = half[(k + 1) % 3], hv = half[(k + 2) % 3];
      const centre = middle.map((m, i) => m + sign * half[k] * axes[k][i]);
      const spot = (a, b) => centre.map((m, i) => m + a * hu * u[i] + b * hv * v[i]);
      this.quad(spot(-1, -1), spot(1, -1), spot(1, 1), spot(-1, 1), axes[k].map(n => n * sign), kind, { open });
    }
  }
  tube(a, b, radius, kind, { sides = 6, open = 1 } = {}) {
    const d = unit(sub(b, a)), u = unit(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), v = cross(d, u), long = Math.hypot(...sub(b, a));
    this.grid([a, b].map((p, j) => Array.from({ length: sides + 1 }, (_, i) => {
      const w = i / sides * 2 * Math.PI, n = u.map((x, k) => x * Math.cos(w) + v[k] * Math.sin(w));
      return this.vertex(p.map((x, k) => x + radius * n[k]), n, d, [j * long, radius * w], kind, 1, open);
    })));
  }
  // A profile of [radius, y] turned around the axis through `middle`. `flat` keeps the sides plane. Its order decides
  // which side is the front: outer walls go up, inner walls go down, a face towards +y goes inwards, one towards -y outwards.
  turned(profile, sides, kind, { middle = [0, 0, 0], flat = false, open = 1, axis = [0, 1, 0], from = 0, smoothProfile = false } = {}) {
    const x = unit(cross(axis, Math.abs(axis[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), z = cross(x, axis);
    const spot = (r, y, w) => middle.map((m, k) => m + axis[k] * y + r * (x[k] * Math.sin(w) + z[k] * Math.cos(w)));
    for (let j = 1; j < profile.length; j++) {
      const [r0, y0] = profile[j - 1], [r1, y1] = profile[j], slope = unit([y1 - y0, r0 - r1, 0]);
      const step = 2 * Math.PI / sides, wide = flat ? Math.cos(step / 2) : 1;
      const normal = w => middle.map((_, k) => slope[0] * wide * (x[k] * Math.sin(w) + z[k] * Math.cos(w)) + slope[1] * axis[k]);
      const long = Math.hypot(r1 - r0, y1 - y0), mean = (r0 + r1) / 2, rows = [[], []];
      for (let i = 0; i <= sides; i++) for (const side of flat ? [-.5, .5] : [0]) {
        const w = from + i * step, n = unit(normal(w + side * step));
        const t = unit(middle.map((_, k) => x[k] * Math.cos(w) - z[k] * Math.sin(w)));
        rows[0].push(this.vertex(spot(r0, y0, w), n, t, [mean * w, y0 + (smoothProfile ? 0 : r0)], kind, 1, open));
        rows[1].push(this.vertex(spot(r1, y1, w), n, t, [mean * w, y0 + (smoothProfile ? 0 : r0) + long], kind, 1, open));
      }
      this.grid(rows);
    }
  }
}

const spread = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n);
// Border, a line 3 cm inside it, and even steps between. The seam and the rounded hem need the second line.
const hemmed = (from, to, n) => n < 2 ? [from, to] : [from, ...spread(from + .03, to - .03, n), to];

// The two blankets. The one facing the Sun is taut, the other one hangs in long folds.
function* shield(shape, detail) {
  const { gap, draw } = GAIA;
  for (const [level, side, base] of [['sun', -1, 0], ['shade', 1, gap]]) {
    const sunny = level === 'sun', out = [0, side, 0], fine = [sunny ? [6, 9, 6, 10] : [9, 13, 10, 16], [3, 4, 4, 5], [1, 1, 1, 1]][detail], main = KIND[sunny ? 'amber' : 'silver'];
    const drop = detail < 2 ? -side * .012 : 0; // The hem goes into the gap.
    shape.part(sunny ? 'blanket facing the Sun' : 'blanket in shadow');
    for (const [k, azimuth] of FRAMES.entries()) {
      const seed = (sunny ? 11 : 41) + k, tilt = (hash(seed, 3) - .5) * (sunny ? .006 : .02), lean = (hash(seed, 5) - .5) * (sunny ? .002 : .01);
      // Fixed piece on the frame.
      const pieces = sunny ? [[INNER, 2.97, 'amber'], [2.97, OUTER, 'amber']] : [[INNER, 4.6, 'silver'], [4.6, OUTER, 'gold']];
      for (const [r0, r1, name] of pieces) {
        const rim = (x, r) => Math.min(HALF - Math.abs(x), r - r0, r1 - r);
        const lift = (x, r) => {
          const e = rim(x, r), soft = smooth(0, .25, e);
          const waves = sunny
            ? .003 * noise(x * 3.1, r * .7, seed) + .0015 * noise(x * 8, r * 1.2, seed + 7)
            : .016 * noise(x * 3.4, r * .55, seed) + .02 * fold(x * 1.9 + .25 * noise(r * .5, 0, seed) + hash(seed)) * smooth(.4, 1.6, r - INNER);
          return base + (tilt * x + lean * (r - 3.4) + side * waves) * soft + drop * (1 - smooth(0, .03, e));
        };
        const rows = Math.max(1, Math.round(fine[3] * (r1 - r0) / GAIA.frameLength));
        shape.surface(hemmed(-HALF, HALF, fine[2]), hemmed(r0, r1, rows), (x, r) => at(azimuth, r, lift(x, r), x), out, KIND[name],
          { edge: (x, r) => detail < 2 ? Math.max(0, rim(x, r)) : 1, shift: [hash(seed) * 9, hash(seed, 1) * 9], open: p => shade(p, sunny) });
        yield;
      }
      // Folding piece between this frame and the next.
      const middle = azimuth + 15, slope = (OUT_HALF - IN_HALF) / (OUT_AT - IN_AT), lying = 1 / Math.hypot(1, slope);
      const wide = z => IN_HALF + slope * (z - IN_AT);
      // Nothing is drawn in beside the frames, so that no gap opens at the seams.
      const pull = (x, z) => draw * Math.max(0, 1 - (x / wide(z)) ** 2) * smooth(3.6, OUT_AT, z);
      const rim = (x, z) => Math.min((wide(z) - Math.abs(x)) * lying, z - IN_AT, OUT_AT - z);
      const lift = (x, z) => {
        const e = rim(x, z), u = x / wide(z), soft = smooth(0, .3, e), far = smooth(IN_AT, OUT_AT, z);
        const waves = sunny
          ? .004 * noise(u * 2.3, z * .8, seed + 90) + .003 * fold(u * 1.5 + .25) * far
          : .055 * fold(u * (1.6 + hash(seed, 9)) + .2 * noise(z * .6, 0, seed) + hash(seed, 2)) * lerp(.25, 1, far)
            + .02 * fold(u * 4.3 + hash(seed, 4)) * far + .015 * noise(x * 2, z * .9, seed + 90);
        return base + side * waves * soft + drop * (1 - smooth(0, .03, e));
      };
      const lap = detail < 2 ? .003 : 0; // The seam lies over the edge of the frame.
      shape.surface(z => detail < 2 ? hemmed(-wide(z) - lap, wide(z) + lap, fine[0]) : [-wide(z), 0, wide(z)], hemmed(IN_AT, OUT_AT, fine[1]),
        (x, z) => at(middle, z - pull(x, z), lift(x, z), x), out, main,
        { edge: (x, z) => detail < 2 ? Math.max(0, rim(x, z)) : 1, shift: [hash(seed, 6) * 9, hash(seed, 7) * 9], open: p => shade(p, sunny) });
      yield;
      // The free outer edge is folded over and shows its silver inside as a narrow strip.
      const foldTo = base - side * .035, start = base + drop;
      for (const [list, turn, bow] of [[spread(-HALF, HALF, 1), azimuth, () => OUTER], [spread(-OUT_HALF, OUT_HALF, [8, 4, 2][detail]), middle, x => OUT_AT - pull(x, OUT_AT)]]) {
        shape.surface(list, [start, foldTo], (x, y) => at(turn, bow(x), y, x), at(turn, 1, 0), KIND.silver, { open: .8 });
      }
    }
    // Collar from the inner end of the shield to the body, on the side in shadow.
    if (sunny) continue;
    shape.part('collar of the shield');
    shape.turned([[INNER / Math.cos(15 * DEG) + .02, gap - .02], [GAIA.service, gap + .06]], 12, KIND.silver, { flat: true, open: .45 });
  }
}
// How much of the sky a place on the shield sees past the tent.
const shade = (p, sunny) => sunny ? 1 : 1 - .62 * Math.exp(-(Math.hypot(p[0], p[2]) - 1.5) / .75);

// H frames of carbon tubes between the blankets. Only their ends show at the rim.
function* frames(shape, detail) {
  if (detail > 1) return;
  const y = GAIA.gap / 2, sides = detail ? 4 : 6;
  for (const azimuth of FRAMES) {
    shape.part('frame of the shield');
    const spot = (x, r) => at(azimuth, r, y, x);
    for (const x of [-.36, .36]) shape.tube(spot(x, INNER), spot(x, 5.05), .02, KIND.carbon, { sides, open: .5 });
    shape.tube(spot(-.38, 5.05), spot(.38, 5.05), .02, KIND.carbon, { sides, open: .6 });
    if (detail) continue;
    shape.tube(spot(-.36, 3.6), spot(.36, 3.6), .018, KIND.carbon, { sides, open: .3 });
    for (const x of [-.36, .36]) {
      const out = at(azimuth, 1, 0), along = at(azimuth, 0, 0, 1);
      shape.box(spot(x, 5.05), along, out, [.032, .034, .03], KIND.carbon, { open: .8 });
      shape.box(at(azimuth, INNER - .02, GAIA.gap + .03, x * .8), along, out, [.03, .05, .03], KIND.metal, { open: .5 });
    }
    // A pin that held the folded blanket. The photographs show one on every frame.
    shape.part('pin on a frame');
    shape.turned([[.018, 0], [.018, .035], [0, .04]], 8, KIND.gold, { middle: at(azimuth, 2.62, GAIA.gap - .01) });
    yield;
  }
}

// Sides of the solar panels. Their cells are a mesh of their own.
function* panels(shape, detail) {
  if (detail > 1) return;
  for (const azimuth of FRAMES.filter(hasPanel)) {
    const along = at(azimuth, 0, 0, 1), out = at(azimuth, 1, 0);
    shape.part('solar panel');
    shape.box(at(azimuth, PANEL.at, PANEL.y + .011), along, out, [PANEL.half[0], PANEL.half[1], .011], KIND.carbon, { without: '+z' });
    if (detail) continue;
    for (const x of [-1, 1]) for (const r of [-1, 1]) {
      shape.part('screw of a solar panel');
      shape.turned([[0, -.012], [.011, -.012], [.012, 0]], 8, KIND.metal, { middle: at(azimuth, PANEL.at + r * (PANEL.half[1] - .03), PANEL.y, x * (PANEL.half[0] - .017)) });
    }
    yield;
  }
}
export const PANEL = Object.freeze({ at: 2.44, y: -.036, half: Object.freeze([.392, .53]) });

// Four pairs of thrusters point to the Sun between the pairs of panels, three Sun sensors sit on the seams.
export const THRUSTERS = [45, 135, 225, 315].flatMap(a => [-1, 1].map(s => at(a, 1.58, 0, s * .075)));
export const SENSORS = [0, 120, 240].map(a => at(a, 1.62, 0));

function* base(shape, detail) {
  const many = [72, 36, 16][detail], hole = GAIA.ringHole, r = GAIA.launcherRing / 2, y = -.1;
  // Launcher ring with a gold line around it.
  shape.part('gold line around the launcher ring');
  shape.turned([[r + .012, -.002], [hole, -.002]], many, KIND.gold);
  shape.part('launcher ring');
  shape.turned([[r - .012, .02], [r - .012, y], [r + .012, y], [r + .012, 0]], many, KIND.metal);
  shape.part('floor inside the launcher ring');
  shape.turned([[0, .02], [r - .012, .02]], many, KIND.carbon, { open: .4 });
  // Edge of the ring plate.
  const plate = GAIA.ring / Math.cos(15 * DEG);
  shape.part('edge of the ring plate');
  shape.turned([[plate - .012, .024], [plate, 0]].reverse(), 12, KIND.trim, { flat: true });
  yield;
  // Panel of the antenna: a disc with four round notches.
  const disc = GAIA.antennaPanel / 2, notch = [disc + .035, .13], low = -.055;
  const edge = w => {
    const d = Math.abs(((w / DEG + 45) % 90 + 90) % 90 - 45) * DEG, inner = notch[0] * Math.cos(d), s = notch[1] ** 2 - (notch[0] * Math.sin(d)) ** 2;
    return s > 0 ? Math.min(disc, inner - Math.sqrt(s)) : disc;
  };
  const turns = spread(0, 2 * Math.PI, [120, 48, 16][detail]);
  const flat = (w, s) => { const q = edge(w + 0) * s; return [q * Math.sin(w), low, q * Math.cos(w)]; };
  const rings = [.24, .93, 1].map(s => turns.map(w => {
    const p = flat(w, s);
    return shape.vertex(p, [0, -1, 0], [1, 0, 0], [p[0], p[2]], s < .9 ? KIND.wrap : KIND.wrap, (1 - s) * .5);
  }));
  shape.part('panel of the antenna');
  shape.grid(rings);
  yield;
  if (detail < 2) {
    // Gold rim with an amber edge, 2 cm wide.
    shape.part('rim of the antenna panel');
    const lip = [[1.0, low], [1.0, low - .012], [1.028, low - .012], [1.028, low + .03]];
    for (let j = 1; j < lip.length; j++) {
      const n = j === 1 ? w => [-Math.sin(w), 0, -Math.cos(w)] : j === 2 ? () => [0, -1, 0] : w => [Math.sin(w), 0, Math.cos(w)];
      shape.grid([lip[j - 1], lip[j]].map(([s, h]) => turns.map(w => {
        const p = flat(w, s); p[1] = h;
        return shape.vertex(p, n(w), [Math.cos(w), 0, -Math.sin(w)], [w * disc, h + s], j === 3 ? KIND.amber : KIND.gold);
      })));
    }
  }
  yield;
  // Phased array antenna: a cut pyramid with 14 sides under foil.
  const [wide, high] = GAIA.antenna, a = wide / 2, tip = a - high * .589;
  shape.part('antenna');
  shape.turned([[tip, low - high], [a, low - .012], [a + .02, low - .001]], GAIA.antennaSides, KIND.wrap, { flat: true });
  shape.part('tip of the antenna');
  shape.turned([[0, low - high - .002], [tip, low - high]], GAIA.antennaSides, KIND.gold);
  if (detail > 1) return;
  for (const p of THRUSTERS) {
    shape.part('socket of a thruster');
    shape.box([p[0], -.012, p[2]], [1, 0, 0], [0, 0, 1], [.04, .04, .014], KIND.trim, { without: '-z' });
    shape.part('nozzle of a thruster');
    shape.turned([[.01, -.03], [.024, -.05], [.041, -.1], [.044, -.1], [.03, -.062], [.02, -.03], [.017, 0]], detail ? 8 : 16, KIND.nozzle, { middle: [p[0], -.024, p[2]] });
    yield;
  }
  for (const [i, p] of SENSORS.entries()) {
    const out = at(120 * i, 1, 0), along = at(120 * i, 0, 0, 1);
    shape.part('socket of a Sun sensor');
    shape.box([p[0], -.022, p[2]], along, out, [.035, .045, .022], KIND.trim, { without: '-z' });
    shape.part('Sun sensor');
    shape.turned([[0, -.014], [.02, -.012], [.022, 0]], 12, KIND.dark, { middle: [p[0], -.044, p[2]] });
  }
}

function* body(shape, detail) {
  const { service, serviceFrom: low, serviceTo: high } = GAIA, step = [6, 3, 1][detail], far = service * Math.cos(15 * DEG), half = service * Math.sin(15 * DEG);
  // Black foil from the ring plate up to the body. Without it the gap beside the shield would show the hollow inside.
  shape.part('foil below the service module');
  shape.turned([[GAIA.ring / Math.cos(15 * DEG) - .012, .024], [service, low]], 12, KIND.black, { flat: true, open: .3 });
  for (let k = 0; k < 12; k++) {
    shape.part('service module');
    const azimuth = 15 + 30 * k, seed = 300 + k;
    const rim = (x, y) => Math.min(half - Math.abs(x), Math.abs(y - (low + high) / 2 - .06), high - y);
    const lift = (x, y) => .022 * smooth(0, .16, half - Math.abs(x)) * (.55 + .45 * noise(x * 4, y * 3, seed)) * smooth(0, .12, Math.min(y - low, high - y)) - .012 * (1 - smooth(0, .05, Math.abs(y - (low + high) / 2 - .06)));
    shape.surface(hemmed(-half, half, step), detail < 2 ? [...spread(low, .8, step), .86, ...spread(.92, high, step)] : [low, high],
      (x, y) => at(azimuth, far + lift(x, y), y, x), at(azimuth, 1, 0), KIND.black,
      { edge: (x, y) => detail < 2 ? Math.max(0, rim(x, y)) : 1, shift: [seed * 1.7, 0], open: p => lerp(.4, 1, smooth(.1, 1.3, p[1])) });
    // Silver radiators on three sides. Their number follows the photographs loosely.
    if ([75, 105, 195, 285].includes(azimuth) && detail < 2) {
      shape.part('radiator of the service module');
      shape.box(at(azimuth, far + .035, .84), at(azimuth, 0, 0, 1), [0, 1, 0], [.3, .42, .02], KIND.radiator, { open: .8 });
    }
    yield;
  }
  // Step between body and tent.
  shape.part('step below the tent');
  shape.turned([[service, high], [service - .05, high + .02]], 12, KIND.black, { flat: true, open: .8 });
  shape.part('floor of the tent');
  shape.turned([[service - .05, high + .02], [0, high + .02]], 12, KIND.dark, { open: .1 });
}

// Openings of the tent, in degrees of azimuth and metres.
const openHalf = Math.asin(GAIA.opening[0] / 2 / GAIA.tent) / DEG;
export const WINDOWS = Object.freeze([
  { from: GAIA.angle / 2 - openHalf, to: GAIA.angle / 2 + openHalf, low: GAIA.openingY - GAIA.opening[1] / 2, high: GAIA.openingY + GAIA.opening[1] / 2, name: 'telescope 1' },
  { from: -GAIA.angle / 2 - openHalf, to: -GAIA.angle / 2 + openHalf, low: GAIA.openingY - GAIA.opening[1] / 2, high: GAIA.openingY + GAIA.opening[1] / 2, name: 'telescope 2' },
  { from: -36, to: 36, low: 1.45, high: 2.47, name: 'radiator' }
].map(Object.freeze));

function* tent(shape, detail) {
  const { tent: R, serviceTo: low, tentTo: high } = GAIA, step = [5, 11, 23][detail], metres = R * DEG;
  const inside = (a, y, more = 0) => WINDOWS.some(w => a > w.from - more && a < w.to + more && y > w.low - more / 40 && y < w.high + more / 40);
  // Columns and rows meet every border of an opening.
  const mesh = (marks, by) => [...new Set(marks)].sort((a, b) => a - b).flatMap((m, i, all) => i + 1 < all.length ? spread(m, all[i + 1], Math.max(1, Math.round((all[i + 1] - m) / by))).slice(0, -1) : [m]);
  // Close by, a second line 3 cm beside every border and seam keeps their dark edge as narrow as it is.
  const beside = (marks, by) => detail > 1 ? marks : marks.flatMap(m => [m - by, m, m + by]);
  const turns = mesh([-180, 180, ...beside(WINDOWS.flatMap(w => [w.from, w.to]), .03 / metres)], step);
  const seams = [1.85, 2.47, 2.95], heights = mesh([low, high, ...beside([...seams, ...WINDOWS.flatMap(w => [w.low, w.high])], .03)], [.1, .3, 1][detail]);
  const near = (a, y) => { // Distance to the next border, in metres.
    let d = Math.min(y - low, high - y);
    for (const w of WINDOWS) {
      const da = Math.max(w.from - a, a - w.to) * DEG * R, dy = Math.max(w.low - y, y - w.high);
      d = Math.min(d, Math.max(0, Math.max(da, dy) < 0 ? 0 : Math.hypot(Math.max(da, 0), Math.max(dy, 0))));
    }
    return d;
  };
  const seam = y => Math.min(...seams.map(s => Math.abs(y - s)));
  const lift = (a, y) => {
    const calm = smooth(0, .15, near(a, y));
    return calm * (.02 * around(a, y * 2.6, 500, 5) + .014 * fold(a / 15 + .3 * noise(y * 2, 0, 501)) - .02 * (1 - smooth(0, .07, seam(y))));
  };
  shape.part('tent');
  for (let j = 0; j + 1 < heights.length; j += 2) { // Two rows at a time
    shape.surface(turns, heights.slice(j, j + 3), (a, y) => at(a, R + lift(a, y), y), p => [p[0], 0, p[2]], KIND.black, { skip: inside, across: metres,
      edge: (a, y) => detail < 2 ? Math.min(near(a, y), seam(y) + .004) : 1 });
    yield;
  }
  // Edge of every opening, 9 cm deep, then the dark inside. It uses the columns of the tent, so that no crack opens between.
  const columns = w => turns.filter(a => a >= w.from && a <= w.to);
  for (const w of WINDOWS) {
    const kind = KIND[w.name === 'radiator' ? 'gold' : 'dark'], deep = w.name === 'radiator' ? .16 : .09, sweep = columns(w);
    shape.part('edge of an opening');
    for (const y of [w.low, w.high]) shape.surface(sweep, [R - deep, R], (a, r) => at(a, r, y), [0, y === w.low ? 1 : -1, 0], kind, { open: .6, across: metres });
    for (const a of [w.from, w.to]) shape.quad(at(a, R, w.low), at(a, R - deep, w.low), at(a, R - deep, w.high), at(a, R, w.high), at(a, 0, 0, a === w.from ? 1 : -1), kind, { open: .6 });
    if (w.name === 'radiator') {
      shape.part('niche of the radiator');
      shape.surface(sweep, [w.low, w.high], (a, y) => at(a, R - deep, y), at(0, 1, 0), KIND.gold, { open: .5, across: metres });
      radiator(shape, detail, (w.low + w.high) / 2);
    } else if (detail < 2) {
      // A narrow gold frame around the opening of a telescope.
      shape.part('frame of an opening');
      const wide = .022, off = .006, frame = (list, ys) => shape.surface(list, ys, (a, y) => at(a, R + off, y), at((w.from + w.to) / 2, 1, 0), KIND.trim, { across: metres }), more = wide / R / DEG;
      frame(sweep, [w.low - wide, w.low]); frame(sweep, [w.high, w.high + wide]);
      frame([w.from - more, w.from], [w.low - wide, w.high + wide]); frame([w.to, w.to + more], [w.low - wide, w.high + wide]);
    }
    yield;
  }
  // The dark lining meets the inner edges of both openings and passes behind the niche of the radiator, so that a look
  // through an opening never meets the back of the foil.
  const [one, two, niche] = WINDOWS, inner = R - .09;
  const behind = (a, y) => a > niche.from - .5 && a < niche.to + .5 && y > niche.low - .01 && y < niche.high + .01;
  shape.part('lining of the tent');
  shape.surface(mesh([-180, 180, ...WINDOWS.flatMap(columns), niche.from - 1, niche.to + 1], [10, 20, 30][detail]),
    [low, niche.low - .02, niche.low, niche.high, niche.high + .02, one.low, one.high, high], (a, y) => at(a, behind(a, y) ? R - .2 : inner, y), p => [-p[0], 0, -p[2]], KIND.dark,
    { open: .1, across: metres, skip: (a, y) => [one, two].some(w => a > w.from && a < w.to && y > w.low && y < w.high) });
  yield;
  // Roof with a small antenna.
  const top = high + GAIA.roof, sides = [36, 24, 24][detail];
  shape.part('ceiling of the tent');
  shape.turned([[0, high - .015], [R - .02, high - .015]], sides, KIND.dark, { open: .1 });
  const slope = (w, r) => { const s = r / R, wave = detail > 1 ? 0 : .02 * fold(w / 30) * smooth(.12, .7, s) * smooth(1, .93, s) + .008 * around(w, r * 3, 77) * smooth(1, .9, s); return at(w, r, lerp(top, high + .035, smooth(.1, 1, s) * .3 + .7 * clamp((s - .1) / .9)) + wave); };
  shape.part('roof');
  shape.surface(spread(0, 360, detail ? sides : 48), detail > 1 ? [.15, R] : [.15, .45, .8, 1.15, 1.4, R], slope, [0, 1, 0], KIND.roof, { level: true });
  yield;
  shape.part('edge of the roof');
  shape.turned([[R, high + .035], [R + .012, high + .02], [R + .012, high - .03], [R, high - .035]].reverse(), sides, KIND.trim);
  shape.part('cap of the roof');
  shape.turned([[.15, top], [0, top + .004]], 12, KIND.metal);
  if (detail > 1) return;
  shape.part('antenna on the roof');
  shape.turned([[.045, 0], [.045, .05], [.075, .07], [.075, .085], [.05, .12], [0, .135]], detail ? 8 : 16, KIND.trim, { middle: [0, top, 0] });
  if (!detail) for (let k = 0; k < 12; k++) {
    shape.part('clip of the roof');
    shape.box(at(15 + 30 * k, R + .03, high - .005), at(15 + 30 * k, 0, 0, 1), [0, 1, 0], [.035, .045, .025], KIND.trim);
  }
  yield;
  yield* optics(shape, detail);
}

// Radiator of the focal plane: a flat, light panel with upright ribs.
function radiator(shape, detail, y) {
  const wide = .78, high = .46, z = 1.37;
  shape.part('radiator of the focal plane');
  shape.box([0, y, z], [1, 0, 0], [0, 1, 0], [wide, high, .02], KIND.ribs);
  if (detail) return;
  shape.part('ribs of the radiator');
  for (let i = 0; i < 21; i++) shape.box([(i / 10 - 1) * (wide - .03), y, z + .037], [1, 0, 0], [0, 1, 0], [.006, high - .03, .018], KIND.ribs, { without: '-z' });
}

// What the openings show: the bench, a ring with eight sides, and the main mirrors opposite their openings.
function* optics(shape, detail) {
  const step = 2 * Math.PI / 8, r = 1.3, thick = .1, y = 2.39, sides = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const spot = (k, [a, b]) => { const w = (k + .5) * step, q = r + a * thick * .75; return [q * Math.sin(w), y + b * thick, q * Math.cos(w)]; };
  shape.part('optical bench');
  for (let k = 0; k < 8; k++) for (let s = 0; s < 4; s++) {
    const a = sides[s], b = sides[(s + 1) % 4], out = [Math.sin((k + 1) * step) * (a[0] + b[0]), a[1] + b[1], Math.cos((k + 1) * step) * (a[0] + b[0])];
    shape.quad(spot(k, a), spot(k + 1, a), spot(k + 1, b), spot(k, b), out, KIND.ceramic, { open: .35 });
  }
  yield;
  const [wide, high] = GAIA.mirror, n = detail ? 2 : 8;
  for (const side of [-1, 1]) {
    const azimuth = side * GAIA.angle / 2 + 180, face = at(azimuth, -1, 0);
    // Hollow by a few centimetres, so that the reflection moves across it.
    shape.part('main mirror');
    const spotOn = (x, h) => at(azimuth, 1.12 - .05 * (x / wide * 2) ** 2 - .008 * (h / high * 2) ** 2, GAIA.openingY + h, x);
    const [xs, hs] = [spread(-wide / 2, wide / 2, n), spread(-high / 2, high / 2, detail ? 1 : 3)];
    shape.surface(xs, hs, spotOn, face, KIND.mirror, { open: .3 });
    shape.part('edge of a main mirror');
    const rim = (x, h, s) => { const p = spotOn(x, h), q = at(azimuth, 1.15, GAIA.openingY + h, x); return p.map((m, i) => lerp(m, q[i], s)); };
    for (const h of [-high / 2, high / 2]) shape.surface(xs, [0, 1], (x, s) => rim(x, h, s), [0, h, 0], KIND.ceramic, { open: .3 });
    for (const x of [-wide / 2, wide / 2]) shape.surface(hs, [0, 1], (h, s) => rim(x, h, s), at(azimuth, 0, 0, x), KIND.ceramic, { open: .3 });
    shape.part('back of a main mirror');
    shape.box(at(azimuth, 1.17, GAIA.openingY), at(azimuth, 0, 0, 1), [0, 1, 0], [wide / 2 + .012, high / 2 + .012, .03], KIND.ceramic, { open: .3 });
  }
}

/**
 * All parts except the solar cells, in small steps, so that the picture does not stop meanwhile. The first step and the
 * last one hand out the shape. `detail` is 0 near, 1 from 50 m and 2 from 220 m.
 */
export function* shapeSteps(detail = 0) {
  const shape = new Shape();
  yield shape;
  for (const part of [shield, frames, panels, base, body, tent]) yield* part(shape, detail);
  return shape;
}
/** The same at once. */
export const craftShape = detail => drainBake(shapeSteps(detail));

/** Tiles of the ring mask: three sectors of 48 by 48 places for a cell. */
export const RING_TILE = 48;

/**
 * Which places on the ring plate carry a cell. Three sectors with a seam every 120 degrees, each with rows across its
 * own middle. A place counts when all of it is on the plate, clear of the seams, the thrusters and the sensors.
 */
export const ringCells = () => drainBake(ringSteps());
export function* ringSteps() {
  const [pu, pv] = GAIA.pitch, n = RING_TILE, data = new Uint8Array(3 * n * n);
  let count = 0;
  for (let s = 0; s < 3; s++) {
    const azimuth = 60 + 120 * s;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (!i && !(j & 3)) yield;
      let on = true;
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const u = (i + a - n / 2) * pu, v = (j + b) * pv, p = at(azimuth, v, 0, u), r = long(u, v);
        const turn = Math.atan2(p[0], p[2]), side = r * Math.cos(((turn / DEG) % 30 + 30) % 30 * DEG - 15 * DEG);
        if (side > GAIA.ring - .004 || r < GAIA.ringHole + .004 || v * Math.sin(60 * DEG) - Math.abs(u) * Math.cos(60 * DEG) < .006) on = false;
        if (THRUSTERS.some(q => long(q[0] - p[0], q[2] - p[2]) < .06) || SENSORS.some(q => long(q[0] - p[0], q[2] - p[2]) < .075)) on = false;
      }
      if (on) { data[(j * n * 3) + s * n + i] = 255; count++; }
    }
  }
  return { data, width: 3 * n, height: n, count, area: count * pu * pv };
}

/**
 * Faces with solar cells: the panels on the shield and the fixed ring. A vertex has its place, and in `cell` two
 * lengths on its own face in metres with the number of the face: 0 to 7 a panel, 8 to 10 a sector of the ring.
 */
export function cellShape(detail = 0) {
  const place = [], cell = [], index = [];
  const add = (p, c) => { place.push(...p); cell.push(...c); return place.length / 3 - 1; };
  const face = (a, b, c) => { // Towards the Sun
    const [p, q, r] = [a, b, c].map(i => place.slice(3 * i, 3 * i + 3));
    index.push(...(cross(sub(q, p), sub(r, p))[1] < 0 ? [a, b, c] : [a, c, b]));
  };
  FRAMES.filter(hasPanel).forEach((azimuth, k) => {
    const [w, h] = PANEL.half, i = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add(at(azimuth, PANEL.at + b * h, PANEL.y, a * w), [a * w, b * h, k]));
    face(i[0], i[1], i[2]); face(i[0], i[2], i[3]);
  });
  const far = GAIA.ring / Math.cos(15 * DEG), n = [6, 3, 1][detail];
  for (let k = 0; k < 12; k++) {
    const sector = Math.floor(k / 4), middle = 60 + 120 * sector, a = at(30 * k, far, 0), b = at(30 * k + 30, far, 0);
    const put = p => { const d = at(middle, 1, 0), t = at(middle, 0, 0, 1); return add([p[0], 0, p[2]], [dot(p, t), dot(p, d), 8 + sector]); };
    const outer = spread(0, 1, n).map(f => put(a.map((x, i) => lerp(x, b[i], f)))), inner = spread(0, 1, n).map(f => put(at(30 * (k + f), GAIA.ringHole, 0)));
    for (let i = 0; i < n; i++) { face(inner[i], inner[i + 1], outer[i + 1]); face(inner[i], outer[i + 1], outer[i]); }
  }
  return { place, cell, index };
}
