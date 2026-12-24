// Run with node --test scripts/test-observations.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { closestVisit, lastG } from '../src/observations.js';
import { DocAudio } from '../src/audio.js';

// The data adapter reads optional media roots on import.
const previousWindow = globalThis.window;
globalThis.window ??= {};
const { unpackCompactLc } = await import('../src/pk1895-data.js');
const { createCurveTools } = await import('../src/curve-tools.js');
if (previousWindow === undefined) delete globalThis.window;

const curve = (t_day, flux_g) => ({ t_day, flux_g });
const read = file => JSON.parse(readFileSync(firstData(file), 'utf8'));

test('All catalogue visits, arrival dates, endpoints and the longest gap in each curve', () => {
  const manifest = read('manifest.json');
  const featured = read(manifest.showcaseLightcurvesFile);
  const full = read(manifest.fullLightcurvesFile);
  const catalogue = read(manifest.walkableFile).stars;
  assert.equal(catalogue.length, 1915);
  let total = 0, duplicates = 0, arrivals = 0;
  for (const { source_id, t_deep } of catalogue) {
    const real = featured[source_id] ?? unpackCompactLc(full.stars[source_id]);
    const { t_day: t, flux_g: g } = real;
    // Independent chronological scan. The last row wins at a repeated time.
    const rows = new Map();
    let gap = 0;
    for (let i = 0; i < t.length; i++) {
      assert.ok(Number.isFinite(t[i]) && Number.isFinite(g[i]) && g[i] > 0);
      if (i) {
        assert.ok(t[i] >= t[i - 1]);
        if (!gap || t[i] - t[i - 1] > t[gap] - t[gap - 1]) gap = i;
      }
      rows.set(t[i], i);
    }
    for (const [day, index] of rows) {
      assert.equal(closestVisit(real, day), index);
      assert.equal(lastG(real, day), g[index]);
    }
    if (Number.isFinite(t_deep)) {
      // The catalogue rounds the arrival target to a hundredth of a day.
      const i = closestVisit(real, t_deep);
      assert.ok(Math.abs(t[i] - t_deep) <= .005 + 1e-9);
      assert.equal(lastG(real, t[i]), g[i]);
      arrivals++;
    }
    const first = t[0], last = t.at(-1);
    assert.equal(closestVisit(real, first - 1), rows.get(first));
    assert.equal(closestVisit(real, last + 1), rows.get(last));
    assert.equal(lastG(real, first - 1), null);
    assert.equal(lastG(real, last + 1), g.at(-1));
    const a = t[gap - 1], b = t[gap], day = a + .75 * (b - a);
    assert.ok(a < day && day < b);
    assert.equal(closestVisit(real, day), rows.get(b));
    assert.equal(lastG(real, day), g[gap - 1]);
    assert.equal(closestVisit(real, day, a + .01, b - .01), -1);
    assert.equal(lastG(real, day, a + .01), null);
    duplicates += t.length - rows.size;
    total += t.length;
  }
  assert.equal(total, full._meta.total_epochs);
  assert.ok(duplicates > 0 && arrivals > 0);
});

test('Inclusive windows, equal distances and partial lists of marked visits', () => {
  const c = curve([1, 5, 5, 5, 9], [1, .87, .83, NaN, 1.1]);
  assert.equal(closestVisit(c, 3), 0);
  for (const day of [4, 5, 7]) assert.equal(closestVisit(c, day), 2);
  assert.equal(closestVisit(c, 0, 5, 5), 2);
  assert.equal(closestVisit(c, 10, 1, 5), 2);
  assert.equal(closestVisit(c, 5, 6, 4), -1);
  assert.equal(lastG(c, 5, 5), .83);
  assert.equal(lastG(c, 7, 6), null);
  const partial = { ...c, markedOnly: true };
  assert.equal(closestVisit(partial, 5), 2);
  assert.equal(lastG(partial, 9), null);
});

