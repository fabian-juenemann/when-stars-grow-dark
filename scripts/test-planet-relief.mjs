// The measured heights of Mars and the Moon with their long shadows, the second map of Jupiter and the plain ground of
// seven moons. No graphics card and no network. scripts/relief-cpu.mjs stands in for the shaders.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as T from 'three';
import { CASSINI_MEAN, JUPITER_GRADES, makeJupiterViews } from '../src/jupiter-views.js';
import { createRelief, makeReliefs, reliefUniforms, sunLatitude, RELIEF_GLSL, RELIEF_MOON_GLSL, RELIEF_PLANET_GLSL } from '../src/planet-relief.js';
import { solarEvidence } from '../src/evidence-class.js';
import { bindJupiterView, JUPITER_VIEWS } from '../src/planet-views.js';
import { HEIGHT, RELIEF, ROWS, SUN_DISC, WIDTH } from '../src/relief-format.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { decodeHeights, dot, makeRelief, norm, place, sampler, toUV } from './relief-cpu.mjs';

const root = new URL('../', import.meta.url), RAD = Math.PI / 180;
const text = path => readFile(new URL(path, root), 'utf8');
const planet = name => readFile(new URL('assets/planets/' + name, root));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const settle = async () => { for (let i = 0; i < 12; i++) await null; };
let sharp, jupiter, relief, moons;
try { ({ default: sharp } = await import('sharp')); }
catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }
const pictures = { skip: !sharp && 'sharp is not installed' }, heights = {};
if (sharp) {
  // These scripts stop the process without sharp.
  [jupiter, relief, moons] = await Promise.all(['pack-jupiter-map', 'pack-relief', 'pack-moon-coverage'].map(name => import(`./${name}.mjs`)));
  for (const body of Object.keys(RELIEF)) heights[body] = decodeHeights(await relief.levelsOf(await planet(RELIEF[body].file)), body);
}

test('Every new map has its recorded hash, size, format and credit', pictures, async () => {
  // The site ships the list of licences itself, so one entry there is enough.
  const [imagery, licences] = await Promise.all(['PLANET-IMAGERY.md', 'THIRD_PARTY_LICENSES.md'].map(text));
  const known = (name, bytes) => {
    assert.ok(imagery.includes(sha256(bytes)), name + ' has no recorded hash');
    assert.ok(imagery.includes(bytes.length.toLocaleString('en-GB')), name + ' has no recorded size');
    assert.ok(licences.includes(name.replace('moons/', '')), name + ' has no credit');
  };
  for (const name of Object.keys(jupiter.FILES)) { const bytes = await planet(name); await jupiter.inspect(name, bytes); known(name, bytes); }
  for (const [body, { file }] of Object.entries(RELIEF)) { const bytes = await planet(file); await relief.inspect(body, bytes); known(file, bytes); }
  for (const [key, spec] of Object.entries(moons.COVERAGE)) {
    const bytes = await planet(`moons/${key}.webp`);
    assert.equal(sha256(bytes), spec.sha256, key);
    known(`moons/${key}.webp`, bytes);
  }
  const spoiled = Buffer.from(await planet(RELIEF.moon.file));
  spoiled[spoiled.length >> 1] ^= 1;
  await assert.rejects(async () => relief.inspect('moon', spoiled));
});

test('The Great Red Spot is where both views expect it, and nowhere mirrored', pictures, async () => {
  const { data, info } = await sharp(await planet('jupiter-cassini-2k.webp')).raw().toBuffer({ resolveWithObject: true });
  // Red minus blue in a box of about 8 by 4 degrees.
  const red = (u, lat) => {
    let sum = 0, n = 0;
    for (let y = -10; y <= 10; y++) for (let x = -22; x <= 22; x++) {
      const k = (Math.round((.5 - lat / 180) * info.height + y) * info.width + (Math.round(u * info.width + x) + info.width) % info.width) * 3;
      sum += data[k] - data[k + 2]; n++;
    }
    return sum / n;
  };
  const { u, latitude } = jupiter.SPOT, here = red(u, latitude);
  assert.equal(u, JUPITER_GRADES.cassini.spotU);
  const others = Array.from({ length: 16 }, (_, i) => i / 16).filter(v => Math.abs(v - u) > .05).map(v => red(v, latitude));
  assert.ok(here > Math.max(...others) + 5, `${here.toFixed(1)} against ${Math.max(...others).toFixed(1)}`);
  assert.ok(here > red(1 - u, latitude) + 5 && here > red(u, -latitude) + 5);
  // The storm keeps its place on the globe while the view changes.
  const turn = ({ start, spotU }) => ((start - spotU) % 1 + 1) % 1;
  assert.ok(Math.abs(turn(JUPITER_GRADES.hubble) - turn(JUPITER_GRADES.cassini)) < 1e-9);
});

