// Run with node --test scripts/test-sonification.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { planSonification, playSonification } from '../src/sonification.js';

const curve = (t_day, flux_g, marked) => ({ t_day, flux_g, marked });
const example = () => planSonification(curve([0, 5, 10], [0.6, 1, 1.4]), [0, 10]);
const close = (x, y, error = 1e-8) => assert.ok(Math.abs(x - y) < error, `${x} differs from ${y}`);

test('Reject incomplete curves, nonnumeric rows, context objects and empty windows', () => {
  const real = curve([1, 3], [0.45, 1]);
  for (const bad of [null, {}, curve([], []), curve([1, 2], [1]), curve(['1'], [1]),
    curve([0, 1, 2, 3], ['1', null, NaN, Infinity]), { ...real, markedOnly: true },
    { ...real, isContext: true }, { t_day: [1], flux_bp: [1], flux_rp: [1] }]) {
    assert.equal(planSonification(bad), null);
  }
  for (const bad of [null, [], [0], [1, 1], [1, 0], [0, Infinity], ['0', 2], [5, 10]]) {
    assert.equal(planSonification(real, bad), null);
  }
});

test('Keep the measured dates, the window margins and the gap without interpolating', () => {
  const real = { ...curve([90, 8, 10, 4, 45, 35, 101], [1, NaN, 0.9, null, 1.1, '1', 1]),
    get flux_bp() { throw Error('A different band was consulted'); },
    get model() { throw Error('A hypothesis was consulted'); }
  };
  const plan = planSonification(real, [0, 100]);
  assert.deepEqual(plan.notes.map(n => n.index), [2, 4, 0]);
  assert.deepEqual(plan.notes.map(n => n.day), [10, 45, 90]);
  assert.deepEqual(plan.notes.map(n => n.flux), [0.9, 1.1, 1]);
  for (const n of plan.notes) close(n.at / plan.spanSec, n.day / 100);
  assert.equal(plan.condensed, false);
  assert.equal(plan.pointCount, 3);
  assert.deepEqual(real.t_day, [90, 8, 10, 4, 45, 35, 101]);
  const extended = planSonification(curve([1645, 3700], [1, 1]));
  assert.deepEqual([extended.fromDay, extended.toDay], [1645, 3700]);
});

test('Close measurements favour a marked observation at its own time', () => {
  const real = curve([0, 1, 2, 3, 5, 6, 6, 10], [1.8, 0.98, 0.94, 0.97, 1, 0.6, 0.6, 1.1],
    [0, 1, 1, 1, 0, 0, 0, 0]);
  const plan = planSonification(real, [0, 720]);
  assert.deepEqual(plan.notes.map(n => [n.index, n.count]), [[2, 4], [5, 3], [7, 1]]);
  close(plan.notes[0].at, 0.02);
  close(plan.notes[1].at, 0.06);
  assert.equal(plan.condensed, true);
  assert.equal(plan.pointCount, 8);
  assert.deepEqual(planSonification(real, [0, 720]), plan);
});

test('Dense measurements across a group boundary remain distinguishable', () => {
  const real = curve([0, 39, 40, 41, 79, 120], [1, 0.6, 0.7, 0.8, 1, 1]);
  const plan = planSonification(real, [0, 7200]);
  assert.deepEqual(plan.notes.map(n => [n.day, n.count]), [[39, 4], [79, 1], [120, 1]]);
});

test('All stars share eleven ordered pitch bins centred on concert A', () => {
  const flux = [0.05, 0.7, 0.9, 0.97, 0.99, 0.997, 1, 1.003, 1.01, 1.03, 1.1, 1.3, 3.8];
  const real = curve(flux.map((_, i) => i), flux);
  const plan = planSonification(real, [0, 12]);
  const hz = plan.notes.map(n => n.hz);
  assert.equal(new Set(hz).size, 11);
  assert.deepEqual(hz, [...hz].sort((a, b) => a - b));
  assert.deepEqual([hz[0], hz[6], hz.at(-1)], [220, 440, 880]);
  assert.deepEqual(planSonification(real, [5, 9]).notes.map(n => n.hz), hz.slice(5, 10));
});

