// A still picture moves the projection by parts of a pixel. Shaders that fill the screen
// have to make the same move. Run with node --test scripts/test-pixel-shift.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { pixelShift, shiftWith } from '../src/pixel-shift.js';

const hooks = registerHooks({ resolve: (name, context, next) => name.startsWith('/saltkit/')
  ? { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true } : next(name, context) });
const previous = globalThis.window;
globalThis.window ??= {};
const { createHypothesisStage } = await import('../src/scene-hypotheses.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

test('What fills the screen moves with everything else in a still picture', async t => {
  const stage = await createHypothesisStage({ lean: true }), quads = [];
  t.after(() => { stage.dispose(); shiftWith(null); pixelShift.value.set(0, 0); });
  // Both of its corners lie on the corners of the screen, whatever the camera does.
  stage.scene.traverse(object => { if (/gl_Position\s*=\s*vec4\(position\.xy/.test(object.material?.vertexShader)) quads.push(object); });
  assert.deepEqual(quads.map(quad => quad.name).sort(), ['Black Hole Raymarch Quad', 'Microlensing Fullscreen Quad']);
  const lens = { jitter: new T.Vector2(.375, -.25), view: new T.Vector2(1280, 720) };
  shiftWith(lens);
  // The projection as the still image of the engine shifts it.
  const camera = new T.PerspectiveCamera(50, 16 / 9, .1, 100), point = new T.Vector3(.3, .2, -5), before = point.clone().project(camera);
  camera.projectionMatrix.elements[8] += 2 * lens.jitter.x / lens.view.x;
  camera.projectionMatrix.elements[9] += 2 * lens.jitter.y / lens.view.y;
  const after = point.clone().project(camera);
  for (const quad of quads) {
    assert.equal(quad.material.uniforms.uShift, pixelShift, quad.name);
    assert.match(quad.material.vertexShader, /vUv = \(?position\.xy \+ uShift\)?/);
    pixelShift.value.set(9, 9);
    quad.onBeforeRender();
    // At the place where the point is now, the shader reads what it read at the old place.
    for (const axis of ['x', 'y']) assert.ok(Math.abs(after[axis] + pixelShift.value[axis] - before[axis]) < 1e-12, quad.name + ' ' + axis);
  }
  lens.jitter.set(0, 0);
  quads[0].onBeforeRender();
  assert.deepEqual(pixelShift.value.toArray(), [0, 0]);
  // The last picture of a lens that is gone leaves no shift behind.
  lens.jitter.set(1, 1);
  quads[0].onBeforeRender();
  assert.ok(pixelShift.value.x > 0);
  shiftWith(null);
  assert.deepEqual(pixelShift.value.toArray(), [0, 0]);
  quads[0].onBeforeRender();
  assert.deepEqual(pixelShift.value.toArray(), [0, 0]);
});

test('The app passes its lens on, and no other scene fills the screen by itself', () => {
  const text = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');
  assert.match(text('engine.js'), /new StillImage\(stage\)\);\s*shiftWith\(lens\);/);
  assert.match(text('engine.js'), /shiftWith\(null\);/);
  for (const name of ['scene-cosmic.js', 'scene-solar.js', 'scene-earth-gaia.js', 'scene-nebulae.js', 'local-group.js', 'stage-alpha-cen.js', 'stage-scale-giants.js'])
    assert.doesNotMatch(text(name), /gl_Position\s*=\s*vec4\(position\.xy/, name);
});
