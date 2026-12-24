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
import { captionOf } from '../src/picture-caption.js';
import { classesOf } from '../src/proof.js';
import { registerHooks } from 'node:module';

const hooks = registerHooks({ resolve: (name, context, next) => name.startsWith('/saltkit/')
  ? { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true } : next(name, context) });
const { Recede } = await import('/saltkit/engine/recede.js');
hooks.deregister();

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
  // The galaxies are one mesh, the jet of M87 hangs on it as another.
  const components = [mesh, ...mesh.children].flatMap(({ geometry: { attributes: { aCentre, aAxis, aForm, aSlot }, instanceCount } }) => Array.from({ length: instanceCount }, (_, i) => ({
    centre: new T.Vector3().fromBufferAttribute(aCentre, i),
    axis: new T.Vector3().fromBufferAttribute(aAxis, i).normalize(),
    slot: aSlot.getX(i), type: aForm.getW(i),
    width: aForm.getX(i), axial: aForm.getY(i), amplitude: aForm.getZ(i)
  })));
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

test('The measured jet of M87 and the rebuilt galaxies step back apart from each other', t => {
  const { scene, field, material } = setup(t), camera = new T.PerspectiveCamera(42, 16 / 9, .01, 1000), origin = point(72728);
  const drawn = distance => {
    camera.position.copy(origin).add(new T.Vector3(0, 0, distance));
    camera.lookAt(origin);
    camera.updateMatrixWorld();
    field.update(camera, 1080, 1);
    return [...classesOf(scene, camera)].map(([{ geometry: { attributes: { aForm }, instanceCount } }, is]) => {
      const kinds = new Set(Array.from({ length: instanceCount }, (_, i) => aForm.getW(i) === 2));
      assert.equal(kinds.size, 1, 'the jet shares a mesh with the galaxies');
      return [is, kinds.has(true)];
    });
  };
  assert.deepEqual(drawn(.5), [['rebuilt', false], ['measured', true]]);
  const [mesh, jet] = [...classesOf(scene, camera).keys()].map(object => object.material);
  assert.equal(mesh, material);
  // Only a whole material can step back, so each has its own. They share their numbers and one program.
  assert.notEqual(jet, mesh);
  assert.notEqual(jet.uniforms, mesh.uniforms);
  for (const name of ['uWeights', 'uOptics']) assert.equal(jet.uniforms[name], mesh.uniforms[name], name);
  for (const name of ['vertexShader', 'fragmentShader', 'blending', 'transparent', 'depthWrite']) assert.equal(jet[name], mesh[name], name);
  const recede = Object.assign(new Recede({ seconds: 0 }), { _ready: () => true }), dimmed = one => Object.hasOwn(one, 'onBeforeCompile');
  recede.assign(classesOf(scene, camera));
  for (const [is, ...expected] of [['measured', true, false], ['rebuilt', false, true], [null, false, false]]) {
    recede.setFocus(is);
    recede.update(1);
    assert.deepEqual([mesh, jet].map(dimmed), expected, 'asked for ' + is);
  }
  // Too far for the knots, nothing more than before is drawn.
  assert.deepEqual(drawn(35), [['rebuilt', false]]);
});

