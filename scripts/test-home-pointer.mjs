// Run node --test scripts/test-home-pointer.mjs without a browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { placeHomePointer } from '../src/home-pointer.js';

const page = { cx: 640, cy: 400, side: 580, top: 70, bottom: 660, tag: { left: 940, right: 1330, bottom: 100 } };
const card = { left: 860, right: 1340, top: 330, bottom: 690 };
const inside = (p, c) => p.x > c.left && p.x < c.right && p.y > c.top && p.y < c.bottom;

test('a pointer that nothing covers stays where the camera placed it', () => {
  const at = placeHomePointer({ ...page, cards: [card] }, { x: 500, y: 300, onScreen: true });
  assert.deepEqual(at, { x: 500, y: 300, edge: false });
});

test('the pointer never covers an open card and keeps its bearing', () => {
  let covered = 0;
  for (let k = 0; k < 720; k++) {
    const a = k * Math.PI / 360, target = { x: 640 + Math.cos(a) * 1500, y: 400 + Math.sin(a) * 1500, onScreen: false };
    if (inside(placeHomePointer(page, target), card)) covered++;
    const at = placeHomePointer({ ...page, cards: [card] }, target);
    assert.ok(!inside(at, card), 'angle ' + k / 2);
    assert.ok(at.edge);
    assert.ok(Math.abs(Math.sin(Math.atan2(at.y - 400, at.x - 640) - a)) < 1e-9, 'bearing ' + k / 2);
    assert.ok(Math.cos(Math.atan2(at.y - 400, at.x - 640) - a) > 0, 'side ' + k / 2);
  }
  assert.ok(covered > 50, 'without the card list the pointer lies on it');
});

test('a card that hangs from the top of a phone leaves the row below it', () => {
  for (const [page, card] of [
    [{ cx: 195, cy: 422, side: 120, top: 96, bottom: 700, tag: { left: 0, right: 0, bottom: 0 } }, { left: -40, right: 430, top: 44, bottom: 465 }],
    [{ cx: 333, cy: 187, side: 260, top: 90, bottom: 300, tag: { left: 0, right: 0, bottom: 0 } }, { left: -40, right: 700, top: 40, bottom: 247 }]
  ]) for (let k = 0; k < 360; k++) {
    const a = k * Math.PI / 180;
    const at = placeHomePointer({ ...page, cards: [card] }, { x: page.cx + Math.cos(a) * 900, y: page.cy + Math.sin(a) * 900, onScreen: false });
    assert.ok(!inside(at, card), 'angle ' + k);
    assert.ok(at.y >= page.top && at.y <= page.bottom, 'angle ' + k);
  }
});

test('a card over the middle of a phone leaves the row above it', () => {
  const phone = { cx: 196, cy: 426, side: 120, top: 90, bottom: 760, tag: { left: 0, right: 0, bottom: 0 } };
  const low = { left: -40, right: 430, top: 410, bottom: 800 };
  for (let k = 0; k < 360; k++) {
    const a = k * Math.PI / 180;
    const at = placeHomePointer({ ...phone, cards: [low] }, { x: 196 + Math.cos(a) * 900, y: 426 + Math.sin(a) * 900, onScreen: false });
    assert.ok(!inside(at, low), 'angle ' + k);
    assert.ok(at.y >= phone.top && at.y <= phone.bottom && Math.abs(at.x - 196) <= phone.side + 1e-9);
  }
});
