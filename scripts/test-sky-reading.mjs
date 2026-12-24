// Run node scripts/test-sky-reading.mjs offline.
// Use node scripts/test-sky-reading.mjs --gaia to check the public orbit table.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { skyReading } from '../src/sky-reading.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { CLUSTER_POSITIONS } from '../src/cluster-positions.js';

// Reuse the application's modules and the preview's local asset mapping.
// Importing these lists does not start the renderer.
const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice(9), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { ESA_CONTEXT, SUN_LANDMARK, ALPHA_CEN_LANDMARK } = await import('../src/esa-context.js');
const { DEEP_SKY_NEBULAE } = await import('../src/scene-nebulae.js');
const { SCALE_GIANTS_LIST, GIANT_WORLD_LANDMARKS } = await import('../src/stage-scale-giants.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;
else globalThis.window = previous;

const holes = ESA_CONTEXT.filter(c => c.id.startsWith('GAIA_BH'));
const targets = readFileSync(new URL('../src/destinations.js', import.meta.url), 'utf8');
const stations = [...targets.split('const paths')[0].matchAll(/\['([a-z][a-zA-Z0-9_:]*)',\s*'/g)]
  .map(m => m[1]).filter(id => !['study', 'film_stars', 'notes'].includes(id));

function checkCard(id, extra) {
  const card = skyReading(id, extra);
  assert.ok(card, id);
  const { intro, sections, sources } = card;
  assert.ok(intro.length > 0 && intro.length <= 160, id);
  assert.ok(intro.split(/(?<=[.!?])\s+/).length <= 2, id);
  assert.ok(sections.length >= 2 && sections.length <= 5, id);
  assert.equal(new Set(sections.map(s => s.heading)).size, sections.length, id);
  for (const { heading, text } of sections) {
    assert.ok(heading && text && text.length <= 220, id);
  }
  assert.ok(sources.length > 0, id);
  assert.equal(new Set(sources.map(s => s.url)).size, sources.length, id);
  for (const { label, url } of sources) {
    assert.ok(label, id);
    assert.equal(new URL(url).protocol, 'https:', id);
  }
  const prose = [intro, ...sections.flatMap(s => [s.heading, s.text]), ...sources.map(s => s.label)].join(' ');
  assert.doesNotMatch(prose, /[<>:;\u2010-\u2015\u2212]| - |\b(?:undefined|null|NaN|Infinity|I|me|my|we|us|our|ours)\b/i, id);
  return card;
}

test('Field notes appears once in the menu without an object card', () => {
  const menu = targets.split('const paths')[0];
  assert.equal([...menu.matchAll(/\[\s*'notes'\s*,\s*'Field notes'\s*,/g)].length, 1);
  assert.equal(skyReading('notes'), null);
});

test('All destinations, Solar System objects and cluster markers have a short guide', () => {
  assert.ok(stations.length >= 40);
  for (const id of [...stations, ...Object.keys(SOLAR_INFO), 'survey', 'catalogue', 'overview']) checkCard(id);
  for (const key of Object.keys(CLUSTER_POSITIONS)) checkCard('CL_' + key);
  for (const item of [SUN_LANDMARK, ALPHA_CEN_LANDMARK, ...ESA_CONTEXT]) checkCard(item.id, item);
  assert.notDeepEqual(skyReading('earth'), skyReading('earth_solar'));
  assert.notDeepEqual(skyReading('lmc'), skyReading('LMC'));
  assert.deepEqual(skyReading('solar:moon'), skyReading('moon'));
  assert.notDeepEqual(skyReading('view:M31:pole'), skyReading('view:M31:edge'));
  assert.notDeepEqual(skyReading('view:M33:pole'), skyReading('view:M33'));
});

test('A neighbour names its generated points, and a painted stand-in is never called measured', () => {
  const say = card => [card.intro, ...card.sections.flatMap(s => [s.heading, s.text])].join(' ');
  // The numbers belong to the generated clusters of src/local-group.js.
  assert.match(say(checkCard('LMC')), /except for 90 generated ones in and around the cluster R136/);
  assert.match(say(checkCard('SMC')), /except for 54 generated ones in the cluster NGC 346/);
  for (const id of ['LMC', 'SMC']) assert.match(say(skyReading(id)), /mean colour of old giant stars traces/);
  for (const id of ['LMC', 'SMC', 'M31', 'M33', 'view:LMC', 'view:SMC', 'view:M31:pole', 'view:M31:edge', 'view:M33:pole']) {
    const card = checkCard(id, { painted: true }), said = say(card), real = skyReading(id);
    assert.match(said, /The measured map is not on screen\. The shape, the dust and every point are a painted model\./, id);
    assert.doesNotMatch(said, /Gaia|infrared|ring of young stars is measured|generated/, id);
    assert.doesNotMatch(card.sources.map(s => s.label).join(' '), /Gaia.*(?:LMC|SMC|Cloud).*map|WISE|GALEX/i, id);
    assert.ok(card.sources.length < real.sources.length, id);
    assert.doesNotMatch(say(real), /painted/, id);
    // Whoever names Gaia stars also links the release they come from.
    if (/Gaia/.test(say(real))) assert.match(real.sources.map(s => s.label).join(' '), /Gaia/, id);
  }
});

test('Short cards keep three measurements, working links and distinct observations', () => {
  const cards = Object.entries(SOLAR_INFO);
  assert.equal(new Set(cards.map(([, c]) => c.tagline)).size, cards.length);
  for (const [id, c] of cards) {
    assert.equal(c.stats.length, 3, id);
    for (const { k, v } of c.stats) assert.ok(k && v, id);
    assert.ok(c.tagline && c.tagline.length <= 110, id);
    assert.ok(c.summary && c.summary.length <= 200, id);
    for (const prose of [c.tagline, c.summary, c.highlight || '', ...Object.values(c.views ?? {}).flatMap(v => [v.summary ?? c.summary, v.highlight, v.without ?? ''])]) {
      assert.doesNotMatch(prose, /[<>:;\u2010-\u2015]| - |\b(?:undefined|null|NaN|Infinity|I|me|my|we|us|our|ours)\b/i, id);
    }
    if (c.parent) assert.ok(SOLAR_INFO[c.parent], id);
    for (const child of c.children || []) assert.ok(skyReading(child.key), child.key);
  }
  assert.equal(SOLAR_INFO.sun.stats[0].v, '695,700 km');
  assert.equal(SOLAR_INFO.jupiter.stats[0].k, 'Mean radius');
  assert.match(skyReading('jupiter').sections.at(-1).text, /71,492 kilometres/);
});

test('Nebulae use their own image fields, distance estimates and sources', () => {
  assert.equal(DEEP_SKY_NEBULAE.length, 10);
  for (const { id, headlineMetric, source, positionSource, distanceSource } of DEEP_SKY_NEBULAE) {
    const card = checkCard('nebula:' + id);
    assert.deepEqual(card, skyReading(id));
    const urls = card.sources.map(s => s.url);
    for (const link of [source, positionSource, distanceSource]) assert.ok(urls.includes(link), id);
    const distance = headlineMetric.replace(' ly', ' light-years');
    assert.ok(card.sections.some(s => s.text.includes(distance)), id);
  }
  assert.match(skyReading('M2_9_TWINJET').sections[1].text, /2,500 years/);
  assert.match(skyReading('M42_ORION').sections.at(-1).text, /Orion Nebula Cluster/);
  assert.match(skyReading('M16_PILLARS').sections.at(-1).text, /NGC 6611/);
});

test('Giant navigation keys reach the same content as their map markers', () => {
  assert.equal(SCALE_GIANTS_LIST.length, 20);
  for (const { id } of SCALE_GIANTS_LIST) assert.deepEqual(checkCard('GIANT:' + id), skyReading(id));
  for (const { id, giantId } of GIANT_WORLD_LANDMARKS) assert.deepEqual(checkCard(id), skyReading(giantId));
  assert.match(skyReading('phoenixa').intro, /unconfirmed/);
  assert.match(skyReading('hercrb').intro, /disagree/);
  assert.match(skyReading('stephenson2_18').intro, /uncertain/);
});

test('Alpha Centauri keeps the two confirmed planets distinct from proposed worlds', () => {
  for (const focus of ['full', 'ab', 'a', 'b', 'proxima', 'pb', 'pd', 'pc', 's1']) {
    const card = checkCard('alphacen:' + focus);
    assert.deepEqual(card, skyReading('ALPHA_CEN', { focus }));
    assert.deepEqual(card, skyReading('ALPHA_CEN:' + focus));
    assert.deepEqual(card, skyReading('ac_' + (focus === 'proxima' ? 'p' : focus)));
  }
  assert.match(skyReading('case:ALPHA_CEN').sections.at(-1).text, /Proxima b and d are confirmed/);
  assert.match(skyReading('alphacen:pc').intro, /proposed/);
  assert.match(skyReading('alphacen:s1').intro, /could be/);
});

test('Each Gaia system has its own introduction and can show its catalogue measurements', () => {
  assert.equal(holes.length, 26);
  assert.equal(new Set(holes.map(h => skyReading(h.id).intro)).size, holes.length);
  for (const h of holes) {
    const plain = checkCard(h.id);
    const card = checkCard(h.id, h);
    const prose = card.sections.map(s => s.text).join(' ');
    assert.equal(card.intro, plain.intro);
    assert.ok(prose.includes(h.m2.toFixed(1)), h.id);
    assert.ok(prose.includes(h.distLy.toLocaleString('en-GB')), h.id);
    assert.ok(!prose.includes(h.source_id), h.id);
    assert.deepEqual(skyReading(h.id, { m2: -1, periodD: NaN, distLy: Infinity }), plain);
  }
});

test('The catalogue caption counts survey rows, including repeated positions', () => {
  const count = file => readFileSync(new URL('../assets/cosmos/' + file, import.meta.url)).readUInt32LE(8);
  const prose = skyReading('survey').sections.map(s => s.text).join(' ');
  for (const file of ['real-galaxies.bin', 'real-clusters.bin']) {
    assert.ok(prose.includes(count(file).toLocaleString('en-GB')), file);
  }
  assert.match(prose, /871 entries/);
  assert.match(skyReading('observable').sections[0].text, /13.8 billion years/);
  assert.match(skyReading('cmb').sections[0].text, /380,000 years/);
});

test('Roman links the release date and each field to the corresponding WFI observation', () => {
  const mission = checkCard('solar:roman');
  assert.match(mission.intro, /released.*7 December 2026/);
  assert.match(mission.intro, /Wide Field Instrument/);
  assert.ok(mission.sources.some(s => s.url === 'https://science.nasa.gov/mission/roman-space-telescope/first-images/'));
  const fields = [
    ['web', 'abell-3128', /spectra/],
    ['view:LMC', 'large-magellanic-cloud', /pulsating stars/],
    ['galaxy_bar', 'galactic-center', /dust/],
    ['nebula:M42_ORION', 'orion-nebula', /discs/],
    ['CL_FORNAX', 'fornax-a', /NGC 1316/]
  ];
  for (const [id, slug, feature] of fields) {
    const card = checkCard(id);
    assert.ok(card.sources.some(s => s.url === 'https://science.nasa.gov/asset/roman/' + slug + '/'), id);
    assert.ok(card.sections.some(s => /Roman/.test(s.text) && feature.test(s.text)), id);
  }
  for (const [id, other] of [['view:FORNAX_D', 'fornax-a'], ['view:SMC', 'large-magellanic-cloud']]) {
    assert.ok(!checkCard(id).sources.some(s => s.url.endsWith('/asset/roman/' + other + '/')), id);
  }
});

test('The survey separates catalogue entries from estimates and preserves gaps', () => {
  const prose = id => checkCard(id).sections.map(s => s.text).join(' ');
  assert.match(prose('web'), /catalogued galaxies, quasars and clusters/);
  for (const id of ['web', 'survey', 'catalogue', 'survey_only', 'catalogue_only']) {
    const text = prose(id);
    // Survey Only and Catalogue Only show plain points in the colour of their survey.
    if (id === 'web') {
      assert.match(text, /sizes and orientations/);
      assert.match(text, /brightness.*modelled/i);
      assert.match(text, /300,017 points from DESI carry their measured colour/);
    } else {
      assert.match(text, /says nothing about the true colour/);
      assert.match(text, /points show positions alone/);
    }
    assert.match(text, /survey missed/);
    assert.doesNotMatch(text, /connecting glow|simulated filaments|illustrative filaments/i);
  }
  assert.doesNotMatch(prose('quipu'), /faint strands/i);
  assert.match(prose('horizon'), /beyond the horizon.*imagined/i);
  assert.deepEqual(skyReading('horizon'), skyReading('observable'));
  assert.match(prose('cmb'), /false colour/);
  assert.match(prose('cmb'), /surface of last scattering.*inside the observable horizon/);
  assert.ok(skyReading('cmb').sources.some(s => s.url === 'https://www.esa.int/media/planck-s-view-of-the-cosmic-microwave-background'));
});

test('Jupiter credits the OPAL mosaic, the polar imagery and the modelled drift', () => {
  const card = checkCard('jupiter');
  assert.ok(card.sections.some(s => /Hubble OPAL.*Solar System Scope.*illustrative/.test(s.text)));
  assert.ok(card.sources.some(s => s.url === 'https://esahubble.org/images/heic1914b/'));
});

test('Invalid requests and film objects do not receive invented readings', () => {
  for (const id of [null, {}, 1, '', 'unknown', '__proto__', 'constructor', 'study', 'film_stars',
    'GAIA_BH0', 'GAIA_BH27', 'GAIA_BH01', 'view:M31:bad', 'view:fake', 'alphacen:fake', 'CL_UNKNOWN']) {
    assert.equal(skyReading(id), null);
  }
  const original = skyReading('CL_VIRGO');
  const copy = skyReading('CL_VIRGO');
  copy.sections[0].text = '';
  copy.sources[0].url = '';
  assert.deepEqual(skyReading('CL_VIRGO'), original);
});

// Only a fixed public query leaves the process. The comparison uses the raw
// parallax stored by Gaia, as used for these map positions.
if (process.argv.includes('--gaia')) {
  test('All 26 black holes match the public ESA DR4 high confidence sample', async () => {
    const query = 'SELECT gaia_black_hole_name,source_id,ra,dec,parallax,m2,period,eccentricity '
      + 'FROM gaiadr4.bh_two_body_orbit WHERE confidence_level = 1';
    const params = new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', QUERY: query });
    const response = await fetch('https://gea.esac.esa.int/tap-server/tap/sync?' + params, {
      signal: AbortSignal.timeout(30000)
    });
    assert.ok(response.ok, 'ESA TAP HTTP ' + response.status);
    const rows = (await response.text()).trim().split(/\r?\n/).slice(1);
    assert.equal(rows.length, holes.length);
    const seen = new Set();
    for (const row of rows) {
      const [name, source, ra, dec, parallax, mass, days, eccentricity] = row.split(',');
      const h = holes.find(item => item.id === name.replace('Gaia-', 'GAIA_'));
      assert.ok(h && h.source_id === source && !seen.has(h.id), 'Check catalogue identity');
      seen.add(h.id);
      for (const [field, value, digits] of [
        ['ra_deg', ra, 5], ['dec_deg', dec, 5], ['distLy', 3261.56378 / parallax, 0],
        ['m2', mass, 2], ['periodD', days, 2], ['ecc', eccentricity, 2]
      ]) {
        assert.ok(Math.abs(h[field] - Number(value)) <= 0.50001 * 10 ** -digits, h.id + ' ' + field);
      }
    }
  });
}
