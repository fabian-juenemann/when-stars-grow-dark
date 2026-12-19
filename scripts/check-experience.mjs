// Local browser regression checks. Serve the built app first, then run
// node scripts/check-experience.mjs [http://127.0.0.1:4180/] [--full] [--resources]
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { RedFormat, RGBAFormat } from 'three';

const args = process.argv.slice(2);
const base = new URL(args.find(arg => !arg.startsWith('--')) || 'http://127.0.0.1:4180/');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Use a local build');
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

async function checkKeyboard() {
  const page = await pageFor();
  const client = await page.context().newCDPSession(page);
  await client.send('Accessibility.enable');
  await page.goto(new URL('index.html', base).href, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('body.loading.ui-rehearsal');
  for (const key of ['Tab', 'Shift+Tab', 'Enter', 'Space']) {
    await page.keyboard.press(key);
    assert.ok(await page.evaluate(() => !document.activeElement?.closest('#app, #startGate')));
  }
  const during = await visibleTree(client);
  assert.ok(during.some(([role]) => role === 'status'), 'The loader is exposed');
  assert.ok(!during.some(([role]) => ['main', 'button', 'dialog', 'slider'].includes(role)), 'Hidden controls leaked');
  await ready(page);
  await page.waitForFunction(() => document.activeElement?.id === 'startGate');
  assert.deepEqual(await page.evaluate(() => window.testLoading), { gate: true, leaks: 0 });
  assert.equal(await page.locator('#gatePrepWrap').getAttribute('aria-live'), 'polite');
  const gate = await visibleTree(client);
  assert.ok(gate.some(([role, name]) => role === 'dialog' && /WHEN STARS/i.test(name)));
  assert.ok(!gate.some(([role]) => role === 'main'));
  for (const id of ['btnStartStory', 'btnStartExplore', 'btnGateSound', 'btnGateCc', 'btnGateFull']) {
    await page.keyboard.press('Tab');
    assert.equal(await focused(page), id);
  }
  console.log('Keyboard and accessibility tree during loading and at the gate passed');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !!document.fullscreenElement);
  await page.keyboard.press('f');
  await page.waitForFunction(() => !document.fullscreenElement);
  await page.locator('#btnStartStory').focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !document.getElementById('app').inert && window.__GAIA_DOKU__.audio.isVoiceSpeaking());
  const playing = await visibleTree(client);
  assert.ok(playing.some(([role]) => role === 'main'));
  assert.ok(!playing.some(([role]) => role === 'dialog'));
  assert.ok(playing.some(([role, name]) => role === 'button' && /Play or pause/i.test(name)));
  assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.audio.voiceEl instanceof HTMLMediaElement), true);
  console.log('Native fullscreen, keyboard start and desktop audio passed');
  await page.close();
}

