// node --test scripts/test-story-score.mjs
// Exercise the transport and original music cues without a browser or network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { storyTiming } from './story-timing.mjs';
import { OUTWARD_START, OUTWARD_END, OUTWARD_SECONDS, OUTWARD_RATE, OUTWARD_PEAKS,
  outwardFrame, outwardProgress } from '../src/solar-clock.js';
import {
  STORY_END, STORY_SPANS, STORY_TAIL, storyPace, storySeconds, filmSeconds, musicChapter
} from '../src/story-score.js';

const near = (x, y) => assert(Math.abs(x - y) < 1e-7, x + ' differs from ' + y);

test('Cue slots match narration, track the live voice and reach the closing shot', () => {
  const { cuesStory } = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url)));
  assert.deepEqual(STORY_SPANS.map(row => row.slice(0, 3)), cuesStory.map(c => [c.id, c.start, c.end]));
  for (const [id, start, end, a, b] of STORY_SPANS) {
    near(storyPace(id), (end - start) / (b - a));
    near(storySeconds((start + end) / 2), (a + b) / 2);
    near(storySeconds((start + end) / 2, id, .875), a + .875);
    near(storySeconds(end, id, 1000), b);
  }
  near(STORY_END, 541.617);
  near(STORY_END + STORY_TAIL, 544.817);
  near(storySeconds(270), STORY_END);
  near(storySeconds(270, null, null, 99), STORY_END + STORY_TAIL);
  let seconds = 0;
  for (let i = 0; i <= 27000; i++) {
    const next = storySeconds(i / 100);
    assert(next >= seconds && Number.isFinite(next));
    near(filmSeconds(next), i / 100);
    seconds = next;
  }
});

test('The outer flight can be scrubbed in seconds even around Gaia and the next act', () => {
  const start = storySeconds(OUTWARD_START);
  near(OUTWARD_START, 69.6);
  near(OUTWARD_END, 70);
  near(OUTWARD_SECONDS, 30);
  near(start, 176.733);
  near(storySeconds(OUTWARD_END) - start, OUTWARD_SECONDS);
  for (let frame = 0; frame <= OUTWARD_SECONDS * 60; frame++) {
    const seconds = frame / 60;
    const t = filmSeconds(start + seconds);
    near(t, OUTWARD_START + seconds * OUTWARD_RATE);
    near(outwardProgress(t), seconds / OUTWARD_SECONDS);
    near(storySeconds(t), start + seconds);
  }
  assert.equal(OUTWARD_PEAKS.length, 7);
  for (const [i, offset] of OUTWARD_PEAKS.entries()) {
    assert(offset > (OUTWARD_PEAKS[i - 1] ?? 0) && offset < OUTWARD_SECONDS);
    near(outwardProgress(filmSeconds(start + offset)), offset / OUTWARD_SECONDS);
  }
  for (const rate of [1, 1.5, 2]) {
    const step = rate / 60;
    let t = OUTWARD_START;
    for (let frame = 1; frame <= OUTWARD_SECONDS / step; frame++) {
      t = outwardFrame(t, t + step, step);
      near(storySeconds(t), start + frame * step);
    }
    near(t, OUTWARD_END);
    const fade = start + OUTWARD_SECONDS - 4.5 * rate;
    assert.equal(musicChapter(filmSeconds(fade - .01), 1, 'story', rate), 1);
    assert.equal(musicChapter(filmSeconds(fade + .01), 1, 'story', rate), 2);
  }
  near(filmSeconds(-1), 0);
  near(filmSeconds(STORY_END + STORY_TAIL), 270);
});

test('the eight guided takes and the original recordings agree with the live transport',()=>{
  const plan=storyTiming();
  assert.equal(plan.filmEndSeconds,STORY_END);
  assert.deepEqual(plan.cues.map(c=>[c.id,c.filmStart,c.filmEnd,c.start,c.slotEnd]),STORY_SPANS);
});

test('the original music changes at the same performance time when returning from a seek',()=>{
  for(const [stamp,act,stem] of [[70,1,2],[194,4,5]]){
    const t=storySeconds(stamp);
    for(const speed of [1,1.5,2]){
      const lead=4.5*speed;
      assert.equal(musicChapter(filmSeconds(t-lead-.01),act,'story',speed),act);
      assert.equal(musicChapter(filmSeconds(t-lead+.01),act,'story',speed),stem);
    }
  }
});
