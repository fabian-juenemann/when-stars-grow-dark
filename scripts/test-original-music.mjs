// Run with node --test scripts/test-original-music.mjs. No audio assets or network required.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DocAudio } from '../src/audio.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
const labels = ['wonder', 'precision', 'stellarAwe'];
const files = ['score-wonder.mp3', 'score-precision.mp3', 'score-stellar-awe.mp3'];

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

// A quiet stereo signal with unequal ends. At 8 kHz the long crossfade
// still spans several processing slices without a large test allocation.
function recording() {
  const sampleRate = 8000, duration = 20, length = sampleRate * duration;
  const pcm = [.125, .0625].map(level => {
    const channel = new Float32Array(length).fill(level);
    channel.fill(level * 2, sampleRate * 14);
    return channel;
  });
  return { duration, sampleRate, length, numberOfChannels: 2, getChannelData: ch => pcm[ch] };
}

function param() {
  return {
    value: 1, cancelAndHoldAtTime() {},
    setTargetAtTime(v) { this.value = v; },
    setValueAtTime(v) { this.value = v; },
    linearRampToValueAtTime(v) { this.value = v; }
  };
}
function node() {
  return {
    gain: param(), frequency: param(),
    connect(target) { return target; },
    disconnect() { this.disconnected = true; }
  };
}

function fixture(t) {
  const audio = new DocAudio();
  const sources = [], requests = [], work = new WeakMap(), timers = new Map();
  let wall = 0, serial = 0, maxLive = 0;
  const ctx = {
    currentTime: 0, state: 'running', sampleRate: 8000,
    createGain: node, createWaveShaper: node,
    suspend: async () => { ctx.state = 'suspended'; },
    resume: async () => { ctx.state = 'running'; },
    close: async () => { ctx.state = 'closed'; },
    decodeAudioData(bytes) {
      const job = work.get(bytes);
      job.decodes++;
      return job.decoded.promise;
    },
    createBufferSource() {
      const src = { ...node(),
        start(when, offset) {
          this.offset = offset;
          this.started = true;
          maxLive = Math.max(maxLive, sources.filter(s => s.started && !s.stopped).length);
        },
        stop() { this.stopped = true; }
      };
      sources.push(src);
      return src;
    }
  };

  // Independent timers keep running when the Web Audio clock is suspended.
  t.mock.method(globalThis, 'setTimeout', (callback, ms = 0) => {
    const id = ++serial;
    if (!ms) queueMicrotask(callback);
    else timers.set(id, { at: wall + ms / 1000, callback });
    return id;
  });
  t.mock.method(globalThis, 'clearTimeout', id => timers.delete(id));
  function advance(seconds) {
    const end = wall + seconds;
    function move(to) {
      if (ctx.state === 'running') ctx.currentTime += to - wall;
      wall = to;
    }
    while (timers.size) {
      const [id, timer] = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (timer.at > end) break;
      timers.delete(id);
      move(timer.at);
      timer.callback();
    }
    move(end);
  }

  // An aborted transport may still deliver its bytes or finish a decode.
  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    const pending = deferred(), decoded = deferred(), bytes = new ArrayBuffer(8);
    const job = {
      signal, decoded, decodes: 0, file: url.split('/').pop(),
      deliver() { pending.resolve({ ok: true, arrayBuffer: async () => bytes }); },
      fail() { pending.reject(new TypeError('Network interrupted')); },
      finish(raw = recording()) { this.deliver(); decoded.resolve(raw); return raw; }
    };
    work.set(bytes, job);
    requests.push(job);
    return pending.promise;
  });
  audio._createContext = () => {
    audio.ctx = ctx;
    for (const key of ['master', 'bedGain', '_cueGain', '_sideGain', '_musicHp',
      '_musicLp', '_voiceDip', '_musicLowShelf', '_musicAirShelf']) audio[key] = node();
    audio._satCurve = new Float32Array([-1, 0, 1]);
    return true;
  };
  audio._ensureManifest = async () => {};
  audio._loadAllSfx = async () => {};
  t.after(() => {
    if (audio.ctx) audio.dispose();
    assert.ok(maxLive <= 2, 'More than two sources played together');
    assert.ok(sources.every(src => src.stopped && src.disconnected));
  });
  // Precision from 100 s, Stellar Awe from 250 s, each with its lead for the crossfade and for the download.
  audio.storyMusic = [[0, 'wonder'], [100, 'precision'], [250, 'stellarAwe']];
  const frame = (time, paused = false) => audio.update({
    time, paused, mode: 'film', edition: 'story',
    actIndex: [50, 100, 150, 200, 250, 300].filter(cut => time >= cut).length
  });
  async function begin() {
    await audio.enable();
    assert.deepEqual(requests.map(job => job.file), [files[0]]);
    requests[0].finish();
    await tick();
    assert.equal(audio._stemDecks.size, 1);
  }
  return { audio, ctx, requests, sources, timers, advance, frame, begin };
}