test('Every catalogue score is traceable to measured Gaia G epochs', async t => {
  const load = name => JSON.parse(readFileSync(firstData(name + '.json'), 'utf8'));
  const compact = load('lightcurves_1914');
  const showcase = load('showcase_lightcurves');
  // The shared data adapter reads the optional media roots from window on import.
  if (!globalThis.window) {
    globalThis.window = {};
    t.after(() => { delete globalThis.window; });
  }
  const { unpackCompactLc } = await import('../src/pk1895-data.js');
  let total = 0, count = 0;
  for (const [key, entry] of Object.entries(compact.stars)) {
    const real = showcase[key] ?? unpackCompactLc(entry);
    const plan = planSonification(real);
    assert.deepEqual([plan.fromDay, plan.toDay], [1660, 3675]);
    assert.ok(plan.durationSec >= 5 && plan.durationSec <= 9 && plan.durationSec > plan.spanSec);
    assert.equal(plan.pointCount, real.t_day.length);
    assert.equal(plan.notes.reduce((sum, n) => sum + n.count, 0), plan.pointCount);
    assert.equal(plan.condensed, plan.notes.length < plan.pointCount);
    assert.ok(plan.notes.some(n => real.marked[n.index]));
    let previousFrame = -960;
    for (const n of plan.notes) {
      assert.equal(n.flux, real.flux_g[n.index]);
      assert.equal(n.day, real.t_day[n.index]);
      assert.ok(n.at <= plan.spanSec && n.hz >= 220 && n.hz <= 880);
      close(n.at / plan.spanSec, (n.day - 1660) / 2015);
      const frame = Math.round(n.at * 24000);
      assert.ok(frame - previousFrame >= 960);
      previousFrame = frame;
    }
    for (const day of real.t_day) {
      const frame = Math.round((day - 1660) / 2015 * plan.spanSec * 24000);
      assert.ok(plan.notes.some(n => Math.abs(Math.round(n.at * 24000) - frame) < 960));
    }
    count++;
    total += plan.pointCount;
  }
  assert.equal(count, 1915);
  assert.equal(total, compact._meta.total_epochs);
});

// Inspect the exact mono samples and graph connections without a sound device.
function makeRoute() {
  const node = () => ({
    connect(output) { this.output = output; },
    disconnect() { this.disconnected = true; }
  });
  const context = {
    state: 'running', currentTime: 12, sources: [], ramps: [],
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return { channels, data, sampleRate, getChannelData: () => data };
    },
    createGain() {
      const log = (...args) => this.ramps.push(args);
      return { ...node(), gain: { setValueAtTime: log, linearRampToValueAtTime: log } };
    },
    createBufferSource() {
      const source = {
        ...node(),
        start(at) { this.started = at; },
        stop(at) { this.stopped = at; }
      };
      this.sources.push(source);
      return source;
    }
  };
  return { context, output: { context } };
}

test('Single mono source, reproducible samples, real silences and bounded peaks', () => {
  const plan = example();
  const route = makeRoute();
  const player = playSonification(plan, route);
  assert.ok(player);
  assert.equal(route.context.sources.length, 1);
  const source = route.context.sources[0];
  assert.equal(source.output.output, route.output);
  const { channels, data, sampleRate } = source.buffer;
  assert.equal(channels, 1);
  assert.ok(data.byteLength < 800000);
  close(data.length / sampleRate, plan.durationSec);
  const tail = Math.round((plan.durationSec - plan.spanSec) * sampleRate);
  let previous = 0, power = 0, peak = 0;
  for (const n of plan.notes) {
    const start = Math.round(n.at * sampleRate);
    assert.ok(data.subarray(previous, start).every(v => v === 0));
    const wave = data.subarray(start, start + tail);
    assert.equal(Math.abs(wave[0]), 0);
    assert.equal(Math.abs(wave.at(-1)), 0);
    // Measure the fundamental directly in the rendered waveform.
    let sin = 0, cos = 0;
    for (let i = 0; i < wave.length; i++) {
      const angle = 2 * Math.PI * n.hz * i / sampleRate;
      sin += wave[i] * Math.sin(angle);
      cos += wave[i] * Math.cos(angle);
      power += wave[i] ** 2;
      peak = Math.max(peak, Math.abs(wave[i]));
    }
    assert.ok(Math.hypot(sin, cos) / wave.length > 0.007);
    previous = start + tail;
  }
  assert.ok(peak <= 0.125);
  close(Math.sqrt(power / (tail * plan.notes.length)), 0.024, 1e-6);
  source.onended();
  playSonification(plan, route);
  assert.deepEqual(route.context.sources[1].buffer.data, data);
});

