// The return journey runs for 31 seconds in real time. The only change
// of lens is a gentle tightening on approach to the Europe shot.
import * as T from 'three';
import { HOMEWARD_SECONDS as duration } from './solar-clock.js';
import { fitVerticalFov } from '/saltkit/engine/viewport.js';

const radians = Math.PI / 180;

export function makeHomeward({ sun: origin, earth: home, positions, frames, europeCut }) {
  // Position controls near the Sun are relative to the Mercury orbital
  // radius vector. All other offsets use the axes of the scene.
  const row = (p, yaw, pitch) => [p.x, p.y, p.z, yaw, pitch];
  const sun = (x, y, z, yaw, pitch) => row(
    new T.Vector3(x, y, z).applyQuaternion(frames.mercury).add(origin), yaw, pitch);
  const local = p => (x, y, z, yaw, pitch) => [p.x + x, p.y + y, p.z + z, yaw, pitch];
  const mercury = local(positions.mercury);
  const venus = local(positions.venus);
  const earth = local(home);
  // One uniform cubic B-spline control per second, starting at minus
  // one. Each row gives the eye offset and the unwrapped yaw and pitch
  // in degrees. The camera glances across each limb as it goes past.
  // The camera passes the Sun at 6.5 seconds, Mercury at 13.6,
  // Venus at 20.5 and Earth at 27. The flight uses the compressed
  // 3 December 2018 chart and a cinematic time scale.
  const path = [
    sun(34, 3, -5200, 214.06766, 5.83398),
    sun(34, 3, -1900, 213.51, 5.7),
    sun(34, 3, -610, 212.43, 5.47),
    sun(34, 3, -172, 206.76, 5.1),
    sun(33, 3, -80, 197, 4),
    sun(32, 3, -46, 189.5, 2.7),
    sun(31, 3, -32, 182.4, 1.9),
    sun(30, 3, -22, 174.1, 1.3),
    sun(29, 3, -12, 165.2, 0.6),
    sun(28, 2.7, -2, 158.5, 0.4),
    sun(26, 2.2, 9, 169.2, 2.1),
    sun(21, 1.3, 28, 187.2, 4),
    mercury(-7.2, -2.3, -23, 195.6, 5.1),
    mercury(-1.7, -1, -7.3, 196.3, 6.86),
    mercury(-0.15, -0.55, -3.35, 183.2, 9.3),
    mercury(0.53, -0.42, -2.14, 169.6, 9.6),
    mercury(1.52, -0.35, -1.8, 166.5, 5.7),
    mercury(3.54, -0.54, -1.12, 181.2, -4.1),
    mercury(5.25, -1.18, 7.5, 190.6, -7.8),
    venus(-1, 1.5, -15, 184.4, -5.7),
    venus(1, 0.6, -9, 175, -3.9),
    venus(1.95, 0.1, -6.8, 164, -0.75),
    venus(2.53, -0.25, -5.27, 156.8, 2.5),
    // Cross to the European side before the Earth resolves. The Moon
    // stays in the same frame and leaves the image through parallax.
    venus(-1.56, -0.44, -5.34, 151.5, 3.8),
    venus(-11.35, -4.4, -8.6, 155.1, 9.3),
    earth(3.8, -10.65, -37, 170.5, 15.9),
    earth(-2.85, -7.59, -21.5, 185, 20.8),
    earth(-2.37, -4.46, -12.1, 195, 22),
    earth(-1.88, -3, -8.3, 198.5, 21.5),
    earth(-1.71, -2.2, -6.3, 201.7, 21),
    earth(-1.66, -1.76, -5.1, 204, 19.5),
  ];

  // The next shot takes 7 per cent of its 26 seconds to reach the
  // second key. Recover position and velocity in this chart at the cut.
  function arrival(seconds) {
    const [, x, y, z, r, yaw, el, lens, roll] = europeCut(seconds / (26 * .07));
    const a = yaw * radians, b = el * radians, horizontal = r * Math.cos(b);
    return [x + horizontal * Math.sin(a), y + r * Math.sin(b), z + horizontal * Math.cos(a),
      360 + yaw, -el, lens, roll];
  }
  const end = arrival(0), h = .0001, ahead = arrival(h), before = arrival(-h);
  const slope = ahead.map((n, i) => (n - before[i]) / (2 * h));
  // Three collinear controls give the exact endpoint and its tangent.
  for (let k = -1; k <= 1; k++) path.push(end.slice(0, 5).map((n, i) => n + k * slope[i]));

  // The lens closes over the final 8.5 seconds, reaching the speed of
  // the next shot at the cut. For a tablet that reaches the viewport
  // limit partway through this range, start easing at that limit so
  // the first visible change of focal length also has zero speed.
  const easing = 8.5;
  let previousAspect, secondsToClose;
  function lensTime(aspect) {
    // Telemetry samples the track at its default landscape aspect.
    if (aspect >= 1) return easing;
    if (aspect === previousAspect) return secondsToClose;
    previousAspect = aspect;
    secondsToClose = easing;
    const narrow = end[5];
    let low = narrow, high = narrow - slope[5] * easing / 2;
    if (fitVerticalFov(high, aspect) < 86 || fitVerticalFov(low, aspect) >= 86) return easing;
    for (let i = 0; i < 24; i++) {
      const field = (low + high) / 2;
      if (fitVerticalFov(field, aspect) < 86) low = field;
      else high = field;
    }
    secondsToClose = 2 * (narrow - high) / slope[5];
    return secondsToClose;
  }

  // The spline already has continuous velocity and acceleration.
  // Sampling needs no time filter or history when the viewer seeks.
  function sample(u, out, _step = 0, aspect = 16 / 9) {
    const seconds = duration * Math.min(1, Math.max(0, u));
    const k = Math.min(duration - 1, Math.floor(seconds));
    const t = seconds - k, s = 1 - t;
    const a = s * s * s, b = 4 - 6 * t * t + 3 * t * t * t;
    const c = 4 - 6 * s * s + 3 * s * s * s, d = t * t * t;
    for (let j = 0; j < 5; j++) {
      const n = (a * path[k][j] + b * path[k + 1][j]
        + c * path[k + 2][j] + d * path[k + 3][j]) / 6;
      out[j < 3 ? j : j + 1] = j < 3 ? n : n * radians;
    }
    out[3] = 0;
    const close = lensTime(aspect);
    const zoom = Math.max(0, 1 + (seconds - duration) / close);
    out[6] = end[5] + slope[5] * close * (zoom * zoom - 1) / 2;
    const roll = Math.max(0, 1 + (seconds - duration) / 4);
    out[7] = end[6] + slope[6] * (seconds - duration) * roll * roll;
    return out;
  }

  return { sample };
}
