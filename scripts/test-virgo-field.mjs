// Run node --test scripts/test-virgo-field.mjs offline.
// These checks read the same positions and light parameters that go to the
// GPU. Shader compilation and appearance require a separate renderer check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { decodeSurvey } from '../src/survey-catalogue.js';
import { CLUSTER_POSITIONS } from '../src/cluster-positions.js';
import { createVirgoField } from '../src/virgo-field.js';

const rad = Math.PI / 180;
const packedStep = 600 / 32767;
const { data, stride } = decodeSurvey(
  Uint8Array.from(readFileSync(new URL('../assets/cosmos/real-galaxies.bin', import.meta.url))).buffer, 'RGAL'
);
const point = row => new T.Vector3().fromArray(data, row * stride).multiplyScalar(packedStep);

// Independent samples from the unrounded Scott et al. Table 2 fits at
// 0, 2, 10, 30 and 90 arcseconds. The integral omits the common factor 2 pi.
const profiles = [
  { row: 72728, count: 9, pa: 151.3, inc: 84, flux: 1693978.9,
    major: [14846.26, 5081.258, 2101.161, 504.5286, 88.32783],
    minor: [14846.26, 5079.032, 2068.225, 464.4238, 67.62754] },
  { row: 72744, count: 9, pa: 128.8, inc: 88, flux: 1163433.3,
    major: [15750.99, 10790.53, 1966.327, 369.2023, 49.51832],
    minor: [15750.99, 9481.775, 1564.899, 312.4125, 44.98889] },
  { row: 72748, count: 10, pa: 10, inc: 68, flux: 303121.61,
    major: [14348.32, 6545.933, 1104.481, 206.5158, 11.5547],
    minor: [14348.32, 5880.825, 483.9359, 72.19039, 3.411587] },
  { row: 72766, count: 7, pa: 70.8, inc: 27, flux: 414705.62,
    major: [21318.46, 5208.067, 827.8651, 139.7636, 18.82581],
    minor: [21318.46, 4996.536, 735.8973, 125.7062, 13.38488] }
];

function setup(t) {
  const scene = new T.Scene();
  const field = createVirgoField(scene);
  t.after(() => field.dispose());
  assert.equal(scene.children.length, 1);
  const [mesh] = scene.children;
  const { geometry, material } = mesh;
  const { aCentre, aAxis, aForm, aSlot } = geometry.attributes;
  const components = Array.from({ length: geometry.instanceCount }, (_, i) => ({
    centre: new T.Vector3().fromBufferAttribute(aCentre, i),
    axis: new T.Vector3().fromBufferAttribute(aAxis, i).normalize(),
    slot: aSlot.getX(i), type: aForm.getW(i),
    width: aForm.getX(i), axial: aForm.getY(i), amplitude: aForm.getZ(i)
  }));
  return { scene, field, mesh, geometry, material, components };
}

function skyFrame(centre) {
  const ray = centre.clone().normalize();
  // North celestial pole rotated to the application's Galactic coordinates.
  const east = new T.Vector3(.4838350155, .4559837762, .7469822445).cross(ray).normalize();
  const north = ray.clone().cross(east);
  const pa = axis => (360 + Math.atan2(axis.dot(east), axis.dot(north)) / rad) % 360;
  return { ray, pa };
}

test('Four unique 2MRS centres stay at their packed positions relative to Virgo A', t => {
  const { components } = setup(t);
  const { x, y, z } = CLUSTER_POSITIONS.VIRGO;
  const origin = new T.Vector3(x, y, z);
  const distances = [4.547242, 1.679139, 1.893584, 5.585908];
  for (const [slot, profile] of profiles.entries()) {
    const centre = point(profile.row);
    assert.ok(Math.abs(centre.distanceTo(origin) - distances[slot]) < .000001);
    assert.equal(data[profile.row * stride + 3] & 7, 1);
    let matches = 0;
    for (let k = 0; k < data.length; k += stride) {
      if ([0, 1, 2].every(j => data[k + j] === data[profile.row * stride + j])) ++matches;
    }
    assert.equal(matches, 1);
    const entries = components.filter(g => g.slot === slot && g.type !== 2);
    assert.equal(entries.length, profile.count + 2);
    for (const g of entries) assert.ok(g.centre.distanceTo(centre) < .000004);
  }
  assert.equal(components.filter(c => c.type === 0).length, 35);
});

