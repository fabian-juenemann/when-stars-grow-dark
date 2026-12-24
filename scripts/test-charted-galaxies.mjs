// Run node --test scripts/test-charted-galaxies.mjs from the application directory.
// Use the actual five packed tables, the survey's own buffers and the
// worker's actual transfer list. No browser, renderer or network required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import { Euler, Frustum, Group, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { meetsView, sphereMeetsView } from '../src/view-bounds.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { planChartFlight, planFlight, sampleFlight } from '../src/cosmic-flight.js';
import { captionOf, CHANGED } from '../src/picture-caption.js';
import { FAINT } from '../src/picture-sight.js';
import { CLUSTER_POSITIONS } from '../src/cluster-positions.js';
import { HEART, readPhotos } from '../src/galaxy-photos.js';
import { JOURNEY, journeyLight, refines, rowShown } from '../src/journey-light.js';
import { LAST_SCATTER_RADIUS, scaleState } from '../src/cosmic-scale.js';
import { way } from './distance-table.mjs';

const aliases = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return {url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true};
  }
});
const { createChartedGalaxies, displayRadius, drawnLight, guideRadius, surveyPose } = await import('../src/charted-galaxies.js');
const { createSurveyField } = await import('../src/survey-field.js');
const { buildGalaxyField, galaxyParameters } = await import('../../salt-engine/engine/galaxy-field.js');
globalThis.self = {};
await import('../src/galaxy-worker.js');
aliases.deregister();

const layer = new Group();
const survey = createSurveyField(layer, 'local/', {details: true});
after(() => {
  survey.dispose();
  delete globalThis.self;
});
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async path => {
    assert.match(path, /^local\/(real-galaxies|real-clusters|2mrs-shapes|desi-bright|2mrs-ks)\.bin$/);
    const b = readFileSync(new URL('../assets/cosmos/' + path.slice(6), import.meta.url));
    return {ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)};
  };
  await survey.ensure();
} finally {
  globalThis.fetch = originalFetch;
}
assert.ok(survey.status.loaded && !survey.status.partial);
const {rgal, desi, shapes} = survey.tables;
const points = layer.children.find(c => c.geometry.attributes.position.data?.array === rgal);
const background = layer.children.find(c => c.geometry.attributes.position.array === desi);
const modes = [[1280,720], [393,852], [1688,780], [960,960]];
const origin = new Vector3();
const unit = 600 / 32767;
const close = (x, y, tolerance = 1e-8) => assert.ok(Math.abs(x - y) < tolerance, x + ' differs from ' + y);

class LocalWorker {
  jobs = [];
  stops = 0;
  postMessage(job) { this.jobs.push(structuredClone(job)); }
  terminate() { this.stops++; }
  reply(i = this.jobs.length - 1) {
    self.postMessage = (data, transfer) => this.onmessage({data: structuredClone(data, {transfer})});
    self.onmessage({data: this.jobs[i]});
  }
}
function fixture(t, lean = true) {
  survey.draw(720, 1, 1, true, 0);
  const scene = new Group(), workers = [];
  const chart = createChartedGalaxies(scene, survey, lean, () => {
    const worker = new LocalWorker();
    workers.push(worker);
    return worker;
  });
  t.after(() => {
    chart.dispose();
    survey.select(null);
  });
  return {scene, chart, workers};
}

function cameraFor(w, h) {
  return new PerspectiveCamera(fitVerticalFov(52, w / h), w / h, .0001, 19000);
}
test('manual travel resolves a measured source without steering, selecting or building the DESI index', async t => {
  const {chart,workers,scene} = fixture(t);
  const c = cameraFor(1280,720), aim = chart.aim;
  survey.draw(720,1,1,false,0);
  aim.update(false);
  assert.equal(chart.stats.indexBytes,0);
  let time = 0, ready = 0;
  for (const id of ['RGAL:1198','RGAL:1768','RGAL:1818']) {
    const row = chart.record(id), r = displayRadius(row);
    const centre = new Vector3(row.x,row.y,row.z), start = new Vector3(130,88,145);
    const back = start.clone().sub(centre).normalize();
    const update = (distance, inward) => {
      c.position.copy(centre).addScaledVector(back,distance);
      c.lookAt(centre); c.updateMatrixWorld(true);
      const before = c.matrixWorld.clone();
      aim.update(true,c,1280,720,time+=.2,inward,()=>ready++);
      c.updateMatrixWorld(true);
      assert.ok(before.equals(c.matrixWorld));
      assert.equal(aim.current.record.id,id);
      assert.equal(chart.current,null);
      assert.equal(chart.waiting,null);
      assert.equal(chart.stats.selected,null);
    };
    update(start.distanceTo(centre),true);
    assert.ok(aim.current.aligned);
    assert.ok(chart.stats.indexBytes > 0 && chart.stats.indexBytes < rgal.byteLength);
    update(12*r,false);
    await Promise.resolve();
    assert.equal(workers[0]?.jobs.length ?? 0,ready);
    update(12*r,true);
    await Promise.resolve();
    assert.equal(workers.length,1);
    assert.equal(workers[0].jobs.length,ready+1);
    workers[0].reply();
    await Promise.resolve();
    assert.equal(aim.model.record.id,id);
    assert.equal(ready,workers[0].jobs.length);
    assert.ok(chart.sample(c,720) > .99);
    c.rotateY(.31); c.updateMatrixWorld(true);
    aim.update(true,c,1280,720,time+=.2,false);
    assert.equal(aim.model.record.id,id);
    assert.ok(!aim.current.centred && !aim.current.aligned);
    assert.ok(chart.sample(c,720) > .99);
    update(r,false);
    assert.ok(chart.sample(c,720) > .99);
    assert.ok(scene.children[0].visible);
    c.position.copy(centre);
    c.rotateY(Math.PI); c.updateMatrixWorld(true);
    aim.update(true,c,1280,720,time+=.2,false);
    assert.equal(aim.model.record.id,id);
    c.position.copy(centre).addScaledVector(back,-4*r);
    c.lookAt(centre.clone().addScaledVector(back,-6*r)); c.updateMatrixWorld(true);
    aim.update(true,c,1280,720,time+=.2,true);
    assert.equal(aim.model,null);
    assert.equal(chart.sample(c,720),0);
    assert.ok(!scene.children[0].visible);
    aim.update(false);
  }
  assert.equal(ready,3);
  chart.release();
  assert.equal(chart.stats.indexBytes,0);
});

test('a near miss and an interrupted approach never install a host via a stale worker reply', async t => {
  const {chart,workers,scene} = fixture(t);
  const c = cameraFor(393,852), aim = chart.aim;
  const row = chart.record('RGAL:1198'), centre = new Vector3(row.x,row.y,row.z);
  const r = displayRadius(row), focal = 426*c.projectionMatrix.elements[5];
  // A miss of only 0.2 CSS pixels is still two radii off course.
  c.position.copy(centre).add(new Vector3(2*r,0,10*r*focal));
  c.updateMatrixWorld(true);
  aim.update(true,c,393,852,0,true);
  assert.equal(aim.current.record.id,row.id);
  assert.ok(!aim.current.centred && !aim.current.aligned);
  await Promise.resolve();
  assert.equal(workers.length,0);
  c.position.copy(centre).add(new Vector3(0,0,r*focal*.7));
  c.updateMatrixWorld(true);
  let ready = false;
  aim.update(true,c,393,852,.2,true,()=>{ ready = true; });
  await Promise.resolve();
  assert.equal(workers[0].jobs.length,1);
  c.rotateY(Math.atan(3/focal)); c.updateMatrixWorld(true);
  aim.update(true,c,393,852,.4,true);
  assert.ok(aim.current.requested && !aim.current.centred && !aim.current.aligned);
  aim.update(false);
  workers[0].reply();
  await Promise.resolve();
  assert.equal(ready,false);
  assert.equal(aim.current,null);
  assert.equal(scene.children.length,0);
  assert.equal(chart.current,null);
  assert.equal(chart.waiting,null);
});

test('choosing a model during a manual fly-through reuses its prepared volume', async t => {
  const {chart,workers,scene} = fixture(t);
  const c = cameraFor(1280,720), row = chart.record('RGAL:1198');
  c.position.set(row.x,row.y,row.z+displayRadius(row)*10);
  c.updateMatrixWorld(true);
  chart.aim.update(true,c,1280,720,0,true);
  await Promise.resolve();
  workers[0].reply();
  await Promise.resolve();
  const model = chart.aim.model;
  assert.ok(model);
  const prepared = await chart.prepare(row);
  assert.equal(chart.select(row,prepared),model);
  chart.aim.update(false);
  assert.equal(chart.aim.current,null);
  assert.equal(chart.current,model);
  assert.equal(workers[0].jobs.length,1);
  // A saved picture names the galaxy and its source only while the model has light and is in the frame.
  const saved = () => captionOf(scene,c,{place:'Cosmic Web'});
  scene.children[0].visible = true;
  assert.deepEqual(saved(),{slug:'',credit:'',subject:'Cosmic Web'});
  assert.ok(chart.sample(c,720)>.1);
  assert.match(saved().subject,/ RGAL:1198$/);
  assert.ok(saved().credit.startsWith('Data in this scene: '+row.source+' · Reconstructed: '));
  c.rotateY(Math.PI); c.updateMatrixWorld(true);
  assert.deepEqual(saved(),{slug:'',credit:'',subject:'Cosmic Web'});
});

function visit(chart, camera, h, pose) {
  const state = chart.current;
  const {pos, aim} = surveyPose(state, origin, camera.aspect, camera.fov, pose);
  assert.ok([...pos, ...aim].every(Number.isFinite));
  assert.ok(aim.equals(state.centre));
  const outward = pos.clone().sub(aim);
  const distance = outward.length();
  assert.ok(distance > 0);
  if (pose === 'pole') close(outward.clone().normalize().dot(state.pole), 1);
  if (pose === 'edge') assert.ok(outward.clone().normalize().dot(state.side) > .99);
  if (pose === 'earth') close(outward.clone().normalize().dot(aim.clone().normalize()), -1);
  if (pose === 'inside') assert.ok(distance < state.radius * .5);
  if (pose === 'nucleus') assert.ok(distance < state.radius * .001);
  const reach = Math.max(state.radius * (state.record.nucleus ? .00009 : .22), distance);
  camera.near = Math.max(state.radius * 1e-6, reach * .002);
  camera.position.copy(pos);
  camera.lookAt(aim);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const centre = aim.clone().project(camera);
  close(centre.x, 0, 3e-5);
  close(centre.y, 0, 3e-5);
  assert.ok(Math.abs(centre.z) < 1);
  if (!state.record.nucleus && pose !== 'inside') {
    // The bright aperture must fit even when tilted towards the viewer.
    for (let i = 0; i < 32; i++) {
      const angle = Math.PI * i / 16;
      const rim = aim.clone().addScaledVector(state.major, .7 * state.radius * Math.cos(angle))
        .addScaledVector(state.side, .7 * state.radius * Math.sin(angle)).project(camera);
      assert.ok(Math.max(Math.abs(rim.x), Math.abs(rim.y), Math.abs(rim.z)) <= 1);
    }
  }
  assert.equal(chart.sample(camera, h), 1);
  const local = state.record.catalogue === 'RGAL';
  for (const [object, selected] of [[points,local], [background,!local]]) {
    const u = object.material.uniforms;
    assert.equal(u.uFocusRow.value, selected ? state.record.index : -1);
    assert.equal(u.uResolve.value, 1);
  }
  return pos;
}

