// Offline comparison with the native HEALPix reader and the 3D sky axes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLANCK_FIELD as field, planckPixel } from '../src/planck-field.js';
import { planckLocatorGeometry } from '../src/planck-window.js';

const { centre, outline, count, squareDegrees } = planckLocatorGeometry();
const deg = 180 / Math.PI;

// Invert the equal area map independently of its forward solver.
function sky([x, y]) {
  const t = Math.asin((80 - y) / 72);
  return [
    180 * (150 - x) / (144 * Math.cos(t)),
    deg * Math.asin((2 * t + Math.sin(2 * t)) / Math.PI)
  ];
}

test('North is up and positive longitude is left of the central meridian', () => {
  const [x, y, z] = field.direction;
  const [l, b] = sky(centre);
  assert.ok(centre[0] < 150 && centre[1] < 80);
  assert.ok(Math.abs(l - deg * Math.atan2(z, -x)) < 1e-10);
  assert.ok(Math.abs(b - deg * Math.asin(y)) < 1e-10);
  assert.deepEqual(planckPixel(l, b), { x: 64, y: 63 });
  const corners = outline.filter((_, i) => i % (outline.length / 4) === 0).map(sky);
  assert.ok(corners[0][0] > l && corners[2][0] < l);
  assert.ok(corners[1][1] > b && corners[3][1] < b);
});

test('Every vertex follows a physical field edge, including the four outer corners', () => {
  for (const point of outline) {
    const pixel = factor => planckPixel(...sky(point.map((v, i) => centre[i] + factor * (v - centre[i]))));
    assert.ok(pixel(.999));
    assert.equal(pixel(1.001), null);
  }
});

test('Only the filled polygon occupies the measured fraction of the full ellipse', () => {
  assert.equal(count, 3072);
  assert.equal(squareDegrees.toFixed(2), '13.43');
  assert.ok(Math.abs(squareDegrees - (field.side * field.pixelArcmin / 60) ** 2) < 1e-10);
  // Use the precision sent to SVG, including the rounding of subpixel vertices.
  const points = outline.map(pair => pair.map(value => +value.toFixed(3)));
  let twiceArea = 0;
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i], [u, v] = points[(i + 1) % points.length];
    twiceArea += x * v - y * u;
  }
  const proportion = twiceArea / (2 * Math.PI * 144 * 72);
  assert.ok(Math.abs(proportion * count - 1) < .0005);
});
