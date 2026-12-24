// Local browser regression checks. Serve the built app first, then run
// node scripts/check-experience.mjs [http://127.0.0.1:4184/] [--full] [--resources] [--seeks] [--loops]
// --parts=keyboard,early,phone,direct,guide runs only the named basic parts.
// Use --seeks for a short probe of direct jumps and --full for the complete performance.
// The soundtrack is checked separately from narration and effects.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { RedFormat, RGBAFormat } from 'three';
import { inFlight, press } from './quiet-edges.mjs';

const args = process.argv.slice(2);
const base = new URL(args.find(arg => !arg.startsWith('--')) || 'http://127.0.0.1:4184/');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Use a local build');
const recordings = {
  wonder: { file: 'score-wonder.mp3', seconds: 79.744 },
  precision: { file: 'score-precision.mp3', seconds: 80.294 },
  stellarAwe: { file: 'score-stellar-awe.mp3', seconds: 75.244 }
};
const stems = Object.keys(recordings);
// The pieces of the film in their order, and the moments at which they change.
const { music, cuesStory } = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url), 'utf8'));
const order = ['wonder', 'precision', 'stellarAwe', 'wonder'], cuts = music.slice(1).map(([at]) => at), begins = id => cuesStory.find(c => c.id === id).start;
assert.deepEqual(music.map(([, stem]) => stem), order);
const musicFiles = new Set(Object.values(recordings).map(r => r.file));
const downloads = new WeakMap();
const changeAt = (cut, rate = 1) => cut - 4.5 * rate;
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--disable-background-networking', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist',
    '--autoplay-policy=user-gesture-required', '--disk-cache-size=16777216']
});
const errors = [];
async function pageFor(phone = false) {
  const page = await browser.newPage(phone ? {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 FxiOS/142.0 Mobile/15E148 Safari/605.1.15',
    viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true
  } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  page.on('pageerror', err => errors.push(err.message));
  const loaded = new Set();
  downloads.set(page, loaded);
  page.on('request', request => {
    const path = decodeURIComponent(new URL(request.url()).pathname);
    const file = path.split('/').pop();
    if (/\/audio\/story\//i.test(path) ||
        (/^(?:score[-_]|light[-_]|planets[_-]).*\.mp3$/i.test(file) && !musicFiles.has(file))) {
      errors.push('Unexpected soundtrack request for ' + file);
    }
  });
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (response.ok() && /\.mp3$/i.test(path)) loaded.add(path.split('/').pop());
  });
  page.setDefaultTimeout(45000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === base.origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(mobile => {
    window.testLoading = { gate: false, leaks: 0 };
    const observer = new MutationObserver(() => {
      if (!document.body?.classList.contains('loading')) return;
      const gate = document.getElementById('startGate');
      const app = document.getElementById('app');
      const progress = document.getElementById('gatePrepWrap');
      if (gate && !gate.hidden) window.testLoading.gate = true;
      if ((gate && !gate.inert) || (app && !app.inert) || (progress && progress.getAttribute('aria-live') !== 'off')) {
        window.testLoading.leaks++;
      }
    });
    observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['inert', 'hidden', 'aria-live'] });
    if (!mobile) return;
    // Omit Chrome's desktop memory hint when exercising the touch profile.
    Object.defineProperty(navigator, 'deviceMemory', { value: undefined });
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 6 });
    for (const key of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, key, { get() { throw new DOMException('Storage denied', 'SecurityError'); } });
    }
    for (const key of ['fullscreenEnabled', 'webkitFullscreenEnabled', 'exitFullscreen', 'webkitExitFullscreen']) {
      Object.defineProperty(document, key, { value: undefined });
    }
    for (const key of ['requestFullscreen', 'webkitRequestFullscreen']) {
      Object.defineProperty(Element.prototype, key, { value: undefined });
    }
    // Record the app's request. A simulated session cannot test an iPhone's ringer.
    window.audioSessionRequests = [];
    Object.defineProperty(navigator, 'audioSession', {
      configurable: true,
      value: {
        set type(value) {
          window.audioSessionRequests.push([value, navigator.userActivation.isActive]);
        }
      }
    });
    window.mediaStarts = 0;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = async function () {
      window.mediaStarts++;
      if (window.allowPlayback) return play.call(this);
      throw new DOMException('Activation required', 'NotAllowedError');
    };
  }, phone);
  return page;
}

const focused = page => page.evaluate(() => document.activeElement?.id || '');
const ready = page => page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'));
async function visibleTree(client) {
  const { nodes } = await client.send('Accessibility.getFullAXTree');
  return nodes.filter(n => !n.ignored).map(n => [n.role.value, n.name?.value || '']);
}

