// Run with node --test scripts/test-faintest-sample.mjs. No canvas is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faintestSample } from '../src/faintest-sample.js';
import { closestVisit } from '../src/observations.js';

const prior = globalThis.window;
globalThis.window ??= {};
const { unpackCompactLc, gaiaDayToUtc, computeMarkedDepth } = await import('../src/pk1895-data.js');
if (prior === undefined) delete globalThis.window;
const read = file => JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url), 'utf8'));
const manifest = read('manifest.json');
const stars = read(manifest.walkableFile).stars;
const featured = read(manifest.showcaseLightcurvesFile);
const full = read(manifest.fullLightcurvesFile);
const curveFor = s => featured[s.source_id] ?? unpackCompactLc(full.stars[s.source_id]);
const curve = (t_day, flux_g, flags) => ({ t_day, flux_g, flags });

test('All 1,915 full curves retain their original G reading, errors, calendar date and neighbours', () => {
  assert.equal(manifest.doiUrl, 'https://doi.org/10.5281/zenodo.25384688');
  assert.equal(full._meta.t_origin, 'BJD(TCB) - 2455197.5');
  assert.deepEqual(full._meta.flag_bits, { 1: 'marked', 2: 'fov2', 4: 'blended', 8: 'multipeak', 16: 'gated' });
  let visits = 0, repeated = 0, individual = 0, typical = 0, excluded = 0, ties = 0, unmarked = 0, artefacts = 0;
  for (const star of stars) {
    const c = curveFor(star), r = faintestSample(star, c);
    assert.ok(r);
    const times = c.t_day, flux = c.flux_g;
    visits += times.length;
    repeated += times.length - new Set(times).size;
    const retained = flux.map((g, i) => ({ g, i, t: times[i], flag: c.flags[i] }))
      .filter(x => !(x.flag & 12));
    const lowest = Math.min(...retained.map(x => x.g));
    const equal = retained.filter(x => x.g === lowest);
    const expected = equal.find(x => x.flag & 1) || equal[0];
    assert.equal(r.index, expected.i);
    assert.equal(r.ties, equal.length);
    assert.equal(r.day, expected.t);
    assert.equal(r.flux, lowest);
    assert.equal(r.marked, Boolean(c.marked[r.index]));
    assert.equal(r.gated, Boolean(expected.flag & 16));
    assert.equal(r.excludedLower, lowest > Math.min(...flux));
    assert.equal(r.error, c.flux_g_err?.[r.index] ?? null);
    assert.equal(r.medianError, c.g_err_med ?? null);
    assert.equal(r.value.includes('±'), r.error !== null);
    assert.equal(r.quality === 'artefact', Boolean(star.is_artefact));
    const iso = gaiaDayToUtc(r.day);
    const date = new Date(iso).toLocaleDateString('en-GB', {
      year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'
    }).replace('Sept ', 'Sep ');
    assert.equal(r.date, date + ' · day ' + expected.t.toFixed(3));
    // Independent check in integer thousandths of a day, as published.
    const tick = t => Math.round(t * 1000);
    const gaps = retained.map(x => tick(x.t) - tick(r.day));
    const left = gaps.filter(g => g < -200).at(-1), right = gaps.find(g => g > 200);
    assert.equal(r.previous?.deltaDays, left === undefined ? undefined : -left / 1000);
    assert.equal(r.next?.deltaDays, right === undefined ? undefined : right / 1000);
    const earlier = times.filter(t => t < r.day).at(-1), later = times.find(t => t > r.day);
    assert.equal(r.previousVisit?.day, earlier);
    assert.equal(r.nextVisit?.day, later);
    for (const n of [r.previousVisit, r.nextVisit]) {
      if (n) assert.equal(n.index, closestVisit(c, n.day));
    }
    if (r.error !== null) individual++;
    if (r.medianError !== null) typical++;
    if (r.excludedLower) excluded++;
    if (r.ties > 1) ties++;
    if (!r.marked) unmarked++;
    if (r.quality === 'artefact') artefacts++;
    const copy = [r.date, r.title, r.value, r.summary, r.gaps, r.caution].join(' ');
    assert.ok(!copy.includes(star.source_id));
    assert.doesNotMatch(copy, /undefined|NaN|Infinity|[\u2013\u2014]|lasted (?:for )?\d|confirmed/i);
    assert.ok(r.summary.length <= 70 && r.gaps.length <= 75 && r.caution.length <= 75);
  }
  assert.equal(stars.length, 1915);
  assert.deepEqual({ visits, repeated, individual, typical, excluded, ties, unmarked, artefacts },
    { visits: 198090, repeated: 455, individual: 50, typical: 1865, excluded: 3, ties: 30, unmarked: 507, artefacts: 185 });
});