test('all 8,023 active sources use one nucleus, no host and no galaxy worker', async t => {
  const {chart, scene, workers} = fixture(t);
  const camera = cameraFor(1280,720);
  const first = chart.record('RGAL:2522');
  const prepared = await chart.prepare(first);
  chart.select(first, prepared);
  const root = scene.getObjectByName('Survey active nucleus');
  const u = root.children[0].material.uniforms;
  const paths = u.uPaths.value, grain = u.uGrain.value;
  let active = 0, quasars = 0;
  for (let i = 0; i < rgal.length / 4; i++) {
    const kind = rgal[4*i + 3] & 7;
    const nuclear = kind === 1 && shapes[4*i + 3] === 247;
    if (!nuclear && kind !== 4) continue;
    if (nuclear) active++;
    else quasars++;
    const record = chart.record('RGAL:' + i);
    assert.equal(record.nucleus, nuclear ? 'active' : 'quasar');
    assert.equal(record.family, null);
    const state = chart.select(record);
    assert.equal(state.family, null);
    const {pos} = surveyPose(state, origin, camera.aspect, camera.fov, 'nucleus');
    camera.position.copy(pos);
    assert.equal(chart.sample(camera, 720), 1);
    assert.ok(root.visible);
    assert.equal(u.uPaths.value, paths);
    assert.equal(u.uGrain.value, grain);
    assert.ok(u.uDistance.value >= 24 && Number.isFinite(u.uDistance.value));
    assert.ok(u.uExtent.value > 0 && u.uExtent.value <= 2.5 * u.uDistance.value);
    close(u.uView.value.length(), 1);
    assert.equal(points.material.uniforms.uFocusRow.value, i);
  }
  assert.deepEqual([active,quasars], [23,8000]);
  assert.equal(scene.children.length, 1);
  assert.equal(chart.stats.atlasBytes + chart.stats.pointBytes, 0);
  assert.equal(workers.length, 0);
  for (const id of ['RGAL:2522','RGAL:63735']) {
    chart.select(chart.record(id));
    for (const [w,h] of modes) {
      const cam = cameraFor(w,h);
      for (const pose of ['approach','earth','pole','edge','nucleus']) {
        visit(chart, cam, h, pose);
        assert.ok(root.visible);
        assert.ok(u.uPixel.value > 0 && u.uExtent.value > 0);
        assert.ok(u.uDisc.value > 0 || u.uPoint.value > 0);
      }
    }
  }
  let released = 0;
  for (const map of [paths,grain]) map.addEventListener('dispose', () => released++);
  chart.clear();
  chart.release();
  assert.equal(released, 2);
  assert.equal(scene.children.length, 0);
});

test('one stellar volume, one worker and the selected measured axes survive angle changes', async t => {
  const {chart, scene, workers} = fixture(t, false);
  let host;
  for (const id of ['RGAL:871','RGAL:874','RGAL:875','RGAL:877','RGAL:72844','RGAL:26783','DESI:120800']) {
    const record = chart.record(id);
    const result = chart.prepare(record);
    assert.equal(chart.waiting, id);
    await Promise.resolve();
    assert.equal(workers.length, 1);
    workers[0].reply();
    const prepared = await result;
    assert.equal(prepared.field.seed, record.seed);
    const state = chart.select(record, prepared);
    assert.equal(state.field, undefined);
    assert.ok(state.family);
    assert.equal(state.radius, displayRadius(record));
    if (record.radius) close(.70 * state.radius, record.radius);
    if (record.major) {
      close(state.major.dot(record.major), 1);
      close(state.pole.dot(record.normal), 1);
      const c = state.centre.clone().normalize().dot(state.pole);
      close(Math.sqrt(record.thickness ** 2 + (1 - record.thickness ** 2) * c * c), record.axisRatio);
    }
    close(state.major.clone().cross(state.side).dot(state.pole), 1);
    host ??= scene.children[0];
    assert.equal(scene.children[0], host);
    assert.ok(host.position.equals(state.centre));
    assert.ok(host.quaternion.equals(state.frame));
    assert.equal(host.scale.x, state.radius);
    const jobs = workers[0].jobs.length;
    assert.equal(await chart.prepare(record), state);
    assert.equal(workers[0].jobs.length, jobs);
    for (const [w,h] of modes) {
      const camera = cameraFor(w,h);
      for (const pose of ['approach','earth','pole','edge','inside']) {
        visit(chart, camera, h, pose);
        assert.ok(host.visible);
        const visible = host.children.filter(c => c.visible);
        assert.equal(visible.length, 2);
        for (const item of visible) {
          const eye = item.material.uniforms.uEye.value;
          const local = host.worldToLocal(camera.position.clone());
          assert.ok(local.distanceTo(eye) < 1e-8);
        }
      }
    }
  }
  assert.equal(chart.stats.pointBytes, 24000 * 8);
  assert.ok(chart.stats.atlasBytes > 0);
  chart.clear();
  chart.release();
  assert.equal(chart.stats.pointBytes + chart.stats.atlasBytes, 0);
  assert.equal(workers[0].stops, 1);
  assert.equal(scene.children.length, 0);
  const record = chart.record('DESI:300016');
  const again = chart.prepare(record);
  await Promise.resolve();
  assert.equal(workers.length, 2);
  workers[1].reply();
  chart.select(record, await again);
  chart.dispose();
  chart.dispose();
  assert.equal(workers[1].stops, 1);
  assert.equal(scene.children.length, 0);
});

// Scan the packed positions independently of the picker's spatial index.
function nearest(camera, width, height, radius) {
  const pos = new Vector3(), hit = [];
  for (const [catalogue, data, stride] of [['RGAL', rgal, 4], ['DESI', desi, 3]]) {
    for (let i = 0; i < data.length; i += stride) {
      pos.fromArray(data, i).multiplyScalar(unit).applyMatrix4(camera.matrixWorldInverse);
      const depth = -pos.z;
      if (depth < .04) continue;
      pos.applyMatrix4(camera.projectionMatrix);
      if (Math.max(Math.abs(pos.x), Math.abs(pos.y), Math.abs(pos.z)) > 1) continue;
      const distPx = .5 * Math.hypot(pos.x * width, pos.y * height);
      if (distPx <= radius) hit.push({catalogue, index:i/stride, depth, distPx});
    }
  }
  return hit.sort((a,b) => a.distPx - b.distPx || a.depth - b.depth || a.index - b.index).slice(0,6);
}
const ids = rows => rows.map(r => r.catalogue + ':' + r.index);

test('the lazy index shares the survey tables and hover agrees with the combined ranked tap', t => {
  const {chart} = fixture(t);
  assert.equal(rgal.length, 97319 * 4);
  assert.equal(desi.length, 300017 * 3);
  assert.equal(chart.stats.indexBytes, 0);
  for (const id of ['RGAL:01','DESI:300017','RGAL:97319','DESI:-1','RGAL:1.0','RCLU:1',null]) {
    assert.equal(chart.record(id), null);
  }
  const camera = cameraFor(1280,720);
  camera.lookAt(1,2,-3);
  camera.updateMatrixWorld(true);
  survey.draw(720,0,0,false,0);
  assert.equal(chart.available, false);
  assert.equal(chart.pick(camera,640,360,1280,720,22).length, 0);
  assert.equal(chart.stats.indexBytes, 0);
  survey.draw(720,1,1,false,0,0,0);
  const local = chart.pick(camera,640,360,1280,720,22);
  assert.ok(local.length && local.every(row => row.catalogue === 'RGAL'));
  const nearBytes = chart.stats.indexBytes;
  assert.ok(nearBytes > 0);
  survey.draw(720,1,1,true,0);
  let allBytes;
  for (const [i,id] of ['DESI:120800','RGAL:63735','RGAL:2522'].entries()) {
    const [w,h] = modes[i];
    const c = cameraFor(w,h);
    const record = chart.record(id);
    c.lookAt(record.x, record.y, record.z);
    c.updateMatrixWorld(true);
    const expected = ids(nearest(c,w,h,22));
    const hits = ids(chart.pick(c,w/2,h/2,w,h,22));
    assert.deepEqual(hits, expected);
    assert.ok(hits.includes(id));
    assert.deepEqual(ids(chart.pick(c,w/2,h/2,w,h,22,true)), hits.slice(0,1));
    allBytes ??= chart.stats.indexBytes;
    assert.equal(chart.stats.indexBytes, allBytes);
  }
  assert.ok(allBytes > nearBytes && allBytes < 2 * 1024 * 1024);
  assert.equal(chart.stats.pointBytes, 0);
  chart.release();
  assert.equal(chart.stats.indexBytes, 0);
  assert.ok(chart.pick(camera,640,360,1280,720,22).length);
  assert.equal(chart.stats.indexBytes, allBytes);
  chart.dispose();
  assert.equal(chart.stats.indexBytes, 0);
  assert.equal(chart.available, false);
  assert.equal(chart.pick(camera,640,360,1280,720,22).length, 0);
  assert.equal(chart.stats.indexBytes, 0);
});

