// node --test scripts/test-plate-camera.mjs
// No browser, graphics driver, network or generated files required.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Color, Vector3 } from 'three';
import { GALAXY_FIELDS, openGalaxyObservation } from '../src/galaxy-observation.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previousWindow = globalThis.window;
globalThis.window = {};
const { plateCamera, renderPlate } = await import('../src/plate-camera.js');
const { SOLAR_X, SOLAR_Y, SOLAR_Z } = await import('../src/config.js');
const { LOCAL_GROUP_SPECS, DWARFS } = await import('../src/local-group.js');
hooks.deregister();
if (previousWindow === undefined) delete globalThis.window;
else globalThis.window = previousWindow;

const sun = new Vector3(SOLAR_X, SOLAR_Y, SOLAR_Z);
const rad = Math.PI / 180;
const near = (x, y, error, label) => assert.ok(Math.abs(x - y) <= error, label + ' expected ' + y + ', received ' + x);

// Original DSS2 AVM values and the actual crops, independent of the
// application camera. See GALAXY-OBSERVATION.md for the two archive links.
const plates = {
  M31: {
    origin: [10.7522650252, 41.2608707142], north: -1.8960953290477054,
    scale: .000283266682012, height: 13775 * 640 / 828, width: 21299 * 640 / 1280,
    stars: [
      ['M31', 10.684583333333, 41.269166666667, 330, 319],
      ['M32', 10.674166666667, 40.865277777778, 335, 403],
      ['M110', 10.092083333333, 41.685277777778, 422, 226],
      ['NGC 206', 10.140833333333, 40.739444444444, 424, 426]
    ]
  },
  M33: {
    origin: [23.4616820403, 30.6643728988], north: -90.16,
    scale: .000279837517774, width: 5120, height: 5120,
    stars: [
      ['M33', 23.462083333333, 30.660000000000, 320, 323],
      ['NGC 604', 23.638333333333, 30.784722222222, 252, 265]
    ]
  }
};

// Independent gnomonic projection of the direction to the full survey
// photograph. The last two columns above are rounded brightness centres.
function surveyPixel(id, ra, dec) {
  const { origin: [a, b], scale, north } = plates[id];
  const { cos, sin } = Math;
  const u = (ra - a) * rad, v = dec * rad, v0 = b * rad, t = north * rad;
  const den = (sin(v0) * sin(v) + cos(v0) * cos(v) * cos(u)) * rad * scale;
  const e = cos(v) * sin(u) / den;
  const n = (cos(v0) * sin(v) - sin(v0) * cos(v) * cos(u)) / den;
  const dx = -e * cos(t) + n * sin(t) - .5;
  const dy = -e * sin(t) - n * cos(t) + .5;
  if (id === 'M31') return [320 + dx * 1280 / 21299, 320 + dy * 828 / 13775];
  // M33 was turned clockwise after the crop at (333, 331).
  return [640 - ((5204.5 + dy) / 8 - 331), (5227 + dx) / 8 - 333];
}

// Apply the Hipparcos rotation directly to ICRS unit vectors. This avoids
// reusing the longitude conversion and the camera's construction of north.
function sky(ra, dec) {
  const x = Math.cos(ra * rad) * Math.cos(dec * rad);
  const y = Math.sin(ra * rad) * Math.cos(dec * rad);
  const z = Math.sin(dec * rad);
  return new Vector3(
     .0548755604*x + .8734370902*y + .4838350155*z,
    -.8676661490*x - .1980763734*y + .4559837762*z,
     .4941094279*x - .4448296300*y + .7469822445*z
  ).normalize();
}

