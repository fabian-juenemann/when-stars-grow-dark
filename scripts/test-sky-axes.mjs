// Run with node --test scripts/test-sky-axes.mjs. The optional pixel check uses
// the workspace copy of sharp. This test never fetches or writes any images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  CubeTexture, CubeTextureLoader, Euler, Matrix3, PerspectiveCamera, Quaternion,
  Raycaster, RepeatWrapping, Texture, TextureLoader, Vector3
} from 'three';
import { createCubemapSky } from '../../salt-engine/engine/cubemap-sky.js';
import { Panorama } from '../../salt-engine/engine/travel-camera.js';
import { planFlight, sampleFlight } from '../src/cosmic-flight.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { SOLAR_X, SOLAR_Y, SOLAR_Z, GALAXY_RADIUS_LY, equToGal, galToGalaxyUnits } = await import('../src/config.js');
const { buildNebulaeGroup, DEEP_SKY_NEBULAE } = await import('../src/scene-nebulae.js');
const { buildLocalGroup, localAtlasSize, NEIGHBOURS, LOCAL_GROUP_SPECS } = await import('../src/local-group.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const engine = read('../src/engine.js');
const sun = new Vector3(SOLAR_X, SOLAR_Y, SOLAR_Z);
const rad = Math.PI / 180;
const wrap = a => Math.atan2(Math.sin(a * rad), Math.cos(a * rad)) / rad;
const separation = (a, b) => Math.atan2(a.clone().cross(b).length(), a.dot(b)) / rad;
const camera = () => new PerspectiveCamera(52, 1, 3e-7, 2800);
const place = row => new Vector3(row.x, row.y, row.z);
const axis = (object, index) => new Vector3().setFromMatrixColumn(object.matrixWorld, index).normalize();

// Independent ICRS reference from https://github.com/liberfa/erfa/blob/master/src/icrs2g.c
// World axes are minus Galactic X, Galactic Z and Galactic Y. East is left
// when equatorial north is up. Angles on the sky increase east from north.
const rotation = new Matrix3().set(
   .0548755604162154,  .8734370902348850, .4838350155487132,
  -.8676661490190047, -.1980763734312015, .4559837761750669,
   .4941094278755837, -.4448296299600112, .7469822444972189
);
function world(ra, dec) {
  const a = ra * rad, d = dec * rad;
  return new Vector3(Math.cos(a) * Math.cos(d), Math.sin(a) * Math.cos(d), Math.sin(d)).applyMatrix3(rotation);
}
function positionAngle(v, ra, dec) {
  const north = world(ra, dec + 90), east = world(ra + 90, 0);
  return Math.atan2(v.dot(east), v.dot(north)) / rad;
}

// SIMBAD J2000 through CDS Sesame, fields jradeg and jdedeg, 19 December 2026.
// Append the URL encoded name to https://cds.unistra.fr/cgi-bin/nph-sesame/-oxp/SNV?
// https://cdsarc.cds.unistra.fr/doc/sesame.htx
// These reference stars are independent of the study sample.
const stars = [
  ['Betelgeuse', 88.79293899, 7.407064],   ['Vega', 279.23473479, 38.78368896],
  ['Canopus', 95.98795783, -52.69566138],   ['Sirius', 101.28715533, -16.71611586],
  ['Altair', 297.6958273, 8.8683212],   ['Aldebaran', 68.98016279, 16.50930235],
  ['Deneb', 310.35797975, 45.28033881],   ['Rigel', 78.63446707, -8.20163836],
  ['Polaris', 37.95456067, 89.26410897],   ['Antares', 247.35191542, -26.43200261],
  ['Arcturus', 213.91530029, 19.18240916],   ['Alnitak', 85.18969443, -1.94257359],
  ['Alnilam', 84.05338894, -1.20191914],   ['Mintaka', 83.00166706, -0.29909511],
  ['Procyon', 114.82549791, 5.22498756],   ['Regulus', 152.09296244, 11.96720878],
  ['Capella', 79.17232794, 45.99799147],   ['Spica', 201.29824736, -11.16131949],
  ['Achernar', 24.42852283, -57.23675281],   ['Pollux', 116.32895777, 28.02619889],
  ['Alpha Cen', 219.90208333, -60.83397222],   ['Gacrux', 187.79149838, -57.11321346],
  ['Mimosa', 191.93028656, -59.688772],   ['Alcyone', 56.8711523, 24.10513565],
  ['Dubhe', 165.93196467, 61.75103469],   ['Scheat', 345.94357275, 28.08278712],
  ['Enif', 326.04648391, 9.87500865],   ['Alphard', 141.8968446, -8.65859953],
  ['Denebola', 177.26490976, 14.57205806],   ['Alpheratz', 2.09691619, 29.09043112],
  ['Fomalhaut', 344.41269272, -29.62223703]
];

test('Sky Direction centres the published bearing from the Sun on arrival and on a direct cut', t => {
  // Guard the production call sites that are private to the WebGL scene.
  assert.match(engine, /equToGal\(direction\.raDeg,\s*direction\.decDeg\)\s*;\s*moveCosmic\(SOLAR_X,\s*SOLAR_Y,\s*SOLAR_Z,\s*\.\.\.galToGalaxyUnits\(l,\s*b,\s*GALAXY_RADIUS_LY\)\)/);
  assert.match(engine, /camera\.lookAt\(tx, ty, tz\);\s*freeEuler\.setFromQuaternion\(camera\.quaternion, 'YXZ'\);\s*freeEuler\.z = 0/);
  const fields = JSON.parse(read('../research-landmarks.json'));
  const all = [
    ...fields.map(row => [row.title, row.raDeg, row.decDeg]),
    ...DEEP_SKY_NEBULAE.map(row => [row.id, row.ra_deg, row.dec_deg]), ...stars
  ];
  const cam = camera(), euler = new Euler(0, 0, 0, 'YXZ');
  const start = new Vector3(15, -3, 32);
  let worst = 0;
  for (const [title, ra, dec] of all) {
    const expected = world(ra, dec);
    const [l, b] = equToGal(ra, dec);
    const aim = new Vector3(...galToGalaxyUnits(l, b, GALAXY_RADIUS_LY));
    const flight = planFlight(start, new Euler(.31, -2, 0, 'YXZ'), sun, aim);
    sampleFlight(flight, 1, cam.position, euler);
    assert.ok(cam.position.equals(sun), title);
    cam.quaternion.setFromEuler(euler);
    const glide = separation(cam.getWorldDirection(new Vector3()), expected);
    cam.lookAt(aim);
    euler.setFromQuaternion(cam.quaternion, 'YXZ');
    euler.z = 0;
    cam.quaternion.setFromEuler(euler);
    const cut = separation(cam.getWorldDirection(new Vector3()), expected);
    worst = Math.max(glide, cut, worst);
    assert.ok(worst * 3600 < .001, title);
  }
  t.diagnostic(fields.length + ' field directions and ' + (all.length - fields.length) +
    ' controls, largest pointing difference ' + (worst * 3600).toFixed(6) + ' arcsec. This tests bearings only.');
});

test('The separate Solar System sky frame carries ecliptic north to +Y and the equinox to +X', () => {
  // J2000 mean obliquity from https://github.com/liberfa/erfa/blob/master/src/obl80.c
  const values = engine.match(/GAL_TO_ECLIPTIC_QUAT\s*=\s*new T\.Quaternion\(([^)]+)\)/)[1];
  const q = new Quaternion(...values.split(',').map(Number));
  assert.ok(Math.abs(q.length() - 1) < 1e-6);
  assert.ok(separation(world(0, 0).applyQuaternion(q), new Vector3(1, 0, 0)) < .001);
  assert.ok(separation(world(270, 90 - 84381.448 / 3600).applyQuaternion(q), new Vector3(0, 1, 0)) < .001);
});

