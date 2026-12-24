// Run node --test scripts/test-desi-colour-field.mjs offline. The measured colours inside the survey layer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Group, PerspectiveCamera } from 'three';
import { attachPointTriangles } from '../../salt-engine/engine/point-triangles.js';
import { BRIGHTNESS, COUNT, readDesiColour } from '../src/desi-colour.js';
import { createSurveyField } from '../src/survey-field.js';

const files = new Map(['real-galaxies', 'real-clusters', '2mrs-shapes', '2mrs-ks', 'desi-bright', 'desi-colour'].map(n => [n, readFileSync(new URL(`../assets/cosmos/${n}.bin`, import.meta.url))]));
const bytes = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const { levels } = readDesiColour(bytes(files.get('desi-colour')));

function fixture(t, { colours = true, change = (name, data) => data, pointTriangles } = {}) {
  const frame = new Group(), calls = [];
  let frames = 0;
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    const name = url.slice('local/'.length, -4);
    calls.push({ name, signal });
    const data = await change(name, files.get(name));
    return data ? { ok: true, arrayBuffer: async () => bytes(data) } : { ok: false, status: 404 };
  });
  const survey = createSurveyField(frame, 'local/', { details: true, colours, pointTriangles, invalidate: () => { frames++; } });
  t.after(() => survey.dispose());
  return { survey, calls, get frames() { return frames; }, get deep() { return frame.children.find(p => p.geometry.attributes.position.count === COUNT); } };
}

test('The colours load with the survey, once, and belong to the same points', async t => {
  const f = fixture(t);
  assert.equal(f.calls.length, 0, 'Nothing loads before the web needs it');
  await f.survey.ensure();
  await f.survey.ensure();
  assert.equal(f.calls.filter(c => c.name === 'desi-colour').length, 1);
  const { aTone } = f.deep.geometry.attributes, { uTones, uMeasured } = f.deep.material.uniforms;
  assert.deepEqual([aTone.count, aTone.itemSize, aTone.normalized, aTone.array.BYTES_PER_ELEMENT], [COUNT, 1, true, 1]);
  assert.ok(Buffer.from(aTone.array).equals(Buffer.from(levels)));
  assert.equal(uMeasured.value, 1);
  for (let k = 0; k < uTones.value.length; k += 3) assert.ok(Math.abs(0.2126 * uTones.value[k] + 0.7152 * uTones.value[k + 1] + 0.0722 * uTones.value[k + 2] - BRIGHTNESS) < 1e-6);
  assert.equal(f.survey.tables.desiColour, aTone.array);
  assert.equal(f.survey.status.partial, false);
  f.survey.dispose();
  assert.ok(Object.values(f.survey.tables).every(v => v === null));
});

test('A missing or damaged file leaves the neutral light, and a retry brings the colours alone', async t => {
  const broken = Buffer.from(files.get('desi-colour'));
  broken[5000] ^= 1;
  for (const bad of [null, broken, files.get('desi-bright')]) await t.test(bad ? bad.length + ' bytes' : 'missing', async t => {
    let online = false;
    const f = fixture(t, { change: (name, data) => name === 'desi-colour' && !online ? bad : data });
    await f.survey.ensure();
    assert.equal(f.deep.geometry.attributes.aTone, undefined);
    assert.equal(f.deep.material.uniforms.uMeasured.value, 0);
    assert.deepEqual([f.survey.status.desi, f.survey.status.partial, f.survey.status.failed], [COUNT, true, false]);
    const { deep } = f, asked = f.calls.length;
    online = true;
    await f.survey.ensure();
    assert.equal(f.calls.length, asked, 'Only a click asks again');
    await f.survey.ensure(true);
    assert.deepEqual(f.calls.slice(asked).map(c => c.name), ['desi-colour']);
    assert.equal(f.deep, deep);
    assert.equal(deep.material.uniforms.uMeasured.value, 1);
    assert.equal(f.survey.status.partial, false);
  });
});

test('Drawn as triangles, the galaxies keep their neutral light until every colour is in the texture', async t => {
  let release;
  const wait = new Promise(done => { release = done; }), tick = () => new Promise(done => setTimeout(done, 1));
  const f = fixture(t, { pointTriangles: attachPointTriangles, change: async (name, data) => { if (name === 'desi-colour') await wait; return data; } });
  const { survey } = f, camera = new PerspectiveCamera(55, 16 / 9, .001, 4000);
  camera.position.set(0, 0, 1700); camera.updateMatrixWorld(true);
  // A frame of the app: the survey sets its light, then the renderer asks the triangles.
  const frame = () => {
    survey.draw(720, .5, 1, false, 0);
    const { deep } = f, { uMeasured, uSaltData1 } = deep.material.uniforms, [mesh] = deep.children;
    const seen = [uMeasured.value, uSaltData1.value.image.width > 1, deep.userData.shows(camera).data.some(line => /Brown/.test(line))];
    mesh.onBeforeRender({ getCurrentViewport: v => v.set(0, 0, 1280, 720) }, null, camera); mesh.onAfterRender();
    return seen;
  };
  const loaded = survey.ensure();
  while (!survey.desiVisible) { await tick(); if (f.deep) survey.draw(720, .5, 1, false, 0); }
  assert.deepEqual(frame(), [0, false, false]);
  release(); await loaded;
  assert.equal(survey.tables.desiColour, f.deep.geometry.attributes.aTone.array);
  // The colours are there, and their copy into the texture has yet to begin.
  assert.equal(f.deep.material.uniforms.uMeasured.value, 0);
  let neutral = 0, seen = frame();
  for (; !seen[0]; seen = frame()) { assert.deepEqual(seen, [0, false, false]); neutral++; await tick(); }
  assert.deepEqual(seen, [1, true, true]);
  assert.ok(neutral > 0, 'At least one frame drew before the texture was full');
});

test('Late colours do not hold the positions back and then ask for a frame', async t => {
  let release;
  const wait = new Promise(done => { release = done; }), f = fixture(t, { change: async (name, data) => { if (name === 'desi-colour') await wait; return data; } });
  const done = f.survey.ensure();
  while (!f.deep) await new Promise(next => setTimeout(next, 5));
  assert.equal(f.deep.material.uniforms.uMeasured.value, 0);
  const before = f.frames;
  release();
  await done;
  assert.equal(f.deep.material.uniforms.uMeasured.value, 1);
  assert.ok(f.frames > before);
});

test('Closing the scene cancels the download, and late colours change nothing', async t => {
  let release;
  const wait = new Promise(done => { release = done; }), f = fixture(t, { change: async (name, data) => { if (name === 'desi-colour') await wait; return data; } });
  const done = f.survey.ensure();
  while (!f.deep) await new Promise(next => setTimeout(next, 5));
  const { deep } = f;
  f.survey.dispose();
  assert.ok(f.calls.find(c => c.name === 'desi-colour').signal.aborted);
  release();
  await done;
  assert.equal(deep.geometry.attributes.aTone, undefined);
  assert.equal(f.survey.tables.desiColour, null);
});

test('Without the option the survey asks for the same files as before', async t => {
  const f = fixture(t, { colours: false });
  await f.survey.ensure();
  assert.ok(!f.calls.some(c => c.name === 'desi-colour'));
  assert.equal(f.deep.material.uniforms.uMeasured.value, 0);
});

test('The shader leaves the neutral light and Survey Only as they were', async t => {
  const f = fixture(t);
  await f.survey.ensure();
  assert.match(f.deep.material.vertexShader, /mix\(measuredLight\(vec3\(\.82,\.86,1\.\)\),vec3\(\.59,\.43,1\.\),uPure\)/);
});
