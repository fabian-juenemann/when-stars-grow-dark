// Proxima b as two published climate simulations and as bare rock. Nobody has seen the planet and no map exists.
// The maps are 100-year means of the NASA ROCKE-3D model (Del Genio et al. 2019), packed by scripts/pack-proxima-climate.mjs.
// They give the open water, the brightness of the ice, the cloud cover, the cloud water and the share of high cloud for each
// cell of 5 x 4 degrees. Detail finer than a cell is an illustration: soft noise around the published mean of each cell.
import * as T from 'three';
import { FROM, drawn, supposed } from './proof-sources.js';
import { IMAGE_LIMIT } from './evidence-class.js';
import { optionalAsset, within } from './optional-asset.js';

// Order of the packed maps: open water, brightness of the ice, cloud cover, square root of the cloud water, high cloud.
// k and top turn the cloud water into opacity and brightness. Both are fitted to the visual albedo of the model.
// depth is the optical depth of the clear air above the sea at 610, 550 and 465 nm: Hansen and Travis (1974), scaled to the
// 0.984 bar and 10.98 m/s2 of the simulation. Carbon dioxide scatters 1.60 times as much as nitrogen at equal pressure.
export const CLIMATE = {
  asset: 'proxima/climate.bin', width: 72, height: 46, maps: 5, sea: 0.05,
  views: {
    control: { file: 'ANN3900-3999.aijProxCenb04bTL.nc', raw: '65f6113702eb65b7c0edb57bd922fd2669438a438b9b5b154e0875428b52b0ce', k: 10, top: 0.6, depth: [0.055, 0.084, 0.168] },
    co2: { file: 'ANN3900-3999.aijProxCenb04bCO2TL.nc', raw: '79dd2eb7b0cf8c7f30fa1759c9bcd75b2912be26de8400334637526bd6cabae2', k: 20, top: 0.7, depth: [0.089, 0.135, 0.268] }
  }
};
export const PROXIMA_VIEWS = ['control', 'co2', 'rock'];
// Kreidberg and Loeb (2016) assume that a bare planet reflects a tenth of the light.
export const ROCK_ALBEDO = 0.1;

const FIELDS = ['open', 'ice', 'cover', 'water', 'high'];
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

/** Five maps with physical values (shares from 0 to 1, water in kg/m2) as bytes. */
export function encodeClimate(maps, view) {
  const { width, height } = CLIMATE, n = width * height, out = Buffer.alloc(n * FIELDS.length);
  FIELDS.forEach((name, k) => {
    for (let i = 0; i < n; i++) {
      const v = maps[name][i];
      if (!(v >= 0 && v <= 1.001)) throw Error(`${view}: ${name} is outside its range: ${v}`);
      out[k * n + i] = Math.round(255 * Math.min(1, name === 'water' ? Math.sqrt(v) : v));
    }
  });
  return out;
}

/** The packed file as physical maps for each view, or an error when the file is not complete. */
export function decodeClimate(buffer) {
  const { width, height } = CLIMATE, n = width * height, names = Object.keys(CLIMATE.views);
  if (buffer?.byteLength !== n * FIELDS.length * names.length) throw Error('The climate maps are not complete');
  const bytes = new Uint8Array(buffer);
  return Object.fromEntries(names.map((view, v) => [view, Object.fromEntries(FIELDS.map((name, k) => {
    const start = (v * FIELDS.length + k) * n;
    return [name, Float32Array.from(bytes.subarray(start, start + n), b => name === 'water' ? (b / 255) ** 2 : b / 255)];
  }))]));
}

/** Share of the light that cloud water of so many kg/m2 returns or holds back, inside the cloud. */
export const cloudOpacity = (view, water) => { const t = CLIMATE.views[view].k * water; return t / (1 + t); };

/** Opacity at a rank of the noise from 0 to 1, as in the shader. Its mean over all ranks is cover * inside. */
export function cloudAt(rank, cover, inside) {
  const within = Math.max((rank - 1 + cover) / Math.max(cover, 0.01), 0), edge = Math.min(within / 0.15, 1);
  // Zero to the power of zero is one here and undefined on a graphics chip. A clear place stays clear in both.
  const thick = within > 0 ? within ** ((1 - inside) / Math.max(inside, 0.01)) : 0;
  return 0.28 * 1.08 * inside * edge * edge * (3 - 2 * edge) + 0.72 * thick;
}