// Observe the output of the music EQ and fader. Voice and effects only join
// the signal further downstream. Count a title only when its deck plays alone.
function watchMusic({ recordings, continuous = false }) {
  const { audio, engine } = window.__GAIA_DOKU__;
  const report = { peak: {}, maxHeld: 0, maxDecks: 0, musicOnly: 0, changes: [], fades: [], issues: [] };
  let meter, samples, lastSample = -Infinity, previous, fadeAt, isolated, isolatedAt, frame;
  function issue(message) {
    if (!report.issues.includes(message)) report.issues.push(message);
  }
  function solo(key) {
    const deck = audio._stemDecks.get(key);
    return key === audio.activeStemKey && audio._stemLoop.size === 1 &&
      audio._stemDecks.size === 1 && audio._stemLoading.size === 0 &&
      deck?.src.loop && deck.src.buffer === audio._stemLoop.get(key) && deck.bus.gain.value > .1;
  }
  function observe() {
    frame = requestAnimationFrame(observe);
    if (audio._score || audio._scoreActive) issue('Unexpected segmented soundtrack');
    if (!audio.ctx || !audio.enabled || engine.mode !== 'film') return;
    if (engine.docEdition !== 'story') issue('Unexpected film edition');
    if (!meter) {
      meter = audio.ctx.createAnalyser();
      meter.fftSize = 4096;
      audio.bedGain.connect(meter);
      samples = new Float32Array(meter.fftSize);
    }
    const now = audio.ctx.currentTime, film = engine.time, key = audio.activeStemKey;
    const held = new Set(audio._stemLoop.values());
    for (const [name, deck] of audio._stemDecks) {
      const buf = deck.src.buffer;
      held.add(buf);
      const length = (deck.src.loopEnd || buf?.duration) - deck.src.loopStart;
      if (!recordings[name] || !deck.src.loop || buf !== audio._stemLoop.get(name) ||
          !(deck.src.loopStart >= 0 && length > 0) || deck.src.loopEnd > buf?.duration + .001 ||
          Math.abs(length - recordings[name].seconds) > .6)
        issue('Unexpected loop or detached buffer for ' + name);
    }
    for (const [name, buf] of audio._stemLoop) {
      if (!recordings[name] || !(buf instanceof AudioBuffer) || buf.numberOfChannels !== 2 ||
          buf.sampleRate !== audio.ctx.sampleRate || buf.duration < 70 || buf.duration > 91)
        issue('Unexpected decoded recording for ' + name);
    }
    report.maxHeld = Math.max(report.maxHeld, held.size);
    report.maxDecks = Math.max(report.maxDecks, audio._stemDecks.size);
    if (key && key !== previous) {
      report.changes.push({ name: key, film, at: now });
      previous = key;
    }
    if (audio._stemDecks.size === 2) fadeAt ??= now;
    else if (fadeAt != null) {
      report.fades.push(now - fadeAt);
      fadeAt = null;
    }
    if (now - lastSample < .08) return;
    lastSample = now;
    meter.getFloatTimeDomainData(samples);
    let peak = 0;
    for (const x of samples) peak = Math.max(peak, Math.abs(x));
    if (!(audio.master.gain.value > .1 && audio._mixTrim.gain.value > .1)) peak = 0;
    probe.peak = peak;
    // Discard the analyser history of the preceding deck after a fade.
    const single = key && solo(key) ? key : null;
    if (single !== isolated) {
      isolated = single;
      isolatedAt = now;
    }
    if (single && now - isolatedAt > .2)
      report.peak[single] = Math.max(report.peak[single] ?? 0, peak);
    if (continuous && !audio.isVoiceSpeaking()) report.musicOnly = Math.max(report.musicOnly, peak);
  }
  const probe = window.originalMusic = { report, solo, peak: 0, stop() {
    cancelAnimationFrame(frame);
    if (meter) audio.bedGain.disconnect(meter);
    return report;
  } };
  observe();
}

async function hearOriginal(page, key) {
  await page.waitForFunction(k => window.originalMusic.solo(k) &&
    window.originalMusic.report.peak[k] > .0002, key);
}

async function verifyMusic(page, names = stems) {
  const result = await page.evaluate(() => window.originalMusic.stop());
  assert.deepEqual(result.issues, []);
  assert.ok(result.maxHeld >= 1 && result.maxHeld <= 2 && result.maxDecks <= 2,
    'Expected at most two original music buffers during a transition');
  for (const name of names) {
    assert.ok(downloads.get(page).has(recordings[name].file), 'Missing original file for ' + name);
    assert.ok(result.peak[name] > .0002, 'Silent music bus for ' + name);
  }
  return result;
}

function appState() {
  const { engine, audio, hud } = window.__GAIA_DOKU__ ?? {};
  const gate = document.getElementById('startGate');
  return {
    loading: document.body.classList.contains('loading'), focus: document.activeElement?.id,
    gate: gate && !gate.hidden && gate.className, busy: gate?.getAttribute('aria-busy'),
    preparing: engine?.filmPrepPending, progress: document.getElementById('gatePrep')?.textContent, rehearsal: hud?.rehearsalState,
    mode: engine?.mode, scene: engine?.activeSceneKey, time: engine?.time, playing: engine?.playing,
    sound: audio && [audio.enabled, audio.ctx?.state, audio.activeCueId, audio.isVoiceSpeaking(), audio._playBlocked],
    voice: audio?.voiceEl && [audio.voiceEl.paused, audio.voiceEl.readyState, audio.voiceEl.currentTime, audio.voiceEl.error?.message],
    visible: document.visibilityState, focused: document.hasFocus()
  };
}

