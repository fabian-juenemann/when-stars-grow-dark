// Run against the loopback preview of the compiled app.
// Each case has a fresh page. Further cycles keep its renderer and scene alive.
import { chromium } from 'playwright-core';
import { inFlight, press } from './quiet-edges.mjs';

const base = new URL('http://127.0.0.1:4184/index.html?intro=0');
const usage = 'node scripts/check-context.mjs ' +
  '[--cases=gate,idle,local,story,solar,gaia] [--cycles=1..3] [--touch] [--ldr]';
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') { console.log(usage); process.exit(0); }
const cases = (args.find(a => a.startsWith('--cases='))?.slice(8) ?? 'gate,idle,gaia').split(',');
const cycles = Number(args.find(a => a.startsWith('--cycles='))?.slice(9) ?? 1);
const touch = args.includes('--touch'), ldr = args.includes('--ldr');
if (args.some(a => !/^--(cases=.+|cycles=[1-3]|touch|ldr)$/.test(a)) ||
    new Set(args.map(a => a.split('=')[0])).size !== args.length || new Set(cases).size !== cases.length ||
    cases.some(c => !/^(gate|idle|local|story|solar|gaia)$/.test(c))) {
  console.error(usage);
  process.exit(2);
}

function hideFloatExtensions() {
  const hidden = new Set(['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'EXT_disjoint_timer_query_webgl2']);
  const proto = WebGL2RenderingContext.prototype;
  const { getExtension, getSupportedExtensions } = proto;
  proto.getExtension = function (name) { return hidden.has(name) ? null : getExtension.call(this, name); };
  proto.getSupportedExtensions = function () {
    return getSupportedExtensions.call(this)?.filter(name => !hidden.has(name)) ?? null;
  };
}

function observe({ name, ldr }) {
  const { engine: e, audio, auditShaders } = window.__GAIA_DOKU__;
  const { renderer, stage } = e;
  const gl = renderer.getContext(), canvas = renderer.domElement;
  const faults = [];
  const check = (ok, code) => { if (!ok && !faults.includes(code)) faults.push(code); };
  const floats = () => (gl.getSupportedExtensions() ?? []).some(s => /^EXT_color_buffer_(half_)?float$/.test(s));
  const probe = window.__contextCheck = { faults, losses: 0, restores: 0, frames: 0 };
  let ext, previous, stopped, lostAt, restoredAt, voice, voiceTime, filmTime;
  const originalAfterDraw = stage.afterDraw;

  // Read before Chrome discards the drawing buffer. Never ask Salt for a frame.
  stage.afterDraw = function (...args) {
    originalAfterDraw?.apply(this, args);
    if (!probe.restores || probe.restores !== probe.losses || gl.isContextLost()) return;
    if (++probe.frames > 2 || probe.range > 2) return;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (renderer.getRenderTarget() || !w || !h) return;
    const rows = Math.min(12, h), data = new Uint8Array(w * rows * 4);
    let lo = 255, hi = 0;
    for (const fraction of [.25, .5, .75]) {
      gl.readPixels(0, Math.floor((h - rows) * fraction), w, rows, gl.RGBA, gl.UNSIGNED_BYTE, data);
      for (let i = 0; i < data.length; i += 4) {
        const light = Math.max(data[i], data[i + 1], data[i + 2]);
        lo = Math.min(lo, light);
        hi = Math.max(hi, light);
      }
    }
    probe.range = hi - lo;
    probe.firstMs ??= Math.round(performance.now() - restoredAt);
  };

  // A reallocated texture can be valid but empty. Sample the stored light itself,
  // preserving the read binding even on a failed or incomplete attachment.
  function sample(handle, width, height) {
    const saved = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    const fb = gl.createFramebuffer();
    if (!fb) return 0;
    try {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, handle, 0);
      if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return 0;
      const data = new Float32Array(4 * 4 * 4);
      const x = Math.max(0, Math.floor(width / 2) - 2), y = Math.max(0, Math.floor(height / 2) - 2);
      gl.readPixels(x, y, 4, 4, gl.RGBA, gl.FLOAT, data);
      let light = 0;
      for (let i = 0; i < data.length; i += 4) light += data[i] + data[i + 1] + data[i + 2];
      return light;
    } finally {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, saved);
      gl.deleteFramebuffer(fb);
    }
  }

  function inspect(label) {
    const { properties, info } = renderer;
    const { activeScene: scene, activeSceneKey: key, mode, paused } = e;
    const handles = new Map(), valid = (ok, code) => check(ok, label + '-' + code);
    const read = map => {
      const handle = map && properties.has(map) && properties.get(map).__webglTexture;
      return handle && gl.isTexture(handle) ? handle : null;
    };
    function requireMap(id, map) {
      const handle = read(map);
      valid(handle, id);
      if (handle) {
        valid(previous?.handles.get(id) !== handle, 'stale-' + id);
        handles.set(id, handle);
      }
      return handle;
    }
    valid(!gl.isContextLost() && !stage.lost && !stage.frameErrors.count, 'stage');
    valid(e.renderer === renderer && e.stage === stage && stage.canvas === canvas && canvas.isConnected &&
      renderer.getContext() === gl && renderer.getRenderTarget() === null, 'renderer');
    valid(stage.output.x === gl.drawingBufferWidth && stage.output.y === gl.drawingBufferHeight, 'size');
    valid(info.render.calls && info.memory.textures && stage.frame, 'draw');
    valid(!auditShaders().length, 'shaders');
    if (ldr) valid(!floats() && !stage.pass.hdr && !stage.timer?.ext, 'ldr');
    requireMap('colour', stage.pass.main.texture);
    requireMap('depth', stage.pass.main.depthTexture);
    if (key === 'solar' || key === 'earthGaia') {
      let sky;
      scene.getObjectByName('Milky Way 8K Cubemap')?.traverseVisible(obj => {
        sky ??= obj.material?.uniforms?.uCube?.value ?? obj.material?.map;
      });
      requireMap('sky', sky);
    }
    if (key === 'earthGaia') {
      const maps = {};
      scene.getObjectByName('Gaia spacecraft')?.traverse(obj => {
        const { uFoil, uRing } = obj.material?.uniforms ?? {};
        maps.foil ??= uFoil?.value; maps.cells ??= uRing?.value;
      });
      requireMap('foil', maps.foil);
      requireMap('cells', maps.cells);
      const edges = scene.getObjectByName('Smooth edges');
      const { uPicture, uRect } = edges?.material.uniforms ?? {};
      if (floats() && !e.prewarmState.lean) {
        // SmoothEdges hides its mesh in onAfterRender, so between frames the bound target and screen rectangle show it drew.
        // The middle of this picture is the middle of the spacecraft. A view can be drawn smaller than it is shown.
        const drawn = uRect && uRect.value.z > uRect.value.x && uRect.value.w > uRect.value.y;
        const handle = drawn && requireMap('edges', uPicture?.value);
        valid(handle, 'smooth');
        if (handle) {
          const sum = sample(handle, (uRect.value.z - uRect.value.x) / 2 * stage.dimensions.x,
            (uRect.value.w - uRect.value.y) / 2 * stage.dimensions.y);
          valid(Number.isFinite(sum) && sum > 0, 'dark-gaia');
        }
      } else valid(!uPicture?.value, 'float-fallback');
    }
    if (name === 'idle' && mode === 'free') {
      const uniforms = scene.getObjectByName('Resolved stars')?.material.uniforms;
      requireMap('lanes', uniforms?.uLanes.value);
      requireMap('cirrus', uniforms?.uCloud.value);
      const volume = scene.getObjectByName('Galactic volume');
      valid(volume?.visible && volume.parent.visible, 'galaxy');
      const map = volume?.material.uniforms.uLight?.value;
      if (map) {
        const handle = requireMap('integrated', map);
        if (handle) {
          const sum = sample(handle, map.image.width, map.image.height);
          valid(Number.isFinite(sum) && sum > 0, 'dark-galaxy');
        }
      }
    }
    if (name === 'local' && mode === 'free') {
      let atlases = 0;
      scene.getObjectByName('Local Group')?.traverseVisible(obj => {
        const map = obj.material?.uniforms?.uDisc?.value;
        if (map?.isDataTexture && read(map)) requireMap('atlas' + atlases++, map);
      });
      valid(atlases, 'local-group');
    }
    const error = gl.getError();
    valid(!error, 'gl-' + error);
    return { properties, handles, key, mode, paused, hdr: stage.pass.hdr, timer: !!stage.timer?.ext };
  }

  canvas.addEventListener('webglcontextlost', event => {
    lostAt = performance.now();
    probe.losses++;
    stopped = stage.frame;
    filmTime = e.time;
    if (name === 'story') voice = audio.voiceEl;
    check(event.isTrusted && event.defaultPrevented && gl.isContextLost() && stage.lost, 'loss-event');
    check(!stage.timer && stage.raf === null, 'suspended');
  });
  canvas.addEventListener('webglcontextrestored', event => {
    restoredAt = performance.now();
    probe.restores++;
    check(event.isTrusted && !gl.isContextLost() && !stage.lost && !stage.frame, 'restore-event');
    check(renderer.properties !== previous.properties, 'renderer-generation');
  });
  probe.lose = () => {
    ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) return 'unavailable';
    previous = null;
    previous = inspect('before');
    probe.frames = 0;
    probe.firstMs = null;
    probe.range = 0;
    if (faults.length) return 'failed';
    ext.loseContext();
    return 'started';
  };
  probe.restore = () => {
    const error = gl.getError();
    check(!error || error === gl.CONTEXT_LOST_WEBGL, 'loss-error-' + error);
    check(stage.lost && gl.isContextLost() && stage.frame === stopped && stage.raf === null, 'draw-during-loss');
    check(e.time === filmTime, 'clock-during-loss');
    if (name === 'story') {
      check(voice?.paused && !voice.ended, 'voice-during-loss');
      voiceTime = voice?.currentTime;
    }
    ext.restoreContext();
  };
  probe.speaking = () => audio.voiceEl === voice && audio.isVoiceSpeaking('film') &&
    voice.currentTime > voiceTime + .08 && e.time > filmTime;
  probe.finish = () => {
    const now = inspect('after');
    check(now.mode === previous.mode && now.key === previous.key && now.paused === previous.paused, 'navigation');
    check(now.hdr === previous.hdr && now.timer === previous.timer, 'capabilities');
    check(probe.range > 2, 'blank-frame');
    return { scene: now.key, hdr: now.hdr, timer: now.timer, maps: [...now.handles.keys()],
      range: probe.range, lostMs: Math.round(restoredAt - lostAt), drawMs: probe.firstMs };
  };
  probe.end = () => {
    previous = null;
    inspect('input');
    stage.afterDraw = originalAfterDraw;
  };
}