// Planetocentric, longitude to the east, from planetarynames.wr.usgs.gov. Mars above the areoid, the Moon above 1,737.4 km.
test('Known mountains and craters stand at their published places', pictures, () => {
  const near = (body, east, north, low, high) => {
    const h = sampler(heights[body])((east / 360 + 1.5) % 1, .5 + north / 180);
    assert.ok(h > low && h < high, `${body} ${east} ${north}: ${h.toFixed(0)} m`);
  };
  near('mars', -133.8, 18.65, 19000, 21300); // Olympus Mons
  near('mars', 133.8, 18.65, -5000, 3000); // its mirror place
  near('mars', 70.5, -42.4, -8300, -5500); // Hellas
  near('mars', 137.4, -5.4, -4700, -2500); // the floor of Gale, west of the mound
  near('moon', -11.22, -43.3, -2800, -700); // Tycho
  near('moon', -20.08, 9.62, -4000, -2800); // Copernicus
  const best = heights.mars.reduce((top, h, i) => h > heights.mars[top] ? i : top, 0);
  assert.ok(Math.abs((best % WIDTH + .5) / WIDTH * 360 - 180 + 133.8) < 1.5 && Math.abs(90 - (Math.floor(best / WIDTH) + .5) / HEIGHT * 180 - 18.65) < 1.5);
});

test('A wall in the east hides the sunrise and not the sunset', () => {
  const field = new Float32Array(WIDTH * HEIGHT), x0 = WIDTH / 2 + 6;
  for (let y = 0; y < HEIGHT; y++) field.fill(3000, y * WIDTH + x0, y * WIDTH + x0 + 8);
  const r = makeRelief(field, 1737.4, 0), wall = r.read(.5, .5), plain = r.read(.2, .5);
  const gap = 6.5 / WIDTH * 2 * Math.PI, far = 1740.4, expected = Math.atan((far * Math.cos(gap) - 1737.4) / (far * Math.sin(gap)));
  // The growing steps miss up to 0.9 degrees on real ground.
  assert.ok(Math.abs(wall[2] - expected) < .9 * RAD && wall[2] > expected * .7, `${wall[2] / RAD} against ${expected / RAD}`);
  assert.ok(wall[3] < 0 && plain[2] < 0 && plain[2] > -.002);
  const up = place(0, 0), light = east => r.light(toUV(up), up, norm(place(east, 0)), SUN_DISC.moon).sun;
  assert.ok(light(88) < .05 && light(-88) > .95);
});

test('The baked horizon agrees with a dense march to the Sun', pictures, () => {
  let seed = 11;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [body, latitude, floor] of [['moon', -6.38, .97], ['mars', -9, .985]]) {
    const r = makeRelief(heights[body], RELIEF[body].radius, latitude * RAD), L = norm(place(0, latitude));
    let same = 0, n = 0, dark = 0;
    while (n < 1200) {
      const lat = Math.asin(2 * random() - 1) / RAD, up = place((random() - .5) * 360, lat), climb = Math.asin(dot(up, L)) / RAD;
      if (Math.abs(lat) > 60 || climb < -4 || climb > 14) continue;
      const s = r.light(toUV(up), up, L, SUN_DISC[body]), hidden = r.hidden(up, L);
      n++; dark += hidden; same += (s.climb < s.edge) === hidden;
    }
    assert.ok(same / n > floor, `${body} ${same / n}`);
    assert.ok(dark / n > .1 && dark / n < .6, `${body} ${dark / n}`);
  }
});

