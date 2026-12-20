// node --test scripts/test-local-group.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { buildStellarDisc } from '../../salt-engine/engine/galaxy-volume.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
globalThis.window = {};
const { LOCAL_GROUP_SPECS, DWARFS, localAtlasSize, buildLocalGroup, neighbourView } = await import('../src/local-group.js');
const { paintGalaxy } = await import('../src/galaxy-atlas.js');
const { SOLAR_X, SOLAR_Y, SOLAR_Z, LY_PER_PC, GALAXY_RADIUS_LY } = await import('../src/config.js');
hooks.deregister();
delete globalThis.window;

const sun = new Vector3(SOLAR_X, SOLAR_Y, SOLAR_Z);
const rad = Math.PI / 180;

// Independently project ICRS into the scene axes, without going through
// the app's longitude and latitude conversion.
function sightline(ra, dec) {
  const x = Math.cos(ra * rad) * Math.cos(dec * rad);
  const y = Math.sin(ra * rad) * Math.cos(dec * rad);
  const z = Math.sin(dec * rad);
  return new Vector3(
     .0548755604*x + .8734370902*y + .4838350155*z,
    -.8676661490*x - .1980763734*y + .4559837762*z,
     .4941094279*x - .4448296300*y + .7469822445*z
  ).normalize();
}

test('all four complexes retain their sky directions in the nominal host planes', () => {
  const anchors = {
    M31: [10.14083333, 40.73944444], M33: [23.63833333, 30.78472222],
    LMC: [84.67666667, -69.10083333], SMC: [14.77125, -72.17583333]
  };
  assert.equal(LOCAL_GROUP_SPECS.length, 4);
  for (const { id, centre, radius, basis, complex } of LOCAL_GROUP_SPECS) {
    const direction = centre.clone().sub(sun)
      .addScaledVector(basis.x, radius * complex.x)
      .addScaledVector(basis.y, radius * complex.y).normalize();
    assert.ok(direction.distanceTo(sightline(...anchors[id])) < 1e-8, id);
    assert.ok(new Vector3().crossVectors(basis.x, basis.y).distanceTo(basis.z) < 1e-9, id);
    for (const angle of ['sky', 'edge', 'pole']) {
      assert.deepEqual(neighbourView(id, 1, angle).slice(3), centre.toArray());
    }
  }
});

test('compact atlas patches contain young light and dust inside a transparent border', () => {
  const size = 160;
  for (const spec of LOCAL_GROUP_SPECS) {
    const { x, y, width } = spec.complex;
    const data = paintGalaxy(spec, size);
    assert.ok(data instanceof Uint8Array);
    assert.equal(data.length, 4 * size * size);
    let peak = 0, wall = 0;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const k = 4 * (j * size + i);
        const u = (2 * i + 1) / size - 1, v = (2 * j + 1) / size - 1;
        if (u*u + v*v >= 1) assert.equal(data[k] | data[k+1] | data[k+2] | data[k+3], 0);
        const r2 = ((u - x)**2 + (v - y)**2) / width**2;
        if (r2 < 1) peak = Math.max(peak, data[k+1]);
        if (r2 < 4) wall = Math.max(wall, data[k+2]);
      }
    }
    assert.ok(peak >= 130 && wall >= 15, spec.id + ' ' + JSON.stringify({ peak, wall }));
  }
});

function sceneFixture(t, lean, clouds = false) {
  // An opaque fixture eliminates rejection sampling. test-atlas.mjs covers
  // the actual full-size worker buffers and the synchronous fallback.
  const buffers = new Map(LOCAL_GROUP_SPECS.map(spec => {
    const size = localAtlasSize(spec, lean);
    const cloudAtlas = clouds && (spec.id === 'LMC' || spec.id === 'SMC');
    return [spec.id, cloudAtlas ? paintGalaxy(spec, size) : new Uint8Array(4 * size**2).fill(255)];
  }));
  const scene = buildLocalGroup({ lean, atlasPreload: { finish: () => buffers } });
  t.after(() => scene.dispose());
  return scene;
}

