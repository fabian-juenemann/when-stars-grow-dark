// node --test scripts/test-local-group.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const { LOCAL_GROUP_SPECS, DWARFS, NEIGHBOURS, HOME, LEAST, behindDisc, localAtlasSize, buildLocalGroup, neighbourView } = await import('../src/local-group.js');
const { classesOf, proofOf, starsOf } = await import('../src/proof.js');
const { neighbour } = await import('../src/proof-cosmic.js');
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
    return [spec.id, { pixels: cloudAtlas ? paintGalaxy(spec, size) : new Uint8Array(4 * size**2).fill(255), catalogue: null }];
  }));
  const scene = buildLocalGroup({ lean, atlasPreload: { collect: () => buffers } });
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

test('Proof mode names the Bridge only where it is drawn', t => {
  const scene = sceneFixture(t, true), points = scene.group.children.find(object => object.isPoints), { drawRange } = points.geometry;
  const camera = new PerspectiveCamera(52, 16 / 9, .001, 150), bridgeStart = 900 * DWARFS.length;
  const named = ([x, y, z, ...to]) => {
    camera.position.set(x, y, z);
    camera.lookAt(...to);
    camera.updateMatrixWorld();
    scene.update(1, x, y, z, camera.position.length(), camera, 720);
    scene.group.updateMatrixWorld(true);
    // Whatever is drawn keeps a class, so that it can step back.
    assert.equal(classesOf(scene.group, camera).get(points), points.visible ? 'rebuilt' : undefined);
    const { stars, classes } = proofOf(scene.group, camera);
    return [stars, ...classes.map(({ sentence, from }) => sentence + from.map(({ label }) => label))].join(' ');
  };
  const opening = [1.93, 1.08, .27, .27, -.23, -.33], bridge = /bridge between the Magellanic Clouds.*OGLE/;
  assert.match(named(opening), bridge);
  // The discs say it as long as their single stars are drawn, and not from afar.
  const near = neighbourView('M31', camera.aspect), far = near.slice(3).map((to, i) => to + 36 * (near[i] - to));
  assert.match(named(near), /^The stars here are generated\. .*Andromeda/);
  assert.match(named([...far, ...near.slice(3)]), /^ .*(Andromeda|neighbouring galaxies)/);
  let without = 0;
  for (const { id, name } of DWARFS) {
    const words = named(neighbourView(id, camera.aspect));
    assert.ok(points.visible, id);
    if (drawRange.start + drawRange.count > bridgeStart) continue;
    without++;
    assert.doesNotMatch(words, bridge, id);
    assert.ok(words.includes(name) || /neighbouring galaxies/.test(words), id + ': ' + words);
    assert.match(words, /stars here are generated/, id);
  }
  assert.ok(without >= 4, without + ' views without the Bridge');
  // A shifted picture draws the Bridge without a look at the frame. Beside the frame it has no name.
  camera.setViewOffset(1280, 720, 1, 0, 1280, 720);
  assert.match(named(opening), bridge);
  const eye = new Vector3(...opening), side = new Vector3(...opening.slice(3)).sub(eye).cross(new Vector3(0, 1, 0)).add(eye);
  const words = named([...eye.toArray(), ...side.toArray()]);
  assert.ok(drawRange.start + drawRange.count > bridgeStart, 'the Bridge is drawn beside the frame');
  assert.doesNotMatch(words, bridge);
});

