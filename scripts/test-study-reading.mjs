// Run with node --test scripts/test-study-reading.mjs. Uses only the bundled study data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { studyReading } from '../src/study-reading.js';

// The existing data adapter reads optional media roots from window via config.js.
globalThis.window ??= {};
const { normalizeWalkableStars, unpackCompactLc, computeMarkedDepth, computeMarkedPeak, computeColourBadgeFromLc,
  gaiaDayToUtc, GUIDED_TOUR_10 }
  = await import('../src/pk1895-data.js');
const read = name => JSON.parse(readFileSync(new URL('../data/' + name, import.meta.url), 'utf8'));
const manifest = read('manifest.json');
const meta = read(manifest.showcaseMetaFile);
const featured = read(manifest.showcaseLightcurvesFile);
const curves = read(manifest.fullLightcurvesFile).stars;
const { all1915: stars, showcase50: stories } = normalizeWalkableStars(read(manifest.walkableFile), meta, featured);

function checkCard(card, sections = 3) {
  assert.ok(card.intro.length > 0 && card.intro.length <= 160);
  assert.equal(card.sections.length, sections);
  for (const { heading, text } of card.sections) {
    assert.ok(heading && text && text.length <= 220, text);
  }
  const prose = [card.intro, ...card.sections.flatMap(s => [s.heading, s.text]), ...card.sources.map(s => s.label)].join(' ');
  assert.doesNotMatch(prose, /[<>:;\u2010-\u2015\u2212]|\b(?:undefined|null|NaN|Infinity|I|me|my|we|us|our|ours)\b/i);
  assert.equal(card.sources[0].url, manifest.doiUrl);
  assert.equal(new Set(card.sources.map(s => s.url)).size, card.sources.length);
  for (const { label, url } of card.sources) {
    assert.ok(label);
    assert.equal(new URL(url).protocol, 'https:');
  }
}

test('Every study source has a guide before and after the full curve loads', () => {
  assert.equal(manifest.doiUrl, 'https://doi.org/10.5281/zenodo.25384688');
  assert.equal(stars.length, manifest.walkableCount);
  assert.equal(stories.length, manifest.featuredCount);
  assert.equal(new Set(stories.map(s => studyReading(s).intro)).size, stories.length);
  for (const s of stars) {
    const initial = studyReading(s);
    checkCard(initial);
    const real = featured[s.source_id] || unpackCompactLc(curves[s.source_id]);
    const bright = s.event_sign === 'brightening';
    const fraction = bright ? computeMarkedPeak(real) : computeMarkedDepth(real);
    const headlineMetric = (bright ? '+' : '') + (fraction * 100).toFixed(1) + '%';
    const colour_badge = s.colour_badge || computeColourBadgeFromLc(real, s.event_sign);
    const current = Object.freeze({ ...s, headlineMetric, colour_badge });
    const card = studyReading(current, { real, listening: true });
    checkCard(card, 4);
    const marked = real.marked.filter(Boolean).length;
    assert.equal(card.sections[0].heading, `${marked} of ${real.t_day.length} Gaia visits marked`);
    const values = real.flux_g.filter((g, i) => real.marked[i] && Number.isFinite(g));
    const extreme = bright ? Math.max(...values) : Math.min(...values);
    const i = real.flux_g.findIndex((g, i) => real.marked[i] && g === extreme);
    const detail = card.sections[0].text;
    assert.ok(detail.includes(`day ${real.t_day[i]},`));
    assert.ok(detail.includes(`${bright ? 'highest' : 'lowest'} marked value of ${extreme}.`));
    assert.ok(detail.includes(`BP was ${real.flux_bp[i] ?? 'missing'} and red RP was ${real.flux_rp[i] ?? 'missing'}.`));
    if (s.isShowcase) assert.equal(initial.intro, card.intro);
    else {
      assert.ok(card.intro.includes(headlineMetric.replace('+', '')));
      assert.ok(card.intro.includes(bright ? 'more light' : 'less light'));
    }
    if (s.is_artefact) assert.doesNotMatch(card.sections[2].text, /shadow/);
    if (s.distUncertain) assert.ok(!JSON.stringify(card).includes(String(s.distLy)));
  }
});