test('The ground that no camera has seen is one tone, and the pictures beside it are untouched', pictures, async () => {
  const imagery = await text('PLANET-IMAGERY.md');
  for (const key of Object.keys(moons.COVERAGE)) {
    const { data, info: { width: W, height: H, channels: C } } = await sharp(await planet(`moons/${key}.webp`)).raw().toBuffer({ resolveWithObject: true });
    const low = [255, 255, 255], high = [0, 0, 0];
    let area = 0, seen = 0;
    for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
      const v = (y + .5) / H, edge = moons.edgeRow(key, (x + .5) / W), weight = Math.sin(v * Math.PI);
      area += weight;
      if (v >= edge) seen += weight;
      if (v < edge - .02) for (let c = 0; c < 3; c++) { const s = data[(y * W + x) * C + c]; low[c] = Math.min(low[c], s); high[c] = Math.max(high[c], s); }
    }
    assert.ok(high.every((h, c) => h - low[c] <= 4), `${key} ${low} to ${high}`);
    // The table in the notes tells the same tone and the same share.
    const row = imagery.match(new RegExp('\\| `' + key + '\\.webp` \\| (\\d+) % \\| (\\d+), (\\d+), (\\d+) \\|')).slice(1).map(Number);
    assert.ok(Math.abs(row[0] - seen / area * 100) <= 1, `${key} ${seen / area}`);
    for (let c = 0; c < 3; c++) assert.ok(row[c + 1] >= low[c] - 1 && row[c + 1] <= high[c] + 1, key);
    assert.match(SOLAR_INFO[key].highlight, /one plain tone/, key + ' says so on its card');
  }
});

// A stand-in for the renderer that counts its draws and can refuse to draw to floats.
function device(...names) {
  const canvas = new EventTarget(), log = [];
  let target = null;
  return { log, domElement: canvas, lost: false, getContext() { return { isContextLost: () => this.lost }; }, autoClear: true, extensions: { has: name => names.includes(name) },
    getRenderTarget: () => target, setRenderTarget(to) { target = to; }, initTexture() {}, initRenderTarget() {},
    render: () => log.push([target.texture.name, target.scissor.w, target.texture.mipmapsAutoUpdate]), compileAsync: async () => {}, lose() { this.lost = true; canvas.dispatchEvent(new Event('webglcontextlost')); } };
}
const FLOAT = 'EXT_color_buffer_float', picture = () => ({ width: WIDTH, height: ROWS, closed: 0, close() { this.closed++; } });

test('Without the file, the right size or the device a body keeps its look', () => {
  assert.equal(createRelief(device(FLOAT), null, 'mars', 0), null);
  assert.equal(createRelief(device(FLOAT), { width: 4, height: 4 }, 'mars', 0), null);
  assert.equal(createRelief(device(), picture(), 'mars', 0), null);
  assert.equal(createRelief(device(FLOAT), picture(), 'pluto', 0), null);
  assert.throws(() => decodeHeights(new Uint8Array(12), 'mars'), RangeError);
  assert.match(RELIEF_GLSL, /uniform float uReliefShare/);
  // At share 0 neither shader reads the texture.
  for (const glsl of [RELIEF_PLANET_GLSL, RELIEF_MOON_GLSL]) assert.ok(glsl.indexOf('if (uReliefShare > 0.)') < glsl.indexOf('reliefLight('));
  // Map coordinates come from the position on the globe: those of the mesh bend at the poles, those of a pixel jump at the date line.
  assert.match(RELIEF_GLSL, /textureGrad\(map, uv, reliefStep\(q, dFdx\(q\)\), reliefStep\(q, dFdy\(q\)\)\)/);
  assert.doesNotMatch(RELIEF_PLANET_GLSL + RELIEF_MOON_GLSL, /vUv|vUV/);
  assert.ok(Math.abs(sunLatitude(new T.Vector3(1, 1, 0), new T.Vector3(0, 2, 0)) - Math.PI / 4) < 1e-12);
});