async function checkKeyboard() {
  const page = await pageFor();
  const client = await page.context().newCDPSession(page);
  await client.send('Accessibility.enable');
  // Hold back the narration, so that the loader stays for as long as this looks at it.
  let release;
  const held = new Promise(done => { release = done; });
  await page.route('**/narration.json*', async route => { await held; await route.continue(); });
  await page.goto(new URL('index.html?intro=0', base).href, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('body.loading');
  for (const key of ['Tab', 'Shift+Tab', 'Enter', 'Space']) {
    await page.keyboard.press(key);
    assert.ok(await page.evaluate(() => !document.activeElement?.closest('#app, #startGate')));
  }
  const during = await visibleTree(client);
  assert.ok(during.some(([role]) => role === 'status'), 'The loader is exposed');
  assert.ok(!during.some(([role]) => ['main', 'button', 'dialog', 'slider'].includes(role)), 'Hidden controls leaked');
  release();
  await page.waitForFunction(() => document.activeElement?.id === 'startGate');
  assert.equal(await page.evaluate(() => typeof window.__GAIA_DOKU__), 'undefined', 'The start screen waited for the engine');
  assert.deepEqual(await page.evaluate(() => window.testLoading), { gate: false, leaks: 0 });
  assert.equal(await page.locator('#gatePrepWrap').getAttribute('aria-live'), 'polite');
  const gate = await visibleTree(client);
  assert.ok(gate.some(([role, name]) => role === 'dialog' && /WHEN STARS/i.test(name)));
  assert.ok(!gate.some(([role]) => role === 'main'));
  for (const id of ['btnStartStory', 'btnStartExplore', 'btnGateSound', 'btnGateCc', 'btnGateFull']) {
    await page.keyboard.press('Tab');
    assert.equal(await focused(page), id);
  }
  await ready(page);
  assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.hud.rehearsalState), 'complete');
  assert.equal(await focused(page), 'btnGateFull', 'The finished engine took the focus');
  console.log('Keyboard and accessibility tree during loading and at the gate passed');
  // The button is a choice for the start. Switched off and on again, it fills the screen at once.
  assert.equal(await page.locator('#btnGateFull').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#btnGateFull').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => !!document.fullscreenElement), false);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !!document.fullscreenElement);
  await page.keyboard.press('f');
  await page.waitForFunction(() => !document.fullscreenElement);
  await page.evaluate(watchMusic, { recordings });
  await page.locator('#btnStartStory').focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !document.getElementById('app').inert && window.__GAIA_DOKU__.audio.isVoiceSpeaking());
  const playing = await visibleTree(client);
  assert.ok(playing.some(([role]) => role === 'main'));
  assert.ok(!playing.some(([role]) => role === 'dialog'));
  assert.ok(playing.some(([role, name]) => role === 'button' && /^Pause$/i.test(name)));
  assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.audio.voiceEl instanceof HTMLMediaElement), true);
  await hearOriginal(page, 'wonder');
  await verifyMusic(page, ['wonder']);
  console.log('Native fullscreen, keyboard start and separate desktop music passed');
  await page.close();
}

// A visitor may choose before the 3D scenes exist. The start screen then waits, says so and does what was asked.
async function checkEarlyChoice() {
  for (const [button, mode] of [['btnStartExplore', 'free'], ['btnStartStory', 'film']]) {
    const page = await pageFor();
    await page.goto(new URL('index.html?intro=0', base).href, { waitUntil: 'domcontentloaded' });
    await page.locator('#' + button).click();
    const waiting = await page.evaluate(() => ({
      early: !window.__GAIA_DOKU__, busy: document.getElementById('startGate').getAttribute('aria-busy'),
      progress: !document.getElementById('gatePrepWrap').hidden, app: document.getElementById('app').inert
    }));
    assert.deepEqual(waiting, { early: true, busy: 'true', progress: true, app: true });
    await ready(page);
    await page.waitForFunction(mode => window.__GAIA_DOKU__.engine.mode === mode && !document.getElementById('app').inert &&
      document.getElementById('startGate').hidden, mode);
    await page.close();
  }
  console.log('Choices made before the engine is ready passed');
}

