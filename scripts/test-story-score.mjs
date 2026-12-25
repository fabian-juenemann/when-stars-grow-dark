// node --test scripts/test-story-score.mjs
// The sentences, scenes and pieces of music of the Story, without a browser or network.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { musicChapter } from '../src/story-score.js';

const root = new URL('../', import.meta.url);
const story = JSON.parse(readFileSync(new URL('data/narration.json', root)));
const { cuesStory: cues, scenes, acts, music, duration } = story;

test('Every sentence has its own sound file, fits between its neighbours and reads without we or our', () => {
  assert.ok(cues.length > 40);
  for (const [i, cue] of cues.entries()) {
    assert.ok(cue.start >= (cues[i - 1]?.end ?? 0) - .02 && cue.end > cue.start && cue.end < duration, cue.id);
    // Every file keeps one bit rate, 192 or 128 kbit in a second, so its size gives the length of the sentence.
    const path = new URL('audio/' + cue.audio, root), head = readFileSync(path).subarray(0, 4), rate = { 0xb: 192, 0x9: 128 }[head[2] >> 4];
    assert.ok(head[0] === 0xff && rate, cue.id + ' has a bit rate of its own');
    const seconds = statSync(path).size / (rate * 125);
    assert.ok(Math.abs(seconds - (cue.end - cue.start)) < .06, cue.id + ' is ' + seconds + ' s long');
    assert.ok(cue.lufs > -34 && cue.lufs < -24, cue.id);
    assert.doesNotMatch(cue.subtitle, /\b(I|me|my|we|us|our)\b/);
    assert.doesNotMatch(cue.subtitle, /[\u2013\u2014]/);
  }
});

test('The scenes and chapters rise from the beginning to the end, and every chapter opens with a scene', () => {
  assert.equal(scenes.length, 12);
  assert.ok(scenes.every((s, i) => i ? s > scenes[i - 1] : s === 0));
  assert.equal(acts.length, 7);
  for (const [i, act] of acts.entries()) {
    assert.ok(scenes.includes(act.start), act.id);
    assert.equal(act.end, acts[i + 1]?.start ?? duration);
  }
});

test('The music changes with its scene, a little earlier at a higher speed, and the same way after a jump', () => {
  const piece = { wonder: 0, precision: 2, stellarAwe: 5 };
  assert.deepEqual(music.map(m => m[1]), ['wonder', 'precision', 'stellarAwe', 'wonder']);
  for (const [i, [start, key]] of music.entries()) {
    if (!i) { assert.equal(musicChapter(0, 0, 'story', 1, 4.5, music), 0); continue; }
    assert.ok(scenes.includes(start));
    for (const rate of [1, 1.5, 2]) {
      assert.equal(musicChapter(start - 4.5 * rate - .01, 3, 'story', rate, 4.5, music), piece[music[i - 1][1]]);
      assert.equal(musicChapter(start - 4.5 * rate + .01, 3, 'story', rate, 4.5, music), piece[key]);
    }
  }
});
