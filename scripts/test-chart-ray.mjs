// Offline checks for direct survey travel. No renderer or worker needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import { Group, PerspectiveCamera, Vector3 } from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const { createChartedGalaxies, displayRadius } = await import('../src/charted-galaxies.js');
const { createSurveyField } = await import('../src/survey-field.js');
hooks.deregister();

const layer = new Group();
const survey = createSurveyField(layer, 'fixture/', { details: true });
after(() => survey.dispose());
const oldFetch = globalThis.fetch;
try {
  globalThis.fetch = async path => {
    assert.match(path, /^fixture\/[\w-]+\.bin$/);
    const b = readFileSync(new URL('../assets/cosmos/' + path.slice(8), import.meta.url));
    return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  };
  await survey.ensure();
} finally {
  globalThis.fetch = oldFetch;
}
assert.ok(survey.status.loaded && !survey.status.partial);

const w = 1280, h = 720;
function cameraAt(row, side = 0, depth = 500) {
  const c = new PerspectiveCamera(52, w / h, 1e-10, 3000);
  c.position.set(row.x + side * depth, row.y, row.z + depth);
  c.updateMatrixWorld(true);
  return c;
}
function make(t, field = survey, factory = () => null) {
  survey.draw(h, 1, 1, false, 0);
  const chart = createChartedGalaxies(new Group(), field, true, factory);
  t.after(() => chart.dispose());
  return chart;
}

test('Off-centre catalogue rays keep one seeded model and restore the initial bearing', {timeout: 10000}, async t => {
  const chart = make(t), {aim} = chart;
  for (const id of ['RGAL:1198', 'RGAL:0', 'DESI:120800', 'RGAL:63735', 'RGAL:2522']) {
    const row = chart.record(id), camera = cameraAt(row, .19);
    const original = camera.matrixWorld.clone();
    const ndc = new Vector3(row.x, row.y, row.z).project(camera);
    const hit = chart.pick(camera, (ndc.x+1)*w/2, (1-ndc.y)*h/2, w, h, 2, true)[0];
    assert.equal(hit.catalogue + ':' + hit.index, id);
    let resolve;
    const ready = new Promise(done => { resolve = done; });
    const target = aim.acquire(row, camera, w, h, 0, resolve);
    assert.equal(target.record.id, id);
    assert(target.approaching && target.aligned && !target.centred);
    assert.equal(target.radius, displayRadius(row));
    assert(Math.abs(target.ray.length() - 1) < 1e-12);
    assert(camera.matrixWorld.equals(original));
    assert.equal(aim.acquire(chart.record(id), camera, w, h, .01, resolve), target);
    assert.equal(aim.acquire({id:'RGAL:1'}, camera, w, h, .01, resolve), null);
    assert.equal(aim.current, target);
    let time = .02;
    function move(distance, inward) {
      camera.position.copy(target.centre).addScaledVector(target.ray, -distance);
      camera.updateMatrixWorld(true);
      aim.update(true, camera, w, h, time += .1, inward, resolve);
      assert.equal(aim.current, target);
      assert.equal(chart.current, null);
    }
    move(.2 * target.radius, true);
    await ready;
    assert.equal(aim.model, target);
    assert.equal(target.record.seed, row.seed);
    if (row.nucleus) assert.equal(target.family, null);
    assert(chart.sample(camera, h) > .99);
    move(target.originDistance, false);
    assert.equal(chart.sample(camera, h), 0);
    move(target.originDistance, false);
    assert(camera.position.distanceTo(target.origin) < 1e-10);
    assert.equal(aim.model, null);
    assert(target.approaching);
    aim.releaseRay();
    assert.equal(aim.current, null);
  }
  chart.release();
  assert.equal(chart.stats.indexBytes, 0);
});

test('Late positions are usable without shapes and a pointer miss never adopts the central point', t => {
  const tables = {rgal:null, desi:null, shapes:null};
  const field = {tables, catalogueVisible:true, desiVisible:false, selected:null, select(row){ this.selected = row; }};
  const chart = make(t, field), {aim} = chart;
  const row = make(t).record('RGAL:0'), camera = cameraAt(row, .001);
  aim.update(true, camera, w, h, 0, false);
  assert.equal(aim.current, null);
  tables.rgal = survey.tables.rgal.subarray(0, 4);
  aim.update(true, camera, w, h, .2, false);
  assert.equal(aim.current?.record.id, 'RGAL:0');
  assert.equal(aim.acquire(null, camera, w, h, .2), null);
  const s = aim.acquire(undefined, camera, w, h, .2);
  assert.equal(s.record.family, null);
  assert.equal(s.record.radius, null);
  assert.equal(s.record.id, field.selected.id);
  camera.rotateY(.1);
  camera.updateMatrixWorld(true);
  aim.update(true, camera, w, h, .3, true);
  assert.equal(field.selected, null);
  assert.equal(aim.current, null);
  assert.equal(aim.acquire(undefined, camera, w, h, .4), null);
  assert.equal(aim.acquire({id:'RGAL:42'}, camera, w, h, .5), null);
  tables.desi = survey.tables.desi;
  const distant = chart.record('DESI:120800'), c = cameraAt(distant, .001);
  assert.equal(aim.acquire(distant, c, w, h, .6), null);
  field.desiVisible = true;
  const nearest = chart.pick(c, w/2, h/2, w, h, 5, true)[0];
  assert.equal(nearest.catalogue, 'DESI');
  assert.equal(aim.acquire(undefined, c, w, h, .7).record.index, nearest.index);
  assert.equal(aim.acquire(distant, c, w, h, .8), null);
  assert.equal(aim.current.record.index, nearest.index);
  aim.releaseRay();
  assert.equal(aim.acquire(distant, c, w, h, .9).record.id, distant.id);
  aim.update(false);
  assert.equal(field.selected, null);
});

test('A selected DESI point survives the local fade alone and is released on exit', t => {
  const chart = make(t, survey, () => ({postMessage(){}, terminate(){}}));
  const row = chart.record('DESI:120800'), camera = cameraAt(row, -.17);
  const target = chart.aim.acquire(row, camera, w, h, 0);
  const deep = layer.children.find(p => p.geometry.attributes.position.array === survey.tables.desi);
  survey.draw(h, 1, 1, false, 0, 0, 0);
  assert(!survey.desiVisible && deep.visible);
  assert.deepEqual(deep.geometry.drawRange, {start:row.index, count:1});
  assert.equal(deep.material.uniforms.uGain.value, 0);
  assert(deep.material.uniforms.uFocusGain.value > 0);
  const ray = target.ray.clone();
  for (const multiple of [1, 0, -1, -3]) {
    camera.position.copy(target.centre).addScaledVector(ray, -multiple * target.radius);
    camera.updateMatrixWorld(true);
    chart.aim.update(true, camera, w, h, .5, true);
    assert.equal(chart.aim.current, multiple === -3 ? null : target);
  }
  assert.equal(deep.material.uniforms.uFocusRow.value, -1);
  survey.draw(h, 1, 1, false, 0, 0, 0);
  assert(!deep.visible);
  survey.draw(h, 1, 1, false, 0);
  assert.deepEqual(deep.geometry.drawRange, {start:0, count:Infinity});
});