async function checkPhone() {
  const page = await pageFor(true);
  await page.goto(new URL('index.html?intro=0', base).href);
  await ready(page);
  await page.locator('#btnGateFull').tap();
  assert.equal(await page.locator('#btnGateFull').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#btnLeaveCinema').isVisible(), false);
  assert.match(await page.locator('#gateViewHint').innerText(), /Home Screen/);
  for (const [width, height] of [[393, 852], [852, 393], [667, 320], [320, 568]]) {
    await page.setViewportSize({ width, height });
    const inBounds = await page.evaluate(() => [...document.querySelectorAll('#startGate button')].every(el => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    }));
    assert.ok(inBounds, 'Start controls should fit at ' + width + ' x ' + height);
  }
  await page.setViewportSize({ width: 393, height: 852 });
  assert.deepEqual(await page.evaluate(() => window.audioSessionRequests), []);
  await page.locator('#btnStartStory').tap();
  assert.deepEqual(await page.evaluate(() => window.audioSessionRequests[0]), ['playback', true]);
  console.log('The start gesture requests a playback audio session');
  await page.locator('#btnLeaveCinema').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#transport').isVisible(), false);
  await page.waitForFunction(() => document.getElementById('subtitleWrap').classList.contains('is-visible'));
  assert.equal(await page.locator('#subtitleWrap').isVisible(), true);
  await page.locator('#btnLeaveCinema').tap();
  await page.locator('#btnSmallFull').tap();
  await page.locator('#btnLeaveCinema').tap();
  assert.equal(await page.locator('#transport').isVisible(), true);
  console.log('Mobile portrait, landscape and cinema controls passed');

  await page.waitForFunction(() => window.__GAIA_DOKU__.audio.isVoiceSpeaking());
  await page.evaluate(() => window.__GAIA_DOKU__.engine.seek(21.5, true));
  await page.waitForFunction(() => {
    const { audio, narration } = window.__GAIA_DOKU__;
    return audio.activeCueId === narration.cuesStory[3].id && audio.isVoiceSpeaking() && audio.voiceEl.currentTime > 0.6;
  });
  const result = await page.evaluate(async () => {
    const { audio } = window.__GAIA_DOKU__;
    const meter = audio.ctx.createAnalyser();
    meter.fftSize = 4096;
    const samples = new Float32Array(meter.fftSize);
    audio.voiceBus.connect(meter);
    let peak = 0;
    for (let i = 0; i < 10; i++) {
      await new Promise(resolve => setTimeout(resolve, 75));
      meter.getFloatTimeDomainData(samples);
      for (const x of samples) peak = Math.max(peak, Math.abs(x));
    }
    audio.voiceBus.disconnect(meter);
    return { peak, mediaStarts: window.mediaStarts };
  });
  assert.ok(result.peak > 0.005, 'The narration signal must be audible independently of music');
  assert.equal(result.mediaStarts, 0);
  await page.locator('#btnPlay').tap();
  await page.waitForFunction(() => window.__GAIA_DOKU__.audio.voiceEl.paused);
  const position = await page.evaluate(() => window.__GAIA_DOKU__.audio.voiceEl.currentTime);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.audio.voiceEl.currentTime), position);
  await page.locator('#btnPlay').tap();
  await page.waitForFunction(t => window.__GAIA_DOKU__.audio.voiceEl.currentTime > t + 0.25, position);
  console.log('Private storage, chapter two narration, pause and resume passed');

  // Continue the route test on a long sentence.
  await page.evaluate(t => window.__GAIA_DOKU__.engine.seek(t, true), begins('f03_4') + 2.7);
  await page.waitForFunction(() => {
    const { audio } = window.__GAIA_DOKU__;
    return audio.activeCueId === 'f03_4' && audio.isVoiceSpeaking('film');
  });
  // The faster, pitch-preserving route must offer a way back if native play fails.
  await page.locator('#btnRate').tap();
  await page.locator('#btnResumeVoice').waitFor({ state: 'visible' });
  await page.evaluate(() => { window.allowPlayback = true; });
  await page.locator('#btnResumeVoice').tap();
  await page.waitForFunction(() => {
    const { audio } = window.__GAIA_DOKU__;
    return audio.voiceEl instanceof HTMLMediaElement && audio.isVoiceSpeaking() && audio.voiceEl.playbackRate === 1.5;
  });
  assert.equal(await page.locator('#btnResumeVoice').isVisible(), false);
  await page.locator('#btnRate').tap();
  await page.locator('#btnRate').tap();
  await page.waitForFunction(() => {
    const { audio } = window.__GAIA_DOKU__;
    return !(audio.voiceEl instanceof HTMLMediaElement) && audio.isVoiceSpeaking() && audio.rate === 1;
  });
  console.log('Manual recovery after a denied play and return to normal speed passed');
  const client = await page.context().newCDPSession(page);
  await page.setViewportSize({ width: 852, height: 393 });
  await client.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 59, right: 59, top: 0, bottom: 21 } });
  for (const [mode, button] of [['film', '#btnSmallFull'], ['free', '#btnFull']]) {
    if (mode === 'free') await page.locator('#modeFree').tap();
    await page.waitForFunction(mode => window.__GAIA_DOKU__.engine.mode === mode, mode);
    if (mode === 'free') await inFlight(page);
    const target = page.locator(mode === 'free' ? '#qFull' : button);
    await target.waitFor({ state: 'visible' });
    const box = await target.boundingBox();
    assert.ok(box.x >= 59 && box.x + box.width <= 852 - 59, 'Control inside the safe area in ' + mode);
    await target.tap();
    if (mode === 'free') for (const id of ['#freeBar', '#qRow', '#qTools', '#qDepth', '#qMenu']) assert.equal(await page.locator(id).isVisible(), false, id);
    await page.locator('#btnLeaveCinema').tap();
    await page.locator(mode === 'free' ? '#qTools' : button).waitFor();
  }
  console.log('Landscape safe areas and cinema in Story and Explore passed');

  // The stars of release 2.0 have no recordings, so the interruption meets a long sentence of the film.
  await page.evaluate(t => {
    const { engine } = window.__GAIA_DOKU__;
    engine.setMode('film');
    engine.seek(t, true);
  }, begins('f03_4') + 2.7);
  await page.waitForFunction(() => {
    const { audio } = window.__GAIA_DOKU__;
    return audio.isVoiceSpeaking('film') && audio.voiceEl.currentTime > 0.5;
  });
  await page.evaluate(() => window.__GAIA_DOKU__.audio.ctx.suspend());
  await page.waitForFunction(() => window.__GAIA_DOKU__.audio._voicePausedByCtx);
  const resumed = await page.evaluate(async () => {
    const { audio } = window.__GAIA_DOKU__;
    const voice = audio.voiceEl;
    const t = voice.currentTime;
    audio.setHidden(true);
    const changed = new Promise(resolve => audio.ctx.addEventListener('statechange', resolve, { once: true }));
    await Promise.race([
      Promise.all([audio.ctx.resume(), changed]),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Audio clock did not resume')), 4000))
    ]);
    const silent = voice.paused;
    audio.setHidden(false);
    return { silent, offset: Math.abs(voice.currentTime - t), speaking: audio.isVoiceSpeaking('film') };
  });
  assert.ok(resumed.silent && resumed.speaking && resumed.offset < 0.1);
  console.log('An interrupted sentence resumed at the same position after returning');
  await page.close();
}

async function checkDirect() {
  const page = await pageFor();
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await page.goto(new URL('index.html?paused=1', base).href);
  await ready(page);
  assert.ok(await page.evaluate(() => !document.getElementById('app').inert && document.getElementById('startGate').hidden));
  await page.locator('#btnPlay').focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !window.__GAIA_DOKU__.engine.paused);
  await page.locator('#btnFull').click();
  await page.locator('#btnLeaveCinema').waitFor({ state: 'visible' });
  assert.equal(await focused(page), 'btnLeaveCinema');
  await page.mouse.move(400, 400);
  await page.mouse.down();
  await page.mouse.move(510, 420, { steps: 6 });
  await page.mouse.up();
  assert.equal(await page.locator('#btnLeaveCinema').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await focused(page), 'btnFull');
  assert.equal(await page.locator('#btnLeaveCinema').isVisible(), false);
  await page.close();
  console.log('Direct link, refused fullscreen request and focus on return passed');
}

