// Synthetic packed rows isolate hit tests from the release catalogues.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { galaxyRecord } from '../src/galaxy-record.js';

const aliases = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return {url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true};
  }
});
const { createChartIndex, guideRadius } = await import('../src/charted-galaxies.js');
aliases.deregister();

const w = 1280, h = 720;
const camera = new PerspectiveCamera(52, w / h, .0001, 2000);
camera.updateMatrixWorld(true);
const focal = .5 * h * camera.projectionMatrix.elements[5];
const depth = 5000 * 600 / 32767;
const word = px => Math.round(px * 5000 / focal);
const close = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' differs from ' + b);

function fixture(t, rows = [[0, 0, -5000, 1]]) {
  const shapes = new Uint8Array(4 * rows.length).fill(255);
  shapes.set([180, 254, 0, 3]);
  const tables = {rgal:new Int16Array(rows.flat()), shapes, ks:null, desi:null};
  const survey = {catalogueVisible:true, desiVisible:false, guideGain:1, guideHeight:h, guideScale:1, guideLocal:0, tables};
  const index = createChartIndex(survey);
  t.after(() => index.dispose());
  const pick = (x, y = 0, touch = false, first = true) =>
    index.pick(camera, w/2+x, h/2+y, w, h, touch ? 19 : 8, first);
  return {survey, tables, index, pick};
}

test('A measured profile expands in CSS pixels and respects the device limit', t => {
  const {survey, tables, pick} = fixture(t);
  assert.equal(pick(13.9)[0].hitPx, 14);
  assert.equal(pick(14.1).length, 0);
  assert.equal(pick(0, 14.1).length, 0);
  survey.guideHeight = h * 2;
  survey.guideScale = 2;
  assert.equal(pick(13.9)[0].hitPx, 14);
  survey.guideHeight = h * 3;
  survey.guideScale = 3;
  close(pick(12.3)[0].hitPx, 12.4);
  assert.equal(pick(12.6).length, 0);
  survey.guideGain = 0;
  assert.equal(pick(8.1).length, 0);
  assert.equal(pick(19.1, 0, true).length, 0);
  survey.guideGain = 1;
  assert.equal(pick(20.9, 0, true).length, 1);
  assert.equal(pick(21.1, 0, true).length, 0);
  survey.guideLocal = 1;
  assert.equal(pick(11).length, 0);
  survey.guideLocal = 0;
  for (const shape of [[255,254,0,3], [180,0,0,3], [180,255,0,3],
    [180,254,255,3], [180,254,0,247], [180,254,0,11], [180,254,0,98]]) {
    tables.shapes.set(shape);
    assert.equal(pick(11).length, 0);
  }
  tables.shapes.set([180,254,0,20]);
  assert.equal(pick(11).length, 1);
  tables.rgal[3] = 4;
  assert.equal(pick(11).length, 0);
  tables.shapes = null;
  assert.equal(pick(11).length, 0);
});

test('The guide uses the rounded Ks level and the current line of sight', t => {
  const {survey, tables, pick} = fixture(t);
  tables.shapes.set([145,254,0,1]);
  const hit = pick(1)[0];
  const k20 = focal * 2 ** (145*.051905126) / 206264.806;
  for (const m of [65535, 12000, 9966, 3900]) {
    tables.ks = new Uint8Array([m & 255, m >>> 8, m === 65535 ? 255 : 10]);
    const photo = m === 65535 ? 1 : 2 ** (.265754248 * (Math.round((12000-m)*.031)/31-1));
    const expected = .3 * (10+28*k20*Math.min(1.55,Math.max(.92,.5+.48*photo)));
    close(guideRadius(survey, hit, camera, w/2+1, h/2, w, h), expected);
  }
  tables.shapes.set([180,50,91,5]);
  const row = galaxyRecord('RGAL', 0, tables.rgal, tables.shapes);
  const c = camera.clone();
  for (const offset of [[0,0,depth], [42,15,62]]) {
    c.position.copy(row).add(new Vector3(...offset));
    c.lookAt(row.x, row.y, row.z);
    c.updateMatrixWorld(true);
    const n = new Vector3().copy(row.normal).transformDirection(c.matrixWorldInverse);
    const q = Math.sqrt(row.thickness**2 + (1-row.thickness**2)*n.z**2);
    const norm = Math.hypot(n.x, n.y);
    const a = { ...hit, distPx:12, depth:Math.hypot(...offset) };
    const contour = (x,y) => guideRadius(survey, a, c, w/2+12*x/norm, h/2+12*y/norm, w, h);
    close(contour(n.x, -n.y), 14*q);
    close(contour(n.y, n.x), 14);
    if (offset[0] === 0) {
      assert.equal(pick(12*n.x/norm, -12*n.y/norm).length, 0);
      assert.equal(pick(12*n.y/norm, 12*n.x/norm)[0].index, 0);
    }
  }
});

test('a shared CSS pixel favours the measured profile while a precise hit and survey mode stay literal',t=>{
  const rows=[[word(.43),0,-5000,1],[word(-.28),0,-5000,0]];
  const {survey,tables,pick}=fixture(t,rows);
  // A small profile can still be unresolved at this distance.
  tables.shapes.set([28,173,120,1]);
  assert.equal(pick(0)[0].index,0);
  assert.deepEqual(pick(0,0,true,false).map(q=>q.index),[0,1]);
  assert.equal(pick(-.25)[0].index,1);
  tables.desi=new Int16Array([0,0,-5000]);
  survey.desiVisible=true;
  assert.equal(pick(0)[0].catalogue,'DESI');
  survey.desiVisible=false;
  survey.guideGain=0;
  assert.equal(pick(0)[0].index,1);
  survey.guideGain=1;
  tables.shapes[1]=0;
  assert.equal(pick(0)[0].index,1);
});

test('A body beats empty margins but a direct centre wins even across catalogues', t => {
  const rows = [[word(12),0,-5000,1]];
  for (let i=2; i<=9; i++) rows.push([word(i),0,-5000,4]);
  const {survey,tables,index,pick} = fixture(t, rows);
  assert.equal(pick(0)[0].index, 0);
  assert.equal(index.ahead(camera,w,h).id, 'RGAL:0');
  assert.equal(index.ahead(camera,w,h,true).id, 'RGAL:0');
  assert.equal(pick(0,0,true,false)[0].index, 0);
  assert.equal(pick(0,0,true,false).length, 6);
  tables.desi = new Int16Array([word(1),0,-5000]);
  survey.desiVisible = true;
  assert.equal(pick(0)[0].catalogue, 'DESI');
  assert.equal(pick(0,0,true,false)[0].catalogue, 'DESI');
  assert.equal(index.ahead(camera,w,h,true).id, 'DESI:0');
  survey.guideGain = 0;
  assert.equal(pick(0)[0].catalogue, 'DESI');
  survey.desiVisible = false;
  assert.equal(pick(0)[0].index, 1);
  assert.equal(pick(0,0,true,false)[0].index, 1);
  survey.guideGain = 1;
  assert.equal(pick(-11).length, 0);
  assert.equal(pick(30,0,true).length, 1);
  assert.equal(pick(34,0,true).length, 0);
});
