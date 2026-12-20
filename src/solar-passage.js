// Approximate J2000 ecliptic positions in AU at JD 2444258.0 TDB.
// JPL Table 1 at https://ssd.jpl.nasa.gov/planets/approx_pos.html
// Earth here denotes the Earth and Moon barycentre. The extra digits
// support repeatable calculations. See Solar-Passage.md for the limits.
import * as T from 'three';
import { HOMEWARD_SECONDS, OUTWARD_SECONDS } from './solar-clock.js';
import { ScaleTrack } from '/saltkit/engine/scale-track.js';
import { fitVerticalFov } from '/saltkit/engine/viewport.js';
import { clamp, smooth } from '/saltkit/engine/math.js';

const ecliptic = {
  mercury: [0.1852866066, -0.3991532401, -0.0496122982],
  venus: [0.6474868582, 0.3235621261, -0.0329804155],
  earth: [-0.4747858170, 0.8617718375, 0.0000386193],
  mars: [-1.2700725970, 1.0665681199, 0.0536065455],
  jupiter: [-4.7860437797, 2.4655123828, 0.0970374065],
  saturn: [-9.3192160051, 1.2990333170, 0.3476814742],
  uranus: [-11.4154158418, -14.8429496410, 0.0929019132],
  neptune: [-4.8747998779, -29.8748134794, 0.7274775479]
};

const radians = Math.PI / 180;
const altitude = v => Math.atan2(v.y, Math.hypot(v.x, v.z));
const azimuth = v => Math.atan2(v.x, v.z);
const frame = (yaw, elevation) =>
  new T.Quaternion().setFromEuler(new T.Euler(-elevation, yaw, 0, 'YXZ'));
const radialFrame = v => frame(azimuth(v), altitude(v));

// The new Story route uses the observing era, 3 December 2018 at noon
// TDB. The original inward route retains its own configuration above.
const homeEpoch = {
  mercury: [-0.0711761889, 0.3030538325, 0.0312932524],
  venus: [-0.0476880185, 0.7177610902, 0.0125986395],
  earth: [0.3208397678, 0.9320866583, -0.0000401004],
  mars: [1.2921117363, 0.5945711310, -0.0192469650],
  jupiter: [-2.3236881478, -4.8283904358, 0.0720621716],
  saturn: [1.8129160531, -9.8783226029, 0.0996465766],
  uranus: [17.0724057941, 10.1604827253, -0.1835246390],
  neptune: [28.9604870803, -7.5673733361, -0.5115471330]
};

// The galactic scene uses (-Xg, Zg, Yg). The planet chart uses (Ye, Ze, Xe).
// Convert its sky with the same alignment used for the dated planet vectors.
// ICRS/galactic rotation from ESA Gaia. Mean J2000 obliquity from JPL.
export function galacticToChart(alignment) {
  const basis = new T.Matrix4().set(
     .054875560416, -.867666149019,  .494109427876, 0,
     .873437090235, -.198076373431, -.444829629960, 0,
     .483835015549,  .455983776175,  .746982244497, 0,
    0, 0, 0, 1
  );
  const obliquity = new T.Matrix4().makeRotationX(-23.43928 * Math.PI / 180);
  const rotateAxes = new T.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  const frame = new T.Quaternion().setFromRotationMatrix(rotateAxes.multiply(obliquity).multiply(basis));
  return frame.premultiply(alignment).normalize();
}
export function makeSolarMap({sun, earth, auToRadius, radiusToAu}) {
  const map = chart(sun, earth, auToRadius, homeEpoch);
  if (!radiusToAu) return map;
  return { ...map, ...measurements(sun, earth, map.scale, radiusToAu, homeEpoch) };
}

function chart(sun, earth, auToRadius, source = ecliptic) {
  // A cyclic axis permutation gives Three's vertical Y. One rigid
  // rotation and one scale align the dated map with the Earth cut.
  const positions = {}, frames = {};
  for (const [name, [x, y, z]] of Object.entries(source)) {
    positions[name] = new T.Vector3(y, z, x);
  }
  const anchor = earth.clone().sub(sun);
  const alignment = radialFrame(anchor).multiply(radialFrame(positions.earth).invert());
  const scale = anchor.length() / auToRadius(positions.earth.length());
  for (const [name, v] of Object.entries(positions)) {
    v.applyQuaternion(alignment).setLength(scale * auToRadius(v.length()));
    frames[name] = radialFrame(v);
    v.add(sun);
  }
  positions.earth.copy(earth);

  // The representative strip of asteroids has no ephemeris. Aim the
  // clear central corridor just to one side of the Mars approach.
  const mars = positions.mars.clone().sub(sun);
  frames.belt = frame(azimuth(mars) + .035, altitude(mars));
  return { positions, frames, scale, alignment };
}