test('A neighbour behind the disc of the Milky Way or beside the frame is not named and not counted', t => {
  // Every point of the discs is a star from a catalogue here.
  const buffers = new Map(LOCAL_GROUP_SPECS.map(spec => [spec.id, { pixels: new Uint8Array(4 * localAtlasSize(spec, true)**2).fill(255),
    catalogue: { position: Int16Array.from({ length: 900 }, (_, i) => 6000 * Math.sin(i)), light: new Uint8Array(600).fill(200) } }]));
  const scene = buildLocalGroup({ lean: true, atlasPreload: { collect: () => buffers } });
  t.after(() => scene.dispose());
  const camera = new PerspectiveCamera(45, 16 / 9, .001, 150), clouds = ['LMC', 'SMC'].map(id => NEIGHBOURS.get(id));
  const seen = (...pose) => {
    camera.position.set(...pose);
    camera.lookAt(...pose.slice(3));
    camera.updateMatrixWorld();
    scene.update(1, ...pose.slice(0, 3), camera.position.length(), camera, 720);
    scene.group.updateMatrixWorld(true);
    const { stars, classes } = proofOf(scene.group, camera), sentence = classes.map(({ sentence }) => sentence).join(' ');
    for (const { name } of clouds) assert.ok(classesOf(scene.group, camera).get(scene.group.getObjectByName(name).children[0]), name + ' keeps a class');
    return { sentence, stars, counted: clouds.map(({ name }) => stars.includes('in the ' + name)), hidden: clouds.map(({ centre }) => behindDisc(camera.position, centre)) };
  };
  // The first view of the Milky Way in Explore: both Clouds and Sagittarius stand behind the disc.
  const opening = seen(.62, 1.18, 1.48, 0, 0, 0);
  assert.deepEqual([opening.hidden, opening.counted, opening.sentence, opening.stars], [[true, true], [false, false], '', '']);
  // From the side the disc is a thin line, and both stand below it.
  const side = seen(0, .4, 7, 0, -1.4, -1);
  assert.deepEqual([side.hidden, side.counted], [[false, false], [true, true]]);
  assert.match(side.sentence, /neighbouring galaxies/);
  // Turned to the right from the stop at the Clouds, the Large one leaves the frame and the Small one still reaches into it.
  const turned = seen(-2.55, -3.2, -4.75, -2.9, -1.7, -1.95);
  assert.deepEqual([turned.hidden, turned.counted], [[false, false], [false, true]]);
  // The rim and the thickness come from the layer of the Milky Way. From inside the disc nothing is behind it.
  const eye = (...at) => new Vector3(...at), { radius, flatten } = HOME, down = (x, y = 0) => behindDisc(eye(x, 3, 0), eye(x, -3, y));
  assert.deepEqual([down(.98 * radius), down(1.02 * radius)], [true, false]);
  const across = y => behindDisc(eye(-3, y, 0), eye(3, y, 0));
  assert.deepEqual([across(.98 * flatten), across(1.02 * flatten)], [true, false]);
  assert.equal(behindDisc(eye(-3, 0, 0), eye(-2, 0, 0)), false, 'in front of the disc');
  assert.equal(behindDisc(eye(.5, 0, 0), eye(0, -3, 0)), false, 'from inside');
});

test('A neighbour too small to be found without its name is not named', t => {
  const scene = sceneFixture(t, true), camera = new PerspectiveCamera(45, 16 / 9, .0001, 150);
  for (const { id, name, centre, radius } of DWARFS) {
    // Seen from outside the Milky Way, so that its disc hides nothing.
    const outward = centre.clone().normalize(), named = share => {
      const away = radius * camera.projectionMatrix.elements[5] / (share * LEAST);
      camera.position.copy(centre).addScaledVector(outward, away);
      camera.up.set(0, Math.abs(outward.y) > .9 ? 0 : 1, Math.abs(outward.y) > .9 ? 1 : 0);
      camera.lookAt(centre);
      camera.updateMatrixWorld();
      scene.update(1, ...camera.position.toArray(), camera.position.length(), camera, 720);
      scene.group.updateMatrixWorld(true);
      const mesh = scene.group.children.find(object => object.isMesh && object.userData.shows?.(camera)?.key === id), layer = mesh.userData.shows(camera);
      assert.equal(layer.least, LEAST, id);
      // Alone with its own stars, so that no other galaxy speaks.
      return proofOf(mesh.parent, camera, new Map([[{ ...layer, light: 1, centre: mesh.getWorldPosition(new Vector3()) }, [mesh]]])).classes.length > 0;
    };
    assert.deepEqual([.9, 1.1].map(named), [false, true], name);
  }
});

test('A neighbour counts the stars that it draws from a catalogue', () => {
  const words = (...all) => starsOf(all.map(([name, points]) => neighbour(name, points)));
  assert.equal(words(['Andromeda', { drawn: 0 }]), '');
  assert.equal(words(['Andromeda', { drawn: 900 }]), 'The stars here are generated.');
  assert.equal(words(['Large Magellanic Cloud', { drawn: 17600, known: 17600 }]), 'Gaia stars: 17,600 in the Large Magellanic Cloud.');
  assert.equal(words(['Large Magellanic Cloud', { drawn: 17600, known: 17400 }], ['Andromeda', { drawn: 900 }]),
    'Gaia stars: 17,400 in the Large Magellanic Cloud. All other stars here are generated.');
});

