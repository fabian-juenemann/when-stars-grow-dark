import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeyLetters, flightKey, likelyLetters } from '../src/flight-keys.js';

const FRENCH = { KeyW: 'z', KeyA: 'q', KeyS: 's', KeyD: 'd', KeyQ: 'a' }, DVORAK = { KeyW: ',', KeyA: 'a', KeyS: 'o', KeyD: 'e', KeyQ: "'" };

test('The flight follows the place of a key and not its letter', () => {
  for (const layout of [FRENCH, DVORAK, { KeyW: 'ц', KeyA: 'ф', KeyS: 'ы', KeyD: 'в', KeyQ: 'й' }])
    for (const [code, key] of Object.entries(layout)) assert.equal(flightKey({ code, key }), code.at(-1).toLowerCase(), key);
  assert.equal(flightKey({ code: 'KeyW', key: 'W' }), 'w', 'Shift changes nothing');
  assert.equal(flightKey({ code: 'KeyZ', key: 'w' }), '', 'The letter w of a French keyboard lies elsewhere');
  assert.equal(flightKey({ code: '', key: 'w' }), 'w', 'A key that does not tell its place counts by its letter');
  assert.equal(flightKey({ key: 'S' }), 's');
  for (const key of ['ArrowUp', ' ', 'Shift', 'e']) assert.equal(flightKey({ code: 'Other', key }), key.toLowerCase());
});

test('The language is a first guess', () => {
  const row = language => ['w', 'a', 's', 'd'].map(place => likelyLetters(language)[place]).join('');
  for (const language of ['fr', 'fr-FR', 'fr-BE', 'nl-BE']) assert.equal(row(language), 'ZQSD', language);
  for (const language of ['de-DE', 'en-GB', 'fr-CA', 'fr-CH', 'nl-NL', '', undefined]) assert.equal(row(language), 'WASD', language);
});

test('A browser that knows the keyboard names its letters', async () => {
  const keys = createKeyLetters({ target: new EventTarget(), nav: { language: 'en-GB', keyboard: { getLayoutMap: async () => new Map(Object.entries(FRENCH)) } } });
  let told = 0;
  keys.onChange(() => told++);
  await keys.ready;
  assert.equal(keys.of('wasd'), 'ZQSD');
  assert.equal(keys.of('q'), 'A');
  assert.ok(told > 0);
  const node = { dataset: { keys: 'wasd' } };
  keys.label({ querySelectorAll: () => [node] });
  assert.equal(node.textContent, 'ZQSD');
});

test('Any other browser learns from the first press', async () => {
  const target = new EventTarget(), keys = createKeyLetters({ target, nav: { language: 'en-US' } });
  await keys.ready;
  assert.equal(keys.of('wasd'), 'WASD');
  const press = (code, key, more) => target.dispatchEvent(Object.assign(new Event('keydown'), { code, key, ...more }));
  press('KeyW', 'z', { ctrlKey: true });
  assert.equal(keys.of('w'), 'W', 'A shortcut says nothing');
  for (const [code, key] of Object.entries(DVORAK)) press(code, key);
  press('KeyS', 'Dead');
  press('Space', ' ');
  assert.equal(keys.of('wasd'), ',AOE');
});

test('A browser that refuses the question keeps the guess', async () => {
  const keys = createKeyLetters({ target: new EventTarget(), nav: { language: 'fr-FR', keyboard: { getLayoutMap: async () => { throw new Error('no'); } } } });
  await keys.ready;
  assert.equal(keys.of('wasd'), 'ZQSD');
});
