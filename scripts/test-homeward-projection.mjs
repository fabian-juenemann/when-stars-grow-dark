// Run node --test scripts/test-homeward-projection.mjs without a browser.
// Check the actual camera, separation of the discs and visibility of the day side.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { smooth } from '../../salt-engine/engine/math.js';
import { SUN_POS, SUN_RADIUS, EARTH_DOT_POS, SOLAR_EUROPE_FRAME, MOON_DOT_OFFSET } from '../src/solar-light.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
const previousWindow = globalThis.window;
globalThis.window ??= {};
const { auToRadius, radiusToAu } = await import('../src/scene-solar.js');
const { makeSolarMap } = await import('../src/solar-passage.js');
const { makeHomeward } = await import('../src/homeward.js');
hooks.deregister();
if (previousWindow === undefined) delete globalThis.window;

const displays = [[393, 852], [844, 390], [320, 568], [768, 1024], [1280, 720]];
const vector = (...xyz) => new T.Vector3(...xyz);
const sun = SUN_POS, earth = EARTH_DOT_POS, earthRadius = 1.30;
const map = makeSolarMap({ sun, earth, auToRadius });
const { mercury, venus } = map.positions;
const moon = earth.clone().addScaledVector(MOON_DOT_OFFSET, earthRadius);

test('The 2018 inner planets retain their heliocentric angles and handedness', () => {
  // Independent Kepler solution by bisection. JPL Table 1 at JD 2458456.0 TDB.
  // https://ssd.jpl.nasa.gov/planets/approx_pos.html
  // Earth is the Earth and Moon barycentre. Tolerance measures numerical agreement.
  const distances = [.31286889088, .71945385910, .98576046627];
  const angles = [10.523364406, 22.816460770, 32.665079025];
  const rays = [mercury, venus, map.positions.earth].map(p => p.clone().sub(sun));
  for (const [i, ray] of rays.entries()) {
    const distance = radiusToAu(ray.length() / map.scale);
    const angle = T.MathUtils.radToDeg(ray.angleTo(rays[(i + 1) % rays.length]));
    assert.ok(Math.abs(distance - distances[i]) < 1e-8, 'Radius in au ' + distance);
    assert.ok(Math.abs(angle - angles[i]) < 1e-6, 'Angular separation ' + angle);
  }
  const [m, v, e] = rays.map(r => r.normalize());
  assert.ok(Math.abs(m.cross(v).dot(e) + .02945201456) < 1e-8);
});

// Reconstruct the camera from the opening keyframes of the Europe chapter.
function europeCut(t = 0) {
  const centre = vector(.18 + .18 * t, -.02 * t, 0);
  const c = new T.PerspectiveCamera();
  c.position.set(.22 + .16 * t, .16 - .1 * t, 3.15 - .89 * t);
  const distance = c.position.distanceTo(centre) * earthRadius;
  c.lookAt(centre);
  c.rotateZ(-.008 + .004 * t);
  const q = c.quaternion.premultiply(SOLAR_EUROPE_FRAME);
  const angles = new T.Euler().setFromQuaternion(q, 'YXZ');
  centre.multiplyScalar(earthRadius).applyQuaternion(SOLAR_EUROPE_FRAME).add(earth);
  return [1, ...centre, distance, T.MathUtils.radToDeg(angles.y),
    -T.MathUtils.radToDeg(angles.x), 42 - 3 * t, angles.z];
}

const route = makeHomeward({ sun, earth, ...map, auToRadius, radiusToAu, europeCut });
const row = new Float64Array(8), camera = new T.PerspectiveCamera();
function aim(seconds, aspect) {
  const u = seconds / 31;
  const step = .0045 * smooth(0, .02, u) * smooth(1, .98, u);
  const [x, y, z, , yaw, pitch, field, roll] = route.sample(u, row, step, aspect);
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, yaw, roll, 'YXZ');
  camera.fov = fitVerticalFov(field, aspect);
  camera.aspect = aspect;
  camera.near = T.MathUtils.clamp(camera.position.length() * .0005, .01, .45);
  camera.far = Math.max(4800, camera.position.length() + 2800);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

