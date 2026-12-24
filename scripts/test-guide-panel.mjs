// The guide closes when a visitor chooses something else. It stays when the app itself opens or folds the panel about the view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const hud = readFileSync(new URL('../src/hud.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const from = hud.indexOf("  document.addEventListener('click', ev => {\n    if (!isExploreIntroOpen()"), to = hud.indexOf('}, { capture: true });', from);

test('only a choice of the visitor closes the guide', () => {
  assert.ok(from > 0 && to > from);
  let listen = null, closed = 0;
  new Function('document', 'isExploreIntroOpen', 'eiEl', 'hideExploreIntro', hud.slice(from, to) + '}, { capture: true });')(
    { addEventListener: (name, fn) => { listen = fn; } }, () => true, { contains: node => node.inside }, () => closed++);
  const press = (id, isTrusted, inside = false) => { closed = 0; listen({ isTrusted, target: { inside, closest: list => list.split(',').some(s => s.trim() === '#' + id) } }); return closed; };
  assert.equal(press('viewInfoBtn', false), 0, 'The panel that opens by itself leaves the guide alone');
  assert.equal(press('viewInfoBtn', true), 1, 'A press on the same button closes it');
  assert.equal(press('btnFull', false), 1, 'A control that a key presses closes it as before');
  assert.equal(press('btnCc', true), 1);
  assert.equal(press('view', true), 0, 'The sky stays free for practice');
  assert.equal(press('btnEiRoutes', true, true), 0, 'A press inside the guide');
});
