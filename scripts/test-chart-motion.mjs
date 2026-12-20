// CPU checks of camera orientation, changes of scale and the shared model.
// Run with node --test scripts/test-chart-motion.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as T from 'three';
import { planChartFlight, sampleFlight, chartModelGain } from '../src/cosmic-flight.js';
import { decodeSurvey } from '../src/survey-catalogue.js';

const hooks = registerHooks({
  resolve(id, context, next) {
    if (id.startsWith('/saltkit/')) return {
      url: new URL('../../salt-engine/' + id.slice(9), import.meta.url).href, shortCircuit: true
    };
    return next(id, context);
  }
});
const { modelFrame, surveyRecord, surveyPose } = await import('../src/charted-galaxies.js');
const { readDesi, matchShapes } = await import('../src/survey-detail.js');
hooks.deregister();

function input(name) {
  const bytes = readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
const rgal = decodeSurvey(input('real-galaxies'), 'RGAL').data;
const tables = { rgal, shapes: matchShapes(input('2mrs-shapes'), rgal), desi: readDesi(input('desi-bright')) };
const models = ['RGAL:1198','RGAL:1768','RGAL:1818','RGAL:63735','RGAL:2522','DESI:120800']
  .map(id => modelFrame(surveyRecord(tables, id)));
const degrees = 180 / Math.PI;
function view(model, from = new T.Vector3(130,88,145), pose = model.record.nucleus ? 'nucleus' : 'inside') {
  const { pos, aim } = surveyPose(model, from, 16 / 9, 52, pose);
  const angles = new T.Euler().setFromRotationMatrix(new T.Matrix4().lookAt(pos, aim, T.Object3D.DEFAULT_UP), 'YXZ');
  return { pos, angles, model };
}
function leg(start, end, returning = false) {
  return planChartFlight(start.pos, start.angles, end.pos, end.model.centre, start.model, end.model,
    returning ? end.angles : null);
}
function at(f, u, model) {
  const pos = new T.Vector3(), angles = new T.Euler();
  sampleFlight(f, u, pos, angles);
  return { pos, angles, model };
}

function measure(start, end, returning, full) {
  const f = leg(start, end, returning);
  const pos = new T.Vector3(), angles = new T.Euler(), before = start.pos.clone();
  const q = new T.Quaternion(), prevQ = new T.Quaternion().setFromEuler(start.angles);
  const step = new T.Vector3(), prevStep = new T.Vector3();
  const n = Math.ceil(30 * f.duration);
  const result = { turn:0, acceleration:0, yaw:0, bend:0, scale:0, speed:0 };
  const entry = at(f, 0, start.model);
  assert.deepEqual(entry.pos, start.pos);
  assert.ok(q.setFromEuler(entry.angles).angleTo(prevQ) < 1e-6);
  let speed = 0, turn = 0, previousYaw = start.angles.y;
  for (let i = 1; i <= n; i++) {
    sampleFlight(f, i / n, pos, angles);
    const rotation = prevQ.angleTo(q.setFromEuler(angles)) * degrees;
    result.turn = Math.max(result.turn, rotation);
    result.acceleration = Math.max(result.acceleration, Math.abs(rotation - turn));
    result.yaw += Math.abs(angles.y - previousYaw);
    previousYaw = angles.y;
    turn = rotation;
    step.subVectors(pos, before);
    const currentSpeed = step.length();
    if (full && i > 1 && i < n) {
      result.bend = Math.max(result.bend, step.angleTo(prevStep) * degrees);
      if (i > 10 && n - i > 10) result.speed = Math.max(result.speed, Math.abs(Math.log(currentSpeed / speed)));
    }
    const model = f.duration * i / n < (f.swapAt ?? 0) ? start.model : end.model;
    const d0 = before.distanceTo(model.centre), d1 = pos.distanceTo(model.centre);
    if (738 * model.radius / Math.min(d0,d1) > .75)
      result.scale = Math.max(result.scale, Math.abs(Math.log(d1 / d0)));
    speed = currentSpeed;
    before.copy(pos);
    prevQ.copy(q);
    prevStep.copy(step);
  }
  assert.deepEqual(pos, end.pos);
  assert.ok(q.angleTo(prevQ.setFromEuler(end.angles)) < 1e-6);
  assert.ok(result.yaw <= Math.PI + 1e-8, 'The return must not involve two half turns');
  assert.ok(result.turn < 3.5 && result.acceleration < .20, 'Sudden change of camera orientation');
  assert.ok(result.scale < Math.log(1.25), 'Sudden change of apparent size');
  return result;
}

test('Off-axis views make a single turn and pass smoothly around each resolved host', () => {
  for (const a of models) for (const b of models) {
    if (a === b) continue;
    const start = view(a);
    for (const pose of ['approach','inside','pole','edge','nucleus']) {
      const end = view(b, start.pos, pose);
      for (const motion of [measure(start,end,false,true), measure(end,start,true,true)]) {
        assert.ok(motion.bend < 10, 'Hairpin in the direction of travel');
        assert.ok(motion.speed < .22, 'Abrupt change in cruise speed');
      }
    }
  }
});

test('Stopping before, during or after a transfer permits a direct new flight', () => {
  for (const [a,b] of [[5,0],[0,5],[2,1],[1,2],[4,3],[3,4],[0,4],[3,0]]) {
    const initial = view(models[a]), visit = view(models[b], initial.pos, 'nucleus');
    for (const returning of [false,true]) {
      const start = returning ? visit : initial, end = returning ? initial : visit;
      const flight = leg(start, end, returning);
      const change = flight.swapAt / flight.duration;
      for (const u of [.015,.08,.23,.43,.48,.5,.57,.65,.82,.91,.985,change-.001,change,change+.001]) {
        const stopped = at(flight, u, u < change ? start.model : end.model);
        measure(stopped, initial, true);
        measure(stopped, view(end.model, stopped.pos, 'nucleus'), false);
        measure(stopped, view(models[a+b === 5 ? 4 : 5], stopped.pos, 'nucleus'), false);
      }
    }
  }
});

test('Close neighbours hand over through the survey points and a stop restores the model', () => {
  const start = view(models[2]), end = view(models[1], start.pos, 'approach');
  const f = leg(start, end);
  const pos = at(f, f.swapAt / f.duration).pos;
  const pixels = model => 738 * model.radius / pos.distanceTo(model.centre);
  assert.ok(pixels(start.model) > 4 && pixels(end.model) > 4);
  assert.ok(Math.abs(pixels(start.model) - pixels(end.model)) < .02);
  for (const fps of [20,30,60,120]) {
    const dt = 1 / fps;
    let gain = 1, previous = 1;
    for (let i = 0; i <= Math.ceil(f.duration * fps); i++) {
      f.elapsed = i * dt;
      gain = chartModelGain(f, gain, dt);
      assert.ok(Math.abs(gain - previous) <= dt * 4 + 1e-8);
      if (Math.abs(f.elapsed - f.swapAt) <= dt) assert.equal(gain, 0);
      previous = gain;
    }
    assert.equal(gain, 1);
    gain = 0;
    for (let i = 0; i < fps / 2; i++) gain = chartModelGain(null, gain, dt);
    assert.equal(gain, 1);
  }
});
