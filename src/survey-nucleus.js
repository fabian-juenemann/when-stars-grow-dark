// A single, reusable close view for a survey host. Only the catalogue
// classification and seed are inputs. Relative scales are compressed and
// the inclination, colours, dust and possible wind are illustrative.
// The disc uses the Schwarzschild paths described in BLACK-HOLES.md.
// Disc, orientation, obscuration and outflow references respectively
// https://arxiv.org/abs/1002.4160 and https://arxiv.org/abs/astro-ph/0002131
// https://arxiv.org/abs/2106.04211 and https://arxiv.org/abs/1305.6922

import * as T from 'three';
import { reserveBlackHoleTransfer, BLACK_HOLE_PATH_GLSL } from './black-hole-stage.js';

const vertexShader = /* glsl */ `
  uniform float uExtent;
  varying vec3 vOffset;
  void main() {
    // The quad only bounds the work. Rays intersect the model in its own
    // fixed frame, including when a tilted disc is seen from below.
    vec3 centre = modelViewMatrix[3].xyz;
    vec3 offset = vec3(position.xy * uExtent, 0.0);
    mat3 axes = mat3(modelViewMatrix);
    float scale = length(axes[0]);
    vOffset = offset * axes / scale;
    gl_Position = projectionMatrix * vec4(centre + offset * scale, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  ${BLACK_HOLE_PATH_GLSL}
  uniform sampler2D uGrain;
  uniform vec3 uView, uTint;
  uniform vec2 uPattern;
  uniform float uDistance, uPixel, uOpacity, uGain, uThermal;
  uniform float uPoint, uDisc, uWidth, uDust, uDepth, uWind, uOpening;
  uniform float uCloudRadius, uWindRadius;
  varying vec3 vOffset;
  const float HALF_TURN = 3.14159265359;

  vec4 over(vec4 front, vec4 back) {
    return front + (1.0 - front.a) * back;
  }

  // A pair of broad polar lobes. Each projected section is evaluated
  // near its maximum density. There is no inferred radio jet.
  vec3 lobe(vec3 closest, vec3 ray, float pole, float lod) {
    vec3 axis = vec3(0.0, 0.0, pole * 0.39);
    vec3 stretch = vec3(1.0 / uOpening, 1.0 / uOpening, 1.0);
    vec3 d = ray * stretch;
    float t = dot((axis - closest) * stretch, d) / dot(d, d);
    vec3 p = closest + ray * t;
    float h = pole * p.z;
    float width = 0.055 + uOpening * max(h, 0.0);
    float wall = length(p.xy) / width;
    vec2 uv = p.xy + vec2(0.46, 0.79) * p.z;
    vec2 clouds = textureLod(uGrain, uPattern + uv * 0.18, lod).rg;
    float ripple = wall - (0.66 + 0.3 * clouds.r);
    float shell = exp(-12.0 * ripple * ripple) + 0.33 * exp(-2.2 * wall * wall);
    float falloff = smoothstep(0.015, 0.17, h) * (1.0 - smoothstep(0.23, 0.87, h));
    falloff *= smoothstep(0.0, 0.24, dot(p - uView * (uDistance / uWindRadius), ray));
    float light = falloff * shell * (0.18 + clouds.g * clouds.g * 1.8);
    return mix(vec3(0.10, 0.32, 0.37), vec3(0.38, 0.39, 0.66), clouds.r) * light;
  }

  // Chords through a flattened volume keep the hot inner rim and cool
  // absorbing foreground on the correct side of the source during a turn.
  void dust(vec3 closest, vec3 ray, out vec4 front, out vec4 back) {
    front = vec4(0.0);
    back = vec4(0.0);
    vec3 stretch = vec3(1.0, 1.0, 1.0 / uDepth);
    vec3 q = closest * stretch;
    vec3 d = normalize(ray * stretch);
    float mid = -dot(q, d);
    vec3 foot = q + d * mid;
    float halfChord = sqrt(max(0.0, 1.0 - dot(foot, foot)));
    if (halfChord <= 0.0) return;
    float start = dot(uView * (uDistance / uCloudRadius) * stretch - foot, d);
    float stepSize = (halfChord - max(start, -halfChord)) / float(DUST_SAMPLES);
    if (stepSize <= 0.0) return;
    float lod = max(0.0, log2(29.0 * uPixel / uCloudRadius));
    for (int i = 0; i < DUST_SAMPLES; ++i) {
      float t = halfChord - (float(i) + 0.5) * stepSize;
      vec3 p = foot + t * d;
      float r = length(p.xy);
      vec2 uv = p.xy + vec2(0.17, 0.31) * p.z;
      vec2 n = textureLod(uGrain, uPattern + uv * 0.089, lod).rg;
      float detail = textureLod(uGrain, uv * 0.29 - uPattern, lod + 0.25).g;
      float grains = 0.40 * n.r + 0.38 * n.g + 0.22 * detail;
      float edge = 0.14 + 0.085 * n.g;
      float envelope = smoothstep(edge, edge + 0.10, r) * (1.0 - smoothstep(0.36, 1.0, r));
      envelope *= exp(-4.6 * p.z * p.z / (0.10 + r * r));
      float a = 1.0 - exp(-uDust * envelope * stepSize * (0.2 + 11.0 * grains * grains));
      float hot = exp(-6.0 * max(0.0, r - edge - 0.04));
      vec3 col = mix(vec3(0.027, 0.012, 0.010), vec3(0.83, 0.32, 0.092), hot);
      col *= 0.43 + 0.94 * grains;
      // Split the central interval smoothly where it crosses the source.
      float f = 1.0 - smoothstep(-0.5 * stepSize, 0.5 * stepSize, mid + t);
      front = over(vec4(col, 1.0) * (f * a), front);
      back = over(vec4(col, 1.0) * ((1.0 - f) * a), back);
    }
  }

  // Approximate only the weak field from the camera to the reference
  // sphere at 24 Schwarzschild radii. Use the tabulated inner path.
  float bend(float b, float invR) {
    float x = b * invR;
    float c = sqrt(max(0.0, 1.0 - x * x * (1.0 - invR)));
    return 2.0 * asin(x * inversesqrt(2.0 * (1.0 + c)));
  }

  vec4 crossing(float x, float b, float phi, float advance, vec3 tangent, float lz) {
    if (phi <= advance) return vec4(0.0);
    float r = b / max(0.00001, pathAt(x, phi - advance));
    if (r <= 3.0 || r >= 17.5) return vec4(0.0);
    vec2 pos = uView.xy * cos(phi) + tangent.xy * sin(phi);
    float twist = 2.2 * log(r);
    vec2 s = vec2(cos(twist), sin(twist));
    vec2 uv = vec2(dot(pos, s), dot(pos, vec2(-s.y, s.x)));
    uv = 0.054 * uv + vec2(0.039, 0.021) * r;
    float lod = max(0.0, log2(6.0 * uPixel));
    vec2 lanes = textureLod(uGrain, uPattern + uv, lod).rg;
    float flecks = textureLod(uGrain, uv * 2.35 - uPattern, lod + 1.0).r;
    float textureGain = 0.59 + 0.38 * lanes.r + 0.27 * lanes.g + 0.17 * flecks;

    // Thin disc temperature profile with a zero torque inner boundary.
    // The palette and exposure illustrate heating and Doppler asymmetry.
    float inv = 3.0 / r;
    float flux = 17.65 * inv * inv * inv * (1.0 - sqrt(inv));
    float shift = sqrt((1.0 - 1.5 / r) / (1.0 - 1.0 / uDistance))
                / (1.0 - lz * inversesqrt(2.0 * r * r * r));
    float temperature = sqrt(sqrt(max(0.0, flux))) * shift * uThermal;
    vec3 col = mix(vec3(0.86, 0.24, 0.075), vec3(1.0, 0.84, 0.60),
                   smoothstep(0.29, 0.79, temperature));
    col = mix(col, uTint, smoothstep(0.70, 1.14, temperature));
    col *= 1.75 * temperature * temperature * textureGain * uGain;
    float a = smoothstep(3.0, 3.48, r) * (1.0 - smoothstep(9.4, 17.5, r));
    a *= 1.0 - smoothstep(4.0, 6.20, phi);
    return vec4(col, 1.0) * a;
  }

  vec4 accretion(vec3 offset, float b) {
    float feather = max(0.012, 0.62 * uPixel);
    float captured = 1.0 - smoothstep(CRITICAL - feather, CRITICAL + feather, b);
    vec4 colour = vec4(vec3(0.0016) * captured, captured);
    if (b < 0.0001 || b > 18.1) return colour;
    vec3 tangent = normalize(offset - uView * dot(offset, uView));
    float phi = atan(max(abs(uView.z), 0.00001), uView.z < 0.0 ? tangent.z : -tangent.z);
    float advance = bend(b, 1.0 / 24.0) - bend(b, 1.0 / uDistance);
    float x = pathX(asin(b / MAX_B));
    float lz = -b * cross(uView, tangent).z;
    if (b < 8.0) {
      colour = over(crossing(x, b, phi + HALF_TURN, advance, tangent, lz), colour);
    }
    return over(crossing(x, b, phi, advance, tangent, lz), colour);
  }

  void main() {
    vec3 ray = normalize(vOffset / uDistance - uView);
    vec3 closest = vOffset - dot(vOffset, ray) * ray;
    float r = length(closest);
    vec4 sky = vec4(0.0);
    if (uWind > 0.0 && r < uWindRadius) {
      vec3 p = closest / uWindRadius;
      float lod = max(0.0, log2(24.0 * uPixel / uWindRadius));
      vec3 light = lobe(p, ray, 1.0, lod) + lobe(p, ray, -1.0, lod);
      sky.rgb = uWind * light * (1.0 - smoothstep(0.64, 1.0, length(p)));
    }
    vec4 front = vec4(0.0), back = vec4(0.0);
    if (uDust > 0.0 && r < uCloudRadius) {
      dust(closest / uCloudRadius, ray, front, back);
    }
    sky = over(back, sky);
    if (uDisc > 0.0 && r < 38.0) {
      float b = r * inversesqrt(1.0 - 1.0 / uDistance);
      vec4 gas = accretion(vOffset, b);
      float scatter = 0.17 * exp(-0.126 * r) * (1.0 - smoothstep(21.0, 38.0, r));
      sky.rgb += scatter * uTint * uDisc;
      sky = over(gas * uDisc, sky);
    }
    // The unresolved optical footprint must fade before the shadow is clear.
    if (uPoint > 0.0) {
      float rho = r / uWidth;
      float core = exp(-rho * rho) + 0.31 * exp(-0.45 * rho);
      float wing = 0.069 * exp(-0.19 * rho) * (1.0 - smoothstep(12.0, 22.0, rho));
      sky.rgb += uPoint * uGain * (uTint * core * 1.85 + vec3(0.43, 0.61, 1.0) * wing);
    }
    vec4 colour = over(front, sky);
    float peak = max(max(colour.r, colour.g), colour.b);
    colour.rgb *= 1.0 / (1.0 + peak * 0.29);
    gl_FragColor = colour * uOpacity;
  }
`;

function sequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let x = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  };
}

function* grainMap() {
  const rand = sequence(0x6061);
  const bytes = new Uint8Array(128 * 128 * 2);
  for (let i = 0; i < bytes.length; i++) {
    if (i > 0 && i % 512 === 0) yield;
    bytes[i] = rand() * 256;
  }
  const map = new T.DataTexture(bytes, 128, 128, T.RGFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function ramp(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Link the one shared material while its CPU maps are being prepared.
// The engine owns the target and restores camera layers and GL state.
// A missing timer has no bearing on parallel shader compilation.
export function createNucleusRehearsal({ stage, scene, parallel, target, compile, draw }) {
  const renderer = stage?.renderer;
  if (!parallel || !renderer?.isWebGLRenderer || !renderer.compileAsync ||
      !scene || !target || !compile || !draw) return null;
  return async (mesh, ready, live) => {
    const properties = renderer.properties;
    const safe = () => live() && !stage.disposed && !stage.lost && !renderer.xr?.isPresenting &&
      !globalThis.document?.hidden && stage.renderer === renderer && renderer.properties === properties &&
      renderer.getRenderTarget() === null;
    // Keep shader creation off the selection handler. A direct arrival
    // can overtake this task without waiting for the GPU.
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!safe()) return false;
    const rt = target(stage);
    if (!rt?.isWebGLRenderTarget) return false;
    const job = compile(mesh, scene, rt);
    if (!job) return false;
    await Promise.all([job, ready]);
    if (!safe() || target(stage) !== rt) return false;
    // The existing one-pixel rehearsal restores the default framebuffer
    // exactly at the Stage's integer pixel ratio and unmodified viewport.
    if (renderer.getPixelRatio() !== 1 || renderer.getScissorTest()) return false;
    const view = renderer.getViewport(new T.Vector4());
    const box = renderer.getScissor(new T.Vector4());
    if (!view.equals(renderer.getCurrentViewport(new T.Vector4())) ||
        !view.equals(view.clone().floor()) || !box.equals(box.clone().floor())) return false;
    draw(mesh, [mesh], scene, rt);
    return true;
  };
}

export function createSurveyNucleus({ lean = false } = {}) {
  const root = new T.Group();
  root.name = 'Survey active nucleus';
  root.visible = false;
  const inverse = new T.Quaternion();
  const u = {
    uPaths: { value: null }, uGrain: { value: null },
    uView: { value: new T.Vector3() }, uTint: { value: new T.Vector3() },
    uPattern: { value: new T.Vector2() }
  };
  for (const key of ['Extent', 'Distance', 'Pixel', 'Opacity', 'Gain', 'Thermal',
    'Point', 'Disc', 'Width', 'Dust', 'Depth', 'Wind', 'Opening', 'CloudRadius', 'WindRadius']) {
    u['u' + key] = { value: 0 };
  }
  const material = new T.ShaderMaterial({
    name: 'Survey nucleus light and dust',
    vertexShader, fragmentShader, uniforms: u, defines: { DUST_SAMPLES: lean ? 6 : 10 },
    transparent: true, premultipliedAlpha: true, depthWrite: false
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  mesh.name = material.name;
  mesh.renderOrder = 3;
  // The vertex shader expands and turns the quad. Its original plane
  // bounds are much too small. Enclose all four expanded corners.
  mesh.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 0);
  root.add(mesh);
  let radius = 0, wind = 0, opacityDust = 0, disposed = false;

  // Contributions from the survey and the comparison scene can share
  // a calculation without sharing ownership of the textures.
  let source = null, grain = null, pending = null;

  function prepareGrain() {
    grain ??= grainMap();
    const step = grain.next();
    if (step.done) {
      u.uGrain.value = step.value;
      grain = null;
    }
  }

  async function warm() {
    source ??= reserveBlackHoleTransfer(lean);
    await source.prepare();
    if (disposed || u.uPaths.value) return;
    u.uPaths.value = source.createMaps().paths;
    while (!disposed && !u.uGrain.value) {
      await new Promise(resolve => setTimeout(resolve, 0));
      const end = performance.now() + 2;
      while (!disposed && !u.uGrain.value && performance.now() < end) prepareGrain();
    }
  }

  let probing = false, rehearsed = false, wanted = null;
  function prepare(rehearse, stillRequested) {
    if (disposed) return Promise.resolve();
    const ready = u.uGrain.value ? Promise.resolve() : (pending ??= warm());
    if (rehearse && !rehearsed) {
      wanted = stillRequested;
      if (!probing) {
        probing = true;
        const live = () => !disposed && !root.visible && (!wanted || wanted());
        // GPU preparation is optional. The same promise still represents
        // just the CPU data, even when two selections overlap.
        Promise.resolve().then(() => live() && rehearse(mesh, ready, live))
          .then(ok => { rehearsed = Boolean(ok); }, () => {})
          .finally(() => { probing = false; wanted = null; });
      }
    }
    return ready;
  }

  function clear() {
    root.visible = false;
    radius = 0;
    u.uOpacity.value = 0;
  }

  function resolve(record) {
    clear();
    const quasar = record?.nucleus === 'quasar';
    if (disposed || (!quasar && record?.nucleus !== 'active')) return false;
    if (!u.uPaths.value) {
      source ??= reserveBlackHoleTransfer(lean);
      u.uPaths.value = source.createMaps().paths;
    }
    while (!u.uGrain.value) prepareGrain();
    const rand = sequence(record.seed);
    const tilt = Math.acos(0.055 + 0.94 * rand());
    root.rotation.set(tilt, 0, rand() * 2 * Math.PI, 'ZXY');
    inverse.copy(root.quaternion).invert();
    radius = (quasar ? 3.05 + 0.95 * rand() : 2.64 + 0.86 * rand()) * 1e-6;
    root.scale.setScalar(radius);
    u.uPattern.value.set(rand(), rand());
    const hue = rand();
    u.uTint.value.set(0.68 + 0.32 * hue, 0.84 + 0.12 * hue, 1.0 - 0.10 * hue);
    u.uGain.value = (quasar ? 1.04 : 0.81) + 0.31 * rand();
    u.uThermal.value = (quasar ? 1.05 : 0.94) + 0.18 * rand();
    u.uCloudRadius.value = 296 + 218 * rand();
    u.uWindRadius.value = 2320 + 4020 * rand();
    u.uDepth.value = 0.28 + 0.39 * rand();
    u.uOpening.value = 0.42 + 0.43 * rand();
    opacityDust = (quasar ? 0.40 : 0.64) + 0.74 * rand();
    wind = rand() < 0.46 ? 0.24 + 0.44 * rand() : 0;
    return true;
  }

  // cameraPosition is in host coordinates before the nuclear rotation.
  // focalPixels is half the render height times projectionMatrix[5].
  function sample(cameraPosition, focalPixels, opacity = 1) {
    root.visible = false;
    if (!radius || !cameraPosition || !(opacity > 0) || !(focalPixels > 0)) return false;
    const eye = u.uView.value.copy(cameraPosition);
    const distance = eye.length();
    if (!(distance > 0) || !Number.isFinite(distance + focalPixels + opacity)) return false;
    const scale = Math.min(radius, distance / 24);
    const d = distance / scale, pixel = d / focalPixels;
    if (!(pixel > 0) || !Number.isFinite(pixel)) return false;
    root.scale.setScalar(scale);
    eye.multiplyScalar(1 / distance).applyQuaternion(inverse);
    u.uDistance.value = d;
    u.uOpacity.value = Math.min(1, opacity);
    u.uPixel.value = pixel;
    u.uWidth.value = pixel * (1.14 + 1.37 / Math.sqrt(1 + 0.015 * pixel));
    u.uPoint.value = ramp(0.62, 3.65, pixel);
    u.uDisc.value = 1 - ramp(1.7, 8.2, pixel);
    const dustR = u.uCloudRadius.value, windR = u.uWindRadius.value;
    u.uDust.value = opacityDust * ramp(1.9, 8, dustR / pixel) * ramp(0.14, 0.52, d / dustR);
    u.uWind.value = wind * ramp(2.5, 12, windR / pixel) * ramp(0.58, 1.5, d / windR);
    const extent = Math.max(u.uPoint.value > 0 ? 23 * u.uWidth.value : 0,
      u.uDisc.value > 0 ? 40 : 0, u.uDust.value > 0 ? dustR : 0, u.uWind.value > 0 ? windR : 0);
    // Expand the projected footprint for perspective as the camera enters.
    u.uExtent.value = Math.min(2.5 * d, extent / Math.sqrt(Math.max(0.01, 1 - (extent / d) ** 2)));
    mesh.geometry.boundingSphere.radius = Math.SQRT2 * u.uExtent.value;
    root.visible = true;
    return true;
  }

  function dispose() {
    if (disposed) return;
    clear();
    disposed = true;
    mesh.geometry.dispose();
    material.dispose();
    u.uPaths.value?.dispose();
    u.uGrain.value?.dispose();
    u.uPaths.value = u.uGrain.value = null;
    source?.release();
    source = grain = pending = wanted = null;
  }

  return { root, prepare, resolve, sample, clear, dispose,
    // Half the side of the drawn quad, in units of the host.
    get extent() { return root.visible ? u.uExtent.value * root.scale.x : 0; } };
}
