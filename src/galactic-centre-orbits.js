// Measured orbits of 25 stars around Sagittarius A*. See BLACK-HOLES.md for sources and limits.
// Positions are Keplerian. East, north and away from the Sun follow the sky as seen from Earth.

import * as T from 'three';
import { thermalTint } from './thermal-colour.js';

const DEG = Math.PI / 180, TAU = 2 * Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// GRAVITY Collaboration 2024, arXiv:2409.12261, table of the best fit with S2, S29, S38 and S55.
export const CENTRE_MASS = 4.2996e6; // solar masses
export const CENTRE_DISTANCE = 8275.9; // parsecs. One arcsecond spans as many astronomical units.
export const HORIZON_AU = 2 * 1.32712440018e20 / 299792458 ** 2 / 1.495978707e11 * CENTRE_MASS;
const CIRCULAR = 29.7847; // speed in km/s at one astronomical unit from one solar mass

// Name, semi-major axis in milliarcseconds, eccentricity, inclination, ascending node and argument of
// pericentre in degrees, time of pericentre in years, infrared K magnitude, source.
const PRECISE = [
  ['S2', 125.02, 0.88444, 134.67, 228.21, 66.279, 2018.3789, 14.16, 'g24'],
  ['S29', 390.25, 0.9688, 144.24, 4.9259, 203.68, 2021.4102, null, 'g24'],
  ['S38', 142.49, 0.81807, 168.69, 122.43, 40.065, 2022.6843, null, 'g24'],
  ['S55', 104.24, 0.7298, 159.59, 319.43, 327.77, 2009.4738, null, 'g24'],
  ['S301', 83.0, 0.9832, 124.09, 73.8, 293.4, 2023.126, 19.3, 's301']
];

// The same columns with the period in years in place of the size. The published sizes are rounded to
// 0.01 arcseconds, so Kepler's third law supplies them. Von Fellenberg and colleagues 2022, arXiv:2205.07595.
const YOUNG = [
  ['S1', 174.78, 0.57, 119.19, 342.32, 122.98, 2001.79, null],
  ['S4', 75.26, 0.4, 80.3, 258.8, 293.66, 1959.39, 14.58],
  ['S5', 140.03, 0.72, 115.96, 128.58, 271.99, 1954.49, 15.37],
  ['S6', 190.3, 0.85, 87.5, 84.46, 117.36, 2111.16, null],
  ['S8', 92.08, 0.81, 74.19, 315.15, 347.42, 1983.95, null],
  ['S9', 50.93, 0.64, 82.63, 156.18, 153.22, 1977.35, 15.15],
  ['S12', 59.06, 0.89, 33.59, 231.09, 316.94, 1995.58, 15.48],
  ['S13', 49.51, 0.43, 22.96, 74.05, 245.86, 2004.89, null],
  ['S14', 60.76, 0.99, 105.27, 222.92, 330.5, 2000.32, 15.63],
  ['S18', 54.12, 0.24, 107.18, 51.23, 3.5, 1989.75, null],
  ['S19', 165.66, 0.78, 71.76, 344.94, 158.67, 2005.64, null],
  ['S22', 398.26, 0.39, 107.7, 291.01, 84.69, 1991.82, null],
  ['S31', 104.92, 0.56, 109.57, 137.39, 311.38, 2018.16, 15.85],
  ['S33', 236.01, 0.54, 64.35, 99.28, 299.96, 1904.31, null],
  ['S42', 84.42, 0.75, 39.85, 319.29, 42.63, 2022.59, null],
  ['S60', 95.07, 0.7, 124.87, 168.31, 25.8, 2024.8, 16.76],
  ['S67', 453.13, 0.27, 135.66, 95.9, 208.75, 1685.57, 12.35],
  ['S71', 354.7, 0.9, 74.18, 34.84, 338.96, 1686.51, null],
  ['S83', 464.74, 0.17, 129.95, 97.04, 188.27, 2022.31, 13.73],
  ['S175', 81.76, 0.98, 87.83, 325.99, 68.14, 2009.51, null]
];