export function makeSolarPassage({ sun, earth, auToRadius, radiusToAu, europeCut }) {
  const { positions, frames, scale } = chart(sun, earth, auToRadius);
  // Interpolate radius and unwrapped longitude so that a wide arc
  // between Uranus and Saturn continues inward throughout the crossing.
  function row(u, eye) {
    const { x, y, z } = eye.sub(sun);
    return [u, Math.hypot(x, z), y, Math.atan2(x, z)];
  }
  function pass(u, planet, x, y, z) {
    const offset = new T.Vector3(x, y, z).applyQuaternion(frames[planet]);
    return row(u, offset.add(positions[planet]));
  }
  function transfer(u, a, b) {
    return [u, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, (a[3] + b[3]) / 2];
  }
  function belt(u, x, y, z) {
    const eye = new T.Vector3(x, y, z).sub(sun).applyQuaternion(frames.belt).add(sun);
    return row(u, eye);
  }
  // The next shot takes 7 per cent of its 26 seconds to reach its
  // second key. Extrapolate that tangent across the final approach.
  const approach = u => europeCut((u - 1) * 16 / (26 * .07));
  function handover(u) {
    const [, x, y, z, distance, yaw, elevation] = approach(u);
    const radius = Math.cos(elevation * radians) * distance;
    return row(u, new T.Vector3(x + Math.sin(yaw * radians) * radius,
      y + Math.sin(elevation * radians) * distance, z + Math.cos(yaw * radians) * radius));
  }

  const leaveNeptune = pass(.377, 'neptune', 21.5, .6, -34);
  const reachUranus = pass(.396, 'uranus', 48, 2.1, 21);
  const leaveUranus = pass(.457, 'uranus', 24, .6, -36);
  const reachSaturn = pass(.478, 'saturn', 138, -84, 18);
  const leaveSaturn = pass(.539, 'saturn', 61, -47, -71);
  const reachJupiter = pass(.557, 'jupiter', 88, -7, 65);
  const leaveJupiter = pass(.611, 'jupiter', 52, -1.5, -46);
  const reachBelt = belt(.621, -.1, 1.03, 179);
  const leaveMars = pass(.764, 'mars', 2.95, .35, -4.95);
  const reachEarth = pass(.786, 'earth', 22, 1, 5);

  const route = new ScaleTrack([
    pass(0, 'neptune', 64, 3.2, 94),
    pass(.065, 'neptune', 60, 2.7, 45),
    pass(.170, 'neptune', 54, 2.1, 17),
    pass(.245, 'neptune', 46, 1.7, 5),
    pass(.300, 'neptune', 38, 1.8, -3.5),
    pass(.340, 'neptune', 29, 1.1, -8.8),
    pass(.351, 'neptune', 26, .95, -10.2),
    pass(.364, 'neptune', 23.5, .8, -18),
    leaveNeptune,
    transfer(.384, leaveNeptune, reachUranus),
    reachUranus,
    pass(.411, 'uranus', 37, 1.5, .2),
    pass(.422, 'uranus', 32, 1.2, -8),
    pass(.433, 'uranus', 28, .9, -9.5),
    pass(.445, 'uranus', 25.5, .7, -18.5),
    leaveUranus,
    transfer(.464, leaveUranus, reachSaturn),
    reachSaturn,
    pass(.495, 'saturn', 98, -62, -5),
    pass(.505, 'saturn', 86, -54, -24),
    pass(.517, 'saturn', 76, -50, -29),
    pass(.53, 'saturn', 68, -48, -44),
    leaveSaturn,
    transfer(.547, leaveSaturn, reachJupiter),
    reachJupiter,
    pass(.572, 'jupiter', 76, -5, 4),
    pass(.582, 'jupiter', 70, -3, -8.7),
    pass(.592, 'jupiter', 64.5, -2, -9.95),
    pass(.601, 'jupiter', 59, -1.7, -21.4),
    leaveJupiter,
    reachBelt,
    belt(.631, .08, .96, 145),
    belt(.652, -.025, .84, 106),
    belt(.677, -.13, .70, 67),
    belt(.687, -.15, .75, 55),
    pass(.701, 'mars', 7.6, .94, 7),
    pass(.714, 'mars', 6.2, .78, 2),
    pass(.728, 'mars', 4.55, .49, -.94),
    pass(.739, 'mars', 3.85, .42, -1.18),
    pass(.751, 'mars', 3.4, .4, -2.4),
    leaveMars,
    pass(.776, 'earth', 60, 4, 16),
    reachEarth,
    pass(.799, 'earth', 16.2, .79, 1),
    pass(.825, 'earth', 11.1, -.1, -5.7),
    pass(.875, 'earth', 6.3, -1.3, -8.1),
    pass(.940, 'earth', -.1, -1.67, -5.5),
    handover(.976),
    handover(.9999),
    handover(1)
  ]);

  // Yaw and pitch in degrees, with equally spaced control points in u.
  // A uniform cubic B-spline keeps angular velocity and acceleration
  // continuous. The camera can stay with a planet briefly as it passes
  // without following the sharp turn of its apparent position at exit.
  // The controls include time for the spoken names and the quiet gaps.
  const look = [
    [182.207, -2.869], [185.233, -2.851], [188.287, -2.832], [191.397, -2.811],
    [194.597, -2.788], [197.897, -2.760], [201.321, -2.726], [204.711, -2.687],
    [208.093, -2.645], [211.504, -2.601], [215.008, -2.555], [218.692, -2.509],
    [222.674, -2.463], [227.128, -2.417], [232.378, -2.364], [238.385, -2.297],
    [245.082, -2.194], [251.737, -2.028], [256.094, -1.794], [249.474, -1.488],
    [224.250, -1.521], [208.414, -2.281], [216.329, -2.878], [221.387, -2.128],
    [196.525, 3.240], [168.235, 15.677], [158.513, 28.878], [163.760, 33.875],
    [143.426, 27.094], [118.835, 14.244], [132.523, 4.556], [138.472, 1.498],
    [101.264, -2.912], [66.051, -6.785], [30.325, -12.552], [30.787, -11.361],
    [64.025, -6.703], [95.139, -7.116], [126.629, -5.999], [128.993, -4.440],
    [103.873, -3.336], [92.416, -3.027], [101.805, -2.153], [120.208, 0.126],
    [131.744, 3.055], [140.155, 5.777], [149.166, 8.467], [160.091, 11.317],
    [172.707, 14.194], [186.324, 16.852], [195.799, 18.449]
  ];
  const spans = look.length;
  const cut = approach(1), h = .0001, before = approach(1 - h);
  const slope = i => (cut[i] - before[i]) / h;
  // Match the exact outgoing direction and its first derivative.
  for (let k = -1; k <= 1; k++) {
    look.push([360 + cut[5] + k * slope(5) / spans, -cut[6] - k * slope(6) / spans]);
  }
  const lensSlope = slope(7), rollSlope = slope(8);

  // The engine fits the vertical field after this sample. On tablets
  // the wide end can hit its limit of 86 degrees. Start at the limit
  // with zero speed so the change of focal length begins smoothly.
  let lastAspect = 0, wide = 52;
  function openingField(aspect) {
    if (aspect >= 1) return 52;
    if (aspect === lastAspect) return wide;
    lastAspect = aspect;
    wide = 52;
    if (fitVerticalFov(wide, aspect) < 86 || fitVerticalFov(cut[7], aspect) >= 86) return wide;
    let low = cut[7];
    for (let i = 0; i < 24; i++) {
      const mid = (low + wide) / 2;
      if (fitVerticalFov(mid, aspect) < 86) low = mid;
      else wide = mid;
    }
    return wide;
  }

  function sample(u, out, step = 0, aspect = 16 / 9) {
    route.sample(u, out, step * .5);
    const radius = out[0], theta = out[2];
    out[0] = sun.x + Math.sin(theta) * radius;
    // Pass above the largest nearby rocks, keeping the belt in view.
    out[1] += sun.y + 8 * smooth(.595, .621, u) * (1 - smooth(.677, .705, u));
    out[2] = sun.z + Math.cos(theta) * radius;
    out[3] = 0;
    const k = Math.min(spans - 1, Math.floor(u * spans));
    const t = u * spans - k, s = 1 - t;
    const a = s * s * s, b = 4 - 6 * t * t + 3 * t * t * t;
    const c = 4 - 6 * s * s + 3 * s * s * s, d = t * t * t;
    for (let i = 0; i < 2; i++) {
      out[4 + i] = (a * look[k][i] + b * look[k + 1][i]
        + c * look[k + 2][i] + d * look[k + 3][i]) * radians / 6;
    }
    const field = openingField(aspect);
    const duration = Math.min(.28, 2 * (field - cut[7]) / -lensSlope);
    const zoom = clamp(1 - (1 - u) / duration, 0, 1);
    out[6] = field + (cut[7] - field) * zoom * zoom * (3 - 2 * zoom)
      + lensSlope * duration * zoom * zoom * (zoom - 1);
    const roll = clamp((u - .88) / .12, 0, 1);
    out[7] = cut[8] + rollSlope * (u - 1) * roll * roll;
    return out;
  }

  return { size: 8, sample, positions, frames, scale,
    ...measurements(sun, earth, scale, radiusToAu, ecliptic) };
}

