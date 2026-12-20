// Close views of Sgr A* and the dormant Gaia binaries. See BLACK-HOLES.md.
// All distances below use the Schwarzschild radius. A fixed observer permits
// optical zoom and free rotation without rebuilding the light paths.

import * as T from 'three';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function ease(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}
function tangentImpact(r) {
  return r / Math.sqrt(1 - 1 / r);
}
const OBSERVER = 24;
const MAX_IMPACT = tangentImpact(OBSERVER);
const CRITICAL = Math.sqrt(27) / 2;
const CAPTURE_ANGLE = Math.asin(CRITICAL / MAX_IMPACT);
const ESCAPE_SPAN = Math.PI / 2 - CAPTURE_ANGLE;
const ESCAPE_MIN = (0.000005 / ESCAPE_SPAN) ** 0.25;
const CAPTURE_COLS = 96;
const ESCAPE_COLS = 288;
const WIDTH = CAPTURE_COLS + ESCAPE_COLS + 1;
const STEPS_PER_RADIAN = 24;
const ROWS = 8 * STEPS_PER_RADIAN + 1;
const OUTER = 8.2;
const FLOW_LIMIT = tangentImpact(OUTER);

function lookup(pixels, width, height, format, type, name) {
  const map = new T.DataTexture(pixels, width, height, format, type);
  map.name = name;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// The radial Schwarzschild equation in each ray's orbital plane is
// y'' = 3 y^2 / (2 b) - y, where y = b / r, b is the impact parameter
// and the independent variable is the central angle from the observer.
// Concentrate samples on either side of the critical curve. No far-field
// splice, screen-sized targets or per-frame CPU integration are needed.
function traceRay(y, angle) {
  const b = MAX_IMPACT * Math.sin(angle);
  const c = 1.5 / b;
  const h = 1 / STEPS_PER_RADIAN;
  let u = b / OBSERVER, v = Math.cos(angle);
  let turn = 0, exit = 0;
  y[0] = u;
  for (let i = 1; i < y.length; i++) {
    // Fourth-order Runge-Kutta for the coupled value and slope.
    const a = u * (c * u - 1);
    const u2 = u + 0.5 * h * v, v2 = v + 0.5 * h * a;
    const a2 = u2 * (c * u2 - 1);
    const u3 = u + 0.5 * h * v2, v3 = v + 0.5 * h * a2;
    const a3 = u3 * (c * u3 - 1);
    const u4 = u + h * v3, v4 = v + h * a3;
    const a4 = u4 * (c * u4 - 1);
    const next = u + h / 6 * (v + 2 * v2 + 2 * v3 + v4);
    const slope = v + h / 6 * (a + 2 * a2 + 2 * a3 + a4);
    if (v >= 0 && slope < 0) turn = (i - 1 + v / (v - slope)) * h;
    if (next <= 0) {
      // Near infinity y = sin(remaining angle) to third order.
      exit = (i - 1) * h + Math.asin(u);
      y.fill(0, i);
      break;
    }
    y[i] = u = next;
    v = slope;
    if (u >= b) {
      // No source lies inside the horizon. Extend the miss distance
      // monotonically so the foreground star remains smooth on radial rays.
      for (let j = i + 1; j < ROWS; j++) y[j] = u + (j - i) * h;
      break;
    }
  }
  return { b, turn, exit };
}

function valueAt(y, angle) {
  const t = angle * STEPS_PER_RADIAN;
  const i = Math.floor(t);
  return y[i] + (y[i + 1] - y[i]) * (t - i);
}

function angleAt(y, target) {
  let i = 1;
  while (y[i] < target && i < y.length - 1) i++;
  return (i - 1 + (target - y[i - 1]) / (y[i] - y[i - 1])) / STEPS_PER_RADIAN;
}

function* buildTransfer(layers) {
  const paths = new Uint8Array(WIDTH * ROWS * 2);
  const flow = new Uint16Array(WIDTH * (1 + layers * 2) * 4);
  const y = new Float64Array(16 * STEPS_PER_RADIAN + 1);
  const half = T.DataUtils.toHalfFloat;
  for (let x = 0; x < WIDTH; x++) {
    if (x > 0 && x % 4 === 0) yield;
    // Bound the unresolved last winding to avoid sampling the separatrix.
    const t = ESCAPE_MIN + (1 - ESCAPE_MIN) * (x - CAPTURE_COLS) / ESCAPE_COLS;
    const angle = x < CAPTURE_COLS
      ? Math.max(0.00004, CAPTURE_ANGLE * (1 - (1 - x / CAPTURE_COLS) ** 2))
      : CAPTURE_ANGLE + ESCAPE_SPAN * t ** 4;
    const { b, turn, exit } = traceRay(y, angle);
    for (let i = 0; i < ROWS; i++) {
      // Two normalised bytes encode y in [0, 2] with linear filtering.
      // The central ray has b = 0. Its limiting slope at the origin
      // is one. Use the small positive b above for quadrature only.
      const sample = x === 0 ? i / STEPS_PER_RADIAN : y[i];
      const q = Math.min(65535, Math.round(sample * 32767.5));
      const k = 2 * (x + WIDTH * i);
      paths[k] = q >> 8;
      paths[k + 1] = q & 255;
    }

    // Row zero maps each ray to the celestial sphere. The remaining rows
    // integrate a translucent, geometrically thick flow along the same ray.
    const start = 4 * x;
    flow[start] = half(Math.cos(exit));
    flow[start + 1] = half(Math.sin(exit));
    if (b >= FLOW_LIMIT) continue;
    const enter = angleAt(y, b / OUTER);
    const dPhi = ((turn || angleAt(y, b / 1.52)) - enter) / layers;
    for (let i = 0; i < layers; i++) {
      const phi = enter + (i + 0.5) * dPhi;
      const r = b / valueAt(y, phi);
      // A sub-Keplerian swirl with fading material inside the last stable
      // circular orbit at 3. No stable circular motion is assumed below it.
      const omega = 0.78 / Math.sqrt(2 * r ** 3) * Math.min(1, Math.sqrt(r / 3));
      const shift2 = (1 - 1 / r - (omega * r) ** 2) / (1 - 1 / OBSERVER);
      const envelope = ease((r - 1.52) / 0.98) * ease((OUTER - r) / 4.65);
      const weight = envelope * shift2 * dPhi * 2.6 ** 3 / (r * b);
      for (let side = 0; side < (turn ? 2 : 1); side++) {
        const a = side === 0 ? phi : 2 * turn - phi;
        const j = start + (1 + i + side * layers) * WIDTH * 4;
        flow[j] = half(Math.cos(a));
        flow[j + 1] = half(Math.sin(a));
        flow[j + 2] = half(weight);
        flow[j + 3] = half(omega);
      }
    }
  }
  return { paths, flow, layers };
}

// The survey can overlap the hypothesis scene. Share the immutable CPU
// pixels and their in-flight calculation, but give each owner its own GPU
// textures. The last owner releases the tables even during preparation.
const tables = [null, null];
function advance(table) {
  const { done, value } = table.rows.next();
  if (done) {
    table.data = value;
    table.rows = null;
  }
}

async function prepareTable(table) {
  while (table.users && !table.data) {
    await new Promise(resolve => setTimeout(resolve, 0));
    const end = performance.now() + 2;
    while (table.users && !table.data && performance.now() < end) advance(table);
  }
}

export function reserveBlackHoleTransfer(lean) {
  const key = lean ? 1 : 0;
  let table = tables[key] ??= {
    rows: buildTransfer(lean ? 5 : 7), data: null, pending: null, users: 0
  };
  table.users++;

  function prepare() {
    if (!table || table.data) return Promise.resolve();
    return table.pending ??= prepareTable(table);
  }

  function createMaps(withFlow = false) {
    // A synchronous selection can finish the same job between slices.
    while (!table.data) advance(table);
    const { paths, flow, layers } = table.data;
    const maps = {
      paths: lookup(paths, WIDTH, ROWS, T.RGFormat, T.UnsignedByteType, 'Black hole ray paths')
    };
    if (withFlow) {
      maps.flow = lookup(flow, WIDTH, 1 + 2 * layers, T.RGBAFormat, T.HalfFloatType, 'Black hole sky and plasma');
    }
    return maps;
  }

  function release() {
    if (!table) return;
    if (--table.users === 0) {
      tables[key] = null;
      table.rows = table.data = null;
    }
    table = null;
  }

  return { prepare, createMaps, release };
}

// Giants and the close view have the same texture owner.
const transfers = [new WeakMap(), new WeakMap()];
function transferFor(lean, track) {
  const cache = transfers[lean ? 1 : 0];
  let entry = cache.get(track);
  if (!entry) {
    entry = { source: reserveBlackHoleTransfer(lean), maps: null };
    cache.set(track, entry);
  }
  return entry;
}

export async function prebakeBlackHoleTransfer(lean, track) {
  const entry = transferFor(lean, track);
  await entry.source.prepare();
  if (!entry.maps) acquireBlackHoleTransfer(lean, track);
}

export function acquireBlackHoleTransfer(lean, track) {
  const entry = transferFor(lean, track);
  if (entry.maps) return entry.maps;
  const { paths, flow } = entry.source.createMaps(true);
  let live = 2;
  function onDispose(event) {
    event.target.removeEventListener('dispose', onDispose);
    if (--live) return;
    transfers[lean ? 1 : 0].delete(track);
    entry.source.release();
  }
  paths.addEventListener('dispose', onDispose);
  flow.addEventListener('dispose', onDispose);
  entry.maps = { paths: track(paths), flow: track(flow) };
  return entry.maps;
}

// Shared by the close view and the scale comparison. phi is the central
// angle traversed from the observer, with samples up to 8 radians.
export const BLACK_HOLE_PATH_GLSL = /* glsl */ `
  uniform sampler2D uPaths;
  const float MAX_B = ${MAX_IMPACT};
  const float CRITICAL = ${CRITICAL};
  const float CAPTURE_ANGLE = ${CAPTURE_ANGLE};
  float pathX(float angle) {
    float x = angle < CAPTURE_ANGLE
      ? ${CAPTURE_COLS}.0 * (1.0 - sqrt(max(0.0, 1.0 - angle / CAPTURE_ANGLE)))
      : ${CAPTURE_COLS}.0 + ${ESCAPE_COLS / (1 - ESCAPE_MIN)} * max(0.0,
          sqrt(sqrt(max(0.0, (angle - CAPTURE_ANGLE) / ${ESCAPE_SPAN}))) - ${ESCAPE_MIN});
    return (x + 0.5) / ${WIDTH}.0;
  }
  float pathAt(float x, float phi) {
    float v = (0.5 + ${STEPS_PER_RADIAN}.0 * phi) / ${ROWS}.0;
    return dot(texture2D(uPaths, vec2(x, v)).rg, vec2(512.0, 2.0) / 257.0);
  }
`;

// A small repeatable field for dust, granulation and flowing plasma.
// Linear filtering interpolates noise without a grid of shader hash calls.
function buildNoise() {
  let seed = 0x37a9;
  const data = new Uint8Array(128 * 128 * 2);
  for (let i = 0; i < data.length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    data[i] = seed & 255;
  }
  const map = lookup(data, 128, 128, T.RGFormat, T.UnsignedByteType, 'Black hole noise');
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

const LENS_QUAD = 'Black Hole Raymarch Quad';

// Start only for a live approach. The regular scene preparation may
// already have linked the shared program for both types of black hole.
export async function rehearseBlackHoleApproach(pending, live, renderer, makeProbe) {
  try {
    const view = await pending;
    if (!view?.scene || !live()) return false;
    const item = view.getPrewarmItems().find(entry => entry.key === 'black-hole');
    const quad = item?.object?.getObjectByName(LENS_QUAD);
    if (!quad?.isMesh || renderer.properties?.get(quad.material)?.currentProgram) return false;
    const probe = makeProbe(view.scene);
    return probe ? await probe(quad, null, live) : false;
  } catch {
    // A normal draw always remains available if preparation is interrupted.
    return false;
  }
}

export function buildBlackHoleStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: black-hole (ESA context)';
  const layers = lean ? 5 : 7;
  const transfer = acquireBlackHoleTransfer(lean, track);
  const quadGeo = track(new T.PlaneGeometry(2, 2));
  const quadMat = track(new T.ShaderMaterial({
    name: 'Schwarzschild lens',
    transparent: false,
    depthTest: false,
    depthWrite: false,
    defines: { FLOW_LAYERS: layers },
    uniforms: {
      uPaths: { value: transfer.paths },
      uTransfer: { value: transfer.flow },
      uNoise: { value: track(buildNoise()) },
      uView: { value: new T.Vector3(0, 0, 1) },
      uRight: { value: new T.Vector3(1, 0, 0) },
      uUp: { value: new T.Vector3(0, 1, 0) },
      uSkyFrame: { value: new T.Matrix3() },
      uScreen: { value: new T.Vector4(16 / 9, 0, 0, 3.10) },
      uAccreting: { value: 1.0 },
      uCompCol: { value: new T.Color('#FFF0D2') },
      uCompRadius: { value: 0.85 },
      uCompLimit: { value: 9.0 },
      uCompPos: { value: new T.Vector3(-4, 0, -4) },
      uSwirl: { value: new T.Vector4() }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = position.xy;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${BLACK_HOLE_PATH_GLSL}
      uniform sampler2D uTransfer;
      uniform sampler2D uNoise;
      uniform vec3 uView, uRight, uUp;
      uniform mat3 uSkyFrame;
      uniform vec4 uScreen, uSwirl;
      uniform float uAccreting, uCompRadius, uCompLimit;
      uniform vec3 uCompCol, uCompPos;
      varying vec2 vUv;

      const float PI = 3.14159265359;
      const float TAU = 6.28318530718;
      const float FLOW_LIMIT = ${FLOW_LIMIT};
      const float ROW_HEIGHT = ${1 / (1 + 2 * layers)};

      // Stars are fixed on a sphere. Widen a subpixel sample and reduce its
      // peak together to avoid a flickering chain of points near the shadow.
      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      vec3 stars(vec3 p, float footprint, float threshold) {
        vec3 cell = floor(p);
        float h = hash31(cell);
        if (h < threshold) return vec3(0.0);
        vec3 offset = vec3(hash31(cell + 1.3), hash31(cell + 5.7), hash31(cell + 9.2));
        vec3 f = fract(p) - 0.5 - (offset - 0.5) * 0.48;
        float br = (h - threshold) / (1.0 - threshold);
        float area = 0.013 + 0.14 * footprint * footprint;
        float dd = dot(f, f);
        float light = exp2(-dd / min(0.026, area)) * (0.013 / area);
        light *= (1.0 - smoothstep(0.035, 0.0676, dd)) * smoothstep(0.0, 0.10, br);
        vec3 tint = mix(vec3(0.59, 0.76, 1.0), vec3(1.0, 0.76, 0.50), offset.z);
        return tint * light * (0.18 + 3.2 * br * br * br);
      }

      vec3 skyField(vec3 d, float pixel) {
        // Use the sine of Galactic latitude. Both poles and the longitude
        // seam remain continuous through multiple lensed images.
        float lat = d.y;
        vec2 uv = vec2(d.x + 0.46 * d.z, lat) / 128.0;
        vec2 clouds = texture2D(uNoise, uv * vec2(6.0, 11.0)).rg;
        vec2 dust = texture2D(uNoise, uv * vec2(17.0, 54.0) + clouds * 0.012).rg;
        float fine = texture2D(uNoise, uv * vec2(85.0, 165.0) + dust * 0.015).r;
        float detail = 1.0 - smoothstep(0.007, 0.11, pixel);
        float variance = 1.0 + 2.8 * pixel * pixel;
        float band = exp2(-24.0 * lat * lat / variance) * inversesqrt(variance);
        float lane = lat + (clouds.x - 0.5) * 0.09 + (dust.y - 0.5) * 0.035;
        float extinction = 1.0 - 0.77 * exp2(-530.0 * lane * lane);
        float wisp = 0.24 + 0.8 * clouds.y + 0.96 * dust.x + 0.55 * fine;
        vec3 light = mix(vec3(0.031, 0.022, 0.017), vec3(0.020, 0.022, 0.028), clouds.r);
        vec3 col = mix(vec3(0.008, 0.009, 0.013), vec3(0.005, 0.0065, 0.0105), uAccreting);
        col += light * band * mix(1.0, wisp * extinction, detail) * mix(1.12, 0.4, uAccreting);
        if (pixel < 0.018) {
          float density = 0.951 + 0.023 * uAccreting - band * 0.076;
          vec3 st = stars(d * 128.0, pixel * 128.0, density);
          if (uAccreting < 0.5) st += 0.67 * stars(d * 246.0 + 17.3, pixel * 246.0, density);
          col += st * (0.78 + 0.82 * band) * extinction * (1.0 - smoothstep(0.011, 0.018, pixel));
        }
        return col;
      }

      // Project the companion into this ray's plane. At polar angle phi
      // the ray obeys F = rho * y(phi) - b = 0. Linearise F across the
      // stellar disc using |grad F|^2 = 1 + b^2 / rho^3 on the ray.
      vec3 companion(float x, float b, vec3 tangent, vec3 normal, vec3 sky) {
        float off = dot(uCompPos, normal);
        vec2 q = vec2(2.0, 0.0);
        // Most rays miss the star's enclosing sphere or lie in a plane
        // that cannot intersect it. Keep the derivative outside this test.
        if (b < uCompLimit && abs(off) < 2.0 * uCompRadius) {
          vec2 projected = vec2(dot(uCompPos, uView), dot(uCompPos, tangent));
          float rho = max(0.001, length(projected));
          float phi = atan(projected.y, projected.x + 0.000001);
          if (phi < -0.65) phi += TAU;
          float y = pathAt(x, max(0.0, phi)) + min(0.0, phi);
          float miss = rho * y - b;
          // A ray just outside capture can reach a second image of a
          // foreground star after winding behind the hole.
          if (phi < 8.0 - TAU && b > CRITICAL && b < 3.1) {
            float other = rho * pathAt(x, phi + TAU) - b;
            if (abs(other) < abs(miss)) miss = other;
          }
          miss *= inversesqrt(1.0 + b * b / (rho * rho * rho));
          q = vec2(miss, off) / uCompRadius;
        }
        float d = length(q);
        float pixel = max(fwidth(d), fwidth(q.x));
        if (d >= 2.0) return sky;
        float aa = clamp(0.55 * pixel, 0.004, 0.6);
        float resolved = (1.0 - smoothstep(2.0, 6.0, pixel)) / max(1.0, pixel * 0.7);
        float cover = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, d)) * resolved;
        float mu = sqrt(max(0.0, 1.0 - d * d));
        vec3 n = tangent * q.x + normal * q.y + uView * mu;
        vec2 uv = (n.xy + 0.44 * n.z + 0.09 * uSwirl.xy) / 128.0;
        vec2 gran = texture2D(uNoise, 14.0 * uv).rg;
        float detail = texture2D(uNoise, 36.0 * uv + gran * 0.01).r;
        float textureGain = mix(0.83 + gran.x * 0.18 + detail * 0.16, 1.0, smoothstep(0.03, 0.14, pixel));
        vec3 tint = mix(vec3(1.0, 0.75, 0.54), vec3(1.0), mu);
        vec3 star = uCompCol * tint * textureGain * (0.47 + 1.26 * mu);
        float halo = 0.10 * resolved * exp2(-14.0 * (d - 1.0) * (d - 1.0));
        return mix(sky + halo * uCompCol, star, cover);
      }

      // Each sample carries the polar direction, emissivity times path
      // length and redshift, and a model angular speed. The ray is traced
      // backwards, so positive axial angular momentum dims the receding side.
      vec2 volume(vec4 sampleData, vec3 tangent, float axis) {
        vec3 p = uView * sampleData.x + tangent * sampleData.y;
        float doppler = 1.0 / (1.0 + axis * sampleData.w);
        float w = exp2(-13.0 * p.y * p.y) * sampleData.z * doppler * doppler;
        float eddy = dot(p.xz, uSwirl.xy) + 0.47 * dot(p.xz, uSwirl.zw);
        w *= 1.0 + 0.24 * eddy;
        // Close to edge-on, foreground gas fills a band across the
        // capture cone. Its depth is no longer resolved by a plane crossing.
        if (abs(uView.y) < 0.5) {
          vec2 uv = vec2(8.0 * dot(p.xz, uSwirl.xy), 63.0 * p.y + 4.0 * dot(p.xz, vec2(-uSwirl.y, uSwirl.x)));
          float cloud = texture2D(uNoise, (uv + vec2(30.0, 64.0) * sampleData.w) / 128.0).r;
          w *= mix(0.42 + 1.16 * cloud, 1.0, smoothstep(0.16, 0.50, abs(uView.y)));
        }
        return vec2(w, w * (sampleData.w * 5.25 + 0.55 * (doppler - 1.0)));
      }

      // Finer filament structure is confined to equatorial crossings.
      // Both sides use the same material coordinates, including the
      // returning image. Rotating coordinates avoid a wrapping time seam.
      vec2 filaments(float x, float phi, vec3 dir, float b, float axis, vec3 width) {
        float y = max(0.00001, pathAt(x, phi));
        float r = b / y;
        if (r <= 1.65 || r >= ${OUTER}) return vec2(0.0);
        // Estimate the width of one pixel in log radius. A second path
        // sample accounts for rapid radial variation in the returning image.
        // The angular term uses (dy/dphi)^2 = 1 - y^2 (1 - 1/r).
        float radial = abs(width.y / b - (pathAt(x + width.x, phi) - y) / y);
        float angular = width.z * sqrt(max(0.0, 1.0 / (y * y) + 1.0 / r - 1.0));
        // fwidth adds both screen axes. Use approximately half that span
        // as a filter radius and convert natural logarithms to base two.
        vec3 span = vec3(0.55 * 1.442695 * (radial + angular));
        vec3 resolved = 1.0 - smoothstep(vec3(0.11, 0.025, 0.009), vec3(0.38, 0.092, 0.036), span);
        float lr = log2(r);
        vec2 wind = vec2(dot(dir.xz, uSwirl.xy), dot(dir.xz, vec2(-uSwirl.y, uSwirl.x)));
        vec2 drift = vec2(dot(dir.xz, uSwirl.zw), dot(dir.xz, vec2(-uSwirl.w, uSwirl.z)));
        vec2 broad = texture2D(uNoise, (drift * 3.4 + vec2(2.1, 4.7) * lr) / 128.0).rg;
        vec2 uv = vec2(wind.y * 6.7 + 3.4 * broad.y, 26.0 * lr + wind.x * 3.8 + 4.2 * broad.x);
        vec2 fibres = texture2D(uNoise, uv / 128.0).rg;
        float fine = texture2D(uNoise, uv * vec2(1.95, 4.1) / 128.0 + fibres * 0.016).r;
        vec3 bands = vec3(broad.y, fibres.r, fine);
        float clumps = dot(mix(vec3(0.56, 0.5, 0.5), bands, resolved), vec3(0.50, 0.32, 0.18));
        float shape = smoothstep(1.65, 2.36, r) * (1.0 - smoothstep(3.45, ${OUTER}, r));
        float omega = 0.78 * inversesqrt(2.0 * r * r * max(3.0, r));
        float doppler = 1.0 / (1.0 + axis * omega);
        float shift2 = (1.0 - 1.0 / r - omega * omega * r * r) / (1.0 - 1.0 / ${OBSERVER}.0);
        float w = shape * shift2 * doppler * doppler * (0.07 + 8.4 * clumps * clumps * clumps) / (r * r);
        return vec2(w, w * (omega * 5.25 + 0.55 * (doppler - 1.0) + 0.24 * clumps));
      }

      vec3 plasma(float x, float b, vec3 tangent, float axis, vec3 sky, float escape, vec3 width) {
        vec2 light = vec2(0.0);
        for (int i = 0; i < FLOW_LAYERS; i++) {
          float v = (1.5 + float(i)) * ROW_HEIGHT;
          light += volume(texture2D(uTransfer, vec2(x, v)), tangent, axis);
          if (escape > 0.0) {
            v += float(FLOW_LAYERS) * ROW_HEIGHT;
            light += volume(texture2D(uTransfer, vec2(x, v)), tangent, axis) * escape;
          }
        }
        light *= 0.35;
        float phi = atan(max(0.000001, abs(uView.y)), uView.y < 0.0 ? tangent.y : -tangent.y);
        vec3 d = uView * cos(phi) + tangent * sin(phi);
        float crossing = length(vec2(uView.y, tangent.y));
        width.z *= abs(uView.y) / max(0.0001, crossing * crossing);
        vec2 gas = filaments(x, phi, d, b, axis, width);
        if (escape > 0.0) gas += filaments(x, phi + PI, -d, b, axis, width) * escape;
        light += gas * smoothstep(0.015, 0.16, crossing) * 3.6;
        float heat = light.y / max(0.0001, light.x);
        vec3 amber = mix(vec3(0.69, 0.097, 0.029), vec3(1.35, 0.52, 0.16), smoothstep(0.10, 0.77, heat));
        vec3 colour = mix(amber, vec3(1.51, 0.98, 0.65), smoothstep(0.65, 1.19, heat));
        return colour * light.x + sky * exp2(-2.7 * light.x);
      }

      void main() {
        vec2 sc = vec2((vUv.x + uScreen.y) * uScreen.x, vUv.y - uScreen.z);
        float radius = max(0.000001, length(sc));
        float angle = atan(radius, uScreen.w);
        float b = MAX_B * sin(angle);
        float x = pathX(angle);
        vec3 tangent = radius > 0.000001 ? (sc.x * uRight + sc.y * uUp) / radius : uRight;
        vec3 normal = cross(uView, tangent);
        vec2 exitDir = texture2D(uTransfer, vec2(x, 0.5 * ROW_HEIGHT)).rg;
        vec3 ray = uView * exitDir.x + tangent * exitDir.y;
        float pixel = max(length(dFdx(ray)), length(dFdy(ray)));
        float aa = max(0.00001, fwidth(b) * 0.5);
        float escape = smoothstep(CRITICAL - aa, CRITICAL + aa, b);
        vec3 col = vec3(0.0);
        if (escape > 0.0) col = skyField(uSkyFrame * ray, pixel) * escape;
        if (uAccreting < 0.5) {
          // No luminous disc, outline or synthetic photon ring.
          col = companion(x, b, tangent, normal, col);
        } else {
          vec3 width = fwidth(vec3(x, b, tangent.y));
          if (b < FLOW_LIMIT) col = plasma(x, b, tangent, b * normal.y, col, escape, width);
        }
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(4.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));

  const quad = new T.Mesh(quadGeo, quadMat);
  quad.name = LENS_QUAD;
  quad.renderOrder = -180;
  quad.frustumCulled = false;
  group.add(quad);

  const uniforms = quadMat.uniforms;
  let basePitch = 0.85, baseYaw = 0.20;
  let orbitSpeed = 0.14, eccentricity = 0, semiMajor = 6.4, focal = 3.10;

  return {
    group,
    hideParallax: true,
    cam: { dist: 5.0, fov: 38, elev: 0.0, az: 0.0, shiftX: 0.0, shiftY: 0.0, driftAz: 0.0, driftEl: 0.0 },
    lens: { bloom: 0.25, exposure: 1.02, knee: 0.70, sky: 0.0 },
    configure(rc) {
      const raw = rc.raw || {};
      const acc = raw.bhMode === 'accreting';
      uniforms.uAccreting.value = acc ? 1.0 : 0.0;
      // Continue the catalogue sightline beyond the lens, with Galactic
      // north upwards before camera roll. Individual stars are synthetic.
      basePitch = acc ? 0.85 : 0.17;
      baseYaw = acc ? 0.20 : 0;
      const lon = (raw.gal_l ?? 0) * Math.PI / 180;
      const lat = (raw.gal_b ?? 0) * Math.PI / 180 + basePitch;
      const sl = Math.sin(lon), cl = Math.cos(lon), sb = Math.sin(lat), cb = Math.cos(lat);
      const sy = Math.sin(baseYaw), cy = Math.cos(baseYaw);
      uniforms.uSkyFrame.value.set(
        sl * cy - cl * cb * sy, -cl * sb, -sl * sy - cl * cb * cy,
        -sb * sy, cb, -sb * cy,
        cl * cy + sl * cb * sy, sl * sb, -cl * sy + sl * cb * cy
      );
      uniforms.uCompCol.value.set(raw.compHex || '#FFF0D2');
      const scale = clamp(raw.bhShadowScale ?? 1.0, 0.74, 1.38);
      const radius = clamp(raw.compRadius ?? 0.82, 0.12, 1.62) / Math.pow(scale, 0.45);
      uniforms.uCompRadius.value = radius;
      // These are display scales. Keep even the enlarged stellar surface
      // clear of the strong-field region throughout the compressed orbit.
      eccentricity = 0.46 * clamp(raw.ecc ?? 0.0, 0.0, 0.95);
      semiMajor = Math.max(raw.orbitRadius ?? 6.4, (3.15 + radius) / (1 - eccentricity));
      orbitSpeed = clamp(raw.orbitSpeed ?? 0.14, 0.08, 0.30);
      // Fit the outer limb at apocentre even in portrait orientation.
      // Set this once to keep the magnification steady during an orbit.
      const limb = tangentImpact(semiMajor * (1 + eccentricity) + radius);
      const limit = 0.92 * Math.sqrt(Math.max(0.01, (MAX_IMPACT / limb) ** 2 - 1));
      focal = acc ? 3.10 : Math.min(2.08 * Math.pow(scale, 0.48), limit);
    },
    update(_phase, time, _flux, _camera, height, width, widescreen, orbit) {
      const aspect = Math.max(1, width) / Math.max(1, height);
      const acc = uniforms.uAccreting.value > 0.5;
      const yaw = baseYaw + (orbit?.yaw || 0) + Math.sin(time * 0.07) * 0.04;
      const pitch = clamp(basePitch + (orbit?.pitch || 0), -1.50, 1.50);
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const view = uniforms.uView.value.set(sy * cp, sp, cy * cp);
      const right = uniforms.uRight.value.set(cy, 0, -sy);
      if (acc) right.applyAxisAngle(view, 0.12);
      uniforms.uUp.value.crossVectors(view, right);
      const portrait = ease((0.88 - aspect) / 0.42);
      const zoom = clamp(orbit?.zoom || 1.0, 0.48, 4.2);
      uniforms.uScreen.value.set(aspect, 0.24 * widescreen, portrait * 0.33,
        focal * Math.min(1, aspect / (acc ? 1.14 : 1.03)) / zoom);
      const t = time * 0.17;
      uniforms.uSwirl.value.set(Math.cos(t), -Math.sin(t), Math.cos(t * 0.52), -Math.sin(t * 0.52));
      if (!acc) {
        // Kepler's equation gives slower motion around apocentre. The
        // illustrative time scale and starting phase are not an ephemeris.
        const m = (3.95 + time * orbitSpeed) % (2 * Math.PI);
        let e = m;
        for (let i = 0; i < 4; i++) {
          e -= (e - eccentricity * Math.sin(e) - m) / (1 - eccentricity * Math.cos(e));
        }
        const ce = Math.cos(e);
        const outer = semiMajor * (1 - eccentricity * ce) + 2 * uniforms.uCompRadius.value;
        uniforms.uCompLimit.value = tangentImpact(outer);
        uniforms.uCompPos.value.set(semiMajor * (ce - eccentricity), 0,
          semiMajor * Math.sqrt(1 - eccentricity ** 2) * Math.sin(e));
      }
      return { sky: 0.0, bloom: acc ? 0.26 : 0.24 };
    }
  };
}