for (const field of GALAXY_FIELDS) {
  const { id } = field;
  const plate = plates[id];
  test(id + ' has the original angular span and celestial handedness', () => {
    const eye = plateCamera(field);
    assert.deepEqual(eye.position.toArray(), sun.toArray());
    assert.deepEqual([field.width, field.height], [640, 640]);
    const edge = (x, y) => new Vector3(x, y, 0).unproject(eye).sub(sun).normalize();
    const angularSpan = pixels => 2 * Math.atan(pixels * plate.scale * rad / 2) / rad;
    near(edge(0, -1).angleTo(edge(0, 1)) / rad, angularSpan(plate.height), 1e-6, 'vertical field');
    // The resized M31 JPEG rounds its aspect ratio to whole pixels.
    near(edge(-1, 0).angleTo(edge(1, 0)) / rad, angularSpan(plate.width), .0007, 'horizontal field');
    const north = sky(field.raDeg + 180, 90 - field.decDeg).applyQuaternion(eye.quaternion.clone().invert());
    const east = sky(field.raDeg + 90, 0).applyQuaternion(eye.quaternion.clone().invert());
    near(Math.atan2(north.x, north.y) / rad, plate.north + (id === 'M33' ? 90 : 0), .001, 'north angle');
    assert(north.y > .99 && east.x < -.99);
    near(north.x * east.y - north.y * east.x, 1, 1e-8, 'east to the left of north');
    near(north.z, 0, 1e-8, 'north in image plane');
    near(east.z, 0, 1e-8, 'east in image plane');
  });

  test(id + ' agrees with the independent plate projection and the measured landmarks', () => {
    const eye = plateCamera(field);
    const host = LOCAL_GROUP_SPECS.find(g => g.id === id);
    const anchors = [];
    for (const [name, ra, dec, photoX, photoY] of plate.stars) {
      const centre = name === id ? host.centre : DWARFS.find(g => g.id === name)?.centre;
      const p = centre ? centre.clone() : host.centre.clone()
        .addScaledVector(host.basis.x, host.complex.x * host.radius)
        .addScaledVector(host.basis.y, host.complex.y * host.radius);
      assert(p.clone().sub(sun).normalize().distanceTo(sky(ra, dec)) < 1e-7, name + ' survey direction');
      p.project(eye);
      assert(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1, name + ' clipped');
      const x = 320 * (1 + p.x), y = 320 * (1 - p.y);
      const [u, v] = surveyPixel(id, ra, dec);
      near(Math.hypot(x - u, y - v), 0, .04, name + ' projection in pixels');
      near(Math.hypot(x - photoX, y - photoY), 0, 3, name + ' measured position');
      if (['M32', 'M110', 'NGC 604'].includes(name)) anchors.push([x, y]);
    }
    assert.equal(field.marks.length, anchors.length);
    anchors.forEach(([x, y], i) => near(Math.hypot(x - field.marks[i][0], y - field.marks[i][1]), 0, .8, 'guide'));
  });
}

test('the comparison has ten unchanged local JPEGs and explicit HTTPS references', () => {
  assert.deepEqual(GALAXY_FIELDS.map(f => f.id), ['M31', 'M33']);
  const digest = createHash('sha256');
  const files = new Set();
  for (const field of GALAXY_FIELDS) {
    assert(field.credit.trim() && field.licence === 'CC BY 4.0');
    for (const key of ['source', 'licenceUrl', 'rightsUrl', 'studyUrl']) {
      const url = new URL(field[key]);
      assert.equal(url.protocol, 'https:');
      assert(!url.username && !url.password);
      assert(['esahubble.org', 'creativecommons.org', 'arxiv.org'].includes(url.hostname));
    }
    for (const file of field.files) {
      assert.match(file, /^(?:m31|m33-[1-3]-[1-3])\.jpg$/);
      assert(!files.has(file));
      files.add(file);
      digest.update(readFileSync(new URL('../assets/galaxies/' + file, import.meta.url)));
    }
  }
  assert.equal(files.size, 10);
  assert.equal(digest.digest('hex'), 'a78f2e2df5ef1b01860316d3656da6f02234ff8d33f9b20ca70919632d901088');
  for (const id of ['M32', '__proto__', 'constructor', '../M31']) assert.equal(openGalaxyObservation(id, null, () => {}), null);
  assert.equal(openGalaxyObservation('M31', null, null), null);
});