test('The opening shares a single in-place decode with the first playing source', async t => {
  const { audio, ctx, requests, sources, advance } = fixture(t);
  const a = audio.prepareScore();
  const b = audio.prepareScore();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].file, files[0]);
  const raw = requests[0].finish();
  assert.equal(await a, raw);
  assert.equal(await b, raw);
  assert.equal(requests[0].decodes, 1);
  assert.equal(audio._stemLoop.get('wonder'), raw);
  assert.equal(sources.length, 0);
  advance(2);
  assert.equal(ctx.state, 'suspended');
  await audio.enable();
  await tick();
  assert.equal(requests.length, 1);
  assert.equal(sources.length, 1);
  const src = sources[0];
  assert.equal(src.buffer, raw);
  assert.equal(src.loop, true);
  assert.equal(src.offset, src.loopStart);
  assert.equal(src.loopStart, .8);
  assert.equal(src.loopEnd, 14);
  for (const [ch, head] of [.125, .0625].entries()) {
    const samples = raw.getChannelData(ch);
    const i = src.loopStart * raw.sampleRate;
    assert.equal(samples[i - 1], head);
    assert.equal(samples[i], head * 2);
    assert.ok(Math.abs(samples[i + 22000] - head * 3 / Math.SQRT2) < 1e-6);
    assert.equal(samples[i + 44000], head);
    assert.equal(samples[src.loopEnd * raw.sampleRate], head * 2);
  }
  advance(1);
});

test('The outer flight warms Precision once, discards it on pause and reuses it on entry', async t => {
  const { audio, requests, sources, advance, frame, begin } = fixture(t);
  await begin();
  frame(86.9);
  assert.equal(requests.length, 1);
  frame(87.1);
  frame(87.12);
  assert.equal(requests.length, 2);
  requests[1].finish();
  await tick();
  assert.deepEqual([...audio._stemLoop.keys()], labels.slice(0, 2));
  assert.equal(sources.length, 1);
  frame(87.12, true);
  assert.deepEqual([...audio._stemLoop.keys()], ['wonder']);
  frame(87.12);
  const incoming = requests[2].finish();
  await tick();
  frame(95.6);
  await tick();
  assert.equal(requests.length, 3);
  assert.equal(sources[1].buffer, incoming);
  assert.equal(sources[1].loopStart, 3.5);
  assert.equal(audio.activeStemKey, 'precision');
  advance(8.99);
  assert.equal(audio._stemDecks.size, 2);
  advance(.2);
  assert.ok(sources[0].stopped && sources[0].disconnected);
  assert.deepEqual([...audio._stemLoop.keys()], ['precision']);
});

test('A cancelled fetch cannot decode or remove a new request for the same recording', async t => {
  const { audio, requests, frame, begin } = fixture(t);
  await begin();
  frame(87.1);
  frame(10);
  assert.ok(requests[1].signal.aborted);
  frame(87.1);
  const next = audio._stemLoading.get('precision');
  requests[1].finish();
  await tick();
  assert.equal(requests[1].decodes, 0);
  assert.equal(audio._stemLoading.get('precision'), next);
  const raw = requests[2].finish();
  await tick();
  assert.equal(audio._stemLoop.get('precision'), raw);
});

test('A late decode cannot replace a newer recording or retry it again', async t => {
  const { audio, requests, frame, begin, advance } = fixture(t);
  await begin();
  frame(105);
  const old = requests[1];
  old.deliver();
  await tick();
  assert.equal(old.decodes, 1);
  frame(6);
  assert.ok(old.signal.aborted);
  frame(105);
  requests[2].fail();
  await tick();
  advance(8.1);
  frame(105);
  requests[3].fail();
  await tick();
  old.finish();
  await tick();
  assert.ok(!audio._stemLoop.has('precision'));
  advance(20);
  frame(105);
  assert.equal(requests.length, 4, 'A stale completion reopened an exhausted retry window');
});

