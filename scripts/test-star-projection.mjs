// Run with node --test scripts/test-star-projection.mjs.
// For optional CPU timings use node scripts/test-star-projection.mjs --bench.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { createExplorePins } from '../src/explore-pins.js';
import { captureStarView } from '../src/star-projection.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { projectVisibleStars } = await import('../src/scene-cosmic.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

// Reference for the original full pass. Preserve its order of operations,
// 40 pixel clipping margin and strict near-plane comparison.
function projectAll(entries, frame, pool, out, point) {
  const { x, y, z, width, height, near, projection } = frame;
  const e = frame.view.elements;
  out.length = 0;
  for (let i = 0; i < entries.length; i++) {
    const h = entries[i];
    const slot = pool[i] ??= { id: '', visible: false, x: 0, y: 0, depth: 0, caseObj: null, index: 0, isFilm: 0 };
    slot.id = h.caseObj.id;
    slot.caseObj = h.caseObj;
    slot.index = h.index;
    slot.isFilm = h.isFilm;
    const rx = h.x - x, ry = h.y - y, rz = h.z - z;
    const vx = e[0] * rx + e[4] * ry + e[8] * rz;
    const vy = e[1] * rx + e[5] * ry + e[9] * rz;
    const vz = e[2] * rx + e[6] * ry + e[10] * rz;
    if (vz >= -near) {
      slot.visible = false;
      slot.x = slot.y = 0;
    } else {
      point.set(vx, vy, vz).applyMatrix4(projection);
      slot.x = (point.x * 0.5 + 0.5) * width;
      slot.y = (-point.y * 0.5 + 0.5) * height;
      slot.visible = slot.x >= -40 && slot.x <= width + 40 && slot.y >= -40 && slot.y <= height + 40 && point.z >= -1 && point.z <= 1;
      slot.depth = -vz;
    }
    out.push(slot);
  }
  return out;
}

function source(i, x, y, z) {
  const id = String(9000000000000000000n + BigInt(i));
  return { x, y, z, caseObj: { id, isShowcase: i < 50, in_417_clean: i % 5 === 0 },
    index: 100000 + i, isFilm: i < 3 ? i + 1 : 0 };
}

function catalogue(size) {
  let seed = 193;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  return Array.from({ length: size }, (_, i) => {
    const h = source(i, random() - 0.5, (random() - 0.5) * 0.12, random() - 0.5);
    return { ...h, id: h.caseObj.id, isShowcase: h.caseObj.isShowcase, in_417_clean: h.caseObj.in_417_clean };
  });
}

function frame(i, width, height) {
  const camera = new T.PerspectiveCamera(54, width / height, 0.000002, 5);
  camera.position.set(0.06 * Math.sin(i), 0.01, 0.06 * Math.cos(i));
  camera.lookAt(Math.sin(i), 0.03, Math.cos(i));
  if (i % 3 === 1) camera.setViewOffset(width, height, 13, 19, width, height);
  camera.updateMatrixWorld(true);
  return { ...camera.position, near: camera.near, width, height,
    view: camera.matrixWorldInverse, projection: camera.projectionMatrix };
}

function compare() {
  const reference = [], expected = [], pool = [], out = [], point = new T.Vector3();
  let largest = 0;
  return (entries, camera) => {
    projectAll(entries, camera, reference, expected, point);
    assert.equal(projectVisibleStars(entries, camera, pool, out, point), out);
    let at = 0;
    for (const p of expected) {
      if (!p.visible) continue;
      const actual = out[at++];
      assert.ok(actual?.visible);
      assert.equal(actual.id, p.id);
      assert.equal(actual.caseObj, p.caseObj);
      assert.equal(actual.index, p.index);
      assert.equal(actual.isFilm, p.isFilm);
      assert.equal(actual.isShowcase, p.caseObj.isShowcase);
      assert.equal(actual.in_417_clean, p.caseObj.in_417_clean);
      // Strict equality here uses Object.is, including signed zero.
      assert.equal(actual.x, p.x);
      assert.equal(actual.y, p.y);
      assert.equal(actual.depth, p.depth);
    }
    assert.equal(out.length, at);
    largest = Math.max(largest, at);
    assert.equal(pool.length, largest);
    return out;
  };
}

