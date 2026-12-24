// Written for the film of versions 1.0 and 1.1. It does not fit the film of version 2.0.
// node --import ../cosmos-chrome-guard.mjs scripts/check-story-compact.mjs LOCAL_URL --run NEW_DIRECTORY
// One paused Story, two landscape sizes, four Act 6 moments and both drawer states.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const entry = new URL(process.argv[2]);
assert(['http:', 'https:'].includes(entry.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname));
const out = resolve(process.argv[process.argv[3] === '--run' ? 4 : 3]);
const sizes = [{ width: 568, height: 320 }, { width: 667, height: 375 }];
const times = [206, 214, 230, 238];
entry.searchParams.set('paused', '1');
entry.searchParams.set('t', String(times[0]));
entry.searchParams.set('cut', 'story');
mkdirSync(out, { recursive: false });
const report = {
  minimumGap: 8, units: 'CSS pixels', rectangles: 'left, top, right, bottom',
  method: 'Projected photosphere vertices with the live model, camera and oblateness. Excludes gas, corona, glare and occulting bodies.',
  transport: 'Both the whole footer and its first interactive row are recorded. The footer includes a transparent top inset.',
  errors: [], frames: []
};

// Runs in the document. Measure the icosphere vertices used by BODY_VS, not
// the deliberately oversized geometry.boundingSphere used for frustum culling.
function measure({ time, open, minimumGap }) {
  const { engine, hud, narration } = window.__GAIA_DOKU__;
  const $ = selector => document.querySelector(selector);
  const bounds = node => {
    if (!node?.getClientRects().length || getComputedStyle(node).visibility === 'hidden') return null;
    const r = node.getBoundingClientRect();
    return [r.left, r.top, r.right, r.bottom];
  };
  const gap = (a, b) => {
    const dx = Math.max(a[0] - b[2], b[0] - a[2]), dy = Math.max(a[1] - b[3], b[1] - a[3]);
    return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
  };
  const issues = [], review = [];
  const slot = narration.storyAct6.find(row => time >= row.start && time < row.end);
  const model = time >= slot.start + slot.morphAt * (slot.end - slot.start) ? slot.morphModel : 'observed';
  const expected = model === 'eclipsing-binary' ? ['Binary Primary Body', 'Binary Companion Body']
    : model === 'be-star-envelope' ? ['Be-Star Oblate Body'] : ['Observed Host Star Body'];
  const cc = $('#subtitleWrap'), button = $('#btnFilmCurve'), drawer = $('#caseDrawer');
  const boxes = {
    banner: bounds($('.hyp-override-banner')), caption: bounds($('#subtitleText')),
    drawer: bounds(drawer), transport: bounds($('#transport')), controls: bounds($('#transport .transport-row')),
    header: bounds($('.topbar')), toggle: bounds(button), curve: bounds($('#lcCanvas'))
  };
  const caption = $('#subtitleText').textContent.trim();
  const banner = $('.hyp-override-banner').textContent.trim();
  if (engine.mode !== 'film' || !engine.paused || engine.docEdition !== 'story' ||
      Math.abs(engine.time - time) > .001 || String(hud.currentCase?.source_id) !== String(slot.source_id)) issues.push('Wrong Story frame');
  if (!navigator.maxTouchPoints) issues.push('Touch unavailable');
  if ($('#btnCc').getAttribute('aria-pressed') !== 'true' || !cc.classList.contains('is-visible') ||
      Number(getComputedStyle(cc).opacity) < .9 || !caption) issues.push('Caption missing');
  if (!banner || $('.hyp-override-banner').classList.contains('is-observed') !== (model === 'observed')) issues.push('Wrong model label');
  if (button.getAttribute('aria-expanded') !== String(open) || drawer.classList.contains('shows-curve') !== open ||
      Boolean(boxes.curve) !== open) issues.push('Wrong curve state');
  for (const [name, box] of Object.entries(boxes)) {
    if (!box && name !== 'curve') issues.push(name + ' missing');
    if (box && (box[0] < -1 || box[1] < -1 || box[2] > innerWidth + 1 || box[3] > innerHeight + 1)) issues.push(name + ' outside viewport');
  }
  for (const id of ['btnFilmCurve', 'btnInspectFull', 'btnCc', 'btnPlay']) {
    const element = $('#' + id), rect = bounds(element);
    if (!rect || !element.contains(document.elementFromPoint((rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2))) issues.push(id + ' not reachable');
  }
  for (const selector of ['.hyp-override-banner', '#subtitleText', '#caseDrawer', '.drawer-scroll', '#transport', '.transport-row']) {
    const node = $(selector);
    if (node.scrollWidth > node.clientWidth + 2) issues.push(selector + ' horizontal overflow');
  }
  const ui = {};
  for (const [a, b] of [['banner', 'caption'], ['banner', 'drawer'], ['caption', 'drawer'],
    ['caption', 'controls'], ['drawer', 'controls'], ['caption', 'transport'], ['drawer', 'transport']]) {
    if (!boxes[a] || !boxes[b]) continue;
    const name = a + '/' + b;
    ui[name] = gap(boxes[a], boxes[b]);
    if (b !== 'transport' && ui[name] < minimumGap) issues.push(name + ' < ' + minimumGap);
  }

  const stars = [];
  const view = bounds(engine.renderer.domElement), camera = engine.camera;
  const project = mesh => {
    const p = mesh.geometry.getAttribute('position'), uniforms = mesh.material.uniforms;
    const u = name => uniforms[name]?.value || 0;
    const xz = u('uOblateXZ'), y = u('uOblateY');
    const mvp = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    const point = camera.position.clone();
    // Non-spherical surface displacements depend on texture samples. Report
    // an enclosing interval instead of claiming an exact limb in those cases.
    const bulge = u('uBulgeAmp') > .0005 ? 1.2 * u('uBulgeAmp') : 0;
    const pulse = u('uPulseAmp') > .0005 ? u('uPulseAmp') + 2 * u('uPulseNonRad') : 0;
    const tidal = u('uTidalAmp') > .0005 ? u('uTidalAmp') : 0;
    function extent(radius) {
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.count; i++) {
        point.fromBufferAttribute(p, i).normalize();
        point.set(point.x * radius * xz, point.y * radius * y, point.z * radius * xz).applyMatrix4(mvp);
        const px = view[0] + (point.x + 1) * (view[2] - view[0]) / 2;
        const py = view[1] + (1 - point.y) * (view[3] - view[1]) / 2;
        box[0] = Math.min(box[0], px); box[1] = Math.min(box[1], py);
        box[2] = Math.max(box[2], px); box[3] = Math.max(box[3], py);
      }
      return box;
    }
    const rect = extent(1);
    if (!rect.every(Number.isFinite) || !(xz > 0 && y > 0 && rect[2] > rect[0] && rect[3] > rect[1])) {
      issues.push(mesh.name + ' invalid projection');
      return;
    }
    const outer = bulge || pulse || tidal ? extent((1 + bulge) * (1 + pulse) + tidal) : rect;
    const inner = outer === rect ? rect : extent((1 - bulge) * (1 - pulse) - .14 * tidal);
    const clearance = box => {
      const gaps = { viewport: Math.min(box[0], box[1], innerWidth - box[2], innerHeight - box[3]) };
      for (const key of ['banner', 'caption', 'drawer', 'transport', 'controls', 'header']) {
        if (boxes[key]) gaps[key] = gap(box, boxes[key]);
      }
      return gaps;
    };
    const nearest = clearance(outer), furthest = clearance(inner);
    for (const [name, limit] of Object.entries(nearest)) {
      const label = mesh.name + ' / ' + name;
      if (furthest[name] < minimumGap) issues.push(label + ' < ' + minimumGap);
      else if (limit < minimumGap) review.push(label + ' near threshold');
    }
    stars.push({ name: mesh.name, rect, axes: [xz, y, xz], gaps: clearance(rect),
      ...(outer === rect ? {} : { envelope: { outer, inner, nearest, furthest } }) });
  };
  engine.activeScene.traverseVisible(mesh => {
    if (mesh.isMesh && mesh.material.visible && expected.includes(mesh.name)) project(mesh);
  });
  for (const name of expected) if (!stars.some(star => star.name === name)) issues.push(name + ' unavailable');
  return { viewport: [innerWidth, innerHeight], time, open, model, banner, caption, boxes, ui, stars, issues, review };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
  '--disable-background-networking', '--enable-gpu', '--autoplay-policy=user-gesture-required', '--disk-cache-size=16777216'
] });
try {
  const page = await browser.newPage({ viewport: sizes[0], isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(15500);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text().slice(0, 180)); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === entry.origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  await page.goto(entry.href, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__GAIA_DOKU__ && !document.body.classList.contains('loading'), null, { timeout: 85000 });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  if (await page.locator('#btnCc').getAttribute('aria-pressed') !== 'true') await page.locator('#btnCc').tap();
  const toggle = page.locator('#btnFilmCurve');
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.waitForFunction(v => innerWidth === v.width && innerHeight === v.height, size);
    for (const time of times) {
      await page.evaluate(t => window.__GAIA_DOKU__.engine.seek(t, false), time);
      await page.waitForFunction(t => {
        const { engine, hud, narration } = window.__GAIA_DOKU__;
        const slot = narration.storyAct6.find(row => t >= row.start && t < row.end);
        return engine.activeSceneKey === 'hypotheses' && engine.paused && document.body.matches('.in-case.from-film') &&
          String(hud.currentCase?.source_id) === String(slot.source_id) && !document.querySelector('#caseDrawer').hidden;
      }, time);
      // The visual transition after a direct seek takes about a quarter second.
      await page.waitForTimeout(330);
      for (const open of [false, true]) {
        const label = size.width + '-' + time + (open ? '-curve' : '-compact');
        if (await toggle.getAttribute('aria-expanded') !== String(open)) {
          try { await toggle.tap({ timeout: 3000 }); }
          catch {
            report.errors.push(label + ' touch failed, using a programmatic click for the remaining measurements');
            await toggle.evaluate(button => button.click());
          }
        }
        const frame = await page.evaluate(() => {
          const { stage } = window.__GAIA_DOKU__.engine;
          stage.request(3);
          return stage.frame;
        });
        await page.waitForFunction(f => window.__GAIA_DOKU__.engine.stage.frame >= f + 2, frame);
        const data = await page.evaluate(measure, { time, open, minimumGap: report.minimumGap });
        const file = label + '.jpg';
        report.frames.push({ file, ...data });
        await page.screenshot({ path: resolve(out, file), type: 'jpeg', quality: 90, scale: 'css' });
        console.log(label, data.stars.map(star => [star.name, star.gaps.banner?.toFixed(1), star.gaps.caption?.toFixed(1)]), data.issues);
      }
    }
  }
  assert.equal(report.frames.length, 16);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.frames.flatMap(frame => frame.issues.map(issue => frame.file + ' ' + issue)), []);
} catch (error) {
  report.failure = error.message;
  throw error;
} finally {
  writeFileSync(resolve(out, 'status.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