/** Open water at a rank of the noise, as in the shader. Its mean over all ranks is the published open share. */
export function waterAt(rank, open, soft) {
  const start = open < soft / 2 ? Math.sqrt(2 * soft * open) : open > 1 - soft / 2 ? 1 + soft - Math.sqrt(2 * soft * (1 - open)) : open + soft / 2;
  return clamp((start - rank) / soft);
}

// The fixed frame of the planet: the star stands over -X. The planet moves from +X towards +Z in the scene, so its axis and
// its north point to -Y and its east at the star-facing point lies towards -Z.
/** Longitude east of the star-facing point and latitude in degrees for a direction in the frame of the planet. */
export function toMap(x, y, z) {
  return [Math.atan2(-z, -x) * 180 / Math.PI, Math.asin(clamp(-y / Math.hypot(x, y, z), -1, 1)) * 180 / Math.PI];
}
export function fromMap(longitude, latitude) {
  const l = longitude * Math.PI / 180, b = latitude * Math.PI / 180;
  return [-Math.cos(b) * Math.cos(l), -Math.sin(b), -Math.cos(b) * Math.sin(l)];
}

// Cubic interpolation through the centres of the cells. Across a pole the grid continues on the other side.
const cubic = (t, w) => {
  w[0] = t * (t * (2 - t) - 1) / 2;
  w[1] = (t * t * (3 * t - 5) + 2) / 2;
  w[2] = t * (t * (4 - 3 * t) + 1) / 2;
  w[3] = t * t * (t - 1) / 2;
};
const wx = new Float64Array(4), wy = new Float64Array(4);
/** Smooth value of a map at a longitude east of the star-facing point and a latitude, both in degrees. */
export function sampleMap(map, longitude, latitude) {
  const { width, height } = CLIMATE, x = (longitude + 360) / 5 - 0.5, y = (latitude + 90) / 4;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  cubic(x - x0, wx);
  cubic(y - y0, wy);
  let sum = 0;
  for (let j = 0; j < 4; j++) {
    let row = y0 + j - 1, turn = 0;
    if (row < 0) { row = -row; turn = width / 2; }
    if (row >= height) { row = 2 * (height - 1) - row; turn = width / 2; }
    let line = 0;
    for (let i = 0; i < 4; i++) line += wx[i] * map[(x0 + i - 1 + turn + width) % width + row * width];
    sum += wy[j] * line;
  }
  return clamp(sum);
}

// Faces of a cube map in the order and direction of OpenGL. A cube has no seam and no poles.
export const cubeDirection = (face, s, t) =>
  [[1, -t, -s], [-1, -t, s], [s, 1, t], [s, -1, -t], [s, -t, 1], [-s, -t, -1]][face];

/** Two cube maps of a view: [open water, brightness of the ice] and [cover, opacity inside the cover, high share]. */
export function* bakeClimate(maps, view, size) {
  const opacity = maps.water.map(w => cloudOpacity(view, w));
  const ground = [], cloud = [];
  for (let face = 0; face < 6; face++) {
    const a = new Uint8Array(size * size * 4), b = new Uint8Array(size * size * 4);
    for (let j = 0, i = 0; j < size; j++) {
      for (let k = 0; k < size; k++, i += 4) {
        const [lon, lat] = toMap(...cubeDirection(face, (2 * k + 1) / size - 1, (2 * j + 1) / size - 1));
        a[i] = Math.round(255 * sampleMap(maps.open, lon, lat));
        a[i + 1] = Math.round(255 * sampleMap(maps.ice, lon, lat));
        b[i] = Math.round(255 * sampleMap(maps.cover, lon, lat));
        b[i + 1] = Math.round(255 * sampleMap(opacity, lon, lat));
        b[i + 2] = Math.round(255 * sampleMap(maps.high, lon, lat));
        a[i + 3] = b[i + 3] = 255;
      }
      if (j % 8 === 7) yield;
    }
    ground.push(a);
    cloud.push(b);
  }
  return { ground, cloud };
}