test('Legacy highlights, clip boundaries, pointer ties and reuse after an empty view', () => {
  const camera = { x: 0, y: 0, z: 0, view: new T.Matrix4(), projection: new T.Matrix4(), near: 0.125, width: 128, height: 128 };
  const rows = [
    [0, 0, -0.125], [-1.625, 0, -0.5], [1.625, 0, -0.5], [1.626, 0, -0.5],
    [0, -1.625, -0.5], [0, 1.625, -0.5], [0, 1.626, -0.5],
    [0, 0, -1], [0, 0, -1.01], [0, 0, 0.5], [0, 0, -1], [NaN, 0, -0.5]
  ].map((xyz, i) => source(i, ...xyz));
  const check = compare();
  const shown = check(rows, camera);
  assert.deepEqual(shown.map(p => p.index - 100000), [1, 2, 4, 5, 7, 10]);
  const firstSlot = shown[0];
  assert.equal(check([], camera).length, 0);
  assert.equal(check(rows.slice(10), camera)[0], firstSlot);
});

for (const size of [1915, 20000]) {
  const entries = catalogue(size);
  const frames = Array.from({ length: 24 }, (_, i) => i % 2 ? frame(i, 393, 852) : frame(i, 1280, 720));
  test('All visible points match at full precision for ' + size + ' synthetic sources', () => {
    const check = compare();
    for (const camera of frames) check(entries, camera);
    check(entries.slice(0, 50), frames[0]);
    check(entries.filter((_, i) => i % 4 === 1), frames[0]);
    check(entries, frames[0]);
  });
  if (process.argv.includes('--bench')) test('Projection timings for ' + size + ' sources', t => {
    const runs = [projectAll, projectVisibleStars].map(fn => {
      const pool = [], out = [], point = new T.Vector3();
      return () => {
        const start = performance.now();
        for (const camera of frames) fn(entries, camera, pool, out, point);
        return (performance.now() - start) * 1000 / frames.length;
      };
    });
    const samples = [[], []];
    for (let r = 0; r < 11; r++) {
      for (const i of r % 2 ? [0, 1] : [1, 0]) {
        const elapsed = runs[i]();
        if (r >= 4) samples[i].push(elapsed);
      }
    }
    const [full, compact] = samples.map(values => values.sort((a, b) => a - b)[3].toFixed(1));
    t.diagnostic('Median microseconds per moving view, full ' + full + ', visible only ' + compact);
  });
}

// The DOM double records the exact targets and placements used by Explore.
// There are no panels covering the 1024 by 512 test view.
function markers(t, callbacks = {}) {
  const labelIO = { reads: 0, writes: 0, buttons: 0 };
  class Element {
    constructor() {
      this.children = [];
      this.dataset = {};
      this.style = { setProperty(key, value) { this[key] = value; } };
      this.parts = {};
      this.events = {};
      this.classList = { add() {}, toggle() {}, remove() {} };
      let text = '';
      this.lastElementChild = {
        get textContent() { labelIO.reads++; return text; },
        set textContent(value) { labelIO.writes++; text = value; }
      };
      this.offsetWidth = 120;
      this.offsetHeight = 80;
    }
    querySelector(selector) { return this.parts[selector] ??= new Element(); }
    append(node) { this.children.push(node); }
    replaceChildren(...nodes) { this.children = nodes; }
    insertBefore(node, anchor) {
      this.children.splice(this.children.indexOf(anchor), 0, node);
      node.remove = () => this.children.splice(this.children.indexOf(node), 1);
    }
    setAttribute(key, value) { this[key] = value; }
    removeAttribute(key) { delete this[key]; }
    addEventListener(name, handler) { this.events[name] = handler; }
  }
  const dom = {
    window: Object.assign(new EventTarget(), { innerWidth: 1024, innerHeight: 512 }),
    document: Object.assign(new EventTarget(), {
      createElement(tag) {
        if (tag === 'button') labelIO.buttons++;
        return new Element();
      },
      createElementNS: () => new Element(),
      querySelector: () => null, getElementById: () => null }),
    ResizeObserver: class { observe() {} },
    MutationObserver: class { observe() {} }
  };
  for (const [key, value] of Object.entries(dom)) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => saved ? Object.defineProperty(globalThis, key, saved) : delete globalThis[key]);
    globalThis[key] = value;
  }
  const layer = new Element();
  const pins = createExplorePins(layer, callbacks);
  const frame = {
    x: 0, y: 0, z: 0, view: new T.Matrix4(), projection: new T.Matrix4().makeScale(1, 1, 0.1),
    near: 0.001, width: 1024, height: 512
  };
  const out = [], pool = [], point = new T.Vector3();
  const active = () => layer.hidden ? [] : layer.children.filter(node => node.dataset.object && !node.hidden);
  function show(entries, study = false, focus = null) {
    projectVisibleStars(entries, frame, pool, out, point);
    const context = focus == null ? [] : [{ ...out[focus], chosen: true }];
    pins.cosmos(out, null, context, 1, true, study);
    return active().map(node => node.dataset.object).sort();
  }
  return { pins, show, active, layer, panel: layer.children[0], labelIO };
}

