// node --test scripts/test-curve-visit.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';

const prior = globalThis.window;
globalThis.window ??= {};
const { createCurveTools } = await import('../src/curve-tools.js');
if (prior === undefined) delete globalThis.window;

function inspector(t, window = [1660, 3675]) {
  const prior = globalThis.document;
  globalThis.document = new EventTarget();
  t.after(() => prior === undefined ? delete globalThis.document : globalThis.document = prior);
  const fields = new Map(), frames = { lcCanvas: [280, 100], faintestVisit: [420, 42], faintestDetail: [470, 135] };
  const sheet = {
    scrollTop: 0,
    getBoundingClientRect: () => ({ bottom: 490 }),
    querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 309 }) })
  };
  function $(id) {
    if (!fields.has(id)) fields.set(id, Object.assign(new EventTarget(), {
      setAttribute(key, value) { this[key] = value; }, replaceChildren() {},
      parentElement: { parentElement: { classList: { toggle() {} } } },
      closest: () => sheet,
      getBoundingClientRect() {
        const [top, height] = frames[id];
        return { top, height, bottom: top + height };
      }
    }));
    return fields.get(id);
  }
  let phase = .5;
  const tools = createCurveTools({
    $, getWindow: () => window, getPhase: () => phase,
    full() { window = [1660, 3675]; },
    callbacks: { onScrubPhase(u) { phase = u; } }
  });
  const click = id => {
    assert.ok(!$(id).hidden && !$(id).disabled);
    $(id).dispatchEvent(new Event('click'));
    tools.update(phase, ...window);
  };
  return { tools, $, sheet, click, phase: () => phase, window: () => window };
}

test('A faint reading and the comparison both select the correct row at a repeated time', t => {
  const { tools, $, click, window, phase } = inspector(t, [2000, 2500]);
  const star = { t_deep: 3380, stageType: 'single-dip' };
  const curve = {
    t_day: [1660, 2180.123, 2180.123, 3380], flux_g: [1, .63, .93, .78],
    flux_g_err: [0, .002, .004, .003], flags: [0, 1, 0, 1],
    flux_bp: [1, .61, .94, .8], flux_rp: [1, .65, .95, .75]
  };
  tools.setCase(star, curve);
  assert.equal(tools.markerFor(curve), null);
  click('faintestVisit');
  assert.deepEqual(window(), [2000, 2500]);
  assert.equal(phase(), (2180.123 - 2000) / 500);
  assert.equal(tools.visitIndex, 1);
  assert.equal(tools.markerFor(curve).index, 1);
  assert.equal(tools.markerFor({ ...curve }), null);
  assert.equal($('faintestVisit')['aria-expanded'], 'true');
  assert.match($('faintestDate').textContent, /day 2180\.123.*visit 2/);
  assert.equal($('faintestValue').textContent, '0.6300 ± 0.0020×');
  tools.setCase(star, curve, { refresh: true });
  assert.equal(tools.markerFor(curve).index, 1);
  click('compareCurve');
  assert.equal($('faintestVisit')['aria-expanded'], 'false');
  assert.equal(tools.markerFor(curve), null);
  assert.equal(tools.visitIndex, 1);
  assert.match($('colourValues').textContent, /0\.610.*0\.650/);
  click('laterVisit');
  assert.equal(tools.visitIndex, 2);
  assert.match($('colourValues').textContent, /0\.940.*0\.950/);
  click('faintestVisit');
  assert.ok(!tools.isComparing);
  assert.equal(tools.visitIndex, 1);
  click('faintestVisit');
  assert.equal(tools.markerFor(curve), null);
  assert.equal(tools.visitIndex, 1);
  tools.update(.7, ...window());
  assert.equal(tools.visitIndex, -1);
});

test('A real Gaia observation opens outside the event window and keeps its marker during playback', t => {
  const { tools, $, click, phase, window, sheet } = inspector(t, [2600, 2800]);
  const id = '2198108637988867072';
  const data = JSON.parse(readFileSync(firstData('showcase_lightcurves.json'), 'utf8'));
  const curve = (data.data || data)[id];
  const star = { source_id: id, stageType: 'repeated-dips' };
  tools.setCase(star, curve);
  click('faintestVisit');
  const i = curve.flux_g.indexOf(Math.min(...curve.flux_g));
  assert.deepEqual(window(), [1660, 3675]);
  assert.equal(phase(), (curve.t_day[i] - 1660) / 2015);
  assert.equal(tools.visitIndex, i);
  assert.match($('faintestDate').textContent, /14 Apr 2015/);
  assert.equal($('faintestValue').textContent, '0.5279 ± 0.0016×');
  const marker = tools.markerFor(curve);
  assert.equal(marker.day, curve.t_day[i]);
  assert.equal(marker.flux, curve.flux_g[i]);
  assert.equal($('faintestGaps').textContent, marker.gaps);
  assert.equal($('faintestCaution').textContent, marker.caution);
  tools.revealMarker(.7);
  const firstScroll = sheet.scrollTop;
  assert.ok(350 - firstScroll >= 309 + 14 && 462 - firstScroll <= 490);
  tools.revealMarker(.7);
  assert.equal(sheet.scrollTop, firstScroll);
  tools.update(.8, ...window());
  assert.equal(tools.visitIndex, -1);
  assert.equal(tools.markerFor(curve), marker);
  tools.update(.5, 2600, 2800);
  assert.equal(tools.markerFor(curve), null);
  assert.ok($('faintestDetail').hidden);
});

test('A rejected lower point, missing uncertainty, incomplete data and changing sources', t => {
  const { tools, $, click } = inspector(t);
  const star = { stageType: 'single-dip' };
  const real = { t_day: [1700, 1800, 1980], flux_g: [.41, .81, 1], flags: [4, 1, 0], g_err_med: .004 };
  tools.setCase(star, real);
  assert.equal($('faintestVisit').textContent, 'Low point');
  click('faintestVisit');
  assert.equal(tools.visitIndex, 1);
  assert.equal($('faintestValue').textContent, '0.8100×');
  assert.match($('faintestCaution').textContent, /lower reading/i);
  for (const [item, curve] of [[star, { ...real, markedOnly: true }], [star, null],
    [{ isContext: true }, real], [null, real], [star, { ...real, flux_g: [1] }]]) {
    tools.setCase(item, curve);
    assert.ok($('faintestVisit').hidden && $('faintestDetail').hidden);
    assert.equal(tools.markerFor(real), null);
  }
});

test('The paused 3D view can pick the second of two visits with one published time', t => {
  // Gaia 1441141680213426560, visits 75 to 78 of the compact series.
  const real = { t_day: [1682.037, 1682.288, 1682.288, 1682.538],
    flux_g: [1.0006, .9998, .9395, 1.0002], flags: [16, 16, 16, 16] };
  const { tools, click } = inspector(t);
  tools.setCase({ stageType: 'single-dip' }, real);
  const selected = () => tools.pinnedVisit(real, 1682.288);
  assert.equal(selected(), -1);
  click('faintestVisit');
  assert.equal(real.flux_g[selected()], .9395);
  assert.equal(tools.pinnedVisit({ ...real }, 1682.288), -1);
  assert.equal(tools.pinnedVisit(real, 1682.289), -1);
  click('compareCurve');
  assert.equal(selected(), 2);
  click('earlierVisit');
  assert.equal(real.flux_g[selected()], .9998);
  tools.update(.7, 1660, 3675);
  assert.equal(selected(), -1);
});
