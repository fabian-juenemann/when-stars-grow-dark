// node --import ../cosmos-chrome-guard.mjs scripts/check-lens-observation.mjs LOCAL_URL --run NEW_DIRECTORY
// Use --fixtures alone to check the local image inventory without a browser.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LENS_FIELDS } from '../src/lens-observation.js';

// Independent crop positions and native pixel lengths for two arcseconds.
const reference = {
  CL_PANDORA: { name: 'Pandora', size: 1024, bar: 100.01, centres: [[532,234], [366,785]], shot: 1280 },
  CL_BULLET: { name: 'Bullet', size: 768, bar: 64.05, centres: [[259,300], [423,488]], shot: 568 },
  CL_NGC6505: { name: 'NGC 6505', size: 800, bar: 160, centres: [[524,246], [590,463], [286,550], [274,235]], shot: 320 }
};
const files = LENS_FIELDS.flatMap(field => field.files).sort();
assert.deepEqual(files, readdirSync(new URL('../assets/lensing/', import.meta.url)).sort());
assert.equal(files.length, 30);
for (const field of LENS_FIELDS) {
  const expected = reference[field.id];
  assert.equal(field.size, expected.size);
  assert.deepEqual(field.marks, expected.centres);
  assert(Math.abs(2 / field.arcsecPerPixel - expected.bar) < .01);
}
if (process.argv[2] === '--fixtures') {
  console.log('Three fields, 30 local images, eight marker positions and three scale bars passed');
  process.exit(0);
}

const entry = new URL(process.argv[2]);
assert(['http:', 'https:'].includes(entry.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname));
const out = resolve(process.argv[process.argv[3] === '--run' ? 4 : 3]);
mkdirSync(out, { recursive: false });
const report = { errors: [], requests: [], visits: [], shots: [] };
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
  '--disable-background-networking', '--enable-gpu', '--autoplay-policy=user-gesture-required', '--disk-cache-size=16777216'
] });
try {
  await check([{ width: 1280, height: 720 }], false);
  await check([{ width: 320, height: 568 }, { width: 568, height: 320 }], true);
  assert.equal(report.visits.length, 18);
  assert.equal(report.shots.length, 3);
  assert.deepEqual(report.errors, []);
  console.log('All three lenses passed through both entry points at three sizes');
} catch (error) {
  report.failure = error.message;
  throw error;
} finally {
  writeFileSync(resolve(out, 'status.json'), JSON.stringify(report, null, 2));
  await browser.close();
}