const bodies = [
  ['Sun', sun, SUN_RADIUS, 6.5],
  ['Mercury', mercury, .498, 13.6],
  ['Venus', venus, 1.235, 20.5],
  ['Earth', earth, earthRadius, 27],
  ['Moon', moon, .2724 * earthRadius]
].map(([name, p, radius, seconds]) => ({ name, p, radius, seconds }));

// Sample the projected ellipse. Each ray hits the sphere at its near surface.
// The horizon uses the direction to the centre of the Sun at that point.
function disc(body) {
  const { p, radius: r } = body;
  const local = p.clone().applyMatrix4(camera.matrixWorldInverse);
  const lamp = sun.clone().applyMatrix4(camera.matrixWorldInverse);
  const z = -local.z, d = z * z - r * r;
  assert.ok(z > r, body.name + ' lies behind the camera plane');
  const f = Math.tan(camera.fov * Math.PI / 360);
  const rx = r * Math.sqrt(local.x * local.x + d) / d;
  const ry = r * Math.sqrt(local.y * local.y + d) / d;
  const ray = vector(), direction = vector();
  let total = 0, inside = 0, lit = 0;
  const n = 36;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = local.x * z / d + rx * ((2 * i + 1) / n - 1);
    const y = local.y * z / d + ry * ((2 * j + 1) / n - 1);
    ray.set(x, y, -1).normalize();
    const h = ray.dot(local);
    const discriminant = h * h - local.lengthSq() + r * r;
    if (discriminant < 0) continue;
    total++;
    if (Math.abs(x) > f * camera.aspect || Math.abs(y) > f) continue;
    inside++;
    ray.multiplyScalar(h - Math.sqrt(discriminant));
    direction.subVectors(lamp, ray);
    if (p === sun || ray.sub(local).dot(direction) > 0) lit++;
  }
  return { inside: inside / total, lit: lit / total };
}

test('The homeward targets show a lit disc at their own cues in five viewports', t => {
  const volume = new T.Frustum(), matrix = new T.Matrix4();
  for (const [w, h] of displays) {
    const result = [];
    for (const b of bodies) {
      if (b.seconds === undefined) continue;
      aim(b.seconds, w / h);
      const label = w + 'x' + h + ' ' + b.name;
      const { inside, lit } = disc(b);
      result.push(b.name + ' ' + Math.round(lit * 100) + '%');
      if (b.p === sun) {
        assert.ok(inside > 0, label + ' has left the frame');
        continue;
      }
      volume.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const plane of volume.planes) assert.ok(plane.distanceToPoint(b.p) > b.radius, label + ' clipped');
      assert.ok(lit > .5, label + ' shows too little of its day side');
      const target = b.p.clone().sub(camera.position);
      for (const a of bodies) {
        if (a === b) continue;
        const other = a.p.clone().sub(camera.position);
        if (other.length() - a.radius >= target.length() + b.radius) continue;
        const contact = Math.asin(a.radius / other.length()) + Math.asin(b.radius / target.length());
        assert.ok(other.angleTo(target) > contact, label + ' hidden by ' + a.name);
      }
    }
    t.diagnostic(w + 'x' + h + ' lit pixels as a share of each whole projected disc, ' + result.join(', '));
  }
});

// A screen ray can still meet the photosphere when the tangent ellipse
// is unbounded. Test the frustum edges directly in camera space.
function inView(local, radius, sy) {
  const x = Math.abs(local.x), y = Math.abs(local.y), z = -local.z;
  const sx = sy * camera.aspect;
  if (x <= sx * z && y <= sy * z) return true;
  const contact = Math.sqrt(local.lengthSq() - radius * radius);
  // On edge s, the closest ray has the other coordinate q below.
  // Limit it to the edge segment. Reflecting x and y covers all quadrants.
  function edge(a, b, s, limit) {
    const d = z + a * s;
    const q = d > 0 ? Math.min(limit, b * (1 + s * s) / d) : limit;
    return d + b * q >= contact * Math.hypot(s, q, 1);
  }
  return edge(x, y, sx, sy) || edge(y, x, sy, sx);
}

