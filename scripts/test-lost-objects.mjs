import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { forgetLostObjects } from '../src/lost-objects.js';

test('After a restored context only its own objects are deleted', () => {
  const canvas = new EventTarget(), deleted = [], errors = [];
  let age = 0;
  // As in a browser: an object of the lost context is none of the new one, and to delete it is an error.
  const gl = { age: () => age };
  for (const kind of ['Texture', 'Framebuffer', 'Renderbuffer', 'Buffer', 'VertexArray']) {
    gl['is' + kind] = object => object?.kind === kind && object.age === age;
    gl['delete' + kind] = function (object) { assert.equal(this, gl); (object.age === age ? deleted : errors).push(object); };
  }
  const make = kind => ({ kind, age });
  forgetLostObjects(canvas, gl);
  const old = make('Texture'), gone = make('Texture');
  gl.deleteTexture(gone);
  assert.deepEqual(deleted.splice(0), [gone], 'before a loss nothing changes');
  for (let i = 0; i < 2; i++) {
    age++;
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    const fresh = make('Texture'), frame = make('Framebuffer');
    gl.deleteTexture(old); gl.deleteTexture(fresh); gl.deleteFramebuffer(frame); gl.deleteTexture(null);
    assert.deepEqual(deleted.splice(0), [fresh, frame]);
  }
  assert.deepEqual(errors, []);
  assert.match(readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8'), /forgetLostObjects\(canvas, renderer\.getContext\(\)\);/);
});
