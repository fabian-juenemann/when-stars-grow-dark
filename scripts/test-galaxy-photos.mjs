// Run through the project checks. Offline: the shipped table and picture, the
// checks against a wrong catalogue, the loading order and the upload.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { PerspectiveCamera, Scene, Vector4 } from 'three';
import { WebGLTextures } from 'three/src/renderers/webgl/WebGLTextures.js';
import { attachPointTriangles } from '../../salt-engine/engine/point-triangles.js';
import { checksum, createPhotoAtlas, loadPhotos, photoMirror, photoScale, readPhotos, PHOTO_CREDIT, PHOTO_SHAPE } from '../src/galaxy-photos.js';
import { galaxyRecord } from '../src/galaxy-record.js';
import { createSurveyField } from '../src/survey-field.js';

const file = name => readFileSync(new URL('../assets/cosmos/' + name, import.meta.url));
const bytes = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const text = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const table = file('galaxy-photos.bin'), picture = file('galaxy-photos.webp');
const rgal = file('real-galaxies.bin');
const records = new Int16Array(bytes(rgal), 16);
const head = 28;
const changed = edit => { const b = Buffer.from(table); edit(b); return bytes(b); };

test('the shipped photographs fit their picture, their galaxies and the budget', async () => {
  const photos = readPhotos(bytes(table), records);
  const { width, height } = await sharp(picture).metadata();
  assert.deepEqual([photos.width, photos.height], [width, height]);
  assert.ok(picture.length + table.length <= 4e6);
  assert.ok(width * height * 8 / 3 <= 40 * 2 ** 20);
  const taken = new Uint8Array(width * height / 1024);
  let seen = 0;
  for (let i = 0; i < photos.table.length; i += 4) {
    const [x, y, side, reach] = photos.table.subarray(i, i + 4);
    if (!side) continue;
    seen++;
    assert.equal(records[i + 3] & 7, 1);
    assert.ok([1, 2, 4, 8].includes(side) && x % side === 0 && y % side === 0);
    assert.ok(reach >= 140 && reach <= 215);
    for (let b = 0; b < side; b++) for (let a = 0; a < side; a++) assert.equal(taken[(y + b) * width / 32 + x + a]++, 0);
  }
  assert.equal(seen, photos.count);
  assert.ok(seen > 1500);
});

test('every tile ends in black, so neighbours never bleed into each other', async () => {
  const photos = readPhotos(bytes(table), records);
  const { data, info } = await sharp(picture).raw().toBuffer({ resolveWithObject: true });
  let worst = 0;
  for (let i = 0; i < photos.table.length; i += 4) {
    const [x, y, side] = photos.table.subarray(i, i + 3);
    for (let t = 0; t < side * 32; t++) for (const [a, b] of [[t, 0], [t, side * 32 - 1], [0, t], [side * 32 - 1, t]]) {
      const at = ((y * 32 + b) * info.width + x * 32 + a) * info.channels;
      worst = Math.max(worst, data[at], data[at + 1]);
    }
  }
  assert.ok(worst <= 20, 'Brightest border value ' + worst);
});

