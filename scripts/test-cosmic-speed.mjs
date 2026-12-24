// Run with node --test scripts/test-cosmic-speed.mjs
// Exercise the real free flight and wheel handlers without a renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as T from 'three';
import { decodeSurvey } from '../src/survey-catalogue.js';

function flightModule(source) {
  function block(begin, end) {
    const i = source.indexOf(begin), j = source.indexOf(end, i + 1);
    assert.ok(i >= 0 && j > i, begin);
    return source.slice(i, j);
  }
  return `
    import * as T from 'three';
    import { clamp, smooth, lerp, damp } from '/saltkit/engine/math.js';
    import { GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z, KM_PER_AU, KM_PER_LY } from './config.js';
    import { ScaleFlight, scaleFlightStep } from '/saltkit/engine/scale-track.js';
    import { ESA_CONTEXT } from './esa-context.js';
    import { NEIGHBOURS } from './local-group.js';
    import { CLUSTER_POSITIONS } from './cluster-positions.js';
    const virgo = CLUSTER_POSITIONS.VIRGO;
    export const local = [virgo, ...ESA_CONTEXT, ...NEIGHBOURS.values()];
    export function rig(origin, aim, domain = 'cosmic') {
      const freeDomain = domain, freePos = origin.clone(), freeVel = new T.Vector3();
      const camera = new T.PerspectiveCamera();
      camera.position.copy(origin);
      camera.lookAt(aim);
      const freeEuler = new T.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      const _move = new T.Vector3(), _fwd = new T.Vector3(), _right = new T.Vector3();
      const _up = new T.Vector3(0, 1, 0), _tmp = new T.Vector3();
      const keys = {f:1, b:0, r:0, l:0, u:0, d:0, boost:0};
      const chart = {current:null, aim:{current:null}};
      const course=null, courseKeys=()=>{}, steerCourse=()=>{};
      const hud = {flightPractice: null};
      const cosmic = {}, mountScene = () => {}, aimCamera = () => {}, focusNebula = null, locatedStar = null, leaving = null, hop = null, dawn = -1, drawDawn = () => {};
      const solar = {update(){}, bodies:[{c:new T.Vector3(), r:1}]}, earthGaia = solar;
      const lens = {}, glare = {}, sky = {}, dimensions = {}, renderer = {}, GAL_TO_ECLIPTIC_QUAT = {};
      let simTime = 0, lights, distLabel, distKm, starLabel, earthPinsFade, portrait;
      let freeHoldSec = 0, freeBoostSmooth = 1, freeBaseSmooth = -1, freeMul = 1, freeGlide = null;
  ` + block('  function approachStep(', '\n  function approachLabel(') + `
      let movingCloser = false;
      const realGalaxiesVisible = false, focusNeighbour = null, solarFocus = null;
      function pinch(ratio) {
        const chartAim = chart.aim, lesson = hud.flightPractice;
  ` + block('            const h=focusNebula||locatedStar||focusNeighbour;',
      '          }\n        }\n      } else {\n        pinchDist = curD;') + `
      }
      function wheel(deltaY, deltaMode = 0) {
        const ev = {deltaY, deltaMode}, chartAim = chart.aim;
        const rest = {wake(){}}, stage = {request(){}};
  ` + block("      if (freeDomain === 'solar' && solarFocus && !freeGlide) {\n        solarFocus.tDist = clamp(solarFocus.tDist * factor",
      '        hud.setFreeMul(freeMul);') + `
        }
        return freeMul;
      }
      function frame(sec, scripted = false) {
        freeGlide = scripted ? {} : null;
  ` + block('      let base = 0.2,', '      const wasGliding = !!freeGlide;') + `
        if (scripted) return base;
  ` + block('        if (hasMoveKey) freeHoldSec', '      }\n      for (const b of bodies) {') + `
        return base;
      }
      return {frame, keys, wheel, pinch, chart, pos:freePos, vel:freeVel,
        inward(){const active = movingCloser; movingCloser = false; return active},
        get travel(){return freePos.distanceTo(origin)}};
    }
  `;
}