function measurements(sun, earth, scale, radiusToAu, epoch) {
  // Convert the two endpoints independently. A lateral step and a
  // radial step of equal length represent different distances here.
  const a = new T.Vector3(), b = new T.Vector3();
  const earthAu = earth.clone().sub(sun).setLength(Math.hypot(...epoch.earth));
  function toAu(v) {
    v.sub(sun);
    return v.setLength(radiusToAu(v.length() / scale));
  }
  function segmentAu(first, last) {
    return toAu(a.fromArray(first)).distanceTo(toAu(b.fromArray(last)));
  }
  function earthDistanceAu(eye) {
    return toAu(a.copy(eye)).distanceTo(earthAu);
  }
  return { segmentAu, earthDistanceAu };
}

// Preserve each local system's orientation to sunlight. Only the planet
// roots move. Moons, rings and their shadow transforms travel together.
export function bindSolarPassage(route, sun, planets, belt) {
  const anchors = { earth: { inverse: new T.Quaternion(), shift: new T.Vector3() } };
  const bodies = [];
  function bind(key, root, position, turn) {
    const inverse = turn.clone().invert();
    const shift = root.position.clone().sub(sun)
      .sub(position.clone().sub(sun).applyQuaternion(inverse));
    anchors[key] = { inverse, shift };
    bodies.push({ root, position, pose: turn.clone().multiply(root.quaternion),
      home: root.position.clone(), original: root.quaternion.clone() });
  }
  for (const [key, p] of Object.entries(route.positions)) {
    if (key === 'earth') continue;
    const root = planets[key].root;
    const explore = radialFrame(root.position.clone().sub(sun));
    bind(key, root, p, route.frames[key].clone().multiply(explore.invert()));
  }
  const tilt = route.frames.belt;
  const centre = route.beltOrigin ?? belt.position.clone().sub(sun).applyQuaternion(tilt).add(sun);
  bind('belt', belt, centre, tilt);

  let inFilm = false;
  function setFilm(film) {
    if (film === inFilm) return;
    inFilm = film;
    for (const body of bodies) {
      body.root.position.copy(film ? body.position : body.home);
      body.root.quaternion.copy(film ? body.pose : body.original);
      body.root.updateMatrixWorld(true);
    }
  }

  // At a switch to Explore, keep the current subject at the same
  // angular size and bearing. Blend the two frames between encounters.
  const joins = [
    [.371, .386, 'uranus'], [.453, .460, 'saturn'], [.538, .541, 'jupiter'],
    [.608, .618, 'belt'], [.681, .688, 'mars'], [.759, .767, 'earth']
  ];
  // The straight montage and the dated arrival share an Earth anchor.
  // Transfer with the local frame of the world currently in view.
  const inbound = [[8.9, 9.1, 'mercury'], [16.4, 17.6, 'venus'], [23.1, 24.2, 'earth']];
  const outbound = [[.1, .8, 'mars'], [3.33, 3.9, 'belt'], [5.98, 6.66, 'jupiter'],
    [10.33, 11.12, 'saturn'], [15.55, 16.67, 'uranus'], [20.53, 21.75, 'neptune'],
    [28.45, 29.8, 'earth']];
  function enterExplore(camera, u, journey) {
    if (!inFilm) return;
    let a = journey ? anchors.earth : anchors.neptune, b = a, fraction = 0;
    const steps = journey === 'outward' ? outbound : journey === 'homeward' ? inbound : joins;
    if (journey) u *= journey === 'outward' ? OUTWARD_SECONDS : HOMEWARD_SECONDS;
    for (const [lo, hi, name] of steps) {
      b = anchors[name];
      fraction = smooth(lo, hi, u);
      if (u < hi) break;
      a = b;
    }
    const turn = a.inverse.clone().slerp(b.inverse, fraction);
    const shift = a.shift.clone().lerp(b.shift, fraction);
    camera.position.sub(sun).applyQuaternion(turn).add(sun).add(shift);
    camera.quaternion.premultiply(turn);
    setFilm(false);
    camera.updateMatrixWorld(true);
  }

  function position(body) {
    return inFilm && route.positions[body.id] || body.pos;
  }

  return { setFilm, enterExplore, position };
}