async function checkGuide() {
  const page = await pageFor();
  await page.goto(new URL('index.html?intro=0', base).href);
  await ready(page);
  await page.locator('#btnStartExplore').click();
  await page.waitForFunction(()=>window.__GAIA_DOKU__.engine.mode==='free');
  await inFlight(page);
  // Nothing explains itself unasked, apart from one line at the top.
  for (const id of ['#flightTutorial', '#exploreIntro', '#exploreHint', '#freeBar']) assert.equal(await page.locator(id).isVisible(), false, id);
  assert.match(await page.locator('#qHint').textContent(), /drag/);
  await page.keyboard.press('g');
  await page.locator('#btnEiNext').click();
  await page.keyboard.press('w');
  assert.ok(await page.locator('#eiBody [data-step="move"].is-done').count());
  await page.locator('#btnEiNext').click();
  await page.locator('#btnEiNext').click();
  assert.equal(await page.locator('#exploreIntro').isVisible(), false);
  await page.keyboard.press('g');
  assert.equal(await page.locator('#exploreIntro').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#exploreIntro').isVisible(), false);
  await page.close();
  console.log('Explore guide, movement mark and reopening passed');
}

// Compare the one-channel map of the Moon with its four-channel original at exactly the same camera and time.
// Changing the texture format is restricted to this isolated test page.
function comparePixels({ red, rgba }) {
  const { engine } = window.__GAIA_DOKU__;
  const { stage, renderer, activeScene } = engine;
  const gl = renderer.getContext();
  const maps = new Set();
  activeScene.traverseVisible(object => {
    for (const mat of [object.material].flat()) {
      for (const { value } of Object.values(mat?.uniforms || {})) {
        if (value?.isTexture && /earth-water|moon-height/.test(value.name)) maps.add(value);
      }
    }
  });
  if (!maps.size || [...maps].some(t => t.format !== red)) throw new Error('Expected a red-channel texture');
  function draw(format) {
    for (const map of maps) {
      if (map.format === format) continue;
      map.format = format;
      map.needsUpdate = true;
      renderer.initTexture(map);
    }
    stage.pass.render(stage);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  }
  const actual = draw(red);
  const reference = draw(rgba);
  const repeat = draw(red);
  let changed = 0, unstable = 0, lit = 0;
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] !== reference[i]) changed++;
    if (actual[i] !== repeat[i]) unstable++;
    if (i % 4 !== 3 && actual[i]) lit++;
  }
  return { changed, unstable, blank: !lit, error: gl.getError() };
}

// The list of stars in Explore: every kind of cause shows its own stars with a name, and a view at rest leaves them where they are.
async function checkKinds(page) {
  await page.evaluate(async () => { const { engine, hud } = window.__GAIA_DOKU__; engine.setMode('free'); await engine.goFreeStop('discover'); hud.openStars(); });
  await page.locator('#mapDock').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !window.__GAIA_DOKU__.engine.inFlight);
  const result = await page.evaluate(async () => {
    const { engine } = window.__GAIA_DOKU__, frame = () => new Promise(resolve => requestAnimationFrame(resolve)), ids = new Set(engine.allStars.map(star => star.id));
    // The gold stars carry their names in a layer of their own. A kind without gold stars has plain names.
    const layers = ['explorePins', 'storyNames'].map(id => document.getElementById(id));
    const idOf = node => node.dataset.object ?? node.dataset.pinId;
    const stars = () => [...layers[0].querySelectorAll('button'), ...layers[1].querySelectorAll('.story-name.on')]
      .filter(node => ids.has(idOf(node)) && !node.hidden && node.style.display !== 'none');
    const place = node => { const { left, top } = node.getBoundingClientRect(); return Math.round(left) + ' ' + Math.round(top); };
    const kindOf = new Map(engine.allStars.map(star => [star.id, star.cause_kind]));
    const filters = [...document.querySelectorAll('.f-pill[data-filter]')], empty = [];
    let ownOnly = true;
    for (const button of filters) {
      const key = button.dataset.filter;
      button.click();
      if (engine.mapFilter !== key) throw Error('Filter selection failed');
      // The names of the kind before leave, and the new ones come one after the other.
      for (let i = 0; i < 40; i++) await frame();
      for (let i = 0; i < 80 && !stars().length; i++) await frame();
      if (!stars().length) empty.push(key);
      if (key.startsWith('kind:')) for (const node of stars()) ownOnly &&= 'kind:' + kindOf.get(idOf(node)) === key;
    }
    document.querySelector('.f-pill[data-filter="all"]').click();
    for (let i = 0; i < 150; i++) await frame();
    const before = stars().map(node => [node, place(node)]);
    let changes = 0;
    const observer = new MutationObserver(list => { changes += list.length; });
    for (const layer of layers) observer.observe(layer, { subtree: true, attributes: true, childList: true });
    for (let i = 0; i < 10; i++) await frame();
    observer.disconnect();
    return { filters: filters.length, empty, ownOnly, changes, named: before.length > 0 };
  });
  assert.deepEqual(result, { filters: 12, empty: [], ownOnly: true, changes: 0, named: true });
  // The stars move with the view.
  const name = page.locator('#storyNames .story-name.on').first(), id = await name.getAttribute('data-object'), was = await name.boundingBox();
  await page.evaluate(() => window.__GAIA_DOKU__.engine.goFreeStop('galaxy'));
  await page.waitForTimeout(700);
  const now = await page.locator('#storyNames .story-name.on[data-object="' + id + '"]').boundingBox().catch(() => null);
  assert.ok(!now || now.x !== was.x || now.y !== was.y, 'A name stays with its star');
  console.log('Every kind of cause, idle names and motion passed');
}