test('idle chart resources expire after a hover or an interrupted visit', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const {chart,scene,workers} = fixture(t,false);
  const camera = cameraFor(1280,720);
  camera.lookAt(1,2,-3);
  camera.updateMatrixWorld(true);
  chart.pick(camera,640,360,1280,720,22);
  const bytes = chart.stats.indexBytes;
  assert.ok(bytes > 0);
  chart.clear();
  t.mock.timers.tick(23999);
  chart.clear();
  assert.equal(chart.stats.indexBytes, bytes);
  t.mock.timers.tick(1);
  assert.equal(chart.stats.indexBytes, 0);

  const first = chart.record('DESI:120800');
  const preparing = chart.prepare(first);
  await Promise.resolve();
  const worker = workers[0];
  worker.reply();
  chart.select(first,await preparing);
  chart.clear();
  t.mock.timers.tick(20000);
  chart.select(first);
  t.mock.timers.tick(5000);
  assert.equal(chart.current.record.id, first.id);
  assert.equal(worker.stops, 0);
  assert.ok(chart.stats.pointBytes && chart.stats.atlasBytes);
  chart.clear();
  const pending = chart.prepare(chart.record('RGAL:871'));
  await Promise.resolve();
  chart.cancel();
  // A late worker response must not reselect the cancelled visit.
  worker.onmessage({data: {id: worker.jobs.at(-1).id}});
  assert.equal(await pending, null);
  t.mock.timers.tick(24000);
  assert.equal(chart.current, null);
  assert.equal(scene.children.length, 0);
  assert.equal(chart.stats.pointBytes + chart.stats.atlasBytes, 0);
  assert.equal(worker.stops, 1);

  const mobile = fixture(t,true);
  const aborted = mobile.chart.prepare(first);
  await Promise.resolve();
  mobile.chart.clear();
  const request = mobile.workers[0];
  request.onmessage({data: {id: request.jobs[0].id}});
  assert.equal(await aborted, null);
  t.mock.timers.tick(9499);
  assert.equal(request.stops, 0);
  t.mock.timers.tick(1);
  assert.equal(request.stops, 1);
});

test('release invalidates a pending nucleus as well as a queued stellar volume', async t => {
  const {chart,scene,workers} = fixture(t);
  const preparing = chart.prepare(chart.record('RGAL:2522'));
  assert.equal(chart.waiting, 'RGAL:2522');
  chart.release();
  const result = await preparing;
  assert.equal(result?.record.id ?? null, null);
  assert.equal(chart.waiting, null);
  assert.equal(scene.children.length, 0);
  const next = chart.prepare(chart.record('DESI:120800'));
  await Promise.resolve();
  chart.release();
  assert.equal(await next, null);
  assert.equal(workers[0].stops, 1);
  assert.equal(chart.stats.selected, null);
});

test('prepared choices cancel cleanly and an optical nucleus replaces the host without an extra job', async t => {
  const {chart,scene,workers} = fixture(t);
  const a = chart.record('RGAL:871'), b = chart.record('RGAL:875'), c = chart.record('DESI:120800');
  const first = chart.prepare(a);
  await Promise.resolve();
  const second = chart.prepare(b);
  const final = chart.prepare(c);
  assert.equal(await first, null);
  assert.equal(await second, null);
  assert.equal(chart.waiting, c.id);
  const worker = workers[0];
  assert.equal(worker.jobs.length, 1);
  worker.reply(0);
  assert.equal(worker.jobs.length, 2);
  assert.equal(worker.jobs[1].record.seed, c.seed);
  worker.reply(1);
  const prepared = await final;
  assert.throws(() => chart.select(a, prepared), /Incorrect survey source/);
  assert.equal(chart.current, null);
  chart.select(c, prepared);
  const camera = cameraFor(1280,720);
  visit(chart, camera, 720, 'inside');
  const host = scene.children[0];
  const q = chart.record('RGAL:63735');
  const active = await chart.prepare(q);
  assert.equal(chart.current.record.id, c.id);
  chart.select(q, active);
  visit(chart, camera, 720, 'nucleus');
  const core = scene.getObjectByName('Survey active nucleus');
  assert.ok(core.visible && !host.visible);
  assert.equal(worker.jobs.length, 2);
  const returning = chart.prepare(c);
  await Promise.resolve();
  worker.reply();
  chart.select(c, await returning);
  visit(chart, camera, 720, 'edge');
  assert.ok(host.visible && !core.visible);
  assert.equal(scene.children.length, 2);
  chart.clear();
  assert.ok(!host.visible && !core.visible);
  assert.equal(background.material.uniforms.uFocusRow.value, -1);
  assert.equal(chart.stats.weight, 0);
});

test('the catalogue weight follows projected radius in both directions across a real chart flight', async t => {
  const {chart,workers} = fixture(t);
  const camera = cameraFor(1280,720);
  const from = chart.select(chart.record('RGAL:871'));
  const start = visit(chart, camera, 720, 'inside');
  const target = chart.record('DESI:120800');
  const request = chart.prepare(target);
  await Promise.resolve();
  workers[0].reply();
  const to = await request;
  const {pos:end,aim} = surveyPose(to, start, camera.aspect, camera.fov, 'pole');
  const flight = planChartFlight(start, camera.rotation, end, aim, from, to);
  assert.ok(flight.bridge && Number.isFinite(flight.duration));
  const focal = 360 * camera.projectionMatrix.elements[5];
  let reached = false, left = false, arrived = false;
  for (let i = 0; i <= 160; i++) {
    sampleFlight(flight, i/160, camera.position, camera.rotation);
    camera.updateMatrixWorld(true);
    assert.ok(camera.matrixWorld.elements.every(Number.isFinite));
    if (!reached && camera.position.distanceTo(from.centre) > 1.38 * from.radius * focal) {
      assert.equal(chart.sample(camera,720), 0);
      chart.select(target,to);
      reached = true;
    }
    const gain = chart.sample(camera,720);
    assert.ok(gain >= 0 && gain <= 1);
    if (!reached && gain > 0 && gain < 1) left = true;
    if (reached && gain > 0 && gain < 1) arrived = true;
  }
  assert.ok(reached && left && arrived);
  assert.equal(chart.stats.weight, 1);
  assert.equal(chart.current.record.id, target.id);
  for (const dir of [1,-1]) {
    let last = dir > 0 ? 0 : 1;
    for (let i = 0; i <= 120; i++) {
      const px = .5 + (dir > 0 ? i : 120 - i) * .05;
      camera.position.copy(to.centre).addScaledVector(to.pole, focal * to.radius / px);
      const next = chart.sample(camera,720);
      const diff = (next - last) * dir;
      assert.ok(diff >= -1e-10 && diff < .017);
      close(background.material.uniforms.uResolve.value, next);
      last = next;
    }
    assert.equal(last, dir > 0 ? 1 : 0);
  }
  visit(chart, camera, 720, 'approach');
  assert.equal(chart.sample(camera,720,false), 0);
  assert.equal(background.material.uniforms.uResolve.value, 0);
  assert.equal(chart.sample(camera,720,true), 1);
});

// The step of scene-cosmic.js that gives every layer its light before a frame, exactly as it stands there, with
// the real survey. Returns what the layers got: home and disc of the Milky Way, then the surveys and their marks.
function sceneLight(chart) {
  const source = readFileSync(new URL('../src/scene-cosmic.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const from = source.indexOf('      const pure=explore&&realGalVisible;'), to = source.indexOf('      const govF = galaxyGov.factor;', from);
  assert.ok(from > 0 && to > from);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), uniforms = () => new Proxy({}, { get: (o, key) => o[key] ??= { value: 0 } });
  const material = () => ({ uniforms: uniforms() }), layer = () => ({ visible: false, material: material() });
  const home = layer(), clusters = points.parent.children.find(c => c.name === 'MCXC X-ray clusters' || c.material.name === 'MCXC X-ray clusters');
  const env = {
    clamp, lerp: (a, b, t) => a + (b - a) * t, smooth: (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); },
    Math, JOURNEY, journeyLight, refines, R_CMB: LAST_SCATTER_RADIUS, SOLAR_X: .53, SOLAR_Y: .0013, SOLAR_Z: 0,
    explore: true, realGalVisible: false, story: false, opening: null, deepFieldGain: 0, galaxyVolume: 1, galaxyStarGain: 1,
    survey, chart, home, surveyFrame: new Group(), virgo: { update() {} }, galaxy: { root: {} }, obsGroup: layer(), cmbMesh: layer(), cmbHaloMesh: layer(), beyondPts: layer(),
    cmbMat: material(), cmbHaloMat: material(), beyondMat: material(), cmbTex: {}, cmbDue: false, ensureCmbTexture() {},
    galaxyOpacity: 0, galaxyVol: 0, galaxyStars: 0, galaxyFine: true
  };
  const step = new Function('env', `with(env){${source.slice(from, to)}}`);
  return ({ position: { x, y, z }, ...rest }, camera, height, gliding = false) => {
    const chosen = !!(chart.current || chart.aim.model || chart.aim.current?.aligned);
    Object.assign(env, { camera, dimensions: { x: height * camera.aspect, y: height }, cssHeight: height, camX: x, camY: y, camZ: z, camDistGC: Math.hypot(x, y, z),
      galaxyOp: .96, localView: !scaleState(x, y, z, rest.stop, chosen, gliding).compressed });
    step(env);
    const gal = points.material.uniforms, deep = background.material.uniforms, gain = gal.uGain.value;
    return { milkyWay: [home.material.uniforms.uGain.value, env.galaxyOpacity],
      others: [...[3, 11, 17, 30, 60, 200].map(r => gain * survey.shown(r)), deep.uGain.value, clusters.material.uniforms.uGain.value, survey.guideGain, env.cmbMat.uniforms.uAlpha.value] };
  };
}

test('Choosing a galaxy changes no light in one frame, at any distance, with and without a course', t => {
  let clock = 1e6;
  t.mock.method(performance, 'now', () => clock);
  let choice = null;
  // Without a course the page flies to the galaxy, on a course the visitor holds W and it stands in the crosshair.
  const chart = { get current() { return choice === 'visit' ? {} : null; }, aim: { model: null, get current() { return choice === 'course' ? { aligned: true } : null; } }, sample: () => 0 };
  const light = sceneLight(chart);
  for (const [width, height] of [[1920, 1080], [780, 1688]]) {
    const poses = way(width / height).filter((_, i) => i % 16 === 0);
    assert.ok(poses[0].c > 1600 && poses.at(-1).c < .6);
    for (const { camera, c, stop } of poses) for (const kind of ['visit', 'course']) {
      const at = `${kind} at ${c.toFixed(2)} on ${width} x ${height}`, frames = [];
      const run = n => { for (let i = 0; i < n; i++) { clock += 1000 / 60; frames.push(light({ position: camera.position, stop }, camera, height, i > 0 && choice === 'visit')); } };
      choice = null; run(60); frames.splice(0, 59);
      const [before] = frames;
      choice = kind; run(50);
      choice = null; run(50);
      for (const { milkyWay } of frames) milkyWay.forEach((v, i) => assert.ok(Math.abs(v - before.milkyWay[i]) <= 1e-9 + .03 * before.milkyWay[i], `${at}: the Milky Way goes from ${before.milkyWay} to ${milkyWay}`));
      assert.ok(before.milkyWay[0] > 1e-4 || before.milkyWay[1] > .005, at + ': the Milky Way is in the picture');
      before.others.forEach((_, k) => {
        const values = frames.map(f => f.others[k]), range = Math.max(...values) - Math.min(...values);
        for (let i = 1; i < values.length; i++) assert.ok(Math.abs(values[i] - values[i - 1]) <= .1 * range + 1e-9, `${at}: light ${k} jumps from ${values[i - 1]} to ${values[i]}`);
        close(values.at(-1), values[0], 1e-9);
      });
    }
  }
});