async function settle(page, name) {
  if (!['gate', 'idle', 'local'].includes(name)) return;
  const rests = () => page.waitForFunction(gate => {
    const { engine: e } = window.__GAIA_DOKU__;
    return (gate ? !e.filmPrepPending && document.body.classList.contains('has-gate') : e.resting && !e.inFlight) &&
      !e.stage.continuous && !e.stage.remaining && e.stage.raf === null;
  }, name === 'gate', { timeout: 35000 });
  const frame = () => page.evaluate(() => window.__GAIA_DOKU__.engine.stage.frame);
  // A tip that changes meanwhile draws the names once more. A picture that never rests fails every time.
  for (let i = 0; i < 5; i++) {
    await rests();
    const stopped = await frame();
    await page.waitForTimeout(200);
    if (stopped === await frame()) return;
  }
  throw Error('idle');
}

async function start(page, name) {
  if (name === 'gate') return;
  const explore = ['idle', 'local', 'solar'].includes(name);
  const button = page.locator(explore ? '#btnStartExplore' : '#btnStartStory');
  if (touch) await button.tap();
  else await button.click();
  if (explore) {
    await page.waitForFunction(() => window.__GAIA_DOKU__.engine.mode === 'free');
    await inFlight(page);
    const stop = { idle: 'galaxy', local: 'local_group', solar: 'solar' }[name];
    await page.evaluate(stop => window.__GAIA_DOKU__.engine.goFreeStop(stop), stop);
    await page.waitForFunction(stop => {
      const { engine: e } = window.__GAIA_DOKU__;
      return e.freeStopKey === stop && e.activeSceneKey === (stop === 'solar' ? 'solar' : 'cosmic') && !e.inFlight;
    }, stop);
  } else {
    await page.waitForFunction(() => {
      const { engine: e } = window.__GAIA_DOKU__;
      return e.mode === 'film' && !e.paused && e.time > .1 && !document.body.classList.contains('has-gate');
    });
    if (name === 'story') {
      await page.waitForFunction(() => {
        const { audio } = window.__GAIA_DOKU__;
        return audio.isVoiceSpeaking('film') && audio.voiceEl.currentTime > .25;
      });
      return;
    }
    const frame = await page.evaluate(async time => {
      const { engine: e } = window.__GAIA_DOKU__;
      await e.seek(time, false);
      return e.stage.frame;
    }, 62);
    await page.waitForFunction(frame => {
      const { engine: e } = window.__GAIA_DOKU__;
      return e.stage.frame > frame + 3 && e.paused && e.activeSceneKey === 'earthGaia';
    }, frame);
  }
}