// P points from the black hole to the pericentre and Q along the motion there. Both are in astronomical
// units, scaled so that a position is P (cos E - e) + Q sin E for the eccentric anomaly E.
function orbit([name, size, e, inclination, node, argument, pericentre, magnitude, source = 'vf22'], young) {
  const a = young ? Math.cbrt(CENTRE_MASS * size * size) : size * CENTRE_DISTANCE / 1000;
  const period = young ? size : Math.sqrt(a ** 3 / CENTRE_MASS);
  const [i, O, w] = [inclination, node, argument].map(v => v * DEG);
  const ci = Math.cos(i), si = Math.sin(i), cO = Math.cos(O), sO = Math.sin(O), cw = Math.cos(w), sw = Math.sin(w);
  const b = a * Math.sqrt(1 - e * e);
  return {
    name, e, a, period, pericentre, magnitude, source,
    // East, north, away from the Sun.
    P: [a * (cw * sO + sw * cO * ci), a * (cw * cO - sw * sO * ci), a * sw * si],
    Q: [b * (cw * cO * ci - sw * sO), b * (-sw * cO - cw * sO * ci), b * cw * si]
  };
}

export const CENTRE_STARS = [...PRECISE.map(row => orbit(row)), ...YOUNG.map(row => orbit(row, true))];
// The two published solutions for S301 are mirror images along the line of sight. The second one is drawn
// as a dotted line and carries no star.
export const S301_MIRROR = orbit(['S301', 83.0, 0.9824, 122.84, 256.9, 115.1, 2023.125, 19.3, 's301']);

// Kepler's equation. The start value keeps Newton's method stable up to the eccentricity of S14, 0.99.
export function eccentricAnomaly(star, year) {
  const M = ((year - star.pericentre) / star.period % 1 + 1) % 1 * TAU;
  const m = M > Math.PI ? M - TAU : M;
  let E = m + star.e * Math.sign(m) * Math.min(0.85, Math.cbrt(6 * Math.abs(m)));
  for (let k = 0; k < 24; k++) {
    const d = (E - star.e * Math.sin(E) - m) / (1 - star.e * Math.cos(E));
    E -= clamp(d, -0.6, 0.6);
    if (Math.abs(d) < 1e-12) break;
  }
  return E;
}

/** Position in astronomical units, distance from the black hole and speed in km/s. */
export function orbitState(star, year, out = {}) {
  const E = eccentricAnomaly(star, year), c = Math.cos(E) - star.e, s = Math.sin(E);
  const { P, Q, a } = star;
  out.E = E;
  out.east = P[0] * c + Q[0] * s;
  out.north = P[1] * c + Q[1] * s;
  out.away = P[2] * c + Q[2] * s;
  out.distance = a * (1 - star.e * Math.cos(E));
  out.speed = CIRCULAR * Math.sqrt(CENTRE_MASS * (2 / out.distance - 1 / a));
  return out;
}

export const FIRST_YEAR = 1992, LAST_YEAR = 2060; // S2 has been followed since 1992.
export const OBSERVED_UNTIL = 2022.7; // The last position of S2 in GRAVITY 2024.
export const S2_PASSAGES = [-1, 0, 1, 2].map(k => CENTRE_STARS[0].pericentre + k * CENTRE_STARS[0].period);
const SEGMENTS = 640;
const PER_SECOND = 0.62; // years
const HOLD_SECONDS = 1.2;
// The clock starts while the view still settles, in the last second of the pullback. S2 then passes closest
// about three seconds after the visitor arrives.
const START_YEAR = 2015.9;