test('a label follows a map that fails or arrives while it is on screen, with its open panel', async t => {
  const { pins, layer, panel } = markers(t);
  const slot = { id: 'neptune', kind: 'planet', name: 'Neptune', sub: 'Ice giant', stopKey: 'neptune', x: 500, y: 250, dist: 4 };
  const show = missing => {
    Object.assign(slot, { missing, sub: missing ? 'Illustration, map missing' : 'Ice giant' });
    pins.solar([slot]);
    return layer.children.find(node => node.dataset.object);
  };
  const button = show(''), text = panel.parts.p;
  assert.doesNotMatch(button['aria-label'], /Illustration/);
  button.events.click({ stopPropagation() {}, detail: 1 });
  const real = text.textContent;
  assert.ok(real);
  assert.equal(show('map'), button, 'the same label');
  assert.match(button['aria-label'], /Illustration, map missing/);
  assert.equal(text.textContent, 'Illustration, map missing.');
  show('');
  assert.doesNotMatch(button['aria-label'], /Illustration/);
  assert.equal(text.textContent, real);
});

function star(i, x, y, depth, kind) {
  const h = source(i, x / 512 - 1, 1 - y / 256, -depth);
  h.caseObj.isShowcase = kind === 'showcase' || kind === 'film';
  h.caseObj.in_417_clean = kind === 'nearby';
  h.caseObj.showcase_index = 100 + i;
  h.caseObj.source_id = h.caseObj.id;
  h.caseObj.shortName = h.caseObj.shortId = 'S' + i;
  h.isFilm = kind === 'film' ? 1 : 0;
  return h;
}

function crowded(size) {
  // Synthetic camera projection with one fifth of sources eligible for
  // nearby labels. Even the most crowded patch must stay tappable.
  return Array.from({ length: size }, (_, i) => {
    const s = star(100000 + i, 0, 0, .05, i === 0 ? 'showcase' : i % 5 === 0 ? 'nearby' : '');
    return {
      id: s.caseObj.id, caseObj: s.caseObj, visible: true, isShowcase: i === 0, in_417_clean: i % 5 === 0,
      x: 120 + i % 27, y: 170 + i % 29, depth: .01 + (i * 43 % 1297) / 10000
    };
  });
}

test('Crowded phone view creates only visible controls and keeps unlabelled points selectable', t => {
  const visits = [];
  const { pins, active, layer, labelIO } = markers(t, { onWarpToCase: id => visits.push(id) });
  window.innerWidth = 320;
  window.innerHeight = 568;
  const points = crowded(1915);
  const draw = () => pins.cosmos(points, null, [], 1, true);
  draw();
  const first = active()[0];
  assert.equal(first.dataset.side, 'right');
  assert.equal(first.dataset.object, points[0].id);
  for (let i = 0; i < 128; i++) draw();
  assert.equal(layer.children.length, 2); // One button plus the preview panel.
  assert.deepEqual(labelIO, { reads: 0, writes: 1, buttons: 1 });
  assert.equal(active()[0], first);
  const lower = points[5];
  lower.y = points[0].y + 47.5;
  draw();
  assert.equal(active().length, 1);
  lower.y += .5;
  draw();
  assert.equal(active().length, 2);
  assert.equal(active()[1].dataset.object, lower.id);
  // A new frame may hide the neighbouring label, but the measured point
  // still has its own click target in the camera projection.
  lower.y = 175;
  draw();
  assert.equal(active().length, 1);
  assert.equal(pins.pointAtStar(lower.x, lower.y, true), true);
  assert.deepEqual(visits, [lower.id]);
});