test('Both likely active nuclei use the catalogue clues without a stellar model', () => {
  const candidates = stars.filter(s => (s.dr4_special_tables || '').split(';').includes('vari_agn'));
  assert.deepEqual(candidates.map(s => s.simbad_types).sort(), ['BLL', 'QSO']);
  const isNucleusCard = s => studyReading(s).intro.includes('active centre of a distant galaxy');
  assert.equal(stars.filter(isNucleusCard).length, candidates.length);
  for (const s of candidates) {
    const card = studyReading(s);
    checkCard(card);
    assert.ok(isNucleusCard(s));
    assert.equal(s.isShowcase, false);
    assert.equal(s.distUncertain, true);
    assert.match(card.sections[1].heading, s.simbad_types === 'QSO' ? /possible quasar/ : /possible BL Lac/);
    assert.match(card.sections[1].text, /SIMBAD/);
    assert.match(card.sections[2].text, /possible active galactic nucleus.*direction.*depth.*illustrative/);
    assert.doesNotMatch(JSON.stringify(card.sections), /stellar surface|starspot|shadow|eclipse|parallax|Milky Way/i);
    assert.ok(card.sources.some(link => link.url.includes('sec_cu7var_agn/')));
    assert.deepEqual(studyReading(s, { model: 'starspot-rotation' }), card);
    assert.deepEqual(studyReading({ ...s, dr4_special_tables: '' }), card);
    assert.equal(isNucleusCard({ ...s, dr4_special_tables: 'vari_agn_extra', gaia_and_vsx_flags: '' }), false);
  }
});

test('A missing colour never borrows a value from a different visit', () => {
  const s = { ...stars[0], n_lc_epochs: 4, event_sign: 'dip' };
  const real = { flags: [0, 3, 1, 0], t_day: [1, 2, 3, 4], flux_g: [0.2, 0.6, 0.7, 1], flux_bp: [1, null, 0.1, 1], flux_rp: [1, 0.5, 0.2, 1] };
  const reading = studyReading(s, { real }).sections[0];
  assert.equal(reading.heading, '2 of 4 Gaia visits marked');
  assert.match(reading.text, /day 2,.*0\.6\. Blue BP was missing and red RP was 0\.5\./);
});

test('Choosing an offered hypothesis changes the model description only', () => {
  const covered = new Set();
  for (const s of stories) {
    const base = studyReading(s);
    for (const { id } of s.competing_models) {
      const card = studyReading(s, { model: id });
      checkCard(card);
      assert.equal(card.intro, base.intro);
      assert.deepEqual(card.sections.slice(0, 2), base.sections.slice(0, 2));
      if (s.is_artefact) assert.deepEqual(card, base);
      else {
        assert.match(card.sections[2].heading, /^Model /);
        assert.notDeepEqual(card.sections[2], base.sections[2]);
        covered.add(id);
      }
    }
    assert.deepEqual(studyReading(s, { model: 'not-an-option' }), base);
  }
  assert.equal(covered.size, new Set(meta.flatMap(s => s.competing_models.map(m => m.id))).size);
});

test('The three film stars retain their own evidence across every model switch', () => {
  const film = read('narration.json').storyAct6;
  assert.equal(film.length, 3);
  for (const { source_id } of film) {
    const star = stories.find(s => s.source_id === source_id);
    const real = featured[source_id];
    const base = studyReading(star, { real });
    for (const { id: model } of star.competing_models) {
      const card = studyReading(star, { real, model });
      assert.deepEqual(card.sections.slice(0, 2), base.sections.slice(0, 2));
      const generic = studyReading({ ...star, source_id: '1' }, { model });
      assert.notEqual(card.sections[2].text, generic.sections[2].text);
    }
  }
});