// A CPU renderer double records the exact target, framebuffer state and
// lifetime. The asymmetric pixel pattern detects either a flip or a mirror.
function session({ asyncRead = true, held = false, fault = '', signalPixels = 64 } = {}) {
  const prior = {}, original = new Color(.21, .53, .78);
  const controller = new AbortController();
  const gate = Promise.withResolvers();
  let active = prior, face = 3, mip = 2, colour = original.clone(), alpha = .375;
  const counts = { updates: 0, renders: 0, reads: 0, disposals: 0, writes: 0 };
  // Whose map is still on its way, and the order in which the plate asks.
  const waiting = new Set(['M33']), order = [];
  const group = {};
  let eye, frame;
  const localGroup = {
    group,
    settle: () => order.push('settle'),
    part: id => { order.push(id); return waiting.has(id) ? 'awaited' : ''; },
    update(gain, x, y, z, distance, camera, height) {
      counts.updates++;
      order.push('update');
      assert.deepEqual([gain, x, y, z, distance, height], [1, ...sun.toArray(), 0, 640]);
      eye = camera;
    }
  };
  function read(target, x, y, w, h, out) {
    counts.reads++;
    assert.equal(active, target);
    assert.deepEqual([x, y, w, h, out.length], [0, 0, 640, 640, 4 * w * h]);
    if (fault === 'read') throw Error('Read failed');
    for (let i = 0; i < signalPixels - 1; i++) out[4 * i] = 37;
    if (signalPixels) out.set([0, 128, 255, 0], 4 * (w * h - 1));
    if (fault === 'async') return Promise.reject(Error('Async read failed'));
    if (held && counts.reads === 1) return gate.promise;
  }
  const renderer = {
    autoClear: true,
    getRenderTarget: () => active,
    getActiveCubeFace: () => face,
    getActiveMipmapLevel: () => mip,
    getClearColor: target => target.copy(colour),
    getClearAlpha: () => alpha,
    setRenderTarget(target, f = 0, m = 0) {
      active = target;
      face = f;
      mip = m;
      if (target === prior) return;
      assert(target.isWebGLRenderTarget);
      assert.deepEqual([target.width, target.height, target.depthBuffer, target.stencilBuffer,
        target.texture.generateMipmaps], [640, 640, false, false, false]);
      target.addEventListener('dispose', () => { counts.disposals++; });
    },
    setClearColor(c, a) { colour.set(c); alpha = a; },
    clear(c, d, s) {
      assert.deepEqual([c, d, s, this.autoClear, colour.getHex(), alpha], [true, false, false, false, 0, 1]);
    },
    render(scene, camera) {
      counts.renders++;
      assert.equal(scene, group);
      assert.equal(camera, eye);
      if (fault === 'render') throw Error('Render failed');
    },
    ...(asyncRead ? { readRenderTargetPixelsAsync: read } : { readRenderTargetPixels: read })
  };
  const canvas = signal => ({
    getContext(type, options) {
      assert.equal(type, '2d');
      assert.equal(options.alpha, false);
      assert(!signal.aborted, 'a cancelled read must not touch the drawing surface');
      if (fault === 'canvas') throw Error('Canvas failed');
      return {
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(4 * w * h) }),
        putImageData(pixels, x, y) {
          counts.writes++;
          assert.deepEqual([x, y], [0, 0]);
          frame = pixels.data;
        }
      };
    }
  });
  const restored = () => {
    assert.equal(active, prior);
    assert.deepEqual([face, mip, renderer.autoClear, alpha], [3, 2, true, .375]);
    assert(colour.equals(original));
  };
  const draw = (field = GALAXY_FIELDS[0], signal = controller.signal) => renderPlate(renderer, localGroup, field, canvas(signal), signal);
  return { counts, restored, draw, controller, gate, order, waiting, pixels: () => frame };
}

test('sync and async reads preserve renderer state and convert a bottom-up buffer exactly once', async () => {
  for (const asyncRead of [false, true]) {
    const run = session({ asyncRead });
    await run.draw();
    run.restored();
    assert.deepEqual(run.counts, { updates: 1, renders: 1, reads: 1, disposals: 1, writes: 1 });
    const data = run.pixels();
    const pixel = (x, y) => [...data.slice(4 * (640 * y + x), 4 * (640 * y + x + 1))];
    assert.deepEqual(pixel(0, 0), [0, 0, 0, 255]);
    assert.deepEqual(pixel(639, 0), [0, 213, 242, 255]);
    assert.deepEqual(pixel(0, 639), [143, 0, 0, 255]);
    assert.deepEqual(pixel(639, 639), [0, 0, 0, 255]);
  }
});

test('Every map that is ready changes places before the plate, and the plate reports what it shows', async () => {
  const run = session({ held: true });
  const pending = run.draw(GALAXY_FIELDS[1]);
  assert.deepEqual(run.order.toSorted(), ['M33', 'settle', 'update']);
  assert.ok(run.order.indexOf('settle') < Math.min(run.order.indexOf('update'), run.order.indexOf('M33')));
  // The map arrives while the pixels travel. They still show the painted model.
  run.waiting.clear();
  run.gate.resolve();
  assert.deepEqual(await pending, { measured: false });
  assert.deepEqual(await run.draw(GALAXY_FIELDS[1]), { measured: true });
});