test('The horizons are drawn in thin strips that cover the map once, and the tools are let go', () => {
  for (const small of [false, true]) {
    const renderer = device(FLOAT), image = picture(), made = createRelief(renderer, image, 'moon', 0, { small });
    let steps = 0;
    while (!made.ready) { const before = renderer.log.length; made.step(); steps++; assert.ok(renderer.log.length - before <= 1, 'one draw in a frame'); }
    assert.equal(steps, made.steps);
    const strips = renderer.log.filter(([name]) => name === 'moon relief');
    assert.equal(strips.reduce((sum, [, rows]) => sum + rows, 0), small ? HEIGHT / 2 : HEIGHT);
    assert.equal(image.closed > 0, true);
    assert.deepEqual([renderer.getRenderTarget(), renderer.autoClear], [null, true]);
    // Only the last strip builds the smaller levels. three reads this switch behind every draw into a target.
    assert.deepEqual(strips.map(([, , levels]) => levels), strips.map((_, i) => i === strips.length - 1));
    assert.deepEqual([new T.Texture().mipmapsAutoUpdate, made.texture.generateMipmaps], [true, true]);
    made.dispose();
    made.dispose();
  }
});

test('Heights are drawn into a target that the device can fill', () => {
  for (const [names, format] of [[[FLOAT], T.RedFormat], [['EXT_color_buffer_half_float'], T.RGBAFormat], [[FLOAT, 'EXT_color_buffer_half_float'], T.RedFormat]]) {
    const renderer = device(...names), seen = [], turn = renderer.setRenderTarget;
    renderer.setRenderTarget = to => { if (to) seen.push([to.texture.name, to.texture.format]); turn(to); };
    const made = createRelief(renderer, picture(), 'moon', 0);
    while (!made.ready) made.step();
    assert.deepEqual(seen.find(([name]) => name === 'moon heights'), ['moon heights', format], names.join());
    assert.deepEqual(seen.at(-1), ['moon relief', T.RGBAFormat]);
    made.dispose();
  }
});

test('A draw that fails leaves the renderer as it was', () => {
  const renderer = device(FLOAT), made = createRelief(renderer, picture(), 'moon', 0);
  made.step();
  renderer.render = () => { throw Error('No context'); };
  assert.throws(() => made.step(), /No context/);
  assert.deepEqual([renderer.getRenderTarget(), renderer.autoClear], [null, true]);
  made.dispose();
});

function stage(t, { renderer = device(FLOAT), answer = () => ({ ok: true, blob: async () => 'heights' }) } = {}) {
  const asked = [], images = [], closing = new AbortController(), clock = { now: 0 };
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => { asked.push(url); return answer(signal, asked.length); });
  const before = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async (blob, options) => {
    assert.deepEqual(options, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const image = picture(); images.push(image); return image;
  };
  t.after(() => { globalThis.createImageBitmap = before; });
  const bodies = Object.fromEntries(['mars', 'moon'].map((key, i) => [key, { uniforms: reliefUniforms(), radius: 1, centre: new T.Vector3(i * 1000, 0, 0), latitude: 0 }]));
  const reliefs = makeReliefs({ renderer, root: 'maps/', closing: closing.signal, bodies, now: () => clock.now });
  const frame = (x, free = true) => { clock.now += 16; reliefs.update(new T.Vector3(x, 0, 0), free); };
  return { asked, images, closing, reliefs, bodies, renderer, frame, share: key => bodies[key].uniforms.uReliefShare.value };
}