test('Dense overlapping notes retain peak headroom', () => {
  const days = Array.from({ length: 720 }, (_, i) => i);
  const plan = planSonification(curve(days, days.map(() => 1)), [0, 720]);
  const route = makeRoute();
  playSonification(plan, route);
  const data = route.context.sources[0].buffer.data;
  assert.ok(data.every(v => Number.isFinite(v) && Math.abs(v) <= 0.125));
  assert.ok(data.some(v => Math.abs(v) > 0.01));
});

test('The cursor follows the audio clock and a natural end cleans up exactly once', () => {
  const plan = example(), route = makeRoute();
  const { context } = route;
  let ended = 0;
  const player = playSonification(plan, route, () => ended++);
  const source = context.sources[0];
  assert.equal(source.started, context.currentTime);
  assert.equal(player.phase(), 0);
  context.currentTime += plan.spanSec / 2;
  close(player.phase(), 0.5);
  context.currentTime += plan.spanSec / 2 + 0.1;
  assert.equal(player.phase(), 1);
  const finish = source.onended;
  finish();
  finish();
  player.stop();
  assert.equal(ended, 1);
  assert.ok(source.disconnected && source.output.disconnected);
  assert.equal(source.onended, null);
});

test('Manual stop fades once and ignores a retired source ending after a replay', () => {
  const plan = example(), route = makeRoute();
  const { context } = route;
  let ended = 0;
  const player = playSonification(plan, route, () => ended++);
  const source = context.sources[0];
  context.currentTime += plan.spanSec / 4;
  player.stop();
  player.stop();
  assert.deepEqual(context.ramps, [[1, context.currentTime], [0, context.currentTime + 0.03]]);
  assert.equal(source.stopped, context.currentTime + 0.03);
  const replay = playSonification(plan, route, () => ended++);
  context.currentTime += 1;
  source.onended();
  close(player.phase(), 0.25);
  assert.ok(replay.phase() > 0 && !context.sources[1].disconnected);
  assert.ok(source.disconnected && source.output.disconnected);
  assert.equal(ended, 0);
  context.state = 'suspended';
  replay.stop();
  assert.ok(context.sources[1].disconnected && context.sources[1].output.disconnected);
  assert.equal(ended, 0);
});

test('Denied audio never bypasses the route and a failed start releases the graph', () => {
  const plan = example(), route = makeRoute();
  const { context } = route;
  assert.equal(playSonification(null, route), null);
  for (const bad of [null, {}, { context }, { context, output: makeRoute().output }]) {
    assert.equal(playSonification(plan, bad), null);
  }
  for (const state of ['suspended', 'interrupted', 'closed']) {
    context.state = state;
    assert.equal(playSonification(plan, route), null);
  }
  assert.equal(context.sources.length, 0);
  context.state = 'running';
  const create = context.createBufferSource.bind(context);
  context.createBufferSource = () => Object.assign(create(), { start() { throw Error('Denied'); } });
  assert.equal(playSonification(plan, route), null);
  const source = context.sources[0];
  assert.ok(source.disconnected && source.output.disconnected);
  assert.equal(source.onended, null);
});

test('The documentary route gives narration priority and respects muted effects', async () => {
  const { DocAudio } = await import('../src/audio.js');
  const { context, output } = makeRoute();
  const audio = new DocAudio();
  audio.ctx = context;
  audio.sfxGain = output;
  const plan = example();
  const start = () => playSonification(plan, audio.getSonificationOutput());
  assert.equal(start(), null);
  audio.enabled = true;
  audio.sfxEnabled = false;
  assert.equal(start(), null);
  audio.sfxEnabled = true;
  audio.sfxVolume = 0;
  assert.equal(start(), null);
  audio.sfxVolume = 0.65;
  audio.voiceEl = { paused: false, readyState: 1, ended: false };
  assert.equal(start(), null);
  audio.voiceEl.readyState = 4;
  assert.equal(start(), null);
  assert.equal(context.sources.length, 0);
  audio.voiceEl.ended = true;
  const player = start();
  assert.ok(player);
  assert.equal(context.sources[0].output.output, audio.sfxGain);
  audio.voiceEl.ended = false;
  assert.equal(audio.getSonificationOutput(), null);
  player.stop();
  context.sources[0].onended();
  assert.ok(context.sources[0].disconnected);
});