test('preflight cancellation does no work', async () => {
  const run = session();
  run.controller.abort();
  await run.draw();
  run.restored();
  assert(Object.values(run.counts).every(n => n === 0));
});

test('a late M31 read cannot write over a new M33 comparison', async () => {
  const first = session({ held: true });
  const pending = first.draw();
  first.restored();
  assert.equal(first.counts.reads, 1);
  first.controller.abort();
  assert.equal(first.counts.disposals, 0);
  // Reuse the same renderer while the first read is still pending.
  await first.draw(GALAXY_FIELDS[1], new AbortController().signal);
  first.restored();
  assert.equal(first.counts.writes, 1);
  assert.equal(first.counts.disposals, 1);
  const latest = first.pixels();
  first.gate.resolve();
  await pending;
  first.restored();
  assert.equal(first.pixels(), latest);
  assert.equal(first.counts.writes, 1);
  assert.equal(first.counts.disposals, 2);
});

test('blank plates and every renderer failure release the target without publishing pixels', async () => {
  for (const [options, expected] of [
    [{ signalPixels: 0 }, /Missing telescope model/],
    [{ signalPixels: 63 }, /Missing telescope model/],
    [{ fault: 'render' }, /Render failed/],
    [{ fault: 'read', asyncRead: false }, /Read failed/],
    [{ fault: 'async' }, /Async read failed/],
    [{ fault: 'canvas' }, /Canvas failed/]
  ]) {
    const run = session(options);
    await assert.rejects(run.draw(), expected);
    run.restored();
    assert.equal(run.counts.disposals, 1);
    assert.equal(run.counts.writes, 0);
  }
});

test('an aborted read that later fails releases its own target exactly once', async () => {
  const run = session({ held: true });
  const result = run.draw();
  run.controller.abort();
  run.restored();
  assert.equal(run.counts.disposals, 0);
  run.gate.reject(Error('Read failed after cancellation'));
  await assert.rejects(result, /Read failed after cancellation/);
  assert.equal(run.counts.writes, 0);
  assert.equal(run.counts.disposals, 1);
  run.restored();
});

// A small DOM double exercises the real wiring without opening a browser. The panel is built once and
// stays in the module, so both tests share one page. A deferred picture holds until its test lets it go.
const nodes = [], images = [], draws = [], page = { hold: true, pending: Promise.withResolvers() };
const tick = () => new Promise(resolve => setImmediate(resolve));
function dom(t) {
  class Element extends EventTarget {
    constructor(tag) { super(); this.tag = tag; nodes.push(this); }
    children = [];
    style = { setProperty() {} };
    dataset = {};
    isConnected = true;
    setAttribute() {}
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    get firstElementChild() { return this.children[0]; }
    get lastElementChild() { return this.children.at(-1); }
    focus() { document.activeElement = this; }
    showModal() { this.open = true; }
    close() { this.open = false; document.activeElement = document.body; this.dispatchEvent(new Event('close')); }
    getContext() {
      return {
        translate: (x, y) => draws.push(['translate', x, y]),
        rotate: a => draws.push(['rotate', a]),
        drawImage: (img, x, y) => draws.push([img.src, x, y])
      };
    }
  }
  page.doc ??= { createElement: tag => new Element(tag), body: new Element('body'), querySelector: () => null };
  const oldDoc = globalThis.document, oldImage = globalThis.Image;
  t.after(() => {
    if (oldDoc === undefined) delete globalThis.document;
    else globalThis.document = oldDoc;
    if (oldImage === undefined) delete globalThis.Image;
    else globalThis.Image = oldImage;
  });
  globalThis.document = page.doc;
  globalThis.Image = class {
    constructor() { images.push(this); }
    removeAttribute(key) { delete this[key]; }
    async decode() {
      assert.match(this.src, /^\.\/assets\/galaxies\/(?:m31|m33-[1-3]-[1-3])\.jpg$/);
      const single = this.src.endsWith('m31.jpg');
      this.naturalWidth = single ? 1280 : 256;
      this.naturalHeight = single ? 828 : 256;
      if (page.hold) await page.pending.promise;
    }
  };
  return { doc: page.doc, trigger: page.doc.createElement('button') };
}