test('Heights load near a body in free flight, never in the film, and fade in without a jump', async t => {
  const s = stage(t);
  s.frame(2, false);
  s.frame(500);
  assert.deepEqual([s.asked, s.reliefs.used], [[], false], 'the film and a distant visitor ask for nothing');
  // A flight to another planet passes for less than a second at a time.
  for (let i = 0; i < 3; i++) { for (let n = 0; n < 40; n++) s.frame(30); s.frame(500); }
  assert.deepEqual(s.asked, [], 'whoever only flies past asks for nothing');
  for (let n = 0; n < 64; n++) s.frame(30);
  await settle();
  assert.deepEqual(s.asked, ['maps/mars-relief.webp'], 'one request');
  let frames = 0;
  while (!s.reliefs.report()[0].ready && frames < 100) { s.frame(30); frames++; assert.equal(s.share('mars'), 0, 'nothing shows before it is complete'); }
  assert.ok(frames <= 36, `${frames} frames`);
  assert.equal(s.reliefs.shows('mars'), false);
  let last = 0;
  while (s.share('mars') < 1) { s.frame(30); assert.ok(s.share('mars') > last && s.share('mars') - last <= 50 / 1200 + 1e-9); last = s.share('mars'); }
  assert.ok(s.bodies.mars.uniforms.uRelief.value.isTexture);
  assert.deepEqual([s.reliefs.shows('mars'), s.reliefs.shows('moon'), s.share('moon')], [true, false, 0]);
  assert.ok(s.reliefs.bytes > 20e6 && s.reliefs.bytes < 23e6);
  // The film keeps its look even now. Back in free flight the shadows fade in again without another request.
  s.frame(30, false);
  assert.deepEqual([s.share('mars'), s.reliefs.shows('mars'), s.reliefs.used], [0, false, true]);
  s.frame(30);
  assert.ok(s.share('mars') > 0 && s.share('mars') < .05);
  for (let n = 0; n < 100; n++) s.frame(30);
  assert.equal(s.share('mars'), 1);
  assert.equal(s.asked.length, 1);
  assert.equal(s.reliefs.ask('mars'), null, 'nothing to ask for again');
  assert.equal(s.reliefs.ask('venus'), null);
  // Leaving, or a lost graphics context, gives everything back. The next visit starts anew, but never without a context.
  s.renderer.lose();
  assert.deepEqual([s.share('mars'), s.bodies.mars.uniforms.uRelief.value, s.reliefs.bytes, s.reliefs.used], [0, null, 0, false]);
  s.frame(30);
  assert.deepEqual([s.reliefs.ask('mars'), s.reliefs.used, s.asked.length], [null, false, 1]);
  s.renderer.lost = false;
  s.frame(30);
  await settle();
  assert.equal(s.asked.length, 2);
  s.reliefs.dispose();
  assert.equal(s.reliefs.ask('mars'), null);
});

test('Failed heights leave the caption and the globe alone until the next visit asks again', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = stage(t, { answer: (signal, n) => ({ ok: n > 2, blob: async () => 'heights' }) });
  const first = s.reliefs.ask('moon');
  await settle();
  assert.equal(s.asked.length, 1);
  t.mock.timers.tick(2500); // One more try after a short pause.
  await first;
  assert.deepEqual(s.reliefs.report()[1], { key: 'moon', asked: true, failed: true, ready: false, share: 0 });
  for (let i = 0; i < 5; i++) s.frame(1000);
  await settle();
  assert.equal(s.asked.length, 2, 'no request in every frame');
  await s.reliefs.ask('moon');
  assert.deepEqual([s.asked.length, s.reliefs.report()[1].failed], [3, false]);
  s.reliefs.dispose();
  // A graphics card that refuses the program leaves the picture where it was drawn before.
  const refused = stage(t);
  refused.renderer.compileAsync = () => { throw Error('no program'); };
  await refused.reliefs.ask('mars');
  assert.deepEqual([refused.renderer.getRenderTarget(), refused.reliefs.report()[0].failed, refused.reliefs.bytes], [null, true, 0]);
  refused.reliefs.release();
  assert.deepEqual(refused.reliefs.report()[0], { key: 'mars', asked: false, failed: false, ready: false, share: 0 });
});

test('Heights that break off while they are drawn never show, and the next visit starts anew', async t => {
  const s = stage(t), draw = s.renderer.render;
  await s.reliefs.ask('mars');
  for (let i = 0; i < 3; i++) s.frame(30);
  s.renderer.render = () => { throw Error('No context'); };
  assert.doesNotThrow(() => s.frame(30));
  s.renderer.render = draw;
  for (let i = 0; i < 150; i++) s.frame(30);
  assert.deepEqual(s.reliefs.report()[0], { key: 'mars', asked: true, failed: true, ready: false, share: 0 });
  assert.deepEqual([s.reliefs.bytes, s.images[0].closed > 0, s.asked.length], [0, true, 1]);
  await s.reliefs.ask('mars');
  for (let i = 0; i < 150; i++) s.frame(30);
  assert.deepEqual([s.share('mars'), s.asked.length], [1, 2]);
  s.reliefs.dispose();
});