async function checkPhone() {
  const page = await pageFor(true);
  await page.goto(new URL('index.html', base).href);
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
  await page.evaluate(() => window.__GAIA_DOKU__.engine.seek(29.48, true));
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
  for (const [mode, button] of [['film', '#btnSmallFull'], ['free', '#btnFull'], ['map', '#btnFull']]) {
    if (mode === 'free') await page.locator('#modeFree').tap();
    if (mode === 'map') await page.locator('#modeMap').tap();
    await page.waitForFunction(mode => window.__GAIA_DOKU__.engine.mode === mode, mode);
    if (await page.locator('#btnEiSkip').isVisible()) await page.locator('#btnEiSkip').tap();
    const target = page.locator(button);
    await target.waitFor({ state: 'visible' });
    const box = await target.boundingBox();
    assert.ok(box.x >= 59 && box.x + box.width <= 852 - 59, 'Control inside the safe area in ' + mode);
    await target.tap();
    if (mode === 'free') assert.equal(await page.locator('#freeBar').isVisible(), false);
    await page.locator('#btnLeaveCinema').tap();
    assert.ok(await target.isVisible());
  }
  console.log('Landscape safe areas and cinema in Story, Explore and Star Map passed');

  await page.evaluate(() => {
    const { engine, narration } = window.__GAIA_DOKU__;
    engine.warpToCase(Object.keys(narration.caseCues)[0], true);
  });
  await page.waitForFunction(() => {
    const { audio } = window.__GAIA_DOKU__;
    return audio.isVoiceSpeaking('case') && audio.voiceEl.currentTime > 0.5;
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
    return { silent, offset: Math.abs(voice.currentTime - t), speaking: audio.isVoiceSpeaking('case') };
  });
  assert.ok(resumed.silent && resumed.speaking && resumed.offset < 0.1);
  console.log('An interrupted star description resumed at the same position after returning');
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
  await page.goto(new URL('index.html', base).href);
  await ready(page);
  await page.locator('#btnStartExplore').click();
  await page.locator('#btnEiNext').click();
  await page.keyboard.press('w');
  assert.ok(await page.locator('#eiBody [data-step="move"].is-done').count());
  await page.locator('#btnEiNext').click();
  await page.locator('#btnEiNext').click();
  assert.equal(await page.locator('#exploreIntro').isVisible(), false);
  await page.locator('#btnFreeGuide').click();
  assert.equal(await page.locator('#exploreIntro').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#exploreIntro').isVisible(), false);
  await page.close();
  console.log('Explore guide, movement mark and reopening passed');
}

// Compare the two render paths at exactly the same camera and simulation time.
// Changing the texture format is restricted to this isolated test page.
function comparePixels({ checkMasks, red, rgba }) {
  const { engine } = window.__GAIA_DOKU__;
  const { stage, renderer, activeScene } = engine;
  const gl = renderer.getContext();
  const pass = stage.pass;
  const current = pass.final;
  const maps = new Set();
  if (checkMasks) {
    window.litCamera = current;
    if (!current.uniforms.saltGlareCount?.value) throw new Error('Expected a visible light');
    activeScene.traverse(object => {
      for (const mat of [object.material].flat()) {
        for (const { value } of Object.values(mat?.uniforms || {})) {
          if (value?.isTexture && /earth-water|earth-clouds|moon-height/.test(value.name)) maps.add(value);
        }
      }
    });
    if (maps.size !== 3 || [...maps].some(t => t.format !== red)) throw new Error('Expected three red-channel textures');
  } else if (current === window.litCamera || window.litCamera.uniforms.saltGlareCount.value) {
    throw new Error('Expected a camera without glare sources');
  }
  function draw(reference) {
    const format = reference ? rgba : red;
    for (const map of maps) {
      if (map.format === format) continue;
      map.format = format;
      map.needsUpdate = true;
      renderer.initTexture(map);
    }
    pass.final = reference ? window.litCamera : current;
    pass.render(stage);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  }
  const actual = draw(false);
  const reference = draw(true);
  const repeat = draw(false);
  let changed = 0, unstable = 0, lit = 0;
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] !== reference[i]) changed++;
    if (actual[i] !== repeat[i]) unstable++;
    if (i % 4 !== 3 && actual[i]) lit++;
  }
  return { changed, unstable, blank: !lit, error: gl.getError() };
}

async function checkMapPins(page) {
  await page.evaluate(() => window.__GAIA_DOKU__.engine.setMode('map'));
  await page.locator('#starPins').waitFor({ state: 'visible' });
  const result = await page.evaluate(async () => {
    const pins = document.getElementById('starPins');
    const stars = () => [...pins.querySelectorAll('button:not(.is-ctx, .is-sun, .is-giant)')]
      .filter(node => node.style.display !== 'none');
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    async function select(layer) {
      document.querySelector('.f-pill[data-filter="' + layer + '"]').click();
      for (let i = 0; i < 10; i++) await frame();
      return stars();
    }
    const filters = [...document.querySelectorAll('.f-pill[data-filter]')];
    for (const button of filters) {
      const shown = await select(button.dataset.filter);
      if (window.__GAIA_DOKU__.engine.mapFilter !== button.dataset.filter) throw Error('Filter selection failed');
      if (button.dataset.filter === 'default426' && shown.some(pin => pin.classList.contains('is-art'))) {
        throw Error('Unexpected artefact in the default view');
      }
    }
    const known = await select('known633');
    const knownOnly = known.length > 0 && known.every(pin => pin.classList.contains('is-exo'));
    const artefacts = await select('artefacts185');
    const artefactsOnly = artefacts.length > 0 && artefacts.every(pin => pin.classList.contains('is-art'));
    const all = await select('all1915');
    const before = all.map(pin => [pin, pin.style.left, pin.style.top]);
    let changes = 0;
    const observer = new MutationObserver(list => { changes += list.length; });
    observer.observe(pins, { subtree: true, attributes: true, childList: true });
    for (let i = 0; i < 10; i++) await frame();
    observer.disconnect();
    const orbit = window.__GAIA_DOKU__.engine.mapOrbit;
    orbit.tAz += 0.1;
    for (let i = 0; i < 10; i++) await frame();
    const moved = before.some(([pin, x, y]) => pin.style.left !== x || pin.style.top !== y);
    return { filters: filters.length, knownOnly, artefactsOnly, changes, moved };
  });
  assert.deepEqual(result, { filters: 14, knownOnly: true, artefactsOnly: true, changes: 0, moved: true });
  console.log('Star Map selection, idle labels and motion passed');
}