const engine = new URL('../src/engine.js', import.meta.url).href;
const config = new URL('../src/config.js', import.meta.url).href;
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id.startsWith('/saltkit/')) return {
      url:new URL('../../salt-engine/' + id.slice(9), import.meta.url).href, shortCircuit:true
    };
    return next(id, context);
  },
  load(url, context, next) {
    const loaded = next(url, context);
    if (url !== engine && url !== config) return loaded;
    const source = Buffer.from(loaded.source).toString('utf8').replaceAll('\r\n', '\n');
    return {format:'module', shortCircuit:true,
      source:url === config ? 'const window = {};\n' + source : flightModule(source)};
  }
});
const { rig, local } = await import(engine);
const { createChartedGalaxies, modelFrame, surveyRecord } = await import('../src/charted-galaxies.js');
const { fitVerticalFov } = await import('/saltkit/engine/viewport.js');
const { scaleState } = await import('../src/cosmic-scale.js');
const { matchShapes } = await import('../src/survey-detail.js');
hooks.deregister();

function input(name) {
  const b = readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}
const rgal = decodeSurvey(input('real-galaxies'), 'RGAL').data;
const tables = {rgal, shapes:matchShapes(input('2mrs-shapes'), rgal)};
const web = new T.Vector3(130, 88, 145), view = new T.Vector3(-8, 6, -12);
const origin = new T.Vector3();
const model = index => modelFrame(surveyRecord(tables, 'RGAL:' + index));

function run(r, seconds, hz = 60) {
  for (let i = 0; i < Math.round(hz * seconds); i++) r.frame(1 / hz);
  return r.travel;
}

test('small taps, sustained input and release work across refresh rates', () => {
  for (const hz of [20, 30, 60, 120]) {
    const tap = rig(web, view);
    run(tap, .1, hz);
    tap.keys.f = 0;
    run(tap, 2, hz);
    assert.ok(tap.travel > 1.4 && tap.travel < 2);
    assert.equal(tap.vel.lengthSq(), 0);
    const forward = rig(web, view), back = rig(web, view);
    back.keys.f = 0;
    back.keys.b = 1;
    // At 60 Hz the former distances were 24.83, 73.24 and 210.58.
    assert.ok(run(forward, 1, hz) > 70 && forward.travel < 80);
    assert.ok(run(forward, 1, hz) > 145 && forward.travel < 160);
    assert.ok(run(back, 3, hz) > 700 && back.travel < 770);
    assert.ok(run(back, 5, hz) < 4400 && back.vel.length() <= 720);
  }
});

test('manual trim, boost, diagonal movement and wheel units remain independent', () => {
  const slow = rig(web, view), fast = rig(web, view), boosted = rig(web, view);
  const a = rig(web, view), b = rig(web, view), c = rig(web, view);
  assert.equal(a.wheel(48), b.wheel(3, 1));
  assert.equal(a.wheel(-48), 1);
  assert.equal(a.wheel(120), c.wheel(1, 2));
  for (let i = 0; i < 10; i++) {
    slow.wheel(120);
    fast.wheel(-120);
  }
  assert.equal(slow.wheel(0), .25);
  assert.equal(fast.wheel(0), 4);
  boosted.keys.boost = 1;
  const normal = rig(web, view), diagonal = rig(web, view);
  diagonal.keys.r = 1;
  for (const r of [slow, fast, boosted, normal, diagonal]) r.frame(1 / 60);
  assert.ok(Math.abs(slow.travel / normal.travel - .25) < 1e-10);
  assert.ok(Math.abs(fast.travel / normal.travel - 4) < 1e-10);
  assert.ok(Math.abs(diagonal.travel / normal.travel - 1) < 1e-10);
  assert.ok(boosted.travel > normal.travel);
});

test('local landmarks, Solar System and Gaia retain their old precision', () => {
  // Flight distances after two seconds before the survey speed change.
  assert.ok(local.every(g => Math.hypot(g.x, g.y, g.z) < 60));
  for (const [pos, expected, domain] of [
    [[.62, 1.18, 1.48], .70587591521368],
    [[-2.55, -3.2, -4.75], 1.1457055615018],
    [[-16, 12, 48], 19.223689466246],
    [[28, 40, 40], 21.360863893272],
    [[.67, .1613, .24], .080993998011214],
    [[0, 0, 0], .0047162758310285],
    [[0, 0, 3], .8291348752793901, 'solar'],
    [[0, 0, 3], .728990169664745, 'earthGaia']
  ]) {
    const r = rig(new T.Vector3(...pos), origin, domain);
    assert.ok(Math.abs(run(r, 2) - expected) < 1e-10);
  }
  const glide = rig(web, view);
  glide.chart.aim.current = {...model(41321), aligned:true};
  assert.ok(Math.abs(glide.frame(1 / 60, true) - 73.0428493485789) < 1e-10);
  assert.equal(glide.travel, 0);
});

