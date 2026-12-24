import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { starCue, spokenLine } from '../src/star-voice.js'; import { faults } from './pack-star-voices.mjs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8'), json = path => JSON.parse(read(path));
const voices = json('data/star-voices.json').stars, manifest = json('audio/manifest.json'), stars = json('data/walkable_1914_public.json').stars, finds = new Set(stars.filter(s => s.is_showcase).map(s => s.source_id));

test('Every recording belongs to a find, is shipped, and stands in the list that the player reads', () => {
  const ids = Object.keys(voices); assert.ok(ids.length > 0 && ids.length <= finds.size);
  assert.deepEqual(readdirSync(new URL('../audio/', import.meta.url)).filter(f => f.startsWith('star_')).sort(), ids.map(id => `star_${id}.mp3`).sort());
  for (const id of ids) { const { audio } = starCue(id, voices[id]); assert.ok(finds.has(id), id); assert.ok(manifest.files.includes(audio), id); assert.equal(manifest.durations[audio], voices[id].seconds); assert.ok(Number.isFinite(voices[id].lufs), id); }
  assert.equal(manifest.files.filter(f => f.startsWith('star_')).length, ids.length); assert.equal(new Set(manifest.files).size, manifest.files.length);
});

test('The length in the list is the length of the recording', () => { // 128 kbit/s are 16 bytes for each millisecond
  for (const [id, { seconds }] of Object.entries(voices)) assert.ok(Math.abs(readFileSync(new URL(`../audio/star_${id}.mp3`, import.meta.url)).length / 16000 - seconds) < .4, id);
});

test('The words below the picture are the sentence that is spoken', () => {
  const lines = [[.1, 2, 'One.'], [2.6, 9, 'Two.'], [9.2, 12, 'Three.']];
  assert.deepEqual([0, 1.9, 2.3, 2.6, 8.9, 9.1, 9.2, 40].map(s => spokenLine(lines, s)[0]), ['One.', 'One.', 'One.', 'Two.', 'Two.', 'Two.', 'Three.', 'Three.']);
  assert.equal(spokenLine(lines, 0)[1], 0); assert.ok(Math.abs(spokenLine(lines, 5.8)[1] - .5) < 1e-9); assert.equal(spokenLine(lines, 40)[1], .999);
  for (const [id, told] of Object.entries(voices)) { let last = 0; for (const [start, end, words] of told.lines) { assert.ok(start >= last && end > start && end <= told.seconds && words.trim(), id); last = end; } assert.equal(starCue(id, told).subtitle, told.lines.map(l => l[2]).join(' ')); }
});

test('A list with a mistake does not go in', () => {
  const star = { source_id: '7', is_showcase: true, showcase_index: 3 }, good = { source_id: '7', find: 3, seconds: 5, lufs: -28, text: 'One. Two.', sentences: [{ start: 0, end: 2, text: 'One.' }, { start: 2.2, end: 5, text: 'Two.' }] };
  assert.deepEqual(faults([good], [star]), []);
  for (const [change, words] of [[{ source_id: '8' }, /no find/], [{ find: 4 }, /is find 3/], [{ lufs: undefined }, /no loudness/], [{ text: 'One.' }, /not the text/], [{ seconds: 4 }, /out of order/]]) assert.match(faults([{ ...good, ...change }], [star]).join(), words);
  assert.match(faults([good, good], [star]).join(), /twice/); assert.match(faults([good], [star], () => false).join(), /no recording/);
});

test('Only a star with a recording of its own speaks, and its words stand below only while they are spoken', () => {
  const main = read('src/main.js'), at = main.indexOf('delete narration.caseCues[s.id];'); assert.ok(at > 0 && main.indexOf('= starCue(s.id, voices.stars[s.id])') > at);
  assert.match(read('src/engine.js'), /words = cc\?\.lines \? '' :/); assert.ok(existsSync(new URL('../data/star-voices.json', import.meta.url)));
});