for (const recover of [false, true]) {
  test('One automatic retry after a network error, then ' + (recover ? 'playback' : 'no polling'), async t => {
    const { audio, requests, sources, frame, advance } = fixture(t);
    await audio.enable();
    requests[0].fail();
    await tick();
    advance(7.99);
    frame(4);
    assert.equal(requests.length, 1);
    advance(.02);
    for (let i = 0; i < 10; i++) frame(4);
    assert.equal(requests.length, 2);
    if (recover) requests[1].finish();
    else requests[1].fail();
    await tick();
    for (let i = 0; i < 5; i++) {
      advance(10);
      frame(4);
    }
    assert.equal(requests.length, 2);
    assert.equal(sources.length, recover ? 1 : 0);
    if (!recover) {
      audio.notifySeek();
      frame(6);
      assert.equal(requests.length, 3);
      requests[2].finish();
      await tick();
      assert.equal(sources.length, 1);
    }
  });
}

test('Jumping straight to a preload window does not decode a third stereo buffer', async t => {
  const { audio, requests, frame, begin, advance } = fixture(t);
  await begin();
  frame(240);
  for (const job of requests.slice(1).reverse()) job.finish();
  await tick();
  assert.deepEqual(requests.map(job => job.file), files.slice(0, 2));
  assert.equal(audio._stemLoop.size, 2);
  assert.equal(audio._stemDecks.size, 2);
  advance(9.2);
  frame(240);
  assert.equal(requests[2].file, files[2]);
  requests[2].finish();
  await tick();
  assert.deepEqual([...audio._stemLoop.keys()], labels.slice(1));
});

async function requestThird(h) {
  await h.begin();
  h.frame(105);
  h.requests[1].finish();
  await tick();
  assert.equal(h.audio._stemDecks.size, 2);
  h.frame(255);
  assert.equal(h.requests.length, 2);
  assert.equal(h.audio._stemDecks.size, 2);
}

test('A suspended audio clock cannot expire either side of a rapid three-way change', async t => {
  const h = fixture(t);
  const { audio, ctx, requests, sources, advance, frame } = h;
  await requestThird(h);
  await ctx.suspend();
  advance(12);
  assert.equal(ctx.currentTime, 0);
  assert.equal(audio._stemDecks.size, 2);
  assert.equal(requests.length, 2);
  await ctx.resume();
  frame(255);
  advance(.1);
  assert.equal(requests.length, 2);
  advance(.12);
  assert.equal(requests[2].file, files[2]);
  assert.equal(sources.filter(s => s.stopped).length, 1);
  requests[2].finish();
  await tick();
  assert.equal(audio._stemDecks.size, 2);
  advance(9.2);
  assert.deepEqual([...audio._stemLoop.keys()], ['stellarAwe']);
  assert.deepEqual([...audio._stemDecks.keys()], ['stellarAwe']);
});

test('Returning to a parked scene completes the handover even without another film frame', async t => {
  const h = fixture(t);
  const { audio, ctx, requests, advance } = h;
  await requestThird(h);
  audio.setHidden(true);
  advance(1);
  assert.equal(ctx.state, 'suspended');
  assert.equal(requests.length, 2);
  assert.equal(audio._stemDecks.size, 1);
  audio.setHidden(false);
  await tick();
  assert.equal(ctx.state, 'running');
  assert.equal(requests[2]?.file, files[2]);
  requests[2].finish();
  await tick();
  advance(9.2);
  assert.deepEqual([...audio._stemDecks.keys()], ['stellarAwe']);
});

test('The latest jump supersedes a queued third deck and reuses the first source', async t => {
  const h = fixture(t);
  await requestThird(h);
  h.frame(3);
  await tick();
  h.advance(10);
  assert.equal(h.requests.length, 2);
  assert.equal(h.sources.length, 2);
  assert.equal(h.audio._stemDecks.get('wonder').src, h.sources[0]);
  assert.deepEqual([...h.audio._stemLoop.keys()], ['wonder']);
});