test('The deprojected profiles recover the observed axes, integrated light and both radial cuts', t => {
  const { components } = setup(t);
  for (const [slot, ref] of profiles.entries()) {
    const centre = point(ref.row);
    const { ray, pa } = skyFrame(centre);
    const source = components.filter(g => g.slot === slot && g.type === 0);
    const terms = source.map(g => {
      const cos = g.axis.dot(ray);
      const q = Math.sqrt(cos ** 2 + (1 - cos ** 2) * (g.axial / g.width) ** 2);
      assert.ok(Math.abs(Math.acos(-cos) / rad - ref.inc) < .0001);
      assert.ok(Math.abs(pa(g.axis) - 90 - ref.pa) < .005);
      return { peak: g.amplitude / (.00037 * q), q, sigma: g.width * 3600 / (centre.length() * rad) };
    });
    const integral = terms.reduce((sum, p) => sum + p.peak * p.q * p.sigma ** 2, 0);
    assert.ok(Math.abs(integral / ref.flux - 1) < .0001);
    for (const axis of ['major', 'minor']) {
      for (const [k, r] of [0, 2, 10, 30, 90].entries()) {
        const sample = terms.reduce((sum, p) => {
          const s = axis === 'major' ? p.sigma : p.sigma * p.q;
          return sum + p.peak * Math.exp(-.5 * (r / s) ** 2);
        }, 0);
        assert.ok(Math.abs(sample / ref[axis][k] - 1) < .0001, 'Unexpected profile at ' + r + ' arcseconds');
      }
    }
  }
});

test('The approaching M87 jet recovers seven projected Hubble knot distances', t => {
  const { components } = setup(t);
  const centre = point(72728), { ray, pa } = skyFrame(centre);
  const offsets = [2.77, 5.86, 8.23, 11.01, 12.28, 14.29, 17.48];
  const knots = components.filter(g => g.type === 2);
  assert.equal(knots.length, offsets.length);
  for (const [j, knot] of knots.entries()) {
    assert.equal(knot.slot, 0);
    assert.ok(knot.centre.length() < centre.length());
    assert.ok(Math.abs(pa(knot.axis) - 290) < .005);
    assert.ok(Math.abs(knot.centre.angleTo(centre) * 3600 / rad - offsets[j]) < .02);
    assert.ok(Math.abs(Math.acos(-ray.dot(knot.axis)) / rad - 17) < .0001);
  }
});

test('The perspective camera suppresses distant and offscreen galaxies and honours opacity', t => {
  const { field, mesh, material } = setup(t);
  const camera = new T.PerspectiveCamera(42, 16 / 9, .01, 1000);
  const origin = point(72728);
  const show = (distance, gain = 1, height = 1080) => {
    camera.position.copy(origin).add(new T.Vector3(0, 0, distance));
    camera.lookAt(origin);
    field.update(camera, height, gain);
    return material.uniforms.uWeights.value;
  };
  assert.equal(mesh.visible, false);
  for (const distance of [.5, 1.5, 15, 20, 35, 50]) {
    const weights = show(distance);
    assert.equal(mesh.visible, true);
    assert.equal(weights.x, 1);
    if (distance <= 1.5) assert.deepEqual(weights.toArray(), [1, 0, 0, 0]);
    if (distance === 35) assert.deepEqual(weights.toArray(), [1, 1, 1, 1]);
  }
  assert.equal(show(53.5, .8).x, .4);
  show(65);
  assert.equal(mesh.visible, false);
  show(.5, 0);
  assert.equal(mesh.visible, false);
  show(35, 1, 0);
  assert.equal(mesh.visible, false);
  show(35, 1, 720);
  camera.lookAt(origin.clone().add(new T.Vector3(0, 0, 100)));
  field.update(camera, 720, 1);
  assert.equal(mesh.visible, false);
  camera.position.set(0, 0, 0);
  camera.lookAt(origin);
  field.update(camera, 720, 1);
  assert.equal(mesh.visible, false);
});

test('All profiles share one indexed instanced mesh and release it once', t => {
  const { field, scene, geometry, material, mesh } = setup(t);
  assert.ok(geometry.isInstancedBufferGeometry && mesh.isMesh);
  assert.equal(geometry.index.count, 6);
  assert.equal(geometry.instanceCount, 50);
  assert.equal(geometry.groups.length, 0);
  assert.equal(material.depthWrite, false);
  assert.equal(material.blending, T.AdditiveBlending);
  assert.equal(material.side, T.FrontSide);
  const arrays = Object.values(geometry.attributes).map(a => a.array);
  assert.ok(arrays.every(a => a.every(Number.isFinite)));
  assert.ok(arrays.reduce((n, a) => n + a.byteLength, geometry.index.array.byteLength) < 3000);
  let releases = 0;
  for (const part of [geometry, material]) part.addEventListener('dispose', () => ++releases);
  field.dispose();
  field.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(releases, 2);
  field.update(new T.PerspectiveCamera(), 1080, 1);
  assert.equal(mesh.visible, false);
});