test('passing unrelated catalogue points does not pulse the speed or steer', () => {
  const clean = rig(web, view), busy = rig(web, view);
  delete clean.chart.aim;
  for (let i = 0; i < 180; i++) {
    busy.chart.aim.current = {aligned:false, radius:.01, record:{},
      centre:busy.pos.clone().add(new T.Vector3(.021, i % 3, 0))};
    clean.frame(1 / 60);
    busy.frame(1 / 60);
    assert.deepEqual(busy.pos, clean.pos);
    assert.deepEqual(busy.vel, clean.vel);
  }
});

test('real galaxy approaches stay on the original bearing and brake before entry', () => {
  // The old selected flights took 31.00, 33.20, 38.65 and 18.73 s at 60 Hz.
  for (const id of [1198, 1768, 1818, 41321]) {
    const g = model(id);
    const line = new T.Line3(web, g.centre);
    const point = new T.Vector3();
    const arrivals = [];
    for (const hz of [20, 30, 60, 120]) {
      const r = rig(web, g.centre);
      if (hz === 60) r.chart.current = g;
      else r.chart.aim.current = {...g, aligned:true};
      let d = web.distanceTo(g.centre);
      for (let i = 1; i <= 8 * hz; i++) {
        r.frame(1 / hz);
        const next = r.pos.distanceTo(g.centre);
        assert.ok(next < d && next > .88 * d);
        assert.ok(line.closestPointToPoint(r.pos, true, point).distanceTo(r.pos) < 1e-8);
        d = next;
        if (d <= g.radius) {
          arrivals.push(i / hz);
          assert.ok(r.vel.length() < g.radius * .6);
          r.keys.f = 0;
          run(r, 2, hz);
          assert.ok(r.pos.distanceTo(g.centre) > g.radius * .85);
          break;
        }
      }
    }
    assert.equal(arrivals.length, 4);
    assert.ok(Math.min(...arrivals) > 4);
    assert.ok(Math.max(...arrivals) - Math.min(...arrivals) < .1);
  }
});

test('the real survey picker, speed and touch controls agree on the same target', async () => {
  for (const [w, h, hz, action, id] of [
    [1280, 720, 60, 'key', 1198], [393, 852, 30, 'key', 1818],
    [1280, 720, 60, 'wheel', 1768], [393, 852, 30, 'pinch', 41321]
  ]) {
    const g = model(id), r = rig(web, g.centre);
    const camera = new T.PerspectiveCamera(fitVerticalFov(52, w / h), w / h, .15, 2800);
    camera.position.copy(web);
    camera.lookAt(g.centre);
    let jobs = 0;
    // Keep the worker pending to exercise the real index and request timing
    // without building a stellar volume or starting any rendering.
    const chart = createChartedGalaxies(new T.Scene(), {tables, catalogueVisible:true}, true,
      () => ({postMessage(){jobs++}, terminate(){}}));
    r.chart.aim = chart.aim;
    try {
      if (id === 1198) {
        // This measured galaxy spans only 0.13 CSS pixels in radius here.
        // A small angular miss must leave the wheel in manual trim mode.
        const focal = h * .5 * camera.projectionMatrix.elements[5];
        camera.rotateY(Math.atan(.2 / focal));
        camera.updateMatrixWorld(true);
        chart.aim.update(true, camera, w, h, 0, true);
        assert.equal(chart.aim.current?.record.id, g.record.id);
        assert.equal(chart.aim.current.centred, false);
        assert.ok(r.wheel(-120) > 1);
        assert.equal(r.wheel(120), 1);
        assert.equal(r.travel, 0);
        chart.aim.update(false);
        camera.lookAt(g.centre);
      }
      let d = web.distanceTo(g.centre);
      for (let i = 0; i < 8 * hz && d > g.radius; i++) {
        camera.position.copy(r.pos);
        camera.updateMatrixWorld(true);
        const survey = !!chart.aim.current?.aligned;
        const state = scaleState(r.pos.x, r.pos.y, r.pos.z, 'web', survey, false);
        const inward = action === 'key' || r.inward();
        if (i) assert.ok(inward);
        chart.aim.update(state.compressed && !state.blend && !state.beyond, camera, w, h, i / hz, inward);
        assert.equal(chart.aim.current?.record.id, g.record.id);
        if (action === 'pinch') r.pinch(.75);
        else if (action === 'wheel') assert.equal(r.wheel(-120), 1);
        else r.frame(1 / hz);
        const next = r.pos.distanceTo(g.centre);
        // At long range one tick removes up to 0.96 log units. Near the
        // visible disc both gestures ease into smaller steps.
        const minRatio = action === 'key' ? .75 : d <= g.radius * 1.2 ? .80 : Math.exp(-.96);
        assert.ok(next < d && next > minRatio * d, action + ' at ' + d / g.radius + ' radii moved to ' + next / d);
        if (action !== 'key') assert.ok(chart.aim.current.aligned);
        d = next;
      }
      assert.ok(d <= g.radius);
      assert.equal(chart.current, null);
      await Promise.resolve();
      assert.equal(jobs, 1);
    } finally {
      chart.dispose();
    }
  }
});