test('Music volume zero cancels pending work and the music switch releases a returning deck', async t => {
  const { audio, requests, sources, advance, frame, begin } = fixture(t);
  await begin();
  frame(87.1);
  requests[1].deliver();
  await tick();
  audio.setMix({ music: 0 });
  assert.equal(audio.bedGain.gain.value, 0);
  assert.ok(requests[1].signal.aborted);
  requests[1].finish();
  await tick();
  advance(.5);
  frame(6);
  assert.equal(audio.enabled, true);
  assert.equal(audio._stemLoop.size, 0);
  assert.equal(audio._stemDecks.size, 0);
  assert.equal(requests.length, 2);
  assert.ok(sources[0].stopped && sources[0].disconnected);
  audio.setMix({ music: .9 });
  frame(6);
  requests[2].finish();
  await tick();
  assert.equal(audio._stemDecks.size, 1);
  audio.setMix({ musicEnabled: false });
  advance(.5);
  frame(6);
  assert.equal(audio._stemLoop.size, 0);
  assert.equal(audio._stemLoading.size, 0);
  assert.equal(sources.length, 2);
});

test('Muting all sound during a pending switch releases both decks and suspends the clock', async t => {
  const h = fixture(t);
  await requestThird(h);
  await h.audio.enable(false);
  h.advance(1);
  assert.equal(h.ctx.state, 'suspended');
  assert.equal(h.requests.length, 2);
  assert.equal(h.audio._stemDecks.size, 0);
  assert.equal(h.audio._stemLoop.size, 0);
  assert.equal(h.timers.size, 0);
});

test('Disposal cancels a late decode and removes active sources and timers', async t => {
  const { audio, ctx, requests, sources, frame, timers, begin } = fixture(t);
  await begin();
  frame(105);
  requests[1].deliver();
  await tick();
  audio.dispose();
  assert.ok(requests[1].signal.aborted);
  requests[1].finish();
  await tick();
  assert.equal(ctx.state, 'closed');
  assert.equal(timers.size, 0);
  assert.equal(audio._stemLoop.size, 0);
  assert.equal(audio._stemLoading.size, 0);
  assert.equal(audio._stemDecks.size, 0);
  assert.equal(sources.length, 1);
  assert.ok(sources[0].stopped && sources[0].disconnected);
});

test('A late manifest cannot start muted sound', async t => {
  const { audio, ctx, requests, advance } = fixture(t);
  const manifest = deferred();
  audio._ensureManifest = () => manifest.promise;
  const opening = audio.enable(true);
  await audio.enable(false);
  advance(1);
  manifest.resolve();
  assert.equal(await opening, false);
  assert.equal(audio.enabled, false);
  assert.equal(ctx.state, 'suspended');
  assert.equal(requests.length, 0);
});

for (const cancel of ['mute', 'dispose']) {
  test('A delayed clock resume cannot undo ' + cancel, async t => {
    const { audio, ctx, requests, advance } = fixture(t);
    const ready = deferred();
    ctx.state = 'suspended';
    ctx.resume = () => ready.promise;
    const opening = audio.enable(true);
    advance(.1);
    if (cancel === 'mute') await audio.enable(false);
    else audio.dispose();
    advance(.1);
    ready.resolve();
    assert.equal(await opening, false);
    advance(.5);
    assert.equal(audio.enabled, false);
    assert.equal(requests.length, 0);
  });
}

test('A mute during the bounded resume wait also survives its timeout', async t => {
  const { audio, ctx, requests, advance } = fixture(t);
  const ready = deferred();
  ctx.state = 'interrupted';
  ctx.resume = () => ready.promise;
  const opening = audio.enable(true);
  advance(.1);
  await audio.enable(false);
  advance(.45);
  assert.equal(await opening, false);
  ready.resolve();
  await tick();
  assert.equal(audio.enabled, false);
  assert.equal(requests.length, 0);
});

test('An audio thread waking after the resume timeout returns to sleep when muted', async t => {
  const { audio, ctx, requests, advance } = fixture(t);
  const ready = deferred();
  ctx.state = 'suspended';
  ctx.resume = async () => {
    await ready.promise;
    ctx.state = 'running';
  };
  const opening = audio.enable(true);
  advance(.08);
  await audio.enable(false);
  advance(.65);
  assert.equal(await opening, false);
  ready.resolve();
  await tick();
  assert.equal(ctx.state, 'running');
  advance(.6);
  assert.equal(ctx.state, 'suspended');
  assert.equal(audio.enabled, false);
  assert.equal(requests.length, 0);
});