async function checkResources(phone) {
  const page = await pageFor(phone);
  const url = new URL('index.html?intro=0', base);
  await page.goto(url.href);
  await ready(page);
  await page.waitForFunction(() => {
    const { engine } = window.__GAIA_DOKU__;
    return !engine.filmPrepPending && !engine.stage.continuous;
  });
  await page.evaluate(watchMusic, { recordings });
  const frame = () => page.evaluate(() => window.__GAIA_DOKU__.engine.stage.frame);
  // A map that arrives late may still draw one more picture. After that the view stays idle.
  let initial = -1, later = await frame();
  for (let i = 0; i < 8 && later !== initial; i++) {
    initial = later;
    await page.waitForTimeout(1000);
    later = await frame();
  }
  assert.equal(later, initial, 'The static opening view should stay idle');
  const normal = page.viewportSize();
  await page.setViewportSize({ width: normal.width - 12, height: normal.height });
  await page.waitForFunction(before => window.__GAIA_DOKU__.engine.stage.frame > before, initial);
  await page.setViewportSize(normal);
  await page.locator('#btnStartStory').click();
  await page.waitForFunction(() => {
    const { engine, audio } = window.__GAIA_DOKU__;
    return engine.stage.continuous && engine.time > 0 && audio.isVoiceSpeaking();
  });
  await page.evaluate(() => window.__GAIA_DOKU__.engine.ensureAllScenes());
  await page.waitForFunction(() => {
    const { audio, engine } = window.__GAIA_DOKU__;
    return audio._sfxBuffers.size === 10 && engine.time > 3.2;
  });
  await hearOriginal(page, 'wonder');
  const result = await page.evaluate(() => {
    const { audio } = window.__GAIA_DOKU__;
    const tracks = [...audio._stemLoop.values()];
    const effects = [...audio._sfxBuffers.values()];
    const playable = new Set([...tracks, ...effects]);
    const extra = new Set();
    for (const map of Object.values(audio)) {
      if (!(map instanceof Map)) continue;
      for (const value of map.values()) {
        if (value instanceof AudioBuffer && !playable.has(value)) extra.add(value);
      }
    }
    let bytes = 0;
    for (const b of playable) {
      if (!(b instanceof AudioBuffer) || !b.length || b.sampleRate !== audio.ctx.sampleRate)
        throw new Error('Invalid decoded recording');
      bytes += b.length * b.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
    }
    return {
      extra: extra.size, count: playable.size, bytes, rate: audio.ctx.sampleRate,
      opening: window.originalMusic.solo('wonder'),
      tracks: tracks.map(b => ({ seconds: b.duration, channels: b.numberOfChannels })),
      effects: effects.length, effectSeconds: effects.reduce((n, b) => n + b.duration * b.numberOfChannels, 0)
    };
  });
  assert.equal(result.extra, 0, 'Unused decoded recordings are retained');
  assert.ok(result.opening, 'Wonder should play alone at the opening');
  assert.equal(result.effects, 10, 'Expected the ten Story effects');
  assert.equal(result.count, 11);
  assert.equal(result.tracks.length, 1);
  assert.equal(result.tracks[0].channels, 2);
  assert.ok(result.effectSeconds > 54 && result.effectSeconds < 60, 'Unexpected effects buffer size');
  const channelSeconds = result.bytes / (result.rate * Float32Array.BYTES_PER_ELEMENT);
  assert.ok(channelSeconds > 208 && channelSeconds < 243, 'Unexpected opening PCM allocation');
  // The Moon behind the Earth, where its map is resolved.
  const before = await frame();
  await page.evaluate(t => window.__GAIA_DOKU__.engine.seek(t, false), begins('f03_3') + 1.3);
  await page.waitForFunction(n => window.__GAIA_DOKU__.engine.stage.frame > n + 4, before);
  const pixels = await page.evaluate(comparePixels, { red: RedFormat, rgba: RGBAFormat });
  assert.deepEqual(pixels, { changed: 0, unstable: 0, blank: false, error: 0 });
  await hearOriginal(page, 'wonder');
  const opening = await verifyMusic(page, ['wonder']);
  assert.equal(opening.maxHeld, 1, 'A second recording was decoded while idle at the opening');
  assert.deepEqual([...downloads.get(page)].filter(f => musicFiles.has(f)), [recordings.wonder.file]);
  if (!phone) await checkKinds(page);
  await page.close();
  console.log((phone ? 'Phone profile' : 'Desktop') + ' passed idle, wake and pixel checks, ' +
    (result.bytes / 1048576).toFixed(2) + ' MiB in music and effects buffers at ' + result.rate + ' Hz');
}

function checkContinuousMusic(stats) {
  assert.deepEqual(stats.changes.map(c => c.name), order);
  assert.equal(stats.maxHeld, 2, 'The original decks did not overlap');
  assert.equal(stats.fades.length, cuts.length, 'Expected one fade for each change');
  for (const [i, cut] of cuts.entries()) {
    const lead = cut - stats.changes[i + 1].film;
    assert.ok(Math.abs(lead - 4.5) < .5, 'Unexpected music lead at ' + cut + ' of ' + lead);
    assert.ok(Math.abs(stats.fades[i] - 9) < .8, 'Unexpected crossfade duration ' + stats.fades[i]);
  }
  assert.ok(stats.musicOnly > .0002, 'Expected audible music between the sentences');
}

// Use an independent paused frame on either side of the change, for all three listening rates.
async function checkMusicChanges(page) {
  const tests = [];
  for (const [i, cut] of cuts.entries()) {
    for (const rate of [1, 1.5, 2]) {
      const centre = changeAt(cut, rate);
      for (const sign of [-1, 1]) {
        const film = centre + sign * .35;
        const first = await page.evaluate(async ({ film, rate }) => {
          const { engine, audio } = window.__GAIA_DOKU__;
          await engine.seek(film, false);
          engine.setRate(rate);
          audio.setFilmRate(rate);
          return engine.stage.frame;
        }, { film, rate });
        await page.waitForFunction(n => window.__GAIA_DOKU__.engine.stage.frame > n + 1, first);
        const name = await page.evaluate(() => window.__GAIA_DOKU__.audio.activeStemKey);
        assert.equal(name, order[sign < 0 ? i : i + 1], 'Wrong track at ' + film + ' and ' + rate + 'x');
        tests.push({ cut, rate, centre, film, name });
      }
    }
    await hearOriginal(page, order[i + 1]);
  }
  console.log(JSON.stringify({ test: 'music-changes', tests }));
}

