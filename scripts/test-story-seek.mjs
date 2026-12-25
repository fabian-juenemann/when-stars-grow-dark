// node --test scripts/test-story-seek.mjs
// Exercise the real transport listener with no browser, renderer or audio.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { bindStorySeek, createStoryTransport } = await import('../src/hud.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;
const { acts, duration } = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url), 'utf8'));

function fixture(time = duration / 2, narrow = true, integrated = false) {
  const doc = new EventTarget(), view = new EventTarget();
  doc.defaultView = view;
  view.matchMedia = () => ({ matches: narrow });
  doc.createElement = () => Object.assign(new EventTarget(), {
    dataset: {}, children: [], attrs: {}, style: { setProperty(name, value) { this[name] = value; } },
    setAttribute(name, value) { this.attrs[name] = value; },
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); },
    replaceChildren() { this.children = []; }
  });
  let captured;
  const calls = [], classes = new Set(), transport = doc.createElement();
  transport.classList = { add: name => classes.add(name), remove: name => classes.delete(name) };
  const seek = Object.assign(doc.createElement(), {
    ownerDocument: doc, value: String(time), max: String(duration), step: '0.05',
    getBoundingClientRect: () => ({ left: 110, right: 198, width: 88 }),
    setPointerCapture(id) { captured = id; },
    hasPointerCapture(id) { return id === captured; },
    releasePointerCapture() { captured = undefined; }
  });
  const actNav = Object.assign(doc.createElement(), { getBoundingClientRect: () => ({ left: 10, right: 310, width: 300 }) });
  const elements = { seek, actNav, transport, railTicks: doc.createElement(), railFill: doc.createElement(),
    clockNow: doc.createElement(), clockEnd: doc.createElement() };
  Object.assign(elements.clockNow, {
    setPointerCapture: seek.setPointerCapture,
    hasPointerCapture: seek.hasPointerCapture,
    releasePointerCapture: seek.releasePointerCapture
  });
  const controller = integrated ? createStoryTransport(elements, { acts, duration }, t => calls.push(t)) : null;
  const cancel = controller?.cancel ?? bindStorySeek(elements, acts, () => time, t => calls.push(t));
  const send = (type, x, properties, node = seek) => {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x
    }, properties);
    node.dispatchEvent(event);
    return event;
  };
  return {
    clockDrag: (type, x, props) => send(type, x, props, elements.clockNow),
    seek, send, calls, view, doc, cancel, controller, elements, advance: t => { time = t; },
    preview: () => classes.has('seeking') ? transport.children[0] : null,
    clean() {
      assert.equal(captured, undefined);
      assert.equal(classes.size, 0);
      assert(transport.children.length <= 1);
    }
  };
}


// The chapter of the second that the readout shows.
function chapter(f) {
  const [m, s] = f.elements.clockNow.textContent.split(':').map(Number), act = acts.findLast(a => a.start <= 60 * m + s + 1e-6);
  return act.num + ' ' + act.short;
}
function live(time, narrow = true) {
  const f = fixture(time, narrow, true);
  f.controller.update(time);
  return f;
}
const close = (x, y) => assert(Math.abs(x - y) < 1e-7, x + ' differs from ' + y);
const clock = seconds => {
  const n = Math.floor(seconds);
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
};

test('The rail, time readout and all chapter marks share the clock of the film', () => {
  const f = live(69.8);
  const el = f.elements;
  assert.equal(+f.seek.max, duration);
  assert.equal(f.seek.step, 'any');
  assert.equal(el.clockEnd.textContent, clock(Math.round(duration)));
  assert.equal(el.clockEnd.hidden, true);
  assert.equal(el.clockNow.title, 'Drag to seek');
  assert.equal(el.clockNow.textContent, '1:09');
  assert.match(f.seek.attrs['aria-valuetext'], new RegExp(acts.findLast(a => a.start <= 69.8).short + '$'));
  assert.equal(el.railFill.style.transform, 'scaleX(' + (69.8 / duration).toFixed(4) + ')');
  assert.equal(el.railTicks.children.length, acts.length - 1);
  acts.slice(1).forEach((act, i) => close(parseFloat(el.railTicks.children[i].style.left), act.start / duration * 100));
  assert.equal(el.actNav.children.length, acts.length);
  for (const [i, chip] of el.actNav.children.entries()) {
    assert.ok(chip.title.startsWith(clock(acts[i].start)));
    chip.dispatchEvent(new Event('click'));
  }
  assert.deepEqual(f.calls, acts.map(a => a.start));
  f.controller.update(duration);
  assert.equal(el.clockNow.textContent, el.clockEnd.textContent);
  assert.equal(el.railFill.style.transform, 'scaleX(1.0000)');
});