test('Sagittarius keeps its measured half-light axis and only brightens in a close view aimed at it', t => {
  const scene = sceneFixture(t, true);
  const camera = new PerspectiveCamera(86, .46, .001, 150);
  const host = DWARFS.find(s => s.id === 'SGR_D');
  const body = scene.group.getObjectByName(host.name);
  assert.equal(body.scale.x, host.radius);
  assert.ok(Math.abs(host.radius * GALAXY_RADIUS_LY / LY_PER_PC - 2587) < 1e-8);
  const light = (position, height, target = host.centre) => {
    const eye = new Vector3(...position);
    camera.position.copy(eye);
    camera.lookAt(target);
    scene.update(1, ...eye.toArray(), eye.length(), camera, height);
    return body.material.uniforms.uStrength.value;
  };
  const far = [.62, -1.67, 2.55];
  const wide = light(far, 852);
  assert.equal(wide, light(far, 3408));
  assert.ok(light(neighbourView('SGR_D').slice(0, 3), 852) > 5 * wide);
  // Beside the bright disc in an edge-on view it keeps its low surface brightness.
  const side = [-2.27, .063, .17];
  assert.ok(host.centre.distanceTo(new Vector3(...side)) < 8 * host.radius);
  assert.equal(light(side, 852, new Vector3()), wide);
  // The Milky Way in the centre, with the dwarf ten degrees beside it and close by.
  const beside = [-2.27, -.45, .17];
  assert.ok(host.centre.distanceTo(new Vector3(...beside)) < 8 * host.radius);
  assert.equal(light(beside, 852, new Vector3()), wide);
  // The centre ray has to cross the half-light ellipse, along either axis.
  for (const [axis, extent] of [[host.basis.x, 1], [host.basis.y, 1 - host.ellipticity]]) {
    const at = k => {
      const eye = host.centre.clone().addScaledVector(host.basis.z, 6 * host.radius);
      return light(eye.toArray(), 852, host.centre.clone().addScaledVector(axis, k * extent * host.radius));
    };
    assert.ok(at(.5) > 5 * wide);
    assert.equal(at(1.02), wide);
    assert.equal(at(-1.02), wide);
  }
  // Nor does it brighten behind the viewer.
  const eye = host.centre.clone().addScaledVector(host.basis.z, 6 * host.radius);
  assert.equal(light(eye.toArray(), 852, eye.clone().multiplyScalar(2).sub(host.centre)), wide);
  // Just outside the half-light surface the line behind the viewer still crosses it. Panning away stays dark.
  const { x, z } = host.basis, close = host.centre.clone().addScaledVector(x, 1.01 * host.radius);
  for (let i = 0; i <= 40; i++) {
    const turn = Math.PI * i / 40;
    const out = close.clone().addScaledVector(x, Math.sin(turn)).addScaledVector(z, Math.cos(turn));
    assert.equal(light(close.toArray(), 852, out), wide, `pan ${i}`);
  }
  assert.ok(light(close.toArray(), 852) > 5 * wide);
});

test('Beside real stars the neighbours keep their light and lose their generated points', t => {
  const scene = sceneFixture(t, true), camera = new PerspectiveCamera(40, 1.6, .001, 150);
  const lmc = LOCAL_GROUP_SPECS[0], eye = lmc.centre.clone().addScaledVector(lmc.basis.z, 6 * lmc.radius), disc = scene.group.getObjectByName(lmc.name);
  const satellites = scene.group.getObjectByName('Satellite spheroidals and the Magellanic Bridge').material.uniforms.uStars;
  camera.position.copy(eye); camera.lookAt(lmc.centre); camera.updateMatrixWorld();
  const seen = resolved => {
    scene.update(1, ...eye.toArray(), eye.length(), camera, 852, resolved);
    return [disc.visible, disc.children.filter(c => c.visible && c.isMesh).length > 0, disc.children.some(c => c.visible && c.isPoints), satellites.value > 0];
  };
  assert.deepEqual(seen(), [true, true, true, true]);
  assert.deepEqual(seen(false), [true, true, false, false]);
  assert.deepEqual(seen(), [true, true, true, true]);
});