test('packed Cloud clusters follow the projected R136 and NGC 346 groups at both qualities', t => {
  const ra = 15 * (5 + 38/60 + 42.39/3600), dec = -(69 + 6/60 + 2.91/3600);
  const r136 = sightline(ra, dec);
  // NASA Roman WFI programme 1006 centres on the bar. R136 lies beyond
  // half the diagonal of the published 1.6 by 1.0 degree frame.
  const bar = sightline(15 * (5 + 26/60 + 41.19/3600), -(69 + 11/60 + 9.15/3600));
  assert.ok(r136.angleTo(bar) > Math.hypot(.8, .5) * rad);
  const profiles = [false, true].map(lean => {
    const scene = sceneFixture(t, lean, true);
    const groups = {};
    for (const host of LOCAL_GROUP_SPECS) {
      const { id, seed, height, bend, stars } = host;
      const root = scene.group.getObjectByName(host.name);
      const pixels = root.children.find(c => c.isMesh).material.uniforms.uDisc.value.image.data;
      const size = localAtlasSize(host, lean);
      if (id === 'LMC') {
        const { x, y, z } = host.basis, origin = sun.clone().sub(host.centre);
        const youngExcess = direction => {
          const loc = origin.clone().addScaledVector(direction, -origin.dot(z) / direction.dot(z));
          const texel = axis => Math.floor((1 + loc.dot(axis) / host.radius) * size / 2);
          const index = 4 * (texel(x) + size * texel(y));
          return pixels[index + 1] - pixels[index];
        };
        assert.ok(youngExcess(bar) < 0 && youngExcess(r136) > 0);
      }
      const base = buildStellarDisc({ size, pixels, seed, height, bend,
        count: Math.round(stars * (lean ? .46 : 1)) });
      t.after(() => base.dispose());
      const old = base.stars.geometry, current = root.children.find(c => c.isPoints).geometry;
      assert.deepEqual(current.drawRange, old.drawRange);
      const { position, aStar } = current.attributes;
      if (id === 'M31' || id === 'M33') {
        assert.deepEqual(position.array, old.attributes.position.array);
        assert.deepEqual(aStar.array, old.attributes.aStar.array);
        continue;
      }
      const points = groups[id] = [];
      const p = new Vector3(), q = new Vector3();
      for (let i = 0; i < current.drawRange.count; i++) {
        p.fromBufferAttribute(position, i);
        q.fromBufferAttribute(old.attributes.position, i);
        if (p.equals(q)) continue;
        const v = root.localToWorld(p.clone()).sub(sun).multiplyScalar(GALAXY_RADIUS_LY / LY_PER_PC);
        points.push({ v, mag: aStar.getX(i), hot: aStar.getY(i) });
      }
    }
    return groups;
  });
  assert.deepEqual(profiles[0], profiles[1]);
  const { LMC, SMC } = profiles[0];
  assert.equal(LMC.length, 90);
  assert.equal(SMC.length, 54);
  const separationPc = (point, axis) => point.v.clone().cross(axis).length();
  // Half a packed grid step on each axis gives at most 0.24 pc in the LMC.
  for (const point of LMC.slice(0, 17)) assert.ok(separationPc(point, r136) <= 2.24);
  const ridge = LMC.slice(17, 27).reduce((sum, point) => sum.add(point.v), new Vector3());
  assert.ok(ridge.dot(sightline(ra + 90, 0)) > 0);
  assert.ok(ridge.dot(sightline(ra, dec + 90)) > 0);
  // Sabbi et al. (2007), table 3. Check both ends of each branch against
  // the measured sightlines, including the group before 00h59m in RA.
  for (const [first, count, m, s, arcmin, arcsec, pc] of [
    [0, 11, 59, 5.2, 10, 28, 2.5], [29, 1, 58, 57.4, 9, 55, 1.2],
    [44, 2, 59, 19.8, 11, 20, 1.5], [52, 2, 59, 17, 9, 15, .6]
  ]) {
    const axis = sightline(15 * (m/60 + s/3600), -(72 + arcmin/60 + arcsec/3600));
    for (const point of SMC.slice(first, first + count)) assert.ok(separationPc(point, axis) <= pc + .14);
  }
  // Check east and north on the actual packed points. Scatter within the
  // published apertures can move either bearing by a few degrees.
  const mean = (first, count) => SMC.slice(first, first + count)
    .reduce((sum, point) => sum.add(point.v), new Vector3()).normalize();
  const bearing = (a, b) => {
    const east = sightline(0, 90).cross(a).normalize(), north = a.clone().cross(east);
    return Math.atan2(b.dot(east), b.dot(north)) / rad;
  };
  assert.ok(Math.abs(bearing(mean(29, 1), mean(44, 2)) - 129.6) < 5);
  assert.ok(Math.abs(bearing(mean(0, 11), mean(52, 2)) - 36.6) < 5);
});

test('both profiles use the same diffuse Bridge and both OGLE concentrations', t => {
  const fields = [true, false].map(lean => {
    const { group } = sceneFixture(t, lean);
    const { position, aLight, aSize } = group.children.find(object => object.isPoints).geometry.attributes;
    const samples = [];
    for (let i = 0; i < aSize.count; i++) {
      if (aSize.getX(i) >= 0) continue;
      const direction = new Vector3().fromBufferAttribute(position, i).sub(sun).normalize();
      const rgba = [...aLight.array.slice(4 * i, 4 * i + 4)];
      assert.ok(direction.toArray().every(Number.isFinite));
      assert.ok(rgba[3] <= 4 && rgba[3] > 0);
      samples.push({ direction, rgba, size: aSize.getX(i) });
    }
    return samples;
  });
  assert.deepEqual(fields[0], fields[1]);
  const blue = fields[0].filter(({ rgba }) => rgba[2] > rgba[0]);
  assert.ok(blue.length < fields[0].length);
  for (const centre of [sightline(30, -74), sightline(43.5, -73.5)]) {
    assert.ok(blue.filter(({ direction }) => direction.dot(centre) > Math.cos(rad)).length >= 12);
  }
});