// Keep seeks separate so the continuous pass can verify every source ending.
async function checkTimedSeeks() {
  const page = await pageFor(true);
  try {
    await page.goto(new URL('index.html?intro=0', base).href);
    await ready(page);
    await page.evaluate(watchMusic, { recordings });
    await page.locator('#btnStartStory').tap();
    await page.waitForFunction(() => {
      const { audio } = window.__GAIA_DOKU__;
      return audio.isVoiceSpeaking('film');
    });
    await hearOriginal(page, 'wonder');
    // Jump into the middle of sentences in every chapter, forwards and backwards.
    // The voice has to enter at the word that belongs to the picture.
    const seeks = [];
    for (const id of ['f02_4', 'f03_4', 'f04_3', 'f05_2', 'f06_2', 'f07_4', 'f08_3', 'f09_2', 'f10_1', 'f11_2', 'f12_4', 'f01_2']) {
      const cue = await page.evaluate(id => {
        const { narration, engine } = window.__GAIA_DOKU__;
        const { start, end } = narration.cuesStory.find(c => c.id === id);
        engine.seek((start + end) / 2, true);
        return { id, start };
      }, id);
      await page.waitForFunction(({ id, start }) => {
        const { audio, engine } = window.__GAIA_DOKU__;
        if (audio.activeCueId !== id || !audio.isVoiceSpeaking('film') || !(audio.voiceEl.currentTime > .3)) return false;
        window.seekDelta = audio.voiceEl.currentTime - (engine.time - start);
        return true;
      }, cue);
      seeks.push({ id, delta: await page.evaluate(() => window.seekDelta) });
    }
    console.log(JSON.stringify({ test: 'story-seeks', units: 'seconds', seeks }));
    assert.ok(seeks.every(s => Math.abs(s.delta) < .25), 'The voice is away from the picture after a seek');
    await checkMusicChanges(page);
    await verifyMusic(page);
  } finally {
    await page.close();
  }
}

// The three boundaries and original recording hashes below were measured
// from v1.0.6. Use a separate page so the verification decodes are never
// included in the playback or memory figures.
async function checkOriginalLoops(rate) {
  const page = await pageFor(false);
  try {
    await page.addInitScript(hz => {
      const Context = window.AudioContext;
      window.AudioContext = class extends Context {
        constructor(options) { super({ ...options, sampleRate: hz }); }
      };
    }, rate);
    const originals = [
      ['wonder', 0, .8, 4, 5.5, '6566102e82e0aac570f52d2c4d49d3432294186ec2b3a05205679ae2d13885e7'],
      ['precision', cuts[0] + 11, 3.75, .5, 5.5, 'cc3d37c6603aabb1cd6a65df59c42e76000d5ea80e4cf60f9b70fa1f1eb61379'],
      ['stellarAwe', cuts[1] + 7, .8, 9, 5, 'cbf554612889cb56cb31d5d09f419b3161618b5b5717fcac86d4c1d8f85f0e47']
    ];
    await page.goto(new URL('index.html?intro=0', base).href);
    await ready(page);
    await page.locator('#btnStartStory').click();
    // Wait for the accepted playback gesture before advancing a chapter.
    await page.waitForFunction(() => {
      const { engine } = window.__GAIA_DOKU__;
      return engine.mode === 'film' && !engine.paused && engine.time > .08;
    });
    let count = 0;
    for (const [key, film, head, tail, seconds, sha] of originals) {
      if (film) await page.evaluate(t => window.__GAIA_DOKU__.engine.seek(t, true), film);
      await page.waitForFunction(k => {
        const a = window.__GAIA_DOKU__.audio;
        return a.activeStemKey === k && a._stemDecks.has(k) && a._stemLoop.size === 1;
      }, key);
      const result = await page.evaluate(async ({ key, file, head, tail, seconds }) => {
        const a = window.__GAIA_DOKU__.audio;
        const deck = a._stemDecks.get(key).src;
        const current = deck.buffer, hz = current.sampleRate;
        const record = performance.getEntriesByType('resource').find(r => new URL(r.name).pathname.endsWith('/' + file));
        if (!record) throw Error('Missing recording ' + key);
        const bytes = await (await fetch(record.name)).arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        const sha = Array.from(digest, x => x.toString(16).padStart(2, '0')).join('');
        const ref = await a.ctx.decodeAudioData(bytes);
        const offset = Math.floor(head * hz), overlap = Math.floor(seconds * hz);
        const length = ref.length - Math.floor(tail * hz) - offset - overlap;
        if (deck.loopStart !== offset / hz || deck.loopEnd !== (offset + length) / hz ||
            !deck.loop || deck.playbackRate.value !== 1 || current.numberOfChannels !== 2 ||
            current !== a._stemLoop.get(key) || current.length !== ref.length) {
          throw Error('Unexpected playback window ' + key);
        }
        const step = (.5 * Math.PI) / overlap;
        let different = 0, peak = 0;
        for (let ch = 0; ch < 2; ch++) {
          const raw = ref.getChannelData(ch), pcm = current.getChannelData(ch);
          for (let i = 0; i < length; i++) {
            const h = i * step;
            const expected = i >= overlap ? raw[offset + i] :
              Math.fround(raw[offset + i] * Math.sin(h) + raw[offset + length + i] * Math.cos(h));
            if (pcm[offset + i] !== expected) different++;
          }
        }
        // Render the initial sample and the join using a real Web Audio
        // source. This also catches a loop that starts one sample early.
        for (const i0 of [0, length - 4096]) {
          const offline = new OfflineAudioContext(2, 8192, hz);
          const src = offline.createBufferSource();
          src.buffer = current;
          src.loop = true;
          src.loopStart = deck.loopStart;
          src.loopEnd = deck.loopEnd;
          src.connect(offline.destination);
          src.start(0, (offset + i0) / hz);
          const rendered = await offline.startRendering();
          for (let ch = 0; ch < 2; ch++) {
            const pcm = current.getChannelData(ch), observed = rendered.getChannelData(ch);
            for (let i = 0; i < observed.length; i++) {
              peak = Math.max(peak, Math.abs(observed[i] - pcm[offset + (i + i0) % length]));
            }
          }
        }
        return { sha, hz, count: length * 2, different, peak };
      }, { key, file: recordings[key].file, head, tail, seconds });
      assert.equal(result.sha, sha, 'The v1.0.6 recording changed for ' + key);
      assert.equal(result.hz, rate);
      assert.equal(result.different, 0, 'Different PCM values in ' + key);
      assert.ok(result.peak <= 1e-6, 'The loop boundary moved in ' + key);
      count += result.count;
    }
    await page.evaluate(() => window.__GAIA_DOKU__.audio.setMix({ musicEnabled: false }));
    await page.waitForFunction(() => {
      const a = window.__GAIA_DOKU__.audio;
      return !a._stemDecks.size && !a._stemLoading.size && !a._stemLoop.size;
    }, null, { timeout: 3000 });
    console.log('Original loops and joins verified at ' + rate + ' Hz, ' + count + ' matching channel samples');
  } finally {
    await page.close();
  }
}

