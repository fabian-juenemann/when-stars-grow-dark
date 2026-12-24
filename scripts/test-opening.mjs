import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENU_LEVEL, OPENING_LEVEL, menuMusic, allowOpeningAudio, rememberOpeningSound, openingMuted } from '../src/opening-music.js';
import { CUTS, TITLE, END, SCORE_RATE, openingAccents, openingPoint, offerPrologue,
  openingScale, openingIntensity, markPrologueSeen } from '../src/opening-sky.js';

const load = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
const catalogue = load('walkable_1914_public').stars;

test('The opening can be skipped, revisited and bypassed on a shared link', () => {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) };
  const offer = (query, reduced = false) => offerPrologue(new URLSearchParams(query), storage, reduced);
  assert.equal(offer(''), true);
  assert.equal(offer('intro=0'), false);
  assert.equal(offer('cut=story'), false);
  assert.equal(offer('edition=deep'), false);
  assert.equal(offer('', true), false);
  markPrologueSeen(storage);
  assert.equal(offer(''), false);
  assert.equal(offer('intro=1'), true);
  assert.equal(values.size, 1);
  const denied = new Proxy({}, { get() { throw new Error('Access denied'); } });
  assert.equal(offerPrologue(new URLSearchParams(), denied, false), false);
  assert.doesNotThrow(() => markPrologueSeen(denied));
});

test('The introduction has time to read before the title chord and fades before the menu', () => {
  let end = 0;
  assert.equal(CUTS.length, 5);
  for (const [at, duration, ...text] of CUTS) {
    assert.ok(at >= end && duration >= 3);
    assert.ok(text.join(' ').split(/\s+/).length / duration < 3.2);
    end = at + duration;
  }
  assert.ok(end < TITLE - .6);
  assert.ok(Math.abs(TITLE * SCORE_RATE - 15.54) < .001);
  assert.ok(END > TITLE + 4 && END * SCORE_RATE < 28);
});

test('Many real stars change, each by its own measured amount, the brighter ones first', () => {
  const accents = openingAccents(catalogue), up = accents.filter(a => a.g > 1), down = accents.filter(a => a.g < 1);
  assert.ok(up.length >= 12 && down.length >= 60, `${up.length} brighter, ${down.length} fainter`);
  assert.equal(new Set(accents.map(a => a.star.source_id)).size, accents.length);
  for (const { star, g } of accents) {
    assert.equal(g > 1, star.event_sign === 'brightening');
    assert.ok(Math.abs(Math.abs(g - 1) - Math.abs(star.g_depth)) < 1e-9);
    assert.equal(openingIntensity(g) > openingIntensity(1), g > 1);
  }
  const [, , brighter, fainter] = CUTS.slice(1).map(c => c[0]);
  assert.ok(up.every(a => a.delay >= brighter && a.delay + 1.7 + 1.1 < fainter + 1));
  assert.ok(down.every(a => a.delay >= fainter && a.delay + .9 < TITLE - 1));
});

test('The changes happen around the text and never behind it', () => {
  const accents = openingAccents(catalogue);
  for (const way of [1, -1]) {
    const near = accents.filter(a => way * (a.g - 1) > 0 && Math.hypot((a.x - .5) / .36, (a.y - .5) / .32) < 1);
    assert.ok(near.length >= (way > 0 ? 4 : 20), `${near.length} close to the middle`);
  }
  assert.ok(accents.every(a => Math.abs(a.x - .5) >= .3 || Math.abs(a.y - .5) >= .085));
  const away = a => Math.hypot((a.x - .5) * 1.7, a.y - .5);
  const down = accents.filter(a => a.g < 1).sort((a, b) => away(a) - away(b));
  assert.ok(down.every((a, i) => !i || a.delay >= down[i - 1].delay), 'from the middle outwards');
});

test('A fault of the measurement, a weak change or a star without a place never becomes an accent', () => {
  const base = { source_id: '1', gal_l: 40, gal_b: 20, g_depth: .4, event_sign: 'dip' };
  assert.equal(openingAccents([base]).length, 1);
  for (const patch of [{ is_artefact: true }, { cause_kind: 'measurement' }, { g_depth: .1 }, { g_depth: null }, { g_depth: 1.2 },
    { gal_l: null }, { event_sign: 'unknown' }]) assert.equal(openingAccents([{ ...base, ...patch }]).length, 0, JSON.stringify(patch));
  assert.deepEqual(openingAccents(null), []);
});

test('Opening positions wrap in Galactic longitude and do not move on rotation', () => {
  assert.equal(openingPoint(null, 0), null);
  assert.equal(openingPoint(10, -95), null);
  for (const row of catalogue) {
    const [x,y] = openingPoint(row.gal_l,row.gal_b);
    assert.ok(x >= 0 && x < 1 && y >= 0 && y <= 1);
    const [a,b] = openingPoint(row.gal_l+360, row.gal_b);
    assert.ok(Math.hypot(x-a,y-b)<1e-10);
  }
  for (const [w,h,dpr] of [[320,568,3],[390,844,3],[844,390,2],[1920,1080,2],[3840,2160,2]]) {
    const scale=openingScale(w,h,dpr);
    assert.ok(scale > 0 && scale <= 2 && Math.floor(w*scale)*Math.floor(h*scale)<=2700000);
  }
});

