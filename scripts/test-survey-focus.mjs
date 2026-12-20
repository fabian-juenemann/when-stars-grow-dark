// Run node --test scripts/test-survey-focus.mjs from the application directory.
// Use the delivered survey arrays and the app's camera handoff, without a renderer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Euler, PerspectiveCamera, Vector3 } from 'three';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { planFlight, sampleFlight } from '../src/cosmic-flight.js';
import { galaxyRecord, isGalaxyRecord } from '../src/galaxy-record.js';
import { decodeSurvey } from '../src/survey-catalogue.js';

// Load only the first step of the real scene update. Keep the module URL
// distinct so no other test can receive this small camera fixture.
const scene = new URL('../src/scene-cosmic.js', import.meta.url);
const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return {url:new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit:true};
  },
  load(url, context, next) {
    if (url !== scene.href + '?survey-focus') return next(url, context);
    const src = Buffer.from(next(scene.href, context).source).toString('utf8');
    const dependency = src.match(/import\s*\{\s*setRelativeEye\s*\}\s*from\s*['"]\/saltkit\/engine\/relative-eye\.js['"];?/);
    const sync = src.match(/function syncCameraRTE\([^)]*\)\s*\{[\s\S]*?^  \}/m);
    const start = src.match(/update\(\{\s*camX,[^}]+\}\)\s*\{\s*syncCameraRTE\([^)]*\);/);
    assert(dependency && sync && start, 'The scene must pass its update coordinates to the relative eye helper');
    const sample = src.indexOf('chart.sample(camera', start.index);
    assert(sample > start.index, 'Synchronise the eye before sampling the selected source');
    assert.doesNotMatch(src.slice(start.index, sample), /camera\.position\s*(?:=|\.(?:set|copy)\()/);
    return {format:'module', shortCircuit:true, source:dependency[0] +
      '\nexport function bind(starMat,walkableMat){\n' + sync[0] + '\nreturn {' + start[0] + '}}}'};
  }
});
const {bind} = await import('../src/scene-cosmic.js?survey-focus');
const {modelFrame, surveyPose} = await import('../src/charted-galaxies.js');
const {readDesi, matchShapes} = await import('../src/survey-detail.js');
hooks.deregister();

function bytes(name) {
  const b = readFileSync(new URL('../assets/cosmos/' + name + '.bin', import.meta.url));
  return b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? b.buffer :
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}
const {data:rgal, count} = decodeSurvey(bytes('real-galaxies'), 'RGAL');
const shapes = matchShapes(bytes('2mrs-shapes'), rgal);
const desi = readDesi(bytes('desi-bright'));

function material() {
  return {uniforms:{uCamHi:{value:new Vector3()}, uCamLo:{value:new Vector3()}}};
}
const stars = material(), walk = material(), app = bind(stars, walk);
const high = stars.uniforms.uCamHi.value, low = stars.uniforms.uCamLo.value;
const camera = new PerspectiveCamera();
const args = {camera, camX:0, camY:0, camZ:0};
const xyz = new Vector3(), angles = new Euler(0,0,0,'YXZ');
const formats = [[1280,720], [390,844]].map(([width,height]) => {
  const aspect = width / height;
  // The actual Observable Universe view in engine.js.
  const from = new Vector3(910,485,1265).multiplyScalar(Math.max(1,.449/aspect));
  return {width, height, from, aspect, fov:fitVerticalFov(52,aspect)};
});
const nuclear = ['approach','earth','nucleus','pole','edge'];
const galactic = ['approach','earth','inside','pole','edge'];

const tally = () => ({views:0, displaced:0, outside:0, behind:0});
function note(totals, outcome) {
  totals.views++;
  if (outcome) totals[outcome]++;
}

// Exclusive outcomes. Displacement means a radial error over one CSS pixel
// within the image. Behind includes the eye plane, before perspective division.
function measure(target, format) {
  camera.updateMatrixWorld();
  xyz.copy(target).applyMatrix4(camera.matrixWorldInverse);
  if (xyz.z >= 0) return 'behind';
  xyz.applyMatrix4(camera.projectionMatrix);
  if (!Number.isFinite(xyz.x + xyz.y + xyz.z)) assert.fail('Non-finite projection');
  if (Math.max(Math.abs(xyz.x), Math.abs(xyz.y), Math.abs(xyz.z)) > 1) return 'outside';
  const pixels = .5 * Math.hypot(format.width * xyz.x, format.height * xyz.y);
  return pixels > 1 ? 'displaced' : null;
}