test('Heights that arrive after the visitor has left are let go', async t => {
  let send;
  const s = stage(t, { answer: () => new Promise(resolve => { send = () => resolve({ ok: true, blob: async () => 'heights' }); }) });
  const pending = s.reliefs.ask('mars');
  await settle();
  assert.equal(s.reliefs.used, true);
  s.reliefs.release();
  send();
  await pending;
  await settle();
  assert.deepEqual([s.images[0].closed, s.reliefs.bytes, s.reliefs.used], [1, 0, false]);
  // Whoever leaves, or loses the graphics context, cancels the download. The next visit has one of its own.
  const signals = [], away = stage(t, { answer: signal => { signals.push(signal); return new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason))); } });
  void away.reliefs.ask('mars');
  away.reliefs.release();
  void away.reliefs.ask('mars');
  assert.deepEqual([signals.map(signal => signal.aborted), away.reliefs.report()[0].failed], [[true, false], false]);
  away.closing.abort();
  assert.equal(signals[1].aborted, true);
  away.reliefs.dispose();
  // A device without half float targets asks for nothing.
  const plain = stage(t, { renderer: device() });
  plain.frame(1);
  assert.equal(plain.reliefs.ask('mars'), null);
  assert.deepEqual(plain.asked, []);
});

function globe() {
  const [home, second] = [new T.Texture(), new T.Texture()], calls = [];
  const uniforms = { globe: { value: home }, uGrade: { value: new T.Vector4() }, uBase: { value: new T.Vector3() }, uTint: { value: new T.Vector3() }, uStart: { value: JUPITER_GRADES.hubble.start } };
  const load = (file, width) => { const reply = Promise.withResolvers(); calls.push({ file, width, released: 0, ...reply }); return reply.promise; };
  const arrive = call => call.resolve({ map: second, release: () => call.released++ });
  return { home, second, uniforms, load, calls, arrive };
}

test('The second map of Jupiter loads on request, keeps the latest choice and leaves again', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { home, second, uniforms, load, calls, arrive } = globe(), views = makeJupiterViews({ uniforms, load });
  assert.deepEqual([views.view, calls.length], ['hubble', 0]);
  const first = [views.set('cassini'), views.set('cassini')];
  assert.deepEqual(calls.map(c => [c.file, c.width]), [['jupiter-cassini-4k.webp', 4096]]);
  assert.equal(uniforms.globe.value, home, 'the first view stays until the map is here');
  arrive(calls[0]);
  assert.deepEqual(await Promise.all(first), ['hubble', 'cassini'], 'two presses share one request and the later one counts');
  assert.deepEqual([views.view, uniforms.globe.value, uniforms.uStart.value], ['cassini', second, JUPITER_GRADES.cassini.start]);
  // The contrast grows around the mean colour, which itself keeps its hue.
  const shown = CASSINI_MEAN.map((v, i) => uniforms.uBase.value.toArray()[i] + v * uniforms.uTint.value.toArray()[i]);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(shown[i] / CASSINI_MEAN[i] - shown[0] / CASSINI_MEAN[0]) < 1e-9);
  // A quick return needs no request. After twenty seconds the memory is free.
  await views.set('hubble');
  t.mock.timers.tick(19000);
  assert.equal(await views.set('cassini'), 'cassini');
  t.mock.timers.tick(60000);
  assert.deepEqual([calls.length, calls[0].released], [1, 0]);
  await views.set('hubble');
  t.mock.timers.tick(20000);
  assert.deepEqual([calls[0].released, uniforms.globe.value], [1, home]);
  // An answer that nobody waits for any more changes nothing on screen.
  const late = views.set('cassini');
  await views.set('hubble');
  arrive(calls[1]);
  assert.equal(await late, 'hubble');
  assert.equal(uniforms.globe.value, home);
  t.mock.timers.tick(20000);
  assert.equal(calls[1].released, 1);
  assert.equal(await views.set('unknown'), 'hubble');
});

test('The first map may arrive later, also behind the second one, and a request that nobody needs keeps nothing', async () => {
  const { home, second, uniforms, load, calls, arrive } = globe(), views = makeJupiterViews({ uniforms, load }), hubble = new T.Texture();
  const asked = views.set('cassini');
  arrive(calls[0]);
  assert.equal(await asked, 'cassini');
  views.setHome(hubble);
  assert.equal(uniforms.globe.value, second, 'the view on screen stays');
  await views.set('hubble');
  assert.equal(uniforms.globe.value, hubble, 'not the plain stand-in');
  const later = new T.Texture();
  views.setHome(later);
  assert.equal(uniforms.globe.value, later);
  assert.notEqual(later, home);
  // The scene rests while the map is still on its way. The map goes at once and the next choice asks again.
  views.drop();
  assert.equal(calls[0].released, 1);
  const late = views.set('cassini');
  views.drop();
  assert.equal(views.used, false);
  const fresh = views.set('cassini');
  assert.equal(calls.length, 3);
  arrive(calls[1]);
  assert.equal(await late, 'hubble');
  assert.deepEqual([calls[1].released, views.view, views.used], [1, 'hubble', true]);
  arrive(calls[2]);
  assert.equal(await fresh, 'cassini');
  assert.deepEqual([calls[2].released, uniforms.globe.value], [0, second]);
});

