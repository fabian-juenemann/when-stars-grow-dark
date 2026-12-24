// The packed heights and the relief of src/planet-relief.js in plain JavaScript, for the packer and the tests.
import { WIDTH, HEIGHT, ROWS, BASE_WIDTH, BASE_HEIGHT, RELIEF } from '../src/relief-format.js';
import { BAKE } from '../src/planet-relief.js';
const W = WIDTH, H = HEIGHT, TURN = 2 * Math.PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = a => { const k = 1 / Math.hypot(...a); return a.map(x => x * k); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Body frame of the SphereGeometry of three.js. Map centre (u = .5) is +x, east is towards -z, north is +y.
export function place(lonFromCentre, lat) {
  const a = (lonFromCentre / 360 + .5) * TURN, b = lat * Math.PI / 180;
  return [-Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
}
export function toUV(q) {
  const u = Math.atan2(q[2], -q[0]) / TURN;
  return [u - Math.floor(u), .5 + Math.asin(clamp(q[1], -1, 1)) / Math.PI];
}

export function detailTable({ span, power }) {
  return Float32Array.from({ length: 256 }, (_, i) => { const t = Math.max(-1, (i - 128) / 127); return Math.sign(t) * Math.abs(t) ** (1 / power) * span; });
}
export function baseHeights(levels, { low, high }) { return Float32Array.from(levels, v => low + v / 255 * (high - low)); }

// Bilinear, pixel centres, periodic in longitude, clamped at the poles. The shader repeats this line by line.
export function spreadBase(base) {
  const out = new Float32Array(WIDTH * HEIGHT), W = BASE_WIDTH, H = BASE_HEIGHT;
  for (let y = 0; y < HEIGHT; y++) {
    const v = Math.min(H - 1, Math.max(0, (y + .5) * H / HEIGHT - .5)), j = Math.min(H - 2, Math.floor(v)), q = v - j;
    for (let x = 0; x < WIDTH; x++) {
      const u = (x + .5) * W / WIDTH - .5, i = Math.floor(u), p = u - i, a = (i + W) % W, b = (a + 1) % W;
      out[y * WIDTH + x] = (base[j * W + a] * (1 - p) + base[j * W + b] * p) * (1 - q) + (base[j * W + W + a] * (1 - p) + base[j * W + W + b] * p) * q;
    }
  }
  return out;
}

// Grey levels of the picture to heights in metres.
export function decodeHeights(levels, body) {
  if (levels.length !== WIDTH * ROWS) throw RangeError('Expected a 2048 x 1040 grey picture');
  const spec = RELIEF[body], table = detailTable(spec), size = WIDTH * HEIGHT;
  const out = spreadBase(baseHeights(levels.subarray(size), spec));
  for (let i = 0; i < size; i++) out[i] += table[levels[i]];
  return out;
}

// Copy of BAKE_GLSL and RELIEF_GLSL. Texels are baked when they are first read.
// Heights in metres, bilinear, u to the east, v to the north.
export function sampler(heights) {
  return (u, v) => {
    const x = u * W - .5, y = clamp((1 - v) * H - .5, 0, H - 1), i = Math.floor(x), j = Math.min(H - 2, Math.floor(y)), a = x - i, b = y - j;
    const l = ((i % W) + W) % W, r = (l + 1) % W, k = j * W;
    return (heights[k + l] * (1 - a) + heights[k + r] * a) * (1 - b) + (heights[k + W + l] * (1 - a) + heights[k + W + r] * a) * b;
  };
}

export function makeRelief(heights, radiusKm, latitude) {
  const at = sampler(heights), R = radiusKm * 1000, map = new Float32Array(W * H * 4).fill(NaN);
  const height = q => { const p = toUV(q); return at(p[0], p[1]); };
  function horizon(up, ahead, eye) {
    let best = -1, s = BAKE.first * TURN / W;
    for (let i = 0; i < BAKE.samples; i++) {
      const c = Math.cos(s), d = Math.sin(s), r = R + height([up[0] * c + ahead[0] * d, up[1] * c + ahead[1] * d, up[2] * c + ahead[2] * d]);
      best = Math.max(best, (r * c - eye) / (r * d));
      s *= BAKE.growth;
    }
    return Math.atan(best);
  }
  function bake(x, y) {
    const u = (x + .5) / W, v = 1 - (y + .5) / H, a = u * TURN, lat = (v - .5) * Math.PI, c = Math.cos(lat), sd = Math.sin(latitude), cd = Math.cos(latitude);
    const up = [-Math.cos(a) * c, Math.sin(lat), Math.sin(a) * c], east = [Math.sin(a), 0, Math.cos(a)], north = cross(up, east), k = 4 * (y * W + x);
    map[k] = (at(u + 1 / W, v) - at(u - 1 / W, v)) / (2 / W * TURN * R * Math.max(c, .02));
    map[k + 1] = (at(u, v + 1 / H) - at(u, v - 1 / H)) / (TURN * R / H);
    const eye = R + at(u, v);
    for (const side of [1, -1]) {
      let h = 0;
      for (let i = 0; i < BAKE.rounds; i++) {
        const co = clamp((Math.sin(h) - Math.sin(lat) * sd) / Math.max(1e-4, c * cd), -1, 1);
        let way = [side * cd * Math.sqrt(1 - co * co), c * sd - Math.sin(lat) * cd * co];
        const l = Math.hypot(...way);
        way = l < 1e-4 ? [side, 0] : [way[0] / l, way[1] / l];
        h = horizon(up, east.map((e, j) => e * way[0] + north[j] * way[1]), eye);
      }
      map[k + (side > 0 ? 2 : 3)] = h;
    }
  }
  function texel(x, y) { const k = 4 * (y * W + x); if (Number.isNaN(map[k + 3])) bake(x, y); return k; }
  function read(u, v) {
    const x = u * W - .5, y = clamp((1 - v) * H - .5, 0, H - 1), i = Math.floor(x), j = Math.min(H - 2, Math.floor(y)), a = x - i, b = y - j;
    const l = ((i % W) + W) % W, r = (l + 1) % W, p = texel(l, j), q = texel(r, j), s = texel(l, j + 1), t = texel(r, j + 1);
    return [0, 1, 2, 3].map(c => (map[p + c] * (1 - a) + map[q + c] * a) * (1 - b) + (map[s + c] * (1 - a) + map[t + c] * a) * b);
  }
  // Same as reliefLight.
  function light(uv, up, L, disc) {
    const g = read(uv[0], uv[1]), e = cross([0, 1, 0], up), l = Math.max(.02, Math.hypot(...e)), east = e.map(c => c / l), north = cross(up, east);
    const climb = Math.asin(clamp(dot(up, L), -1, 1)), t = smoothstep(-BAKE.blend, BAKE.blend, dot(east, L)), edge = g[3] + (g[2] - g[3]) * t, soft = disc + BAKE.soft;
    return { n: norm(up.map((c, i) => c - east[i] * g[0] - north[i] * g[1])), sun: smoothstep(-soft, soft, climb - edge), climb, edge };
  }
  // Reference: a dense march towards the actual Sun. True when the ground hides the centre of the Sun.
  function hidden(up, L, step = .35) {
    const eye = R + height(up), climb = Math.asin(clamp(dot(up, L), -1, 1)), flat = norm(L.map((c, i) => c - up[i] * dot(up, L)));
    for (let s = step * TURN / W; s < .22; s += step * TURN / W) {
      const c = Math.cos(s), d = Math.sin(s), r = R + height([up[0] * c + flat[0] * d, up[1] * c + flat[1] * d, up[2] * c + flat[2] * d]);
      if (Math.atan((r * c - eye) / (r * d)) > climb) return true;
    }
    return false;
  }
  return { read, light, hidden, height };
}