test('Native input, short taps and mouse clicks reach the same second', () => {
  const target = 213.7, x = 110 + 88 * target / duration;
  const f = live(10);
  f.send('pointerdown', x, { pointerType: 'mouse' });
  f.send('pointerup', x, { pointerType: 'mouse' });
  f.send('pointerdown', x);
  f.send('pointerup', x);
  f.seek.value = String(target);
  f.send('input');
  assert.equal(f.calls.length, 3);
  for (const t of f.calls) close(t, target);
  f.clean();
});

test('A moving touch previews the chapter without seeking and commits only on release', () => {
  const f = live(10), target = acts[4].start + 2, x = 110 + 88 * target / duration;
  f.send('pointerdown', 154);
  f.send('pointermove', x);
  assert.equal(f.preview().textContent, acts[4].num + ' ' + acts[4].short);
  assert.equal(f.elements.clockNow.textContent, clock(target));
  assert.equal(f.calls.length, 0);
  f.controller.update(16);
  assert.equal(f.elements.clockNow.textContent, clock(target));
  f.send('pointerup', x);
  close(f.calls[0], target);
  assert.equal(f.calls.length, 1);
  f.clean();
});

test('Keyboard steps and global skips use seconds and stop at both ends', () => {
  const base = 69.8, f = live(base);
  for (const delta of [-5, 5]) close(f.controller.shift(base, delta), base + delta);
  const keys = [['ArrowRight', base + .05], ['ArrowUp', base + .1], ['PageUp', base + 5.1],
    ['ArrowLeft', base + 5.05], ['PageDown', base + .05], ['ArrowDown', base], ['Home', 0], ['End', duration]];
  for (const [key, expected] of keys) {
    assert.ok(f.send('keydown', 0, { key }).defaultPrevented);
    close(f.calls.at(-1), expected);
    close(Number(f.seek.value), expected);
  }
  assert.equal(f.calls.length, keys.length);
  close(f.controller.shift(0, -5), 0);
  close(f.controller.shift(duration, 5), duration);
  assert(!f.send('keydown', 0, { key: 'ArrowRight', ctrlKey: true }).defaultPrevented);
  assert.equal(f.calls.length, keys.length);
});

test('Dragging near the playhead preserves its origin and commits once on release', () => {
  const f = fixture();
  assert(f.send('pointerdown', 161).defaultPrevented);
  assert(f.send('touchstart', 161).defaultPrevented);
  f.send('pointermove', 163);
  assert.equal(f.preview(), null);
  f.send('pointermove', 190);
  assert.equal(f.preview().attrs['aria-hidden'], 'true');
  f.send('pointermove', 161);
  assert.equal(f.elements.clockNow.textContent, clock(duration / 2));
  assert.equal(f.preview().textContent, chapter(f));
  assert.equal(f.elements.railTicks.style['--at'], '50%');
  f.advance(137);
  f.send('input');
  assert.deepEqual(f.calls, []);
  f.send('pointerup', 161);
  f.send('lostpointercapture');
  assert.deepEqual(f.calls, [duration / 2]);
  f.clean();
});

test('Both edges are reachable with a continuous drag from a short rail', () => {
  const f = fixture(194);
  for (const [end, target] of [[-5, 0], [325, duration]]) {
    f.send('pointerdown', 174);
    const samples = [];
    for (let x = 0; x <= 320; x += 2) {
      f.send('pointermove', x);
      samples.push(parseFloat(f.elements.railTicks.style['--at']));
    }
    assert.equal(samples[0], 0);
    assert.equal(samples.at(-1), 100);
    assert(samples.every((v, i) => !i || v >= samples[i-1]));
    assert(samples.every((v, i) => !i || v - samples[i-1] < 3));
    f.send('pointerup', end);
    assert.equal(f.calls.at(-1), target);
    f.clean();
  }
  assert.deepEqual(f.calls, [0, duration]);
});