test('Choosing a galaxy keeps the Milky Way on the whole flight there, with and without a course', async t => {
  let clock = 2e6;
  t.mock.method(performance, 'now', () => clock);
  const {chart, workers} = fixture(t), light = sceneLight(chart), frame = 1000 / 60;
  let points = 0, discs = 0, resolved = 0;
  for (const [width, height] of [[1920, 1080], [780, 1688]]) {
    const stops = way(width / height).filter((p, i, all) => p.stop !== all[i + 1]?.stop && p.stop !== 'solar_sky' || !i);
    assert.deepEqual(stops.map(p => p.stop), ['web', 'web', 'local_group', 'galaxy']);
    // A quasar far away, a galaxy of 2MRS and one of DESI.
    for (const start of stops) for (const id of ['RGAL:96000', 'RGAL:1198', 'DESI:120800']) for (const kind of ['visit', 'course']) {
      chart.clear(); chart.cancel(); chart.aim.update(false);
      const camera = start.camera.clone(), at = `${kind} from ${start.c.toFixed(1)} to ${id} on ${width} x ${height}`, record = chart.record(id);
      const angles = new Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      const seen = [];
      const draw = gliding => {
        clock += frame; camera.updateMatrixWorld(true);
        const { milkyWay } = light({ position: camera.position, stop: kind === 'visit' && chart.current ? id : start.stop }, camera, height, gliding);
        // Home is a disc of some pixels or one point of light, and the point gives way to the disc. Apart from that no
        // frame may take more than a quarter of what the fifth of a second before it showed.
        const lost = k => (seen.at(-1)[k] - milkyWay[k]) / Math.max(1e-6, ...seen.map(m => m[k]));
        if (seen.length > 1) assert.ok(lost(0) + Math.min(0, seen.at(-1)[1] - milkyWay[1]) <= .25 && lost(1) <= .25, `${at}: ${seen.at(-1)} to ${milkyWay}`);
        seen.push(milkyWay); if (seen.length > 12) seen.shift();
        if (milkyWay[0] > 1e-3) points++; if (milkyWay[1] > .1) discs++; if (chart.stats.weight > .99) resolved++;
      };
      for (let i = 0; i < 45; i++) draw(false);
      const jobs = workers[0]?.jobs.length ?? 0;
      if (kind === 'visit') {
        const request = chart.prepare(record);
        await Promise.resolve();
        if ((workers[0]?.jobs.length ?? 0) > jobs) workers[0].reply();
        const state = await request, { pos, aim } = surveyPose(state, camera.position, camera.aspect, camera.fov, 'approach');
        const flight = planFlight(camera.position, angles, pos, aim, camera.position.length());
        chart.select(record, state);
        for (let time = 0; time < flight.duration;) {
          time = Math.min(flight.duration, time + frame / 1000);
          sampleFlight(flight, time / flight.duration, camera.position, angles);
          camera.quaternion.setFromEuler(angles);
          draw(true);
        }
      } else {
        // W along the line to the source, by a twentieth of the way that is left in every frame.
        const centre = new Vector3(record.x, record.y, record.z), back = camera.position.clone().sub(centre), r = displayRadius(record);
        for (let distance = back.length(); distance > 1.5 * r; distance *= Math.exp(-.05)) {
          camera.position.copy(centre).addScaledVector(back.normalize(), distance);
          camera.lookAt(centre); camera.updateMatrixWorld(true);
          chart.aim.update(true, camera, width, height, clock / 1000, true);
          await Promise.resolve();
          if ((workers[0]?.jobs.length ?? 0) > jobs && !chart.aim.model) workers[0].reply();
          await Promise.resolve();
          draw(false);
        }
      }
    }
  }
  assert.ok(points > 500 && discs > 500 && resolved > 100, `${points} frames with the point, ${discs} with the disc, ${resolved} beside the galaxy`);
});

test('disc actions use the rendered nuclear pole and the optical proxy survives an exact centre crossing', async t => {
  const {chart,scene} = fixture(t);
  for (const id of ['RGAL:2522','RGAL:63735','RGAL:64318']) {
    const record = chart.record(id);
    const state = chart.select(record, await chart.prepare(record));
    const root = scene.getObjectByName('Survey active nucleus');
    const uniforms = root.children[0].material.uniforms;
    for (const [w,h] of modes) {
      const cam = cameraFor(w,h);
      visit(chart, cam, h, 'pole');
      close(uniforms.uView.value.z, 1, 1e-6);
      assert.equal(uniforms.uPoint.value, 0);
      assert.equal(uniforms.uDisc.value, 1);
      visit(chart, cam, h, 'edge');
      close(uniforms.uView.value.z, .105 / Math.hypot(1,.105), 1e-5);
      assert.ok(uniforms.uView.value.y > .99);
      visit(chart, cam, h, 'nucleus');
      close(uniforms.uView.value.z, .63 / Math.hypot(.77,.63), 1e-5);
      cam.near = state.radius * 1e-6;
      cam.updateProjectionMatrix();
      cam.position.copy(state.centre);
      cam.updateMatrixWorld(true);
      assert.equal(chart.sample(cam,h), 1);
      assert.ok(root.visible);
      const optical = root.getWorldPosition(new Vector3()).project(cam);
      assert.ok(Math.abs(optical.x) < .001 && Math.abs(optical.y) < .001 && Math.abs(optical.z) < 1);
      assert.ok(root.parent.position.equals(state.centre));
      assert.ok(uniforms.uDistance.value >= 24 - 1e-8);
      visit(chart, cam, h, 'earth');
      assert.equal(root.position.length(), 0);
    }
  }
});

// Enough of a page for the catalogue panel.
function page(t) {
  const nodes = new Map();
  class Node {
    dataset = {};
    handlers = {};
    style = {};
    classList = {toggle: (name,on) => { this[name] = on; }};
    lastElementChild = {style:{}};
    getBoundingClientRect() { return {left:4,top:8,width:393,height:852}; }
    addEventListener(name, fn) { this.handlers[name] = fn; }
    removeEventListener() {}
    click() { this.handlers.click(); }
    focus() {}
    setAttribute() {}
    append() {}
    prepend() {}
    after(node) { nodes.set(node.id,node); }
    remove() {}
    replaceChildren() {}
    showModal() { this.open = true; }
    close() { this.open = false; this.handlers.close?.(); }
  }
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, new Node());
    return nodes.get(id);
  };
  const doc = globalThis.document;
  globalThis.document = {
    createElement: () => new Node(), body: new Node(), getElementById: get, querySelector: () => null
  };
  t.after(() => {
    if (doc === undefined) delete globalThis.document;
    else globalThis.document = doc;
  });
  return {get, Node};
}

test('source buttons request the displayed disc or galaxy view and reset on a new selection', async t => {
  const {createChartControls, surveyFacts} = await import('../src/chart-controls.js');
  const {chart} = fixture(t);
  const calls = [], {get, Node} = page(t);
  const centred = [];
  const controls = createChartControls({chart, canvas: new Node(),
    centre: row => centred.push(row.id), visit: (...args) => calls.push(args)});
  try {
    for (const id of ['RGAL:2522','RGAL:63735','RGAL:871']) {
      const row = chart.record(id);
      controls.open(row);
      get('chartCentre').click();
      assert.deepEqual(centred.splice(0),[id]);
      assert.equal(calls.length,0);
      const nucleus = !!row.nucleus;
      for (const [action, caption, pose] of [
        ['chartFly', nucleus ? 'Fly to source' : 'Fly to galaxy', 'approach'],
        ['chartEnter', nucleus ? 'Approach the core' : 'Fly inside', nucleus ? 'nucleus' : 'inside'],
        ['chartEdge', nucleus ? 'Disc edge' : 'Edge on', 'edge'],
        ['chartFace', nucleus ? 'Disc face' : 'Face on', 'pole']
      ]) {
        controls.open(row);
        const button = get(action);
        assert.equal(button.textContent, caption);
        if (nucleus) assert.match(get('chartCaveat').textContent, /host galaxy is not shown/);
        button.click();
        assert.deepEqual(calls.pop(), [id,pose]);
      }
    }
    const aperture = surveyFacts(chart.record('RGAL:2522')).find(([label]) => label.includes('Ks'));
    assert.equal(aperture[0], 'Ks aperture magnitude');

    const c = cameraFor(393,852);
    c.position.set(130,88,145); c.lookAt(-8,6,-12); c.updateMatrixWorld(true);
    chart.aim.update(true,c,393,852,0,false);
    controls.update(true,true,null,false,c,393,852,true);
    const aim = chart.aim.current;
    assert.equal(aim.record.id,'RGAL:1221');
    assert.ok(get('chartSpot')['is-low']);
    const spot = aim.centre.clone().project(c);
    const x = Math.round((1+spot.x)*393*.5), y = Math.round((1-spot.y)*852*.5)+4;
    const hit = chart.pick(c,x,y,393,852,19)[0];
    const nearest = hit.catalogue+':'+hit.index;
    assert.notEqual(nearest,aim.record.id);
    assert.ok(controls.hover(x+4,y+8,c,true,true));
    assert.deepEqual(calls.pop(),[aim.record.id,'inside']);
    const first=chart.record(nearest);
    assert.ok(controls.hover(x+4,y+8,c,true,false));
    assert.deepEqual(calls.pop(),[nearest,first.nucleus?'approach':'inside']);
    // Shift and click offers details first. Survey Only always inspects.
    assert.ok(controls.hover(x+4,y+8,c,true,true,true));
    assert.equal(get('chartLookup').value,aim.record.id);
    get('chartNext').click();
    assert.equal(get('chartLookup').value,nearest);
    controls.dismiss();
    controls.update(true,true,null,false,c,393,852,true,false);
    assert.ok(controls.hover(x+4,y+8,c,true,false));
    assert.equal(calls.length,0);
    assert.equal(get('chartLookup').value,nearest);
    controls.dismiss();
    const outside = chart.pick(c,x,y+8,393,852,19)[0];
    assert.ok(controls.hover(x+4,y+16,c,true,true));
    assert.equal(get('chartLookup').value,outside.catalogue+':'+outside.index);
  } finally { controls.dispose(); }
});

