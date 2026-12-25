// The stars and texts that the site ships must all come from one release of the study: 2.1.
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

test('Release 2.1 is named the same everywhere', () => {
  assert.equal(SITE.doi, '10.5281/zenodo.25637048');
  for (const key of ['version', 'doi', 'doiUrl', 'conceptDoi', 'conceptDoiUrl', 'sha256sums']) assert.deepEqual([manifest[key], methods[key]], [SITE[key], SITE[key]], key);
  assert.ok(text('index.html').includes(SITE.doiUrl) && !/zenodo\.(?:25384688|25581101)/.test(text('index.html')));
});

test('The numbers of the methods page fit the shipped stars. Only the known stars and the quasar are missing', () => {
  const told = stars.filter(s => s.is_showcase), less = told.filter(s => s.less_certain), levels = sums.levels.map(([, n]) => n), way = /67\.5 million[^]*46,337[^]*18,585[^]*2,649[^]*53/;
  assert.deepEqual([stars.length, told.length, manifest.walkableCount, manifest.featuredCount, manifest.examinedCount], [1806, 56, 1806, 56, EXAMINED]);
  assert.equal(EXAMINED - levels[3] - 1, stars.length); assert.deepEqual([told.length - less.length, less.length], [53, 3]);
  for (const list of Object.values(sums)) assert.equal(total(list), EXAMINED);
  // The chart speaks about all examined stars, so no cause may have more stars here than there.
  const n = Object.values(Object.fromEntries(sums.causes)); ['eclipsing', 'spots', 'dust', 'gas disc', 'measurement', 'pulsation', 'undecided', 'outburst', 'small body'].forEach((kind, i) => assert.ok(of(kind) > 0 && of(kind) <= n[i], kind));
  assert.match(buildMethodsChartsHtml(), way);
});

test('Every star says whether it was reported before, by whom, and what is new', () => {
  const row = (s, title) => s.measured.find(([name]) => name === title), source = /^(?:10\.\d{4,}|github\.com)\//;
  const said = /shown here, others had named (\d+) before: (\d+) stand only in automatic lists that nobody has checked, (\d+) in unsure hints, and for (\d+) there/.exec(methods.sections.map(({ body }) => body).join('\n')).slice(1).map(Number);
  assert.equal(said[1] + said[2] + said[3], said[0]);
  assert.equal(stars.filter(s => row(s, 'Known before')[2]).length, said[0], 'each star that others had named links to the source');
  for (const s of stars) {
    const [, known, link] = row(s, 'Known before'), [, ours] = row(s, 'New from this study');
    assert.ok(s.first_en.trim() && known.trim() && ours.trim(), s.source_id); assert.ok(!link || source.test(link), s.source_id + ' ' + link);
    assert.doesNotMatch(s.first_en, /release 2\.0/, s.source_id);
    if (/found no earlier report/.test(s.first_en) && !/^(?:Works|Catalogues|The Gaia)/.test(s.first_en)) assert.ok(!link, s.source_id);
    if (link) assert.doesNotMatch(s.why_en, /no earlier (?:entry|report)/i, s.source_id);
  }
});

test('The credits hold every work that a star names', () => {
  const credits = readFileSync(new URL('../THIRD_PARTY_LICENSES.md', import.meta.url), 'utf8').toLowerCase(), named = new Set(JSON.stringify(stars).match(/(?:10\.\d{4,5}|github\.com)\/[\w.\/-]+/g).map(work => work.replace(/\.$/, '').toLowerCase()));
  assert.ok(named.size > 40); assert.deepEqual([...named].filter(work => !credits.includes(work)), []);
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