test('The perspective camera suppresses distant and offscreen galaxies and honours opacity', t => {
  const { scene, field, mesh, material } = setup(t);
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
    // A saved picture is named after the galaxy up close and credits every member in it.
    const { subject, slug, credit } = captionOf(scene, camera, { place: 'Cosmic web' });
    if (distance <= 1.5) assert.deepEqual([subject, slug], ['M87', 'M87']);
    if (distance >= 35) assert.equal(subject, 'Cosmic web');
    // The jet has a source of its own. Farther out its knots are too small to draw.
    const jet = distance <= 1.5;
    assert.equal(credit, `Data in this scene: 2MRS · ATLAS3D${jet ? ' · NASA/ESA Hubble, Meyer et al. (2013)' : ''} · Reconstructed: ${
      ['M87', 'M84', 'NGC 4435', 'NGC 4477'].filter((_, j) => weights.getComponent(j)).join(', ')}${jet ? ' · Illustrated: width and contrast of the knots in the jet of M87' : ''}`);
  }
  assert.equal(show(53.5, .8).x, .4);
  show(65);
  assert.equal(mesh.visible, false);
  assert.equal(captionOf(scene, camera).credit, '');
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

test('A profile beyond a corner of the view ends as early as one beyond a side', t => {
  const { field, material } = setup(t);
  const camera = new T.PerspectiveCamera(42, 16 / 9, .01, 1000), origin = point(72728);
  const up = Math.tan(21 * rad), side = up * 16 / 9;
  // Outward from the right side, from the upper side and from the edge between them.
  const right = new T.Vector3(1, 0, side).normalize(), top = new T.Vector3(0, 1, up).normalize();
  const end = (x, y, out) => {
    const place = new T.Vector3(x, y, -1).setLength(3);
    let far = 0;
    do {
      far += .001;
      camera.position.copy(origin).sub(place).addScaledVector(out, -far);
      camera.updateMatrixWorld(true);
      field.update(camera, 1080, 1);
    } while (material.uniforms.uWeights.value.x > 0 && far < 9);
    return far;
  };
  const beside = end(side, 0, right), corner = end(side, up, right.clone().add(top).normalize());
  assert.ok(beside > .01 && Math.abs(corner / beside - 1) < .03, corner + ' at the corner, ' + beside + ' at the side');
});

test('A photograph replaces the modelled light on the map and hands back on approach', t => {
  const { field, material } = setup(t);
  const camera = new T.PerspectiveCamera(42, 16 / 9, .01, 1000), origin = point(72728);
  const photographs = new Uint8Array(4 * 72800);
  photographs[4 * 72728 + 2] = 4;
  const show = (distance, gain) => {
    camera.position.copy(origin).add(new T.Vector3(0, 0, distance));
    camera.lookAt(origin);
    field.update(camera, 1080, 1, photographs, gain);
    return material.uniforms.uWeights.value;
  };
  assert.deepEqual(show(35, 1).toArray(), [0, 1, 1, 1]);
  assert.equal(show(35, .25).x, .75);
  assert.equal(show(.6, 1).x, 1);
  assert.ok(show(1.5, 1).x > 0 && show(1.5, 1).x < 1);
  assert.equal(show(35, 0).x, 1);
  // What will be left once the photographs are complete does not depend on how far
  // they are, so it can tell whether they are needed.
  for (const distance of [.6, 1.5, 3, 35]) {
    const least = show(distance, 1).toArray();
    for (const gain of [0, .4, 1]) { show(distance, gain); assert.deepEqual(field.settled.toArray(), least); }
  }
});

test('The galaxies and the jet of M87 are one indexed instanced mesh each and are released once', t => {
  const { field, scene, geometry, material, mesh } = setup(t), [jet] = mesh.children, geometries = [geometry, jet.geometry];
  assert.equal(mesh.children.length, 1);
  assert.notEqual(jet.material, material);
  for (const part of [mesh, jet]) assert.ok(part.isMesh && part.geometry.isInstancedBufferGeometry);
  for (const { index, groups } of geometries) {
    assert.equal(index.count, 6);
    assert.equal(groups.length, 0);
  }
  assert.equal(geometry.instanceCount + jet.geometry.instanceCount, 50);
  assert.equal(material.depthWrite, false);
  assert.equal(material.blending, T.AdditiveBlending);
  assert.equal(material.side, T.FrontSide);
  const arrays = geometries.flatMap(({ attributes, index }) => [...Object.values(attributes), index]).map(a => a.array);
  assert.ok(arrays.every(a => a.every(Number.isFinite)));
  assert.ok(arrays.reduce((n, a) => n + a.byteLength, 0) < 3000);
  let releases = 0;
  for (const part of [...geometries, material, jet.material]) part.addEventListener('dispose', () => ++releases);
  field.dispose();
  field.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(releases, 4);
  field.update(new T.PerspectiveCamera(), 1080, 1);
  assert.equal(mesh.visible || jet.visible, false);
});