test('maximum trim and boost cannot carry web momentum past the Milky Way', () => {
  for (const hz of [20, 60, 120]) {
    const r = rig(web, origin);
    r.keys.boost = 1;
    for (let i = 0; i < 10; i++) r.wheel(-120);
    for (let i = 0; i < 5 * hz && r.pos.length() >= .1; i++) {
      const before = r.pos.length();
      const base = r.frame(1 / hz);
      if (before < 112) assert.ok(r.vel.length() <= 12 * base + 1e-10);
      if (before < 68) assert.ok(r.pos.length() >= before * (1 - 4.8 / hz) - 1e-10);
      assert.ok(r.pos.dot(web) > 0);
    }
    assert.ok(r.pos.length() < .1);
  }
});

test('the first step from rest respects an already centred galaxy', () => {
  const g = model(41321);
  const start = web.clone().sub(g.centre).setLength(g.radius * 3).add(g.centre);
  for (const hz of [20, 30, 60, 120]) {
    for (const idle of [0, .5]) for (const key of ['f', 'b', 'r']) {
      const r = rig(start, g.centre);
      r.chart.aim.current = {...g, centred:true, aligned:false};
      r.keys.f = 0;
      run(r, idle, hz);
      r.keys[key] = 1;
      r.frame(1 / hz);
      const ratio = r.pos.distanceTo(g.centre) / g.radius;
      assert.ok(r.travel > 0 && r.travel < g.radius * .01);
      if (key === 'f') assert.ok(ratio < 3);
      if (key === 'b') assert.ok(ratio > 3);
    }
  }
});

test('boost cannot jump over small models, even with late focus at 20 Hz', () => {
  const r = rig(web, view);
  r.keys.boost = 1;
  for (let i = 0; i < 10; i++) r.wheel(-120);
  run(r, .45, 20);
  const centre = r.pos.clone().addScaledVector(r.vel.clone().normalize(), .02);
  const g = {centre, radius:.001, record:{}, aligned:true};
  r.chart.aim.current = g;
  let d = .02;
  for (let i = 0; i < 50 && d > g.radius; i++) {
    r.frame(.05);
    const next = r.pos.distanceTo(centre);
    assert.ok(next >= .85 * d && next < d);
    d = next;
  }
  assert.ok(d <= g.radius);
});

test('the model remains controllable when turning away and leaving its radius', () => {
  const g = model(41321);
  const start = g.centre.clone().add(new T.Vector3(0, 0, g.radius * 1.6));
  const r = rig(start, g.centre);
  r.chart.aim.current = {...g, aligned:false};
  r.keys.f = 0;
  r.keys.b = 1;
  run(r, .5);
  assert.ok(r.travel > 0 && r.travel < g.radius * .1);
  r.chart.aim.current = null;
  let d = r.pos.distanceTo(g.centre);
  for (let i = 0; i < 180; i++) {
    r.frame(1 / 60);
    const next = r.pos.distanceTo(g.centre);
    assert.ok(next > d && next < d * 1.1);
    d = next;
  }
  assert.ok(d > 10);
});
