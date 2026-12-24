// Local compiled build only. Use a fresh output directory for each run.
// node scripts/check-reading.mjs http://127.0.0.1:4184/ --run ./reading-01 --both
// Omit --both for desktop only or use --touch for the 320 px profile.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { skyReading } from '../src/sky-reading.js';
import { indexFieldNotes } from '../src/field-notes.js';
import { inFlight, press } from './quiet-edges.mjs';

const args = process.argv.slice(2);
const samples = [
  ['images', 'Great Dimming', 2],
  ['ideas', 'eclipse that adds light', 2],
  ['landmarks', 'Boyajian', 2]
].map(([key, query, rank]) => {
  const file = key === 'ideas' ? 'discoveries' : key;
  const rows = JSON.parse(readFileSync(new URL('../research-' + file + '.json', import.meta.url), 'utf8'));
  const matches = indexFieldNotes(key, rows)(query);
  assert.equal(matches[0]?.row.rank, rank, key + ' search fixture');
  return { key, query, row: matches[0].row, count: matches.length };
});
const landmark = samples.at(-1).row;
const distance = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));

// Independent spherical projection, using the same axes as test-positions.
function bearing({ raDeg, decDeg }) {
  const rad = Math.PI / 180;
  const a = (raDeg - 192.85948) * rad, d = decDeg * rad, p = 27.12825 * rad;
  const north = Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(a);
  const east = Math.cos(d) * Math.sin(a);
  const pole = Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(p) * Math.cos(a);
  const l = 122.93192 * rad - Math.atan2(east, north);
  const r = Math.hypot(north, east);
  return [-r * Math.cos(l), pole, r * Math.sin(l)];
}

if (args.length === 1 && args[0] === '--fixtures') {
  for (const id of ['discover', 'M31', 'M1_CRAB']) {
    const data = skyReading(id);
    assert.ok(data.intro && data.sections.length && data.sources.length, id);
  }
  assert.ok(Math.abs(Math.hypot(...bearing(landmark)) - 1) < 1e-10);
  console.log('Reading fixtures passed');
} else {
  const entry = new URL(args.shift());
  entry.searchParams.set('intro', '0');
  assert.ok(['http:', 'https:'].includes(entry.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname),
    'Use a local compiled build');
  const profiles = args.includes('--both') ? [false, true] : [args.includes('--touch')];
  if (args[0] === '--run') args.shift();
  const directory = args.shift();
  assert.ok(directory && !directory.startsWith('--') && args.every(a => ['--both', '--touch'].includes(a)),
    'Expected a fresh directory after the URL or --run');
  const out = resolve(directory);
  mkdirSync(out, { recursive: false });
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
    '--disable-background-networking', '--enable-gpu', '--autoplay-policy=user-gesture-required', '--disk-cache-size=16777216'
  ] });
  const failures = [];
  try {
    for (const touch of profiles) {
      const path = profiles.length > 1 ? resolve(out, touch ? 'touch' : 'desktop') : out;
      if (path !== out) mkdirSync(path);
      try { await check(browser, entry, path, touch); }
      catch (error) {
        console.error(touch ? 'Touch profile failed' : 'Desktop profile failed', error.message);
        failures.push(error);
      }
    }
  } finally { await browser.close(); }
  if (failures.length) throw new AggregateError(failures, 'Reading checks failed');
}

