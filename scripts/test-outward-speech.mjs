// Run with node --test scripts/test-outward-speech.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DocAudio } from '../src/audio.js';
import { BufferedNarration } from '../src/narration.js';
import { SOLAR_LINE, SOLAR_RATE, OUTWARD_LINE, OUTWARD_START, OUTWARD_END,
  OUTWARD_RATE, OUTWARD_SECONDS, outwardFrame } from '../src/solar-clock.js';

const inner = { id: SOLAR_LINE, start: 29.5, end: 42.2, audio: 's02_01_story.mp3' };
const outer = { id: OUTWARD_LINE, start: OUTWARD_START, end: OUTWARD_END, audio: 's02_05_story.mp3' };
const gaia = { id: 's02_04', start: 63.2, end: OUTWARD_START, audio: 's02_04_story.mp3' };
const timeAt = seconds => OUTWARD_START + seconds * OUTWARD_RATE;
const tick = () => new Promise(resolve => setImmediate(resolve));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' differs from ' + b);

class Media extends EventTarget {
  currentTime = 0;
  duration = 29.8;
  readyState = 4;
  paused = true;
  ended = false;
  preservesPitch = false;
  async play() { this.paused = false; }
  pause() { this.paused = true; }
  load() {}
  removeAttribute() {}
}

function fixture(t) {
  const prior = globalThis.Audio;
  globalThis.Audio = Media;
  t.mock.method(globalThis, 'fetch', async url => ({ ok: true, arrayBuffer: async () => url }));
  const audio = new DocAudio();
  const gain = () => ({ connect() {}, disconnect() {}, gain: { setTargetAtTime() {} } });
  audio._appleTouch = true;
  audio.enabled = true;
  audio.lastMode = 'film';
  audio.musicEnabled = audio.sfxEnabled = false;
  audio.durations = { [inner.audio]: 27.42857, [gaia.audio]: 29.84, [outer.audio]: 29.8 };
  audio.available = new Set(Object.keys(audio.durations));
  audio.ctx = {
    currentTime: 0, state: 'running', createGain: gain,
    decodeAudioData: async url => ({ duration: audio.durations[url.split('/').pop()] || 29.8 }),
    createBufferSource: () => ({ connect() {}, start() {}, stop() {}, disconnect() {} })
  };
  for (const bus of ['voiceBus', 'bedGain', '_cueGain', '_sideGain', '_voiceDip', '_musicLowShelf',
    '_musicAirShelf', '_musicLp', '_musicHp']) audio[bus] = gain();
  t.after(() => {
    audio.dispose();
    if (prior) globalThis.Audio = prior;
    else delete globalThis.Audio;
  });
  return audio;
}

test('A prepared outward take starts once at the Gaia cut and is silent before Act 3', async t => {
  const a = fixture(t);
  a.update({ time: gaia.start, cue: gaia, nextCue: outer });
  await tick();
  const previous = a.voiceEl;
  a.ctx.currentTime = 29.82;
  assert.equal(a.getFilmTimeScale(gaia, gaia.end - .03), 0);
  a.ctx.currentTime = 29.85;
  assert.ok(previous.ended);
  assert.equal(a.getFilmTimeScale(gaia, gaia.end - .03), 1);
  a.update({ time: timeAt(.04), cue: outer });
  await tick();
  assert.equal(a.activeCueId, outer.id);
  assert.ok(a.voiceEl instanceof BufferedNarration);
  near(a.voiceEl.currentTime, 0);
  assert.deepEqual(fetch.mock.calls.map(c => c.arguments[0]), ['./audio/' + gaia.audio, './audio/' + outer.audio]);
  a.ctx.currentTime += 29.81;
  assert.ok(a.voiceEl.ended);
  a.update({ time: OUTWARD_END });
  assert.equal(a.voiceEl, null);
});

for (const rate of [1, 1.5, 2]) {
  test('One outward pass at speed ' + rate + ' follows the voice through the final six seconds', async t => {
    const a = fixture(t);
    const dt = 1 / 60;
    let time = OUTWARD_START;
    a.update({ time, rate, cue: outer });
    await tick();
    const el = a.voiceEl;
    assert.equal(el instanceof BufferedNarration, rate === 1);
    if (rate !== 1) assert.ok(el.preservesPitch);
    for (let frame = 1; frame <= Math.round(OUTWARD_SECONDS / (rate * dt)); frame++) {
      a.ctx.currentTime = frame * dt;
      if (rate !== 1) {
        el.currentTime = Math.min(el.duration, a.ctx.currentTime * el.playbackRate);
        el.ended = el.currentTime >= el.duration;
      }
      const scale = a.getFilmTimeScale(outer, time, dt);
      assert.equal(scale, 1);
      const clock = el.ended ? null : a.voiceClock(dt);
      time = outwardFrame(time, time + rate * dt, rate * dt, clock, scale === 0);
      a.update({ time, rate, cue: time < OUTWARD_END ? outer : null });
    }
    near(time, OUTWARD_END);
    near(a.ctx.currentTime * rate, 30);
    assert.ok(el.ended);
  });
}