test('A gold name may stand close to a mark: only what can be seen of it is taken', t => {
  const { pins } = markers(t, { goldNames: true });
  pins.cosmos([], { x: 500, y: 250, visible: true, depth: 1 }, [], 1, false);
  const [mark, label] = pins.room().taken;
  assert.deepEqual(mark, [488, 238, 512, 262], 'the mark itself, not its click area of 44 pixels');
  assert.equal(label[0], 488);
  assert.ok(label[2] > 522, 'its whole name');
});

test('The only gold star of a kind keeps its own mark and pushes the others aside', t => {
  const { pins, active } = markers(t, { goldNames: true });
  const caseObj = { id: 's1', shortName: 'S1', shortId: 'S1', story: 0 }, only = { id: 's1', caseObj, visible: true, x: 500, y: 250, depth: 1 };
  const draw = context => { pins.cosmos([only], { x: 520, y: 250, visible: true, depth: 1 }, context, 1, false, false, false, { chosen: true, told: [only] }); return active().map(node => node.dataset.object); };
  assert.deepEqual(draw([]), [], 'the Sun beside it steps back');
  assert.deepEqual(draw([{ ...only, chosen: true }]), ['s1'], 'after a visit it is marked');
  pins.solar([{ id: 'mars', name: 'Mars', kind: 'planet', stopKey: 'mars', x: 510, y: 250, visible: true, dist: 1 }]);
  assert.deepEqual(active().map(node => node.dataset.object), ['mars'], 'the room for it belongs to the Milky Way');
});

if (process.argv.includes('--bench')) for (const size of [1915, 20000]) {
  test('Explore marker timings for ' + size + ' projected sources', t => {
    const { pins, labelIO } = markers(t);
    window.innerWidth = 320;
    window.innerHeight = 568;
    const points = crowded(size);
    const draw = () => pins.cosmos(points, null, [], 1, true);
    const runs = 6;
    const median = fn => {
      const samples = [];
      for (let r = 0; r < 9; r++) {
        const start = performance.now();
        for (let i = 0; i < runs; i++) fn(i);
        if (r >= 2) samples.push((performance.now() - start) * 1000 / runs);
      }
      return samples.sort((a, b) => a - b)[3].toFixed(1);
    };
    const entries = catalogue(size);
    for (const p of entries) p.caseObj.source_id = p.id;
    const views = Array.from({ length: runs }, (_, i) =>
      projectVisibleStars(entries, frame(i * .05, 320, 568), [], [], new T.Vector3()));
    const flight = median(i => pins.cosmos(views[i], null, [], 1, true));
    const { buttons, reads, writes } = labelIO;
    draw();
    const still = median(draw);
    const moving = median(i => { points[0].x = 120 + i; draw(); });
    const pick = median(i => pins.pointAtStar(300, i));
    t.diagnostic('320 x 568, median microseconds per update. Moving views ' + flight +
      ', dense field still ' + still + ', moving anchor ' + moving + ', pick ' + pick +
      '. Dense field new buttons ' + (labelIO.buttons - buttons) +
      ', label reads ' + (labelIO.reads - reads) + ', writes ' + (labelIO.writes - writes));
  });
}