const LINE_VERTEX = /* glsl */ `
  attribute vec3 aP, aQ, aTint;
  attribute vec4 aOrbit; // eccentricity, period in years, light, dots
  attribute float aNow;
  uniform float uScale, uPixel, uDepth, uTrail;
  varying vec3 vLight;
  varying float vSide, vDots;
  void main() {
    float back = 6.28318530718 * position.x;
    float E = aNow - back, c = cos(E), s = sin(E), e = aOrbit.x;
    vec4 view = modelViewMatrix * vec4((aP * (c - e) + aQ * s) * uScale, 1.0);
    vec3 along = mat3(modelViewMatrix) * (aQ * c - aP * s);
    // A ribbon that faces the viewer. Its width is constant in pixels, wider close to the star.
    vec3 across = cross(along, view.xyz);
    across /= max(1e-9, length(across));
    // Light left by the star fades with the years since it passed.
    float age = aOrbit.y * (back - e * (sin(aNow) - s)) / 6.28318530718;
    float trail = exp(-age / uTrail);
    float near = clamp(uDepth / max(0.05, -view.z), 0.45, 1.7);
    float width = 1.15 + 1.9 * trail * near;
    view.xyz += across * position.y * width * uPixel * max(0.05, -view.z);
    vSide = position.y * width;
    // The dots stay in their place on the ellipse while the star moves.
    vDots = aOrbit.w * E / 6.28318530718;
    vLight = aTint * aOrbit.z * near * (0.085 + 1.5 * trail * trail) * smoothstep(0.0, 0.6, width - abs(position.y) * 0.2);
    gl_Position = projectionMatrix * view;
  }
`;
const LINE_FRAGMENT = /* glsl */ `
  uniform float uFade;
  varying vec3 vLight;
  varying float vSide, vDots;
  void main() {
    float line = exp2(-1.9 * vSide * vSide);
    if (abs(vDots) > 0.0) line *= smoothstep(0.30, 0.42, abs(fract(vDots) - 0.5));
    gl_FragColor = vec4(vLight * line * uFade, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
// A quad for each star. Points would be limited in size on some graphics chips and vanish at the edge of the picture.
const STAR_VERTEX = /* glsl */ `
  attribute vec3 aPlace, aTint;
  attribute vec2 aLight; // width of the glow in pixels, brightness
  uniform float uDepth, uRatio;
  uniform vec2 uWindow; // size of the picture in pixels
  varying vec3 vTint;
  varying vec2 vAt;
  varying float vLight, vSize;
  void main() {
    vec4 view = modelViewMatrix * vec4(aPlace, 1.0);
    float near = clamp(uDepth / max(0.05, -view.z), 0.55, 2.4);
    vSize = aLight.x * near * uRatio;
    vTint = aTint;
    vLight = aLight.y;
    vAt = position.xy;
    gl_Position = projectionMatrix * view;
    gl_Position.xy += vAt * vSize / uWindow * gl_Position.w;
  }