function group() {
  return {rows:0, affected:0, before:tally(), after:tally(), worstPixels:0};
}
function scan(record, results, steps) {
  const state = modelFrame(record);
  const reference = record.id === 'RGAL:63735';
  let affected = false;
  for (const format of formats) {
    const {from, width, height, aspect, fov} = format;
    for (const pose of record.nucleus ? nuclear : galactic) {
      const {pos, aim} = surveyPose(state, from, aspect, fov, pose);
      if (reference) {
        const flight = planFlight(from, angles.set(0,0,0,'YXZ'), pos, aim);
        sampleFlight(flight, 1, camera.position, angles);
        camera.quaternion.setFromEuler(angles);
      } else {
        camera.position.copy(pos);
        camera.lookAt(aim);
      }
      const reach = Math.max(state.radius * (record.nucleus ? .00009 : .22), pos.distanceTo(aim));
      camera.near = Math.min(Math.max(.000002, .006*reach), Math.max(state.radius * 1e-6, reach*.002));
      camera.far = Math.max(2800, pos.length()*4.5+1200);
      camera.aspect = aspect;
      camera.fov = fov;
      camera.updateProjectionMatrix();
      args.camX = pos.x;
      args.camY = pos.y;
      args.camZ = pos.z;
      app.update(args);
      if (!camera.position.equals(pos)) assert.fail('CPU position was rounded at ' + record.id);
      if (!walk.uniforms.uCamHi.value.equals(high) || !walk.uniforms.uCamLo.value.equals(low))
        assert.fail('The walkable star layer received a different camera');
      for (let k=0; k<3; k++) {
        const c = pos.getComponent(k);
        if (high.getComponent(k) !== Math.fround(c) || low.getComponent(k) !== Math.fround(c-Math.fround(c)))
          assert.fail('Shader position lost its residual at ' + record.id);
      }

      const fixed = measure(aim, format);
      note(results.after, fixed);
      if (fixed) assert.fail(record.id + ' ' + pose + ' missed the focus at ' + width);
      results.worstPixels = Math.max(results.worstPixels, .5*Math.hypot(xyz.x*width,xyz.y*height));
      const witness = reference && width === 1280 && pose === 'approach';
      const centred = witness && xyz.toArray();

      // Negative control. Only the CPU translation changes. Repeating lookAt
      // here would inadvertently correct the error we are trying to detect.
      camera.position.copy(high);
      const old = measure(aim, format);
      note(results.before, old);
      if (old) affected = true;
      if (steps) {
        note(steps[pose], old);
        note(steps[record.nucleus], old);
        note(steps[width], old);
      }
      if (witness) {
        console.log('RGAL:63735 from Observable Universe at 1280 x 720', {before:xyz.toArray(), after:centred});
        assert.equal(old, 'outside', 'The previous camera should put the reference quasar outside the image');
      }
    }
  }
  results.rows++;
  if (affected) results.affected++;
}

test('All active sources stay centred after scene synchronisation', () => {
  const steps = Object.fromEntries([...nuclear, 'active', 'quasar', ...formats.map(f => f.width)]
    .map(name => [name, tally()]));
  const results = group();
  let quasars = 0, active = 0, sawReference = false;
  for (let i=0; i<count; i++) {
    if (isGalaxyRecord('RGAL',i,rgal,shapes)) continue;
    const record = galaxyRecord('RGAL',i,rgal,shapes);
    if (!record) continue;
    if (record.nucleus === 'quasar') quasars++;
    else if (record.nucleus === 'active') active++;
    else assert.fail('Unexpected classification for ' + record.id);
    if (record.id === 'RGAL:63735') sawReference = true;
    scan(record, results, steps);
  }
  assert(sawReference);
  assert.equal(quasars, 8000);
  assert.equal(active, 23);
  assert.equal(results.after.views, 8023 * formats.length * nuclear.length);
  assert.equal(results.before.views, results.after.views);
  assert(results.before.displaced > 0 && results.before.outside > 0 && results.before.behind > 0);
  assert(results.worstPixels < .01);
  console.log('Distinct active rows affected before and view counts', results);
  console.log('Negative control by viewpoint, source class and screen width', steps);
});

test('Ordinary RGAL and DESI sources also keep the target in focus', () => {
  for (const [catalogue, records, stride] of [['RGAL',rgal,4], ['DESI',desi,3]]) {
    const results = group();
    // Evenly spaced rows across each full release plus the catalogue presets.
    const rows = new Set(catalogue === 'RGAL' ? [1198,1768,1818] : [120800]);
    for (let i=0; i<=128; i++) rows.add(Math.floor(i*(records.length/stride-1)/128));
    for (const i of rows) {
      const record = galaxyRecord(catalogue, i, records, shapes);
      if (record && !record.nucleus) scan(record, results);
    }
    assert(results.rows >= 100);
    assert.equal(results.after.views, results.rows * formats.length * galactic.length);
    assert(results.worstPixels < .01);
    console.log(catalogue + ' sample', results);
  }
});