// Sample the same six faces as the shader. Table 3.21 in OpenGL ES 3.0.6
// https://registry.khronos.org/OpenGL/specs/es/3.0/es_spec_3.0.withchanges.pdf#page=164
function cubeUV({ x, y, z }) {
  const max = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
  const [face, s, t] = Math.abs(x) === max ? (x > 0 ? [0, -z, -y] : [1, z, -y])
    : Math.abs(y) === max ? (y > 0 ? [2, x, z] : [3, x, -z])
    : z > 0 ? [4, x, -y] : [5, -x, -y];
  return [face, .5 + .5 * s / max, .5 + .5 * t / max];
}
function peak(data, w, h, u, v) {
  const x = u * w - .5, y = v * h - .5;
  let intensity = -1, offset = Infinity;
  for (let j = Math.round(y) - 3; j <= Math.round(y) + 3; ++j) {
    for (let i = Math.round(x) - 3; i <= Math.round(x) + 3; ++i) {
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const light = data[i + j * w], d = Math.hypot(i - x, j - y);
      if (light > intensity || (light === intensity && d < offset)) {
        intensity = light;
        offset = d;
      }
    }
  }
  return { intensity, offset };
}

test('Both sky textures place real stellar peaks on the expected side of each axis', async t => {
  // NASA SVS 4851, corrected Galactic projection, 4 January 2021.
  // https://science.nasa.gov/svs/deep-star-maps-2020/
  // Check real SphereGeometry triangle interpolation, including the flipped
  // decoder rows. A direct longitude formula alone would miss a mesh flip.
  const bank = read('../../salt-engine/engine/image-bank.js');
  assert.match(bank, /imageOrientation:\s*'flipY'/);
  assert.match(bank, /texture\.flipY\s*=\s*false/);
  assert.match(engine, /skyMap\.repeat\.set\(-1, 1\);\s*skyMap\.offset\.set\(1, 0\)/);
  assert.match(engine, /new Panorama\(skyMap, \{ pitch: 0, yaw: Math\.PI, roll: 0 \}\)/);
  const map = new Texture();
  map.wrapS = RepeatWrapping;
  map.repeat.set(-1, 1);
  map.offset.set(1, 0);
  map.flipY = false;
  map.updateMatrix();
  const fallback = new Panorama(map, { pitch: 0, yaw: Math.PI, roll: 0 });
  let upgrade, files;
  t.mock.method(CubeTextureLoader.prototype, 'load', (names, ready) => {
    files = names;
    upgrade = () => ready(new CubeTexture());
  });
  const rig = createCubemapSky({ fallback, path: '../assets/sky/' });
  t.after(() => { rig.dispose(); map.dispose(); });
  const cam = camera();
  cam.position.copy(sun);
  const samples = [];
  for (const cube of [false, true]) {
    if (cube) upgrade();
    rig.set(.64).update(cam);
    rig.root.updateMatrixWorld(true);
    const mesh = rig.root.children.find(child => child.visible);
    assert.ok(mesh.position.equals(sun));
    if (cube) {
      assert.equal(mesh.material.uniforms.uCube.value.flipY, false);
      assert.match(mesh.material.vertexShader, /vDir\s*=\s*position;/);
      assert.match(mesh.material.fragmentShader, /textureCube\(uCube, normalize\(vDir\)\)/);
    }
    const inverse = mesh.getWorldQuaternion(new Quaternion()).invert();
    for (const [name, ra, dec] of stars) {
      const expected = world(ra, dec);
      if (cube) {
        const [index, u, v] = cubeUV(expected.applyQuaternion(inverse));
        samples.push({ name, index, u, v });
      } else {
        const [hit] = new Raycaster(sun, expected).intersectObject(mesh, false);
        const uv = map.transformUv(hit.uv);
        samples.push({ name, index: -1, u: uv.x, v: 1 - uv.y });
      }
    }
  }

  let sharp;
  try { ({ default: sharp } = await import('sharp')); }
  catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    t.skip('No WebP decoder. Run with sharp available to measure both sky assets.');
    return;
  }
  // One face at a time, one thread and no retained image cache.
  sharp.concurrency(1);
  sharp.cache(false);
  const results = [[], []];
  for (let index = -1; index < 6; index++) {
    const file = index < 0 ? '../vendor-media/space/galaxy-2k.webp' : '../assets/sky/' + files[index];
    const path = fileURLToPath(new URL(file, import.meta.url));
    const { data, info } = await sharp(path).greyscale().raw().toBuffer({ resolveWithObject: true });
    const check = (u, v) => peak(data, info.width, info.height, u, v);
    const targets = samples.filter(sample => sample.index === index);
    assert.ok(targets.length >= 2, file);
    for (const { name, u, v } of targets) {
      const { intensity, offset } = check(u, v);
      // Brightest pixel in a 7 by 7 box. WebP peaks are quantised. These
      // thresholds test registration of the current assets, without measuring flux.
      assert.ok(offset <= 1.6 && intensity >= (index < 0 ? 120 : 200), file + ' ' + name);
      results[Number(index >= 0)].push({
        offset, control: Math.max(check(1 - u, v).intensity, check(u, 1 - v).intensity) >= intensity
      });
    }
  }
  for (const [i, values] of results.entries()) {
    const offsets = values.map(v => v.offset).sort((a, b) => a - b);
    const matches = values.filter(v => !v.control).length;
    assert.equal(values.length, stars.length);
    assert.ok(matches >= stars.length - 2);
    t.diagnostic((i ? 'Cube' : 'Panorama') + ' measured ' + offsets.length + ' peaks, median ' +
      offsets[Math.floor(offsets.length / 2)].toFixed(2) + ' px, maximum ' + offsets.at(-1).toFixed(2) +
      ' px. ' + matches + ' peaks exceed both mirrored controls.');
  }
});