`;
const STAR_FRAGMENT = /* glsl */ `
  uniform float uFade, uRatio;
  varying vec3 vTint;
  varying vec2 vAt;
  varying float vLight, vSize;
  void main() {
    float d = dot(vAt, vAt);
    if (d > 1.0) discard;
    float px2 = 0.25 * d * vSize * vSize / (uRatio * uRatio);
    // An overexposed core and the wide glow of a camera, both without an edge. Brighter stars burn out wider.
    float reach = vLight * vLight;
    float core = 9.0 * exp2(-px2 / (1.6 + 6.5 * reach));
    float glow = 1.9 / (1.0 + px2 / (5.0 + 22.0 * reach)) * (1.0 - d) * (1.0 - d);
    vec3 light = mix(vTint, vec3(1.0), clamp(core * 0.4, 0.0, 0.96)) * core + vTint * glow;
    gl_FragColor = vec4(light * vLight * uFade, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function additive(track, name, vertexShader, fragmentShader, uniforms) {
  return track(new T.ShaderMaterial({
    name, vertexShader, fragmentShader, uniforms,
    transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide
  }));
}

/**
 * Orbits, stars and a clock. One scene unit is `unit` astronomical units at rest. The view looks along the
 * line of sight from Earth: north is up and east is on the left.
 */
export function buildCentreOrbits(track, { unit = 1250 } = {}) {
  const group = new T.Group();
  group.name = 'Measured orbits around Sagittarius A*';
  group.visible = false;
  const drawn = [...CENTRE_STARS, S301_MIRROR];
  const stars = CENTRE_STARS.length;
  const toView = (v, out, k) => { out[k] = -v[0]; out[k + 1] = v[1]; out[k + 2] = -v[2]; };

  // The young stars near the centre are of spectral type B. S301 matches a star of type F. No type is given
  // in these sources for S38 and S55, so both stay white.
  const hot = thermalTint(22000), warm = thermalTint(6900), plain = [0.84, 0.91, 1];
  const tintOf = star => star.source === 's301' ? warm : star.name === 'S38' || star.name === 'S55' ? plain : hot;

  const strip = track(new T.InstancedBufferGeometry());
  const corners = new Float32Array((SEGMENTS + 1) * 6), index = [];
  for (let k = 0; k <= SEGMENTS; k++) {
    // Samples are closer together just behind the star, where the light changes quickly.
    const u = k / SEGMENTS, s = u * (0.35 + 0.65 * u);
    corners.set([s, 1, 0, s, -1, 0], k * 6);
    if (k < SEGMENTS) index.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 2, 2 * k + 1, 2 * k + 3);
  }
  strip.setAttribute('position', new T.BufferAttribute(corners, 3));
  strip.setIndex(index);
  strip.instanceCount = drawn.length;
  const n = drawn.length;
  const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), tint = new Float32Array(n * 3);
  const shape = new Float32Array(n * 4), now = new Float32Array(n);
  drawn.forEach((star, k) => {
    toView(star.P, P, 3 * k);
    toView(star.Q, Q, 3 * k);
    tint.set(tintOf(star), 3 * k);
    const hero = star.name === 'S2' ? 3.4 : star.source === 'vf22' ? 0.66 : 0.85;
    shape.set([star.e, star.period, k < stars ? hero : 0.7, k < stars ? 0 : 44], 4 * k);
  });
  const instanced = (name, data, size) => {
    const attribute = new T.InstancedBufferAttribute(data, size);
    strip.setAttribute(name, attribute);
    return attribute;
  };
  instanced('aP', P, 3);
  instanced('aQ', Q, 3);
  instanced('aTint', tint, 3);
  instanced('aOrbit', shape, 4);
  const nowAttribute = instanced('aNow', now, 1).setUsage(T.DynamicDrawUsage);

  const shared = { uFade: { value: 1 }, uDepth: { value: 5 }, uRatio: { value: 1 } };
  const lineMaterial = additive(track, 'Measured stellar orbits', LINE_VERTEX, LINE_FRAGMENT, {
    ...shared, uScale: { value: 1 / unit }, uPixel: { value: 0.001 }, uTrail: { value: 2.4 }
  });
  const lines = new T.Mesh(strip, lineMaterial);
  lines.frustumCulled = false;
  lines.renderOrder = 4;
  group.add(lines);

  const points = track(new T.InstancedBufferGeometry());
  points.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  points.setIndex([0, 1, 2, 0, 2, 3]);
  points.instanceCount = stars + 1;
  const places = new Float32Array((stars + 1) * 3), tints = new Float32Array((stars + 1) * 3);
  const lights = new Float32Array((stars + 1) * 2);
  CENTRE_STARS.forEach((star, k) => {
    tints.set(tintOf(star), 3 * k);
    // The glow grows slowly with infrared brightness. Stars without a magnitude in these sources share one size.
    const m = star.magnitude ?? 16;
    lights.set([clamp(190 * 10 ** (-0.09 * (m - 14)), 60, 260), clamp(10 ** (-0.09 * (m - 14)), 0.36, 1.3)], 2 * k);
  });
  // The last quad marks the black hole. Its faint infrared light comes from hot gas.
  tints.set([1, 0.62, 0.34], 3 * stars);
  lights.set([44, 0.34], 2 * stars);
  const placeAttribute = new T.InstancedBufferAttribute(places, 3).setUsage(T.DynamicDrawUsage);
  points.setAttribute('aPlace', placeAttribute);
  points.setAttribute('aTint', new T.InstancedBufferAttribute(tints, 3));
  points.setAttribute('aLight', new T.InstancedBufferAttribute(lights, 2));
  const starMaterial = additive(track, 'Stars around Sagittarius A*', STAR_VERTEX, STAR_FRAGMENT, { ...shared, uWindow: { value: new T.Vector2(1280, 720) } });
  const sprites = new T.Mesh(points, starMaterial);
  sprites.name = 'Stars around Sagittarius A*';
  sprites.frustumCulled = false;
  sprites.renderOrder = 5;
  group.add(sprites);

  const states = CENTRE_STARS.map(() => ({})), widest = Math.max(...drawn.map(({ a, e }) => a * (1 + e)));
  // Places of the far stars through the years of the clock. The near ones never reach the edge of the view.
  const wide = [];
  for (const star of CENTRE_STARS) for (let y = FIRST_YEAR; y <= LAST_YEAR; y += 2) {
    const s = orbitState(star, y, states[0]);
    if (s.distance > 2500) wide.push(-s.east / unit, s.north / unit, -s.away / unit);
  }
  const reached = { width: 0, height: 0 };
  const spot = new T.Vector3();
  let year = START_YEAR, playing = true, lastTime = null;
  // A year set by hand stays for a moment. `light` dims the stars at both ends of the clock.
  let wait = 0, light = 1, placedYear = null, placedScale = null;

  function place() {
    const k = lineMaterial.uniforms.uScale.value;
    if (year === placedYear && k === placedScale) return;
    placedYear = year;
    placedScale = k;
    drawn.forEach((star, i) => {
      if (i >= stars) { now[i] = eccentricAnomaly(star, year); return; }
      const s = orbitState(star, year, states[i]);
      now[i] = s.E;
      places[3 * i] = -s.east * k;
      places[3 * i + 1] = s.north * k;
      places[3 * i + 2] = -s.away * k;
    });
    nowAttribute.needsUpdate = placeAttribute.needsUpdate = true;
  }

  return {
    group,
    /** The ball that holds every orbit, in world space. */
    get ball() { return new T.Sphere(undefined, widest * lineMaterial.uniforms.uScale.value).applyMatrix4(group.matrixWorld); },
    get year() { return year; },
    get playing() { return playing; },
    setYear(value) {
      if (!Number.isFinite(value)) return;
      year = clamp(value, FIRST_YEAR, LAST_YEAR);
      wait = HOLD_SECONDS;
    },
    setPlaying(value) { playing = !!value; return playing; },
    /** Half the width and height that all stars fill between the first and the last year, seen from `distance` with
     *  the camera at these angles. Both are tangents of the angle from the middle of the picture. */
    reach(azimuth, elevation, distance) {
      const ca = Math.cos(azimuth), sa = Math.sin(azimuth), ce = Math.cos(elevation), se = Math.sin(elevation);
      reached.width = reached.height = 0;
      for (let i = 0; i < wide.length; i += 3) {
        const x = wide[i], y = wide[i + 1], z = wide[i + 2], out = sa * x + ca * z;
        const near = 1 / Math.max(0.1, distance - ce * out - se * y);
        reached.width = Math.max(reached.width, Math.abs(ca * x - sa * z) * near);
        reached.height = Math.max(reached.height, Math.abs(ce * y - se * out) * near);
      }
      return reached;
    },
    /** The same for the whole orbits, also where no star is during these years. A tangent t touches the outline of an
     *  ellipse where a t² - 2 b t = c. Every orbit has to lie in front of the camera. */
    reachOrbits(azimuth, elevation, distance) {
      const ca = Math.cos(azimuth), sa = Math.sin(azimuth), ce = Math.cos(elevation), se = Math.sin(elevation);
      reached.width = reached.height = 0;
      for (let k = 0; k < n; k++) {
        const e = drawn[k].e, i = 3 * k;
        const px = P[i] / unit, py = P[i + 1] / unit, pz = P[i + 2] / unit, qx = Q[i] / unit, qy = Q[i + 1] / unit, qz = Q[i + 2] / unit;
        const pOut = sa * px + ca * pz, qOut = sa * qx + ca * qz, p = ce * pOut + se * py, q = ce * qOut + se * qy;
        const deep = distance + e * p, a = Math.max(1e-6, deep * deep - p * p - q * q);
        const touch = (u, v) => {
          const b = Math.abs(u * p + v * q - e * u * deep);
          return (b + Math.sqrt(b * b + a * (u * u * (1 - e * e) + v * v))) / a;
        };
        reached.width = Math.max(reached.width, touch(ca * px - sa * pz, ca * qx - sa * qz));
        reached.height = Math.max(reached.height, touch(ce * py - se * pOut, ce * qy - se * qOut));
      }
      return reached;
    },
    reset() { year = START_YEAR; playing = true; lastTime = null; wait = 0; light = 1; },
    /** `run` is false while the clock waits. `magnify` enlarges the orbits during a dive, `fade` dims them and
     *  `centre` dims the point of the black hole. `field` is the tangent of half the height of the view and
     *  `shrunk` the scale of the picture in its window. */
    update(time, { run = true, fade = 1, centre = 1, magnify = 1, field = Math.tan(19 * DEG), width = 1280, height = 720, depth = 5, ratio = 1, shrunk = 1 } = {}) {
      const step = lastTime === null ? 0 : clamp(time - lastTime, 0, 0.1);
      lastTime = time;
      const moves = playing && run && wait <= 0;
      if (moves) year = Math.min(LAST_YEAR, year + step * PER_SECOND);
      wait = Math.max(0, wait - step);
      // The last year dims before the clock starts again, so no star jumps in view.
      const ends = moves ? Math.min(1, (LAST_YEAR - year) / 0.6) : 1;
      light += clamp(ends - light, -2 * step, 2 * step);
      if (moves && year === LAST_YEAR && light < 0.02) year = FIRST_YEAR;
      group.visible = fade > 0.002;
      if (!group.visible) return;
      shared.uFade.value = fade * light;
      const own = Math.fround(0.34 * centre); // as the buffer stores it
      if (lights[2 * stars + 1] !== own) {
        lights[2 * stars + 1] = own;
        points.attributes.aLight.needsUpdate = true;
      }
      shared.uDepth.value = depth;
      shared.uRatio.value = ratio;
      starMaterial.uniforms.uWindow.value.set(Math.max(1, width), Math.max(1, height));
      lineMaterial.uniforms.uScale.value = magnify / unit;
      lineMaterial.uniforms.uPixel.value = 2 * field / Math.max(1, height) * ratio / shrunk;
      place();
    },
    /** Speed and distance of S2 for the panel. */
    readout() {
      const { speed, distance } = orbitState(CENTRE_STARS[0], year, states[0]);
      return { year, playing, speed, distance };
    },
    labels(camera, width, height) {
      const out = [];
      if (!group.visible || shared.uFade.value < 0.5) return out;
      const add = (id, name, sub, x, y, z, kind) => {
        spot.set(x, y, z).project(camera);
        if (Math.abs(spot.x) > 0.96 || Math.abs(spot.y) > 0.92 || spot.z > 1) return;
        out.push({ id, name, sub, kind, x: (spot.x * 0.5 + 0.5) * width + 12, y: (0.5 - spot.y * 0.5) * height - 14, dist: 1 + spot.z });
      };
      add('sgr-centre', 'Sagittarius A*', 'black hole', 0, 0, 0, 'sun');
      for (let k = 0; k < PRECISE.length; k++) {
        add(`sgr-${CENTRE_STARS[k].name}`, CENTRE_STARS[k].name, '', places[3 * k], places[3 * k + 1], places[3 * k + 2], k ? 'moon' : 'planet');
      }
      return out;
    }
  };
}