test('Sagittarius follows the ray through the middle of the picture, also in a shifted frustum', t => {
  const scene = sceneFixture(t, true);
  const camera = new PerspectiveCamera(40, 1.6, .001, 150);
  const host = DWARFS.find(s => s.id === 'SGR_D');
  const strength = scene.group.getObjectByName(host.name).material.uniforms.uStrength;
  const eye = host.centre.clone().addScaledVector(host.basis.z, 6 * host.radius);
  camera.position.copy(eye);
  const lit = target => {
    camera.lookAt(target);
    camera.updateMatrixWorld();
    scene.update(1, ...eye.toArray(), eye.length(), camera, 852);
    return strength.value;
  };
  const away = host.centre.clone().addScaledVector(host.basis.x, 4 * host.radius);
  const bright = lit(host.centre), wide = lit(away);
  assert.ok(bright > 5 * wide);
  const shifts = {
    view: () => camera.setViewOffset(1600, 1000, 640, 0, 1600, 1000),
    film: () => { camera.filmOffset = 14; camera.updateProjectionMatrix(); }
  };
  for (const [name, shift] of Object.entries(shifts)) {
    shift();
    // The optical axis meets the companion, the middle of the picture passes beside it.
    assert.equal(lit(host.centre), wide, name);
    const middle = () => new Vector3(0, 0, .5).unproject(camera).sub(eye).normalize();
    // Turn the camera until the middle of the picture lies on the companion.
    const axis = host.centre.clone().sub(eye).normalize(), target = host.centre.clone();
    for (let i = 0; i < 30; i++) target.sub(middle().sub(axis).multiplyScalar(6 * host.radius)) && lit(target);
    assert.ok(middle().angleTo(axis) < 1e-4, name);
    assert.ok(Math.abs(lit(target) - bright) < 1e-6, name);
    camera.clearViewOffset();
    camera.filmOffset = 0;
    camera.updateProjectionMatrix();
  }
});