test('Lower ranks fill remaining spaces in depth and ID order, then clear on a focus change', t => {
  const { pins, show, active } = markers(t);
  const named = Array.from({ length: 8 }, (_, i) =>
    star(i, 100 + 240 * (i % 4), i < 4 ? 96 : 272, 0.2, 'showcase'));
  const close = [
    star(13, 270, 400, 0.03, 'nearby'), star(12, 270, 400, 0.02, 'nearby'),
    star(11, 270, 400, 0.02, 'nearby'), star(10, 620, 400, 0.1, 'nearby')
  ];
  const film = star(14, 890, 400, 0.5, 'film');
  const ids = list => list.map(p => p.caseObj.id).sort();
  assert.deepEqual(show([...close, ...named]), ids(named));
  assert.deepEqual(show([...close, ...named.slice(0, 7)]), ids([close[2], ...named.slice(0, 7)]));
  assert.deepEqual(show(close), ids([close[2], close[3]]));
  assert.deepEqual(show([...close, film], true), ids([film]));
  assert.deepEqual(show(close, false, 0), ids([close[0], close[3]]));
  assert.deepEqual(show(close.slice(0, 1)), ids([close[0]]));
  pins.solar([]);
  assert.equal(active().length, 0);
  assert.deepEqual(show([]), []);
  assert.equal(pins.pointAtStar(270, 400), false);
});

test('Pointer ties follow catalogue order and hover and tap radii stay strict', t => {
  const visits = [];
  const { pins, show, active } = markers(t, { onWarpToCase: id => visits.push(id) });
  const rows = [star(21, 300, 160, 1.041), star(23, 300, 160, 1.04), star(22, 300, 160, 0.2)];
  assert.deepEqual(show(rows), []);
  assert.equal(pins.pointAtStar(308, 160), false);
  assert.equal(pins.pointAtStar(300, 152), false);
  assert.equal(pins.pointAtStar(307.99, 160), true);
  assert.deepEqual(show(rows), [rows[1].caseObj.id]);
  assert.equal(active()[0].style.transform, 'translate3d(278px,138px,0)');
  assert.equal(pins.pointAtStar(314, 160, true), false);
  assert.equal(pins.pointAtStar(313.99, 160, true), true);
  assert.equal(pins.pointAtStar(313.99, 160, true), false);
  assert.deepEqual(visits, [rows[1].caseObj.id]);
  assert.deepEqual(show(rows), []);
  assert.deepEqual(show([]), []);
  assert.equal(pins.pointAtStar(300, 160, true), false);
});

test('Opening the first discovery pin keeps its place beside the Sun at 320 by 568', t => {
  // The actual portrait positions put the Sun and this star within one tap target.
  const id = '429787589093133824';
  const caseObj = { id, source_id: id, isShowcase: true, showcase_index: 6, shortName: 'One Month Between Dips' };
  const star = { id, caseObj, isShowcase: true, x: 193, y: 161, visible: true, depth: 2.5 };
  const sun = { visible: true, x: 186.5, y: 187 };
  const visits = [];
  const { pins, panel, active } = markers(t, {
    onWarpToCase: key => visits.push(key),
    resolveLc: () => ({ t_day: [1, 2], flux_g: [1, 0.6], flags: [0, 1] })
  });
  window.innerWidth = 320;
  window.innerHeight = 568;
  const draw = () => pins.cosmos([star], sun, [], 2.85, false, false, true);
  draw();
  const [button] = active();
  assert.equal(button.dataset.object, id);
  assert.equal(button.dataset.side, 'left');
  const curve = panel.querySelector('.pin-curve');
  button.events.pointermove({ pointerType: 'mouse', buttons: 0 });
  const chart = curve.children[0];
  assert.equal(chart.dataset.visits, '2');
  for (let i = 0; i < 10; i++) draw();
  assert.equal(panel.hidden, false);
  assert.equal(panel.role, 'region');
  assert.equal(curve.children[0], chart);
  assert.equal(button['aria-haspopup'], undefined);
  assert.match(button['aria-label'], /View light curve/);
  assert.deepEqual(visits, []);
  button.events.click({ detail: 1, stopPropagation() {} });
  assert.equal(panel.hidden, true);
  assert.equal(pins.pointAtStar(193, 161, true), false);
  assert.deepEqual(visits, [id]);
  draw();
  assert.equal(pins.pointAtStar(193, 161), true);
  draw();
  assert.equal(panel.role, 'region');
  assert.equal(pins.pointAtStar(193, 161, true), true);
  assert.deepEqual(visits, [id, id]);
  draw();
  assert.equal(panel.hidden, true);
  assert.equal(active()[0], button);
  pins.cosmos([], sun, [], 2.85, false, false, true);
  assert.equal(panel.hidden, true);
  assert.equal(active()[0].dataset.object, 'SUN');
});