async function interact(page, name) {
  // Opening Gaia after a gate restore exercises a preloaded, previously hidden environment.
  if (name === 'gate') return start(page, 'gaia');
  const before = await page.evaluate(() => {
    const { engine: e } = window.__GAIA_DOKU__;
    return { position: e.freePos.toArray(), time: e.time, frame: e.stage.frame };
  });
  if (['idle', 'local', 'solar'].includes(name)) {
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({ frame, position }) => {
        const { engine: e } = window.__GAIA_DOKU__;
        return !e.resting && e.keys.f && e.stage.frame > frame && e.freePos.toArray().some((x, i) => x !== position[i]);
      }, before);
    } finally { await page.keyboard.up('w'); }
  } else {
    // The arrow moves five seconds as played, which can be less than two units of film time.
    const target = before.time + 4;
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(({ frame, target }) => {
      const { engine: e } = window.__GAIA_DOKU__;
      return e.stage.frame > frame + 2 && e.time >= target;
    }, { frame: before.frame, target });
  }
}

async function run(browser, name) {
  const result = { name, touch, ldr, cycles: [], failures: [], pageErrors: 0, gpuErrors: 0, external: 0 };
  let context, page, phase = 'context';
  try {
    context = await browser.newContext({ serviceWorkers: 'block', ...(touch ?
      { viewport: { width: 393, height: 852 }, isMobile: true, deviceScaleFactor: 2, hasTouch: true } :
      { viewport: { width: 1280, height: 720 } }) });
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === base.origin) return route.continue();
      result.external++;
      return route.abort();
    });
    await context.routeWebSocket('**/*', socket => { result.external++; return socket.close(); });
    page = await context.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror', () => result.pageErrors++);
    page.on('console', message => {
      if (/shader error|shader compilation failed|INVALID_(OPERATION|ENUM|VALUE|FRAMEBUFFER)|OUT_OF_MEMORY/i.test(message.text())) result.gpuErrors++;
    });
    if (ldr) await page.addInitScript(hideFloatExtensions);
    phase = 'gate';
    await page.goto(base.href, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, { timeout: 85000 });
    phase = 'start';
    await start(page, name);
    phase = 'settle';
    await settle(page, name);
    await page.evaluate(observe, { name, ldr });
    for (let i = 1; i <= cycles; i++) {
      phase = 'before-loss';
      const status = await page.evaluate(() => window.__contextCheck.lose());
      if (status === 'unavailable') {
        if (i === 1) result.unsupported = 'WEBGL_lose_context';
        else result.failures.push('lost-extension');
        break;
      }
      if (status !== 'started') break;
      phase = 'loss';
      await page.waitForFunction(i => window.__contextCheck.losses === i, i, { polling: 40 });
      await page.waitForTimeout(300);
      phase = 'restore';
      await page.evaluate(() => window.__contextCheck.restore());
      await page.waitForFunction(i => window.__contextCheck.restores === i, i, { polling: 40 });
      phase = 'redraw';
      await page.waitForFunction(() => window.__contextCheck.frames > 0);
      if (name === 'story') {
        phase = 'narration';
        await page.waitForFunction(() => window.__contextCheck.speaking());
      }
      phase = 'settle-restored';
      await settle(page, name);
      phase = 'resources';
      result.cycles.push(await page.evaluate(() => window.__contextCheck.finish()));
      if (await page.evaluate(() => window.__contextCheck.faults.length)) break;
    }
    if (result.cycles.length === cycles && !await page.evaluate(() => window.__contextCheck.faults.length)) {
      phase = 'interaction';
      await interact(page, name);
      phase = 'after-input';
      await page.evaluate(() => window.__contextCheck.end());
    }
  } catch (error) {
    result.failures.push(phase + (error.name === 'TimeoutError' ? '-timeout' : ''));
  } finally {
    const state = await page?.evaluate(() => {
      const p = window.__contextCheck;
      return p && { losses: p.losses, restores: p.restores, faults: p.faults };
    }).catch(() => null);
    if (state) {
      result.failures.push(...state.faults);
      result.losses = state.losses;
      result.restores = state.restores;
      if (!result.unsupported && !result.failures.length &&
          (state.losses !== cycles || state.restores !== cycles)) result.failures.push('event-count');
    }
    // Count before the page closes. While it is torn down, three deletes textures from before the loss once more, and
    // Chrome sometimes still reports that.
    if (result.external || result.pageErrors || result.gpuErrors) result.failures.push('browser-errors');
    await context?.close().catch(() => {});
  }
  console.log(JSON.stringify(result));
  if (result.failures.length) process.exitCode = 1;
  else if (result.unsupported && !process.exitCode) process.exitCode = 2;
}

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
    '--disable-background-networking', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist',
    '--autoplay-policy=user-gesture-required', '--disk-cache-size=16777216'
  ] });
  for (const name of cases) {
    if (!browser.isConnected()) { process.exitCode = 1; break; }
    await run(browser, name);
  }
} catch {
  console.error('Installed Chrome unavailable or guard stopped the run');
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
}