async function check(sizes, touch) {
  const page = await browser.newPage({ viewport: sizes[0], hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  const $ = selector => page.locator(selector);
  const press = button => touch ? button.tap() : button.click();
  const focus = id => page.waitForFunction(name => document.activeElement?.id === name, id);
  const seen = new Set();
  let allowed, current;
  page.setDefaultTimeout(15500);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text().slice(0, 180)); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.includes('/assets/lensing/')) {
      const file = url.pathname.split('/').pop();
      report.requests.push({ file, view: allowed?.id || null, touch });
      if (!allowed?.files.includes(file)) report.errors.push('Unexpected or early image request ' + file);
      seen.add(file);
    }
    return url.origin === entry.origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  try {
    const start = new URL(entry);
    start.searchParams.set('free', LENS_FIELDS[0].id);
    await page.goto(start.href, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, { timeout: 85000 });
    if (await $('#exploreIntro').isVisible()) await page.keyboard.press('Escape');
    assert.equal(await $('#lensObservation').count(), 0);
    assert.equal(seen.size, 0);
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.waitForFunction(v => innerWidth === v.width && innerHeight === v.height, size);
      // The cards link directly to each other. Reverse the order on rotation.
      for (const field of size === sizes[0] ? LENS_FIELDS : [...LENS_FIELDS].reverse()) {
        const expected = reference[field.id];
        // Small screens open the card with its details closed.
        if (current && current !== field.id && await $('#btnSolDetails').getAttribute('aria-expanded') === 'false') await press($('#btnSolDetails'));
        if (current && current !== field.id) await press($('#solChildren .sol-chip').filter({ hasText: expected.name }));
        current = field.id;
        await page.waitForFunction(id => {
          const e = window.__GAIA_DOKU__.engine;
          return e.mode === 'free' && !e.inFlight && e.freeStopKey === id && document.querySelector('#seeLens')?.dataset.field === id;
        }, field.id);
        for (const nested of [false, true]) {
          const trigger = nested ? 'openLensField' : 'seeLens';
          if (nested) {
            await press($('#readSolar'));
            await focus('readingClose');
          }
          const label = [size.width, field.id, trigger].join('-');
          const visit = { label, before: seen.size };
          report.visits.push(visit);
          await $('#' + trigger).waitFor();
          allowed = field;
          await press($('#' + trigger));
          await $('#lensObservation[open][data-state="ready"]').waitFor();
          await focus('lensClose');
          allowed = null;
          visit.after = seen.size;
          assert(field.files.every(file => seen.has(file)), label + ' incomplete tile set');
          assert.equal(await $('dialog[open]').count(), nested ? 2 : 1);
          assert.equal(await $('#lensObservation').getAttribute('data-id'), field.id);
          assert.equal(await $('#lensDetails[open]').count(), 0);
          assert.equal(await $('#lensCredit').textContent(), field.credit);
          assert.deepEqual(await $('#lensSources a').evaluateAll(nodes => nodes.map(a => a.href)), [field.source, field.licenceUrl]);
          assert.equal(await $('#lensMarks').isVisible(), false);
          assert.equal(await $('#lensScale').isVisible(), false);
          await press($('#lensToggle'));
          assert.equal(await $('#lensToggle').getAttribute('aria-pressed'), 'true');
          assert.equal(await $('#lensScale').isVisible(), false);
          await press($('#lensScaleToggle'));
          assert.equal(await $('#lensScaleToggle').getAttribute('aria-pressed'), 'true');
          visit.layout = await $('#lensObservation').evaluate(inspect, expected);
          for (const issue of visit.layout.issues) report.errors.push(label + ' ' + issue);
          if (size.width === expected.shot && nested === touch) {
            await $('#lensObservation').screenshot({ path: resolve(out, label + '.jpg'), type: 'jpeg', quality: 85, scale: 'css' });
            report.shots.push(label);
          }
          if (nested) await press($('#lensClose'));
          else await page.keyboard.press('Escape');
          await focus(trigger);
          if (nested) {
            assert.equal(await $('dialog[open]').count(), 1);
            await page.keyboard.press('Escape');
            await focus('readSolar');
          }
          assert.equal(await $('dialog[open]').count(), 0);
          visit.focus = await page.evaluate(() => document.activeElement.id);
        }
      }
    }
    assert.deepEqual([...seen].sort(), files);
  } finally { await page.close(); }
}

function inspect(dialog, expected) {
  const $ = id => dialog.querySelector('#' + id);
  const box = el => el.getBoundingClientRect();
  const issues = [];
  const photo = $('lensPhoto'), image = box(photo);
  const bar = box($('lensScale'));
  const ratio = image.width / expected.size;
  if (!dialog.matches(':modal') || !dialog.contains(document.activeElement)) issues.push('Focus outside modal');
  if (!$('lensVantage').textContent.includes('Earth’s view')) issues.push('Missing viewing direction');
  for (const el of [dialog, photo, $('lensVantage'), $('lensCredit'), $('lensToggle'), $('lensScaleToggle'), $('lensClose')]) {
    const b = box(el);
    if (!b.width || !b.height || b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 ||
        getComputedStyle(el).visibility !== 'visible') issues.push(el.id + ' outside viewport');
    for (let p = el.parentElement; p && dialog.contains(p); p = p.parentElement) {
      const clip = box(p);
      if (getComputedStyle(p).overflowY !== 'visible' && (b.top < clip.top - 1 || b.bottom > clip.bottom + 1)) issues.push(el.id + ' clipped in ' + p.id);
    }
  }
  if (photo.width !== expected.size || photo.height !== expected.size || Math.abs(image.width - image.height) > 1) issues.push('Image size');
  if (Math.abs(bar.width - expected.bar * ratio) > .1 || $('lensScale').textContent !== '2″') issues.push('Scale length');
  const ctx = photo.getContext('2d');
  const centres = [...$('lensMarks').children].map((node, i) => {
    const b = box(node), [x, y] = expected.centres[i];
    const px = (b.left + b.width / 2 - image.left) / ratio, py = (b.top + b.height / 2 - image.top) / ratio;
    if (!b.width || Math.hypot(px - x, py - y) > 1) issues.push('Marker ' + i + ' position');
    const rgb = [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3);
    if (Math.max(...rgb) < 100) issues.push('Missing bright knot ' + i);
    return { px, py, rgb };
  });
  if (centres.length !== expected.centres.length) issues.push('Marker count');
  return { photo: image.width, scale: bar.width, centres, issues };
}