// Soft periodic noise: value and slope of four layers of random numbers, smoothed with cubic splines. One read gives
// the value and the direction in which it rises, so clouds get relief and swirls without further reads.
const NOISE = { size: 64, seed: 5519, layers: [[5, 1], [9, 0.62], [17, 0.38], [31, 0.24]], value: 3.2, slope: 4.2 };
export function* bakeNoise({ size, seed, layers } = NOISE) {
  const total = size ** 3, sum = [0, 1, 2, 3].map(() => new Float32Array(total));
  let state = seed;
  const random = () => {
    state = state + 0x6d2b79f5 | 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  for (const [n, strength] of layers) {
    const weight = new Float32Array(size * 4), slope = new Float32Array(size * 4), at = new Int32Array(size * 4);
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size * n, c = Math.floor(x), t = x - c, u = 1 - t;
      weight.set([u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, t * t * t / 6], i * 4);
      slope.set([-u * u / 2 * n, (9 * t * t - 12 * t) / 6 * n, -(9 * u * u - 12 * u) / 6 * n, t * t / 2 * n], i * 4);
      for (let k = 0; k < 4; k++) at[i * 4 + k] = (c + k - 1 + n) % n;
    }
    const grid = Float32Array.from({ length: n ** 3 }, () => random() + random() + random() - 1.5);
    // One axis after the other. `stride` is the distance of neighbours along the axis being refined.
    const refine = (source, w, a, b, stride) => {
      const out = new Float32Array(a * size * b);
      for (let outer = 0; outer < b; outer++) for (let i = 0; i < size; i++) for (let inner = 0; inner < a; inner++) {
        let v = 0;
        for (let k = 0; k < 4; k++) v += w[i * 4 + k] * source[inner + at[i * 4 + k] * stride + outer * stride * n];
        out[inner + i * a + outer * a * size] = v;
      }
      return out;
    };
    const x0 = refine(grid, weight, 1, n * n, 1), x1 = refine(grid, slope, 1, n * n, 1);
    const y0 = refine(x0, weight, size, n, size), y1 = refine(x1, weight, size, n, size), y2 = refine(x0, slope, size, n, size);
    yield;
    const square = size * size;
    for (const [k, source, w] of [[0, y0, weight], [1, y1, weight], [2, y2, weight], [3, y0, slope]]) {
      const target = sum[k];
      for (let i = 0; i < size; i++) {
        for (let inner = 0; inner < square; inner++) {
          let v = 0;
          for (let c = 0; c < 4; c++) v += w[i * 4 + c] * source[inner + at[i * 4 + c] * square];
          target[inner + i * square] += v * strength;
        }
        if (i % 8 === 7) yield;
      }
    }
  }
  const spread = list => { let m = 0, s = 0; for (const v of list) m += v; m /= total; for (const v of list) s += (v - m) ** 2; return [m, Math.sqrt(s / total)]; };
  const [mean, deviation] = spread(sum[0]);
  yield;
  const slope = Math.sqrt((spread(sum[1])[1] ** 2 + spread(sum[2])[1] ** 2 + spread(sum[3])[1] ** 2) / 3);
  yield;
  const data = new Uint8Array(total * 4), byte = v => Math.round(127.5 + 127.5 * clamp(v, -1, 1));
  for (let i = 0; i < total; i++) {
    data[i * 4] = byte((sum[0][i] - mean) / deviation / NOISE.value);
    for (let k = 1; k < 4; k++) data[i * 4 + k] = byte(sum[k][i] / slope / NOISE.slope);
    if (i % 32768 === 32767) yield;
  }
  // Slope of the value in units of its spread, for one length of the pattern.
  return { data, size, slope: slope / deviation };
}

const cube = (faces, size) => {
  const map = new T.CubeTexture(faces.map(data => new T.DataTexture(data, size, size)));
  map.colorSpace = T.NoColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = size > 1 ? T.LinearMipmapLinearFilter : T.LinearFilter;
  map.generateMipmaps = size > 1;
  map.needsUpdate = true;
  return map;
};
const block = (data, size) => {
  const map = new T.Data3DTexture(data, size, size, size);
  map.wrapS = map.wrapT = map.wrapR = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = size > 1 ? T.LinearMipmapLinearFilter : T.LinearFilter;
  map.generateMipmaps = size > 1;
  map.needsUpdate = true;
  return map;
};
const grey = () => Array.from({ length: 6 }, () => new Uint8Array([128, 128, 128, 255]));
const plain = { cube: cube(grey(), 1), block: block(new Uint8Array([128, 128, 128, 128]), 1) };

/** Uniforms of the planet. There is one Proxima b, so its material and the loader share them. */
export const proximaClimate = {
  uGround: { value: plain.cube },
  uCloudMap: { value: plain.cube },
  uNoise: { value: plain.block },
  uNoiseSlope: { value: 0 },
  uDepth: { value: new T.Vector3(...CLIMATE.views.control.depth) },
  uCloudTop: { value: CLIMATE.views.control.top },
  uClouds: { value: 1 },
  uRock: { value: 0 },
  uReveal: { value: 0 }
};

