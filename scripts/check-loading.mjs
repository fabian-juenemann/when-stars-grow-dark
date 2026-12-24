// Run against the local compiled app. Commas separate fresh sessions.
// node scripts/check-loading.mjs --cases=normal,worker,mp3+survey+ext
import { chromium } from 'playwright-core';
import { inFlight } from './quiet-edges.mjs';

const base = new URL('http://127.0.0.1:4184/');
const args = process.argv.slice(2);
const usage = 'node scripts/check-loading.mjs [--cases=normal,worker,mp3,survey,ext]  Combine faults with +';
if (args.length === 1 && args[0] === '--help') { console.log(usage); process.exit(0); }
const cases = (args[0] ?? '--cases=normal,worker').slice(8).split(',');
if (args.length > 1 || (args.length && !args[0].startsWith('--cases=')) ||
    cases.some(c => !/^(normal|(worker|mp3|survey|ext)(\+(worker|mp3|survey|ext))*)$/.test(c))) {
  console.error(usage);
  process.exit(2);
}

function install(faults) {
  const p = window.__loadingCheck = { attempts: 0, denied: 0, messages: 0, stopped: 0, workerErrors: 0,
    received: new WeakSet(), extensions: 0, rehearsed: false };
  const observer = new MutationObserver(() => {
    if (document.body?.matches('.ui-rehearsal')) {
      p.rehearsed = true;
      observer.disconnect();
    }
  });
  observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  window.Worker = new Proxy(Worker, {
    construct(target, args) {
      const url = new URL(args[0], location.href);
      if (!url.pathname.endsWith('/atlas-worker.js')) return Reflect.construct(target, args);
      p.attempts++;
      p.versioned = url.origin === location.origin && !!url.searchParams.get('v') && args[1]?.type === 'module';
      if (faults.includes('worker')) {
        p.denied++;
        throw new DOMException('Worker disabled for this run', 'SecurityError');
      }
      const worker = Reflect.construct(target, args);
      for (const type of ['error', 'messageerror']) worker.addEventListener(type, () => p.workerErrors++);
      worker.addEventListener('message', ({ data }) => {
        if (data?.field?.position instanceof Int16Array && data.field.light instanceof Uint8Array) {
          p.received.add(data.field.position);
          p.fieldMs=Math.round(performance.now());
        }
        if (!(data?.pixels instanceof Uint8Array)) return;
        p.received.add(data.pixels);
        p.messages++;
        p.lastAtlasMs = Math.round(performance.now());
      });
      const terminate = worker.terminate.bind(worker);
      worker.terminate = () => { p.stopped++; terminate(); };
      return worker;
    }
  });
  if (!faults.includes('ext')) return;
  const hidden = new Set(['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'EXT_disjoint_timer_query_webgl2']);
  const proto = WebGL2RenderingContext.prototype;
  const { getExtension, getSupportedExtensions } = proto;
  proto.getExtension = function (name) {
    if (hidden.has(name)) { p.extensions++; return null; }
    return getExtension.call(this, name);
  };
  proto.getSupportedExtensions = function () {
    return getSupportedExtensions.call(this)?.filter(name => !hidden.has(name)) ?? null;
  };
}

async function gate() {
  const { engine: e, audio, auditShaders } = window.__GAIA_DOKU__;
  const { received, ...stats } = window.__loadingCheck;
  const gl = e.renderer.getContext(), maps = [];
  e.activeScene.getObjectByName('Local Group')?.traverse(o => {
    const map = o.material?.uniforms?.uDisc?.value;
    if (map?.isDataTexture) maps.push(map);
  });
  const valid = maps.filter(map => {
    const texture = e.renderer.properties.get(map).__webglTexture;
    const { width, height, data } = map.image;
    return width === height && width > 0 && data.byteLength === 4 * width * height && texture && gl.isTexture(texture);
  });
  const report = { ...stats, gateMs: Math.round(performance.now()), earlyAudio: !!audio.ctx,
    workerField:received.has(e.activeScene.getObjectByName('Hypothetical outer galaxy web (beyond CMB horizon)')?.geometry?.attributes?.position?.array),
    gpuAtlases: valid.length, workerAtlases: valid.filter(map => received.has(map.image.data)).length,
    hdr: e.stage.pass.hdr, timer: !!e.stage.timer?.ext, lean: e.prewarmState.lean,
    shaderIssues: auditShaders().length, gl: gl.getError(), lost: gl.isContextLost() };
  // Compare all RGBA bytes between sessions without printing the data or digests.
  const sums = await Promise.all(valid.map(async map =>
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', map.image.data)))));
  return { report, sums: JSON.stringify(sums) };
}

const references = new Map();
async function check(browser, name) {
  const faults = name.split('+'), has = fault => faults.includes(fault);
  const result = { name, failures: [], pageErrors: 0, shaderErrors: 0, external: 0, mp3Blocked: 0, surveyBlocked: 0 };
  const expect = (ok, code) => { if (!ok) result.failures.push(code); };
  let context, phase = 'context', blockSurvey = has('survey');
  try {
    context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== base.origin) { result.external++; return route.abort(); }
      if (has('mp3') && /\.mp3$/i.test(url.pathname)) result.mp3Blocked++;
      else if (blockSurvey && /\/real-(galaxies|clusters)\.bin$/.test(url.pathname)) result.surveyBlocked++;
      else return route.continue();
      return route.fulfill({ status: 404, body: '' });
    });
    await context.routeWebSocket('**/*', socket => socket.close());
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', () => result.pageErrors++);
    page.on('console', msg => {
      if (/Shader Error|shader compilation failed|INVALID_(OPERATION|ENUM|VALUE|FRAMEBUFFER)/i.test(msg.text())) result.shaderErrors++;
    });
    await page.addInitScript(install, faults);
    phase = 'gate';
    await page.goto(new URL('index.html?intro=0', base).href, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, { timeout: 85000 });
    // Behind the start page the engine warms the sky and the stage of a star in turn. The maps belong to the sky, so wait for its turn.
    await page.waitForFunction(() => window.__GAIA_DOKU__.engine.activeScene?.getObjectByName('Local Group'), null, { timeout: 20000 });
    phase = 'atlases';
    const { report: r, sums } = await page.evaluate(gate);
    Object.assign(result, r);
    expect(r.earlyAudio && r.rehearsed, 'preparation');
    expect(r.attempts === 1 && r.versioned, 'worker-entry');
    expect(r.gpuAtlases === 4 && !r.gl && !r.lost && !r.shaderIssues, 'gpu-at-gate');
    if (has('worker')) expect(r.denied === 1 && !r.messages && !r.workerAtlases, 'worker-fallback');
    else expect(!r.workerErrors && r.stopped === 1 && r.messages > 0 && r.workerAtlases === r.messages, 'worker-transfer');
    if (has('ext')) expect(r.extensions > 0 && !r.hdr && !r.timer, 'extension-fallback');
    // Without the worker the page paints stand-ins for the measured maps, so each way has its own reference.
    const kind = `${r.lean} ${has('worker')}`;
    if (references.has(kind)) expect(references.get(kind) === sums, 'atlas-bytes');
    else if (r.gpuAtlases === 4) references.set(kind, sums);

    phase = 'explore';
    const mp3 = has('mp3') && page.waitForResponse(response =>
      response.status() === 404 && /\.mp3$/i.test(new URL(response.url()).pathname)).catch(() => null);
    await page.locator('#btnStartExplore').click();
    await page.waitForFunction(() => window.__GAIA_DOKU__.engine.mode === 'free');
    await inFlight(page);
    if (mp3) expect(await mp3 && result.mp3Blocked > 0, 'mp3-not-requested');
    phase = 'survey';
    const survey = async () => {
      await page.evaluate(() => window.__GAIA_DOKU__.engine.setRealGalaxiesVisible(true));
      await page.waitForFunction(() => !window.__GAIA_DOKU__.engine.realGalaxiesInfo.loading);
      return page.evaluate(() => window.__GAIA_DOKU__.engine.realGalaxiesInfo);
    };
    let status = await survey();
    if (blockSurvey) {
      expect(result.surveyBlocked > 0 && status.failed && !status.loaded && !status.count, 'survey-fallback');
      phase = 'survey-retry';
      blockSurvey = false;
      await page.evaluate(() => window.__GAIA_DOKU__.engine.setRealGalaxiesVisible(false));
      status = await survey();
    }
    expect(status.loaded && !status.failed && status.count > 0 && status.clusters > 0, 'survey-data');
    phase = 'redraw';
    const frame = await page.evaluate(() => {
      const e = window.__GAIA_DOKU__.engine;
      e.setRealGalaxiesVisible(false);
      return e.stage.frame;
    });
    await page.waitForFunction(start => window.__GAIA_DOKU__.engine.stage.frame > start, frame);
    result.rendered = await page.evaluate(() => {
      const e = window.__GAIA_DOKU__.engine, gl = e.renderer.getContext();
      return e.mode === 'free' && !e.realGalaxiesVisible && e.renderer.info.render.calls > 0 &&
        !gl.isContextLost() && !gl.getError();
    });
    expect(result.rendered, 'explore-redraw');
  } catch {
    result.failures.push(phase);
  } finally { await context?.close().catch(() => {}); }
  expect(!result.external && !result.pageErrors && !result.shaderErrors, 'browser-errors');
  console.log(JSON.stringify(result));
  if (result.failures.length) process.exitCode = 1;
}

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
    '--disable-background-networking', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist',
    '--autoplay-policy=user-gesture-required', '--disk-cache-size=16777216'
  ] });
  for (const name of cases) {
    if (!browser.isConnected()) { process.exitCode = 1; break; }
    await check(browser, name);
  }
} catch {
  console.error('Chrome unavailable or stopped');
  process.exitCode = 1;
} finally { await browser?.close().catch(() => {}); }