async function checkResources(phone) {
  const page = await pageFor(phone);
  await page.goto(new URL('index.html', base).href);
  await ready(page);
  await page.waitForFunction(() => {
    const { engine } = window.__GAIA_DOKU__;
    return !engine.filmPrepPending && !engine.stage.continuous;
  });
  const frame = () => page.evaluate(() => window.__GAIA_DOKU__.engine.stage.frame);
  const initial = await frame();
  await page.waitForTimeout(1000);
  assert.equal(await frame(), initial, 'The static opening view should stay idle');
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
    const { audio } = window.__GAIA_DOKU__;
    return audio._stemLoop.size === 3 && audio._sfxBuffers.size === 10;
  });
  const result = await page.evaluate(() => {
    const { audio } = window.__GAIA_DOKU__;
    const playable = new Set([...audio._stemLoop.values(), ...audio._sfxBuffers.values()]);
    const extra = new Set();
    for (const map of Object.values(audio)) {
      if (!(map instanceof Map)) continue;
      for (const value of map.values()) {
        if (value instanceof AudioBuffer && !playable.has(value)) extra.add(value);
      }
    }
    let bytes = 0;
    for (const b of playable) bytes += b.length * b.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
    return { extra: extra.size, count: playable.size, bytes, rate: audio.ctx.sampleRate };
  });
  assert.equal(result.extra, 0, 'Unused decoded recordings are retained');
  assert.equal(result.count, 13);
  // The three loops and ten effects occupy about 527 seconds of single-channel
  // PCM. Allow for decoder padding and different device sample rates.
  const channelSeconds = result.bytes / (result.rate * Float32Array.BYTES_PER_ELEMENT);
  assert.ok(channelSeconds > 520 && channelSeconds < 540, 'Unexpected score or effects buffer size');
  for (const time of [31, 4]) {
    const before = await frame();
    await page.evaluate(t => window.__GAIA_DOKU__.engine.seek(t, false), time);
    await page.waitForFunction(n => window.__GAIA_DOKU__.engine.stage.frame > n + 4, before);
    const pixels = await page.evaluate(comparePixels, { checkMasks: time === 31, red: RedFormat, rgba: RGBAFormat });
    assert.deepEqual(pixels, { changed: 0, unstable: 0, blank: false, error: 0 });
  }
  if (!phone) await checkMapPins(page);
  await page.close();
  console.log((phone ? 'Phone profile' : 'Desktop') + ' passed idle, wake and pixel checks, ' +
    (result.bytes / 1048576).toFixed(2) + ' MiB in music and effects buffers at ' + result.rate + ' Hz');
}

// Run in real time. Seeking cannot verify that one clip hands over to the next.
async function checkWholeStory() {
  const page = await pageFor(true);
  await page.goto(new URL('index.html', base).href);
  await ready(page);
  await page.locator('#btnStartStory').tap();
  await page.waitForFunction(() => window.__GAIA_DOKU__.audio.enabled);
  await page.evaluate(() => {
    const { audio, engine, narration } = window.__GAIA_DOKU__;
    const meter = audio.ctx.createAnalyser();
    meter.fftSize = 4096;
    audio.voiceBus.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const clips = narration.cuesStory.map(() => ({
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
  console.log('Measuring each narration clip at normal speed (about eight minutes)');
  await page.waitForFunction(() => window.storyCheck.done, null, { polling: 1000, timeout: 625000 });
  const result = await page.evaluate(() => ({ ...window.storyCheck, mediaStarts: window.mediaStarts }));
  assert.equal(result.blocked, false);
  assert.equal(result.rewinds, 0);
  assert.equal(result.mediaStarts, 0);
  assert.equal(result.clips.length, 19);
  for (const [i, clip] of result.clips.entries()) {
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
  await checkKeyboard();
  await checkPhone();
  await checkDirect();
  await checkGuide();
  if (args.includes('--resources')) {
    await checkResources(false);
    await checkResources(true);
  }
  if (args.includes('--full')) await checkWholeStory();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
