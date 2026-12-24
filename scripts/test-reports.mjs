import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { pictureWords, studyReading } from '../src/study-reading.js';
import { filmRows, hasReports, starFacts } from '../src/star-facts.js';
import { openingAccents } from '../src/opening-sky.js';
import { describeStellarSurface } from '../src/stellar-surface.js';

// The data adapter reads optional media roots from window through config.js.
globalThis.window ??= {};
const { normalizeWalkableStars, tourStops, GUIDED_TOUR_10 } = await import('../src/pk1895-data.js');

// A star with a report of its own speaks only through that report. These stars are made up. They borrow the identifiers of
// stars with an older text, because that is where an older text could slip in.
const read = name => JSON.parse(readFileSync(firstData(name + '.json'), 'utf8'));
const first = read('walkable_1914_public'), old = first.stars.filter(s => s.is_showcase);
const reported = (s, i) => ({ id: s.source_id, source_id: s.source_id, ra_deg: s.ra_deg, dec_deg: s.dec_deg, gal_l: 25 * i % 360, gal_b: 20 * (i % 7) - 60, g_mag: 12, bp_rp: .8,
  temperature_k: 6000, radius_solar: 1, event_sign: 'dip', g_depth: .3, gaia_change: -.123, is_showcase: true, showcase_index: i + 1, showcase_title: 'Title ' + (i + 1), in_417_clean: true,
  is_artefact: i === 3, plain_en: 'Words of report ' + (i + 1), competing_models: [{ id: 'dust-cloud' }, { id: 'eclipsing-binary' }], n_lc_epochs: 2, stage_type: 'single-dip', cause_kind: 'dust' });
const { showcase50: stars } = normalizeWalkableStars({ stars: old.map(reported) }, []);

test('A star with a report never shows a text of the first catalogue', () => {
  assert.equal(stars.length, old.length);
  for (const s of stars) for (const model of [undefined, 'dust-cloud', 'eclipsing-binary']) {
    const { intro, sections } = studyReading(s, { model }), all = sections.map(x => x.heading + ' ' + x.text).join(' ');
    assert.equal(intro, s.plain_en);
    assert.doesNotMatch(all, /two (AI )?readers|AI reader|ZTF|shortlist|The search/i);
    assert.match(all, s.is_artefact ? /down to the measurement/ : /One AI model examined each star/);
    assert.equal(s.classLabel + s.statusBadge, '');
    assert.deepEqual([s.headlineMetric, s.headlineUnit], ['12.3%', 'Light lost, measured by Gaia'], 'the number of the table, not of the curve');
  }
  // The stars of the old film had words of their own for each picture. With a report they read the general words about a pair.
  const source = readFileSync(new URL('../src/study-reading.js', import.meta.url), 'utf8').split('const filmModels = {')[1].split(/\r?\n};/)[0];
  const own = [...source.matchAll(/^  '(\d+)': \{/gm)].map(m => stars.find(s => s.source_id === m[1])).filter(Boolean);
  assert.ok(own.length > 1);
  assert.equal(new Set(own.map(s => studyReading(s, { model: 'eclipsing-binary' }).sections.at(-1).text)).size, 1);
});

test('The file about the stars of the first catalogue says nothing about a star with a report', () => {
  const meta = read('showcase_50_meta'), list = Array.isArray(meta) ? meta : meta.stars, own = normalizeWalkableStars({ stars: old.map(reported) }, meta).showcase50;
  assert.ok(list.some(m => stars.some(s => s.source_id === String(m.source_id || m.id))), 'the two files share stars');
  const shown = s => [s.source_id, s.title, s.stageType, s.lay_hook_en, s.falsification_en, s.repeat_window, s.ztf_eb_badge, s.summary, s.competing_models.map(m => m.id).join()];
  assert.deepEqual(own.map(shown), stars.map(shown));
});

