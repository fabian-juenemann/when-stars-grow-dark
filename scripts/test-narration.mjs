// Run with node --test scripts/test-narration.mjs. No files or network required.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DocAudio } from '../src/audio.js';
import { BufferedNarration, isAppleTouchDevice, loadNarration } from '../src/narration.js';

const cue = { id: 'one', audio: 'one.mp3', start: 5, end: 15 };
const next = { id: 'two', audio: 'two.mp3', start: 16, end: 26 };
const tick = () => new Promise(resolve => setImmediate(resolve));
const clip = { duration: 12 };
const ok = { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };

function makeContext() {
  const sources = [];
  return {
    sources,
    currentTime: 0,
    state: 'running',
    decodeAudioData: async () => clip,
    createGain: () => ({ connect() {}, disconnect() {}, gain: { setTargetAtTime() {} } }),
    createBufferSource() {
      const node = {
        connect(out) { this.output = out; },
        start(when, offset) { this.offset = offset; },
        stop() { this.stopped = true; },
        disconnect() { this.disconnected = true; }
      };
      sources.push(node);
      return node;
    }
  };
}

class Media extends EventTarget {
  constructor() {
    super();
    this.readyState = 4;
    this.duration = 12;
    this.currentTime = 0;
    this.paused = true;
    this.ended = false;
    this.preservesPitch = false;
  }
  load() {}
  removeAttribute() {}
  pause() { this.paused = true; }
  async play() { this.paused = false; }
}

function setup(t, respond = async () => ok) {
  t.mock.method(globalThis, 'fetch', respond);
  const old = globalThis.Audio;
  globalThis.Audio = Media;
  const audio = new DocAudio();
  audio._appleTouch = true;
  audio.enabled = true;
  audio.lastMode = 'film';
  audio.ctx = makeContext();
  audio.voiceBus = audio.ctx.createGain();
  audio.available = new Set([cue.audio, next.audio]);
  t.after(() => {
    audio.dispose();
    if (old) globalThis.Audio = old;
    else delete globalThis.Audio;
  });
  return audio;
}