async function check(browser, entry, out, touch) {
  const viewport = touch ? { width: 320, height: 568 } : { width: 1280, height: 720 };
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1,
    ...(touch ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1' } : {}) });
  const report = { viewport, checks: [], shots: [], requests: [], errors: [], failures: [] };
  const $ = selector => page.locator(selector);
  const hit = el => touch ? el.tap() : el.click();
  const click = target => typeof target === 'string' ? press(page, target, css => hit($(css))) : hit(target);
  const escape = () => page.keyboard.press('Escape');
  const focus = selector => page.waitForFunction(s => document.activeElement?.matches(s), selector);
  const settle = () => page.waitForFunction(() => {
    const engine = window.__GAIA_DOKU__.engine;
    return engine.mode === 'free' && !engine.inFlight;
  });
  const shot = async (label, clip) => {
    if (report.shots.length >= 6) return;
    await page.screenshot({ path: resolve(out, label + '.png'), scale: 'css', clip });
    report.shots.push(label);
  };
  const inspect = async (label, selector, capture = false) => {
    const data = await $(selector).evaluate(root => {
      const rect = root.getBoundingClientRect();
      const problems = [];
      if (rect.left < -1 || rect.top < -1 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1) {
        problems.push('Panel outside viewport');
      }
      if (root.matches('dialog') && (!root.matches(':modal') || !root.contains(document.activeElement))) {
        problems.push('Focus outside modal');
      }
      const panes = {};
      for (const el of [root, ...root.querySelectorAll('header,article,button,summary,h2,h3,p,.field-tools,.field-collections,#fieldResults')]) {
        if (!el.clientWidth || !el.clientHeight) continue;
        const name = el.id || el.className || el.localName;
        if (el.scrollWidth > el.clientWidth + 2) problems.push(name + ' horizontal overflow');
        if (el.scrollHeight > el.clientHeight + 2 && !['scroll', 'auto'].includes(getComputedStyle(el).overflowY)) {
          problems.push(name + ' clipped vertically');
        }
        if (el.matches('article,#fieldResults')) {
          panes[name] = [el.clientHeight, el.scrollHeight, el.scrollTop];
          if (el.clientHeight < 80) problems.push(name + ' reading area too small');
        }
      }
      const x = Math.max(0, Math.floor(rect.left - 24)), y = Math.max(0, Math.floor(rect.top - 24));
      const clip = { x, y, width: Math.min(innerWidth, Math.ceil(rect.right + 24)) - x,
        height: Math.min(innerHeight, Math.ceil(rect.bottom + 24)) - y };
      const active = document.activeElement;
      return { mode: window.__GAIA_DOKU__.engine.mode, focus: active.id || active.className || active.localName,
        size: [root.clientWidth, root.clientHeight], panes, clip, problems };
    });
    if (capture) await shot(label, touch || selector === '#viewInfoPanel' ? undefined : data.clip);
    report.checks.push({ label, ...data });
    for (const issue of data.problems) report.failures.push(label + ' ' + issue);
    console.log(viewport.width, label, data.size, data.problems);
  };

  async function openReading(opener, expected) {
    await click(opener);
    await focus('#readingClose');
    assert.equal(await $('#readingIntro').textContent(), expected.intro);
    assert.ok((await $('#readingTitle').textContent()).trim());
    assert.equal(await $('#readingSections details[open]').count(), 0);
    assert.equal(await $('#readingBody').evaluate(el => el.scrollTop), 0);
    if (expected.sections) {
      assert.deepEqual(await $('#readingSections details:not(#readingSources) summary').allTextContents(),
        expected.sections.map(s => s.heading));
      assert.deepEqual(await $('#readingSections details p').allTextContents(), expected.sections.map(s => s.text.trim()));
      assert.deepEqual(await $('#readingSources button span').allTextContents(), expected.sources.map(s => s.label));
      assert.ok(!await $('#readingSections details p').first().isVisible(), 'Long text starts collapsed');
    }
  }
  async function detail() {
    const first = $('#readingSections details').first();
    await click(first.locator('summary'));
    await first.locator('p').waitFor();
    assert.ok((await first.locator('p').textContent()).trim().length > 30);
  }
  async function visit(stop, search, object) {
    await click('#chooseStop');
    await $('#destSearch').fill(search);
    await click('#destGroups [data-stop="' + stop + '"]');
    await settle();
    await click('.sky-pin[data-object="' + object + '"]');
    await click('#pinReader .pin-more');
  }
  async function notes() {
    await click('#readingFieldNotes');
    await $('#fieldNotes[open] #fieldResults:not([aria-busy]) .field-entry').first().waitFor();
    assert.equal(await $('.field-entry').count(), 300);
    for (const { key } of samples) assert.equal(await $('.field-entry[data-list="' + key + '"]').count(), 100);
    assert.equal(await $('dialog[open]').count(), 2);
  }
  async function search({ key, query, row, count }) {
    const tab = $('.field-collections [data-collection="' + key + '"]');
    await click(tab);
    assert.equal(await tab.getAttribute('aria-pressed'), 'true');
    await $('#fieldSearch').fill(query);
    assert.equal(await $('.field-entry').count(), count);
    const option = $('.field-entry[data-list="' + key + '"][data-rank="' + row.rank + '"]');
    assert.equal(await option.locator('strong').textContent(), row.title);
    await inspect(key + '-list', '#fieldNotes', key === 'images');
    if (touch) await click(option);
    else await $('#fieldSearch').press('Enter');
    await focus('#fieldReading');
    assert.equal(await $('#fieldReadingTitle').textContent(), row.title);
    assert.equal(await $('#fieldReading').getAttribute('data-type'), row.type);
    assert.equal(await $('.field-hook').textContent(), row.hook);
    assert.equal(await $('.field-direction').count(), key === 'landmarks' ? 1 : 0);
    await inspect(key + '-entry', '#fieldNotes', key === 'landmarks');
    if (key !== 'landmarks' && touch) {
      await click('.field-back');
      await focus('.field-entry[aria-selected="true"]');
      assert.equal(await $('#fieldSearch').inputValue(), query);
    }
  }

  try {
    page.setDefaultTimeout(16000);
    page.on('pageerror', e => report.errors.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' || /Shader Error|INVALID_/.test(m.text())) report.errors.push(m.text().slice(0, 240));
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== entry.origin && !['data:', 'blob:'].includes(url.protocol)) return route.abort();
      if (/\/research-\w+\.json$/.test(url.pathname)) report.requests.push(url.pathname.split('/').pop());
      return route.continue();
    });
    await page.goto(entry.href, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, { timeout: 85000 });
    await click('#btnStartExplore');
    await settle();
    await inFlight(page);
    assert.equal(await page.evaluate(() => innerWidth), viewport.width);
    await click('#viewInfoBtn');
    await openReading('#viewInfoMore', skyReading('discover'));
    await inspect('scale', '#readingDialog');
    await escape();
    await focus('#viewInfoMore');
    await escape();
    await focus('#qAsk');

    await visit('view:M31', 'M31', 'M31');
    // The light travel note shares a distance reference with the disc.
    // Expect one additional section and no duplicate source link.
    const m31 = skyReading('M31');
    await openReading('#readSolar', {
      ...m31,
      sections: [...m31.sections, {
        heading: 'Light travel time',
        text: 'Light from Andromeda takes about 2.54 million years to reach Earth. ' +
          'That estimate refers to the centre. Light from the far side takes a little longer.'
      }]
    });
    assert.equal(await $('#readingTitle').textContent(), await $('#solTitle').textContent());
    await inspect('andromeda', '#readingDialog', true);
    await detail();
    await click('#readingSources summary');
    await $('#readingSources button').first().waitFor();
    await inspect('sources', '#readingDialog');
    await click('#readingClose');
    await focus('#readSolar');
    await click('#btnSolClose');

    await visit('nebula:M1_CRAB', 'Crab', 'M1_CRAB');
    await openReading('#readNebula', skyReading('M1_CRAB'));
    assert.equal(await $('#readingTitle').textContent(), await $('#nebTitle').textContent());
    await detail();
    await inspect('crab', '#readingDialog', true);
    const scroll = () => $('#readingBody').evaluate(el => el.scrollTop);
    const before = await scroll();
    assert.deepEqual(report.requests, []);
    await notes();
    await click('.field-shortcuts [data-topic="quasars"]');
    assert.equal(await $('.field-entry').count(), 5);
    assert.ok(await $('.field-collections [data-collection="images"]').isDisabled());
    await inspect('quasars', '#fieldNotes');
    await click('.field-entry[data-rank="92"]');
    await click('.field-pager [aria-label="Next note"]');
    assert.equal(await $('.field-entry[aria-selected="true"]').getAttribute('data-rank'), '94');
    await $('#fieldReading').press('ArrowRight');
    assert.equal(await $('.field-entry[aria-selected="true"]').getAttribute('data-list'), 'ideas');
    await click('.field-pager [aria-label="Previous note"]');
    await inspect('quasar-reading', '#fieldNotes');
    if (touch) await click('.field-back');
    await click('.field-clear');
    await click('.field-collections [data-collection="landmarks"]');
    await $('#fieldSearch').fill('#92');
    await click('.field-entry');
    await click('.field-related [data-topic="quasars"]');
    await focus('.field-entry[aria-selected="true"][data-rank="92"]');
    assert.equal(await $('.field-entry').count(), 5);
    assert.equal(await $('#fieldSearch').inputValue(), '');
    await click('.field-clear');
    assert.equal(await $('.field-entry').count(), 300);
    for (const sample of samples) await search(sample);
    await click('.field-evidence summary');
    await $('.field-coordinates').waitFor();
    assert.ok((await $('.field-evidence').textContent()).includes(landmark.credit));
    await inspect('credit', '#fieldNotes');
    await escape();
    await focus('#readingFieldNotes');
    assert.equal(await $('dialog[open]').count(), 1);
    assert.equal(await $('#readingSections details[open]').count(), 1);
    assert.equal(await scroll(), before);
    await escape();
    await focus('#readNebula');
    assert.equal(await $('dialog[open]').count(), 0);
    await openReading('#readNebula', skyReading('M1_CRAB'));
    await notes();
    await click('.field-collections [data-collection="landmarks"]');
    await $('#fieldSearch').fill('#' + landmark.rank);
    await click('.field-entry');
    await click('.field-direction');
    await settle();
    await $('#skySight').waitFor();
    assert.equal(await $('dialog[open]').count(), 0);
    await click('#viewInfoBtn');
    assert.equal(await $('#viewInfoTitle').textContent(), landmark.title);
    await inspect('direction', '#viewInfoPanel', true);
    report.camera = await page.evaluate(() => {
      const { freePos, camera } = window.__GAIA_DOKU__.engine;
      return { position: freePos.toArray(), forward: camera.getWorldDirection(camera.position.clone()).toArray() };
    });
    assert.ok(distance(report.camera.position, [.53, .0013, 0]) < .00001, 'Direction starts at the Sun');
    assert.ok(distance(report.camera.forward, bearing(landmark)) < .001, 'Camera points towards the selected landmark');
    await click('#viewInfoMore');
    assert.equal(await $('#fieldSearch').inputValue(), '#' + landmark.rank);
    assert.equal(await $('.field-entry strong').textContent(), landmark.title);
    await click('#closeFieldNotes');
    await focus('#viewInfoMore');
    await click('#viewInfoMore');
    await click('.field-entry');
    await click('.field-stars');
    await $('#starIndex[open]').waitFor();
    assert.equal(await $('dialog[open]').count(), 1);
    await click($('.index-row:not(.index-film) .index-open').first());
    await $('#readCase').waitFor();
    const intro = await $('#caseIntro').textContent();
    assert.ok(intro.trim().length > 30);
    await openReading('#readCase', { intro });
    await detail();
    await inspect('study', '#readingDialog', true);
    await escape();
    await focus('#readCase');
    assert.equal(await page.evaluate(() => window.__GAIA_DOKU__.engine.mode), 'case');
    assert.deepEqual(report.requests.slice().sort(), ['research-ideas.json', 'research-images.json', 'research-landmarks.json']);
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.failures, []);
    console.log(viewport.width, 'Reading checks passed');
  } catch (error) {
    report.failed = error.message;
    await shot('failed').catch(() => {});
    throw error;
  } finally {
    writeFileSync(resolve(out, 'metrics.json'), JSON.stringify(report, null, 2));
    await page.close();
  }
}