// The application around the clouds: the end of its frame and the way to a saved picture, as they stand in the source.
const engineText = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const between = (first, after) => { const i = engineText.indexOf(first), j = engineText.indexOf(after, i + 1); assert.ok(i >= 0 && j > i, first); return engineText.slice(i, j); };
function cloudStand(t, options = {}) {
  let clock = 1000, settledView = false;
  const scene = buildLocalGroup({ lean: true, now: () => clock, ...options });
  t.after(() => scene.dispose());
  const camera = new PerspectiveCamera(52, 16 / 9, .001, 5000), stage = {}, saved = [];
  const state = { gate: false, resting: false, activeSceneKey: 'cosmic', mode: 'free', isPaused: false, dragging: false };
  const cosmic = { galaxyRefining: false, sharpenNeighbours: value => scene.sharpen(value), settleNeighbours: () => scene.settle(), get galaxySettled() { return settledView; } };
  const end = new Function('gate', 'resting', 'activeSceneKey', 'mode', 'isPaused', 'dragging', 'cosmic', 'stage', 'camera', 'proof', between('    const quiet=resting', '    still.update('));
  const share = (id = 'LMC') => {
    const { name } = LOCAL_GROUP_SPECS.find(s => s.id === id);
    return scene.group.children.find(c => c.name === name).children.find(c => c.isMesh).material.uniforms.uShare.value;
  };
  const stand = {
    scene, camera, stage, state, share,
    // The view turns around a galaxy, seen from a distance in its radii. The angle is in radians.
    look(id, radii, angle = 0) {
      const { centre, radius } = LOCAL_GROUP_SPECS.find(s => s.id === id);
      camera.position.set(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(radii * radius).add(centre);
      camera.lookAt(centre); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    },
    frame(ms = 16) {
      clock += ms;
      if (state.activeSceneKey === 'cosmic') scene.update(1, ...camera.position.toArray(), camera.position.length(), camera, 1080);
      end(...Object.values(state), cosmic, stage, camera, { recede: { moving: false } });
      return share();
    },
    // Two degrees per second, as in a slow pan.
    move(frames = 30) { for (let i = 1; i <= frames; i++) { stand.look('LMC', 2, i * .0006); stand.frame(); } },
    still(ms) { for (let i = 0; i < ms; i += 16) stand.frame(); },
    save(settled) {
      settledView = settled;
      // The first draw finds out that the view has moved.
      new Function('cosmic', 'stage', 'still', 'forgetPast', between('  function savedFrame(', '\n  built();\n') + '\nsavedFrame();')(cosmic,
        { draw() { stand.frame(); settledView = false; } }, { take() { saved.push(share()); } }, () => {});
      return saved.at(-1);
    }
  };
  return stand;
}

test('the Magellanic Clouds take half of their steps in motion and all of them at rest', t => {
  const app = cloudStand(t), { share, state, stage } = app;
  app.look('LMC', 2);
  assert.equal(app.frame(), 1);
  app.move();
  assert.deepEqual(['LMC', 'SMC', 'M31', 'M33'].map(share), [.5, .5, 1, 1]);
  // Nothing changes in the short pauses of a slow drag. Then the share rises in small steps, long before the view rests.
  let last = share(), waited = 0, frames = 0;
  while (app.frame() === .5) assert.ok((waited += 16) < 700);
  assert.ok(waited > 500);
  for (; share() < 1; app.frame()) {
    assert.ok(share() > last && share() - last < .03);
    assert.equal(share('SMC'), share());
    last = share();
    assert.ok(++frames < 40);
  }
  assert.ok(frames > 15);
  assert.ok(waited + 16 * frames < 1200);
  assert.deepEqual(['LMC', 'SMC', 'M31', 'M33'].map(share), [1, 1, 1, 1]);
  // Only the full number counts as finished.
  state.resting = true;
  app.frame();
  assert.equal(stage.continuous, false);
  app.move();
  assert.equal(stage.continuous, true);
  // Nobody waits where no cloud is large in the picture.
  app.look('M31', 3); app.frame();
  app.still(640);
  assert.equal(share(), 1);
});

test('a slow drag that stops and goes does not change the steps, and the last of a glide does not hold them back', t => {
  const app = cloudStand(t);
  app.move();
  assert.equal(app.share(), .5);
  // The hand moves the view by about one pixel twice in a second.
  for (let i = 1; i < 10; i++) { app.look('LMC', 2, .018 + i * .001); for (let k = 0; k < 30; k++) assert.equal(app.frame(), .5); }
  // Less than a tenth of a pixel in all.
  for (let i = 1; i < 80; i++) { app.look('LMC', 2, .027 + 2e-5 * (1 - .9 ** i)); app.frame(); }
  assert.equal(app.share(), 1);
});

test('a still Star Map shows the Magellanic Clouds with all their steps', t => {
  const app = cloudStand(t);
  app.state.mode = 'map';
  app.move();
  assert.equal(app.share(), .5);
  app.still(1200);
  assert.equal(app.share(), 1);
  // The map never rests, so it goes on drawing.
  assert.equal(app.stage.continuous, true);
});

test('a saved picture shows the Magellanic Clouds with all their steps, also right after a movement', t => {
  for (const settled of [false, true]) {
    const app = cloudStand(t);
    app.move();
    assert.equal(app.save(settled), 1);
    // A view that had settled and has moved since the last frame is drawn twice.
    app.still(1200);
    app.look('LMC', 2, .5);
    assert.equal(app.save(settled), 1);
  }
});

test('with reduced motion the Magellanic Clouds always have all their steps', t => {
  let less = true;
  const app = cloudStand(t, { reducedMotion: () => less });
  for (let i = 0; i < 40; i++) { app.look('LMC', 2, i * .01); assert.equal(app.frame(), 1); }
  // The setting can change while the page is open.
  less = false; app.move();
  assert.equal(app.share(), .5);
  less = true;
  assert.equal(app.frame(), 1);
});

test('a click, a cut and a paused film keep all steps of the Magellanic Clouds', t => {
  const app = cloudStand(t), { state } = app;
  app.look('LMC', 2);
  state.resting = true; app.still(1200);
  // A click wakes the view for more than a second. The camera stays where it is.
  state.resting = false;
  for (let i = 0; i < 80; i++) assert.equal(app.frame(), 1);
  // A cut is one step, not a movement.
  app.look('LMC', 3, 1);
  for (let i = 0; i < 80; i++) assert.equal(app.frame(), 1);
  Object.assign(state, { mode: 'film', isPaused: true });
  app.still(1200);
  assert.equal(app.share(), 1);
  // Somebody drags it.
  state.dragging = true; app.move();
  assert.equal(app.share(), .5);
});

test('the way back from another scene opens with all steps of the Magellanic Clouds', t => {
  const app = cloudStand(t), { state } = app;
  Object.assign(state, { mode: 'film', isPaused: true });
  app.move();
  // As scene-cosmic.js does it when another scene takes the screen.
  app.scene.leave(); Object.assign(state, { activeSceneKey: 'solar', isPaused: false });
  for (let i = 0; i < 40; i++) { app.camera.position.x += 1; app.camera.updateMatrixWorld(); app.frame(); }
  // A jump straight to a paused place of the film.
  app.look('LMC', 2); Object.assign(state, { activeSceneKey: 'cosmic', isPaused: true });
  for (let i = 0; i < 10; i++) assert.equal(app.frame(), 1);
});