function menuDevice() {
  const sources = [];
  const gain = () => ({
    value: 1, setValueAtTime() {}, cancelScheduledValues() {},
    linearRampToValueAtTime(value, when) { this.target = [value, when]; }
  });
  const context = {
    currentTime: 1, state: 'running', destination: {},
    createGain() { return { gain: gain(), connect() {}, disconnect() {} }; }
  };
  const audio = {
    starts: 0, releases: 0, failures: 0,
    getMix: () => ({ music: .9, musicEnabled: true, enabled: false }),
    prepareScore: async () => ({ duration: 88 }),
    openScoreChannel: () => {
      audio.starts++;
      return { context, resume: Promise.resolve(), release: () => audio.releases++,
        menuLoop: () => {
          const s = {
            context, loopStart: .8, loopEnd: 80.544,
            connect(v) { this.volume = v; return v; },
            disconnect() {}, start(at, offset) { this.startAt = at; this.offset = offset; },
            stop(at) { this.stopAt = at; }
          };
          sources.push(s);
          return s;
        }
      };
    }
  };
  const music = menuMusic(audio, () => audio.failures++);
  return { audio, context, sources, music };
}

test('The title overlaps the menu without starting a second loop', async () => {
  const { audio, music, sources, context } = menuDevice();
  await music.start(() => END - 1);
  assert.equal(sources[0].startAt, 24.55);
  assert.equal(sources[0].offset, .8);
  assert.ok(Math.abs(sources[0].volume.gain.target[0] - MENU_LEVEL * .9) < 1e-9, 'the menu follows the volume of the visitor');
  assert.ok(MENU_LEVEL < OPENING_LEVEL, 'the music steps down towards the Story');
  assert.ok(sources[0].volume.gain.target[1] < END);
  context.currentTime = END;
  await music.start();
  assert.equal(sources.length, 1);
  context.currentTime += 90;
  music.pause();
  assert.ok(sources[0].stopAt > context.currentTime);
  context.currentTime += 300;
  await music.start();
  assert.ok(Math.abs(sources[1].offset - (.8 + END + 90 - 24.55 - 79.744)) < 1e-6);
  music.stop(.68);
  assert.equal(audio.starts, audio.releases);
  assert.equal(audio.failures, 0);
});

test('Skipping before the chord brings the menu forward and cancels the queued source', async () => {
  const { music, sources, context } = menuDevice();
  await music.start(() => 20);
  context.currentTime = 3;
  await music.start();
  assert.equal(sources[1].startAt, 3);
  assert.ok(sources[0].stopAt < sources[0].startAt);
  music.stop();
});

test('A mute or a change of mode wins against a late menu decode', async () => {
  const { music, sources, audio } = menuDevice();
  let complete;
  audio.prepareScore = () => new Promise(resolve => { complete = resolve; });
  const wait = music.start();
  music.stop();
  complete({ duration: 80 });
  await wait;
  assert.equal(sources.length, 0);
  assert.equal(audio.failures, 0);
  assert.equal(audio.releases, 1);
  for (const mix of [{ music: 0 }, { musicEnabled: false }, { enabled: true }]) {
    audio.getMix = () => ({ musicEnabled: true, music: .8, enabled: false, ...mix });
    await music.start();
  }
  assert.equal(audio.starts, 1);
});

test('An unavailable menu track leaves the output free for Story and can be retried', async () => {
  const { music, sources, audio } = menuDevice();
  audio.prepareScore = () => null;
  await music.start();
  assert.equal(audio.failures, 1);
  assert.equal(audio.releases, 1);
  audio.prepareScore = async () => ({ duration: 81 });
  await music.start();
  assert.equal(sources.length, 1);
  music.stop();
  assert.equal(audio.releases, 2);
});

test('The site asks for automatic sound only when the browser can play it', () => {
  const running = { state: 'running', currentTime: 0 };
  const idle = { state: 'suspended', currentTime: 0 };
  assert.equal(allowOpeningAudio(running), true);
  assert.equal(allowOpeningAudio(idle), false);
  assert.equal(allowOpeningAudio({ ...idle, currentTime: 1.5 }), true);
  assert.equal(allowOpeningAudio(idle, 'allowed'), true);
  for (const policy of ['allowed-muted', 'disallowed']) assert.equal(allowOpeningAudio(running, policy), false);
  assert.equal(allowOpeningAudio({ state: 'closed' }, 'allowed'), false);
  assert.equal(allowOpeningAudio({ state: 'interrupted' }, 'allowed'), false);
  assert.equal(allowOpeningAudio(null), false);
});

test('Mute carries over to the next visit when storage is available', () => {
  const site = new Map();
  const storage = { getItem: k => site.get(k), setItem: (k, v) => site.set(k, v) };
  assert.equal(openingMuted(storage), false);
  rememberOpeningSound(storage, false);
  assert.equal(openingMuted(storage), true);
  rememberOpeningSound(storage, true);
  assert.equal(openingMuted(storage), false);
  const closed = { getItem() { throw Error(); }, setItem() { throw Error(); } };
  assert.equal(openingMuted(closed), false);
  assert.doesNotThrow(() => rememberOpeningSound(closed, false));
});