// Two photographed rows without the files, the second is M87. The gain is the
// number that the shader reads.
function photographs(t, gain = 1) {
  const state = {gain};
  Object.defineProperty(survey, 'photographs', {configurable:true, get:() => state.gain > 0});
  const own = Object.getOwnPropertyDescriptor(survey, 'photoGain');
  Object.defineProperty(survey, 'photoGain', {configurable:true, get:() => state.gain});
  survey.tables.photos = new Uint8Array(rgal.length);
  for (const row of [72468,72728]) survey.tables.photos.set([0,0,8,140], 4*row);
  t.after(() => {
    survey.tables.photos = null;
    delete survey.photographs;
    Object.defineProperty(survey, 'photoGain', own);
    survey.draw(720,1,1,true,0);
  });
  return state;
}
// The open map, with the camera at this distance from the row in scene units.
function lookAtRow(row, c, distance, overview = 0) {
  c.position.set(row.x,row.y,row.z+distance);
  c.lookAt(row.x,row.y,row.z);
  c.updateMatrixWorld(true);
  survey.draw(720,1,1,false,0,overview,1,false,1,720);
}

test('the panel speaks of a photograph only while the map really shows it', async t => {
  const {createChartControls} = await import('../src/chart-controls.js');
  const {chart} = fixture(t), {get, Node} = page(t);
  const row = chart.record('RGAL:72468'), other = chart.record('RGAL:63735');
  const photo = photographs(t, 0);
  const controls = createChartControls({chart, canvas:new Node()}), c = cameraFor(1280,720);
  t.after(() => controls.dispose());
  const frame = () => controls.update(true,true,null,false,c,1280,720,true);
  get('chartPhoto').hidden = true;
  const says = (expected, mixed = false) => assert.deepEqual([!get('chartPhoto').hidden, /The photograph shows/.test(get('chartCaveat').textContent), /mixes a photograph with a model/.test(get('chartCaveat').textContent)], [expected,expected,mixed]);
  // Downloaded, but not decoded or still on its way to the graphics card.
  lookAtRow(row, c, 8);
  controls.open(row); frame();
  says(false);
  assert.match(get('chartCaveat').textContent, /tilt, dust and stars are models/);
  // During the fade both are on the screen.
  photo.gain = .02; frame(); says(false);
  photo.gain = .4; frame(); says(true, true);
  photo.gain = 1; frame(); says(true);
  photo.gain = 0; frame(); says(false);
  photo.gain = 1;
  // Outside the view, behind the camera, and in the wide overview.
  c.rotateY(1.2); c.updateMatrixWorld(true); frame(); says(false);
  c.rotateY(2); c.updateMatrixWorld(true); frame(); says(false);
  lookAtRow(row, c, 8, 1); frame(); says(false);
  lookAtRow(row, c, 8); frame(); says(true);
  // Survey Only shows points.
  survey.draw(720,1,1,true,0,0,1,false,1,720); frame(); says(false);
  controls.open(other);
  lookAtRow(other, c, 8); frame(); says(false);
});

test('after Fly inside the close model has replaced the photograph, and the panel says so', async t => {
  const {createChartControls} = await import('../src/chart-controls.js');
  const {chart,workers} = fixture(t), {get, Node} = page(t);
  const row = chart.record('RGAL:72728');
  photographs(t);
  const controls = createChartControls({chart, canvas:new Node()}), c = cameraFor(1280,720);
  t.after(() => controls.dispose());
  const frame = () => controls.update(true,true,null,false,c,1280,720,true);
  const says = (when, expected) => assert.deepEqual([!get('chartPhoto').hidden, /The photograph shows/.test(get('chartCaveat').textContent)], [expected,expected], when + ': ' + get('chartCaveat').textContent);
  get('chartPhoto').hidden = true;
  lookAtRow(row, c, 8);
  controls.open(row); frame();
  says('from afar', true);
  const request = chart.prepare(row);
  await Promise.resolve();
  workers[0].reply();
  chart.select(row, await request);
  visit(chart, c, 720, 'inside');
  survey.draw(720,1,1,false,0,0,1,false,1,720);
  assert.ok(chart.sample(c,720) > .99);
  controls.dismiss();
  controls.open(row); frame();
  says('inside', false);
  assert.match(get('chartCaveat').textContent, /tilt, dust and stars are models/);
  // Back at a distance the photograph returns.
  lookAtRow(row, c, 8);
  assert.equal(chart.sample(c,720), 0);
  frame();
  says('back at a distance', true);
});

test('a photograph that grows over the centre of a still view becomes the target', t => {
  const {chart} = fixture(t), photo = photographs(t, 0);
  const row = chart.record('RGAL:72728'), c = cameraFor(1280,720);
  const only = new Set([row.id]);
  lookAtRow(row, c, 8);
  // Turn away until the centre lies outside the symbol of the model, with only
  // empty sky or other galaxies there.
  const aim = chart.aim, facing = c.quaternion.clone(), focal = 360*c.projectionMatrix.elements[5];
  let angle = 0, time = 0;
  const probe = () => { aim.update(true,c,1280,720,time += .2,false); return aim.current?.record.id ?? null; };
  const turned = px => { c.quaternion.copy(facing); c.rotateY(Math.atan(px/focal)); c.updateMatrixWorld(true); };
  let found = null;
  for (let px = 8; px < 80 && found === null; px++) {
    photo.gain = 0; turned(px); aim.update(false);
    if (only.has(probe())) continue;
    photo.gain = 1; aim.update(false);
    if (only.has(probe())) found = px;
  }
  assert.ok(found, 'no bearing where only the photograph reaches the centre');
  photo.gain = 0; turned(found); aim.update(false);
  const before = probe();
  assert.notEqual(before, row.id);
  // Not a single movement from here on.
  photo.gain = .01; aim.update(true,c,1280,720,time += .02,false);
  assert.equal(aim.current?.record.id ?? null, before);
  photo.gain = 1; aim.update(true,c,1280,720,time += .02,false);
  assert.equal(aim.current.record.id, row.id);
  const kept = aim.current;
  aim.update(true,c,1280,720,time += .2,false);
  assert.equal(aim.current, kept);
});

// The shipped photographs, seen from the stop near the heart of the cluster.
function virgoStop(t, w, h, photo = photographs(t)) {
  const file = readFileSync(new URL('../assets/cosmos/galaxy-photos.bin', import.meta.url));
  survey.tables.photos = readPhotos(Uint8Array.from(file).buffer, rgal).table;
  const c = cameraFor(w,h), {x, y, z} = CLUSTER_POSITIONS.VIRGO;
  c.position.set(x+8.4, y+8, z+5.7);
  c.lookAt(x, y, z);
  c.updateMatrixWorld(true);
  survey.draw(h,1,1,false,0,0,1,false,1,h);
  return c;
}

test('the name of a chosen galaxy follows the light that is really drawn', async t => {
  const {createChartControls, surveyClass} = await import('../src/chart-controls.js');
  const {chart,workers} = fixture(t), {get, Node} = page(t), photo = photographs(t);
  const w = 1280, h = 720, c = virgoStop(t,w,h,photo), row = chart.record('RGAL:72728');
  const controls = createChartControls({chart, canvas:new Node()});
  t.after(() => controls.dispose());
  c.lookAt(row.x,row.y,row.z); c.updateMatrixWorld(true);
  const request = chart.prepare(row);
  await Promise.resolve();
  workers[0].reply();
  const model = await request;
  chart.select(row, model);
  // Chosen, and still 14 units away: the model gives no light yet.
  assert.equal(chart.sample(c,h), 0);
  assert.equal(chart.shows(row,c,h), 'photo');
  controls.open(row);
  const card = () => { controls.update(true,true,null,false,c,w,h,true); return get('chartCaveat').textContent; };
  assert.match(card(), /The photograph shows/);
  // The way in, and what the drawn weights say at each step.
  const states = [];
  for (let distance = 12; distance > 1.5*model.radius; distance *= .97) {
    c.position.set(row.x,row.y,row.z+distance); c.lookAt(row.x,row.y,row.z); c.updateMatrixWorld(true);
    const weight = chart.sample(c,h), state = chart.shows(row,c,h);
    if (weight < .04) assert.equal(state, 'photo', distance + ': ' + weight);
    else if (weight > .06 && weight < .94) assert.equal(state, 'both', distance + ': ' + weight);
    else if (weight > .96) assert.equal(state, 'model', distance + ': ' + weight);
    if (states.at(-1) !== state) states.push(state);
    assert.equal(/mixes a photograph with a model/.test(card()), state === 'both');
    assert.equal(/The photograph shows/.test(card()), state !== 'model');
  }
  assert.deepEqual(states, ['photo','both','model']);
  for (const state of ['photo','both','model','']) assert.ok(surveyClass(state).note.split(' ').length <= 15 && surveyClass(state).note.endsWith('.'));
  assert.match(surveyClass('both').note, /photograph turns into a model/); assert.match(surveyClass('model').note, /place is measured.*model/);
  // A saved picture names the galaxy and the makers of its photograph while the photograph gives light.
  const fade = points.material.uniforms.uPhoto, saved = () => captionOf(layer,c,{place:'Cosmic Web'}), maker = 'Legacy Surveys / D. Lang (Perimeter Institute), CC BY 4.0';
  fade.value = 1; t.after(() => { fade.value = 0; });
  lookAtRow(row,c,8); chart.sample(c,h);
  assert.equal(saved().subject, 'Lenticular galaxy RGAL:72728, photograph');
  assert.ok(saved().credit.includes(maker) && saved().credit.endsWith(CHANGED));
  photo.gain = 0; assert.equal(saved().subject, 'Cosmic Web');
  assert.ok(!saved().credit.includes('Legacy Surveys')); photo.gain = 1;
  chart.clear(); assert.equal(saved().subject, 'Cosmic Web', 'no galaxy is chosen');
  assert.ok(saved().credit.includes(maker), 'its photograph is still there');
  c.rotateY(Math.PI); c.updateMatrixWorld(true);
  assert.equal(saved().credit.includes(maker), chart.photographs(c,720));
  chart.select(row, model); c.position.set(row.x,row.y,row.z+1.5*model.radius);
  // Turned away in front of it, nothing of the model is in the picture, although
  // it keeps its full weight. Its rim still counts, with the centre outside.
  const turned = angle => { c.lookAt(row.x,row.y,row.z); c.rotateY(angle); c.updateMatrixWorld(true); assert.ok(chart.sample(c,h) > .96); return chart.shows(row,c,h); };
  assert.equal(turned(0), 'model');
  assert.equal(turned(Math.PI), '');
  assert.match(card(), /tilt, dust and stars are models/);
  const side = Math.atan(Math.tan(c.fov*Math.PI/360)*c.aspect), wide = Math.asin(1/1.5);
  assert.deepEqual([.5,1.2,-1.2].map(k => turned(Math.sign(k)*side + k*wide)), ['model','','']);
  // Inside, every view shows the model, also with the centre behind the camera.
  c.position.set(row.x,row.y,row.z+.5*model.radius);
  for (let angle = 0; angle < 6.3; angle += .3) assert.equal(turned(angle), 'model', 'inside, turned by ' + angle);
  // Without photographs the symbol of the map is a model. A plain point is
  // neither, and nothing is said about a galaxy outside the view.
  chart.clear(); lookAtRow(row,c,8);
  photo.gain = 0; assert.equal(chart.shows(row,c,h), 'model');
  photo.gain = 1; assert.equal(chart.shows(row,c,h), 'photo');
  c.rotateY(Math.PI); c.updateMatrixWorld(true);
  assert.equal(chart.shows(row,c,h), '');
  const far = chart.record('DESI:120800');
  lookAtRow(far,c,8);
  assert.equal(chart.shows(far,c,h), '');
  // The ribbon and the short label take their words from here.
  const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
  assert.match(engine, /const drawn=selected&&surveyClass\(chart\.shows\(selected,camera,ch\)\);\s+if\(drawn\)starLabel=drawn\.short;/);
  assert.match(engine, /note:drawn\.note,changed:mapLimits\(scaleInfo\)\n/);
  assert.ok(!engine.includes("starLabel = 'MODEL'") && !engine.includes('Model at a catalogue'));
});