test('The camera selection excludes unavailable domains and freezes the visible area before the search', () => {
  const camera = new T.PerspectiveCamera(90, 2, 0.1, 10);
  camera.updateMatrixWorld(true);
  const position = new T.Vector3();
  const entries = [[1,0,-1], [0,0.6,-1], [0,0,-1], [0,0,-1], [0,0,1], [0,0,-0.1],
    [0,0,-11], [2.01,0,-1], [0,1.01,-1], [0,0,-0.5]].map((xyz,i) => {
    const row = source(i, ...xyz);
    row.caseObj.source_id = row.caseObj.id;
    return row;
  });
  entries.at(-1).caseObj.isContext = true;
  const state = { mode: 'free', freeDomain: 'cosmic', activeSceneKey: 'cosmic', distanceToSun: 1.8, entries, camera, position };
  for (const change of [
    { mode: 'film' }, { mode: 'map' }, { mode: 'case' }, { freeDomain: 'solar' }, { freeDomain: 'earthGaia' },
    { activeSceneKey: 'hypotheses' }, { realGalaxiesVisible: true }, { inFlight: true }, { sightline: true },
    { viewingNebula: true }, { distanceToSun: 3.8 }, { entries: [] }
  ]) assert.equal(captureStarView({ ...state, ...change }), null, JSON.stringify(change));
  const select = captureStarView(state);
  position.set(90, 90, 90);
  camera.rotateY(Math.PI);
  camera.updateMatrixWorld(true);
  camera.zoom = 5;
  camera.updateProjectionMatrix();
  const results = select();
  assert.deepEqual(results.map(s => s.id), [2,3,1,0].map(i => entries[i].caseObj.id));
  assert.equal(results[0], entries[2].caseObj);
  assert.deepEqual(captureStarView(state)(), []);
});

test('Hover shows measured points and clicking the preview opens the source once', t => {
  const h = star(72, 300, 160, 0.4, 'showcase');
  h.caseObj.source_id = h.caseObj.id;
  let calls = 0, real = { t_day: [1, 3, 5, 9], flux_g: [1, 0.5, 1, null], flags: [0, 1, 2, 1] };
  const visits = [];
  const { pins, show, panel, active } = markers(t, {
    onWarpToCase: key => visits.push(key),
    resolveLc: item => { assert.equal(item, h.caseObj); calls++; return real; },
    starIntro: () => 'One dip.'
  });
  const preview = panel.querySelector('.pin-curve');
  show([h]);
  assert.equal(calls, 0);
  assert.equal(pins.pointAtStar(300, 160), true);
  show([h]);
  const [chart, caption] = preview.children;
  assert.equal(calls, 1);
  assert.equal(preview.hidden, false);
  assert.equal(panel.role, 'region');
  assert.match(active()[0]['aria-describedby'], /pinCurve/);
  assert.equal(caption.textContent, 'Brightness · 3 Gaia visits');
  assert.deepEqual(chart.children.map(p => p.d), ['M2.0 2.0h.01M238.0 2.0h.01', 'M120.0 38.0h.01']);
  for (let i = 0; i < 10; i++) show([h]);
  assert.equal(panel.role, 'region');
  assert.equal(panel.querySelector('.pin-fly').textContent, 'Fly to star');
  assert.equal(panel.querySelector('.pin-actions').hidden, false);
  assert.equal(calls, 1);
  assert.equal(preview.children[0], chart);
  real = { markedOnly: true, t_day: [8], flux_g: [0.7] };
  pins.refreshCurve();
  assert.deepEqual(preview.children[0].children.map(p => p.d), ['', 'M120.0 20.0h.01']);
  assert.match(preview.children[1].textContent, /Marked visits only/);
  real = null;
  pins.refreshCurve();
  assert.equal(preview.hidden, true);
  assert.equal(preview.children.length, 0);
  panel.events.click({ detail: 1, stopPropagation() {} });
  assert.deepEqual(visits, [h.caseObj.id]);
  assert.equal(panel.hidden, true);
  show([]);
  pins.refreshCurve();
  assert.equal(calls, 3);
});

