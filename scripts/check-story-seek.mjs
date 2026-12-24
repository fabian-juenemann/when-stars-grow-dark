// node --import ../cosmos-chrome-guard.mjs scripts/check-story-seek.mjs LOCAL_URL --run NEW_DIRECTORY
// One local page. Real touch sequences include compatibility events that a
// synthetic pointer event or a mouse drag cannot exercise on a range input.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

// The film has one clock. Its length stands in data/narration.json.
const { duration } = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url), 'utf8'));
const STORY_END = duration, LENGTH = `${Math.floor(Math.round(duration) / 60)}:${String(Math.round(duration) % 60).padStart(2, '0')}`;

const entry = new URL(process.argv[2]);
entry.searchParams.set('intro', '0');
assert(['http:', 'https:'].includes(entry.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname));
const out = resolve(process.argv[process.argv[3] === '--run' ? 4 : 3]);
mkdirSync(out, { recursive: false });
const report = { errors: [], samples: [], listening: 'Check the sound across the release by ear.' };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
  '--disable-background-networking', '--enable-gpu', '--autoplay-policy=user-gesture-required', '--disk-cache-size=16777216'
] });
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text().slice(0, 180)); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === entry.origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  await page.goto(entry.href, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, { timeout: 85000 });
  await page.locator('#btnStartStory').tap();
  await page.waitForFunction(() => {
    const { engine, audio } = window.__GAIA_DOKU__;
    return !document.body.classList.contains('has-gate') && engine.mode === 'film' &&
      !engine.paused && audio.isVoiceSpeaking('film');
  }, null, { timeout: 45000 });
  await page.evaluate(() => {
    const { engine, audio } = window.__GAIA_DOKU__;
    const probe = window.seekProbe = { seeks: [], resets: 0 };
    const seek = engine.seek.bind(engine), reset = audio.notifySeek.bind(audio);
    engine.seek = (target, play) => { probe.seeks.push(target); return seek(target, play); };
    audio.notifySeek = (...args) => { probe.resets++; return reset(...args); };
  });
  const slider = page.getByRole('slider', { name: 'Documentary timeline' });
  const client = await page.context().newCDPSession(page);
  const touch = (type, x, y) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: x == null ? [] : [{ x, y, id: 5, radiusX: 4, radiusY: 4 }]
  });
  const capture = async label => {
    const data = await page.evaluate(() => {
      const { engine, audio } = window.__GAIA_DOKU__;
      const preview = document.querySelector('#transport.seeking .seek-chapter');
      const rect = node => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [x, y, width, height];
      };
      return {
        width: innerWidth, time: engine.time, paused: engine.paused, ...window.seekProbe,
        voice: audio.activeCueId, voiceTime: audio.voiceEl?.currentTime, speaking: audio.isVoiceSpeaking('film'),
        clocks: [...document.querySelectorAll('#transport .clock')].filter(el => el.getClientRects().length).length,
        rails: document.querySelectorAll('#transport .rail-track').length,
        hiddenDuration: document.getElementById('clockEnd').hidden,
        rail: rect(document.querySelector('#seek')), chapters: rect(document.querySelector('#actNav')),
        preview: preview && {
          rect: rect(preview), stamp: document.querySelector('#clockNow').textContent, chapter: preview.textContent,
          overflow: preview.scrollWidth - preview.clientWidth
        }
      };
    });
    assert.equal(data.clocks, 1, 'Only the current or target time should be visible');
    assert.equal(data.rails, 1, 'Only one timeline should be visible');
    assert(data.hiddenDuration);
    report.samples.push({ label, ...data });
    return data;
  };
  const shot = label => page.screenshot({ path: resolve(out, label + '.jpg'), type: 'jpeg', quality: 90, scale: 'css' });
  const checkGeometry = (before, active) => {
    assert.deepEqual(active.rail, before.rail, 'Slider moved underneath the finger');
    assert.deepEqual(active.chapters, before.chapters, 'Chapter row moved');
    assert(active.preview.rect[1] >= before.rail[1] + before.rail[3] - 1);
    assert(active.preview.overflow <= 1);
    assert.doesNotMatch(active.preview.chapter, /\d:\d/);
  };
  const begin = await capture('playing');
  assert.equal(Number(await slider.getAttribute('max')), STORY_END);
  assert.match(await slider.getAttribute('aria-valuetext'), new RegExp(` of ${LENGTH} · `));
  const [left, top, width, height] = begin.rail;
  const centre = left + width / 2, y = top + height / 2;
  await touch('touchStart', centre, y);
  const targetX = left + width * .77;
  for (const fraction of [.18, .47, .74, 1]) await touch('touchMove', centre + (targetX - centre) * fraction, y);
  await page.locator('#transport.seeking .seek-chapter').waitFor();
  await shot('320-preview');
  const preview = await capture('playing drag');
  checkGeometry(begin, preview);
  assert.equal(preview.preview.chapter, '06 Three more');
  assert.equal(preview.voice, begin.voice);
  assert(preview.speaking && preview.voiceTime > begin.voiceTime);
  assert.deepEqual(preview.seeks, []);
  assert.equal(preview.resets, 0);
  await touch('touchEnd');
  await page.waitForFunction(() => window.seekProbe.resets >= 1);
  await page.locator('#btnPlay').tap();
  await page.waitForFunction(() => window.__GAIA_DOKU__.engine.paused);
  const released = await capture('released and paused');
  assert.equal(released.preview, null);
  assert.equal(released.seeks.length, 1);
  assert.equal(released.resets, 1);
  const [m, s] = preview.preview.stamp.split(':').map(Number);
  assert.equal(Math.floor(released.seeks[0]), 60 * m + s, 'Release time differs from preview');

  await page.setViewportSize({ width: 393, height: 852 });
  await page.waitForFunction(() => innerWidth === 393);
  const paused = await capture('paused');
  const [l, t, w, h] = paused.rail;
  const thumb = l + w * paused.time / STORY_END, line = t + h / 2;
  await touch('touchStart', thumb + 4, line);
  await touch('touchMove', thumb - 78, line);
  await page.locator('#transport.seeking .seek-chapter').waitFor();
  await shot('393-preview');
  checkGeometry(paused, await capture('paused drag'));
  await touch('touchCancel');
  await page.locator('#transport.seeking').waitFor({ state: 'detached' });
  const cancelled = await capture('cancelled');
  assert.equal(cancelled.time, paused.time);
  assert.deepEqual(cancelled.seeks, paused.seeks);
  assert.equal(cancelled.resets, paused.resets);
  assert.equal(cancelled.preview, null);
  assert(cancelled.paused);
  await shot('393-restored');

  await slider.focus();
  const from = Number(await slider.inputValue());
  await page.keyboard.press('ArrowRight');
  const key = await capture('native keyboard');
  assert.equal(key.seeks.length, 2);
  assert(Math.abs(key.seeks.at(-1) - from - .05) < .001);
  assert(key.paused && !key.preview);
  assert.equal(await slider.evaluate(input => document.activeElement === input), true);
  await page.touchscreen.tap(l + .25 * w, line);
  const tap = await capture('tap');
  assert.equal(tap.seeks.length, 3);
  assert(Math.abs(tap.seeks.at(-1) / STORY_END - .25) <= 1 / w && tap.paused && !tap.preview);

  const mid = l + w / 2;
  const outer = 69.8 / STORY_END;
  const aim = l + w * outer;
  await touch('touchStart', mid, line);
  await touch('touchMove', aim, line);
  await page.locator('#transport.seeking .seek-chapter').waitFor();
  const planets = await capture('third chapter');
  assert.equal(planets.preview.chapter, '03 Home');
  assert.match(await slider.getAttribute('aria-valuetext'), new RegExp(` of ${LENGTH} · 03 Home$`));
  assert.deepEqual(planets.seeks, tap.seeks);
  await touch('touchEnd');
  await page.waitForFunction(() => window.seekProbe.seeks.length === 4);
  const passage = await capture('third chapter release');
  const target = passage.seeks.at(-1);
  assert(Math.abs(target - 69.8) < STORY_END / w);
  const [mm, ss] = planets.preview.stamp.split(':').map(Number);
  assert.equal(Math.floor(target), 60 * mm + ss);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ArrowRight');
  const forward = await capture('five seconds ahead');
  assert(Math.abs(forward.seeks.at(-1) - target - 5) < 1e-6);
  const readout = await page.locator('#clockNow').boundingBox();
  const x = readout.x + readout.width / 2, cy = readout.y + readout.height / 2;
  await touch('touchStart', x, cy);
  await touch('touchMove', x + 36, cy);
  await page.locator('#transport.seeking .seek-chapter').waitFor();
  await shot('clock-drag');
  const dragging = await capture('clock preview');
  checkGeometry(forward, dragging);
  assert.deepEqual(dragging.seeks, forward.seeks);
  await touch('touchEnd');
  const committed = await capture('clock release');
  assert.equal(committed.seeks.length, forward.seeks.length + 1);
  const [minutes, seconds] = dragging.preview.stamp.split(':').map(Number);
  assert.equal(Math.floor(committed.seeks.at(-1)), 60 * minutes + seconds);
  assert(committed.paused && !committed.preview);
  await page.touchscreen.tap(x, cy);
  assert.deepEqual((await capture('clock tap')).seeks, committed.seeks);
  assert.deepEqual(report.errors, []);
  console.log('Story timeline passed, including live narration, touch release, cancellation, tap and keyboard');
} catch (error) {
  report.failure = error.stack || error.message;
  throw error;
} finally {
  writeFileSync(resolve(out, 'status.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