// SIMBAD centres, then position angle and inclination in degrees. The SMC has the line of nodes of its
// Cepheids and a declared inclination between that young disc and the rounder old body, see LOCAL-GROUP.md.
// Zero inclination for a satellite describes model geometry, with its observed ellipticity in the plane of the sky.
// https://arxiv.org/abs/1305.4641 (LMC, proper motions with velocities of old stars)
// https://arxiv.org/abs/1410.7588 (SMC, line of nodes)
// https://arxiv.org/abs/2508.01127 (M31)
// https://arxiv.org/abs/2507.01158 (M33)
// https://arxiv.org/abs/1204.1562 (satellites, tables 1 to 3)
// Near sides follow van der Marel et al., table 1. M33 is less certain.
// https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2012/05/STScI-01EVSRDK9HAKSRTDFGD1YE7QJ4.pdf#page=37
const centres = {
  LMC: [80.89416667, -69.75611111, 139.1, 34],
  SMC: [13.15833333, -72.80027778, 155.3, 45],
  M31: [10.68470833, 41.26875, 37.5, 77.5],
  M33: [23.46206906, 30.66017511, 22, 54],
  M32: [10.67427, 40.86517, 159, 0],
  M110: [10.09190515, 41.68541867, 28, 0],
  NGC147: [8.3005, 48.50873889, 25, 0],
  NGC185: [9.74141668, 48.33750997, 35, 0],
  SGR_D: [283.8292, -30.5453, 102, 0],
  FORNAX_D: [39.99708333, -34.44916667, 41, 0],
  SCULPTOR_D: [15.03916667, -33.70888889, 99, 0]
};
const knots = {
  LMC: ['30 Doradus', 84.67665, -69.10093333],
  SMC: ['NGC 346', 14.76833333, -72.1775],
  M31: ['NGC 206', 10.14083333, 40.73944444],
  M33: ['NGC 604', 23.63375, 30.78361111]
};