test('The preview shows the selected chapter and matches the released time', () => {
  const f = fixture();
  f.send('pointerdown', 154);
  f.send('pointermove', 177);
  const stamp = f.elements.clockNow, title = f.preview();
  assert.equal(title.textContent, chapter(f));
  const [minutes, seconds] = stamp.textContent.split(':').map(Number);
  f.send('pointerup', 177);
  assert.equal(Math.floor(f.calls[0]), 60 * minutes + seconds);
  f.clean();
});

test('A tap on the original timeline is still an absolute seek', () => {
  const f = fixture(30);
  f.send('pointerdown', 176);
  f.send('pointerup', 177);
  assert.deepEqual(f.calls, [duration * .75]);
  f.clean();
});

test('Aborted drags use the running time, leave no preview and issue no seek', () => {
  const f = fixture();
  for (const stop of [
    () => f.send('pointercancel'), () => f.send('lostpointercapture'), f.cancel,
    () => f.view.dispatchEvent(new Event('resize')), () => f.view.dispatchEvent(new Event('blur')),
    () => f.doc.dispatchEvent(new Event('visibilitychange')), () => f.doc.dispatchEvent(new Event('keydown'))
  ]) {
    f.send('pointerdown', 154);
    f.send('pointermove', 252);
    assert(f.preview());
    f.advance(140);
    stop();
    f.send('pointerup', 252);
    assert.equal(f.seek.value, '140');
    assert.deepEqual(f.calls, []);
    f.clean();
  }
  f.send('input');
  assert.deepEqual(f.calls, [140]);
});

test('Mouse, touch and pen preview once and retain native assistive input', () => {
  for (const [narrow, pointerType] of [[true, 'mouse'], [false, 'touch'], [true, 'pen']]) {
    const f = fixture(duration / 5, narrow); // far enough from the finger that it does not take hold of the playhead
    assert(f.send('pointerdown', 118, { pointerType }).defaultPrevented);
    f.send('pointermove', 154, { pointerType });
    assert.ok(f.preview());
    assert.deepEqual(f.calls, []);
    f.send('pointerup', 154, { pointerType });
    f.seek.value = '80.05';
    f.send('input');
    assert.deepEqual(f.calls, [duration / 2, 80.05]);
    f.clean();
  }
});

test('The same clock is directly draggable, including a tap and cancellation', () => {
  for (const pointerType of ['touch', 'pen', 'mouse']) {
    const f = live(69.8);
    const drag = (type, x) => f.clockDrag(type, x, { pointerType });
    const origin = 69.8;
    drag('pointerdown', 82);
    drag('pointerup', 82);
    assert.deepEqual(f.calls, []);
    drag('pointerdown', 82);
    drag('pointermove', 46);
    close(Number(f.seek.value), origin / 2);
    assert.equal(f.elements.clockNow.textContent, clock(origin / 2));
    assert(!/[0-9]:[0-9]/.test(f.preview().textContent));
    f.controller.update(70);
    drag('pointercancel', 46);
    assert.equal(f.elements.clockNow.textContent, clock(70));
    assert.deepEqual(f.calls, []);
    f.clean();
    drag('pointerdown', 82);
    drag('pointermove', 196);
    const half = (70 + duration) / 2;
    assert.equal(f.elements.clockNow.textContent, clock(half));
    drag('pointerup', 196);
    close(f.calls[0], half);
    assert.equal(f.calls.length, 1);
    f.clean();
  }
});

test('A second finger cannot move or release the active pointer', () => {
  const f = fixture();
  f.send('pointerdown', 154);
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    f.send(type, 307, { pointerId: 8, isPrimary: false });
  }
  assert.deepEqual(f.calls, []);
  assert.equal(f.preview(), null);
  f.send('pointerup', 154);
  assert.deepEqual(f.calls, [duration / 2]);
  f.clean();
});