test('The Oddities cards distinguish measured visits, inferred cycles and recovery', () => {
  const [pair, twin, blue] = read('narration.json').storyAct6.map(slot =>
    stories.find(s => s.source_id === slot.source_id));
  const ztf = read(manifest.ztfLightcurvesFile).stars;
  const [a, b, c] = [pair, twin, blue].map(s => featured[s.source_id]);
  const markedDays = lc => lc.t_day.filter((_, i) => lc.marked[i]);
  const [first, second] = markedDays(a);
  assert.equal(markedDays(a).length, 2);
  assert.ok(a.flux_g[a.t_day.indexOf(first)] < a.flux_g[a.t_day.indexOf(second)]);
  assert.equal(Math.round((second - first) * 24), 4);
  assert.match(studyReading(pair).intro, /four hours later.*brighter/);
  const nights = new Set(ztf[pair.source_id].pts.filter(p => p[3] > 0.10).map(p => Math.floor(p[1])));
  assert.equal(nights.size, 18);
  assert.match(studyReading(pair).sections[1].text, /18 nights.*92\.9029 days.*uneven intervals/);

  const lowsIn = year => b.t_day.flatMap((day, i) =>
    gaiaDayToUtc(day).startsWith(year) && b.flux_g[i] < 0.97 ? [!!b.marked[i]] : []);
  assert.deepEqual([...new Set(lowsIn('2017'))], [true]);
  assert.deepEqual([...new Set(lowsIn('2018'))], [false]);
  assert.match(studyReading(twin).intro, /2017.*2018.*Only the first/);
  assert.match(studyReading(twin).sections[1].text, /about 455 days.*also saw the second dip.*steady repeat/);
  const ground = ztf[twin.source_id];
  assert.equal(ground.status, 'matched_dip_no_repeat');
  const secondDip = p => p[0] >= 3002 && p[0] <= 3158;
  for (const band of ['g', 'r']) {
    const bins = ground.pts.filter(p => secondDip(p) && p[2] === band);
    // Positive differences in magnitude mean dimming. Compare intervals,
    // as ZTF uses UTC and Gaia uses barycentric times and a different filter.
    assert.ok(bins.some(p => p[3] > 2 * p[4] && b.t_day.some((day, i) =>
      Math.abs(day - p[0]) < 1 && !b.marked[i] && b.flux_g[i] < .97)));
  }
  assert.equal(ztf[pair.source_id].period_d, 92.9029);
  assert.equal(ztf[blue.source_id], undefined);
  const visits = ztf[twin.source_id].pts.filter(p => p[1] >= 58484).reduce((n, p) => n + p[5], 0);
  assert.equal(visits, 1360); // 1 January 2019 onwards, counting observations within bins.
  assert.match(GUIDED_TOUR_10.find(stop => stop.sid === twin.source_id).hint, /1,360 later observations/);

  const core = markedDays(c);
  assert.equal(core.length, 5);
  assert.ok(core.at(-1) - core[0] < 100);
  assert.ok(c.flux_g[c.t_day.indexOf(3094.437)] > 0.99);
  assert.match(studyReading(blue).intro, /dip and recovery together.*about 570 days/);
});

test('Separate ground evidence, proposed periods, benchmarks and scan effects', () => {
  const readStar = n => studyReading(stories.find(s => s.showcase_index === n));
  assert.match(readStar(2).sections[1].text, /455 days.*ruled out/);
  assert.match(readStar(3).sections[1].text, /twice as long/);
  for (const s of stories.filter(s => s.ztf_eb_badge)) {
    assert.ok(studyReading(s).sections[1].text.includes(`${s.period_d} days`));
  }
  for (const n of [12, 16, 32]) assert.match(readStar(n).sections[1].text, /possible cycle/);
  assert.match(readStar(19).sections[1].text, /distance.*uncertain/);
  for (const n of [29, 30, 31]) assert.match(readStar(n).sections[1].text, /membership remains uncertain/);
  assert.match(readStar(38).sections[1].text, /outside the AI screening sample/);
  assert.match(readStar(39).intro, /candidate/);
  assert.equal(new Set([42, 43, 44, 45, 46, 47, 48].map(n => readStar(n).sections[1].text)).size, 7);
  for (const n of [49, 50]) assert.match(readStar(n).sections[1].text, /start and end.*unknown/);
});

test('Reject context objects and keep missing or unrelated measurements out of the guide', () => {
  const s = stars.find(s => s.n_marked == null);
  for (const input of [null, {}, { ...s, isContext: true }, { ...s, source_id: 123 }, { ...s, source_id: 'Sun' }]) {
    assert.equal(studyReading(input), null);
  }
  const base = studyReading(s);
  assert.equal(base.sections[0].heading, `${s.n_lc_epochs} Gaia visits`);
  const measurements = Array(s.n_lc_epochs).fill(1);
  const other = { source_id: stories[0].source_id, flags: measurements, t_day: measurements, flux_g: measurements };
  assert.deepEqual(studyReading(s, { real: other, listening: true }), base);
  assert.deepEqual(studyReading(s, { real: { ...other, source_id: s.source_id, markedOnly: true }, listening: true }), base);
  assert.deepEqual(studyReading(s, { real: {}, listening: true }), base);
  assert.deepEqual(studyReading(s, { model: '__proto__' }), base);
  checkCard(studyReading({ ...s, headlineMetric: '<bad>', n_lc_epochs: null }));
});

test('the three spoken cases refer to the versioned study and its public observation series', () => {
  const film = read('narration.json');
  const note = readFileSync(new URL('../ODDITIES.md', import.meta.url), 'utf8');
  for (const token of [manifest.doiUrl, manifest.sha256sums, manifest.showcaseLightcurvesFile,
    manifest.ztfLightcurvesFile, manifest.showcaseMetaFile, ...film.storyAct6.map(slot => slot.source_id)]) {
    assert.ok(note.includes(token), token);
  }
  const lines = film.cuesStory;
  for (const [i, phrase] of ['nineteen events', 'A ground telescope also saw the second', 'faded, then brightened again'].entries()) {
    const line = lines.find(r => r.id === 's06_0' + (i + 1));
    for (const text of [line.subtitle, line.spoken]) assert.ok(text.includes(phrase));
  }
});