let maps = null, lean = false, changed = null, frame = null, calm = null, told = '';
let textures = {}, view = 'control', shown = 'control', clouds = true;

/**
 * The engine lends a function (path, signal) that reads a file of the assets folder as ArrayBuffer. Without it the planet
 * stays plain.
 * lean asks for smaller maps, changed() tells that the card is out of date, frame() asks for one more picture while a
 * fade runs, and still() is true when the visitor wants less motion.
 */
export function setProximaClimateLoader(loader, options = {}) {
  maps?.forget();
  textures.noise?.dispose();
  maps = loader && optionalAsset({ request: signal => prepare(loader, signal), use: ground => { Object.assign(textures, ground); tell(); }, discard: dispose });
  lean = !!options.lean;
  changed = options.changed ?? null;
  frame = options.frame ?? null;
  calm = options.still ?? null;
  textures = {};
  view = 'control';
  clouds = true;
  proximaClimate.uReveal.value = 0;
  proximaClimate.uClouds.value = 1;
  proximaClimate.uNoise.value = plain.block;
  show();
  told = condition();
}

const ready = name => !!textures.noise && (name === 'rock' || !!textures[name]);
function show() {
  shown = view;
  const u = proximaClimate, data = CLIMATE.views[shown], faces = textures[shown];
  u.uRock.value = shown === 'rock' ? 1 : 0;
  u.uGround.value = faces?.[0] ?? plain.cube;
  u.uCloudMap.value = faces?.[1] ?? plain.cube;
  if (data) {
    u.uDepth.value.fromArray(data.depth);
    u.uCloudTop.value = data.top;
  }
}

/** The view a visitor has chosen. */
export const getProximaView = () => view;
/** The view on the planet. After a choice it stays until the old one has faded out. */
export const getShownProximaView = () => shown;
export const hasProximaClouds = () => clouds;
/** Choose 'control', 'co2' or 'rock'. The planet fades through a plain sphere, so no invented state lies in between. */
export function setProximaView(name) {
  if (!PROXIMA_VIEWS.includes(name) || name === view) return view;
  view = name;
  tell(true);
  return view;
}
export function setProximaClouds(on) {
  clouds = !!on;
  tell(true);
  return clouds;
}
/**
 * State of the maps for a view, by default the chosen one: 'ready', 'loading', 'failed' or, past the time limit, 'stalled'.
 * The planet is a plain sphere until they are ready.
 */
export function proximaClimateState(name = view) {
  return ready(name) ? 'ready' : maps?.state ?? 'failed';
}
const condition = () => [view, shown].map(proximaClimateState).join();
// The card hears about every change of the planet and of the request, but not about the same state twice.
function tell(always = false) {
  const now = condition();
  if (!always && now === told) return;
  told = now;
  changed?.();
}

/** Advance the fades by so many seconds. With `still` (reduced motion) they end at once. */
export function stepProximaClimate(seconds, still = !!calm?.()) {
  const u = proximaClimate, cloudy = clouds ? 1 : 0, before = shown;
  if (still) {
    if (shown !== view || ready(view) && !u.uReveal.value) show();
    u.uReveal.value = ready(view) ? 1 : 0;
    u.uClouds.value = cloudy;
    if (shown !== before) tell(true);
    return false;
  }
  const move = (from, to, time) => from < to ? Math.min(to, from + seconds / time) : Math.max(to, from - seconds / time);
  if (shown !== view) {
    u.uReveal.value = move(u.uReveal.value, 0, 0.35);
    if (!u.uReveal.value) {
      show();
      tell(true);
    }
  } else if (ready(view)) {
    if (!u.uReveal.value) show();
    u.uReveal.value = move(u.uReveal.value, 1, 0.9);
  }
  u.uClouds.value = move(u.uClouds.value, cloudy, 1.4);
  const running = shown !== view || u.uClouds.value !== cloudy || ready(view) && u.uReveal.value < 1;
  if (running) frame?.();
  return running;
}

const nextTask = () => new Promise(resolve => setTimeout(resolve, 0));
/** Run a generator in slices of a few milliseconds, so that the flight to the planet stays smooth. */
async function inSlices(work, budget = 4) {
  let start = performance.now(), step = work.next();
  while (!step.done) {
    if (performance.now() - start > budget) {
      await nextTask();
      start = performance.now();
    }
    step = work.next();
  }
  return step.value;
}

const dispose = ground => { for (const map of Object.values(ground).flat()) map.dispose(); };

