// The quiet edges of the free flight: levels without flicker, a picture and a real destination behind every place, groups only from the table of the study.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
registerHooks({ resolve(name, context, next) { return name.startsWith('/saltkit/') ? { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true } : next(name, context); } });
globalThis.window ??= {};
const { STOPS, levelAt, levelOf } = await import('../src/free-flight.js');
const { CRAFT, KINDS, LEVEL_PLACES, NEBULAE, PLANETS, SMALL, VIEWS, homeOf, nameOf, ofKind, pictureOf } = await import('../src/free-places.js');
const { DEEP_SKY_NEBULAE } = await import('../src/scene-nebulae.js');
const { SOLAR_INFO } = await import('../src/solar-info.js');
const { STAGE_LABELS, MODEL_LABELS } = await import('../src/pk1895-data.js');
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r/g, '');
const picture = name => existsSync(new URL(`../assets/places/${name}.webp`, import.meta.url));

test('The level follows the distance and holds a little beyond its edge', () => {
  assert.deepEqual([1, 7, 100, 900].map(r => levelAt(r)), ['galaxy', 'local_group', 'web', 'observable']);
  assert.equal(levelAt(6.3, 'galaxy'), 'galaxy');
  assert.equal(levelAt(6.6, 'galaxy'), 'local_group');
  assert.equal(levelAt(5.7, 'local_group'), 'local_group');
  assert.equal(levelAt(5.4, 'local_group'), 'galaxy');
  // A jump over a whole level is no flicker.
  assert.equal(levelAt(420.5, 'galaxy'), 'observable');
  for (const was of ['solar', 'earth', undefined]) assert.equal(levelAt(6.1, was), 'local_group');
});
test('A destination names its level where it can', () => {
  assert.deepEqual(['M31', 'CL_COMA', 'cmb', 'nebula:M1_CRAB', 'galaxy_edge', 'LMC'].map(levelOf), ['local_group', 'web', 'observable', 'galaxy', 'galaxy', 'galaxy']);
  for (const key of ['giants', 'jupiter', 'toString', 'constructor']) assert.equal(levelOf(key), null);
});
test('Every place has a name, a picture and somewhere to go', () => {
  const engine = read('src/engine.js'), places = [...Object.values(LEVEL_PLACES).flat(), ...VIEWS.map(([key]) => key), 'solar', 'SGR_A', 'alpha_cen'];
  const bodies = [...PLANETS, ...SMALL, ...CRAFT, ...Object.keys(SOLAR_INFO).filter(key => homeOf(key))];
  for (const key of [...places, ...bodies]) {
    assert.ok(picture(pictureOf(key)), 'no picture for ' + key);
    assert.ok(nameOf(key) && nameOf(key) !== key || key === 'solar_sky' || key.startsWith('galaxy_'), 'no name for ' + key);
  }
  for (const key of bodies) assert.ok(SOLAR_INFO[key], 'unknown body ' + key);
  for (const [key] of STOPS) assert.ok(picture(pictureOf(key === 'earth' ? 'earth_solar' : key)), key);
  assert.deepEqual(NEBULAE.map(([id]) => id).sort(), DEEP_SKY_NEBULAE.map(n => n.id).sort());
  for (const [, , name] of NEBULAE) assert.ok(picture('neb_' + name), name);
  for (const key of ['observable', 'cmb', 'web', 'local_group', 'galaxy_arm', 'solar_sky']) assert.ok(engine.includes(`'${key}'`), key);
});
test('A moon and a spacecraft belong to their planet', () => {
  assert.deepEqual(['io', 'jupiter', 'jwst', 'rosetta', 'charon', 'mercury', 'voyager'].map(homeOf), ['jupiter', 'jupiter', 'earth_solar', 'comet67p', 'pluto', null, null]);
});
test('The groups of stars are the kinds of the table, and none is left out', () => {
  const finds = [['dust', 9], ['undecided', 1], ['dust', 2], ['measurement', 3], ['other', 4]].map(([cause_kind, showcase_index]) => ({ cause_kind, showcase_index }));
  assert.deepEqual(ofKind(finds, 'dust').map(s => s.showcase_index), [2, 9]);
  // The groups together are all stars that were examined one by one, so the numbers in the row add up.
  const stars = JSON.parse(read('data/walkable_1914_public.json')).stars;
  assert.equal(KINDS.reduce((sum, [kind]) => sum + ofKind(stars, kind).length, 0), stars.length);
  assert.equal(ofKind(stars, 'dust')[0].is_showcase, true, 'The finds come first');
  for (const [kind, name, image] of KINDS) { assert.ok(name && picture('kind_' + image), kind); assert.equal(ofKind(finds, 'none').length, 0); }
  // A kind that names no known cause gets no drawn one.
  for (const open of ['other', 'undecided', 'measurement']) assert.equal(KINDS.find(([kind]) => kind === open)[2], 'none');
  for (const file of readdirSync(new URL('../assets/places/', import.meta.url)).filter(f => f.startsWith('kind_') && f !== 'kind_none.webp')) {
    const id = file.slice(5, -5); assert.ok(MODEL_LABELS[id] || STAGE_LABELS[id], 'a picture for an unknown cause: ' + id);
  }
});
test('The page holds the containers, and what the full bar can do stays in reach', () => {
  const html = read('index.html'), code = read('src/free-flight.js') + read('src/free-places.js');
  for (const id of ['qDepth', 'qRow', 'qAsk', 'qHint', 'qTools', 'qMenu', 'qPhoto']) assert.equal(html.split(`id="${id}"`).length, 2, id);
  const buttons = [...code.matchAll(/(?:(?:press|isOn)\(|for: )'(\w+)'/g)].map(([, id]) => id);
  for (const id of ['btnCc', 'btnExploreStars', 'btnFreeLabels', 'btnFreeSurvey', 'apMaster', 'btnFull', 'modeFilm', 'modeMap', 'btnMethods', 'chooseStop', 'btnHideHud']) assert.ok(buttons.includes(id), id + ' is out of reach');
  for (const id of buttons) assert.ok(html.includes(`id="${id}"`) || read('src/destinations.js').includes(`id="${id}"`), id);
  // What nobody can press from the list has to leave the hidden bar.
  for (const id of ['chartActions', 'surveyLegend']) assert.match(code, new RegExp(`photo\\.before\\(.*'${id}'`), id);
  assert.match(html, /href="\.\/free-flight\.css"/);
  assert.match(read('scripts/build-dist.mjs'), /'free-flight\.css'/);
});
test('A star shows its keys, and no rule hides them there', () => {
  const css = read('free-flight.css'), code = read('src/free-flight.js');
  assert.match(css, /body\.in-case:not\(\.from-film[^{]*#qHint\.star \{ display: block; \}/);
  assert.match(css, /body\.in-case #qHint:not\(\.star\) \{ display: none !important; \}/, 'a line about flying stays away');
  // The keys named there are the ones the engine reads at a star.
  assert.match(code, /AT_STAR = \{ mouse: \[\['W', 'S'\], [^\[]+\['A', 'D'\]/);
  assert.match(read('src/engine.js'), /keySide = keys\.r - keys\.l;[\s\S]{0,900}caseOrbit\.tYaw \+= keySide/);
});