test('one satellite draw keeps every visible luminous star and Bridge patch, including the rim', t => {
  for (const lean of [true, false]) {
    const scene = sceneFixture(t, lean);
    const points = scene.group.children.find(object => object.isPoints);
    const { geometry } = points;
    const { position, aSize } = geometry.attributes;
    const camera = new PerspectiveCamera(lean ? 86 : 52, lean ? 393/852 : 16/9, .001, 150);
    const height = lean ? 852 : 720;
    const rel = new Vector3(), forward = new Vector3(), ndc = new Vector3();
    const check = ([x, y, z, tx, ty, tz], h = height, roll = 0, fit = false) => {
      camera.position.set(x, y, z);
      camera.lookAt(tx, ty, tz);
      if (roll) camera.rotateZ(roll);
      scene.update(1, x, y, z, camera.position.length(), camera, h);
      const { start, count } = geometry.drawRange;
      assert.equal(points.visible, count > 0);
      assert.ok(start >= 0 && count >= 0 && start + count <= position.count);
      camera.getWorldDirection(forward);
      const focal = .5 * h * camera.projectionMatrix.elements[5];
      // The film applies its final projection after the satellite uniforms.
      if (fit) {
        camera.fov = fitVerticalFov(camera.fov, camera.aspect);
        camera.updateProjectionMatrix();
      }
      // Project each omitted luminous point independently. Include the
      // sprite radius in pixels even if its centre is outside the viewport.
      for (let i = 0; i < position.count; i++) {
        if (i >= start && i < start + count) continue;
        rel.fromBufferAttribute(position, i).sub(camera.position);
        const depth = rel.dot(forward);
        if (depth <= 0) continue;
        const size = aSize.getX(i);
        const px = focal * Math.abs(size) / Math.max(.001, depth);
        const luminous = size < 0 ? px > 3 && px < 128 : rel.lengthSq() < 5 && px > .72;
        if (!luminous) continue;
        const diameter = size < 0 ? Math.min(px, 52) : Math.min(Math.max(px, 2.4), 6.8);
        ndc.fromBufferAttribute(position, i).project(camera);
        if (Math.abs(ndc.x) <= 1 + diameter / (camera.aspect * h) && Math.abs(ndc.y) <= 1 + diameter / h) {
          assert.fail('Culled visible satellite point ' + i);
        }
      }
      return count;
    };
    const opening = lean ? [1.32,-1.38,2.1,.12,-.70,-.34] : [1.93,1.08,.27,.27,-.23,-.33];
    assert.equal(check(opening), 136);
    assert.equal(check(neighbourView('M31', 1, 'pole')), 0);
    for (const host of DWARFS) {
      assert.ok(check(neighbourView(host.id, camera.aspect)) > 0, host.id);
    }
    // Swing through the Bridge's near and far diameter cutoffs and turn back.
    for (const z of [-5, -2.7, -.75, 12, 49, 88]) {
      for (const target of [-8, 100]) check([-.4, -2, z, -.4, -2, target], 2 * height);
    }
    assert.equal(check(opening), 136);
    // At this Andromeda flyby pose, M110 lies below the frame, within
    // range of the observer. Turning to face it selects only its block.
    const eye = new Vector3(24.928854, -18.132828, 44.261765);
    const axis = new Vector3(-.250269, .127348, -.959765);
    const aim = eye.clone().add(axis);
    const m110 = DWARFS.find(host => host.id === 'M110');
    const n = lean ? 900 : 2300;
    assert.ok(check([...eye.toArray(), ...aim.toArray()]) <= 136);
    assert.equal(check([...eye.toArray(), ...m110.centre.toArray()]), n);
    assert.equal(geometry.drawRange.start, DWARFS.indexOf(m110) * n);
    // Sweep the field edge across the companion with a rolled camera.
    // Start with a stale narrow projection before each wider fitted view.
    for (let i = 0; i <= 16; i++) {
      camera.fov = 32;
      camera.updateProjectionMatrix();
      camera.fov = 48;
      const target = aim.clone().lerp(m110.centre, i / 16);
      check([...eye.toArray(), ...target.toArray()], height, .41, true);
    }
  }
});

test('Sagittarius keeps its measured half-light axis and only brightens on approach', t => {
  const scene = sceneFixture(t, true);
  const camera = new PerspectiveCamera(86, .46, .001, 150);
  const host = DWARFS.find(s => s.id === 'SGR_D');
  const body = scene.group.getObjectByName(host.name);
  assert.equal(body.scale.x, host.radius);
  assert.ok(Math.abs(host.radius * GALAXY_RADIUS_LY / LY_PER_PC - 2587) < 1e-8);
  const light = (position, height) => {
    const eye = new Vector3(...position);
    scene.update(1, ...eye.toArray(), eye.length(), camera, height);
    return body.material.uniforms.uStrength.value;
  };
  const far = [.62, -1.67, 2.55];
  const wide = light(far, 852);
  assert.equal(wide, light(far, 3408));
  assert.ok(light(neighbourView('SGR_D').slice(0, 3), 852) > 5 * wide);
});
