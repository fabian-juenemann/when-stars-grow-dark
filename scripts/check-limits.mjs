// Upper limits for the first download and for the graphics memory, so that neither grows unnoticed.
// Run against the local compiled app at 1920x1080. It takes about a minute.
// node scripts/check-limits.mjs [--port=4184] [--places=venus,jupiter,galaxy]
import { chromium } from 'playwright-core';

/** What a first visit loads in 30 seconds, in megabytes, and what any place may hold in graphics memory, in mebibytes. */
const START_MB = 46, MEMORY_MIB = 650;
const option = (name, value) => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? value;
const port = +option('port', 4184), places = option('places', 'venus,sun,mercury,saturn,pluto,jupiter,galaxy').split(',');

// Counts what the page hands to the graphics driver: textures, targets and vertex data.
function count() {
  const P = WebGL2RenderingContext.prototype, live = window.__graphics = new Map(), bound = new Map();
  const bytes = f => ({ 0x8229: 1, 0x822B: 2, 0x8051: 3, 0x8C41: 3, 0x881A: 8, 0x8814: 16, 0x881B: 6, 0x8815: 12, 0x822D: 2, 0x8230: 8, 0x81A5: 2 })[f] ?? 4;
  const packed = f => [0x83F0, 0x83F1, 0x8C4C, 0x8C4D, 0x8DBB, 0x8DBC, 0x9274, 0x9275].includes(f) ? .5
    : [[0x83F0, 0x83F3], [0x8C4C, 0x8C4F], [0x8DBB, 0x8E8F], [0x9270, 0x9279], [0x93B0, 0x93DD]].some(([a, b]) => f >= a && f <= b) ? 1 : 0;
  const size = (f, w, h, d = 1) => w * h * d * (packed(f) || bytes(f));
  const levels = (n, f, w, h, d = () => 1) => Array.from({ length: n }, (_, i) => size(f, Math.max(1, w >> i), Math.max(1, h >> i), d(i))).reduce((a, b) => a + b, 0);
  const before = (name, run) => { const old = P[name]; P[name] = function (...a) { run(a); return old.apply(this, a); }; };
  // Textures with reserved levels, and those that got their smaller copies afterwards.
  const fixed = new WeakSet(), copies = new WeakSet();
  const CUBE = 0x8513, VOLUME = 0x806F, key = t => t >= 0x8515 && t <= 0x851A ? CUBE : t;
  const put = (t, n, add) => { const x = bound.get(key(t)); if (!x) return; live.set(x, n + (add ? live.get(x) ?? 0 : 0)); if (!add) copies.delete(x); };
  before('bindTexture', ([t, x]) => bound.set(t, x));
  before('texStorage2D', ([t, n, f, w, h]) => { fixed.add(bound.get(t)); put(t, levels(n, f, w, h) * (t === CUBE ? 6 : 1)); });
  before('texStorage3D', ([t, n, f, w, h, d]) => { fixed.add(bound.get(t)); put(t, levels(n, f, w, h, i => t === VOLUME ? Math.max(1, d >> i) : d)); });
  before('texImage2D', a => { const s = a[5], long = a.length >= 9; put(a[0], size(a[2], long ? a[3] : s?.width ?? 0, long ? a[4] : s?.height ?? 0), a[1] > 0 || a[0] !== 0x0DE1); });
  before('texImage3D', a => put(a[0], size(a[2], a[3], a[4], a[5]), a[1] > 0));
  before('compressedTexImage2D', a => put(a[0], typeof a[6] === 'number' ? a[6] : a[6]?.byteLength ?? size(a[2], a[3], a[4]), a[1] > 0 || a[0] !== 0x0DE1));
  before('compressedTexImage3D', a => put(a[0], typeof a[7] === 'number' ? a[7] : a[7]?.byteLength ?? size(a[2], a[3], a[4], a[5]), a[1] > 0));
  // Smaller copies of a texture that did not reserve them take another third.
  before('generateMipmap', ([t]) => { const x = bound.get(key(t)); if (x && live.has(x) && !fixed.has(x) && !copies.has(x)) { copies.add(x); live.set(x, live.get(x) * 4 / 3); } });
  before('bindRenderbuffer', ([t, x]) => bound.set(t, x));
  before('renderbufferStorage', ([t, f, w, h]) => put(t, size(f, w, h)));
  before('renderbufferStorageMultisample', ([t, n, f, w, h]) => put(t, size(f, w, h) * Math.max(1, n)));
  before('bindBuffer', ([t, x]) => bound.set(t, x));
  before('bufferData', ([t, d]) => put(t, typeof d === 'number' ? d : d?.byteLength ?? 0));
  for (const name of ['deleteTexture', 'deleteRenderbuffer', 'deleteBuffer']) before(name, ([x]) => live.delete(x));
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--mute-audio'] });
let over = 0;
const say = (name, value, limit, unit) => { const bad = !(value <= limit); if (bad) over++; console.log(bad ? 'OVER' : 'ok  ', name.padEnd(12), String(value).padStart(5), unit, 'of', limit); };
try {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } }), page = await context.newPage(), network = await context.newCDPSession(page);
  page.setDefaultTimeout(60000);
  await page.addInitScript(count);
  let bytes = 0;
  const loaded = event => { bytes += event.encodedDataLength; };
  await network.send('Network.enable');
  network.on('Network.loadingFinished', loaded);
  const start = Date.now();
  await page.goto(`http://127.0.0.1:${port}/?intro=0`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'));
  await page.waitForTimeout(Math.max(0, 30000 - (Date.now() - start)));
  network.off('Network.loadingFinished', loaded);
  say('first visit', Math.round(bytes / 1e5) / 10, START_MB, 'MB');
  const memory = () => page.evaluate(() => Math.round([...window.__graphics.values()].reduce((a, b) => a + b, 0) / 1048576));
  say('menu', await memory(), MEMORY_MIB, 'MiB');
  for (const place of places) {
    // Before a flight to a planet its scene and its map are loaded, and only then the flight begins.
    await page.evaluate(place => window.__GAIA_DOKU__.engine.goFreeStop(place), place);
    await page.waitForTimeout(600);
    await page.waitForFunction(() => !window.__GAIA_DOKU__.engine.inFlight);
    await page.waitForTimeout(3500);
    say(place, await memory(), MEMORY_MIB, 'MiB');
  }
} catch (error) { over++; console.log('OVER', String(error.message).slice(0, 300)); } finally { await browser.close(); }
process.exitCode = over ? 1 : 0;