test('closing during image decode aborts the old model and leaves the next view intact', async t => {
  const { doc, trigger } = dom(t), { pending } = page, renders = [];
  const paint = (field, canvas, signal) => {
    renders.push({ id: field.id, canvas, signal });
    if (page.hold) return pending.promise;
  };
  const dialog = openGalaxyObservation('M33', trigger, paint);
  await tick();
  assert.equal(dialog.dataset.state, 'loading');
  assert.equal(images.length, 9);
  dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  assert(renders[0].signal.aborted && images.every(img => !img.src));
  page.hold = false;
  openGalaxyObservation('M31', trigger, paint);
  await tick();
  assert.equal(dialog.dataset.state, 'ready');
  assert.notEqual(renders[1].canvas, renders[0].canvas);
  pending.resolve();
  await tick();
  assert.equal(dialog.dataset.id, 'M31');
  assert.deepEqual(draws, [['./assets/galaxies/m31.jpg', -320, -94]]);
  for (const a of nodes.filter(n => n.tag === 'a')) {
    assert.equal(a.target, '_blank');
    assert.equal(a.rel, 'noopener noreferrer');
    assert.equal(a.referrerPolicy, 'no-referrer');
  }
  dialog.close();
  assert.equal(doc.activeElement, trigger);
  openGalaxyObservation('M33', trigger, paint);
  await tick();
  assert.equal(dialog.dataset.state, 'ready');
  assert.deepEqual(draws.slice(1, 3), [['translate', 640, 0], ['rotate', Math.PI / 2]]);
  assert.equal(draws.length, 12);
  for (let i = 0; i < 9; i++) {
    const x = i % 3, y = Math.floor(i / 3);
    assert.deepEqual(draws[3 + i], ['./assets/galaxies/m33-' + (x + 1) + '-' + (y + 1) + '.jpg', 256*x - 77, 256*y - 75]);
  }
  dialog.close();
  assert(renders.every(job => job.signal.aborted));

  const layers = nodes.find(n => n.id === 'galaxyLayers');
  const jobs = renders.length;
  const start = images.length;
  assert.equal(layers.children.length, 0);
  // Close in the opening turn, before model work can reach its microtask.
  // A queued close notification can arrive after the next showModal.
  for (let i = 0; i < 6; i++) {
    openGalaxyObservation(i % 2 ? 'M31' : 'M33', trigger, paint);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    assert.equal(layers.children.length, 0);
  }
  assert(images.slice(start).every(image => !image.src));
  openGalaxyObservation('M31', trigger, paint);
  dialog.dispatchEvent(new Event('close'));
  await tick();
  assert.equal(renders.length, jobs + 1);
  assert.equal(dialog.dataset.state, 'ready');
  assert.equal(layers.children.length, 2);
  assert(!renders.at(-1).signal.aborted);
  assert.equal(layers.firstElementChild, renders.at(-1).canvas);
  dialog.close();
  assert.equal(layers.children.length, 0);
  assert(renders.at(-1).signal.aborted);
  assert.equal(doc.activeElement, trigger);
});

test('The comparison names the maps only for a plate that shows them, also after a second try', async t => {
  const { trigger } = dom(t), maps = /follow ultraviolet and infrared maps/, painted = /The measured map is not on screen\..*are painted\./;
  page.hold = false;
  const words = () => nodes.find(n => n.id === 'galaxyDetails').children[2].textContent;
  let plate = Promise.withResolvers();
  const dialog = openGalaxyObservation('M33', trigger, () => plate.promise);
  await tick();
  // Nothing is claimed about a model that is not there yet.
  assert.doesNotMatch(words(), maps); assert.doesNotMatch(words(), painted);
  plate.resolve({ measured: false });
  await tick();
  assert.equal(dialog.dataset.state, 'ready');
  assert.match(words(), painted); assert.doesNotMatch(words(), maps);
  dialog.close();

  plate = Promise.withResolvers();
  openGalaxyObservation('M33', trigger, () => plate.promise);
  plate.reject(Error('No picture'));
  await tick();
  assert.equal(dialog.dataset.state, 'error');
  assert.doesNotMatch(words(), maps); assert.doesNotMatch(words(), painted);
  plate = { promise: Promise.resolve({ measured: true }) };
  nodes.find(n => n.id === 'galaxyRetry').dispatchEvent(new Event('click'));
  await tick();
  assert.equal(dialog.dataset.state, 'ready');
  assert.match(words(), maps); assert.doesNotMatch(words(), painted);
  dialog.close();
});