test('Seeking in either planetary pass uses recording seconds even without a duration entry', async t => {
  const a = fixture(t);
  delete a.durations[outer.audio];
  a.update({ time: timeAt(19.2), cue: outer });
  await tick();
  near(a.voiceEl.currentTime, 19.2);
  a.stopVoice();
  a.update({ time: timeAt(.13), cue: outer, rate: 1.5 });
  near(a.voiceEl.currentTime, .13);
  a.stopVoice();
  a.update({ time: inner.start + 17 * SOLAR_RATE, cue: inner });
  await tick();
  near(a.voiceEl.currentTime, 17);
  a.stopVoice();
  a.update({ time: inner.start + 25 * SOLAR_RATE, cue: inner });
  await tick();
  near(a.voiceEl.currentTime, 25);
  a.stopVoice();
  a.update({ time: inner.start + 27.58 * SOLAR_RATE, cue: inner });
  await tick();
  assert.equal(a.voiceEl, null);
});

test('Pause, changes of transport and a mute preserve the current shot', async t => {
  const a = fixture(t);
  a.update({ time: timeAt(5), cue: outer });
  await tick();
  a.ctx.currentTime = 2;
  a.update({ time: timeAt(7), cue: outer, paused: true });
  a.ctx.currentTime = 10;
  near(a.voiceEl.currentTime, 7);
  a.update({ time: timeAt(7), cue: outer, rate: 2 });
  near(a.voiceEl.currentTime, 7);
  a.voiceEl.currentTime = 9;
  a.update({ time: timeAt(9), cue: outer });
  await tick();
  near(a.voiceEl.currentTime, 9);
  a.setMix({ voiceEnabled: false });
  assert.equal(a.getFilmTimeScale(outer, timeAt(12)), 1);
  assert.equal(a.voiceEl, null);
  a.setMix({ voiceEnabled: true });
  a.update({ time: timeAt(24), cue: outer });
  await tick();
  near(a.voiceEl.currentTime, 24);
  a.stopVoice();
  a.update({ time: timeAt(29.7), cue: outer });
  assert.equal(a.voiceEl, null);
});

test('A pending decode holds briefly, then joins the moving camera', async t => {
  const a = fixture(t);
  const clip = Promise.withResolvers();
  a.ctx.decodeAudioData = () => clip.promise;
  a.update({ time: timeAt(8), cue: outer });
  await tick();
  for (let i = 0; i < 45; i++) assert.equal(a.getFilmTimeScale(outer, timeAt(8), .05), 0);
  for (let i = 0; i < 10; i++) a.getFilmTimeScale(outer, timeAt(8), .05);
  assert.equal(a.getFilmTimeScale(outer, timeAt(8)), 1);
  a.update({ time: timeAt(10.3), cue: outer });
  clip.resolve({ duration: 29.8 });
  await tick();
  near(a.voiceEl.currentTime, 10.3);
  assert.ok(a.isVoiceSpeaking('film'));
});

test('A native interruption, a retry and missing media cannot block the shot', async t => {
  const a = fixture(t);
  const show = s => a.update({ time: timeAt(s), cue: outer, rate: 1.5 });
  show(4);
  const el = a.voiceEl;
  el.readyState = 1;
  assert.equal(a.getFilmTimeScale(outer, timeAt(4)), 0);
  for (let i = 0; i < 55; i++) a.getFilmTimeScale(outer, timeAt(4), .05);
  assert.equal(a.getFilmTimeScale(outer, timeAt(4)), 1);
  show(5.1);
  el.readyState = 4;
  el.currentTime += .04;
  assert.equal(a.getFilmTimeScale(outer, timeAt(5.1)), 1);
  near(el.currentTime, 5.1);
  el.pause();
  a._playBlocked = true;
  show(9.7);
  assert.equal(a.getFilmTimeScale(outer, timeAt(9.7)), 1);
  a.retryNarration();
  near(el.currentTime, 9.7);
  assert.ok(a.isVoiceSpeaking('film'));
  a.stopVoice();
  a.available.delete(outer.audio);
  show(10);
  assert.equal(a.getFilmTimeScale(outer, timeAt(10)), 1);
  assert.equal(a.voiceEl, null);
});

test('Seeking beyond the shot cancels delayed speech before the next chapter', async t => {
  const a = fixture(t);
  const clip = Promise.withResolvers();
  a.ctx.decodeAudioData = () => clip.promise;
  a.update({ time: timeAt(27), cue: outer });
  await tick();
  a.update({ time: OUTWARD_END });
  clip.resolve({ duration: 29.8 });
  await tick();
  assert.equal(a.voiceEl, null);
  assert.equal(a.activeCueId, null);
});

test('A slow frame at double speed still plays the first syllable', t => {
  const a = fixture(t);
  a.update({ time: timeAt(.095), cue: outer, rate: 2 });
  near(a.voiceEl.currentTime, 0);
});

test('A resumed audio clock rejoins the scene after a long device interruption', async t => {
  const a = fixture(t);
  a.update({ time: timeAt(6), cue: outer });
  await tick();
  a.ctx.state = 'interrupted';
  a.voiceEl.pause();
  for (let i = 0; i < 55; i++) a.getFilmTimeScale(outer, timeAt(6), .05);
  a.update({ time: timeAt(8.7), cue: outer });
  assert.ok(a.voiceEl.paused);
  a.ctx.state = 'running';
  a.update({ time: timeAt(8.7), cue: outer });
  assert.ok(a.isVoiceSpeaking('film'));
  near(a.voiceEl.currentTime, 8.7);
});