test('The flight keeps a target in sight and separates Earth from the Moon', t => {
  const rays = bodies.map(() => vector());
  const angles = new Float64Array(bodies.length);
  for (const [w, h] of displays) {
    let sunExit = 0, nearest = Infinity;
    for (let frame = 0; frame <= 31 * 30; frame++) {
      const seconds = frame / 30;
      aim(seconds, w / h);
      const sy = Math.tan(camera.fov * Math.PI / 360);
      let visible = false;
      for (let j = 0; j < bodies.length; j++) {
        const { name, p, radius } = bodies[j];
        const local = rays[j].copy(p).applyMatrix4(camera.matrixWorldInverse);
        const d = local.length();
        assert.ok(d > radius + camera.near, name + ' intersects the camera at ' + seconds);
        angles[j] = Math.asin(radius / d);
        const seen = inView(local, radius, sy);
        if ((p === earth || p === moon) && seconds >= 25 && seconds <= 28.8) {
          const sx = sy * camera.aspect;
          assert.ok(-local.z * sx - Math.abs(local.x) > radius * Math.hypot(1, sx)
            && -local.z * sy - Math.abs(local.y) > radius * Math.hypot(1, sy),
            name + ' clipped in the joint view at ' + seconds);
        }
        if (p === sun && seen) sunExit = seconds;
        if (p !== moon && seen && h * radius / (sy * d) >= 2) visible = true;
        if (seconds < 9.5 || !seen) continue;
        for (let i = 0; i < j; i++) {
          if (!inView(rays[i], bodies[i].radius, sy)) continue;
          const clearance = local.angleTo(rays[i]) - angles[i] - angles[j];
          nearest = Math.min(nearest, clearance);
          assert.ok(clearance > 0, name + ' overlaps ' + bodies[i].name + ' at ' + seconds);
        }
      }
      assert.ok(visible, w + 'x' + h + ' no disc at least two pixels across at ' + seconds);
    }
    assert.ok(sunExit >= 8.9 && sunExit < 10, 'Photosphere exit ' + sunExit);
    assert.ok(Number.isFinite(nearest));
    t.diagnostic(w + 'x' + h + ' last solar limb ' + sunExit.toFixed(2) +
      's, least clear angle after 9.5s ' + T.MathUtils.radToDeg(nearest).toFixed(3) + ' deg');
  }
});

test('The return to Earth stays below 17 degrees per second and moves forwards', t => {
  const turn = new T.Quaternion(), last = new T.Quaternion();
  const eye = vector(), step = vector(), previous = vector(), rate = vector(), forward = vector();
  const hz = 240;
  let peak = 0, acceleration = 0, total = 0;
  for (let frame = 0; frame <= 31 * hz; frame++) {
    aim(frame / hz, 16 / 9);
    if (frame) {
      step.subVectors(camera.position, eye);
      assert.ok(step.dot(camera.getWorldDirection(forward)) >= -1e-8, 'Reversed at ' + frame / hz);
      turn.copy(last).invert().premultiply(camera.quaternion);
      const n = rate.set(turn.x, turn.y, turn.z).length();
      const angle = T.MathUtils.radToDeg(2 * Math.atan2(n, Math.abs(turn.w)));
      total += angle;
      peak = Math.max(peak, angle * hz);
      // World angular velocity includes roll and changes in the axis of rotation.
      rate.multiplyScalar(Math.sign(turn.w) * hz * angle / (n || 1));
      if (frame > 1) acceleration = Math.max(acceleration, hz * previous.distanceTo(rate));
      previous.copy(rate);
    }
    last.copy(camera.quaternion);
    eye.copy(camera.position);
  }
  assert.ok(peak > 0 && peak < 17, 'Peak angular speed ' + peak);
  t.diagnostic('Total rotation ' + total.toFixed(2) + ' deg, peak ' + peak.toFixed(3) +
    ' deg/s, peak angular acceleration ' + acceleration.toFixed(3) + ' deg/s^2');
});