test('a close model counts only while its drawn body meets the view', async t => {
  const {chart,scene,workers} = fixture(t), w = 1280, h = 720, c = cameraFor(w,h), p = new Vector3();
  survey.draw(h,1,1,false,0);
  // A spiral, a lenticular and an elliptical galaxy against points of the body itself.
  const first = family => { for (let i = 0;; i++) { const row = chart.record('RGAL:' + i); if (row.family === family && !row.nucleus) return row; } };
  for (const [i, row] of [first('spiral'),first('lenticular'),first('elliptical')].entries()) {
    const {id} = row, request = chart.prepare(row);
    await Promise.resolve();
    workers[0].reply();
    const model = await request;
    chart.select(row, model);
    const {elliptical:round,q,h:height,bend,bulge} = galaxyParameters(row), body = [];
    assert.equal(round, i === 2);
    // The skin of the body: a spheroid, or a disc and the bulge that stands out of it.
    const add = (angle, wide, up) => body.push(new Vector3(Math.cos(angle)*wide, Math.sin(angle)*wide, up));
    for (let j = 0; j < 4000; j++) {
      const angle = j*2.399963, u = 2*((j + .5)/4000) - 1, wide = Math.sqrt(1 - u*u), thick = 4.4*height + Math.abs(bend);
      if (round) add(angle, wide, u*q);
      else if (j%4 === 0) add(angle, .54*wide, .36*u);
      else if (j%4 === 1) add(angle, 1, thick*u);
      else add(angle, Math.sqrt(Math.abs(u)), Math.sign(u)*thick);
    }
    // The stars of the model itself, with their light.
    const field = buildGalaxyField(row, {count:3000}), stars = [];
    let all = 0;
    for (let j = 0; j < 3000; j++) {
      const m = field.light[2*j]/255, light = .009 + .45*m*m;
      stars.push([new Vector3().fromArray(field.position,3*j).divideScalar(32767), light]); all += light;
    }
    const root = scene.children.find(child => child.name === 'Model galaxy');
    let shown = 0, hidden = 0, more = 0;
    for (let j = 0; j < 600; j++) {
      const near = .3 + j%30*.15, a = j*1.9, b = Math.sin(j*.7);
      c.position.set(Math.cos(a)*Math.cos(b), Math.sin(a)*Math.cos(b), Math.sin(b)).multiplyScalar(near*model.radius).add(model.centre);
      c.lookAt(model.centre); c.rotateY(j*.37); c.rotateX(Math.sin(j*2.3)); c.updateMatrixWorld(true);
      assert.ok(chart.sample(c,h) > .9);
      const inside = v => { p.copy(v).applyMatrix4(root.matrixWorld).project(c); return Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z)) < 1; };
      const seen = body.some(inside);
      const says = chart.shows(row,c,h) === 'model';
      // No part of the body in the view may be missed.
      assert.ok(says || !seen, id + ' view ' + j);
      if (!says) assert.ok(stars.reduce((sum,[v,light]) => sum + (inside(v) ? light : 0), 0) < .01*all, id + ' stars in view ' + j);
      if (says && !seen) more++;
      if (seen) shown++; else if (!says) hidden++;
    }
    // Between the points of the skin there is room for a corner of the view.
    assert.ok(shown > 150 && hidden > 150 && more < 7, id + ': ' + [shown,hidden,more]);
    chart.clear();
  }
  // The core of a quasar is a small flat picture that always faces the camera.
  const quasar = chart.record('DESI:300016').nucleus ? chart.record('DESI:300016') : Array.from({length:97319}, (_, i) => i).map(i => (rgal[4*i+3]&7) > 3 && chart.record('RGAL:' + i)).find(r => r?.nucleus);
  const ready = chart.prepare(quasar);
  chart.select(quasar, await ready);
  const visitCore = angle => { visit(chart, c, h, 'nucleus'); c.rotateY(angle); c.updateMatrixWorld(true); assert.ok(chart.sample(c,h) > .9); return chart.shows(quasar,c,h); };
  assert.equal(visitCore(0), 'model');
  assert.equal(visitCore(Math.PI), '');
  assert.equal(visitCore(Math.PI/2), '');
  // The profiles in Virgo carry their own test of the view in their weight.
  const virgo = Object.create(survey, {resolved:{value:() => .8}, remains:{value:() => 0}}), m87 = chart.record('RGAL:72728');
  lookAtRow(m87,c,3); c.rotateY(.9); c.updateMatrixWorld(true);
  assert.deepEqual(drawnLight(virgo,m87,0,c,h), {photo:0,model:.8});
  assert.equal(meetsView(c, new Matrix4().makeTranslation(c.position), () => 1e-9), false);
  // A sphere beside a corner touches both sides and stays outside all the same.
  const up = Math.tan(c.fov*Math.PI/360), side = up*w/h, sphere = {center:new Vector3(),radius:.2};
  // From the edge between the two sides, half way between their directions.
  const out = new Vector3(1,0,side).normalize().add(new Vector3(0,1,up).normalize()).normalize();
  const sides = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
  let near = 0, beside = 0;
  for (let far = .0015; far < .5; far += .003) {
    sphere.center.set(side,up,-1).multiplyScalar(3).addScaledVector(out,far).applyMatrix4(c.matrixWorld);
    assert.equal(sphereMeetsView(c,sphere), far < sphere.radius, far + '');
    if (far < sphere.radius) near++; else if (sides.intersectsSphere(sphere)) beside++;
  }
  assert.ok(near > 50 && beside > 10, near + ' in the view, ' + beside + ' beside its corner');
});

test('a close model beyond a corner of the view is not in the picture', async t => {
  const {chart,workers} = fixture(t), w = 1280, h = 720, c = cameraFor(w,h), up = Math.tan(c.fov*Math.PI/360), side = up*w/h;
  survey.draw(h,1,1,false,0);
  // A galaxy from its pole. Its centre stands this many radii beyond both sides of
  // a corner, so up to one radius each side alone still touches the body.
  let row, model, r, d;
  const load = async id => {
    row = chart.record(id);
    const request = chart.prepare(row);
    await Promise.resolve();
    workers[0].reply();
    model = await request; r = model.radius; d = 3*r;
    chart.select(row, model);
  };
  const place = beyond => {
    c.position.copy(model.centre).addScaledVector(model.pole,d);
    c.up.copy(model.side); c.lookAt(model.centre);
    c.updateMatrixWorld(true);
    const right = new Vector3().setFromMatrixColumn(c.matrixWorld,0), top = new Vector3().setFromMatrixColumn(c.matrixWorld,1);
    c.position.addScaledVector(right, -(d*side + beyond*r)).addScaledVector(top, -(d*up + beyond*r));
    c.updateMatrixWorld(true);
    assert.ok(chart.sample(c,h) > .9);
    return chart.shows(row,c,h);
  };
  await load('RGAL:72728');
  assert.equal(place(1), '');
  assert.equal(place(.99), '');
  assert.equal(place(.4), 'model');
  // An elliptical galaxy leaves the picture where its surface touches the edge that
  // runs from the camera through the corner. In this frame it is a unit ball.
  chart.clear();
  await load('RGAL:875');
  const {elliptical,q} = galaxyParameters(row), ray = new Vector3(side,up,-1/q).normalize();
  assert.ok(elliptical);
  let limit = 0;
  while (place(limit + .005) === 'model') limit += .005;
  const eye = new Vector3(-d*side/r - limit, -d*up/r - limit, d/r/q), gap = eye.addScaledVector(ray, -eye.dot(ray)).length();
  assert.ok(limit < .99 && Math.abs(gap - 1) < .01, 'the body ends ' + gap + ' radii from the corner');
});