test('Apple touch detection works for private Firefox and desktop-mode iPad', () => {
  assert.ok(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (iPhone) FxiOS/1.0' }));
  assert.ok(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (iPhone) Mobile Safari' }));
  assert.ok(isAppleTouchDevice({ platform: 'MacIntel', maxTouchPoints: 5 }));
  assert.ok(!isAppleTouchDevice({ platform: 'MacIntel', maxTouchPoints: 0 }));
  assert.ok(!isAppleTouchDevice({ userAgent: 'Android Mobile', maxTouchPoints: 5 }));
});

test('Web Audio clock preserves offset on pause and ignores a retired source ending', async () => {
  const ctx = makeContext();
  const el = new BufferedNarration(ctx, clip, ctx.createGain(), 2);
  await el.play();
  await el.play();
  assert.equal(ctx.sources.length, 1);
  ctx.currentTime = 3;
  const ended = ctx.sources[0].onended;
  el.pause();
  assert.ok(ctx.sources[0].stopped && ctx.sources[0].disconnected);
  ctx.currentTime = 20;
  assert.equal(el.currentTime, 5);
  await el.play();
  assert.equal(ctx.sources[1].offset, 5);
  ended();
  assert.equal(el.ended, false);
  ctx.sources[1].onended();
  assert.ok(el.ended && el.paused);
  assert.equal(el.currentTime, 12);
});

test('one fetch per cue, one look-ahead and no HTML play at normal speed', async t => {
  const calls = [];
  const audio = setup(t, async url => { calls.push(url); return ok; });
  audio.preloadCue(cue);
  audio.preloadCue(cue);
  audio.playCueVoice(cue, 1.25);
  audio.preloadCue(next);
  await tick();
  assert.equal(audio.getVoiceProgress('film').p, 1.25 / 12);
  assert.ok(audio.isVoiceSpeaking('film'));
  audio.playCueVoice(next);
  await tick();
  assert.deepEqual(calls, ['./audio/one.mp3', './audio/two.mp3']);
  assert.ok(audio.voiceEl instanceof BufferedNarration);
  assert.equal(audio.preloaded, null);
  assert.equal(audio.ctx.sources.length, 2);
  assert.equal(audio._directVoice, null);
});

test('a late decode after a seek cannot replace a newer take of the same cue', async t => {
  const audio = setup(t);
  const old = Promise.withResolvers();
  let first = true;
  audio.ctx.decodeAudioData = () => {
    if (!first) return Promise.resolve(clip);
    first = false;
    return old.promise;
  };
  audio.playCueVoice(cue, 1);
  await tick();
  assert.equal(audio.getFilmTimeScale(cue, 5), 0);
  audio.playCueVoice(cue, 6);
  old.resolve(clip);
  await tick();
  assert.equal(audio.ctx.sources.length, 1);
  assert.equal(audio.voiceEl.currentTime, 6);
});

test('pausing or muting during a load never starts a hidden voice', async t => {
  const audio = setup(t);
  audio._filmPaused = true;
  audio.playCueVoice(cue);
  await tick();
  assert.ok(audio.voiceEl.paused);
  audio._filmPaused = false;
  audio.playCueVoice(next);
  audio.setMix({ voiceEnabled: false });
  await tick();
  assert.equal(audio.ctx.sources.length, 0);
  assert.equal(audio.isVoiceSpeaking(), false);
});

test('backgrounding holds a new cue and restores it on return', async t => {
  const audio = setup(t);
  audio.master = audio.ctx.createGain();
  audio.playCueVoice(cue);
  audio.setHidden(true);
  await tick();
  assert.equal(audio.ctx.sources.length, 0);
  audio.setHidden(false);
  assert.ok(audio.isVoiceSpeaking());
  assert.equal(audio.ctx.sources.length, 1);
});

test('a discarded preload aborts the request and a failed decode can fall back', async t => {
  const audio = setup(t);
  audio.preloadCue(cue);
  audio.preloadCue(next);
  assert.ok(fetch.mock.calls[0].arguments[1].signal.aborted);
  audio.ctx.decodeAudioData = async () => { throw new Error('Unsupported codec'); };
  audio.playCueVoice(next);
  await tick();
  assert.ok(audio.voiceEl instanceof Media);
  assert.ok(audio.isVoiceSpeaking());
  assert.equal(audio.missing.size, 0);
});

test('an aborted load can never deliver a decoded clip', async t => {
  const ctx = makeContext();
  t.mock.method(globalThis, 'fetch', async () => ok);
  const load = loadNarration(ctx, './audio/one.mp3');
  load.cancel();
  assert.equal(await load.result, null);
});

test('cancellation settles even if the decoder never returns', async t => {
  const ctx = makeContext();
  ctx.decodeAudioData = () => new Promise(() => {});
  t.mock.method(globalThis, 'fetch', async () => ok);
  const load = loadNarration(ctx, './audio/one.mp3');
  await tick();
  load.cancel();
  assert.equal(await load.result, null);
});

test('a failed look-ahead is retried once when its chapter arrives', async t => {
  let requests = 0;
  const audio = setup(t, async () => ++requests === 1 ? { ok: false } : ok);
  audio.preloadCue(cue);
  await tick();
  audio.playCueVoice(cue);
  await tick();
  assert.equal(requests, 2);
  assert.ok(audio.voiceEl instanceof BufferedNarration);
  assert.ok(audio.isVoiceSpeaking());
});

test('a system interruption keeps the clip queued until the audio clock runs', async t => {
  const audio = setup(t);
  audio.ctx.state = 'interrupted';
  audio.playCueVoice(cue, 2.8);
  await tick();
  assert.ok(audio._voicePausedByCtx && audio.voiceEl.paused);
  assert.equal(audio.ctx.sources.length, 0);
  audio.ctx.state = 'running';
  audio._playVoice();
  assert.equal(audio.ctx.sources[0].offset, 2.8);
});

test('a clock restored in the background resumes the interrupted description on return', async t => {
  const audio = setup(t);
  audio.master = audio.ctx.createGain();
  audio.ctx.state = 'interrupted';
  audio.playCueVoice(cue, 2.4, 'case');
  await tick();
  audio.setHidden(true);
  audio.ctx.state = 'running';
  assert.equal(audio.isVoiceSpeaking(), false);
  audio.setHidden(false);
  assert.ok(audio.isVoiceSpeaking('case'));
  assert.equal(audio.ctx.sources.length, 1);
  assert.equal(audio.ctx.sources[0].offset, 2.4);
});

test('only a file absent from the catalogue counts as missing', async t => {
  const audio = setup(t);
  audio.available = new Set([next.audio]);
  audio.playCueVoice(cue);
  await tick();
  assert.equal(audio.missing.has(cue.audio), true);
  assert.equal(audio.ctx.sources.length, 0);
  audio.playCueVoice(next);
  await tick();
  assert.equal(audio.isVoiceSpeaking(), true);
});

test('faster playback preserves pitch and uses one media element across chapters', async t => {
  const audio = setup(t);
  audio.playCueVoice(cue);
  await tick();
  audio.ctx.currentTime = 3.5;
  audio.setFilmRate(1.5);
  const element = audio.voiceEl;
  assert.ok(element instanceof Media && element.preservesPitch);
  assert.equal(element.currentTime, 3.5);
  assert.equal(element.playbackRate, 1.5);
  audio.playCueVoice(next);
  assert.equal(audio.voiceEl, element);
  element.currentTime = 2.7;
  audio.setFilmRate(1);
  await tick();
  assert.ok(audio.voiceEl instanceof BufferedNarration);
  assert.equal(audio.voiceEl.currentTime, 2.7);
});

test('switching speed again before media metadata arrives keeps the spoken position', async t => {
  const audio = setup(t);
  audio.playCueVoice(cue);
  await tick();
  audio.ctx.currentTime = 3.5;
  audio.setFilmRate(1.5);
  audio.voiceEl.readyState = 0;
  audio.voiceEl.currentTime = 0;
  audio.setFilmRate(2);
  audio.setFilmRate(1);
  await tick();
  assert.equal(audio.voiceEl.currentTime, 3.5);
});

test('a denied play can be retried and an obsolete rejection cannot block a new cue', async t => {
  const audio = setup(t);
  const events = [];
  audio.onNarrationBlocked = on => events.push(on);
  const pending = Promise.withResolvers();
  const deny = new DOMException('Gesture required', 'NotAllowedError');
  t.mock.method(Media.prototype, 'play', () => pending.promise, { times: 1 });
  audio.setFilmRate(2);
  audio.playCueVoice(cue);
  audio.playCueVoice(next);
  pending.reject(deny);
  await tick();
  assert.equal(audio._playBlocked, false);
  assert.deepEqual(events, []);
  t.mock.method(audio.voiceEl, 'play', async () => { throw deny; }, { times: 1 });
  audio.playCueVoice(cue);
  await tick();
  assert.equal(audio._playBlocked, true);
  audio.retryNarration();
  await tick();
  assert.equal(audio._playBlocked, false);
  assert.deepEqual(events, [true, false]);
  assert.ok(audio.isVoiceSpeaking());
});

test('a muted star description can resume from the same word', async t => {
  const audio = setup(t);
  audio.playCueVoice(cue, 0, 'case');
  await tick();
  audio.ctx.currentTime = 3.75;
  audio.setMix({ voiceEnabled: false });
  audio.ctx.currentTime = 8;
  assert.equal(audio.isVoiceSpeaking(), false);
  audio.setMix({ voiceEnabled: true });
  assert.equal(audio.isVoiceSpeaking('case'), true);
  assert.equal(audio.ctx.sources.at(-1).offset, 3.75);
});

test('a hardware-only volume control does not break the mute button', async t => {
  const audio = setup(t);
  audio.setFilmRate(1.5);
  audio.playCueVoice(cue);
  const previous = audio.voiceEl;
  Object.defineProperty(previous, 'volume', { set() { throw new TypeError('Read only'); } });
  audio.setMix({ voiceEnabled: false });
  assert.equal(previous.paused, true);
  assert.equal(audio.voiceEl, null);
});

test('desktop look-ahead is consumed by the corresponding media element', async t => {
  const audio = setup(t);
  audio._appleTouch = false;
  audio.preloadCue(cue);
  const first = audio.preloaded.el;
  audio.playCueVoice(cue);
  assert.equal(audio.voiceEl, first);
  assert.ok(audio.isVoiceSpeaking());
  assert.equal(audio.preloaded, null);
});

test('one click opens the narration for the whole visit, also where only touched elements may play', async t => {
  const audio = setup(t);
  let gesture = true;
  const made = [];
  class Strict extends Media {
    constructor() { super(); this.locked = true; made.push(this); }
    // As in WebKit: HTMLMediaElement::prepareForLoad removes the restriction of this element during a gesture.
    load() { if (gesture) this.locked = false; }
    async play() {
      if (this.locked && !gesture) throw new DOMException('Gesture required', 'NotAllowedError');
      await super.play();
    }
  }
  globalThis.Audio = Strict;
  const sources = [];
  audio._appleTouch = false;
  audio._voiceRouted = true;
  audio.ctx.createMediaElementSource = el => {
    assert.ok(!sources.some(s => s.el === el), 'The browser refuses a second source for an element');
    const src = { el, connect(to) { this.to = to; return to; }, disconnect() { this.to = null; } };
    sources.push(src);
    return src;
  };
  audio.ctx.createGain = () => ({ connect: to => to, disconnect() {}, gain: {
    value: 1, setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} } });
  const blocked = [];
  audio.onNarrationBlocked = on => blocked.push(on);

  audio._openVoices();
  audio._openVoices();
  assert.equal(made.length, 3);
  // The scenes finish long after the click, and twenty clips follow.
  gesture = false;
  for (let i = 0; i < 20; i++) {
    const now = i % 2 ? next : cue, later = i % 2 ? cue : next;
    audio.playCueVoice(now);
    audio.preloadCue(later);
    await tick();
    assert.ok(audio.isVoiceSpeaking(), 'clip ' + i);
    assert.ok(audio._voiceNode.src.to, 'clip ' + i + ' is audible');
    audio.voiceEl.ended = audio.voiceEl.paused = true;
    audio.stopVoice();
    audio.voiceEl?.pause();
    for (const el of made) el.ended = false;
  }
  assert.equal(made.length, 3, 'No clip needed an element that the click had not opened');
  assert.ok(!blocked.includes(true));
});

test('narration elements are not opened without a click', t => {
  const audio = setup(t);
  audio._appleTouch = false;
  const own = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => own ? Object.defineProperty(globalThis, 'navigator', own) : delete globalThis.navigator);
  const activation = { isActive: false };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userActivation: activation } });
  audio._openVoices();
  assert.equal(audio._voicePool.size, 0);
  activation.isActive = true;
  audio._openVoices();
  assert.equal(audio._voicePool.size, 3);
});

test('A film with a pause behind every line runs in real time and slows only for a late voice', () => {
  const audio = new DocAudio(), line = { id: 'f01_1', audio: 'f01_1.mp3', start: 5, end: 9 };
  Object.assign(audio, { enabled: true, voiceKind: 'film', activeCueId: line.id, _activeCueObj: line, durations: { 'f01_1.mp3': 4 } });
  const at = (time, heard) => { audio.voiceEl = { currentTime: heard, duration: 4, paused: false, ended: false, readyState: 4 }; audio._lastAudioTime = -1; return audio.getFilmTimeScale(line, time, .016, .25); };
  for (let t = 5; t <= 9; t += .1) { assert.equal(at(t, t - 5), 1); assert.equal(at(t, Math.max(0, t - 5.2)), 1); }
  const late = at(7, .8);
  assert.ok(late > .5 && late < 1, 'a voice that is much too late slows the film');
  assert.equal(at(9, 3), 0);
});
