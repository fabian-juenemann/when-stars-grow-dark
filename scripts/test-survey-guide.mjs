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
const { PHOTO_SHAPE, PHOTO_SIZE } = await import('../src/galaxy-photos.js');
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

test('A member of the Local Group cannot be picked while its model stands for it', t => {
  // One row 11 units from home, and one 91.6 units away.
  const {survey, pick} = fixture(t, [[0, 0, -600, 0], [40, 0, -5000, 1]]);
  assert.deepEqual(pick(0, 0, true, false).map(row => row.index).sort(), [0, 1]);
  survey.shown = r => r < 17 ? 0 : 1;
  assert.deepEqual(pick(0, 0, true, false).map(row => row.index), [1]);
  survey.shown = r => r < 17 ? .8 : 1;
  assert.equal(pick(0, 0, true, false).length, 2);
});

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
  // The enlarged symbol follows its own weight, also where the linear scale has begun.
  survey.guideLocal = 1;
  assert.equal(pick(11).length, 1);
  survey.guideLocal = 0;
  survey.shown = () => 0;
  assert.equal(pick(0).length, 0);
  survey.shown = () => 1;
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

test('A photographed galaxy keeps a target that follows its larger symbol', t => {
  const {survey, tables} = fixture(t);
  const hit = {index:0, catalogue:'RGAL', depth, x:0, y:0, z:-depth, distPx:0};
  const reach = () => guideRadius(survey, hit, camera, w/2, h/2, w, h);
  const plain = reach();
  tables.photos = new Uint8Array([0, 0, 2, 175]);
  close(reach(), plain);
  survey.photoGain = 1;
  const full = reach();
  // The light of a photograph ends at a fixed part of the drawn square.
  const light = focal * 2 ** (180 * .051905126) / 206264.806 * .98;
  const drawn = Math.min(PHOTO_SIZE.most, Math.min(PHOTO_SIZE.cap, PHOTO_SIZE.base + (PHOTO_SIZE.slope + PHOTO_SIZE.curve * light) * light));
  close(full, .5 * PHOTO_SHAPE.edge * drawn);
  assert.ok(full > plain && full <= .5 * PHOTO_SHAPE.edge * PHOTO_SIZE.most);
  survey.photoGain = .5;
  assert.ok(reach() > plain && reach() < full);
  survey.photoGain = 1;
  tables.photos[2] = 0;
  close(reach(), plain);
});