test('Without the second map Hubble stays, the next choice asks again, and a closed scene keeps nothing', async () => {
  const { home, uniforms, load, calls, arrive } = globe(), views = makeJupiterViews({ uniforms, load, small: true });
  const failed = views.set('cassini');
  assert.deepEqual([calls[0].file, calls[0].width], ['jupiter-cassini-2k.webp', 2048]);
  calls[0].reject(Error('offline'));
  assert.equal(await failed, null);
  assert.deepEqual([views.view, uniforms.globe.value], ['hubble', home]);
  const again = views.set('cassini');
  views.dispose();
  arrive(calls[1]);
  assert.equal(await again, 'hubble');
  assert.deepEqual([calls.length, calls[1].released, uniforms.globe.value], [2, 1, home]);
});

test('The buttons of Jupiter tell the source, the class and a failed download', async t => {
  const page = { activeElement: null }, before = globalThis.document;
  globalThis.document = page;
  t.after(() => { globalThis.document = before; });
  const node = (dataset = {}) => {
    const names = new Set(), attrs = {};
    return { dataset, textContent: '', hidden: false, disabled: false, focus() { page.activeElement = this; }, getAttribute: k => attrs[k] ?? null, setAttribute(k, v) { attrs[k] = v; },
      classList: { toggle(name, on) { on ? names.add(name) : names.delete(name); }, contains: name => names.has(name) } };
  };
  const buttons = Object.fromEntries(Object.keys(JUPITER_VIEWS).map(id => [id, node({ jupiter: id })])), label = node(), bar = node();
  let press, online = false;
  Object.assign(bar, { contains: x => Object.values(buttons).includes(x), querySelectorAll: () => Object.values(buttons), querySelector: () => label, addEventListener: (type, run) => { press = run; }, getClientRects: () => [{}] });
  const heard = [], said = [];
  const control = bindJupiterView(bar, { onShow: () => heard.push(control.view), say: words => said.push(words), onView: async id => id === 'cassini' && !online ? null : id });
  const click = async id => { press({ target: { closest: () => buttons[id] } }); const said = label.textContent; await settle(); return said; };
  control.show();
  assert.deepEqual([control.view, label.textContent, label.hidden], ['hubble', '', true]);
  assert.equal(await click('cassini'), 'Loading the map by Cassini and Juno.');
  assert.match(label.textContent, /could not be loaded\. Select it again/);
  assert.equal(control.view, 'hubble');
  online = true;
  await click('cassini');
  assert.deepEqual([control.view, label.hidden, buttons.cassini.getAttribute('aria-pressed'), buttons.hubble.getAttribute('aria-pressed')], ['cassini', true, 'true', 'false']);
  // The evidence line of the card names the view on screen, the words below the buttons only its download.
  assert.equal(heard.at(-1), 'cassini');
  assert.equal(said.length, 3);
  assert.match(solarEvidence('jupiter', 'ready', 'true', 'cassini').text, /Cassini and Juno.*contrast raised 1\.5 times/);
  assert.match(solarEvidence('jupiter', 'ready', 'true', 'hubble').text, /Hubble images of 2019/);
  control.leave();
  await settle();
  assert.deepEqual([bar.hidden, control.view], [true, 'hubble']);
  const html = await text('index.html'), ids = [...html.matchAll(/data-jupiter="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, Object.keys(JUPITER_VIEWS));
  for (const { caption: words } of Object.values(JUPITER_VIEWS)) {
    assert.ok(words.length <= 220, words);
    assert.doesNotMatch(words, /\b(I|me|my|we|us|our)\b|\u2014/i);
  }
});