// Run in real time. Seeking cannot verify that one clip hands over to the next.
async function checkWholeStory() {
  const page = await pageFor(true);
  await page.goto(new URL('index.html?intro=0', base).href);
  await ready(page);
  await page.evaluate(watchMusic, { recordings, continuous: true });
  await page.locator('#btnStartStory').tap();
  await page.waitForFunction(() => window.__GAIA_DOKU__.audio.enabled);
  await page.evaluate(() => {
    const { audio, engine, narration } = window.__GAIA_DOKU__;
    const meter = audio.ctx.createAnalyser();
    meter.fftSize = 4096;
    audio.voiceBus.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const clips = narration.cuesStory.map(c => ({
      id: c.id, file: c.audio, musicPeak: 0,
      peak: 0, played: 0, duration: 0, finished: false, elapsed: 0, starts: 0, frameEnded: false
    }));
    const report = window.storyCheck = { clips, blocked: false, rewinds: 0, done: false };
    const observed = new WeakSet();
    let lastSample = -Infinity;
    function sample(time) {
      if (audio._playBlocked) report.blocked = true;
      const current = clips[narration.cuesStory.findIndex(cue => cue.id === audio.activeCueId)];
      const voice = audio.voiceEl;
      if (current && voice) {
        if (voice.currentTime < current.played - 0.05) report.rewinds++;
        if (voice.ended) current.frameEnded = true;
        // A slow frame can skip the last sample or the whole gap between cues.
        // Check the audio clock and the actual source ending independently.
        const source = voice.source;
        if (source && !observed.has(source)) {
          observed.add(source);
          current.starts++;
          const started = voice.started;
          source.addEventListener('ended', () => {
            current.elapsed = audio.ctx.currentTime - started;
            current.finished = voice.ended && voice.offset === voice.duration;
          }, { once: true });
        }
        if (!voice.paused && !voice.ended) {
          current.duration = voice.duration;
          current.expected = audio.durations[current.file];
          current.musicPeak = Math.max(current.musicPeak, window.originalMusic.peak);
          current.played = Math.max(current.played, voice.currentTime);
          if (time - lastSample >= 85) {
            lastSample = time;
            meter.getFloatTimeDomainData(samples);
            for (const x of samples) current.peak = Math.max(current.peak, Math.abs(x));
          }
        }
      }
      if (engine.mode === 'film') requestAnimationFrame(sample);
      else {
        audio.voiceBus.disconnect(meter);
        report.done = true;
      }
    }
    requestAnimationFrame(sample);
  });
  console.log('Measuring all Story clips and original music at normal speed (about seven minutes)');
  await page.waitForFunction(() => window.storyCheck.done, null, { polling: 1000, timeout: 625000 });
  const result = await page.evaluate(() => ({ ...window.storyCheck, mediaStarts: window.mediaStarts }));
  const music = await verifyMusic(page);
  checkContinuousMusic(music);
  assert.equal(result.blocked, false);
  assert.equal(result.rewinds, 0);
  assert.equal(result.mediaStarts, 0);
  assert.equal(result.clips.length, cuesStory.length);
  assert.equal(new Set(result.clips.map(c => c.file)).size, cuesStory.length);
  for (const [i, clip] of result.clips.entries()) {
    assert.ok(downloads.get(page).has(clip.file), 'Missing speech recording ' + clip.id);
    assert.ok(Math.abs(clip.expected - clip.duration) < .15, 'Wrong speech duration in ' + clip.id);
    assert.ok(clip.musicPeak > .0002, 'No independent music signal under ' + clip.id);
    assert.ok(clip.peak > 0.005, 'Silent narration in clip ' + (i + 1));
    assert.ok(clip.starts === 1 && clip.finished && clip.duration > 0 && clip.elapsed >= clip.duration - 0.02,
      'Incomplete clip ' + (i + 1) + ' ' + JSON.stringify(clip));
  }
  const gaps = result.clips.filter(c => !c.frameEnded || c.played < c.duration - 0.15).length;
  console.log('Clip endings missed by frame sampling alone: ' + gaps);
  await page.close();
  console.log('All ' + result.clips.length + ' clips produced a voice signal and played to the end');
}

try {
  const parts = { keyboard: checkKeyboard, early: checkEarlyChoice, phone: checkPhone, direct: checkDirect, guide: checkGuide };
  const only = args.find(arg => arg.startsWith('--parts='))?.slice(8).split(',').filter(Boolean) ?? Object.keys(parts);
  for (const name of only) await parts[name]().catch(async err => {
    // A bare timeout does not say what the app was waiting for.
    for (const page of browser.contexts().flatMap(context => context.pages()))
      console.error(name + ' stopped at ' + JSON.stringify(await page.evaluate(appState).catch(e => e.message)));
    throw err;
  });
  if (args.includes('--resources')) {
    await checkResources(false);
    await checkResources(true);
  }
  if (args.includes('--loops')) for (const hz of [44100, 48000]) await checkOriginalLoops(hz);
  if (args.includes('--full')) await checkWholeStory();
  if (args.includes('--seeks')) await checkTimedSeeks();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