test('The actual Local Group meshes preserve the line of nodes, near side and handedness', t => {
  // Avoid generating full atlases. Uniform data keeps the real volume shader,
  // instance transforms and texture upload convention without a WebGL context.
  const atlases = new Map(LOCAL_GROUP_SPECS.map(s =>
    [s.id, { pixels: new Uint8Array(4 * localAtlasSize(s, true) ** 2).fill(255), catalogue: null }]));
  const local = buildLocalGroup({ lean: true, atlasPreload: { collect: () => atlases } });
  t.after(() => local.dispose());
  local.group.updateMatrixWorld(true);
  const distances = [], offsets = [];
  for (const [id, [ra, dec, pa, inclination]] of Object.entries(centres)) {
    const s = NEIGHBOURS.get(id), mesh = local.group.getObjectByName(s.name);
    const line = mesh.getWorldPosition(new Vector3()).sub(sun).normalize();
    const x = axis(mesh, 0), y = axis(mesh, 1), z = axis(mesh, 2);
    const arcmin = 60 * separation(line, world(ra, dec));
    distances.push(id + ' ' + arcmin.toFixed(3));
    // The SMC has no unique optical centre. This is a direction check only.
    assert.ok(arcmin < (id === 'SMC' ? 2 : .2), id);
    assert.ok(x.clone().cross(y).dot(z) > .999999999, id);
    assert.ok(Math.abs(line.dot(x)) < 1e-8, id);
    // North turns by 0.03 degrees between the two centres in use for the SMC.
    const fine = id === 'SMC' ? .04 : .01;
    assert.ok(Math.abs(wrap(positionAngle(x, ra, dec) - pa)) < fine, id);
    assert.ok(Math.abs(separation(z, line) - inclination) < .001, id);
    if (inclination) {
      assert.ok(y.dot(line) < 0 && Math.abs(wrap(positionAngle(y, ra, dec) - pa + 90)) < fine, id);
    }
    if (!knots[id]) continue;
    const [label, targetRa, targetDec] = knots[id];
    const { x: u, y: v, width } = s.complex;
    const volume = mesh.children.find(obj => obj.material?.uniforms?.uDisc);
    assert.equal(volume.material.uniforms.uDisc.value.flipY, false);
    assert.match(volume.material.fragmentShader, /textureLod\(uDisc,\s*\.5\s*\+\s*\.5\s*\*\s*p\.xy,/);
    // Compare the centre of the modelled star forming region after the
    // renderer's bend. This does not measure a flux peak or infer its depth.
    const height = s.bend * (u*u + v*v - .18) * (.74*u - .67*v);
    const knot = mesh.localToWorld(new Vector3(u, v, height)).sub(sun);
    const error = separation(knot, world(targetRa, targetDec));
    const spread = Math.atan2(s.radius * width, knot.length()) / rad;
    assert.ok(error < spread * .35, label);
    offsets.push(label + ' ' + (error * 3600).toFixed(1));
  }
  t.diagnostic('Centre differences in arcminutes, ' + distances.join(', ') + '.');
  t.diagnostic('Modelled knots in arcseconds from SIMBAD, ' + offsets.join(', ') + '.');
  // Local Group opacity is a separate artistic decision from positioning.
  const fade = engine.match(/localGroupOp:\s*smooth\(([\d.]+),\s*([\d.]+),\s*freePos\.length\(\)\)/);
  if (fade && sun.length() < +fade[1]) t.diagnostic('The current Explore fade hides these models at the Sun.');
});

// North left of the vertical is positive. See NEBULAE.md for the matching
// image pages and crop registrations. The entries use the ESA/Hubble,
// ESA/Webb or Spitzer orientation, with finer angles from the JPEG XMP.
// Crops retain the parent image axes to the precision of this diagnostic.
const northLeft = {
  'crab.webp': 0, 'helix.webp': .42, 'ring.webp': .049628, 'twinjet.webp': 92.9,
  'orion.webp': 0, 'carina.webp': -102.984952, 'cateye.webp': 144.64,
  'hourglass.webp': -155.44, 'bubble.webp': 33.58, 'pillars.webp': 35.06
};

function footprint(mesh, cam) {
  const project = (x, y) => new Vector3(x, y, 0).applyMatrix4(mesh.matrixWorld).project(cam).setZ(0);
  const x = project(.4, 0).sub(project(-.4, 0));
  const y = project(0, .4).sub(project(0, -.4));
  return {
    centre: project(0, 0), width: x.length() / .8,
    ratio: x.length() / y.length(), skew: x.dot(y) / (x.length() * y.length()),
    handed: x.cross(y).z
  };
}

test('Explore preserves the celestial orientation, image parity and shape with one layer', t => {
  t.mock.method(TextureLoader.prototype, 'load', (url, ready) => ready(new Texture()));
  const layers = buildNebulaeGroup();
  t.after(() => layers.dispose());
  layers.prefetch();
  const cam = camera(), north = new Vector3(0, 1, 0);
  const hidden = [];
  let maxSkew = 0, maxStretch = 0, maxShift = 0, maxRoll = 0, maxPan = 0;
  function refresh() {
    cam.updateMatrixWorld();
    layers.update(1, cam, ...cam.position.toArray(), true);
    layers.group.updateMatrixWorld(true);
  }
  for (const { spec: s, front, back, anchor } of layers.items) {
    // The flip in the shader undoes the top-first upload. Check the actual
    // geometry as well, so two accidental inversions cannot pass unnoticed.
    assert.equal(front.mat.uniforms.uMap.value.flipY, false);
    assert.match(front.mat.vertexShader, /vec2\(uv\.x,\s*1\.0\s*-\s*uv\.y\)/);
    const { uv, position } = front.mesh.geometry.attributes;
    for (let i = 0; i < uv.count; ++i) {
      assert.equal(uv.getX(i), position.getX(i) + .5);
      assert.equal(uv.getY(i), position.getY(i) + .5);
    }
    const centre = place(s), out = sun.clone().sub(centre).normalize();
    assert.ok(separation(out.clone().negate(), world(s.ra_deg, s.dec_deg)) < .000001);
    // Independent image axes. With north up, east lies to the left. If
    // north is left of vertical, the photograph's own top points west.
    const theta = northLeft[s.file] * rad;
    const n = world(s.ra_deg, s.dec_deg + 90), e = world(s.ra_deg + 90, 0);
    const up = n.clone().multiplyScalar(Math.cos(theta)).addScaledVector(e, -Math.sin(theta));
    const right = n.clone().multiplyScalar(-Math.sin(theta)).addScaledVector(e, -Math.cos(theta));
    cam.position.copy(sun);
    cam.lookAt(centre);
    refresh();
    if (!anchor.visible) hidden.push(s.shortId);
    else assert.ok(separation(axis(front.mesh, 1), up) < .000001, s.id);
    // Keep the solar bearing while approaching, as in goFreeStop.
    const reach = s.widthUnits / (1.46 * Math.tan(cam.fov * rad / 2));
    for (const angle of [0, 45, 90, 180]) {
      cam.position.copy(centre).addScaledVector(out.clone().applyAxisAngle(north, angle * rad), reach);
      cam.lookAt(centre);
      refresh();
      assert.ok(anchor.visible && front.mesh.visible && !back.mesh.visible, s.id);
      assert.equal(back.mat.uniforms.uOpacity.value, 0);
      const f = footprint(front.mesh, cam);
      assert.ok(f.handed > 0 && f.centre.length() < 1e-8, s.id);
      maxSkew = Math.max(maxSkew, Math.abs(f.skew));
      maxStretch = Math.max(maxStretch, Math.abs(f.ratio - 1));
      if (angle !== 0) continue;
      maxRoll = Math.max(maxRoll, separation(axis(front.mesh, 0), right), separation(axis(front.mesh, 1), up));
      // Transport the original image axes into a panned and rolled view.
      // The hidden second plane retains its Story offset for comparison.
      cam.rotateY(18 * rad);
      cam.rotateZ(.19);
      refresh();
      assert.ok(!back.mesh.visible, s.id);
      const move = new Quaternion().setFromUnitVectors(out, axis(cam, 2));
      maxPan = Math.max(maxPan, separation(axis(front.mesh, 1), up.clone().applyQuaternion(move)));
      const panned = footprint(front.mesh, cam), b = footprint(back.mesh, cam);
      maxShift = Math.max(maxShift, panned.centre.distanceTo(b.centre) / panned.width);
      cam.rotateY(Math.PI);
      refresh();
      assert.equal(anchor.visible, false, 'Field behind the camera, ' + s.id);
    }
  }
  assert.ok(maxRoll < .000001 && maxPan < .000001);
  assert.ok(maxSkew < 1e-8 && maxStretch < 1e-8);
  t.diagnostic('Solar bearing below the visibility threshold for ' + (hidden.join(', ') || 'none') + '.');
  t.diagnostic('Maximum numerical difference from the adopted image axes in degrees, centred ' +
    maxRoll.toExponential(2) + ', panned ' + maxPan.toExponential(2) + '.');
  t.diagnostic('At 0, 45, 90 and 180 degrees of orbit the maximum change in aspect ratio is ' +
    maxStretch.toExponential(2) + '. A camera-facing plane does not reveal a different side.');
  t.diagnostic('At 18 degrees off centre the hidden Story layer would shift by up to ' +
    (100 * maxShift).toFixed(2) + '% of the image width. Explore draws only the front image.');
});
