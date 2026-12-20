// Run node --test scripts/test-opening-flight.mjs without a renderer.
// Track time is in camera units. openingTime maps seconds of narration to it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { ScaleTrack } from '../../salt-engine/engine/scale-track.js';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const {
  createOpeningFlight, openingTime, openingFrame, OPENING_SECONDS, OPENING_RATE, OPENING_EXIT_RATE
} = await import('../src/opening-flight.js');
const { NEIGHBOURS } = await import('../src/local-group.js');
const { VIRGO_ELLIPTICAL: m87 } = await import('../src/virgo-field.js');
const config = await import('../src/config.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

// Read the actual Act 1 keyframes without running the application or keeping
// a second copy of the orbit. Only numbers and the three Solar offsets occur.
const engine = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const keys = engine.match(/const act1Track\s*=\s*new ScaleTrack\((\[[\s\S]*?\])\s*,\s*\{\s*log:\s*(\[[^\]]+\])/);
assert.ok(keys, 'Expected the Act 1 orbit in engine.js');
const orbit = new ScaleTrack(JSON.parse(keys[1].replace(/\bSOLAR_[XYZ]\b/g, k => config[k])), { log: JSON.parse(keys[2]) });
const flight = createOpeningFlight();
const m31 = NEIGHBOURS.get('M31');
const aspects = [21/9, 16/9, 4/3, 1, 390/844];
const handoff = 14.5;
const zero = new Vector3();

function sample(t, aspect=16/9, yaw=0, pitch=0, orbitOnly=false, pull=1, drift=0) {
  const camera = new PerspectiveCamera(50, aspect);
  const rest = orbit.sample(t);
  let frame;
  if (orbitOnly) {
    // Independent spherical construction of sampleOrbitTrack's first pose.
    const [d, az, el, x, y, z, fov, roll] = rest;
    const aim = new Vector3(x,y,z);
    camera.position.setFromSphericalCoords(d, Math.PI/2-el, az).add(aim);
    camera.lookAt(aim);
    camera.rotateZ(roll).rotateY(yaw).rotateX(pitch);
    camera.fov = fov;
    camera.near = Math.min(.05, Math.max(.000002, d*.008));
    camera.far = Math.max(540, d*4.2);
    frame = { d, origin: zero };
  } else {
    frame = flight(camera, t, yaw, pitch, pull, drift, rest);
    assert.deepEqual(camera.position.toArray(), [frame.cx, frame.cy, frame.cz]);
  }
  camera.fov = fitVerticalFov(camera.fov, aspect);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // The sampler reuses its frame and origin. Retain independent snapshots.
  const eye = camera.position;
  const forward = camera.getWorldDirection(new Vector3());
  const up = new Vector3(0,1,0).applyQuaternion(camera.quaternion);
  const survey = eye.clone().sub(frame.origin);
  return { camera, eye, survey, forward, up, fov: camera.fov, near: camera.near, far: camera.far,
    d: frame.d, local: frame.local, virgo: frame.virgo, focus: frame.focus };
}

function close(a, b, epsilon, where) {
  const error = typeof a === 'number' ? Math.abs(a-b) : a.distanceTo(b);
  assert.ok(error <= epsilon, where + ' differs by ' + error);
}

test('a late audio callback cannot teleport the opening camera', () => {
  for (const hz of [20,30,60,120]) for(const rate of [.5,1,1.5,2]) {
    const dt=rate/hz;
    let film=5.472, time=(film-2.5)/OPENING_RATE+1.18;
    assert.equal(openingFrame(film,0,time),film);
    for(let i=0;i<Math.ceil(4/dt);i++){
      time+=dt;
      const next=openingFrame(film,dt,time);
      assert.ok(next>=film && next-film<=dt*1.32*OPENING_RATE+1e-12);
      film=next;
    }
    assert.ok(Math.abs((film-2.5)/OPENING_RATE-time)<.001);
    const late=openingFrame(11.48,dt,OPENING_SECONDS,true);
    assert.ok(late<11.52 && late>11.48);
    assert.ok(openingFrame(11.7999,dt,OPENING_SECONDS,true)>11.8);
    assert.equal(openingFrame(10,dt,1),10);
  }
});

// Second-order one-sided differences separate a genuine velocity jump from
// fast, smooth acceleration. Forward and up together also capture camera roll.
function checkRates(t, at, fields) {
  const middle = at(t);
  const h = 1e-5;
  function rates(step) {
    const a = at(t+step), b = at(t+2*step);
    return fields.map(key => {
      const centre = middle[key];
      if (typeof centre === 'number') return (4*(a[key]-centre)-(b[key]-centre))/(2*step);
      return a[key].clone().sub(centre).multiplyScalar(4)
        .sub(b[key].clone().sub(centre)).multiplyScalar(.5/step);
    });
  }
  const left = rates(-h), right = rates(h);
  for (const [i,key] of fields.entries()) close(left[i], right[i], .00005, key+' rate at '+t);
}

test('Narration advances continuously and seeking does not retain an earlier origin or look', () => {
  close(2.5+OPENING_RATE*OPENING_SECONDS, 11.8, 1e-12, 'cue end');
  close(openingTime(0), .1, 1e-12, 'cue start');
  close(openingTime(OPENING_SECONDS), 11.8, 1e-12, 'last camera key');
  let prior = openingTime(0);
  for (let i=1; i<=600; ++i) {
    const t = openingTime(OPENING_SECONDS*i/600);
    assert.ok(t > prior, 'Non-increasing time at sample '+i);
    prior = t;
  }
  const times = [1.32, 7.94, 8.86, 9.54, 11.31, 11.84, 13.95];
  const records = times.map(t => sample(t));
  sample(1.3, 1, .2, -.1, false, 2.15, .068);
  for (let i=times.length-1; i>=0; --i) {
    const a = sample(times[i]);
    for (const field of ['eye','survey','forward','up','fov','d','local','virgo','focus'])
      assert.deepEqual(a[field], records[i][field]);
  }
});

test('Linear and angular velocities agree across survey, Local Group and home joins', () => {
  for (const t of [7.94,8.13,8.21,8.29,8.4,8.52,8.58,8.60,8.93,9.15,9.55,9.88,10.22,11.55,11.8,12.45]) {
    checkRates(t, sample, ['eye','survey','forward','up','fov','local','virgo']);
  }
});

test('The exit rate continues the motion from the last second of narration', () => {
  // Extrapolate only the initial exit tangent before subsequent pace changes.
  const at = seconds => sample(seconds<=OPENING_SECONDS ? openingTime(seconds)
    : 11.8 + (seconds-OPENING_SECONDS)*OPENING_EXIT_RATE);
  checkRates(OPENING_SECONDS, at, ['eye','forward','up','fov']);
});

test('Acceleration matches across both ends of the Virgo bridge', () => {
  for (const t of [8.13,8.29]) {
    // One-sided four-point estimates in chart units per squared track unit.
    // Allow for finite differences in the curve fit and the measurement.
    const acceleration = h => sample(t).eye.multiplyScalar(2)
      .addScaledVector(sample(t+h).eye,-5).addScaledVector(sample(t+2*h).eye,4)
      .sub(sample(t+3*h).eye).multiplyScalar(1/(h*h));
    close(acceleration(-.0001),acceleration(.0001),.005,'Virgo acceleration at '+t);
  }
});

test('The survey camera approaches M87 before shifting the chart origin', () => {
  for (const aspect of aspects) {
    const approach = sample(7.94, aspect);
    close(approach.eye, approach.survey, 1e-10, 'survey origin at M87');
    const core = m87.clone().project(approach.camera);
    assert.ok(Math.abs(core.x)<.45 && Math.abs(core.y)<.2 && Math.abs(core.z)<1);
    assert.equal(approach.virgo, 1);
    assert.equal(approach.local, 0);
  }
  const before = sample(8.21), after = sample(8.63);
  assert.ok(m87.clone().sub(before.survey).dot(before.forward)>0);
  assert.ok(m87.clone().sub(after.survey).dot(after.forward)<0);
  const shifted = sample(9.12);
  assert.ok(shifted.eye.length()<after.eye.length());
  assert.ok(shifted.survey.length()<shifted.eye.length());
  let local = 0, virgo = 1;
  for (let i=0; i<=200; ++i) {
    const t = 8+i*.018, f = sample(t);
    assert.ok(f.local>=local && f.local<=1 && f.virgo<=virgo && f.virgo>=0);
    local = f.local;
    virgo = f.virgo;
    if (t>=10.22) close(f.survey, f.eye.clone().multiplyScalar(1/18), 1e-10, 'compressed centre');
  }
  assert.equal(virgo, 0);
  assert.equal(local, 1);
  // Milky Way, Andromeda and Triangulum share one view before parallax
  // carries the distant pair out of frame. Keep the Magellanic Clouds
  // with the foreground spiral through the next part of the approach.
  const m33 = NEIGHBOURS.get('M33'), cloud = NEIGHBOURS.get('LMC');
  for (const aspect of [...aspects,9/21]) {
    const { camera, eye, focus } = sample(9.34, aspect);
    assert.equal(focus,'group');
    const home = zero.clone().project(camera), neighbour = m31.centre.clone().project(camera);
    const companion = m33.centre.clone().project(camera);
    assert.ok(home.x>0 && neighbour.x<0 && companion.x<0);
    for (const point of [home,neighbour,companion])
      assert.ok(Math.abs(point.x)<.9 && Math.abs(point.y)<.9 && Math.abs(point.z)<1);
    assert.ok(eye.length() < eye.distanceTo(m31.centre));
    assert.ok(eye.length() < eye.distanceTo(m33.centre));
    const later = sample(10.85, aspect);
    const large = cloud.centre.clone().project(later.camera);
    const centre = zero.clone().project(later.camera);
    assert.ok(large.toArray().every(x => Math.abs(x)<1));
    assert.ok(large.distanceTo(centre)>.12);
    assert.ok(!m31.centre.clone().project(later.camera).toArray().every(x=>Math.abs(x)<1));
  }
});

test('Direct inward track clears M31 and M33, keeping both catalogue maps aligned', () => {
  const closePair = [m31,NEIGHBOURS.get('M33')];
  const saved = closePair.map(g=>g.centre.clone());
  let previousEye = Infinity, previousChart = Infinity;
  for (let i=0; i<=1600; i++) {
    const t = 7.9 + (handoff-7.9)*i/1600;
    const { eye, survey, forward, focus } = sample(t);
    const distance = eye.length();
    assert.ok(distance<previousEye, 'Outbound detour at '+t);
    previousEye=distance;
    if (t<=12.45) {
      assert.ok(survey.length()<previousChart, 'Survey reversed at '+t);
      previousChart=survey.length();
      assert.ok(eye.clone().cross(survey).length()<1e-8, 'Off-axis survey at '+t);
    }
    assert.ok(-eye.dot(forward)>.94*distance, 'Galactic centre outside the approach cone at '+t);
    for (const g of closePair) assert.ok(eye.distanceTo(g.centre)>20*g.radius, g.name+' fly-by at '+t);
    assert.notEqual(focus,'andromeda');
  }
  assert.deepEqual(closePair.map(g=>g.centre),saved);
  const atFilm = stamp => sample(openingTime((stamp-2.5)/OPENING_RATE));
  assert.equal(atFilm(10.30).focus,'transition');
  assert.equal(atFilm(10.70).focus,'group');
  assert.equal(atFilm(11.05).focus,'home');
});

function checkFrame(last, current, hz) {
  const a=last.camera, b=current.camera;
  const angularSpeed=a.quaternion.angleTo(b.quaternion)*hz*180/Math.PI;
  assert.ok(angularSpeed<17, 'Sudden rotation');
  const focal=camera=>1/Math.tan(camera.fov*Math.PI/360);
  assert.ok(Math.abs(Math.log(focal(b)/focal(a)))*hz<.10, 'Lens jump');
  const ratio=focal(b)*last.eye.length()/(focal(a)*current.eye.length());
  assert.ok(ratio>=1 && Math.log(ratio)*hz<.71, 'Unexpected change in apparent scale');
  const shift=zero.clone().project(a).distanceTo(zero.clone().project(b));
  assert.ok(shift*hz<.51, 'Galactic centre jumps');
}

test('At 30 and 60 Hz the home galaxy grows steadily across the end of the opening cue', () => {
  for (const aspect of [16/9,1,9/21]) for (const hz of [30,60]) {
    let last = sample(openingTime(38.2),aspect);
    for (let i=1; i<=9*hz; ++i) {
      const current = sample(openingTime(38.2+i/hz),aspect);
      checkFrame(last,current,hz);
      last=current;
    }
    let t=11.8, rate=OPENING_EXIT_RATE;
    while (t<handoff) {
      rate+=(1-rate)*(1-Math.exp(-4.5/hz));
      t=Math.min(handoff,t+rate/hz);
      const current=sample(t,aspect);
      checkFrame(last,current,hz);
      last=current;
    }
  }
});

test('Guardrails reject a whip pan, a lens jump and an instantaneous dolly', () => {
  const a=sample(10.6), b=sample(10.6);
  b.camera.rotateY(.08);
  assert.throws(()=>checkFrame(a,b,30),/Sudden rotation/);
  const c=sample(10.6);
  c.camera.fov*=.9;
  assert.throws(()=>checkFrame(a,c,30),/Lens jump/);
  const d=sample(10.6);
  d.eye.multiplyScalar(.91);
  assert.throws(()=>checkFrame(a,d,30),/Unexpected change in apparent scale/);
});

test('At 14.5 the live orbit takes over position, roll, lens and motion with or without a look offset', () => {
  const fields = ['eye','survey','forward','up','fov','far'];
  for (const aspect of aspects) for (const [yaw,pitch] of [[0,0],[.13,-.09]]) {
    const end = sample(handoff, aspect, yaw, pitch);
    const next = sample(handoff, aspect, yaw, pitch, true);
    for (const field of fields) close(end[field], next[field], 1e-10, field+' at orbit handoff');
    checkRates(handoff, t => sample(t, aspect, yaw, pitch, t>=handoff), fields);
  }
});

for (const [field,label] of [['d','Orbit distance'],['near','Near clipping plane']]) {
  test(label+' joins at 14.5 with the right rate of change', () => {
    const end = sample(handoff), next = sample(handoff, 16/9, 0, 0, true);
    close(end[field],next[field],1e-10,field+' at orbit handoff');
    checkRates(handoff, t => sample(t,16/9,0,0,t>=handoff), [field]);
  });
}
