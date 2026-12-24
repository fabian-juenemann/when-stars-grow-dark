// CPU-only checks of the chart planner and the actual engine navigation branches.
// Run with node --test scripts/test-chart-flight.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as T from 'three';
import { planFlight, planChartFlight, sampleFlight } from '../src/cosmic-flight.js';
import { ScaleFlight, scaleFlightStep } from '../../salt-engine/engine/scale-track.js';
import { scaleState } from '../src/cosmic-scale.js';
import { decodeSurvey } from '../src/survey-catalogue.js';

// Load the same navigation closures as the app. Supply only the platform and
// model lifecycle stubs. A moved branch must be reviewed instead of silently
// falling back to an old copy of the transition logic.
function navigationModule(source) {
  function block(start, end) {
    const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
    assert.ok(a >= 0 && b > a, 'Navigation anchor missing ' + start);
    return source.slice(a, b);
  }
  return `
  export default function rig(api, initial, reduced = false) {
    const { T, planFlight, planChartFlight, sampleFlight, ScaleFlight, scaleFlightStep, fitVerticalFov, surveyPose, states } = api;
    const freePos = initial.pos.clone(), freeEuler = initial.angles.clone(), freeVel = new T.Vector3();
    const camera = new T.PerspectiveCamera(52, 16 / 9, .000001, 3000);
    camera.position.copy(freePos); camera.quaternion.setFromEuler(freeEuler);
    const dimensions = {y:720}, _tmp = new T.Vector3(), _aim = new T.Vector3();
    const mode = 'free', activeSceneKey = 'cosmic', trail = [], window = {matchMedia:()=>({matches:reduced})};
    const SOLAR_X=.53, SOLAR_Y=.0013, SOLAR_Z=0, NEIGHBOURS=new Map();
    const COSMIC_GAL_SET=new Set(), COSMIC_STOPS=new Set(), SURVEY_STOPS=new Set(['web']);
    const chartAim = {model:null};
    const stage = {request(){}}, hud = {}, rest = {wake(){}}, chartUI = {dismiss(){}, forgetTap(){}};
    const audio = {}, warp = null, cosmic = {setState(){}}, clearSolarFocus = ()=>{};
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
    const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)};
    const isSurveyRow=id=>states.has(id), surveyName=row=>row.id;
    let freeDomain='cosmic', freeStopReqId=0, openCaseReqId=0, freeGlide=null;
    let freeMul=initial.speed, freeStopKey=initial.key, realGalaxiesVisible=initial.survey;
    let freeHoldSec=0, freeBoostSmooth=1, freeBaseSmooth=-1, motionYaw=null;
    let enteringStar=false, preCaseReturn=null, arrival=null;
    let locatedStar=null, focusNebula=null, focusNeighbour=null, sightline=null;
    // Where the eye was whenever the next frame had to start without a past.
    const cuts = [], forgetPast = () => { cuts.push(freePos.clone()); };
    // This navigation rig supplies the same optional probe to forward and
    // return requests. Shader compilation has a separate lifecycle test.
    const rehearseNucleus = () => Promise.resolve();
    const chart = {
      current:initial.model, waiting:null,
      record:id=>states.get(id)?.record,
      cancel(){this.waiting=null},
      async prepare(row,probe){
        if (probe !== rehearseNucleus) throw Error('Missing chart rehearsal');
        this.waiting=row.id;
        await Promise.resolve();
        this.waiting=null;
        return states.get(row.id);
      },
      clear(){this.current=null;this.cancel()},
      select(row,prepared){this.current=prepared||states.get(row.id);return this.current}
    };
  ` + block('  let opened = Infinity', '  let rewarmSky') + block('  function cancelPassage()', '  function voiceOf(')
    + block('  const resetFreeSpeed = ', '  let solarFovSmooth')
    + block('  function setSurveyMode(on)', '  function warpToCase(')
    + block('  function rememberView()', '    if(neb){') + `
    }
    function advance(sec) {
      if (!freeGlide) return;
  ` + block('        freeGlide.elapsed += sec;', '      } else if (solarFocus && freeDomain') + `
      camera.position.copy(freePos);
    }
    function gesture(candidate,ev,ratio){
      const chartAim={current:candidate}, _fwd=new T.Vector3(), lesson=hud.flightPractice;
      let movingCloser=false;
      if(ev){
  ` + block("if (freeDomain==='cosmic'&&(chart.current||!freeGlide", "} else if (!(freeDomain === 'solar' && freeGlide))") + `
        }
      }else{
  ` + block('            const h=focusNebula||locatedStar||focusNeighbour;', '          }\n        }\n      } else {\n        pinchDist') + `
      }
    }
    return {
      goFreeStop, previousView, stopHere, advance, gesture, camera, chart, trail, stage, cuts,
      get flight(){return freeGlide}, get travels(){return travels},
      state(){return {pos:freePos.clone(),angles:freeEuler.clone(),model:chart.current,
        key:freeStopKey,speed:freeMul,survey:realGalaxiesVisible}}
    };
  }`;
}

