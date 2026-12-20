// Run node --test scripts/test-flyby-galaxies.mjs from the application directory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { galaxyRecord } from '../src/galaxy-record.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return {url:new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit:true};
  }
});
const {createSurveyField} = await import('../src/survey-field.js');
globalThis.window = {};
const {createOpeningFlight} = await import('../src/opening-flight.js');
delete globalThis.window;
hooks.deregister();

function bytes(name) {
  assert.match(name, /^(real-galaxies|real-clusters|2mrs-shapes|2mrs-ks|desi-bright)\.bin$/);
  const b = readFileSync(new URL('../assets/cosmos/' + name, import.meta.url));
  return b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? b.buffer :
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

test('Story resolves measured 2MRS galaxies in place and leaves other modes alone', async t => {
  const parent = new Group();
  const field = createSurveyField(parent, '', {details:true});
  t.after(() => field.dispose());
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async path => ({ok:true, arrayBuffer:async () => bytes(path)});
    await field.ensure();
  } finally {
    globalThis.fetch = original;
  }
  assert(field.status.loaded && !field.status.partial);
  const {rgal, shapes, ks} = field.tables;
  const galaxy = parent.children.find(p => p.material.name === 'Survey galaxies and quasars');
  const {geometry, material} = galaxy;
  const positions = geometry.getAttribute('position');
  assert.equal(positions.data.array, rgal);
  const count = parent.children.length;
  assert.equal(material.uniforms.uPassage.value, 0);
  assert.match(material.fragmentShader, /passageLight\(/);
  // Reprojected 2MRS rows, in the order listed in FLYBY-GALAXIES.md.
  const examples = [
    [72726, [-218,3376,-917], [104,213,198,251]],
    [72682, [-277,3353,-959], [123,132,14,1]],
    [72468, [-590,2945,-1407], [151,39,116,6]],
    [72915, [144,3659,-176], [146,84,192,3]],
    [72566, [-370,3394,-1445], [130,249,38,4]],
    [72318, [-934,2433,-1723], [148,173,120,1]]
  ];
  for (const [id, xyz, profile] of examples) {
    assert.deepEqual([...rgal.subarray(id*4,id*4+3)], xyz);
    assert.deepEqual([...shapes.subarray(id*4,id*4+4)], profile);
    const row = galaxyRecord('RGAL', id, rgal, shapes, ks);
    assert(!row.nucleus && row.radius > 0 && row.major && row.normal);
  }
  // Alternate film, Survey Only and Explore without rebuilding the field.
  for (const [film,pure,local,expected] of [
    [true,false,0,1], [true,true,0,0], [false,false,0,0],
    [true,false,.4,1], [false,false,1,0], [false,false,0,0]
  ]) {
    field.draw(720,1,1,pure,local,0,1,film);
    assert.equal(material.uniforms.uPassage.value, expected);
    assert.equal(geometry.getAttribute('position'), positions);
    assert.equal(parent.children.length, count);
    assert.equal(geometry.drawRange.start, local === 1 ? field.status.cf4 : 0);
  }
  // Three approach samples before the Virgo handover. The camera alone
  // brings NGC 4478 into view. No catalogue point follows it.
  const fly = createOpeningFlight();
  const row = galaxyRecord('RGAL', 72726, rgal, shapes, ks);
  const centre = new Vector3(row.x, row.y, row.z);
  for (const [w,h] of [[1280,720],[390,844]]) {
    const camera = new PerspectiveCamera(50,w/h);
    let previous = 0;
    for (const time of [6.69,7.23,7.49]) {
      const frame = fly(camera,time,0,0,1,0,[25,.55,.44,0,0,0,44,0]);
      camera.fov = fitVerticalFov(camera.fov,w/h);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const p = centre.clone().add(frame.origin).applyMatrix4(camera.matrixWorldInverse);
      const pixels = .5*h*camera.projectionMatrix.elements[5]*row.radius/-p.z;
      p.applyMatrix4(camera.projectionMatrix);
      assert(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z)) < 1);
      assert(pixels > previous);
      previous = pixels;
    }
    assert(previous > (w > h ? 9 : 4));
  }
  assert.equal(galaxyRecord('RGAL', 72682, rgal, shapes, ks).type, 1, 'The S0 interpretation must leave the published 2MRS class intact');
});
