import assert from 'node:assert/strict';
import { makeCloudMotion } from '../src/solar-clouds.js';

import { OUTWARD_PEAKS, OUTWARD_SECONDS } from '../src/solar-clock.js';

// Eye and Sun in the tilted Jovian frame for the straight passage.
const cue = OUTWARD_PEAKS[2];
const eye = [55.287981, -4.916714, 16.824536];
// Story uses the local solar distance in Jovian radii for illumination.
const distance = 14.57 * 5.35892468 * 149597870.7 / 71492;
const sun = [.743973341, .074884253, .664000013].map(x => x * distance);
const camera = { position: { distanceToSquared: () => eye.reduce((s, x) => s + x * x, 0) } };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' versus ' + b);
const giant = () => ({
  root: { visible: true, scale: { x: 14.57 } },
  uniforms: { globe: { value: {} }, drift: { value: 0 } },
  shell: { material: { uniforms: { uWeather: { value: { x: .653 } } } } }
});

{
  const spot = .207, latitude = -22.59;
  const jupiter = giant(), saturn = giant();
  const update = makeCloudMotion({ jupiter, saturn });
  const drift = jupiter.uniforms.drift;
  const wind = jupiter.shell.material.uniforms.uWindTurns;
  update(9, camera, cue / OUTWARD_SECONDS);
  const first = drift.value, jets = wind.value;
  const a = 2 * Math.PI * (spot - .653 - first);
  const lat = latitude * Math.PI / 180;
  const x = -Math.cos(a) * Math.cos(lat), y = Math.sin(lat), z = Math.sin(a) * Math.cos(lat);
  const n = [x, y / .935, z], p = [x, y * .935, z];
  function cosine(to) {
    const v = to.map((c, i) => c - 14.57 * p[i]);
    return n.reduce((s, c, i) => s + c * v[i], 0) / (Math.hypot(...v) * Math.hypot(...n));
  }
  const staged = (2 * Math.atan2(eye[2], eye[0]) + Math.atan2(sun[2], sun[0])) / 3;
  assert.ok(Math.abs(Math.atan2(z, x) - staged) < .00001);
  assert.ok(cosine(eye) > .89 && cosine(sun) > .84);
  update(8, camera, (cue + 1) / OUTWARD_SECONDS);
  near(drift.value, first - .002);
  update(10000, camera, cue / OUTWARD_SECONDS);
  near(drift.value, first);
  near(wind.value, jets);
  const rings = saturn.uniforms.drift.value;
  update(10000, camera, null, true);
  near(drift.value, first);
  near(wind.value, jets);
  near(saturn.uniforms.drift.value, rings);
  update(10001, camera, null, true);
  near(drift.value, first - .002);
  update(37.312, camera);
  near(drift.value, 37.312 * .002);
}