/** Read the file and draw its maps. The rock needs no file, so its noise comes first and stays when the file fails. */
async function prepare(read, signal) {
  const ground = {}, size = lean ? 64 : 96;
  const file = (async () => read(CLIMATE.asset, signal))();
  file.catch(() => {}); // Reported when the noise is done.
  if (!textures.noise) {
    const noise = await inSlices(bakeNoise());
    signal.throwIfAborted();
    textures.noise = proximaClimate.uNoise.value = block(noise.data, noise.size);
    proximaClimate.uNoiseSlope.value = noise.slope;
    tell();
  }
  try {
    const fields = decodeClimate(await file);
    for (const name of Object.keys(fields)) {
      const faces = await inSlices(bakeClimate(fields[name], name, size));
      signal.throwIfAborted();
      ground[name] = [cube(faces.ground, size), cube(faces.cloud, size)];
    }
    return ground;
  } catch (error) {
    dispose(ground);
    throw error;
  }
}

/** Load and prepare the maps when a visitor arrives. After a failure or a long silence this starts anew. */
export async function ensureProximaClimate() {
  if (!maps) return false;
  const work = maps.ask();
  tell();
  void within(work, IMAGE_LIMIT + 50).then(() => tell()); // A resting scene draws no picture that could notice the silence.
  const got = await work;
  tell();
  return !!got;
}

const f = v => v.toFixed(5), v3 = list => `vec3(${list.map(f).join(', ')})`;
// Lengths in radii of the planet: the drawn hull, the scale height of the air (6.9 km of 7127 km), the patterns of the noise.
const HULL = 1.012, AIR = 0.00097;
// Share of the fine pattern in the clouds, and the factor that keeps the spread of the sum at one.
const WISP = 0.62, EVEN = 1 / Math.hypot(1, WISP);
const SWIRL = 1.9, CLOUD = 0.62, FINE = 0.125, FLOES = 0.24, TUFTS = 0.034, BRASH = 0.041;

// The noise lies askew to the axes of the planet, so that its lattice never lines up with the equator or the terminator.
export const ASKEW = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationAxis(new T.Vector3(1, 2, 3).normalize(), 1.1)).elements;

const VERTEX = /* glsl */ `
uniform vec3 uSunDir;
varying vec3 vPoint;
flat varying vec3 vEye;
flat varying vec3 vSun;
void main() {
  // Work in the frame of the planet, where the star never moves and the maps are fixed.
  mat3 turn = mat3(modelViewMatrix);
  vEye = -(transpose(turn) * modelViewMatrix[3].xyz) / dot(turn[0], turn[0]);
  vSun = normalize(transpose(mat3(modelMatrix)) * uSunDir);
  vPoint = position * ${f(HULL)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPoint, 1.0);
}`;

