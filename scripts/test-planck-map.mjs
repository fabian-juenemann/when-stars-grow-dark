// The Planck map of the oldest light: a stalled or failed download never holds up the start, a later view asks
// again, and without the map no part of the sphere is drawn. Run with node --test scripts/test-planck-map.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attempt } from '../src/optional-asset.js';

const source = readFileSync(new URL('../src/scene-cosmic.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
function section(first, after) {
  const i = source.indexOf(first), j = source.indexOf(after, i + first.length);
  assert.ok(i >= 0 && j > i, first);
  return source.slice(i, j);
}
const settle = async () => { for (let i = 0; i < 12; i++) await null; };

// The code of the scene with a loader that answers when the test says so.
function scene(t, { lean = false, maxTextureSize = 8192 } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked = [], drawn = [], uniforms = Object.fromEntries(['uCmb', 'uAlpha', 'uOutside', 'uExplore'].map(name => [name, { value: null }]));
  const T = { TextureLoader: class { loadAsync(path) { const reply = Promise.withResolvers(); asked.push({ path, ...reply }); return reply.promise; } } };
  const parts = Function('T', 'attempt', 'SITE', 'lean', 'maxTextureSize', 'invalidate', 'cmbMat', `
    let cmbTex = null, cmbPromise = null;
    const cmbMesh = {}, cmbHaloMesh = {}, obsGroup = { visible: false }, cmbHaloMat = cmbMat, survey = {}, R_CMB = 1000, clamp = v => v;
    const smooth = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
    ${section('  const closing = new AbortController();', '  let realGalVisible=false;')}
    const scene = {
      ${section('    preloadCmb: ', '    dispose() {')}
      dispose() { ${section('      if(closing.signal.aborted)return;', '      giantGeo.dispose();')} },
      look(camDistGC, explore = false) {
        const resolved = 0, showDeep = true, pure = false;
        ${section('      const obsVis = ', '        cmbMat.uniforms.uAlpha.value')}
        }
        return [obsGroup.visible && !!cmbMesh.visible, obsGroup.visible && !!cmbHaloMesh.visible];
      }
    };
    return scene;`)(T, attempt, { assetRoot: 'a/' }, lean, maxTextureSize, () => drawn.push(1), { uniforms });
  const image = name => ({ name, gone: 0, dispose() { this.gone++; } });
  const wait = async ms => { t.mock.timers.tick(ms); await settle(); };
  return { ...Object.create(null), scene: parts, asked, drawn, uniforms, image, wait };
}
// Distances of the camera in the units of the scene: Oldest Light, the Cosmic Web on the way there and the Milky Way.
const WIDE = 1500, WEB = 150, NEAR = 5;

test('A stalled image holds up the start for eight seconds and is still used when it arrives', async t => {
  const { scene: s, asked, drawn, uniforms, image, wait } = scene(t);
  let started = 'waiting';
  void s.preloadCmb().then(map => { started = map; });
  await wait(7999);
  assert.equal(started, 'waiting');
  await wait(1);
  assert.equal(started, null, 'the start goes on without the map');
  assert.deepEqual(asked.map(o => o.path), ['a/cosmos/planck-4k.webp']);
  // Neither the mapped sphere nor its halo is drawn meanwhile, and the line above the scene says why.
  assert.deepEqual(s.look(WIDE), [false, false]);
  assert.match(s.planckNote, /^Loading the Planck map/);
  assert.equal(asked.length, 1, 'the view joins the request on its way');
  const map = image('4k');
  asked[0].resolve(map);
  await settle();
  assert.deepEqual([uniforms.uCmb.value, map.gone, s.planckNote, drawn.length], [map, 0, '', 1]);
  assert.deepEqual(s.look(WIDE), [true, true]);
  assert.deepEqual(s.look(WIDE, true), [true, false], 'Explore draws no halo');
  assert.deepEqual(s.look(NEAR), [false, false]);
  assert.equal(await s.preloadCmb(), map);
  assert.equal(asked.length, 1);
});

test('A map in time reaches the start at once', async t => {
  const { scene: s, asked, image } = scene(t, { lean: true });
  const start = s.preloadCmb(), map = image('2k');
  assert.deepEqual(asked.map(o => o.path), ['a/cosmos/planck-2k.webp']);
  asked[0].resolve(map);
  assert.equal(await start, map);
});

test('After two failures the next view of the horizon asks again, but no frame does', async t => {
  const { scene: s, asked, drawn, uniforms, image, wait } = scene(t);
  const start = s.preloadCmb();
  // The large map stalls and is given up, then the small one fails.
  await wait(30000);
  assert.equal(await start, null);
  assert.deepEqual(asked.map(o => o.path.slice(-7)), ['4k.webp', '2k.webp']);
  asked[1].reject(Error('offline'));
  await settle();
  assert.equal(s.planckNote, 'The Planck map could not be loaded');
  assert.equal(drawn.length, 1, 'a scene at rest draws once more to say so');
  // An answer to a request that was given up is thrown away.
  const late = image('late');
  asked[0].resolve(late);
  await settle();
  assert.deepEqual([late.gone, uniforms.uCmb.value], [1, null]);
  assert.deepEqual(s.look(WIDE), [false, false]);
  assert.equal(asked.length, 3, 'a new view asks once more');
  asked[2].reject(Error('offline'));
  await settle();
  asked[3].reject(Error('offline'));
  await settle();
  for (let i = 0; i < 60; i++) { assert.deepEqual(s.look(WIDE), [false, false]); await settle(); }
  assert.equal(asked.length, 4, 'the same view does not repeat a failed request');
  s.look(NEAR);
  s.look(WIDE);
  const map = image('4k');
  asked[4].resolve(map);
  await settle();
  assert.deepEqual([uniforms.uCmb.value, s.planckNote], [map, '']);
  assert.deepEqual(s.look(WIDE), [true, true]);
});

test('A trip from the oldest light to the Cosmic Web and back asks for the missing map again', async t => {
  for (const explore of [false, true]) {
    const { scene: s, asked, uniforms, image, wait } = scene(t, { lean: true });
    s.look(WIDE, explore);
    assert.equal(asked.length, 1);
    asked[0].reject(Error('offline'));
    await settle();
    // The group stays on all the way, only the sphere fades out and in again.
    for (const distance of [900, 400, 300, WEB, WEB, 180]) s.look(distance, explore);
    assert.equal(asked.length, 1, 'nothing is asked for where the sphere cannot be drawn');
    for (const distance of [200, 300, 400, 900, WIDE, WIDE]) { s.look(distance, explore); await settle(); }
    assert.equal(asked.length, 2, 'the way back asks once, not in every frame');
    const map = image('2k');
    asked[1].resolve(map);
    await settle();
    assert.deepEqual([uniforms.uCmb.value, s.planckNote, s.look(WIDE, explore)[0]], [map, '', true]);
    for (const distance of [WEB, WIDE]) s.look(distance, explore);
    assert.equal(asked.length, 2, 'a map that is there is not requested again');
    await wait(1);
    t.mock.timers.reset();
  }
});

test('Choosing a view of the oldest light asks for a missing map, also from where the camera already is', () => {
  const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
  const ask = Function('which', 'cosmic', engine.match(/if\(which==='cmb'\|\|[^\n]*/)[0]);
  const asked = [];
  for (const which of ['cmb', 'observable', 'web', 'laniakea', 'nebula:M42']) ask(which, { preloadCmb: () => asked.push(which) });
  assert.deepEqual(asked, ['cmb', 'observable']);
  // It stands before the flight, and choosing the same stop again takes this way as well.
  const at = engine.indexOf("if(which==='cmb'||"), stop = engine.indexOf('async function goFreeStop');
  assert.ok(stop > 0 && at > stop && at < engine.indexOf('if(neb){', stop));
});

test('A closed scene asks for nothing more and keeps nothing', async t => {
  const { scene: s, asked, drawn, uniforms, image, wait } = scene(t);
  const start = s.preloadCmb(), late = image('late');
  s.dispose();
  assert.equal(await start, null);
  asked[0].resolve(late);
  await wait(60000);
  assert.deepEqual([late.gone, uniforms.uCmb.value, asked.length, drawn.length], [1, null, 1, 0]);
  assert.equal(await s.preloadCmb(), null);
  assert.equal(asked.length, 1);
});