const engine = new URL('../src/engine.js', import.meta.url).href;
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id.startsWith('/saltkit/')) return {
      url: new URL('../../salt-engine/' + id.slice(9), import.meta.url).href, shortCircuit: true
    };
    return next(id, context);
  },
  load(url, context, next) {
    const loaded = next(url, context);
    if (url !== engine) return loaded;
    return { format: 'module', shortCircuit: true,
      source: navigationModule(Buffer.from(loaded.source).toString('utf8')) };
  }
});
const { default: rig } = await import(engine);
const { modelFrame, surveyRecord, surveyPose } = await import('../src/charted-galaxies.js');
const { readDesi, matchShapes } = await import('../src/survey-detail.js');
const { fitVerticalFov } = await import('/saltkit/engine/viewport.js');
hooks.deregister();

function input(name) {
  const bytes = readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
const rgal = decodeSurvey(input('real-galaxies'), 'RGAL').data;
const tables = { rgal, shapes: matchShapes(input('2mrs-shapes'), rgal), desi: readDesi(input('desi-bright')) };
const ids = ['RGAL:1198','RGAL:1768','RGAL:1818','RGAL:63735','RGAL:2522','DESI:120800'];
const states = new Map(ids.map(id => [id, modelFrame(surveyRecord(tables, id))]));
const api = { T, planFlight, planChartFlight, sampleFlight, ScaleFlight, scaleFlightStep, fitVerticalFov, surveyPose, states };
const web = new T.Vector3(130, 88, 145);
function initial(model = null, aspect = 16 / 9) {
  if (!model) return { pos:web.clone(), angles:new T.Euler(.12,-2.49,0,'YXZ'),
    key:'web', speed:3.25, survey:true, model:null };
  const { pos, aim } = surveyPose(model, web, aspect, fitVerticalFov(52, aspect),
    model.record.nucleus ? 'nucleus' : 'inside');
  const angles = new T.Euler().setFromRotationMatrix(new T.Matrix4().lookAt(pos, aim, T.Object3D.DEFAULT_UP), 'YXZ');
  return { pos, angles, key:model.record.id, speed:2.5, survey:false, model };
}

test('wheel and pinch keep the survey projection and slow continuously at the Web marker', () => {
  function prepare() {
    const target = modelFrame(surveyRecord(tables, 'RGAL:1221'));
    const start = initial();
    start.survey = false;
    start.angles.setFromRotationMatrix(new T.Matrix4().lookAt(web,target.centre,T.Object3D.DEFAULT_UP),'YXZ');
    target.centred = true;
    return {start,target,app:rig(api,start)};
  }
  const wheel = {deltaY:-120,deltaMode:0};
  for (const useWheel of [true,false]) {
    const {app,start,target} = prepare();
    const direction = app.camera.quaternion.clone();
    const r = target.radius;
    let previous = 1, ticks = 0, distance = start.pos.distanceTo(target.centre), filled = 0;
    while (distance > r && ticks++ < 60) {
      app.gesture(target,useWheel?wheel:null,.88);
      const {pos,speed} = app.state();
      const next = pos.distanceTo(target.centre);
      assert.ok(target.aligned);
      const {compressed,blend} = scaleState(pos.x,pos.y,pos.z,'web',target.aligned,false);
      assert.ok(compressed && !blend);
      assert.equal(speed,start.speed);
      assert.ok(app.camera.quaternion.equals(direction));
      assert.ok(next < distance && next > 0);
      assert.ok(1-next/distance <= previous+1e-10);
      previous = 1-next/distance;
      distance = next;
      if (!filled && next <= 2.1*r) filled = ticks;
    }
    assert.ok(filled > 0 && filled <= (useWheel?13:35));
    assert.ok(distance <= r && ticks <= (useWheel?16:43));
    assert.ok(previous < (useWheel?.20:.08));
  }
  const {app,start,target} = prepare();
  target.centred = false;
  app.gesture(target,wheel);
  assert.ok(app.state().pos.equals(start.pos));
  app.gesture(target,null,.88);
  assert.ok(Math.abs(app.state().pos.distanceTo(web)-web.length()*.81*.12)<1e-10);
  assert.ok(!target.aligned);
});

test('split trackpad events equal one wheel tick and zoom reverses before a centre crossing', () => {
  const r = .02;
  for (const scale of [.3,1,1.01,2,20,500,20000]) {
    const d = scale*r, full = d-scaleFlightStep(d,r,-.96);
    let split = d;
    for (let i=0;i<24;i++) split -= scaleFlightStep(split,r,-.04);
    assert.ok(Math.abs(split/full-1)<1e-11);
    assert.ok(Math.abs((full-scaleFlightStep(full,r,.96))/d-1)<1e-11);
    assert.equal(scaleFlightStep(d,r,0),0);
  }
  assert.ok(scaleFlightStep(0,r,-.96)>0 && scaleFlightStep(0,r,-.96)<.04*r);
});

function trace(r, from, to, fps = 30) {
  const planned = r.flight;
  assert.ok(planned && Number.isFinite(planned.duration) && planned.duration > 0);
  const frames = Math.ceil(planned.duration * fps);
  const old = r.camera.position.clone(), prev = r.camera.quaternion.clone();
  const stats = { turn:0, incoming:0, outgoing:0, reverseIn:0, reverseOut:0, first:0, last:0, travel:0, hop:0, resolved:0 };
  const focal = 360 * r.camera.projectionMatrix.elements[5];
  let model = r.chart.current;
  for (let i = 1; i <= frames; i++) {
    r.advance(i === frames ? 1 / fps + 1e-10 : 1 / fps);
    const pos = r.camera.position, q = r.camera.quaternion;
    const t = i / frames;
    const turn = prev.angleTo(q) * 180 / Math.PI;
    stats.turn = Math.max(stats.turn, turn);
    stats.travel += turn;
    for (const galaxy of [from, to]) {
      if (!galaxy) continue;
      const d0 = old.distanceTo(galaxy.centre), d1 = pos.distanceTo(galaxy.centre);
      if (focal * galaxy.radius / Math.min(d0, d1) >= 5.6)
        stats.resolved = Math.max(stats.resolved, Math.abs(Math.log(d1 / d0)));
    }
    if (model !== r.chart.current) {
      const was = model ? focal * model.radius / pos.distanceTo(model.centre) : 0;
      const next = r.chart.current ? focal * r.chart.current.radius / pos.distanceTo(r.chart.current.centre) : 0;
      stats.hop = Math.max(stats.hop, was, next);
      model = r.chart.current;
    }
    if (from && t <= .25) {
      const step = Math.log(pos.distanceTo(from.centre) / old.distanceTo(from.centre));
      stats.outgoing = Math.max(stats.outgoing, Math.abs(step));
      stats.reverseOut = Math.max(stats.reverseOut, -step);
      if (i === 1) stats.first = Math.abs(step);
    }
    if (to && t >= .75) {
      const step = Math.log(old.distanceTo(to.centre) / pos.distanceTo(to.centre));
      stats.incoming = Math.max(stats.incoming, Math.abs(step));
      stats.reverseIn = Math.max(stats.reverseIn, -step);
      if (i === frames) stats.last = Math.abs(step);
    }
    old.copy(pos);
    prev.copy(q);
  }
  assert.equal(r.flight, null);
  assert.deepEqual(r.camera.position, planned.toPos);
  assert.ok(Object.values(stats).every(Number.isFinite));
  return stats;
}

function bounded(s, turnLimit = 6) {
  // At 30 Hz a fully resolved host may change by up to 28% per frame.
  // Endpoints should settle to within 1%. A bent path can change direction
  // in empty space, but the first and last quarters must remain monotone.
  assert.ok(s.resolved < Math.log(1.28), 'Scale jump on a resolved host');
  assert.ok(s.first < .01 && s.last < .01, 'Discontinuous endpoint scale');
  assert.ok(s.reverseIn < 1e-5 && s.reverseOut < 1e-5, 'Reversed approach or departure');
  assert.ok(s.turn < turnLimit, 'Large single-frame rotation');
}

test('Both directions of every example flight settle without a jump at 30 Hz', async t => {
  const peak = { turn:0, first:0, last:0, resolved:0, travel:0, hop:0 };
  function measure(stats) {
    bounded(stats);
    for (const key of Object.keys(peak)) peak[key] = Math.max(peak[key], stats[key]);
  }
  for (const from of states.values()) {
    const broad = rig(api, initial());
    await broad.goFreeStop(from.record.id, { pose: from.record.nucleus ? 'nucleus' : 'approach' });
    bounded(trace(broad, null, from), 10);
    assert.ok(await broad.previousView());
    bounded(trace(broad, from, null));
    for (const to of states.values()) {
      if (from === to) continue;
      const start = initial(from), r = rig(api, start);
      await r.goFreeStop(to.record.id);
      assert.ok(r.flight.bridge);
      measure(trace(r, from, to));
      assert.equal(r.chart.current, to);
      const axis = to.centre.clone().sub(r.camera.position).normalize();
      assert.ok(r.camera.getWorldDirection(new T.Vector3()).angleTo(axis) < 1e-5);
      assert.ok(await r.previousView());
      measure(trace(r, to, from));
      assert.deepEqual(r.state(), start);
    }
  }
  t.diagnostic('60 inter-source legs. Maxima at 30 Hz in degrees, natural log scale and handover pixels ' +
    JSON.stringify(peak, (key, value) => typeof value === 'number' ? +value.toFixed(5) : value));
});

test('Extreme nucleus scales and arbitrary saved headings survive both screen orientations', () => {
  const from = states.get(ids[3]), to = states.get(ids[4]);
  for (const aspect of [16 / 9, 390 / 844]) {
    const start = initial(from, aspect), end = initial(to, aspect);
    assert.ok(start.pos.distanceTo(from.centre) < 1e-6);
    const saved = new T.Euler(-.4, Math.PI * 3 + .2, 0, 'YXZ');
    const f = planChartFlight(start.pos, start.angles, end.pos, to.centre, from, to, saved);
    assert.ok(f.bridge);
    const position = new T.Vector3(), angles = new T.Euler();
    const q = new T.Quaternion(), prev = new T.Quaternion();
    const n = Math.ceil(60 * f.duration);
    for (let i = 0; i <= n; i++) {
      sampleFlight(f, i / n, position, angles);
      q.setFromEuler(angles);
      assert.ok(Number.isFinite(position.lengthSq() + q.lengthSq()));
      if (!i) {
        assert.deepEqual(position, start.pos);
        assert.ok(q.angleTo(prev.setFromEuler(start.angles)) < 1e-6);
      } else assert.ok(q.angleTo(prev) < Math.PI / 45);
      prev.copy(q);
    }
    assert.deepEqual(position, end.pos);
    assert.ok(q.angleTo(prev.setFromEuler(saved)) < 1e-6);
  }
});

test('Repeated rows, coincident positions, the exact centre and a vertical bridge stay finite', () => {
  const from = states.get(ids[3]), to = states.get(ids[4]);
  const start = initial(from);
  const rotate = planChartFlight(start.pos, start.angles, start.pos, from.centre, from, to);
  assert.ok(rotate.rotationOnly && !rotate.bridge);
  assert.ok(!planChartFlight(start.pos, start.angles, web, from.centre, from, { ...from }).bridge);
  const vertical = from.centre.clone().add(new T.Vector3(0, 100, 0));
  const bridge = planChartFlight(from.centre, start.angles, vertical, vertical, from);
  assert.ok(bridge.bridge);
  const position = new T.Vector3(), angles = new T.Euler();
  for (const f of [rotate, bridge]) {
    for (const t of [0, .001, 1 / 6, .5, 5 / 6, .999, 1]) {
      sampleFlight(f, t, position, angles);
      assert.ok(Number.isFinite(position.lengthSq() + angles.x + angles.y));
    }
    assert.deepEqual(position, f.toPos);
  }
});

test('The previous view restores the exact off-axis camera, survey mode and speed', async () => {
  for (const reduced of [false, true]) {
    const start = initial(), r = rig(api, start, reduced);
    await r.goFreeStop(ids[3], {pose:'nucleus'});
    assert.equal(!!r.flight, !reduced);
    assert.equal(r.trail.length, 1);
    r.advance(20);
    assert.equal(r.state().key, ids[3]);
    assert.equal(r.state().survey, false);
    const there = r.state().pos;
    assert.equal(await r.previousView(), true);
    assert.equal(!!r.flight, !reduced);
    if (!reduced) {
      assert.ok(r.flight.bridge);
      assert.equal(await r.previousView(), false);
      r.advance(20);
    }
    assert.deepEqual(r.state(), start);
    assert.equal(r.trail.length, 0);
    assert.equal(await r.previousView(), false);
    // Without a flight both changes are jumps, and the light of the old view goes before the eye moves.
    assert.deepEqual(r.cuts, reduced ? [start.pos, there] : []);
  }
});

test('Stopping on either side of the transfer retains the current model and a reversible camera', async () => {
  for (const returning of [false, true]) for (const late of [false, true]) {
    const start = initial(states.get(ids[3])), r = rig(api, start);
    await r.goFreeStop(ids[4], {pose:'nucleus'});
    if (returning) {
      r.advance(20);
      assert.equal(await r.previousView(), true);
    }
    assert.ok(r.flight.handover);
    r.advance(r.flight.duration * (late ? .91 : .08));
    assert.equal(!!r.flight.handover, !late);
    const before = r.state();
    assert.equal(r.stopHere(), true);
    assert.equal(r.flight, null);
    assert.equal(r.stopHere(), false);
    const after = r.state();
    assert.deepEqual(after.pos, before.pos);
    assert.deepEqual(after.angles, before.angles);
    assert.equal(after.model.record.id, ids[returning !== late ? 4 : 3]);
    assert.equal(after.key, after.model.record.id, 'A stopped flight must identify the retained model');
    assert.equal(r.trail.length, 1);
    assert.equal(await r.previousView(), true);
    r.advance(20);
    assert.deepEqual(r.state(), start);
  }
});

test('A cancelled or stale preparation cannot take over a newer request', async () => {
  const start = initial(states.get(ids[3])), r = rig(api, start);
  const old = r.goFreeStop(ids[4]);
  assert.deepEqual([r.chart.waiting, r.travels], [ids[4], 1]);
  assert.equal(r.stopHere(), true);
  await old;
  assert.equal(r.travels, 0, 'no choice stays open');
  assert.equal(r.flight, null);
  assert.deepEqual(r.state(), start);
  assert.equal(r.trail.length, 0);
  await Promise.all([r.goFreeStop(ids[4]), r.goFreeStop(ids[1])]);
  assert.equal(r.trail.length, 1);
  r.advance(20);
  assert.equal(r.state().model.record.id, ids[1]);
  const pending = r.previousView();
  assert.equal(r.travels, 1);
  r.stage.disposed = true;
  assert.equal(await pending, false);
  assert.equal(r.travels, 0);
  assert.equal(r.flight, null);
  assert.equal(r.trail.length, 1);
});