test('the document, the licence list and the site name the source and these files', () => {
  const note = text('GALAXY-PHOTOS.md'), photos = readPhotos(bytes(table), records);
  for (const b of [table, picture]) for (const name of ['GALAXY-PHOTOS.md', 'THIRD_PARTY_LICENSES.md']) {
    assert.ok(text(name).includes(createHash('sha256').update(b).digest('hex')), name);
  }
  assert.ok(note.includes('**' + photos.count.toLocaleString('en-GB') + '**'));
  assert.ok(text('src/sky-reading.js').includes('Once loaded, real photographs show ' + photos.count.toLocaleString('en-GB') + ' galaxies'));
  assert.equal(PHOTO_CREDIT, 'Legacy Surveys / D. Lang (Perimeter Institute)');
  for (const name of ['GALAXY-PHOTOS.md', 'THIRD_PARTY_LICENSES.md', 'src/hud.js']) assert.ok(text(name).includes(PHOTO_CREDIT), name);
  assert.doesNotMatch(note, /\{\{|\u2014/);
});

test('a damaged table or another catalogue is refused', () => {
  assert.throws(() => readPhotos(null, records), /Missing/);
  assert.throws(() => readPhotos(new ArrayBuffer(8), records), /Missing/);
  assert.throws(() => readPhotos(bytes(table).slice(0, -8), records), /Invalid/);
  assert.throws(() => readPhotos(changed(b => b.writeUInt8(88, 0)), records), /Invalid/);
  for (const version of [1, 3]) assert.throws(() => readPhotos(changed(b => b.writeUInt32LE(version, 4)), records), /Invalid/);
  assert.throws(() => readPhotos(changed(b => b.writeUInt32LE(7, 16)), records), /another catalogue/);
  assert.throws(() => readPhotos(changed(b => b.writeUInt32LE(b.readUInt32LE(head), head + 8)), records), /without a galaxy/);
  assert.throws(() => readPhotos(changed(b => b.writeUInt32LE(1e6, head)), records), /without a galaxy/);
  assert.throws(() => readPhotos(changed(b => b.writeUInt8(255, head + 4)), records), /outside the atlas/);
  const other = Int16Array.from(records), row = table.readUInt32LE(head);
  other[4 * row] ^= 1;
  assert.throws(() => readPhotos(bytes(table), other), /another catalogue/);
  other.set(records); other[4 * row + 3] ^= 3;
  assert.throws(() => readPhotos(bytes(table), other), /without a galaxy/);
});

const address = 'galaxy-photos.webp?v=' + checksum(picture).toString(16).padStart(8, '0');
test('the small table is checked before the picture is requested', async t => {
  const asked = [], caches = [];
  let answer = name => name.endsWith('.bin') ? bytes(table) : bytes(picture);
  t.mock.method(globalThis, 'fetch', async (url, { cache }) => {
    asked.push(url); caches.push(cache);
    const body = answer(url);
    return { ok: !!body, arrayBuffer: async () => body };
  });
  const photos = await loadPhotos('./sky/', records);
  assert.deepEqual(asked.splice(0), ['./sky/galaxy-photos.bin', './sky/' + address]);
  assert.deepEqual(caches, ['no-cache', 'default']);
  assert.equal(photos.blob.size, picture.length);
  assert.equal(photos.blob.type, 'image/webp');
  // The same address can still answer with a picture from another build.
  for (const edit of [b => { b[b.length >> 1] ^= 1; return b; }, b => b.subarray(0, -1), b => Buffer.concat([b, Buffer.alloc(1)])]) {
    answer = name => name.endsWith('.bin') ? bytes(table) : bytes(edit(Buffer.from(picture)));
    await assert.rejects(loadPhotos('./sky/', records), /another table/);
  }
  asked.length = 0;
  answer = () => new ArrayBuffer(40);
  await assert.rejects(loadPhotos('./sky/', records), /Invalid/);
  assert.deepEqual(asked.splice(0), ['./sky/galaxy-photos.bin']);
  answer = () => null;
  await assert.rejects(loadPhotos('./sky/', records), /unavailable/);
});

test('the list of sources names every picture, its place in the sky and its answer', () => {
  const lines = text('scripts/galaxy-photo-sources.csv').trim().split(/\r?\n/);
  assert.match(lines[0], /fits-cutout\?ra=\{ra\}&dec=\{dec\}&layer=ls-dr11&pixscale=\{pixscale\}&bands=grz&size=\{size\}$/);
  assert.equal(lines[2], 'row,ra,dec,pixscale,size,release,time,sha256');
  const rows = lines.slice(3).map(l => l.split(',')), seen = new Set();
  assert.deepEqual(rows.map(r => Number(r[0])), Array.from({ length: (table.length - head) / 8 }, (_, i) => table.readUInt32LE(head + 8 * i)));
  let worst = 0;
  for (const [row, ra, dec, scale, size, release, time, sha] of rows) {
    assert.match(sha, /^[0-9a-f]{64}$/); seen.add(sha);
    // The first download noted no time of day. Its files date from this day.
    assert.match(time, /^(2026-12-22|\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)$/);
    assert.equal(release, 'DR11');
    assert.ok(scale >= .262 && size >= 96 && size <= 384);
    // From equatorial J2000 to the axes of the map: galactic (-x, z, y).
    const a = ra * Math.PI / 180, d = dec * Math.PI / 180, e = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
    const dot = m => m[0] * e[0] + m[1] * e[1] + m[2] * e[2];
    const sky = [-dot([-.0548755604, -.8734370902, -.4838350155]), dot([-.867666149, -.1980763734, .4559837762]), dot([.4941094279, -.44482963, .7469822445])];
    const p = records.subarray(4 * row, 4 * row + 3), length = Math.hypot(...p);
    worst = Math.max(worst, Math.hypot(...sky.map((v, i) => v * length - p[i])));
  }
  assert.equal(seen.size, rows.length);
  // The map stores whole steps, so a direction can miss by half a step per axis.
  assert.ok(worst < .9, 'Largest offset in map steps ' + worst);
});

test('the document accounts for every chosen galaxy and calls the replaced red an estimate', () => {
  const note = text('GALAXY-PHOTOS.md'), count = s => Number(s.replaceAll(',', ''));
  const rows = [...note.slice(note.indexOf('| Chosen, most visible first |')).split(/\r?\n\r?\n/)[0].matchAll(/\| \**([\d,]+)\** \|$/gm)].map(m => count(m[1]));
  assert.ok(rows.length > 5);
  assert.equal(rows.slice(1).reduce((a, b) => a + b, 0), rows[0]);
  assert.equal(rows.at(-1), (table.length - head) / 8);
  const [, meet, north, others, south] = note.match(/northern ones meet the rule \((\d+) of (\d+)\), but only \d+ per cent of the southern ones \((\d+) of ([\d,]+)\)/).map((s, i) => i ? count(s) : s);
  const [, wrong, all] = note.match(/about (\d+) of the (\d+) replacements were not needed/).map((s, i) => i ? count(s) : s);
  assert.deepEqual([north + south, meet + others], [rows.at(-1), all]);
  assert.equal(wrong, others + Math.round(others / south * north));
  assert.ok(note.includes('This is a heuristic colour reconstruction, not a measurement.') && !/Relative differences are real|had lost light/.test(note));
  // The credits name the share in plain words.
  assert.ok(text('src/hud.js').includes('In about one picture in five the red light is an estimate') && Math.abs(all / rows.at(-1) - .2) < .03);
});
test('every text calls the removal of stars a heuristic that can fail, with the conditions of the script', () => {
  const note = text('GALAXY-PHOTOS.md'), script = text('scripts/build-galaxy-photos.mjs');
  const both = /heuristic[^|]*? can leave (a|such a) star(, and it can | or )replace a real star cluster/;
  // The licence, the summary and the credit of the document, the card and the list of credits.
  for (const name of ['THIRD_PARTY_LICENSES.md', 'src/chart-controls.js', 'src/hud.js']) assert.match(text(name), both, name);
  assert.match(note.match(/- \*\*Processed\.\*\*.*/)[0], /heuristic clean-up.*It can leave such a star, and it can replace a real star cluster/);
  assert.match(note.match(/^Images: \[Legacy Surveys.*/m)[0], both);
  for (const name of ['GALAXY-PHOTOS.md', 'THIRD_PARTY_LICENSES.md', 'src/chart-controls.js', 'src/hud.js', 'README.md'])
    assert.doesNotMatch(text(name), /stars (in front |of the Milky Way[^.]*? )?(were |are )?removed|as far as possible/i, name);
  const [, share, within] = script.match(/< \.(\d+) \* warm && rr < ([\d.]+);/), [, smooth, blue, other] = script.match(/factor = \(even \? ([\d.]+) : blue \? ([\d.]+) : ([\d.]+)\)/);
  const step = note.slice(note.indexOf('5. **Stars and neighbours.**'), note.indexOf('6. **Turn and scale.**'));
  assert.ok(step.includes('A peak is blue only if it lies inside ' + within + ' elliptical radii and its ratio of red to blue light is below ' + share + ' per cent of the mean ratio on that circle.'));
  assert.ok(step.includes('the factor is ' + blue + ' for a blue peak and ' + other + ' for any other') && step.includes('this factor is ' + smooth + ', and colour does not count'));
});
test('the document calls the places derived and never turns the adjusted rows into members of Virgo', () => {
  const photos = readPhotos(bytes(table), records), shapes = new Uint8Array(4 * records.length / 4).fill(255);
  let virgo = 0;
  for (let i = 0; i < photos.table.length; i += 4) if (photos.table[i + 2]) virgo += galaxyRecord('RGAL', i / 4, records, shapes).distanceKind === 'virgo-adjusted';
  const note = text('GALAXY-PHOTOS.md');
  assert.ok(virgo > 100 && note.includes('For ' + virgo + ' photographed galaxies in the direction of Virgo the map distance was adjusted'));
  assert.match(note, /does not show that a galaxy belongs to the Virgo Cluster/);
  assert.doesNotMatch(note, /galaxies (in|of) the Virgo Cluster/i);
  assert.doesNotMatch(note, /measured (place|position)/i);
});

test('a small texture limit takes the picture at half size', () => {
  const full = { width: 4096, height: 3584 };
  assert.deepEqual([[1, 16384], [1, 4096], [1, 4095], [1, 2048], [.5, 16384], [.5, 2048], [1, 2047], [.5, 1024]].map(a => photoScale(full, ...a)), [1, 1, .5, .5, .5, .5, 0, 0]);
  assert.equal(photoScale({ width: 2048, height: 6000 }, 1, 4096), .5);
});

test('the two sides of a tilted photograph meet at the edge without a jump', () => {
  // How much of each side is visible. Below zero the drawn picture has a
  // reversed short axis, above zero it is upright and blends with a reversed one.
  const reversed = cosine => cosine < 0 ? 1 : photoMirror(cosine);
  assert.equal(reversed(-1), 1);
  assert.equal(reversed(0), 1);
  assert.equal(reversed(PHOTO_SHAPE.turn), 0);
  assert.equal(reversed(1), 0);
  for (let c = -.3; c < .3; c += .001) assert.ok(Math.abs(reversed(c + .001) - reversed(c)) < .0125);
  // The shader has to use the same constants.
  const shader = text('src/survey-field.js');
  for (const k of ['gain', 'lift', 'least', 'stretch', 'turn']) assert.ok(shader.includes('${px(PHOTO_SHAPE.' + k + ')}'), k);
  assert.ok(shader.includes('vMirror=cosine<0.?0.:1.-smoothstep(0.,'));
  for (const v of Object.values(PHOTO_SHAPE)) assert.equal(Number(v.toFixed(2)), v);
});

const image = (width, height) => ({ width, height, closed: false, close() { this.closed = true; } });
const decoder = (t, make) => {
  globalThis.createImageBitmap = async (blob, options) => make(options);
  t.after(() => { delete globalThis.createImageBitmap; });
};
// Like the real one, a copy that fails returns normally. The error waits in the
// context until somebody asks for it.
function renderer() {
  const gl = { error: 0, lost: false, questions: 0, isContextLost() { return this.lost; },
    getError() { this.questions++; const e = this.error; this.error = 0; return e; } };
  return { gl, properties: {}, copies: [], breaks: null, getContext: () => gl, copyTextureToTexture(from, to, box, at) {
    this.copies.push([box.min.y, box.max.y, at.y, to.mipmapsAutoUpdate]);
    if (this.breaks === box.min.y) gl.error = 0x505;
  } };
}

test('the picture reaches the graphics card in strips and returns after a lost context', async t => {
  const made = [];
  decoder(t, () => { const i = image(4096, 1280); made.push(i); return i; });
  let calls = 0;
  const atlas = createPhotoAtlas({ blob: new Blob([]), width: 4096, height: 1280 }, { changed: () => calls++ });
  assert.equal(atlas.bytes, Math.round(4096 * 1280 * 8 / 3));
  const card = renderer();
  assert.equal(atlas.upload(card), false);
  assert.equal(atlas.upload(card), false);
  await pause(0);
  assert.equal(calls, 1);
  assert.deepEqual([atlas.upload(card), atlas.upload(card), atlas.ready, atlas.upload(card), atlas.ready], [false, false, false, true, true]);
  assert.deepEqual(card.copies, [[0, 512, 0, false], [512, 1024, 512, false], [1024, 1280, 1024, true]]);
  assert.ok(made.length === 1 && made[0].closed);
  assert.equal(atlas.upload(card), true);
  assert.equal(card.copies.length, 3);
  assert.equal(card.gl.questions, 3);   // Before and after the first strip, after the last.
  card.properties = {};
  assert.equal(atlas.upload(card), false);
  await pause(0);
  for (let i = 0; i < 3; i++) atlas.upload(card);
  assert.ok(atlas.ready && made.length === 2 && made[1].closed);
  atlas.dispose(); atlas.dispose();
  assert.equal(atlas.upload(card), false);
});

test('an upload that the graphics card refuses counts as failed, a lost context does not', async t => {
  const made = [];
  decoder(t, () => { made.push(image(4096, 1280)); return made.at(-1); });
  // The first strip reserves the memory. An error in the second waits for the last.
  for (const [breaks, copies] of [[0, 1], [512, 3], [1024, 3]]) {
    let calls = 0;
    const atlas = createPhotoAtlas({ blob: new Blob([]), width: 4096, height: 1280 }, { changed: () => calls++ }), card = renderer();
    card.breaks = breaks;
    atlas.upload(card);
    await pause(0);
    calls = 0;
    for (let i = 0; i < 5; i++) assert.equal(atlas.upload(card), false);
    assert.deepEqual([atlas.failed, atlas.ready, card.copies.length, calls, made.at(-1).closed], [true, false, copies, 1, true], 'strip at ' + breaks);
    atlas.dispose();
  }
  const atlas = createPhotoAtlas({ blob: new Blob([]), width: 4096, height: 1280 }), card = renderer();
  atlas.upload(card);
  await pause(0);
  card.gl.error = 0x502;           // Left behind by another layer.
  atlas.upload(card);
  assert.equal(atlas.failed, false);
  Object.assign(card.gl, { lost: true, error: 0x9242 });
  atlas.upload(card); atlas.upload(card);
  assert.equal(atlas.failed, false);
  Object.assign(card, { properties: {} });
  Object.assign(card.gl, { lost: false, error: 0 });
  atlas.upload(card);
  await pause(0);
  for (let i = 0; i < 3; i++) atlas.upload(card);
  assert.ok(atlas.ready && !atlas.failed);
});

test('a picture that cannot be decoded leaves the modelled light', async t => {
  decoder(t, () => image(10, 10));
  const atlas = createPhotoAtlas({ blob: new Blob([]), width: 4096, height: 1280 });
  atlas.upload(renderer());
  await pause(0);
  assert.ok(atlas.failed && !atlas.ready);
  assert.equal(atlas.upload(renderer()), false);
  atlas.dispose();
});

const names = ['real-galaxies', 'real-clusters', '2mrs-shapes', '2mrs-ks', 'desi-bright'].map(n => n + '.bin');
function survey(t, options) {
  const asked = [], net = { broken: false, missing: null };
  t.mock.method(globalThis, 'fetch', async url => {
    const name = url.replace('./sky/', '');
    asked.push(name);
    if (net.broken && name.startsWith('galaxy-photos') || name === net.missing) throw Error('Offline');
    const body = names.includes(name) || name === 'galaxy-photos.bin' ? bytes(file(name)) : name === address ? bytes(picture) : null;
    return { ok: !!body, arrayBuffer: async () => body };
  });
  const time = { now: 1000 };
  t.mock.method(performance, 'now', () => time.now);
  const scene = new Scene(), card = renderer(), layer = createSurveyField(scene, './sky/', { details: true, photos: 1, ...options });
  t.after(() => layer.dispose());
  const points = () => scene.children.find(o => o.material.name === 'Survey galaxies and quasars'), uniforms = () => points().material.uniforms;
  const frame = (guide, pure = false) => { layer.draw(720, 1, 1, pure, 0, 0, 1, false, guide, 720); layer.prepare(card); };
  const run = async (guide, count = 20) => { for (let i = 0; i < count; i++) { frame(guide); await pause(1); time.now += 100; } };
  return { net, time, scene, card, layer, frame, run, points, uniforms, photos: () => asked.filter(n => n.startsWith('galaxy-photos')) };
}

test('photographs load with the open map only, survive a failure and return with a retry', async t => {
  decoder(t, () => image(table.readUInt16LE(12), table.readUInt16LE(14)));
  const { net, scene, layer, frame, run, photos } = survey(t);
  net.broken = true;
  await layer.ensure();
  await pause(20);
  for (let i = 0; i < 3; i++) frame(0);
  await pause(20);
  assert.equal(photos().length, 0);
  frame(1);
  await pause(20);
  assert.equal(photos().length, 1);
  assert.equal(layer.photoGain, 0);
  frame(1); await pause(20); frame(1);
  assert.equal(photos().length, 1);
  assert.equal(layer.photographs, false);
  net.broken = false;
  await layer.ensure(true);
  await pause(20);
  assert.deepEqual(photos().slice(1), ['galaxy-photos.bin', address]);
  assert.ok(layer.tables.photos);
  await run(1);
  assert.equal(layer.photoGain, 1);
  assert.equal(layer.photographs, true);
  assert.equal(layer.developing, false);
  layer.dispose();
  assert.equal(layer.tables.photos, null);
  assert.equal(scene.children.length, 0);
});

test('one retry brings back the photographs together with a missing catalogue layer', async t => {
  decoder(t, () => image(table.readUInt16LE(12), table.readUInt16LE(14)));
  for (const missing of ['desi-bright.bin', '2mrs-ks.bin', '2mrs-shapes.bin']) {
    const { net, layer, run } = survey(t);
    Object.assign(net, { broken: true, missing });
    await layer.ensure();
    await run(1, 5);
    assert.deepEqual([layer.status.partial, !!layer.tables.photos], [true, false], missing);
    Object.assign(net, { broken: false, missing: null });
    await layer.ensure(true);
    await run(1);
    assert.deepEqual([layer.status.partial, layer.photographs], [false, true], missing);
    layer.dispose();
    t.mock.restoreAll();
  }
});

test('a refused upload shows the modelled light, frees its texture and returns with a retry', async t => {
  decoder(t, () => image(table.readUInt16LE(12), table.readUInt16LE(14)));
  for (const breaks of [0, 3072]) {
    const { card, layer, frame, run, points, uniforms, photos } = survey(t);
    card.breaks = breaks;
    await layer.ensure();
    await run(1, 30);
    const strips = breaks / 512 + 1;
    assert.deepEqual([layer.photographs, layer.developing, layer.photoGain, uniforms().uPhotos.value, card.copies.length, photos().length], [false, false, 0, null, strips, 2]);
    assert.ok(!points().geometry.attributes.aPhoto, 'the places of the photographs go with them');
    card.breaks = null;
    await layer.ensure(true);
    await run(1, 30);
    assert.deepEqual([layer.photographs, card.copies.length, photos().length], [true, strips + 7, 4]);
    layer.dispose();
    t.mock.restoreAll();
  }
  // The retry comes before the next frame could clear the failure away.
  const { card, layer, frame, run } = survey(t);
  card.breaks = 0;
  await layer.ensure();
  while (!card.copies.length) await run(1, 1);
  card.breaks = null;
  await layer.ensure(true);
  await run(1, 30);
  assert.equal(layer.photographs, true);
});

test('photographs count as shown once the triangles know their places', async t => {
  decoder(t, () => image(table.readUInt16LE(12), table.readUInt16LE(14)));
  const { card, layer, run, points, uniforms } = survey(t, { pointTriangles: attachPointTriangles, reducedMotion: () => true });
  await layer.ensure();
  while (layer.sorting) await pause(1);
  await run(1, 30);
  // Every strip is on the card, but no frame has asked the triangles for the new places yet.
  const state = () => [uniforms().uSaltOn3.value, card.copies.length, layer.photographs, layer.photoGain, !!uniforms().uPhotos.value, layer.developing];
  assert.deepEqual(state(), [0, 7, false, 0, false, true]);
  points().children[0].onBeforeRender({ getCurrentViewport: v => v.set(0, 0, 1280, 720) }, null, new PerspectiveCamera());
  while (layer.sorting) await pause(1);
  assert.deepEqual(state(), [1, 7, false, 0, false, true]);
  await run(1, 1);
  assert.deepEqual(state(), [1, 7, true, 1, true, false]);
  assert.equal(uniforms().uSaltData3.value.image.data.filter(Boolean).length, layer.tables.photos.filter(Boolean).length);
});

test('the shader reads the photographs only inside the disc', () => {
  const shader = text('src/survey-field.js'), at = shader.indexOf('float inside=1.-smoothstep(.72,1.,dot(q,q));');
  const open = shader.indexOf('if(inside>0.){', at), close = shader.indexOf('}', open);
  const reads = [...shader.matchAll(/photograph\(q/g)].map(m => m.index);
  assert.ok(at > 0 && open > at && reads.length === 2 && reads.every(i => i > open && i < close));
  // The level of detail is given, so a skipped read leaves no wrong derivative.
  assert.ok(shader.includes('textureLod(uPhotos,'));
});

test('a film shot never decodes, copies or binds the photographs', async t => {
  let decoded = 0;
  const made = [];
  decoder(t, () => { decoded++; made.push(image(table.readUInt16LE(12), table.readUInt16LE(14))); return made.at(-1); });
  const { layer, card, frame, run, uniforms } = survey(t);
  await layer.ensure();
  await pause(20);
  frame(1);                        // The map opens and asks for the files.
  frame(0);                        // The film returns before they arrive.
  await pause(30);
  assert.ok(layer.tables.photos);
  await run(0, 6);
  assert.deepEqual([decoded, card.copies.length, uniforms().uPhotos.value, layer.developing, layer.photographs], [0, 0, null, false, false]);
  await run(1, 5);
  const some = card.copies.length;
  // Drawing with the texture would reserve its memory without a look at errors.
  assert.ok(decoded === 1 && some > 0 && some < 7 && uniforms().uPhotos.value === null && layer.developing && !layer.photographs);
  // The film returns in the middle. The decoded picture goes at once, and the
  // map decodes it again for the strips that are missing.
  assert.equal(made[0].closed, false);
  frame(0);
  assert.equal(made[0].closed, true);
  await run(0, 6);
  assert.deepEqual([card.copies.length, uniforms().uPhotos.value, layer.developing], [some, null, false]);
  await run(1, 25);
  assert.ok(card.copies.length === 7 && decoded === 2 && layer.photographs && !layer.developing);
  assert.deepEqual(card.copies.map(c => c[0]), [0, 1, 2, 3, 4, 5, 6].map(n => n * 512));
  assert.ok(made.every(i => i.closed));
  frame(1, true);                  // Survey Only.
  assert.ok(!layer.photographs && uniforms().uPhotos.value === null && layer.photoGain === 0);
  frame(0);
  assert.equal(layer.photographs, false);
  frame(1);
  assert.equal(layer.photographs, true);
});

test('a graphics card with a limit of 2,048 pixels still gets the photographs', async t => {
  const sizes = [];
  decoder(t, options => { sizes.push([options.resizeWidth, options.resizeHeight]); return image(options.resizeWidth, options.resizeHeight); });
  const { layer, card, run, uniforms } = survey(t, { maxTextureSize: 2048 });
  await layer.ensure();
  await run(1, 30);
  assert.deepEqual(sizes, [[2048, 1792]]);
  assert.equal(uniforms().uPhotoShift.value, -1);
  assert.ok(uniforms().uPhotos.value.image.width === 2048 && card.copies.length === 4 && layer.photographs);
});

test('leaving for another scene gives the decoded picture back, also while it is being decoded', async t => {
  const made = [];
  let calls = 0;
  decoder(t, () => { made.push(image(table.readUInt16LE(12), table.readUInt16LE(14))); return made.at(-1); });
  const { layer, card, frame, run } = survey(t, { invalidate: () => calls++ });
  layer.leave();                   // Nothing loaded yet.
  await layer.ensure();
  frame(1);
  await pause(20);
  frame(1);                        // Decoding starts, and the scene changes.
  layer.leave();
  calls = 0;
  await pause(5);
  assert.deepEqual([made.length, made[0].closed, calls, card.copies.length], [1, true, 0, 0]);
  await run(1, 3);                 // Back on the map: the first strips.
  const some = card.copies.length;
  assert.ok(made.length === 2 && some > 0 && some < 7 && !made[1].closed);
  layer.leave();                   // No further frame of the map is drawn.
  assert.ok(made[1].closed && layer.developing);
  await run(1, 25);                // All strips again: the first ones went with the texture.
  assert.deepEqual([made.length, card.copies.length, layer.photographs, layer.developing], [3, some + 7, true, false]);
});

test('a closed map keeps no texture on the graphics card, and the return shows the modelled light until all of it is back', async t => {
  const made = [];
  decoder(t, () => { made.push(image(table.readUInt16LE(12), table.readUInt16LE(14))); return made.at(-1); });
  const { time, layer, card, frame, run, uniforms, photos } = survey(t);
  await layer.ensure();
  await run(1);
  assert.deepEqual([layer.photographs, layer.photoGain, card.copies.length], [true, 1, 7]);
  let freed = 0;
  const map = uniforms().uPhotos.value;
  map.addEventListener('dispose', () => freed++);
  // A short look at Survey Only or at the Milky Way keeps the texture.
  frame(1, true); frame(0); frame(1);
  assert.deepEqual([freed, layer.photographs, layer.photoGain], [0, true, 1]);
  // The film calls this in every frame.
  for (let i = 0; i < 3; i++) { layer.leave(); frame(0); }
  assert.deepEqual([freed, uniforms().uPhotos.value, layer.photographs, layer.photoGain, layer.developing], [1, null, false, 0, false]);
  // From the first frame back no galaxy may read the empty texture.
  let light = 0;
  const seen = [];
  for (let i = 0; i < 25; i++) {
    frame(1);
    const gain = layer.photoGain, there = card.copies.length === 14;
    assert.ok(gain === 0 || there && uniforms().uPhotos.value === map, 'frame ' + i);
    assert.ok(gain >= light && gain - light < .2, 'frame ' + i + ': ' + light + ' to ' + gain);
    // A resting map gets its frames until the photographs are complete.
    assert.equal(layer.developing, gain < 1, 'frame ' + i);
    seen.push(light = gain);
    await pause(1); time.now += 100;
  }
  assert.ok(seen[0] === 0 && seen.at(-1) === 1 && seen.some(g => g > 0 && g < 1));
  assert.deepEqual(card.copies.slice(7).map(c => c[0]), [0, 1, 2, 3, 4, 5, 6].map(n => n * 512));
  // One more decoding of the file that was kept, and no second download.
  assert.deepEqual([made.length, photos().length, made.every(i => i.closed)], [2, 2, true]);
  // The other scene can also come while the decoder works or between two strips.
  layer.leave(); frame(1); layer.leave();
  await pause(5);
  assert.deepEqual([made.length, made[2].closed, freed, layer.photoGain], [3, true, 3, 0]);
  await run(1);
  assert.deepEqual([layer.photographs, card.copies.length], [true, 21]);
});

test('a longer stay at the Milky Way frees the texture inside the open map, and the return takes the same way back', async t => {
  const made = [];
  decoder(t, () => { made.push(image(table.readUInt16LE(12), table.readUInt16LE(14))); return made.at(-1); });
  const { time, layer, card, frame, run, uniforms, photos } = survey(t, { photoRest: 60 });
  await layer.ensure();
  await run(1);
  let freed = 0;
  const map = uniforms().uPhotos.value;
  map.addEventListener('dispose', () => freed++);
  // Back in time: nothing is copied again and nothing fades.
  frame(0); await pause(5); frame(1); await pause(100);
  assert.deepEqual([freed, card.copies.length, layer.photographs, layer.photoGain], [0, 7, true, 1]);
  // The flight ends at the Milky Way. The last frame there may be long ago,
  // because a resting view draws none. The same goes for Survey Only.
  for (const [round, away] of [() => frame(0), () => frame(1, true)].entries()) {
    away(); away();
    assert.deepEqual([freed, uniforms().uPhotos.value], [round, null]);
    await pause(100);
    assert.deepEqual([freed, layer.photoGain, layer.photographs, layer.developing], [round + 1, 0, false, false]);
    away(); await pause(100);
    assert.equal(freed, round + 1);
    // On the way back one strip per frame, and no galaxy reads the empty texture.
    const before = card.copies.length;
    let light = 0;
    for (let i = 0; i < 25; i++) {
      const copies = card.copies.length;
      frame(1);
      const gain = layer.photoGain;
      assert.ok(card.copies.length - copies <= 1, 'frame ' + i);
      assert.ok(gain === 0 || card.copies.length === before + 7 && uniforms().uPhotos.value === map, 'frame ' + i);
      assert.ok(gain >= light && gain - light < .2, 'frame ' + i + ': ' + light + ' to ' + gain);
      light = gain;
      await pause(1); time.now += 100;
    }
    assert.deepEqual([light, layer.photographs, freed], [1, true, round + 1]);
  }
  // Decoded again from the file that was kept, without a second download.
  assert.deepEqual([made.length, photos().length, made.every(i => i.closed)], [3, 2, true]);
  // No timer outlives the map.
  frame(0); layer.dispose();
  const last = freed;
  await pause(100);
  assert.equal(freed, last);
});

test('a view without a photograph gives the texture back as well, and neither decodes nor copies anything', async t => {
  let made = 0;
  decoder(t, () => { made++; return image(table.readUInt16LE(12), table.readUInt16LE(14)); });
  const { time, layer, card, uniforms } = survey(t, { photoRest: 60 });
  // The map stays open all the time. Only the direction of the view changes.
  const look = async (inView, count = 1) => {
    for (let i = 0; i < count; i++) { layer.draw(720, 1, 1, false, 0, 0, 1, false, 1, 720); layer.prepare(card, inView); await pause(1); time.now += 100; }
  };
  await layer.ensure();
  await look(false, 20);
  assert.deepEqual([made, card.copies.length, uniforms().uPhotos.value, layer.developing], [0, 0, null, false]);
  await look(true, 20);
  assert.deepEqual([made, card.copies.length, layer.photographs, layer.photoGain], [1, 7, true, 1]);
  let freed = 0;
  uniforms().uPhotos.value.addEventListener('dispose', () => freed++);
  // A short look away keeps everything.
  await look(false); await look(true); await pause(100);
  assert.deepEqual([freed, card.copies.length, layer.photoGain], [0, 7, 1]);
  // The last frame before the view comes to rest.
  await look(false);
  await pause(100);
  assert.deepEqual([freed, layer.photoGain, layer.photographs, layer.developing, uniforms().uPhotos.value], [1, 0, false, false, null]);
  let light = 0;
  for (let i = 0; i < 25; i++) {
    const copies = card.copies.length;
    await look(true);
    assert.ok(card.copies.length - copies <= 1 && layer.photoGain >= light && (!layer.photoGain || card.copies.length === 14), 'frame ' + i);
    light = layer.photoGain;
  }
  assert.deepEqual([light, layer.photographs, freed, made], [1, true, 1, 2]);
  assert.match(text('src/scene-cosmic.js'), /survey\.prepare\(renderer,chart\.wantsPhotographs\(camera,dimensions\.y\)\);/);
});

test('three.js deletes the texture of a closed map and reserves a new one for the return', async t => {
  decoder(t, () => image(4096, 1280));
  const calls = [], info = { memory: { textures: 0 } }, kept = new WeakMap();
  const named = new Proxy({}, { get: (_, key) => key === 'createTexture' ? () => { calls.push('create'); return {}; } : key === 'deleteTexture' ? () => calls.push('delete') : /^[A-Z]/.test(key) ? key : () => null });
  const state = new Proxy({}, { get: (_, key) => (...a) => { if (/^tex(Storage|Image|SubImage)/.test(key)) calls.push([key, a.at(-2), a.at(-1)]); } });
  const properties = { get: o => kept.get(o) ?? kept.set(o, {}).get(o), remove: o => kept.delete(o), has: o => kept.has(o) };
  const textures = new WebGLTextures(named, { has: () => false, get: () => null }, state, properties, { maxTextures: 16, maxTextureSize: 8192, getMaxAnisotropy: () => 1 }, { convert: v => v }, info);
  const card = { ...renderer(), copyTextureToTexture(from, to) { textures.setTexture2D(to, 0); } };
  const atlas = createPhotoAtlas({ blob: new Blob([]), width: 4096, height: 1280 });
  const fill = async () => { atlas.upload(card); await pause(0); for (let i = 0; i < 3; i++) atlas.upload(card); assert.ok(atlas.ready); };
  await fill();
  // Only the memory is reserved. No empty picture is sent.
  assert.deepEqual([calls, info.memory.textures], [['create', ['texStorage2D', 4096, 1280]], 1]);
  atlas.free(); atlas.free();
  assert.deepEqual([calls.slice(2), info.memory.textures, atlas.ready], [['delete'], 0, false]);
  await fill();
  assert.deepEqual([calls.slice(3), info.memory.textures], [['create', ['texStorage2D', 4096, 1280]], 1]);
  atlas.dispose();
  assert.deepEqual([calls.slice(5), info.memory.textures], [['delete'], 0]);
});

test('a return before the decoder answers uses that answer', async t => {
  const made = [];
  decoder(t, () => { made.push(image(4096, 1280)); return made.at(-1); });
  const atlas = createPhotoAtlas({ blob: new Blob([]), width: 4096, height: 1280 }), card = renderer();
  atlas.upload(card); atlas.pause(); atlas.upload(card);
  await pause(0);
  for (let i = 0; i < 3; i++) atlas.upload(card);
  assert.deepEqual([made.length, atlas.ready, atlas.failed, made[0].closed], [1, true, false, true]);
});

test('with reduced motion the symbols reach their final size in one step', async t => {
  decoder(t, () => image(table.readUInt16LE(12), table.readUInt16LE(14)));
  const seen = async (t, options) => {
    let calls = 0, last = 0;
    const { layer, run } = survey(t, { ...options, invalidate: () => calls++ }), gains = [];
    await layer.ensure();
    for (let i = 0; i < 40; i++) {
      const before = layer.photoGain;
      calls = 0;
      await run(1, 1);
      if (layer.photoGain !== before) { gains.push(layer.photoGain); last = calls; }
    }
    calls = 0;
    await run(1, 5);
    // The last step asks for one more frame, and then the view rests.
    assert.deepEqual([last, calls, layer.developing], [1, 0, false]);
    return gains;
  };
  let reduced = true;
  assert.deepEqual(await seen(t, { reducedMotion: () => reduced }), [1]);
  t.mock.restoreAll();
  reduced = false;
  const slow = await seen(t, { reducedMotion: () => reduced });
  assert.ok(slow.length > 5 && slow.every((g, i) => !i || g > slow[i - 1]) && slow.at(-1) === 1);
});

test('the share of a photograph follows the overview, the chosen row and the profiles in Virgo', async t => {
  const weights = new Vector4(), settled = new Vector4(), rows = new Int32Array([72728, -1, -1, -1]);
  const { layer, frame, uniforms } = survey(t, { virgo: { weights, settled, surveyRows: () => rows } });
  await layer.ensure();
  frame(1);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' differs from ' + b);
  near(layer.remains(72728, 8, 1), 1);
  weights.x = .75;
  near(layer.remains(72728, 8, 1), .25);
  near(layer.remains(72728, 8, 1, true), 1);
  near(layer.remains(72468, 8, 1), 1);
  weights.x = 0;
  layer.select({ catalogue: 'RGAL', index: 72728 }, .9);
  near(layer.remains(72728, 8, 1), .1);
  near(layer.remains(72468, 8, 1), 1);
  layer.select(null);
  uniforms().uOverview.value = 1;
  near(layer.remains(72728, 8, 1), 0);
  uniforms().uOverview.value = 0;
  near(layer.remains(72728, .05, 1), 0);
  near(layer.remains(72728, .15, 0), 0);
  // The same factors end the vertex shader. A change there needs one here too.
  const shader = text('src/survey-field.js');
  for (const line of ['gain=mix(gain,glow,uOverview);', 'if(gl_VertexID==uFocusRow)gain*=1.-uResolve;', 'gain*=1.-dot(vec4(member),uVirgoWeights);',
    'float falloff=gl_VertexID==uFocusRow?smoothstep(.03,.065,d)', ':mix(smoothstep(.15,2.4,d),smoothstep(.055,.20,d),detail);']) assert.ok(shader.includes(line), line);
});

test('the engine tells the map when another scene takes the screen and passes the motion setting', () => {
  const engine = text('src/engine.js'), cosmic = text('src/scene-cosmic.js');
  assert.match(engine, /if \(activeSceneKey === 'cosmic'\) cosmic\.leave\(\);\s+activeSceneKey = key;/);
  assert.match(engine, /createCosmicScene\(\{[\s\S]{0,300}reducedMotion:/);
  assert.match(cosmic, /leave\(\) \{ survey\.leave\(\); localGroup\.leave\(\); \}/);
  // The film draws in the same scene as the map.
  assert.match(cosmic, /if\(!explore\)survey\.leave\(\);/);
  assert.match(cosmic, /createSurveyField\(surveyFrame,[^;]*reducedMotion/);
});

test('a saved picture asks for the full credit, and a window with no room for it says so', () => {
  const engine = text('src/engine.js'), at = engine.indexOf('await captureCanvasPng(canvas, {'), call = engine.slice(at, engine.indexOf('return { width: res.width', at));
  // The frame first, then its caption: the photographs can appear with this very frame.
  const shot = engine.slice(engine.indexOf('async captureScreenshot('), at);
  assert.match(shot, /^async captureScreenshot\([^\n]*\n(\s*\/\/[^\n]*\n)*\s*savedFrame\(\);\n/);
  assert.ok(at > 0 && !call.includes('beforeDraw') && shot.includes('credit } = pictureCaption();'));
  // The licence does not leave the choice to the visitor.
  assert.match(call, /withCaption: withCaption \|\| !!credit\n/);
  assert.match(call, /if \(!\(error instanceof RangeError\)\) throw error;\s+hud\.flashScreenshot\?\.\('', '[^']+'\);\s+\}\);\s+if \(!res\) return null;/);
  assert.match(text('src/hud.js'), /flashScreenshot\(filename, note = 'Screenshot saved'\) \{\s+if \(el\.shotFlash && filename\)/);
});

test('the credit of the photographs stays above the button that brings the controls back', () => {
  const css = text('chart-controls.css'), button = text('style.css').match(/\.hud-restore-btn \{([^}]+)\}/)[1];
  const [, edge] = button.match(/bottom: max\((\d+)px, env\(safe-area-inset-bottom\)\)/), [, high] = text('controls.css').match(/\nbody\.hud-hidden #btnShowHud \{ height: (\d+)px;/);
  const [, from, more] = css.match(/\nbody\.hud-hidden #photoCredit\{bottom:calc\(max\((\d+)px,env\(safe-area-inset-bottom\)\) \+ (\d+)px\)\}/);
  assert.equal(from, edge);
  assert.ok(Number(more) >= Number(high) + 4);
  // The general rule for hidden controls comes first, so this one wins.
  assert.ok(css.indexOf('body:is(.hud-hidden,.cinema-view) #photoCredit{') < css.indexOf('\nbody.hud-hidden #photoCredit{bottom:'));
});

// The build script in a folder of its own. It never writes into the repository
// here: the stage atlas gets another folder.
const builder = t => {
  const raw = mkdtempSync(join(tmpdir(), 'galaxy-raw-')), out = join(raw, 'out');
  t.after(() => rmSync(raw, { recursive: true, force: true }));
  mkdirSync(join(raw, 'cutouts')); mkdirSync(out);
  const script = fileURLToPath(new URL('build-galaxy-photos.mjs', import.meta.url)), log = join(raw, 'requests.jsonl');
  const choose = rows => writeFileSync(join(raw, 'selection.json'), JSON.stringify({ counts: {}, tables: today, rows }));
  const run = (stage, { given, swap, args = [] } = {}) => {
    const mock = given || swap ? ['--import', 'data:text/javascript,' + encodeURIComponent('await (' + (swap ? swapped : answers) + ')()')] : [];
    return spawnSync(process.execPath, [...mock, script, stage, raw, ...stage === 'atlas' ? [out] : [], ...args], { encoding: 'utf8', windowsHide: true, env: { ...process.env, ANSWERS: JSON.stringify(given ?? swap ?? null) } });
  };
  const entries = () => readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  const files = () => ['galaxy-photos.webp', 'galaxy-photos.bin', 'galaxy-photo-sources.csv'].filter(name => existsSync(join(out, name)));
  return { raw, out, log, choose, run, entries, files };
};
const sha = b => createHash('sha256').update(b).digest('hex');
const today = Object.fromEntries(['real-galaxies.bin', '2mrs-shapes.bin', '2mrs-ks.bin'].map(name => [name, sha(file(name))]));
// The catalogue of another day: two records of one table have changed places.
const swapped = async () => {
  const { default: fs } = await import('node:fs'), read = fs.readFileSync, { name, head, size, rows: [a, b] } = JSON.parse(process.env.ANSWERS);
  fs.readFileSync = (path, ...how) => {
    const bytes = read(path, ...how);
    if (!String(path).endsWith(name)) return bytes;
    const other = Buffer.from(bytes), at = row => head + size * row;
    bytes.copy(other, at(a), at(b), at(b) + size);
    bytes.copy(other, at(b), at(a), at(a) + size);
    return other;
  };
};
const WIDE = 96, asks = r => 'https://www.legacysurvey.org/viewer/fits-cutout?ra=' + r.ra.toFixed(5) + '&dec=' + r.dec.toFixed(5) + '&layer=ls-dr11&pixscale=' + (6.4 * r.a / WIDE).toFixed(3) + '&bands=grz&size=' + WIDE;

test('a tile and the atlas take only an answer that belongs to the row, the address and the file of today', async t => {
  const { raw, out, log, choose, run, entries, files } = builder(t);
  const rows = [1, 2, 3].map(row => ({ row, name: 'Row ' + row, ra: 10 + row, dec: 5, a: 30, q: 200, pa: 0, type: 3, tile: 64 }));
  // The working copy of a cutout: inverse hyperbolic sines in 16 bits.
  const cutout = (row, wide, gap = 0) => {
    const data = new Int16Array(3 * WIDE * WIDE);
    for (let b = 0; b < 3; b++) for (let j = b === 1 ? gap : 0; j < WIDE; j++) for (let i = 0; i < WIDE; i++) {
      const r = Math.hypot(i - 47.5, j - 47.5), grain = ((i * 7919 + j * 104729 + b * 31) % 101 - 50.5) * 1e-5;
      data[(b * WIDE + j) * WIDE + i] = Math.round(Math.asinh((.2 * (b + 1) * Math.exp(-r / wide) + grain) / .002) / .0008);
    }
    const packed = deflateRawSync(Buffer.from(data.buffer));
    writeFileSync(join(raw, 'cutouts', row + '.bin'), packed);
    return { copy: sha(packed), dark: [0, gap * WIDE, 0] };
  };
  const line = (r, answer, more) => JSON.stringify({ row: r.row, url: asks(r), time: '2026-12-22', status: 200, sha256: sha(answer), version: 'DR11', size: WIDE, ...more }) + '\n';
  const add = (...a) => appendFileSync(log, line(...a));
  const pixels = () => rows.slice(0, 2).map(({ row }) => sha(readFileSync(join(raw, 'tiles', row + '.rgb'))));
  const table = () => JSON.parse(readFileSync(join(raw, 'tiles.json')));
  const good = stage => { const done = run(stage); assert.equal(done.status, 0, done.stderr); return done.stdout; };
  // Every refusal comes before the first of the three files.
  const refused = (stage, why) => {
    for (const name of files()) rmSync(join(out, name));
    const done = run(stage);
    assert.notEqual(done.status, 0, stage + ' went on: ' + why); assert.match(done.stderr, why); assert.deepEqual(files(), []);
  };
  choose(rows);
  writeFileSync(log, '');
  add(rows[0], 'first', cutout(1, 5)); add(rows[1], 'other', cutout(2, 5)); add(rows[2], 'gap', cutout(3, 5, 2));
  assert.match(good('tiles'), /3 tiles, 3 new/);
  const first = pixels(), whole = entries();
  assert.equal(table()[2].empty, 2 / WIDE);
  assert.match(good('tiles'), /3 tiles, 0 new/);
  good('atlas');
  assert.equal(files().length, 3);
  const sources = readFileSync(join(out, 'galaxy-photo-sources.csv'), 'utf8').trim().split('\n').slice(3);
  assert.deepEqual(sources, [rows[0], rows[1]].map((r, i) => [r.row, r.ra.toFixed(5), '5.00000', '2.000', WIDE, 'DR11', '2026-12-22', sha(['first', 'other'][i])].join()));

  // The same size, another image: no atlas before its tile, then a new tile for this row alone.
  add(rows[0], 'second', { ...cutout(1, 9), time: '2027-01-02T03:04:05.678Z' });
  refused('atlas', /Row 1 has a tile from another cutout/);
  assert.match(good('tiles'), /3 tiles, 1 new/);
  const second = pixels();
  assert.notEqual(second[0], first[0]); assert.equal(second[1], first[1]);

  // Another cutout beside a finished tile: neither stage goes on.
  const wide = cutout(1, 9), later = readFileSync(log, 'utf8');
  cutout(1, 7);
  refused('tiles', /Row 1 has another cutout than its log entry/);
  refused('atlas', /Row 1 has no valid log entry/);
  // The same without a file.
  rmSync(join(raw, 'cutouts', '1.bin'));
  refused('tiles', /Row 1 has another cutout/);
  refused('atlas', /Row 1 has no valid log entry/);
  assert.equal(cutout(1, 9).copy, wide.copy);
  // A finished tile whose log entry is gone.
  writeFileSync(log, whole.slice(1).map(e => JSON.stringify(e) + '\n').join(''));
  refused('atlas', /Row 1 has no valid log entry/);
  // An entry that never named its copy is no proof either.
  appendFileSync(log, line(rows[0], 'second', {}));
  refused('atlas', /Row 1 has no valid log entry/);
  writeFileSync(log, later);
  // Another tile on the disk than the one in the list.
  const kept = readFileSync(join(raw, 'tiles', '2.rgb'));
  writeFileSync(join(raw, 'tiles', '2.rgb'), kept.map(v => v ^ 1));
  refused('atlas', /Row 2 has a tile from another cutout/);
  assert.match(good('tiles'), /3 tiles, 1 new/);
  assert.deepEqual(pixels(), second);

  // The share without light comes from the log entry, whatever the list of tiles says.
  const listed = table(), tell = change => writeFileSync(join(raw, 'tiles.json'), JSON.stringify(listed.map(change)));
  tell(q => ({ ...q, empty: q.empty ? .001 : .5, blank: !q.blank }));
  assert.match(good('atlas'), /lost: \{ 'gap in the survey': 1 \}/);
  assert.match(good('tiles'), /3 tiles, 0 new/);
  assert.deepEqual(table(), listed);
  // A list without the tile of a complete picture.
  tell(q => ({ ...q, size: undefined }));
  refused('atlas', /Row 1 has a tile from another cutout or none/);
  assert.match(good('tiles'), /3 tiles, 2 new/);
  assert.deepEqual(pixels(), second);

  // A changed catalogue: another shape makes the tile again. Another place at
  // the same size makes the old picture worthless for this row.
  choose([{ ...rows[0], pa: 60 }, rows[1], rows[2]]);
  refused('atlas', /Row 1 has a tile from another cutout/);
  assert.match(good('tiles'), /3 tiles, 1 new/);
  choose([{ ...rows[0], pa: 60 }, { ...rows[1], ra: 200 }, rows[2]]);
  refused('atlas', /Row 2 has no valid log entry/);
  assert.match(good('tiles'), /2 tiles, 0 new, 1 places open/);
  assert.deepEqual(table().map(q => q.row), [1, 3]);
  // Without a tile and without an answer the place is open until the survey has no brick there.
  refused('atlas', /1 of 3 chosen galaxies have neither a picture nor a recorded place without images: row 2\./);
  const lists = ['199', '200'].map(ra => ({ url: 'https://portal.nersc.gov/cfs/cosmo/data/legacysurvey/dr11/south/coadd/' + ra + '/', bricks: [] }));
  writeFileSync(join(raw, 'bricks.json'), JSON.stringify(lists.slice(1)));
  refused('atlas', /row 2\./);
  writeFileSync(join(raw, 'bricks.json'), JSON.stringify(lists));
  assert.match(good('tiles'), /2 tiles, 0 new, 0 places open/);
  assert.match(good('atlas'), /'outside the images': 1/);
  const last = readFileSync(join(out, 'galaxy-photo-sources.csv'), 'utf8').trim().split('\n').slice(3);
  assert.deepEqual(last, [[1, '11.00000', '5.00000', '2.000', WIDE, 'DR11', '2027-01-02T03:04:05.678Z', sha('second')].join()]);

  // The proof shows the picture of this folder and not that of the repository.
  const shown = join(raw, 'proof.jpg'), proof = () => run('proof', { args: [shown, '--labels=0', '--cell=64', '--across=1'] });
  assert.equal(proof().status, 0);
  const said = JSON.parse(readFileSync(join(raw, 'atlas.json'))), [tile] = said.use, own = join(out, 'galaxy-photos.webp');
  assert.deepEqual([said.use.length, tile.row, tile.size, said.picture], [1, 1, 64, { file: own, sha256: sha(readFileSync(own)) }]);
  const red = async (from, left, top) => {
    const { data, info } = await sharp(from).extract({ left, top, width: 64, height: 64 }).raw().toBuffer({ resolveWithObject: true });
    return Array.from({ length: 4096 }, (_, i) => data[i * info.channels]);
  };
  // The atlas holds square roots of light, the proof has the curve of a screen.
  const screen = v => { const x = (v / 255) ** 2; return 255 * (x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055); };
  const seen = await red(shown, 0, 0), off = list => list.reduce((sum, v, i) => sum + Math.abs(screen(v) - seen[i]), 0) / 4096;
  const apart = [off(await red(own, 32 * tile.x, 32 * tile.y)), off(await red(picture, 32 * tile.x, 32 * tile.y))];
  assert.ok(apart[0] < 4 && apart[1] > 4 * apart[0], apart.join(' and '));
  // Another picture under this name, none, or an older list without its address.
  rmSync(shown);
  const words = /The picture that atlas\.json describes is missing or another one\. Run the stage atlas again/;
  writeFileSync(own, picture); assert.match(proof().stderr, words);
  rmSync(own); assert.match(proof().stderr, words);
  writeFileSync(join(raw, 'atlas.json'), JSON.stringify({ ...said, picture: undefined })); assert.match(proof().stderr, words);
  assert.ok(!existsSync(shown));
});

test('a selection from another catalogue is refused by every later stage, before a request or a file', t => {
  const { raw, choose, run, entries, files } = builder(t), list = readdirSync(raw).sort();
  choose([sky(1)]);
  const saved = readFileSync(join(raw, 'selection.json'));
  const stages = ['bricks', 'fetch', 'tiles', 'atlas', 'sheet'], others = () => readdirSync(raw).filter(name => !list.includes(name) && name !== 'tiles').sort();
  for (const swap of [{ name: 'real-galaxies.bin', head: 16, size: 8, rows: [72518, 72728] }, { name: '2mrs-shapes.bin', head: 16, size: 4, rows: [5, 6000] }, { name: '2mrs-ks.bin', head: 16, size: 3, rows: [5, 6000] }]) {
    for (const stage of swap.size === 8 ? stages : ['tiles']) {
      const done = run(stage, { swap, args: stage === 'sheet' ? [join(raw, 'sheet.jpg')] : [] });
      assert.notEqual(done.status, 0);
      assert.ok(done.stderr.includes('The selection belongs to another ' + swap.name + '. Run the stage select again'), stage + ' ' + done.stderr);
    }
  }
  // A selection from before December 2026 names no tables at all.
  writeFileSync(join(raw, 'selection.json'), JSON.stringify({ ...JSON.parse(saved), tables: undefined }));
  for (const stage of stages) assert.match(run(stage).stderr, /The selection belongs to another real-galaxies\.bin/);
  assert.deepEqual(others(), ['selection.json']); assert.deepEqual(files(), []);
  // The stage select writes the same three names and checksums.
  assert.match(text('scripts/build-galaxy-photos.mjs'), /save\('selection\.json', \{ counts, tables: tables\(\), rows: take \}\)/);
  // The unchanged catalogue goes on.
  writeFileSync(join(raw, 'selection.json'), saved);
  assert.equal(run('fetch', { given: { ok: [1] } }).status, 0);
  assert.equal(entries().length, 1);
});

// The survey answers with a blank picture outside its images. Its general error
// 500 has also come for a place inside them. ANSWERS names the rows that get a
// full picture, a blank one, one with four lit pixels in each band, or a status,
// and the bricks below each degree of right ascension.
const answers = () => {
  const { ok = [], blank = [], almost = [], limit = [], bricks = {} } = JSON.parse(process.env.ANSWERS), now = globalThis.setTimeout;
  let open = 0;
  globalThis.setTimeout = (f, ms) => { console.log('waited', ms); return now(f, 0); };
  globalThis.fetch = async url => {
    if (open++) throw Error('Two requests at once');
    await new Promise(resolve => now(resolve, 1));
    open--;
    const folder = url.match(/^https:\/\/portal\.nersc\.gov\/cfs\/cosmo\/data\/legacysurvey\/dr11\/((north|south)\/coadd\/\d{3})\/$/)?.[1];
    if (folder) {
      const list = bricks[folder];
      if (!list) return new Response('Not Found', { status: list === 0 ? 500 : 404 });
      return new Response('<h1>Index of /' + folder + '</h1><a href="/up/"> Parent</a>' + list.map(name => '<li><a href="' + name + '/"> ' + name + '/</a></li>').join('\n'));
    }
    const row = Math.round((Number(new URL(url).searchParams.get('dec')) - 5) * 100), size = 96;
    if (limit.includes(row)) return new Response('Slow down', { status: 429 });
    if (![ok, blank, almost].some(l => l.includes(row))) return new Response('Server Error (500)', { status: 500 });
    const card = (key, value) => (key.padEnd(8) + '= ' + value).padEnd(80);
    const header = card('BITPIX', -32) + card('NAXIS1', size) + card('NAXIS2', size) + card('NAXIS3', 3) + card('CD1_1', -1) + card('CD2_2', 1) + card('VERSION', "'DR11'") + 'END'.padEnd(80);
    const body = Buffer.alloc(2880 + 12 * size * size);
    body.write(header.padEnd(2880), 'latin1');
    for (let i = 0; i < 3 * size * size; i++) if (ok.includes(row) || almost.includes(row) && i % (size * size) < 4) body.writeFloatBE(row + i / 1e6, 2880 + 4 * i);
    return new Response(body);
  };
};
const sky = (row, ra = 10) => ({ row, name: 'Row ' + row, ra, lat: 40, dec: 5 + row / 100, a: 30, q: 200, pa: 0, type: 3, tile: 64 });

test('every request leaves one entry with address, time, checksums and whole pixel counts, and no neighbour decides for a galaxy', t => {
  const { raw, choose, run, entries, log } = builder(t), list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], n = WIDE * WIDE;
  choose(list.map(row => sky(row)));
  // Rows 7 to 9 are blank. Row 10 beside them is asked for all the same.
  const first = run('fetch', { given: { ok: [3, 5, 6, 10], blank: [7, 8], almost: [9] } });
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /Finished 10 of 10 requests, \d+ bytes, 7 pictures/);
  assert.deepEqual(entries().map(e => [e.row, e.status, e.dark]), [[1, 500], [2, 500], [3, 200, [0, 0, 0]], [4, 500], [5, 200, [0, 0, 0]], [6, 200, [0, 0, 0]],
    [7, 200, [n, n, n]], [8, 200, [n, n, n]], [9, 200, [n - 4, n - 4, n - 4]], [10, 200, [0, 0, 0]]].map(e => [e[0], e[1], e[2]]));
  for (const e of entries()) {
    assert.equal(e.url, asks(sky(e.row)));
    assert.ok(Math.abs(Date.now() - Date.parse(e.time)) < 3e5 && /T.*Z$/.test(e.time));
    if (e.status === 200) { assert.equal(e.copy, sha(readFileSync(join(raw, 'cutouts', e.row + '.bin')))); assert.match(e.sha256, /^[0-9a-f]{64}$/); }
    else assert.ok(!e.copy && !existsSync(join(raw, 'cutouts', e.row + '.bin')));
  }
  // One request at a time, a pause of a second between two, five after an error.
  assert.deepEqual(first.stdout.match(/(?<=waited )\d+/g).map(Number), [5000, 5000, 1000, 5000, 1000, 1000, 1000, 1000, 1000]);
  assert.match(run('fetch', { given: {}, args: ['--pause=5', '--limit=2'] }).stdout, /waited 5000\n/);
  writeFileSync(log, entries().slice(0, 10).map(e => JSON.stringify(e) + '\n').join(''));
  // Only a picture without a single lit pixel lies outside the images.
  assert.equal(run('tiles').status, 0);
  const list1 = JSON.parse(readFileSync(join(raw, 'tiles.json')));
  assert.deepEqual(list1.filter(q => q.blank).map(q => q.row), [7, 8]);
  assert.deepEqual(list1.filter(q => q.empty >= .02).map(q => q.row), [7, 8, 9]);

  // The next run asks again for the errors only.
  const second = run('fetch', { given: { ok: [2, 4] } });
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual(entries().slice(10).map(e => [e.row, e.status]), [[1, 500], [2, 200], [4, 200]]);
  // A damaged copy, a lost one and an old address of the same size bring the question back.
  writeFileSync(join(raw, 'cutouts', '3.bin'), 'other'); rmSync(join(raw, 'cutouts', '5.bin'));
  choose([...list.filter(row => row !== 1 && row !== 6).map(row => sky(row)), sky(6, 11)]);
  const third = run('fetch', { given: { ok: list } });
  assert.deepEqual(entries().slice(13).map(e => e.row), [6, 3, 5], third.stderr);
  assert.match(run('fetch', { given: {} }).stdout, /Finished 0 of 0 requests/);
});

test('a place without a brick of the survey is never asked for and counts as outside the images', t => {
  const { raw, choose, run, entries, files } = builder(t);
  // Row 1 lies in the brick around 10.0, row 2 has no brick, row 3 lies across
  // 0 hours from its brick, row 4 beside the last brick of its degree, and row 5
  // in the north, where the southern folder would have been the wrong one.
  choose([sky(1), sky(2, 200), sky(3, .05), sky(4, 30.5), { ...sky(5, 120), dec: 40 }]);
  const bricks = { 'south/coadd/010': ['0100p050', '0102p050'], 'south/coadd/359': ['3599p050'], 'south/coadd/000': ['0001p075'], 'south/coadd/030': ['0302p050', '0305p052', '0305m050'],
    'south/coadd/119': ['1199p400'], 'south/coadd/120': ['1200p400'], 'north/coadd/120': ['1200p402'] };
  const first = run('bricks', { given: { bricks: { ...bricks, 'south/coadd/030': 0 } } });
  assert.equal(first.status, 0, first.stderr);
  // An error is no list. The next run asks for that folder alone.
  assert.match(first.stdout, /Finished 9 of 9 requests, \d+ bytes, 8 folders known/);
  const second = run('bricks', { given: { bricks } });
  assert.match(second.stdout, /Finished 1 of 1 requests, \d+ bytes, 9 folders known/);
  const known = JSON.parse(readFileSync(join(raw, 'bricks.json')));
  assert.deepEqual(known.find(l => l.url.endsWith('/010/')).bricks, bricks['south/coadd/010']);
  for (const l of known) assert.ok(/T.*Z$/.test(l.time) && /^[0-9a-f]{64}$/.test(l.sha256) && l.status === (l.bricks.length ? 200 : 404));
  const fetched = run('fetch', { given: { ok: [1, 2, 4, 5] } });
  assert.equal(fetched.status, 0, fetched.stderr);
  assert.match(fetched.stdout, /1 pictures, 3 places without images not asked for, 1 places open\nRepeat the stages bricks and fetch/);
  assert.deepEqual(entries().map(e => [e.row, e.status]), [[1, 200], [3, 500]]);
  // An error alone stays an open question, and no atlas is built over it.
  assert.match(run('tiles').stdout, /1 tiles, 1 new, 1 places open/);
  const early = run('atlas');
  assert.notEqual(early.status, 0);
  assert.match(early.stderr, /1 of 5 chosen galaxies have neither a picture nor a recorded place without images: row 3\. Repeat the stages bricks and fetch/);
  assert.deepEqual(files(), []);
  assert.match(run('fetch', { given: { ok: [3] } }).stdout, /Finished 1 of 1 requests, \d+ bytes, 1 pictures, 3 places without images not asked for, 0 places open\n$/);
  assert.match(run('tiles').stdout, /2 tiles, 1 new, 0 places open/);
  const done = run('atlas');
  assert.match(done.stdout, /'outside the images': 3[,\s]/, done.stderr);
  assert.equal(files().length, 3);
});

test('a wide brick near a pole is found in the middle of its folders, also across 0 hours', t => {
  const { raw, choose, run } = builder(t);
  // Half a brick measures .72 degrees at 80 degrees and 1.43 at 85 degrees.
  // Row 5 lies below the middle of its brick, which is wider than one in the middle
  // of row 5 would be. Row 6 lies above the middle of a brick that is too narrow for it.
  choose([{ ...sky(1, 258.5), dec: 80 }, { ...sky(2, .5), dec: 80 }, { ...sky(3, 359.9), dec: -85 }, { ...sky(4, 100.5), dec: 80 },
    { ...sky(5, 358.82), dec: 83.88 }, { ...sky(6, 3.72), dec: 88.1 }]);
  const bricks = { 'north/coadd/258': ['2585p800'], 'north/coadd/000': ['0000p840', '0000p880', '0004p800'], 'south/coadd/001': ['0012m850'], 'north/coadd/100': ['1005p750'] };
  const listed = run('bricks', { given: { bricks } });
  assert.equal(listed.status, 0, listed.stderr);
  const known = JSON.parse(readFileSync(join(raw, 'bricks.json')));
  const degrees = { north: [0, 1, 2, 3, 4, 5, 6, 7, 99, 100, 101, 257, 258, 259, 357, 358, 359], south: [0, 1, 358, 359] };
  assert.deepEqual(known.map(l => l.url.match(/dr11\/(.*)\/$/)[1]),
    Object.entries(degrees).flatMap(([side, list]) => list.map(d => side + '/coadd/' + String(d).padStart(3, '0'))));
  // The server above knows a place by its declination: 7500 is 80 degrees.
  assert.match(run('fetch', { given: { ok: [7500, -9000, 7888] } }).stdout, /4 pictures, 2 places without images not asked for, 0 places open\n$/);
});

test('a download stops at its budget, at a rate limit and after twenty errors in a row', t => {
  const { out, choose, run, entries, log } = builder(t), list = Array.from({ length: 30 }, (_, i) => i + 1);
  choose(list.map(row => sky(row)));
  const budget = run('fetch', { given: { ok: list }, args: ['--mb=.4'] });
  assert.equal(budget.status, 2);
  assert.match(budget.stdout, /Stopped: the next answer would pass 0\.4 MB/);
  assert.equal(entries().length, 3);
  // Whoever goes on after the stop gets no atlas from three of thirty galaxies,
  // and the one from before stays as it was.
  assert.match(budget.stdout, /3 pictures, 0 places without images not asked for, 27 places open/);
  const shipped = ['galaxy-photos.webp', 'galaxy-photos.bin', 'galaxy-photo-sources.csv'];
  for (const name of shipped) writeFileSync(join(out, name), 'shipped ' + name);
  assert.match(run('tiles').stdout, /3 tiles, 3 new, 27 places open/);
  const partial = run('atlas');
  assert.notEqual(partial.status, 0);
  assert.match(partial.stderr, /27 of 30 chosen galaxies have neither a picture nor a recorded place without images: row 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 and more\./);
  for (const name of shipped) assert.equal(readFileSync(join(out, name), 'utf8'), 'shipped ' + name);
  const limit = run('fetch', { given: { ok: list, limit: [6] } });
  assert.equal(limit.status, 2);
  assert.match(limit.stdout, /Stopped: status 429/);
  assert.deepEqual(entries().slice(3).map(e => e.row), [4, 5, 6]);
  // Eighteen errors, a picture, and twenty more errors.
  rmSync(log);
  assert.equal(run('fetch', { given: { ok: [19] }, args: ['--limit=20'] }).status, 0);
  assert.equal(entries().length, 20);
  const many = run('fetch', { given: {} });
  assert.equal(many.status, 2);
  assert.match(many.stdout, /Stopped: 20 errors in a row, the last one status 500/);
  // The rows that were never asked for come first.
  assert.deepEqual(entries().slice(20).map(e => e.row), [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('the script reads the catalogue under its published name, and says so when it is missing', t => {
  const { raw, run } = builder(t), script = text('scripts/build-galaxy-photos.mjs'), url = script.match(/TABLE = '([^']+)'/)[1], name = basename(url);
  assert.ok(text('GALAXY-PHOTOS.md').includes('`' + name + '`'));
  const missing = run('select');
  assert.notEqual(missing.status, 0);
  assert.ok(missing.stderr.includes('Save ' + url + ' in '));
  // An empty table is read and then refused for its number of rows.
  for (const file of [name, 'twomassrsc.tdat.gz']) {
    writeFileSync(join(raw, file), gzipSync('<DATA>\n<END>'));
    const read = run('select');
    assert.notEqual(read.status, 0);
    assert.doesNotMatch(read.stderr, /ENOENT|Save https/);
    rmSync(join(raw, file));
  }
});

test('a picture that cannot be decoded is never announced as a photograph', async t => {
  let broken = true, decoded = 0;
  decoder(t, () => { decoded++; if (broken) throw Error('Broken picture'); return image(table.readUInt16LE(12), table.readUInt16LE(14)); });
  const { layer, card, run, uniforms, photos } = survey(t);
  await layer.ensure();
  await run(1, 30);
  assert.deepEqual([layer.photographs, layer.developing, layer.photoGain, card.copies.length], [false, false, 0, 0]);
  // The texture and its table are released, and nothing is asked for again without a retry.
  assert.deepEqual([layer.tables.photos, layer.status.photos], [null, 0]);
  assert.deepEqual([uniforms().uPhotos.value, decoded, photos().length], [null, 1, 2]);
  broken = false;
  await layer.ensure(true);
  await run(1, 30);
  assert.deepEqual([layer.photographs, decoded, photos().length], [true, 2, 4]);
});