test('Dust reddens a hot star, but neither cools it nor adds light', () => {
  const star = row => describeStellarSurface({ ...reported(old[0], 0), stageType: 'single-dip', ...row });
  assert.equal(star({ temperature_k: 15000, bp_rp: 1.4 }), star({ temperature_k: 15000, bp_rp: -.1 }));
  assert.equal(star({ temperature_k: undefined, heat_doubt: true }), '', 'a colour that does not fit the report explains nothing');
  const code = readFileSync(new URL('../src/scene-hypotheses.js', import.meta.url), 'utf8').match(/function transmitDust[^]*?\n}\r?\n/)[0];
  const dust = new Function('clamp', 'lerp', code + 'return transmitDust;')((v, a, b) => Math.min(b, Math.max(a, v)), (a, b, t) => a + (b - a) * t);
  for (const redden of [0, .5, 1]) for (const g of [1, .9, .6, .3]) for (const coverage of [.2, 1]) {
    let tint; const part = { uniforms: { uTransmitTint: { value: { setRGB: (...rgb) => { tint ??= rgb; } } } } };
    dust({ bodyMat: part, coronaMat: part }, { g, rp: g ** .8, bp: g ** 1.2 }, coverage, 'dust-cloud', redden);
    assert.ok(tint.every(v => v > 0 && v <= 1), `${redden} ${g}: ${tint}`);
    assert.ok(tint[0] >= tint[1] && tint[1] >= tint[2], 'blue goes first');
  }
});

test('The tour visits the first ten finds, and the ten stars of the first catalogue without reports', () => {
  assert.ok(hasReports(stars) && !hasReports(first.stars));
  assert.deepEqual(tourStops(stars).map(s => s.hint), Array.from({ length: 10 }, (_, i) => 'Title ' + (i + 1)));
  assert.ok(tourStops(stars).every(stop => stars.some(s => s.id === stop.sid)));
  assert.equal(tourStops(first.stars), GUIDED_TOUR_10);
});

test('Titles, rhythm and film scenes follow the report', () => {
  const titled = row => normalizeWalkableStars({ stars: [{ ...reported(old[0], 0), is_showcase: false, showcase_title: undefined, ...row }] }, []).walkableRest[0];
  assert.equal(titled({ cause_confidence: 'very high' }).title, 'Dust in front of a star');
  assert.equal(titled({ cause_confidence: 'moderate', n_episodes: 4 }).title, 'Dust in front of a star?');
  assert.equal(titled({ cause_kind: 'undecided' }).title, 'Cause still open');
  const fault = titled({ cause_kind: 'measurement', cause_confidence: 'high', period_d: 1.5, period_status: 'confirmed', next_dimming_utc: '2090-01-01T00:00:00Z' });
  assert.ok(!starFacts(fault).some(([name]) => /period|Next/.test(name)), 'a fault of the measurement has no rhythm');
  const film = { scenes: [0, 20, 60], storyStars: [{ rank: 2, scene: 3 }, { rank: 999999, scene: 1 }] };
  assert.deepEqual(filmRows(film, first.stars), [], 'the film tells of stars with reports');
  assert.deepEqual(filmRows(film, stars), [{ source_id: stars.find(s => s.showcase_index === 2).source_id, start: 60 }]);
});

test('The opening leaves out a star whose change was a fault of the measurement', () => {
  const list = old.map(reported), chosen = openingAccents(list).map(a => a.star);
  assert.ok(chosen.length && chosen.every(s => s.cause_kind !== 'measurement' && !s.is_artefact));
});

test('A picture for a star that grew brighter never explains it with hidden light', () => {
  for (const id of ['dust-cloud', 'dust-ring', 'starspot-rotation', 'breaking-planet']) {
    assert.notEqual(pictureWords(id, true), pictureWords(id));
    assert.doesNotMatch(pictureWords(id, true), /hide a|block|cover/);
  }
  assert.equal(pictureWords('pulsating-star', true), pictureWords('pulsating-star'));
  assert.equal(pictureWords('no-such-picture', true), '');
});