test('Clicks follow the drawn disc of a photograph, also when it is turned', t => {
  const {survey, tables} = fixture(t);
  survey.photoGain = 1;
  tables.photos = new Uint8Array([0, 0, 2, 175]);
  // The vertex shader in survey-field.js, written out for one galaxy.
  const drawn = (q, cosine, type) => {
    const tilt = Math.min(1, Math.max(.32, 1.2*q+.06)), q0 = Math.min(tilt, type <= -4 ? .57 : type <= 0 ? .25 : .16);
    return Math.min(Math.sqrt(q0*q0+(1-q0*q0)*cosine*cosine), 2*tilt);
  };
  for (const [flat, type] of [[25,5],[50,5],[120,-2],[200,-5],[254,3]]) {
    tables.shapes.set([180,flat,91,type&255]);
    const q = Math.max(.1, flat/254), tilt = Math.min(1, Math.max(.32, 1.2*q+.06));
    const row = galaxyRecord('RGAL', 0, tables.rgal, tables.shapes);
    // Rebuild the drawn disc: the published major axis, tilted by the drawn ratio.
    const dir = new Vector3().copy(row).normalize(), east = new Vector3(.4838350155,.4559837762,.7469822445).cross(dir).normalize();
    const north = new Vector3().crossVectors(dir, east), angle = Math.PI*91/254;
    const major = north.multiplyScalar(Math.cos(angle)).addScaledVector(east, Math.sin(angle)), short = new Vector3().crossVectors(major, dir);
    const q0 = Math.min(tilt, type <= -4 ? .57 : type <= 0 ? .25 : .16), inc = Math.sqrt(Math.max(0, (tilt*tilt-q0*q0)/(1-q0*q0)));
    const normal = dir.clone().multiplyScalar(inc).addScaledVector(short, Math.sqrt(Math.max(0, 1-inc*inc)));
    for (const [x, y] of [[0,0], [42,15], [-50,30], [70,-9]]) {
      const c = camera.clone();
      c.position.copy(row).add(new Vector3(x, y, Math.sqrt(depth*depth-x*x-y*y)));
      c.lookAt(row.x, row.y, row.z);
      c.updateMatrixWorld(true);
      const n = normal.clone().transformDirection(c.matrixWorldInverse), norm = Math.hypot(n.x, n.y);
      if (norm < .05) continue;
      const hit = {index:0, catalogue:'RGAL', depth, x:row.x, y:row.y, z:row.z, distPx:12};
      const contour = (x, y) => guideRadius(survey, hit, c, w/2+12*x/norm, h/2+12*y/norm, w, h);
      const long = contour(n.y, n.x), narrow = contour(n.x, -n.y);
      assert.ok(Math.abs(narrow/long - drawn(q, n.z, type)) < 1e-5, [flat, x, y, narrow/long, drawn(q, n.z, type)].join(' '));
    }
  }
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

test('A large photograph is found behind any number of closer centres', t => {
  const {survey, tables, index, pick} = fixture(t);
  survey.photoGain = 1;
  tables.photos = new Uint8Array([0, 0, 2, 175]);
  const light = guideRadius(survey, {index:0, catalogue:'RGAL', depth, x:0, y:0, z:-depth, distPx:0}, camera, w/2, h/2, w, h);
  const near = Math.floor(light) - 1, from = 13;
  assert.ok(near > 25);
  // Forty plain points lie closer to the pointer than the centre of the photograph.
  const rows = [[word(near), 0, -5000, 1]];
  for (let i = 0; i < 40; i++) {
    const angle = i*Math.PI/20, r = from + i % 5 * (near - from - 2) / 4;
    rows.push([word(r*Math.cos(angle)), word(r*Math.sin(angle)), -5000, 4]);
  }
  const crowd = fixture(t, rows);
  crowd.survey.photoGain = 1;
  crowd.tables.photos = new Uint8Array(4*rows.length);
  crowd.tables.photos.set([0, 0, 2, 175]);
  for (const touch of [false, true]) assert.equal(crowd.pick(0, 0, touch)[0].index, 0);
  const row = crowd.pick(0)[0];
  assert.ok(row.distPx > 25 && row.distPx <= row.hitPx);
  assert.equal(crowd.index.ahead(camera, w, h, true).id, 'RGAL:0');
  // The empty sky next to its light stays empty, and so does the map without photographs.
  assert.equal(crowd.pick(near - light - 1.5, 0).filter(q => q.index === 0).length, 0);
  crowd.survey.photoGain = 0;
  assert.equal(crowd.pick(0).length, 0);
  assert.equal(pick(near).length, 1);
});

test('Outside, only galaxies beside the nearest one make it a crowd', t => {
  const eye = new PerspectiveCamera(52, w / h, .0001, 2000), z = 700, unit = 600 / 32767;
  eye.position.z = z; eye.updateMatrixWorld(true);
  const word = px => Math.round(px * z / (.5 * h * eye.projectionMatrix.elements[5]) / unit);
  for (const [radius, apart, k] of [[8, 6, 1], [19, 12, 2]]) {
    // One source on the left of the pointer, the edge of DESI on the right, well beyond `apart`.
    const edge = Array.from({ length: 31 }, (_, i) => [word(k * (8 + i % 8 * .4)), word(k * (i / 8 | 0) * .5), 0]).flat();
    const ask = (rows, desi = edge) => {
      const { survey, tables, index } = fixture(t, rows.map(([x, y, kind]) => [word(k * x), word(k * y), 0, kind]));
      Object.assign(survey, { guideGain: 0, desiVisible: true }); tables.desi = new Int16Array(desi);
      const { survey: name, rows: found } = index.pointed(eye, w / 2, h / 2, w, h, radius, apart);
      return [name, found[0]?.catalogue, found[0]?.index];
    };
    assert.deepEqual(ask([[-7, 0, 4]]), ['', 'RGAL', 0], 'a quasar that stands alone, ' + radius);
    // Its neighbour names the survey of the two, also where more than thirty others are closer to the pointer.
    assert.deepEqual(ask([[-7, 0, 4], [-7, 1, 4]]), ['Sloan Digital Sky Survey', 'RGAL', 0]);
    assert.deepEqual(ask([[-7, 0, 4], [-7 - .97 * apart / k, 0, 4]]), ['Sloan Digital Sky Survey', 'RGAL', 0]);
    assert.deepEqual(ask([[-7, 0, 4], [-7 - 1.05 * apart / k, 0, 4]]), ['', 'RGAL', 0]);
    // A neighbour that still fits into the full list does not speak for those that were left out.
    const beyond = Array.from({ length: 50 }, (_, i) => i < 30 ? [word(k * (5.1 + i * .045)), 0, 0] : [word(k * (-7.5 - (i - 30) * .125)), 0, 0]).flat();
    assert.deepEqual(ask([[-5, 0, 4], [-5.5, 0, 4]], beyond), ['DESI galaxy survey', 'RGAL', 0], 'most of its neighbours are of DESI, ' + radius);
    // In the middle of the crowd nothing changes.
    assert.deepEqual(ask([[8, 0, 4]]).slice(0, 1), ['DESI galaxy survey']);
  }
});