test('Mouse, touch and keyboard use one action. Drag, pinch and cancellation never open a star', t => {
  const h = star(91, 292, 152, .3, 'showcase');
  const visits = [];
  let reads = 0;
  const { show, active, layer, panel } = markers(t, {
    onWarpToCase: id => visits.push(id), resolveLc() { reads++; return null; }
  });
  const pointer = (type, x = 292, id = 1) => Object.assign(new Event(type), {
    pointerType: 'touch', clientX: x, clientY: 152, pointerId: id, isPrimary: id === 1, button: 0
  });
  show([h], false, 0);
  const [button] = active();
  const click = (detail = 1) => button.events.click({ detail, stopPropagation() {} });
  const down = () => layer.events.pointerdown(pointer('pointerdown'));
  const send = (...args) => document.dispatchEvent(pointer(...args));
  button.events.pointermove({ pointerType: 'touch', buttons: 0 });
  down();
  send('pointermove', 300);
  send('pointerup');
  click();
  down();
  send('pointerup', 298);
  click();
  down();
  send('pointerdown', 293, 2);
  send('pointerup');
  click();
  down();
  send('pointercancel');
  click();
  assert.deepEqual(visits, []);
  assert.equal(reads, 0);
  down();
  send('pointerup', 294);
  click();
  click();
  assert.deepEqual(visits, [h.caseObj.id]);
  assert.equal(reads, 0);
  show([h]);
  button.matches = s => s === ':focus-visible';
  button.events.focus();
  assert.equal(panel.role, 'region');
  assert.equal(panel.querySelector('.pin-fly').textContent, 'Fly to star');
  assert.equal(reads, 1);
  click(0);
  assert.equal(panel.hidden, true);
  assert.deepEqual(visits, [h.caseObj.id, h.caseObj.id]);
  show([h]);
  button.events.pointermove({ pointerType: 'mouse', buttons: 0 });
  panel.querySelector('.pin-fly').events.click({ detail: 1, stopPropagation() {} });
  assert.equal(panel.hidden, true);
  assert.deepEqual(visits, [h.caseObj.id, h.caseObj.id, h.caseObj.id]);
});

test('A projected Gaia source needs no spare label, and the film view restricts selection', t => {
  const h = star(97, 300, 160, .5);
  const visits = [];
  const { pins, show, active } = markers(t, { onWarpToCase: id => visits.push(id) });
  show([h], true);
  assert.equal(pins.pointAtStar(300, 160, true), false);
  const full = Array.from({ length: 8 }, (_, i) =>
    star(100 + i, 100 + 240 * (i % 4), i < 4 ? 88 : 276, .2, 'showcase'));
  show([...full, h]);
  assert.equal(active().length, 8);
  assert.ok(active().every(button => button.dataset.object !== h.caseObj.id));
  assert.equal(pins.pointAtStar(300, 160, true), true);
  assert.equal(pins.pointAtStar(300, 160, true), false);
  assert.deepEqual(visits, [h.caseObj.id]);
  assert.deepEqual(active(), []);
});

test('The Sun and Solar System bodies still show information before a flight', t => {
  const log = [];
  const { pins, active, panel } = markers(t, {
    onWarpToCase: id => log.push('case ' + id), onFreeStop: id => log.push(id)
  });
  const sun = { visible: true, x: 320, y: 205 };
  pins.cosmos([], sun, [], 1, true);
  for (const [i, key] of ['solar', 'mars'].entries()) {
    if (i) pins.solar([{ ...sun, id: key, name: 'Mars', kind: 'planet', stopKey: key }]);
    const [button] = active();
    button.events.click({ detail: 1, stopPropagation() {} });
    assert.equal(panel.role, 'dialog');
    assert.equal(button['aria-expanded'], 'true');
    assert.equal(log.length, i);
    panel.querySelector('.pin-fly').events.click();
    assert.equal(log[i], key);
  }
});