test('The three narrated minima agree with marked depth without using a rounded arrival date', () => {
  const film = read('narration.json').storyAct6.map(a => stars.find(s => s.id === a.source_id));
  assert.deepEqual(film.map(s => s.showcase_index), [5, 2, 19]);
  for (const star of film) {
    const c = curveFor(star);
    const r = faintestSample({ raw: star, t_deep: -1 }, c);
    assert.equal(r.marked, true);
    assert.equal(1 - r.flux, computeMarkedDepth(c));
    assert.equal(r.day, c.t_day[r.index]);
    assert.equal(r.error, c.flux_g_err[r.index]);
  }
});

test('Blend and multiple peak flags exclude a reading, field and exposure flags do not', () => {
  const c = curve([1, 2, 3, 4, 5], [1, 0.1, 0.2, 0.6, 1], [1, 5, 11, 18, 2]);
  const r = faintestSample({}, c);
  assert.equal(r.index, 3);
  assert.equal(r.gated, true);
  assert.equal(r.marked, false);
  assert.equal(r.quality, 'caution');
  assert.equal(r.previousVisit.index, 2);
  assert.equal(r.previous.index, 0);
  assert.match(r.caution, /lower reading/);
  assert.doesNotMatch(r.title, /faintest/i);
  assert.equal(faintestSample({}, curve([1, 2], [0.1, 0.2], [4, 8])), null);
});

test('Equal published times never create zero gaps or move a selected row', () => {
  const t = Object.freeze([1, 1.8, 2, 2, 2, 2.2, 3, 3]);
  const c = Object.freeze({ t_day: t, flux_g: Object.freeze([1, 1, .7, .7, .83, 1, 1, .9]),
    marked: Object.freeze([0, 0, 0, 1, 0, 0, 0, 0]) });
  const r = faintestSample({}, c);
  assert.equal(r.index, 3);
  assert.equal(closestVisit(c, 2), 4);
  assert.equal(r.ties, 2);
  assert.deepEqual([r.previousVisit.index, r.nextVisit.index], [1, 5]);
  assert.deepEqual([r.previous.index, r.next.index], [0, 7]);
  assert.match(r.gaps, /4 h 48 min earlier and 4 h 48 min later/);
  assert.deepEqual(faintestSample({}, c), r);
});

test('Incomplete curves, incorrect sources and unusable readings never fabricate a dip', () => {
  const c = curve([1, 2], [1.01, .8]);
  for (const candidate of [null, {}, curve([], []), curve([1], []), { ...c, markedOnly: true },
    curve([0, 1, 2, 3, 4, 5, NaN], [0, null, NaN, -1, Infinity, '0.1', .4]), curve([1, 2], [1, 1.2])]) {
    assert.equal(faintestSample({}, candidate), null);
  }
  for (const star of [null, { isContext: true }, { n_lc_epochs: 3 }, { source_id: 'a' }]) {
    assert.equal(faintestSample(star, { ...c, source_id: 'b' }), null);
  }
});

test('Missing errors, brightening events, interrupted observations and limits of coverage stay distinct', () => {
  const c = { ...curve([5, NaN, 1, 3], [1.5, .2, .8, 0], [1, 0, 0, 0]), g_err_med: .004, flux_g_err: [0, 0, null, 0] };
  const r = faintestSample({ event_sign: 'brightening' }, c);
  assert.equal(r.index, 2);
  assert.equal(r.previous, null);
  assert.equal(r.next.index, 0);
  assert.equal(r.error, null);
  assert.equal(r.medianError, .004);
  assert.match(r.caution, /brightening/);
  assert.match(r.gaps, /first G reading/);
  assert.doesNotMatch(r.value, /±/);
  const last = faintestSample({ is_artefact: true }, curve([1, 8], [1, .9]));
  assert.match(last.caution, /instrument/);
  assert.match(last.gaps, /last G reading/);
  assert.equal(last.nextVisit, null);
  const only = faintestSample({ has_d4_or_hint: true }, curve([1, 1], [.9, .8]));
  assert.match(only.gaps, /no G readings at another time/);
  assert.equal(only.quality, 'caution');
});
