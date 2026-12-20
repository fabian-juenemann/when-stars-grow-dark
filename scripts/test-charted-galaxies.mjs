// Run node --test scripts/test-charted-galaxies.mjs from the application directory.
// Use the actual five packed tables, the survey's own buffers and the
// worker's actual transfer list. No browser, renderer or network required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { planChartFlight, sampleFlight } from '../src/cosmic-flight.js';

const aliases = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return {url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true};
  }
});
const { createChartedGalaxies, displayRadius, surveyPose } = await import('../src/charted-galaxies.js');
const { createSurveyField } = await import('../src/survey-field.js');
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
  const {chart,workers} = fixture(t);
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

test('source buttons request the displayed disc or galaxy view and reset on a new selection', async t => {
  const {createChartControls, surveyFacts} = await import('../src/chart-controls.js');
  const {chart} = fixture(t);
  const nodes = new Map(), calls = [];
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
