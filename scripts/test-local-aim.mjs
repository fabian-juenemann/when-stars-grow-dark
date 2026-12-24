// Run node --test scripts/test-local-aim.mjs from the application directory.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import { PerspectiveCamera, Vector3 } from 'three';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { scaleFlightStep } from '../../salt-engine/engine/scale-track.js';
import { WEB_VIEW } from '../src/journey-light.js';

const aliases = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return {url:new URL('../../salt-engine/' + name.slice(9),import.meta.url).href,shortCircuit:true};
  }
});
const previousWindow = globalThis.window;
globalThis.window ??= {};
const {NEIGHBOURS,neighbourView,galaxyAtPointer,bindLocalGalaxyPins} =
  await import('../src/local-group.js');
if (previousWindow === undefined) delete globalThis.window;
aliases.deregister();

function view(w,h,pose) {
  const c = new PerspectiveCamera(fitVerticalFov(52,w/h),w/h,.000002,2800);
  c.position.fromArray(pose);
  c.lookAt(...pose.slice(3));
  c.updateMatrixWorld();
  return c;
}
const formats = [[1280,720],[390,844]];

// The panel about the view is open from the start and takes the right 352 pixels of a wide screen.
test('The Milky Way, Andromeda and Triangulum stand clear of the open panel', () => {
  const pose = [12,35.8,62.2,24.6,-14.4,23.7];
  assert(readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8').includes(`moveCosmic(${pose.join(', ')})`));
  for (const [w,h] of [[1024,768],[1280,720],[1440,900],[1920,1080]]) {
    const c = view(w,h,pose);
    for (const id of ['M31','M33','HOME']) {
      const p = (NEIGHBOURS.get(id)?.centre.clone() || new Vector3()).project(c);
      const x = w*(1+p.x)/2, y = h*(1-p.y)/2;
      assert(x > 60 && x < w-352-24 && y > 90 && y < h-130, `${id} at ${Math.round(x)},${Math.round(y)} on ${w}x${h}`);
    }
  }
});

test('The local map has stable linear targets in both screen orientations', () => {
  for (const [w,h] of formats) {
    const c = view(w,h,w>h ? [12,35.8,62.2,24.6,-14.4,23.7] : [28,40,40,14,-10,20]);
    const old = c.matrixWorld.clone();
    for (const id of ['M31','M33','LMC','SMC','HOME']) {
      const g = NEIGHBOURS.get(id);
      const centre = g?.centre.clone() || new Vector3();
      const p = centre.clone().project(c);
      const x = w*(1+p.x)/2, y = h*(1-p.y)/2;
      const body = galaxyAtPointer(c,x,y,w,h);
      assert.equal(body?.record.id,id);
      assert.equal(body.local,true);
      assert.equal(body.record.nucleus,null);
      assert(body.centre.equals(centre));
      assert.equal(body.radius,g?.radius ?? 1);
      assert.equal(galaxyAtPointer(c,x-40,y,w,h,id),body,'A label may extend beyond the core');
      const distance = c.position.distanceTo(body.centre);
      const first = scaleFlightStep(distance,body.radius,-.16);
      const halves = first + scaleFlightStep(distance-first,body.radius,-.16);
      assert(Math.abs(halves-scaleFlightStep(distance,body.radius,-.32)) < 1e-10);
    }
    assert(c.matrixWorld.equals(old));
    assert.equal(galaxyAtPointer(c,5,5,w,h),null);
    assert.equal(galaxyAtPointer(c,-1,50,w,h,'M31'),null);
    for (const id of ['RGAL:72728','M42_ORION','SUN','SGR_A','CMB','EARTH']) {
      assert.equal(galaxyAtPointer(c,w/2,h/2,w,h,id),null,id);
    }
  }
});

test('Close views use the exact neighbouring body, including both Clouds and Sagittarius', () => {
  for (const [w,h] of formats) {
    for (const [id,g] of NEIGHBOURS) {
      const c = view(w,h,neighbourView(id,w/h));
      const body = galaxyAtPointer(c,w/2,h/2,w,h);
      assert.equal(body?.record.id,id);
      assert.equal(body.centre,g.centre);
      assert.equal(galaxyAtPointer(c,w/2,h/2,w,h,id),body);
      c.rotateY(Math.PI);
      c.updateMatrixWorld();
      assert.equal(galaxyAtPointer(c,w/2,h/2,w,h,id),null,'No target behind the camera');
    }
    // The arrival at the Cosmic Web, and a view from above the disc.
    for (const pose of [WEB_VIEW,[130,88,145,-8,6,-12]]) {
      const map = view(w,h,pose);
      const home = new Vector3().project(map);
      const x = w*(1+home.x)/2, y = h*(1-home.y)/2;
      assert.equal(galaxyAtPointer(map,x,y,w,h),null,'No invisible core under a survey point');
      assert.equal(galaxyAtPointer(map,x,y,w,h,'HOME')?.record.id,'HOME');
    }
    // Halfway to the survey map its own rows answer in place of the fading models.
    for (const [range,seen] of [[140,'M31'],[170,undefined]]) {
      const m31 = NEIGHBOURS.get('M31').centre;
      // From the side, so that the Milky Way does not stand in the same line.
      const eye = new Vector3(0,1,0).cross(m31).setLength(range);
      const c = view(w,h,[...eye.toArray(),...m31.toArray()]);
      assert.equal(galaxyAtPointer(c,w/2,h/2,w,h)?.record.id,seen,`${range}`);
      assert.equal(galaxyAtPointer(c,w/2,h/2,w,h,'M31')?.record.id,'M31',`Name at ${range}`);
    }
    const horizon = view(w,h,[910,485,1265,0,0,0]);
    assert.equal(galaxyAtPointer(horizon,w/2,h/2,w,h,'HOME')?.record.id,'HOME','The label is a way home from outside too');
    assert.equal(galaxyAtPointer(horizon,w/2,h/2,w,h),null,'A bare point stays a point');
    assert.equal(galaxyAtPointer(horizon,w/2,h/2,w,h,'M31'),null,'The models have ended');
    for (const r of [.53,240]) {
      const c = view(w,h,[r,0,0,...NEIGHBOURS.get('M31').centre.toArray()]);
      assert.equal(galaxyAtPointer(c,w/2,h/2,w,h,'M31'),null,'Hidden local layer');
    }
    // Inside the disc, away from the Sun, the neighbours stand in the sky in full light.
    for (const eye of [[0,.6,0],[-.4,.1,.3],[.53,.32,0]]) for (const id of ['M31','LMC']) {
      const c = view(w,h,[...eye,...NEIGHBOURS.get(id).centre.toArray()]);
      assert.equal(galaxyAtPointer(c,w/2,h/2,w,h)?.record.id,id,`${id} from ${eye}`);
      assert.equal(galaxyAtPointer(c,w/2,h/2,w,h,'HOME'),null,'Nobody flies home from inside');
    }
  }
});

// An event probe for delegated handlers. Native capture and touch action
// still require a browser check.
function surface() {
  const handlers = new Map(), captures = [];
  return {
    captures,
    setPointerCapture(key) { captures.push(key); },
    addEventListener(type,fn) { handlers.set(type,fn); },
    removeEventListener(type,fn) { assert.equal(handlers.get(type),fn); handlers.delete(type); },
    emit(type,target=this,key=1,x=100,kind='touch') {
      const e = {target,type,pointerId:key,clientX:x,clientY:100,
        pointerType:kind,detail:1,cancelable:true,
        preventDefault() { this.defaultPrevented=true; },
        stopImmediatePropagation() { this.stopped=true; }};
      handlers.get(type)?.(e);
      return e;
    }
  };
}
const marker = object => ({dataset:{object}, closest() { return this; }});
test('Pin taps, a wheel crossing a label and both orders of a mixed pinch', () => {
  const canvas = surface(), layer = surface();
  layer.ownerDocument = {getElementById:id => id === 'view' ? canvas : null};
  const calls = [], galaxy = marker('M31'), star = marker('STAR');
  const label = {closest:() => galaxy};
  const remove = bindLocalGalaxyPins(layer,{
    wheel(e,id) { calls.push(['wheel',id]); if (id) e.preventDefault(); },
    pointerenter(e,id) { calls.push(['enter',id]); },
    pointerleave(e,id) { calls.push(['leave',id]); },
    cancelTouch(e) { calls.push(['cancel',e.pointerId]); },
    pinch(r,x,y,id) { calls.push(['pinch',r,x,y,id]); return true; }
  });
  layer.emit('pointerenter',galaxy,1,100,'mouse');
  assert(layer.emit('wheel',label).defaultPrevented);
  layer.emit('pointerleave',galaxy,1,100,'mouse');
  assert(!layer.emit('wheel',star).defaultPrevented);
  layer.emit('wheel',{});
  assert.deepEqual(calls.splice(0),[['enter','M31'],['wheel','M31'],['leave','M31'],['wheel','']]);
  assert(!layer.emit('pointerdown',galaxy).stopped);
  assert(!layer.emit('pointerup',galaxy).stopped);
  assert(!layer.emit('click',galaxy).stopped);

  for (const skyFirst of [true,false]) {
    const first = () => canvas.emit('pointerdown',canvas,1,100);
    const second = () => layer.emit('pointerdown',label,2,200);
    if (skyFirst) { first(); second(); }
    else { second(); first(); }
    assert(canvas.emit('pointermove',canvas,2,225).stopped);
    assert(canvas.emit('pointerup',canvas,2,225).stopped);
    assert(canvas.emit('pointerup',canvas,1,100).stopped);
    assert(layer.emit('click',label).stopped);
    if (skyFirst) assert.deepEqual(calls.shift(),['cancel',1]);
    assert.deepEqual(calls.splice(0),[['pinch',.8,162.5,100,'M31']]);
  }

  // A pair of canvas touches and a touch on an unrelated pin stay native.
  assert(!canvas.emit('pointerdown',canvas,3).stopped);
  assert(!canvas.emit('pointerdown',canvas,4).stopped);
  canvas.emit('pointercancel',canvas,3);
  canvas.emit('pointercancel',canvas,4);
  assert(!layer.emit('pointerdown',star,5).stopped);
  assert(!layer.emit('pointerup',star,5).stopped);
  assert.equal(calls.length,0);
  remove();
  assert(!layer.emit('wheel',label).defaultPrevented);
  assert.equal(calls.length,0);
});