test('the credit belongs to a view with a photograph in it, and its licence keeps it in sight', async t => {
  const {createChartControls} = await import('../src/chart-controls.js');
  const {chart} = fixture(t), {get, Node} = page(t), photo = photographs(t), w = 1280, h = 720, c = virgoStop(t,w,h,photo);
  const reported = [];
  const controls = createChartControls({chart, canvas:new Node(), onPhotos: on => reported.push(on)});
  t.after(() => controls.dispose());
  const line = get('photoCredit');
  assert.match(line.innerHTML, /^<a href="https:[^>]+>Legacy Surveys \/ D\. Lang \(Perimeter Institute\)<\/a>$/, 'the wording of the survey, unaltered and with a live link');
  const credit = () => { controls.update(true,true,null,false,c,w,h,true); assert.equal(line.hidden, !controls.photographs, 'the line follows the photographs'); return controls.photographs; };
  const {photos} = survey.tables, rows = [];
  for (let i = 0; i < photos.length; i += 4) if (photos[i+2]) rows.push(chart.record('RGAL:' + i/4));
  const lit = (least = FAINT / HEART) => rows.some(row => drawnLight(survey,row,0,c,h).photo > least);
  const eye = c.position.clone();
  let yes = 0, no = 0;
  for (let i = 0; i < 240; i++) {
    c.position.copy(eye).multiplyScalar(i%2 ? 1 : 1 + i/40);
    c.lookAt(i%3 ? c.position.x + Math.cos(i) : 0, i%3 ? c.position.y + Math.sin(i*1.7) : 0, i%3 ? c.position.z + Math.sin(i) : 0);
    c.fov = i%5 ? 52 : 8; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    const expected = lit();
    assert.deepEqual([chart.photographs(c,h), credit()], [expected,expected], 'view ' + i);
    if (expected) yes++; else no++;
  }
  assert.ok(yes > 40 && no > 20, yes + ' with and ' + no + ' without');
  assert.ok(reported.includes(true) && reported.includes(false));
  // Whether the pictures have to be on the graphics card does not depend on
  // whether they are there. Otherwise nothing would free them or bring them back.
  for (let i = 0; i < 40; i++) {
    c.position.copy(eye); c.lookAt(c.position.x + Math.cos(i), c.position.y + Math.sin(i*1.7), c.position.z + Math.sin(i)); c.updateMatrixWorld(true);
    photo.gain = 1; const there = lit(.01);
    // Whatever is needed is credited once it is there.
    if (there) assert.ok(chart.photographs(c,h), 'view ' + i);
    for (const gain of [1,.3,0]) { photo.gain = gain; assert.equal(chart.wantsPhotographs(c,h), there, 'view ' + i); }
  }
  // M87 as the only photograph. While it is missing the profile in Virgo takes all
  // of the light, and still the photograph is needed.
  const own = Object.getOwnPropertyDescriptor(survey, 'resolved');
  t.after(() => Object.defineProperty(survey, 'resolved', own));
  survey.resolved = (index, complete) => index === 72728 ? complete ? 0 : 1 - photo.gain : 0;
  survey.tables.photos = photos.map((v,i) => i >> 2 === 72728 ? v : 0);
  lookAtRow(chart.record('RGAL:72728'),c,5);
  for (const gain of [0,1]) { photo.gain = gain; assert.deepEqual([chart.wantsPhotographs(c,h), chart.photographs(c,h)], [true, gain > 0]); }
  Object.defineProperty(survey, 'resolved', own);
  survey.tables.photos = photos;
  // At the stop of the Cosmic Web, toward the origin and away from it.
  photo.gain = 0;
  c.position.set(130,88,145);
  c.fov = 52; c.updateProjectionMatrix();
  c.lookAt(0,0,0); c.updateMatrixWorld(true); assert.ok(chart.wantsPhotographs(c,h));
  c.lookAt(c.position.clone().multiplyScalar(2)); c.updateMatrixWorld(true); assert.ok(!chart.wantsPhotographs(c,h));
  photo.gain = 1;
  // Switched off or not yet there, nothing needs a credit.
  c.position.copy(eye); c.lookAt(rows[0].x,rows[0].y,rows[0].z); c.updateMatrixWorld(true);
  assert.ok(chart.photographs(c,h) && credit());
  // The credit stays until the last step of light that a picture can hold.
  for (const gain of [.005,.0005]) { photo.gain = gain; assert.ok(chart.photographs(c,h) && credit(), 'at ' + gain); }
  photo.gain = 0; assert.ok(!chart.photographs(c,h) && !credit());
});

// The rule of light at this distance from home, as scene-cosmic.js hands it to the survey.
function onTheWay(c, camera, compression = 1) {
  const focal = 360 * camera.projectionMatrix.elements[5];
  const journey = journeyLight({c, sun:c, compression, focal, height:720});
  survey.draw(720,journey.exposure,1,false,journey.local,0,1,false,journey.enlarged,720,journey);
  return r => rowShown(r, journey.near, journey.local, journey.members);
}

test('what the map leaves out near home is no target, and what it draws is one', t => {
  const {chart} = fixture(t), w = 1280, h = 720, c = cameraFor(w,h), counts = {};
  t.after(() => survey.draw(720,1,1,true,0));
  // Between 37 and 52 units the map is still open, and its symbols are points.
  for (const at of [40,45,51]) {
    let hidden = 0, open = 0;
    for (let i = 0; i < rgal.length/4; i++) {
      const r = Math.hypot(rgal[i*4], rgal[i*4+1], rgal[i*4+2]) * unit;
      if (r > 70 || r < 1 || i % 3 && r > 25) continue;
      const row = chart.record('RGAL:' + i);
      c.position.set(row.x,row.y,row.z).setLength(at).negate();
      c.lookAt(row.x,row.y,row.z); c.updateMatrixWorld(true);
      const share = onTheWay(at,c)(r), rows = chart.pick(c,w/2,h/2,w,h,8), found = rows.some(p => p.catalogue === 'RGAL' && p.index === i);
      if (share < .5) { hidden++; assert.ok(!found, 'RGAL:' + i + ' with ' + share); }
      else if (rows.length < 6) { open++; assert.ok(found, 'RGAL:' + i + ' with ' + share); }
      if (i % 5) continue;
      // T and W at the crosshair follow the same rule, and so does its mark.
      for (const way of ['mark', 'key']) {
        chart.aim.update(false);
        if (way === 'mark') chart.aim.update(true,c,w,h,0,false,() => {}); else chart.aim.here(c,w,h);
        const target = chart.aim.current?.record;
        if (target?.catalogue === 'RGAL') assert.ok(onTheWay(at,c)(Math.hypot(target.x,target.y,target.z)) >= .5, way + ' takes ' + target.id);
      }
    }
    counts[at] = [hidden,open];
    assert.ok(hidden > 5 && open > 20, JSON.stringify(counts));
  }
  chart.aim.update(false);
});

test('a photograph keeps its credit for as long as the shader draws it on the way out', t => {
  const {chart} = fixture(t), w = 1280, h = 720, c = cameraFor(w,h);
  photographs(t);
  // On the way out the neighbourhood keeps its scale up to 77 units, and a galaxy
  // beyond it comes in slowly. RGAL:73065 is the photographed one nearest to home.
  const far = chart.record('RGAL:73065');
  assert.ok(Math.abs(Math.hypot(far.x,far.y,far.z) - 34.45) < .01);
  survey.tables.photos = new Uint8Array(rgal.length);
  survey.tables.photos.set([0,0,8,140], 4*far.index);
  for (const at of [62,66,70,75]) {
    c.position.set(far.x,far.y,far.z).setLength(at); c.lookAt(far.x,far.y,far.z); c.updateMatrixWorld(true);
    const share = onTheWay(at,c,0)(Math.hypot(far.x,far.y,far.z));
    assert.ok(share > .1 && share < .5, at + ' with ' + share);
    assert.equal(chart.photographs(c,h), true, 'from ' + at + ' with ' + share);
    assert.equal(chart.wantsPhotographs(c,h), true, 'from ' + at + ' with ' + share);
  }
});

test('a key press ranks the crosshair again although the camera has not moved', t => {
  const {chart} = fixture(t), photo = photographs(t, 0), w = 1280, h = 720;
  const c = virgoStop(t,w,h,photo), aim = chart.aim, wide = new Vector3();
  let time = 0, found = 0;
  for (let i = 72300; i < 72900 && found < 4; i++) {
    const row = survey.tables.photos[4*i+2] && chart.record('RGAL:' + i);
    if (!row) continue;
    wide.set(row.x,row.y,row.z).project(c);
    if (Math.abs(wide.x) > 1 || Math.abs(wide.y) > 1 || wide.z > 1) continue;
    const pose = c.quaternion.clone();
    for (const px of [16,20,24]) {
      c.lookAt(row.x,row.y,row.z); c.rotateY(Math.atan(px/(h/2*c.projectionMatrix.elements[5]))); c.updateMatrixWorld(true);
      photo.gain = 0; aim.update(false); aim.update(true,c,w,h,time += .2,false);
      const before = aim.current;
      photo.gain = 1;
      const best = chart.pick(c,w/2,h/2,w,h,5,true)[0], id = best && best.catalogue + ':' + best.index;
      if (!before || !id || id === before.record.id) continue;
      // The photographs are half way through their fade and the next pass of the
      // ranking is still to come.
      photo.gain = 0; aim.update(false); aim.update(true,c,w,h,time += .2,false);
      photo.gain = .999; aim.update(true,c,w,h,time += .01,false);
      assert.equal(aim.current.record.id, before.record.id);
      assert.equal(aim.acquire(undefined,c,w,h,time).record.id, id);
      aim.releaseRay(); found++;
      break;
    }
    c.quaternion.copy(pose); c.updateMatrixWorld(true);
  }
  assert.ok(found > 2, found + ' cases');
});

test('W replaces a galaxy that a passing flight has only begun to build', async t => {
  const w = 1280, h = 720, centre = new Vector3(), away = new Vector3(), side = new Vector3();
  for (const [i, near] of [[63808,58878],[63872,60414],[239520,55539],[270187,52489]]) {
    const {chart,workers} = fixture(t), c = cameraFor(w,h), focal = h/2*c.projectionMatrix.elements[5], best = chart.record('DESI:' + i);
    survey.draw(h,1,1,false,0);
    // The nearest survey row lies behind it, 2.5 px beside it from a point where
    // its own disc has a radius of four pixels.
    const row = chart.record('RGAL:' + near), least = Math.hypot(row.x-best.x, row.y-best.y, row.z-best.z);
    centre.set(best.x,best.y,best.z); away.copy(centre).sub(new Vector3(row.x,row.y,row.z)).normalize();
    const depth = displayRadius(row)*focal/4, reach = depth - least;
    side.set(away.y,-away.x,0).normalize().multiplyScalar(2.5/focal/(1/reach-1/depth));
    c.position.copy(centre).addScaledVector(away,reach).add(side); c.lookAt(centre); c.updateMatrixWorld(true);
    const {aim} = chart;
    aim.update(true,c,w,h,1,true);
    assert.ok(aim.current.record.id === row.id && aim.current.requested);
    await Promise.resolve();
    const passing = workers[0], bytes = chart.stats.indexBytes;
    assert.equal(aim.acquire(undefined,c,w,h,1).record.id, best.id);
    assert.ok(chart.stats.indexBytes > bytes);
    // The late answer for the first one changes nothing.
    passing.reply(0);
    await Promise.resolve(); await Promise.resolve();
    assert.equal(chart.current, null);
    assert.notEqual(aim.model?.record.id, row.id);
  }
});

test('a keyboard target ends beside the narrow side of its disc', t => {
  const {chart} = fixture(t), w = 1280, h = 720, aim = chart.aim;
  const c = virgoStop(t,w,h), focal = h/2*c.projectionMatrix.elements[5], away = new Vector3();
  let time = 0;
  for (const id of ['RGAL:72647','RGAL:72664','RGAL:72786']) {
    const row = chart.record(id), centre = new Vector3(row.x,row.y,row.z);
    // Point the camera so that the galaxy lies this far from the crosshair.
    const turned = (px, angle) => {
      c.lookAt(centre); c.updateMatrixWorld(true);
      away.set(Math.cos(angle)*px, Math.sin(angle)*px, -focal).applyMatrix4(c.matrixWorld);
      c.lookAt(away); c.updateMatrixWorld(true);
    };
    const reach = angle => {
      turned(9, angle);
      const p = centre.clone().project(c), depth = -centre.clone().applyMatrix4(c.matrixWorldInverse).z;
      return guideRadius(survey, {catalogue:'RGAL',index:row.index,depth,x:row.x,y:row.y,z:row.z,distPx:Math.hypot(p.x*w/2,p.y*h/2)}, c, w/2, h/2, w, h);
    };
    const angles = Array.from({length:180}, (_, i) => i*Math.PI/90), found = angles.map(reach);
    const long = angles[found.indexOf(Math.max(...found))], short = angles[found.indexOf(Math.min(...found))];
    assert.ok(Math.max(...found) > 24 && Math.min(...found) < 8, id + ': ' + Math.max(...found) + ' x ' + Math.min(...found) + ' px');
    // Acquire it far out on its long side, where no other source is in front.
    const start = () => {
      for (let px = 23; px > 15; px--) for (const angle of [long, long + Math.PI]) {
        aim.update(false);
        turned(px, angle);
        aim.update(true,c,w,h,time += .2,false);
        if (aim.current?.record.id === id) return [px, angle];
      }
      assert.fail(id + ' is never the target');
    };
    // Beside the narrow side it is gone in the next frame, and also for a press
    // of W before that frame.
    for (const side of [short, short + Math.PI]) {
      start();
      turned(20, side);
      aim.update(true,c,w,h,time += .001,true);
      assert.notEqual(aim.current?.record.id, id);
      start();
      turned(20, side);
      assert.notEqual(aim.acquire(undefined,c,w,h,time += .001)?.record.id, id);
    }
    // Along the disc it stays the same object.
    const [px, angle] = start(), kept = aim.current;
    turned(px - .5, angle);
    aim.update(true,c,w,h,time += .02,false);
    assert.equal(aim.current, kept);
    aim.update(true,c,w,h,time += .2,false);
    assert.equal(aim.current, kept);
  }
});

test('a source that moves into the crosshair replaces one that still reaches it', t => {
  const {chart} = fixture(t), w = 1280, h = 720, c = virgoStop(t,w,h), aim = chart.aim;
  const face = row => { c.lookAt(row.x,row.y,row.z); c.updateMatrixWorld(true); };
  let time = 0, pairs = 0;
  const wide = new Vector3();
  for (let i = 72300; i < 72900 && pairs < 5; i++) {
    const row = chart.record('RGAL:' + i);
    if (Math.abs(wide.set(row.x,row.y,row.z).project(c).x) > 1 || Math.abs(wide.y) > 1 || wide.z > 1) continue;
    aim.update(false); face(row);
    aim.update(true,c,w,h,time += .2,false);
    const first = aim.current;
    if (first?.record.id !== row.id) continue;
    const next = chart.pick(c,w/2,h/2,w,h,8).find(p => p.index !== i && p.catalogue === 'RGAL' && p.distPx > 3);
    if (!next) continue;
    const other = chart.record('RGAL:' + next.index);
    face(other);
    const now = chart.pick(c,w/2,h/2,w,h,5,true)[0], still = chart.pick(c,w/2,h/2,w,h,8).some(p => p.index === i && p.distPx <= p.hitPx);
    if (now.index !== next.index || !still) continue;
    // The marker follows within a tenth of a second, the W key at once.
    aim.update(true,c,w,h,time += .02,false);
    assert.equal(aim.current, first);
    const flight = aim.acquire(undefined,c,w,h,time);
    assert.equal(flight.record.id, other.id);
    aim.releaseRay();
    face(row); aim.update(true,c,w,h,time += .2,false);
    assert.equal(aim.current.record.id, row.id);
    face(other); aim.update(true,c,w,h,time += .11,false);
    assert.equal(aim.current.record.id, other.id);
    pairs++;
  }
  assert.ok(pairs > 2, pairs + ' pairs');
});

test('every photograph under the pointer is found, also in the crowd of Virgo', t => {
  const {chart} = fixture(t), w = 1920, h = 1080, c = virgoStop(t,w,h);
  // Thirty-nine other centres are closer to this place than that of the photograph.
  const hit = chart.pick(c,885,357,w,h,8,true)[0];
  assert.equal(hit.index, 72695);
  assert.ok(hit.distPx > 10 && hit.distPx <= hit.hitPx);
  // Compare with every photograph in the table, without an index or a limit.
  const p = new Vector3(), m = new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements;
  const drawn = [];
  for (let i = 0; i < rgal.length; i += 4) if (survey.tables.photos[i+2]) {
    p.fromArray(rgal, i).multiplyScalar(unit);
    const depth = m[3]*p.x + m[7]*p.y + m[11]*p.z + m[15];
    if (depth <= 0) continue;
    const row = {catalogue:'RGAL', index:i/4, depth, x:p.x, y:p.y, z:p.z};
    p.project(c);
    drawn.push([row, (1+p.x)*w/2, (1-p.y)*h/2]);
  }
  let covered = 0;
  for (let y = 12; y < h; y += 24) for (let x = 12; x < w; x += 24) {
    const under = drawn.some(([row,px,py]) => {
      row.distPx = Math.hypot(px-x, py-y);
      return row.distPx < 84 && row.distPx <= guideRadius(survey,row,c,x,y,w,h);
    });
    const first = chart.pick(c,x,y,w,h,8,true)[0];
    if (under) covered++;
    if (under) assert.ok(first && first.distPx <= first.hitPx, x + ', ' + y);
    if (under && first.distPx > 1.5) assert.ok(first.distPx <= guideRadius(survey,first,c,x,y,w,h), x + ', ' + y);
  }
  assert.ok(covered > 200, covered + ' places');
});

test('the pointer mark shows only the name, the flight hint appears at most twice and never after a flight, and T to centre waits until asked', async t => {
  const {createChartControls} = await import('../src/chart-controls.js');
  const {surveyName} = await import('../src/galaxy-record.js');
  const prevMatch = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { if (prevMatch === undefined) delete globalThis.matchMedia; else globalThis.matchMedia = prevMatch; });

  const {chart} = fixture(t), {get, Node} = page(t), w = 393, h = 852;
  const c = cameraFor(w, h);
  c.position.set(130, 88, 145); c.lookAt(-8, 6, -12); c.updateMatrixWorld(true);
  survey.draw(h, 1, 1, false, 0);
  // Find three distinct single galaxies in view.
  const rows = [];
  const p = new Vector3();
  for (let i = 0; i < 6000 && rows.length < 3; i++) {
    const row = chart.record('RGAL:' + i);
    p.set(row.x, row.y, row.z).project(c);
    if (Math.abs(p.x) > .8 || Math.abs(p.y) > .8 || p.z >= 1) continue;
    const x = (1 + p.x) * w * .5, y = (1 - p.y) * h * .5;
    if (Math.hypot(x - w * .5, y - h * .5) < 40) continue;
    const pick = chart.pointed(c, x, y, w, h, 8, 6, true);
    if (!pick.survey && pick.rows[0]?.catalogue === 'RGAL' && pick.rows[0].index === i && !rows.some(r => r.row.id === row.id)) {
      rows.push({ row, x: x + 4, y: y + 8 });
    }
  }
  assert.equal(rows.length, 3, 'three distinct galaxies in view');

  // 1. Fresh visit: "T to centre" is not shown before key T or pointer centre use; hint shows at most twice.
  const controls = createChartControls({ chart, canvas: new Node(), centre: () => true, visit: () => {} });
  t.after(() => controls.dispose());
  chart.aim.update(true, c, w, h, 0, false);
  assert.ok(chart.aim.current && !chart.aim.current.centred);
  controls.update(true, true, null, false, c, w, h, true);
  assert.equal(get('chartSpot').lastElementChild.textContent, '', 'T to centre is absent before centre use');

  // Hover 1st galaxy: shows only name + "Click to fly, Hold W" (no survey source).
  controls.hover(rows[0].x, rows[0].y, c);
  const firstCaption = get('chartSpot').lastElementChild.textContent;
  assert.equal(firstCaption, surveyName(rows[0].row) + '\nClick to fly, Hold W');
  assert.doesNotMatch(firstCaption, /2MRS|SDSS|DESI|Cosmicflows/);

  // Re-hovering the same galaxy in the next frame keeps the hint without burning the second count.
  controls.update(true, true, null, false, c, w, h, true);
  assert.equal(get('chartSpot').lastElementChild.textContent, surveyName(rows[0].row) + '\nClick to fly, Hold W');

  // Leave and hover 2nd galaxy: hint appears a second time.
  controls.hideHover();
  controls.hover(rows[1].x, rows[1].y, c);
  assert.equal(get('chartSpot').lastElementChild.textContent, surveyName(rows[1].row) + '\nClick to fly, Hold W');

  // Leave and hover 3rd galaxy: hint never appears a third time; only the name is shown.
  controls.hideHover();
  controls.hover(rows[2].x, rows[2].y, c);
  assert.equal(get('chartSpot').lastElementChild.textContent, surveyName(rows[2].row));

  // Hovering galaxies away from the centre still does not turn on "T to centre".
  controls.hideHover();
  controls.update(true, true, null, false, c, w, h, true);
  assert.equal(get('chartSpot').lastElementChild.textContent, '');

  // After key T (centreHere), "T to centre" is allowed for an off-centre target.
  controls.centreHere();
  controls.update(true, true, null, false, c, w, h, true);
  assert.equal(get('chartSpot').lastElementChild.textContent, 'T to centre');

  // 2. Fresh visit: after the first flight, the hint never appears again (even if shown only once before).
  const flown = [];
  const second = createChartControls({ chart, canvas: new Node(), centre: () => true, visit: (...a) => flown.push(a) });
  t.after(() => second.dispose());
  second.update(true, true, null, false, c, w, h, true);
  second.hover(rows[0].x, rows[0].y, c);
  assert.equal(get('chartSpot').lastElementChild.textContent, surveyName(rows[0].row) + '\nClick to fly, Hold W');
  // Click to fly (first flight).
  second.hover(rows[0].x, rows[0].y, c, true, false);
  assert.equal(flown.length, 1);
  // Hover 2nd galaxy after the first flight: only its name, no hint.
  second.hover(rows[1].x, rows[1].y, c);
  assert.equal(get('chartSpot').lastElementChild.textContent, surveyName(rows[1].row));
});
