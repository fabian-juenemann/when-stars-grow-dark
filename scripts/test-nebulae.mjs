// Run with node --test scripts/test-nebulae.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Frustum, Matrix4, PerspectiveCamera, Quaternion, Texture, TextureLoader, Vector3 } from 'three';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (name !== '/saltkit/engine/math.js') return next(name, context);
    return { url: new URL('../../salt-engine/engine/math.js', import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z } = await import('../src/config.js');
const { DEEP_SKY_NEBULAE: fields, buildNebulaeGroup } = await import('../src/scene-nebulae.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

// Public reference, centre of the local crop in Galactic degrees, adopted
// distance in light years, angular field in arcminutes and Star Map width.
const reference = {
  M1_CRAB:          ['heic0515a',    184.5580644,  -5.7820392, 6500,    6.4116, .036],
  NGC7293_HELIX:    ['heic0307a',     36.1612382, -57.1235666, 650,    26.6447, .015],
  M57_RING:         ['heic1310b',     63.1711253,  13.9781472, 2576.64, 4.5898, .026],
  M2_9_TWINJET:     ['heic1518a',     10.8992887,  18.0558150, 4240.03,  .6873, .026],
  M42_ORION:        ['ssc2006-16a1', 208.9911263, -19.4538775, 1267.12,46.2540, .022],
  NGC3324_CARINA:   ['weic2205a',    286.1631904,   -.2005607, 7600,    4.2207, .046],
  NGC6543_CATEYE:   ['heic0414a',     96.4677388,  29.9547364, 4400,    1.1248, .030],
  MYCN18_HOURGLASS: ['opo9607a',     307.5494111,  -4.9419168, 8000,     .3736, .036],
  NGC7635_BUBBLE:   ['heic1608a',    112.2175728,    .2119647, 7100,    3.8354, .040],
  M16_PILLARS:      ['heic1501b',     16.9378347,    .7636695, 5564.23, 3.6568, .038]
};
const close = (x, y, tolerance = 1e-8) => assert.ok(Math.abs(x - y) < tolerance, x + ' differs from ' + y);
const deg = 180 / Math.PI;

test('Each calibrated field keeps its measured direction, angular size and image', () => {
  assert.deepEqual(fields.map(s => s.id), Object.keys(reference));
  const hash = createHash('sha256');
  const notes = readFileSync(new URL('../NEBULAE.md', import.meta.url), 'utf8');
  for (const s of [...fields].sort((a, b) => a.file.localeCompare(b.file))) {
    const [image, lon, lat, ly, arcmin] = reference[s.id];
    assert.equal(s.isContext, true);
    assert.equal(s.source_id, null);
    assert.ok(s.credit && s.source.includes(image));
    assert.ok(notes.includes(s.credit) && notes.includes(s.source), s.id);
    assert.ok(Number.isFinite(s.northLeftDeg) && Math.abs(s.northLeftDeg) <= 180, s.id);
    for (const link of [s.source, s.distanceSource, s.positionSource]) assert.equal(new URL(link).protocol, 'https:');
    assert.ok(s.ra_deg >= 0 && s.ra_deg < 360 && Math.abs(s.dec_deg) <= 90);
    close(s.gal_l, lon, 1e-6);
    close(s.gal_b, lat, 1e-6);
    close(s.distLy, ly, .01);
    const x = SOLAR_X - s.x, y = s.y - SOLAR_Y, z = s.z - SOLAR_Z;
    const radius = Math.hypot(x, y, z);
    close((Math.atan2(z, x) * deg + 360) % 360, lon, 1e-6);
    close(Math.asin(y / radius) * deg, lat, 1e-6);
    close(radius * GALAXY_RADIUS_LY, s.distLy);
    close(120 * deg * Math.atan2(s.widthUnits, 2 * radius), arcmin);
    close(s.fieldWidthLy, s.widthUnits * GALAXY_RADIUS_LY);
    const bytes = readFileSync(new URL('../assets/nebulae/' + s.file, import.meta.url));
    hash.update(s.file).update(bytes);
  }
  assert.equal(hash.digest('hex'), 'bb353dbd9f7b48cb9e94ee75eaeebb64ed5c7327d11e67f564aac60dfa3ab0ef',
    'Recheck the image registration when a WebP changes');
});

function mockImages(t) {
  const calls = [];
  t.mock.method(TextureLoader.prototype, 'load', (url, resolve, _, reject) => {
    calls.push({ url, resolve, reject });
  });
  t.mock.method(console, 'warn', () => {});
  const nebulae = buildNebulaeGroup();
  t.after(() => nebulae.dispose());
  return { calls, nebulae };
}

test('Explore uses one physical field and restores both original layers on changing modes', t => {
  const { calls, nebulae } = mockImages(t);
  const camera = { quaternion: new Quaternion() };
  nebulae.update(0, camera, 0, 0, 0);
  assert.equal(nebulae.loading, false);
  assert.equal(calls.length, 0);
  nebulae.update(1, camera, 0, 0, 0);
  assert.equal(nebulae.loading, true);
  nebulae.prefetch();
  assert.equal(calls.length, fields.length);
  for (const [i, job] of calls.entries()) {
    assert.equal(job.url, './assets/nebulae/' + fields[i].file);
    job.resolve(new Texture());
  }
  assert.equal(nebulae.loading, false);
  const originalRolls = [.08, -.14, .22, -.32, .12, -.06, .14, -.1, .04, 0];
  for (const [i, { spec: s, anchor, front, back }] of nebulae.items.entries()) {
    for (const explore of [false, true, false, true, false]) {
      const expected = explore ? s.widthUnits : reference[s.id][5];
      nebulae.update(1, camera, s.x, s.y, s.z + 2 * expected, explore);
      assert.ok(anchor.visible && front.mesh.frustumCulled);
      close(front.mesh.scale.x * anchor.scale.x, expected);
      assert.equal(back.mesh.visible, !explore);
      assert.equal(back.mat.uniforms.uOpacity.value > 0, !explore);
      if (!explore) {
        close(front.mesh.rotation.z, originalRolls[i]);
        close(back.mesh.rotation.z, originalRolls[i] + .05);
        close(back.mesh.position.z, -.14 * expected);
        close(back.mesh.scale.x, 1.04 * expected);
      }
    }
  }
});

test('A centred Explore approach keeps each image in view across wide and tall frames', t => {
  const { calls, nebulae } = mockImages(t);
  nebulae.prefetch();
  for (const job of calls) job.resolve(new Texture());
  const sun = new Vector3(SOLAR_X, SOLAR_Y, SOLAR_Z);
  const view = new Matrix4(), frustum = new Frustum();
  for (const ratio of [19.5 / 9, 4 / 3, 9 / 19.5]) {
    const camera = new PerspectiveCamera(fitVerticalFov(52, ratio), ratio, .0000003, 2800);
    for (const { spec, anchor, front, back } of nebulae.items) {
      const direction = sun.clone().sub(anchor.position).normalize();
      const reach = spec.widthUnits / (1.46 * Math.tan(camera.fov / (2 * deg)) * Math.min(1, ratio));
      camera.position.copy(anchor.position).addScaledVector(direction, reach);
      camera.lookAt(anchor.position);
      camera.updateMatrixWorld();
      nebulae.update(1, camera, ...camera.position.toArray(), true);
      nebulae.group.updateMatrixWorld(true);
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      assert.ok(anchor.visible && frustum.intersectsObject(front.mesh) && !back.mesh.visible, spec.id);
      const centre = anchor.position.clone().project(camera);
      close(centre.x, 0);
      close(centre.y, 0);
      for (let i = 0; i < 8; ++i) {
        const angle = i * Math.PI / 4;
        const edge = new Vector3(.495 * Math.cos(angle), .495 * Math.sin(angle), 0);
        edge.applyMatrix4(front.mesh.matrixWorld).project(camera);
        assert.ok(Math.max(Math.abs(edge.x), Math.abs(edge.y)) < .8 && Math.abs(edge.z) < 1, spec.id);
      }
    }
  }
});

test('Failed downloads settle individually and cannot keep the renderer awake', t => {
  const { calls, nebulae } = mockImages(t);
  nebulae.prefetch();
  calls[0].reject();
  calls[0].reject();
  for (const job of calls.slice(1, -1)) job.reject();
  assert.equal(nebulae.loading, true);
  calls.at(-1).reject();
  assert.equal(nebulae.loading, false);
  assert.ok(nebulae.items.every(item => !item.ready));
});

test('Free flight shows a ring where an image is missing, and the film shows none', t => {
  const { calls, nebulae } = mockImages(t);
  nebulae.prefetch();
  calls[0].reject();
  calls[1].resolve(new Texture());
  const camera = { quaternion: new Quaternion() };
  const look = (item, explore) => {
    const { spec: s, anchor, front, ring } = item;
    nebulae.update(1, camera, s.x, s.y, s.z + 2 * (explore ? s.widthUnits : s.size), explore);
    return [anchor.visible && ring.visible && ring.material.opacity > .1, anchor.visible && front.mesh.visible];
  };
  // The first image has failed, the second is there and the third is still on its way.
  assert.deepEqual(nebulae.items.slice(0, 3).map(item => look(item, true)), [[true, false], [false, true], [true, false]]);
  assert.deepEqual(nebulae.items.slice(0, 3).map(item => look(item, false)), [[false, false], [false, true], [false, false]]);
  calls[2].resolve(new Texture());
  assert.deepEqual(look(nebulae.items[2], true), [false, true]);
  // The ring lies on the visible edge of the round image.
  const { ring, front, spec } = nebulae.items[0];
  ring.geometry.computeBoundingSphere();
  close(ring.geometry.boundingSphere.radius * ring.scale.x, .45 * spec.size, 1e-6);
  close(front.mesh.scale.x, spec.size);
});

test('A silent download ends after 30 s, each visit asks again and a late image still serves', t => {
  const { calls, nebulae } = mockImages(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const camera = { quaternion: new Quaternion() }, visit = on => nebulae.update(on ? 1 : 0, camera, 0, 0, 0);
  const id = fields[0].id, first = nebulae.items[0], count = fields.length;
  nebulae.prefetch();
  for (const job of calls.slice(1)) job.resolve(new Texture());
  t.mock.timers.tick(29999);
  assert.deepEqual([nebulae.loading, nebulae.missing(id)], [true, false]);
  t.mock.timers.tick(1);
  assert.deepEqual([nebulae.loading, nebulae.missing(id), nebulae.missing(fields[1].id), nebulae.missing('sun')], [false, true, false, false]);
  // The first frame with the images is a visit. The next frames are not.
  visit(true); visit(true);
  assert.equal(calls.length, count + 1, 'only the missing image');
  assert.equal(calls.at(-1).url, calls[0].url);
  calls.at(-1).reject();
  visit(true);
  assert.deepEqual([calls.length, nebulae.missing(id)], [count + 1, true]);
  visit(false); visit(true);
  assert.equal(calls.length, count + 2);
  // The choice of the image asks as well, but never twice at a time.
  nebulae.retry(id);
  assert.equal(calls.length, count + 2);
  calls.at(-1).reject();
  nebulae.retry(id); nebulae.retry(id); nebulae.retry('sun');
  assert.equal(calls.length, count + 3);
  assert.equal(nebulae.missing(id), true, 'still missing while the request runs');
  // The first request answers at last and wins. The other image is not needed.
  const late = new Texture(), spare = new Texture(), gone = t.mock.method(spare, 'dispose');
  calls[0].resolve(late);
  assert.deepEqual([first.ready, first.front.mat.uniforms.uMap.value === late, nebulae.missing(id), nebulae.loading], [true, true, false, false]);
  calls.at(-1).resolve(spare);
  assert.deepEqual([gone.mock.callCount(), first.front.mat.uniforms.uMap.value === late, nebulae.loading], [1, true, false]);
  t.mock.timers.tick(60000);
  nebulae.retry(id); visit(false); visit(true);
  assert.deepEqual([calls.length, nebulae.missing(id)], [count + 3, false]);
});

test('The card says when the space view lacks the image and stops when it is there', () => {
  const source = readFileSync(new URL('../src/hud.js', import.meta.url), 'utf8').match(/  function updateNebulaNote[\s\S]+?\n  }\n/)[0];
  const el = { nebNote: { textContent: '', hidden: true } };
  const note = Function('el', 'activeNebula', source + 'return updateNebulaNote;');
  const update = note(el, fields[0]);
  update(id => id === fields[0].id);
  assert.match(el.nebNote.textContent, /has not arrived in the space view.+Each new visit asks for it again\./);
  assert.equal(el.nebNote.hidden, false);
  update(() => false);
  assert.deepEqual([el.nebNote.textContent, el.nebNote.hidden], ['', true]);
  note(el, null)(() => assert.fail('no card, no question'));
});

test('A synchronous loader failure leaves no outstanding work', t => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(TextureLoader.prototype, 'load', () => { throw new Error('Image unavailable'); });
  const nebulae = buildNebulaeGroup();
  nebulae.prefetch();
  assert.equal(nebulae.loading, false);
  nebulae.dispose();
});

test('Queued uploads stay active until the last attachment, including the fallback path', async t => {
  const { calls, nebulae } = mockImages(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const gate = Promise.withResolvers();
  let uploads = 0;
  nebulae.prefetch(() => ++uploads === 1 ? gate.promise : Promise.reject(new Error('Use regular upload')));
  const last = new Texture();
  calls[0].resolve(new Texture());
  for (const job of calls.slice(1, -1)) job.reject();
  calls.at(-1).resolve(last);
  assert.equal(uploads, 1);
  gate.resolve();
  await Promise.resolve();
  assert.equal(nebulae.loading, true);
  t.mock.timers.tick(34);
  await Promise.resolve();
  assert.equal(uploads, 2);
  assert.equal(nebulae.loading, false);
  const item = nebulae.items.at(-1);
  assert.ok(item.ready);
  for (const layer of [item.front, item.back]) assert.equal(layer.mat.uniforms.uMap.value, last);
});

test('A closed scene ends its limits and asks for nothing', t => {
  const { calls, nebulae } = mockImages(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  nebulae.prefetch();
  nebulae.dispose();
  t.mock.timers.tick(30000);
  assert.equal(console.warn.mock.callCount(), 0);
  nebulae.retry(fields[0].id);
  assert.equal(calls.length, fields.length);
});

test('Disposal cancels waiting uploads and releases late arrivals exactly once', async t => {
  const { calls, nebulae } = mockImages(t);
  const gate = Promise.withResolvers();
  nebulae.prefetch(() => gate.promise);
  const textures = Array.from({ length: 3 }, () => new Texture());
  const release = textures.map(tex => t.mock.method(tex, 'dispose'));
  calls[0].resolve(textures[0]);
  calls[1].resolve(textures[1]);
  nebulae.dispose();
  gate.resolve();
  await Promise.resolve();
  calls[2].resolve(textures[2]);
  nebulae.dispose();
  nebulae.update(1, null, 0, 0, 0);
  assert.ok(!nebulae.loading && !nebulae.group.visible);
  assert.ok(nebulae.items.every(item => !item.ready));
  for (const spy of release) assert.equal(spy.mock.callCount(), 1);
});
