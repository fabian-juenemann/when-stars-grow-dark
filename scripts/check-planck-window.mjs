// node --import ../cosmos-chrome-guard.mjs scripts/check-planck-window.mjs LOCAL_URL --run NEW_DIRECTORY
// A single local session covers both entry points, touch, mouse and keyboard.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { PLANCK_FIELD, decodePlanckField, planckColour, planckSample } from '../src/planck-field.js';
import { inFlight, press } from './quiet-edges.mjs';

const entry = new URL(process.argv[2]);
entry.searchParams.set('intro', '0');
assert(['http:', 'https:'].includes(entry.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname));
const out = resolve(process.argv[process.argv[3] === '--run' ? 4 : 3]);
mkdirSync(out, { recursive: false });
const field = decodePlanckField(readFileSync(new URL('../assets/' + PLANCK_FIELD.asset, import.meta.url)));
const report = { errors: [], requests: [], samples: [], layout: [] };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
  '--disable-background-networking', '--enable-gpu', '--autoplay-policy=user-gesture-required', '--disk-cache-size=16777216'
] });
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const $ = selector => page.locator(selector);
  const focus = id => page.waitForFunction(name => document.activeElement?.id === name, id);
  const settle = stop => page.waitForFunction(id => {
    const e = window.__GAIA_DOKU__.engine;
    return e.mode === 'free' && !e.inFlight && (!id || e.freeStopKey === id);
  }, stop);
  const map = $('#planckMap'), trigger = $('#openPlanckField');
  const enter = async stop => {
    await press(page, '#chooseStop', css => $(css).tap());
    await $('#destSearch').fill(stop === 'cmb' ? 'Oldest light' : 'Observable Universe');
    await $('#destGroups [data-stop="' + stop + '"]').tap();
    await settle(stop);
    await press(page, '#viewInfoBtn', css => $(css).tap());
    await $('#viewInfoMore').tap();
    await trigger.waitFor();
    if (stop === 'cmb') {
      assert.equal(await $('#planckWindow').count(), 0);
      assert.deepEqual(report.requests, []);
    }
    await trigger.tap();
    await $('#planckWindow[open][data-state="ready"]').waitFor();
    await focus('planckClose');
    assert.equal(await $('dialog[open]').count(), 2);
  };
  const inspect = async label => {
    const info = await $('#planckWindow').evaluate(root => {
      const bounds = node => {
        const { left, top, right, bottom } = node.getBoundingClientRect();
        return [left, top, right, bottom];
      };
      const rect = bounds(root), map = bounds(document.querySelector('#planckMap'));
      const readout = bounds(document.querySelector('#planckReadout'));
      const issues = [];
      if (rect[0] < -1 || rect[1] < -1 || rect[2] > innerWidth + 1 || rect[3] > innerHeight + 1) issues.push('Dialog outside viewport');
      if (!root.matches(':modal') || !root.contains(document.activeElement)) issues.push('Focus outside modal');
      if (!document.querySelector('#planckMethods').open) {
        if (map[2] - map[0] < 128 || Math.abs(map[2] - map[0] - (map[3] - map[1])) > 1) issues.push('Map resolution');
        if (map[3] > rect[3] || map[1] < rect[1]) issues.push('Map clipped');
        if (map[1] < readout[3] && map[2] > readout[0]) issues.push('Readout overlap');
      }
      for (const el of [root, ...root.querySelectorAll('header, div, p, a, strong, summary, figure, figcaption')]) {
        if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) issues.push((el.id || el.localName) + ' overflows');
      }
      return { viewport: [innerWidth, innerHeight], rect, map, readout, issues };
    });
    report.layout.push({ label, ...info });
    await page.screenshot({ path: resolve(out, label + '.jpg'), type: 'jpeg', quality: 90, scale: 'css' });
  };
  const sample = async (label, x, y) => {
    const expected = planckSample(field, x, y);
    const actual = await map.evaluate(canvas => ({
      x: +canvas.dataset.x, y: +canvas.dataset.y, size: [canvas.width, canvas.height],
      value: document.querySelector('#planckValue').textContent,
      degrees: document.querySelector('#planckPosition').textContent.match(/[+]?[0-9.]+/g).map(Number),
      colour: Array.from(canvas.getContext('2d').getImageData(+canvas.dataset.x, +canvas.dataset.y, 1, 1).data)
    }));
    report.samples.push({ label, ...actual });
    assert.deepEqual([actual.x, actual.y, ...actual.size], [x, y, 128, 128]);
    assert.deepEqual(actual.colour, [...planckColour(expected.microK), 255]);
    assert.match(actual.value, / µK$/);
    assert(Math.abs(parseFloat(actual.value.replace('−', '-')) - expected.microK) <= .050001);
    assert.deepEqual(actual.degrees, [expected.lDeg, expected.bDeg].map(n => +n.toFixed(3)));
  };
  const point = async (device, x, y) => {
    const r = await map.boundingBox();
    const clientX = Math.round(r.x + (x + .5) * r.width / 128);
    const clientY = Math.round(r.y + (y + .5) * r.height / 128);
    if (device === 'mouse') await page.mouse.move(clientX, clientY);
    else await page.touchscreen.tap(clientX, clientY);
    await sample(device, x, y);
  };
  page.setDefaultTimeout(15500);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text().slice(0, 180)); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/' + PLANCK_FIELD.asset)) report.requests.push(url.pathname);
    return url.origin === entry.origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  await page.goto(entry.href, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, { timeout: 85000 });
  await $('#btnStartExplore').tap();
  await settle(null);
  await inFlight(page);
  await enter('cmb');
  await sample('centre', 64, 63);
  await point('touch', 98, 26);
  await focus('planckMap');
  await inspect('320-map');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowDown');
  await sample('keyboard', 97, 34);
  await page.keyboard.press('Home');
  await sample('home', 64, 63);
  await $('#planckMethods summary').tap();
  await $('#planckMethods[open] p').first().waitFor();
  await inspect('320-methods');
  assert.deepEqual(await $('#planckSources a').evaluateAll(nodes => nodes.map(a => a.href)),
    [PLANCK_FIELD.sourcePage, PLANCK_FIELD.paper, PLANCK_FIELD.terms, PLANCK_FIELD.licence]);
  await page.keyboard.press('Escape');
  await focus('openPlanckField');
  assert.equal(await $('dialog[open]').count(), 1);
  await page.keyboard.press('Escape');
  await focus('viewInfoMore');
  // The panel covers the bar on a narrow phone. Escape closes it and gives the focus back.
  await page.keyboard.press('Escape');
  await focus('qAsk');
  await page.setViewportSize({ width: 568, height: 320 });
  await enter('observable');
  assert.equal(await $('#planckMethods[open]').count(), 0);
  await point('touch', 9, 107);
  await inspect('568-map');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForFunction(() => innerWidth === 1280);
  await point('mouse', 17, 91);
  await inspect('1280-map');
  await $('#planckClose').click();
  await focus('openPlanckField');
  assert.equal(report.requests.length, 1);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.layout.flatMap(r => r.issues), []);
  console.log('Planck map passed, including pixel colours, temperatures, positions and nested dialog focus');
} catch (error) {
  report.failure = error.stack || error.message;
  throw error;
} finally {
  writeFileSync(resolve(out, 'status.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