export const PROXIMA_FRAGMENT = /* glsl */ `
uniform samplerCube uGround;
uniform samplerCube uCloudMap;
uniform sampler3D uNoise;
uniform float uNoiseSlope;
uniform vec3 uDepth;
uniform float uCloudTop;
uniform float uClouds;
uniform float uRock;
uniform float uReveal;
uniform vec3 uSunTint;
uniform vec3 uIrradiance;
uniform vec3 uSinRadius;
uniform float uExposure;
uniform float uTime;
varying vec3 vPoint;
flat varying vec3 vEye;
flat varying vec3 vSun;

// Value and slope of the soft noise, each in units of its own spread. foot is the size of a pixel on the ground.
vec4 noise(vec3 p, float size, float foot) {
  float level = log2(max(foot * ${f(NOISE.size)} / size, 1e-5));
  return (textureLod(uNoise, p / size, level) * 2.0 - 1.0) * vec4(${f(NOISE.value)}, vec3(${f(NOISE.slope)}));
}
// Equal shares: turns the bell curve of the noise into a rank from 0 to 1.
float rank(float x) { return 1.0 / (1.0 + exp(-1.702 * x)); }

// Opacity of the cloud at a rank of the noise. The mean over all ranks is cover * inside, the published value of the cell,
// and the clear share 1 - cover stays clear.
float cloudAt(float x, float cover, float inside) {
  float within = max((x - 1.0 + cover) / max(cover, 0.01), 0.0);
  float thick = within > 0.0 ? pow(within, (1.0 - inside) / max(inside, 0.01)) : 0.0;
  return mix(1.08 * inside * smoothstep(0.0, 0.15, within), thick, 0.72);
}

// Rank below which the ice opens. The step falls from one to zero over soft, and its mean over all ranks is the open share.
float waterRank(float open, float soft) {
  if (open < 0.5 * soft) return sqrt(2.0 * soft * open);
  if (open > 1.0 - 0.5 * soft) return 1.0 + soft - sqrt(2.0 * soft * (1.0 - open));
  return open + 0.5 * soft;
}

// Air on the way to a point, against the way straight up (Rozenberg 1966).
float airTo(float up) { up = max(up, -0.02); return 1.0 / (up + 0.025 * exp(-11.0 * up)); }

const mat3 ASKEW = mat3(${ASKEW.map(f).join(', ')});
// Slow drift about the axis of the planet.
vec3 drift(vec3 v, float c, float s) { return c * v + s * cross(ASKEW[1], v) + (1.0 - c) * dot(ASKEW[1], v) * ASKEW[1]; }

void main() {
  vec3 ray = normalize(vPoint - vEye);
  float along = -dot(vEye, ray);
  vec3 closest = vEye + ray * along;
  float offset = length(closest);
  float pixel = along * max(length(dFdx(ray)), length(dFdy(ray)));
  float disc = clamp((1.0 - offset) / pixel + 0.5, 0.0, 1.0);
  float mu = sqrt(max(0.0, 1.0 - offset * offset));
  vec3 p = normalize(closest - ray * mu);
  float foot = pixel / sqrt(max(mu, 0.05));

  // Light of the red dwarf, seen as a disc of its true angular size.
  float sun = dot(p, vSun);
  vec3 level = ASKEW * (vSun - p * sun), grain = ASKEW * p;
  float day = smoothstep(-uSinRadius.x, uSinRadius.x, sun);
  float horizon = max(0.0, 1.0 - abs(sun) / uSinRadius.x);
  float lit = day * max(0.0, sun) + 0.2122 * uSinRadius.x * horizon * horizon;
  vec3 plain = vec3(0.24 * lit), seen = plain, rim = vec3(0.0);
  float veil = 0.0;

  if (uReveal > 0.0 && uRock > 0.5) {
    // Bare rock: dark ground like the plains of the Moon, without air, so light ends at once. Nobody knows its landforms.
    vec4 wide = noise(grain, 0.93, foot), near = noise(grain.zxy, 0.24, foot), dust = noise(grain.yzx, 0.061, foot);
    vec3 rise = uNoiseSlope * (wide.yzw * ${f(0.0005 / 0.93)} + near.zwy * ${f(0.00016 / 0.24)} + dust.wyz * ${f(0.00004 / 0.061)});
    float slope = max(0.0, sun - dot(rise, level));
    float tone = 1.0 + 0.05 * wide.x + 0.028 * near.x + 0.016 * dust.x;
    // Dust returns light evenly over the disc (Lommel and Seeliger).
    float ground = day * mix(slope, 2.0 * slope / (slope + mu + 0.02), 0.75) * tone;
    seen = mix(plain, ${v3([1.06, 0.99, 0.93].map(v => v * ROCK_ALBEDO))} * 1.9 * ground, uReveal);
  } else if (uReveal > 0.0) {
    float cubeLevel = log2(max(foot * 61.0, 1.0));
    // Broad waves. As a flow along the sphere without sources they move edges by less than one cell and keep the areas.
    vec3 bend = cross(grain, noise(grain, ${f(SWIRL)}, foot + 0.12).yzw), shift = bend * ASKEW;
    vec4 ground = textureLod(uGround, p + 0.030 * shift, cubeLevel);
    vec4 floes = noise(grain + 0.020 * bend, ${f(FLOES)}, foot);
    // Close to the planet one finer layer each for ice and clouds joins in. The spread stays one, so every share stays as published.
    float near = 1.0 - smoothstep(0.0007, 0.0016, foot), grit = 0.0;
    if (near > 0.0) {
      vec4 brash = noise(grain.zxy, ${f(BRASH)}, foot);
      float ragged = 0.42 * near;
      floes.xz = (floes.xz + ragged * brash.xz) * inversesqrt(1.0 + ragged * ragged);
      grit = near * (0.055 * brash.x + 0.035 * brash.w);
    }

    // Clouds. Their fine pattern drifts slowly through the same waves. Without clouds none of this is read.
    float cloud = 0.0, shadow = 0.0, mean = 0.0;
    vec3 cloudLight = vec3(0.0);
    if (uClouds > 0.0) {
      vec4 sky = textureLod(uCloudMap, p + 0.020 * shift, cubeLevel);
      float turn = uTime * 0.0016, c = cos(turn), s = sin(turn);
      vec3 q = drift(grain + 0.050 * bend, c, s);
      vec4 cells = noise(q, ${f(CLOUD)}, foot);
      vec4 wisps = noise(q.yzx, ${f(FINE)}, foot);
      float height = (cells.x + ${f(WISP)} * wisps.x) * ${f(EVEN)};
      vec3 rise = uNoiseSlope * ${f(EVEN)} * (cells.yzw * ${f(1 / CLOUD)} + ${f(WISP / FINE)} * wisps.wyz);
      if (near > 0.0) {
        vec4 tufts = noise(q.zxy, ${f(TUFTS)}, foot);
        float part = 0.24 * near, even = inversesqrt(1.0 + part * part);
        height = (height + part * tufts.x) * even;
        rise = (rise + uNoiseSlope * part * ${f(1 / TUFTS)} * tufts.zwy) * even;
      }
      float toStar = dot(rise, drift(level, c, s));
      float cover = sky.r, inside = sky.g;
      // The high clouds take their share as a finer veil of long streaks.
      float upper = 0.45 * inside * sky.b, lower = (inside - upper) / (1.0 - cover * upper);
      float low = cloudAt(rank(height), cover, lower);
      float high = cloudAt(rank((cells.z + 0.5 * wisps.w) * 0.894), cover, upper);
      cloud = uClouds * (1.0 - (1.0 - low) * (1.0 - high));
      // Shadow of the clouds towards the star, longer in the evening. It moves light within a cell only.
      shadow = uClouds * cloudAt(rank(height + toStar * min(0.0009 / max(sun, 0.05), 0.012)), cover, lower);
      mean = uClouds * cover * lower;
      // Cloud tops stand above most of the air, so they catch the light a little longer and redden later.
      float tops = max(0.0, sun + 0.010 - 0.0019 * toStar * inside) * smoothstep(-0.045, 0.01, sun) * (0.88 + 0.24 * rank(height));
      cloudLight = uCloudTop * vec3(0.99, 1.0, 1.01) * tops * exp(-0.225 * uDepth * airTo(sun + 0.03));
    }

    // Sea and ice. A soft step at the right rank of the noise opens exactly the published share of water.
    float soft = 0.20 - 0.08 * near + min(foot * 30.0, 0.77), few = min(ground.r, 1.0 - ground.r);
    float water = clamp((waterRank(ground.r, soft) - rank(floes.x)) / soft, 0.0, 1.0);
    // Where the ice is almost closed or almost gone the mean alone is drawn, because nobody knows how it breaks.
    water = mix(ground.r, water, smoothstep(0.01, 0.16, few));
    float bright = ground.g * (1.0 + 0.05 * floes.x + 0.03 * floes.z + grit);
    // Bare ice returns more blue than red, snow is almost white.
    vec3 ice = bright * mix(vec3(0.74, 1.0, 1.36), vec3(0.86, 1.0, 1.18), smoothstep(0.45, 0.74, ground.g));
    vec3 below = mix(ice, vec3(0.007, 0.024, 0.043), water);

    // Direct light reaches the sea through all the air. Half of the scattered light still arrives as light of the sky.
    vec3 depth = uDepth * mix(1.0, 0.45, cloud);
    float starAir = airTo(sun), eyeAir = airTo(mu);
    vec3 direct = exp(-uDepth * starAir), arrives = sqrt(direct);
    below *= lit * arrives * (1.0 + 0.75 * (mean - shadow));

    // Reflection of the star on a sea in a wind of 6 m/s (Cox and Munk 1954).
    vec3 half_ = normalize(vSun - ray);
    float flat_ = max(dot(p, half_), 0.05), flat2 = flat_ * flat_, tilt = (1.0 - flat2) / flat2;
    float shine = 0.02 + 0.98 * pow(1.0 - max(dot(half_, vSun), 0.0), 5.0);
    float low1 = 5.42 * mu / sqrt(max(1.0 - mu * mu, 1e-4)), low2 = 5.42 * max(sun, 0.0) / sqrt(max(1.0 - sun * sun, 1e-4));
    float hidden = low1 < 1.6 ? (1.0 - 1.259 * low1 + 0.396 * low1 * low1) / (3.535 * low1 + 2.181 * low1 * low1 + 1e-3) : 0.0;
    hidden += low2 < 1.6 ? (1.0 - 1.259 * low2 + 0.396 * low2 * low2) / (3.535 * low2 + 2.181 * low2 * low2 + 1e-3) : 0.0;
    // Gusts and slicks make the sea a little rougher or smoother from place to place. That pattern is an illustration.
    float rough = 0.034 * exp(0.16 * floes.x);
    float glint = day * shine * exp(-tilt / rough) / (4.0 * rough * flat2 * flat2 * max(mu, 0.02) * (1.0 + hidden));
    glint /= 1.0 + 0.6 * glint; // Low glints outshine everything. The picture compresses them, as film does.
    below += direct * glint * water * (1.0 - shadow) * (1.0 - cloud);

    seen = mix(below, cloudLight, cloud) * exp(-depth * eyeAir);

    // Light scattered by clear air, thin above the disc and rich at its edge. It ends in the shadow of the planet.
    float angle = dot(ray, vSun), night = min(sun, 0.0);
    float glow = 0.1875 * (1.0 + angle * angle) * exp(-515.0 * night * night);
    seen += glow * eyeAir / (eyeAir + starAir) * (1.0 - exp(-depth * (eyeAir + starAir)));
    // The same air beyond the edge of the disc.
    float reach = max(${f(AIR)}, 0.6 * pixel), column = 80.0 * ${f(AIR)} / reach * exp(-max(offset - 1.0, 0.0) / reach);
    rim = uReveal * glow * column / (column + starAir) * (1.0 - exp(-uDepth * (column + min(column, starAir))));
    veil = uReveal * (1.0 - exp(-uDepth.g * column));
    seen = mix(plain, seen, uReveal);
  }
  // The hull is a little larger than the planet and its air. Nothing is drawn there, so the depth stays free too.
  if (disc <= 0.0 && veil <= 0.001) discard;
  gl_FragColor = vec4(uExposure * 1.45 * uIrradiance.x * uSunTint * mix(rim, seen, disc), mix(veil, 1.0, disc));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The planet for stage-alpha-cen.js, with the same light uniforms as its neighbours. */
export function makeProximaB({ geo, radius, track, name = 'Proxima b' }) {
  const vector = () => ({ value: new T.Vector3() });
  const mat = track(new T.ShaderMaterial({
    name: 'Proxima b climate',
    uniforms: {
      // The stage writes the light of all three stars. A and B are 12,000 au away and too faint to show here.
      uSunDir: vector(), uSecondDir: vector(), uThirdDir: vector(),
      uSunTint: vector(), uSecondTint: vector(), uThirdTint: vector(),
      uIrradiance: vector(), uSinRadius: vector(), uExposure: { value: 1 }, uTime: { value: 0 },
      ...proximaClimate
    },
    vertexShader: VERTEX,
    fragmentShader: PROXIMA_FRAGMENT,
    // The edge and the air beyond it blend with the stars behind. The colour is already multiplied by the opacity.
    // The flag tells the fade close to the camera to lower the colour as well.
    transparent: true, premultipliedAlpha: true, depthWrite: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor
  }));
  const mesh = new T.Mesh(geo, mat);
  mesh.name = name;
  mesh.renderOrder = 3;
  mesh.scale.setScalar(radius);
  // For the caption of a saved picture. The plain sphere and the bare rock use no map.
  const scale = new T.Vector3();
  mesh.userData.shows = () => {
    const seen = proximaClimate.uReveal.value > 0, climate = seen && !!CLIMATE.views[shown] && !!textures[shown], rock = seen && shown === 'rock';
    const [how, look, from, note] = climate ? [supposed, 'one climate of Proxima b', FROM.proxima, ' This climate comes from a published simulation.']
      : rock ? [supposed, 'Proxima b as bare rock', FROM.bareRock, ' This view is calculated for a planet without air.'] : [drawn, 'Proxima b as a plain sphere', FROM.proximaB, ''];
    return { key: 'proxima-b', name: 'Proxima b', radius: mesh.getWorldScale(scale).x,
      proof: how(look, from, { note: 'Proxima b exists, but nobody has seen it.' + note }),
      illustrated: climate ? 'possible climate of Proxima b' : 'Proxima b',
      data: climate && 'Simulation ' + { control: 'Control', co2: 'Pure CO2' }[shown] + ' with the NASA ROCKE-3D model, NExSS ROCKE-3D project, '
        + 'Del Genio, A.D., et al., 2019, doi:10.1089/ast.2017.1760, Way, M.J., et al., 2017, doi:10.3847/1538-4365/aa7a06' };
  };
  return { mesh, mat };
}
