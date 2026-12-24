// The stars and texts that the site ships must all come from one release of the study: 2.0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.window ??= {};
const { SITE } = await import('../src/config.js');
const { MAP_FILTERS } = await import('../src/pk1895-data.js');
const { buildMethodsChartsHtml, sums, EXAMINED } = await import('../src/methods-charts.js');

const text = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8'), json = file => JSON.parse(text(file));
const stars = json('data/walkable_1914_public.json').stars, manifest = json('data/manifest.json'), methods = json('data/methods.json');
const total = list => list.reduce((sum, [, n]) => sum + n, 0), of = kind => stars.filter(s => s.cause_kind === kind).length;

test('Release 2.0 is named the same everywhere', () => {
  assert.equal(SITE.doi, '10.5281/zenodo.25581101');
  for (const key of ['version', 'doi', 'doiUrl', 'conceptDoi', 'conceptDoiUrl', 'sha256sums']) assert.deepEqual([manifest[key], methods[key]], [SITE[key], SITE[key]], key);
  assert.ok(text('index.html').includes(SITE.doiUrl) && !text('index.html').includes('zenodo.25384688'));
});

test('The numbers of the methods page fit the shipped stars. Only the quasar is missing', () => {
  assert.deepEqual([stars.length, stars.filter(s => s.is_showcase).length, manifest.walkableCount, manifest.featuredCount, manifest.examinedCount], [2648, 159, 2648, 159, EXAMINED]);
  for (const list of Object.values(sums)) assert.equal(total(list), EXAMINED);
  const n = Object.fromEntries(sums.causes), told = 'eclipsing spots dust|gas disc|measurement|pulsation|undecided|outburst|small body'.replaceAll(' spots', '|spots').replace('spots dust', 'spots|dust').split('|');
  assert.deepEqual(told.map(of), Object.values(n).slice(0, 9));
  assert.equal(of('other') + 1, n['Rare causes and one quasar']);
  assert.match(buildMethodsChartsHtml(), /67\.5 million[^]*46,337[^]*18,585[^]*2,649[^]*160/);
  // 75 of the release, and one that was found in an older paper after it.
  assert.equal(stars.filter(s => s.first_en).length, 76);
  const later = stars.find(s => s.source_id === '2887922201512803072');
  assert.match(later.first_en, /^Another team reported two of its dimmings on 26 October 2023 \(Hawthorn et al\., arXiv 2310\.17268\)/);
  assert.doesNotMatch(later.why_en, /no earlier entry/);
});

test('Every shipped star has a report in plain words, one kind of cause, a place on the map and a measured curve', () => {
  const curves = json('data/lightcurves_1914.json').stars, seen = new Set(), kinds = MAP_FILTERS.filter(f => f.key.startsWith('kind:'));
  for (const s of stars) {
    assert.ok(/^\d{15,19}$/.test(s.source_id) && !seen.has(s.source_id), s.source_id); seen.add(s.source_id);
    for (const key of ['plain_en', 'cause_en', 'doubt_en', 'found_en']) assert.ok(s[key]?.trim(), s.source_id + ' ' + key);
    assert.equal(kinds.filter(f => f.pred(s)).length, 1, s.source_id);
    assert.ok(Number.isFinite(s.gal_l) && Math.abs(s.gal_b) <= 90 && curves[s.source_id]?.lc?.length > 0, s.source_id);
    if (s.is_showcase) for (const key of ['headline', 'ten_seconds', 'thirty_seconds', 'why_exciting', 'what_speaks_against', 'next_look']) assert.ok(s.find?.[key]?.trim(), s.source_id + ' ' + key);
  }
});