test('Invalid times and G values cannot create a visit or mask a valid one', () => {
  const bad = [null, '1', NaN, Infinity, -Infinity, undefined];
  for (const c of [null, {}, curve([], []), { t_day: [1] }, curve([1], null),
    curve(bad, bad.map(() => .7)), curve([1, 2, 3, 4, 5, 6, 7, 8], [...bad, 0, -1])]) {
    assert.equal(closestVisit(c, 8), -1);
    assert.equal(lastG(c, 8), null);
  }
  const c = curve([1, NaN, 3, 4, 5, 6], [.97, .01, .93, null, 0, '1']);
  for (const day of bad) {
    assert.equal(closestVisit(c, day), -1);
    assert.equal(lastG(c, day), null);
  }
  assert.equal(closestVisit(c, 1.1), 0);
  assert.equal(closestVisit(c, 6), 2);
  assert.equal(lastG(c, 6), .93);
  assert.equal(lastG(c, 6, 4), null);
});

test('The music cue waits for the measured dip even when the comparison selects it earlier', () => {
  const c = curve([20, 180], [1, .65]);
  const star = { markedDepth: .35 };
  const audio = new DocAudio();
  let cues = 0;
  audio._easeScore = () => cues++;
  assert.equal(closestVisit(c, 179), 1);
  for (const day of [19, 20, 179]) audio._observeDip(star, lastG(c, day), false);
  assert.equal(cues, 0);
  for (const day of [180, 181]) audio._observeDip(star, lastG(c, day), false);
  assert.equal(cues, 1);
});

test('Earlier and later retain the chosen row and its own BP and RP at coincident visits', t => {
  const before = globalThis.document;
  globalThis.document = new EventTarget();
  t.after(() => { if (before === undefined) delete globalThis.document; else globalThis.document = before; });
  const nodes = new Map();
  function $(id) {
    if (!nodes.has(id)) nodes.set(id, Object.assign(new EventTarget(), {
      setAttribute() {}, replaceChildren() {}, parentElement: { parentElement: { classList: { toggle() {} } } }
    }));
    return nodes.get(id);
  }
  const real = { ...curve([1660, 2180.123, 2180.123, 3675], [1, .87, .83, 1.1]),
    flux_bp: [1, 1.14, null, 1], flux_rp: [1, null, .72, 1] };
  const star = { stageType: 'exoplanet-transit', t_deep: 2180.123 };
  let phase = 0, compared;
  const tools = createCurveTools({ $, getWindow: () => [1660, 3675], getPhase: () => phase,
    callbacks: { onScrubPhase(u) { phase = u; }, onCompareVisit(u) { compared = u; return .91; } } });
  function click(id, index) {
    assert.ok(!$(id).disabled);
    $(id).dispatchEvent(new Event('click'));
    tools.update(phase, 1660, 3675);
    assert.equal(parseFloat($('measuredValue').textContent), real.flux_g[index]);
    assert.equal(compared, (real.t_day[index] - 1660) / 2015);
    assert.equal(phase, compared);
  }
  tools.setCase(star, real);
  click('compareCurve', 2);
  assert.match($('colourValues').textContent, /BP\) unavailable.*RP\) 0\.720/);
  click('earlierVisit', 1);
  assert.match($('colourValues').textContent, /BP\) 1\.140.*RP\) unavailable/);
  click('earlierVisit', 0);
  assert.ok($('earlierVisit').disabled);
  for (const i of [1, 2, 3]) click('laterVisit', i);
  assert.ok($('laterVisit').disabled);
  tools.update(.5, 2700, 2800);
  assert.ok($('earlierVisit').disabled && $('laterVisit').disabled);
  assert.equal($('colourValues').textContent, '');
  assert.equal(tools.example, null);
  tools.setCase(star, { ...real, markedOnly: true });
  assert.ok($('curveTools').hidden);
});
