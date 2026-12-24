// Run from the app directory with node --test scripts/test-sun-corona.mjs.
// The photographed corona of the Sun: geometry of the maps, provenance, loading behaviour and the border to illustrations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { CORONA, PROMINENCES, SUN_CORONA_GLSL, coronaBrightness, ensureSunCorona, setSunCoronaLoader, wantSunCorona, sunCorona, sunCoronaSource, viewSunCorona } from '../src/sun-corona.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { PHOTO, pixel } from './pack-corona.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const grey = async name => {
  const { data, info } = await sharp(read('assets/sun/' + name + '.webp')).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

test('North, east and distance are read at the right place in the photograph', () => {
  const sun = PHOTO.moon / PHOTO.moonInSuns, [nx, ny] = pixel(0, 2), [ex, ey] = pixel(90, 2);
  assert.ok(Math.abs(Math.hypot(nx - PHOTO.x, ny - PHOTO.y) - 2 * sun) < 1e-6);
  assert.ok(Math.abs(Math.atan2(nx - PHOTO.x, PHOTO.y - ny) * 180 / Math.PI - PHOTO.north) < 1e-9);
  assert.ok(ex < PHOTO.x && Math.abs((nx - PHOTO.x) * (ex - PHOTO.x) + (ny - PHOTO.y) * (ey - PHOTO.y)) < 1e-6, 'east lies to the left of north');
  // The whole map lies inside the picture and outside the Moon.
  for (let a = 0; a < 360; a += 3) {
    const [x, y] = pixel(a, CORONA.outer);
    assert.ok(x > 0 && x < 5579 && y > 0 && y < 3819, 'inside at ' + a);
  }
  assert.ok(CORONA.inner > PHOTO.moonInSuns && PROMINENCES.inner > PHOTO.moonInSuns);
});

test('The map holds streamers without a seam and without a brightness of its own', async () => {
  const { data, width, height } = await grey('corona-4k');
  assert.deepEqual([width, height], [CORONA.width, CORONA.height]);
  let seam = 0, step = 0;
  for (let r = 0; r < height; r++) {
    const row = data.subarray(r * width, (r + 1) * width);
    const light = row.reduce((sum, v) => sum + 2 ** ((v / 127.5 - 1) * CORONA.octaves), 0) / width;
    assert.ok(Math.abs(light - 1) < (r < 3 ? 0.12 : 0.04), 'ring ' + r + ' ' + light);
    seam += Math.abs(row[0] - row[width - 1]); step += Math.abs(row[1000] - row[1001]);
  }
  assert.ok(seam / height < 4 && seam < step * 4 + height, 'the first column continues the last');
  // The bright streamer at the upper left of the photograph points to the north east.
  const mean = angle => { let sum = 0; for (let r = 150; r < 350; r++) for (let c = -20; c <= 20; c++) sum += data[r * width + (Math.round(angle / 360 * width) + c + width) % width]; return sum / 200 / 41; };
  assert.ok(mean(67) > mean(50) + 15 && mean(67) > mean(100) + 15);
});

test('The prominences stand on the western limb, as in the photograph', async () => {
  const { data, width, height } = await grey('prominences-2k');
  assert.deepEqual([width, height], [PROMINENCES.width, PROMINENCES.height]);
  let west = 0, east = 0;
  for (let i = 0; i < data.length; i++) if (data[i] > 40) (i % width) * 2 > width ? west++ : east++;
  assert.ok(west > 100 && west > east * 10, west + ' to ' + east);
  // The overexposed core of the brightest one is no hole.
  const corona = await grey('corona-4k');
  assert.ok(corona.data.subarray(0, corona.width * 30).every(v => v > 90 && v < 200), 'neither holes nor cores remain in the corona');
});

test('The fall-off follows the published law', () => {
  // Sum of the three coefficients at the limb.
  assert.ok(Math.abs(coronaBrightness(1) - 4.0432) < 1e-9);
  assert.ok(coronaBrightness(CORONA.inner) / coronaBrightness(CORONA.outer) > 1000);
  for (let r = 1.05; r < 6; r += 0.05) assert.ok(coronaBrightness(r) < coronaBrightness(r - 0.05));
  for (const number of ['0.0532', '1.425', '2.565']) assert.ok(SUN_CORONA_GLSL.includes(number));
});

test('Fingerprints, author and licence are documented', () => {
  const record = read('STELLAR-SURFACES.md').toString();
  for (const name of ['corona-4k', 'prominences-2k']) assert.ok(record.includes(createHash('sha256').update(read('assets/sun/' + name + '.webp')).digest('hex')), name);
  assert.ok(record.includes(PHOTO.sha256));
  for (const path of ['STELLAR-SURFACES.md', 'THIRD_PARTY_LICENSES.md']) {
    const text = read(path).toString();
    assert.ok(/Carolin Liefke/.test(text) && text.includes('https://astro4edu.org/resources/media/ve826f38D945/') && text.includes('https://creativecommons.org/licenses/by/4.0/'), path);
  }
  assert.match(read('src/hud.js').toString(), /Eclipse photo, 8 April 2024 · C\. Liefke, CC BY 4\.0/);
});

test('The filter bar credits the photograph only while it is on screen', () => {
  const hud = read('src/hud.js').toString(), engine = read('src/engine.js').toString();
  const source = hud.slice(hud.indexOf('  const SUN_CORONA_TAGS = {'), hud.indexOf("    bar?.addEventListener('click', ev => {"));
  const body = source.slice(0, source.lastIndexOf('  for (const bar of'));
  const bar = () => { const tag = {}; return { tag, classList: { toggle() {} }, querySelectorAll: () => [], querySelector: () => tag }; };
  const el = { starFilterBar: bar(), solStarFilter: bar() };
  const tags = (mode, source, id) => {
    Function('el', 'activeSolarKey', 'currentCase', 'activeGiantId', 'getGlobalStarFilter', 'sunCoronaSource', body + 'syncFilterBars();')(
      el, null, { id }, '', () => mode, () => source);
    return [el.starFilterBar.tag.textContent, el.solStarFilter.tag.textContent];
  };
  const photo = 'Eclipse photo, 8 April 2024 · C. Liefke, CC BY 4.0';
  assert.deepEqual(tags('coronagraph', 'photo', 'SUN'), [photo, photo]);
  for (const source of ['loading', 'missing']) for (const tag of tags('coronagraph', source, 'SUN')) assert.match(tag, /^Model of the corona · eclipse photo (is loading|not available)$/);
  // Another star never shows the photograph of the Sun.
  assert.match(tags('coronagraph', 'pole', 'SUN')[0], /^Model of the corona/);
  assert.match(tags('coronagraph', 'open', 'SUN')[0], /not covered/);
  assert.match(tags('coronagraph', 'photo', 'c1')[0], /^Illustrated corona · dashed line/);
  assert.deepEqual(tags('true', 'photo', 'SUN'), ['', '']);
  // The photograph can arrive after the click.
  assert.match(engine, /setSunCoronaLoader\(loadSceneImage, \{[^}]*changed: \(\) => \{\s*if \(stage\.disposed\) return;\s*hud\.syncStarFilter\?\.\(\);/);
  assert.match(read('src/scene-solar.js').toString(), /key === 'sun'[^\n]*askForArrival\(sunMapSet\)\); renewSunCorona\(\);/);
});

test('Only the Sun uses the photograph and no invented light is added to it', () => {
  const stars = read('src/star-assets.js').toString();
  const branch = stars.slice(stars.indexOf('if (uSunCorona > 0.5)'), stars.indexOf('float pScale = 1.0 + uPulseAmp'));
  assert.ok(branch.includes('return;') && !/noise|streamer|cme/i.test(branch.replace(/\/\/.*/g, '')));
  assert.equal(stars.match(/uSunCorona\.value = /g).length, 2, 'set for the Sun, cleared for every other star');
  assert.match(stars, /coronaMat\.uniforms\.uSunCorona\.value = 0\.0;/);
});

test('Without the maps the corona is smooth, a failed request can be repeated', async t => {
  const smooth = sunCorona.uCoronaMap.value, asked = [];
  let redrawn = 0;
  assert.equal(await ensureSunCorona(), false);
  t.mock.method(console, 'warn', () => {});
  // One failure is followed by a second attempt after a short pause. Later frames do not ask again, a visitor does.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const offline = async work => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
    t.mock.timers.tick(2500);
    return work;
  };
  let tries = 0;
  setSunCoronaLoader(async () => { tries++; throw Error('offline'); }, { root: 'x/', changed: () => redrawn++ });
  assert.equal(await offline(ensureSunCorona()), false);
  assert.deepEqual([sunCorona.uCoronaMap.value, sunCorona.uCoronaMaps.value, redrawn], [smooth, 0, 1]);
  assert.deepEqual([sunCoronaSource(), tries], ['missing', 4]);
  for (let frame = 0; frame < 5; frame++) wantSunCorona();
  assert.equal(tries, 4);
  assert.equal(await offline(ensureSunCorona()), false);
  assert.equal(tries, 8);
  // A loader that throws before it returns a promise ends the same way.
  setSunCoronaLoader(() => { tries++; throw Error('no loader'); }, { root: 'x/' });
  assert.equal(await offline(ensureSunCorona()), false);
  assert.deepEqual([sunCoronaSource(), tries], ['missing', 12]);
  redrawn = 0;
  setSunCoronaLoader(async (path, srgb, width, options) => { asked.push([path, srgb, width, options.height, options.redOnly]); return { path }; }, { root: 'x/', lean: true, changed: () => redrawn++ });
  assert.equal(sunCoronaSource(), 'loading');
  const [a, b] = await Promise.all([ensureSunCorona(), ensureSunCorona()]);
  assert.equal(sunCoronaSource(), 'photo');
  assert.ok(a && b);
  assert.deepEqual(asked, [['x/corona-4k.webp', false, 2048, 256, true], ['x/prominences-2k.webp', false, 1024, 24, true]]);
  assert.deepEqual([sunCorona.uCoronaMaps.value, sunCorona.uCoronaMap.value.path, redrawn], [1, 'x/corona-4k.webp', 1]);
  // Another engine starts without the images of the one before.
  setSunCoronaLoader(async () => ({}));
  assert.deepEqual([sunCorona.uCoronaMap.value, sunCorona.uCoronaMaps.value, sunCoronaSource()], [smooth, 0, 'loading']);
});

test('A second try says that it is loading, and a late answer to an earlier engine is ignored', async t => {
  t.mock.method(console, 'warn', () => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const seen = [], open = [];
  const loader = () => new Promise((done, fail) => open.push({ done, fail }));
  setSunCoronaLoader(loader, { changed: () => seen.push(sunCoronaSource()) });
  const first = ensureSunCorona();
  // Each request includes one more attempt after a short pause.
  for (let attempt = 0; attempt < 2; attempt++) {
    open.splice(0).forEach(({ fail }) => fail(Error('offline')));
    for (let i = 0; i < 20; i++) await Promise.resolve();
    t.mock.timers.tick(2500);
    for (let i = 0; i < 20; i++) await Promise.resolve();
  }
  assert.equal(await first, false);
  const second = ensureSunCorona();
  assert.deepEqual(seen, ['missing', 'loading']);
  setSunCoronaLoader(loader, { changed: () => seen.push('new engine') });
  open.splice(0).forEach(({ done }) => done({ old: true }));
  assert.equal(await second, false);
  assert.deepEqual([sunCorona.uCoronaMaps.value, sunCoronaSource(), seen.length], [0, 'loading', 2]);
});

test('The card names the photograph only where the view shows it', async () => {
  const seen = [];
  setSunCoronaLoader(async () => ({}), { changed: () => seen.push(sunCoronaSource()) });
  await ensureSunCorona();
  const from = (isCovered, degreesFromPole) => { viewSunCorona(isCovered, Math.sin(degreesFromPole * Math.PI / 180)); return sunCoronaSource(); };
  assert.equal(from(true, 90), 'photo');
  assert.equal(from(true, 5), 'pole');
  assert.equal(from(false, 5), 'open');
  assert.equal(from(false, 90), 'open');
  assert.equal(from(true, 90), 'photo');
  // The way across the limit changes the text once, not in every frame.
  const count = seen.length;
  for (let degrees = 90; degrees >= 0; degrees -= .5) from(true, degrees);
  assert.equal(seen.length - count, 1, seen.join());
  // On the way to the pole and back, nothing of the photograph is on screen while the text speaks of a model.
  const [low, high] = SUN_CORONA_GLSL.match(/smoothstep\(([\d.]+), ([\d.]+), side\)/).slice(1).map(Number);
  const pattern = side => { const u = Math.min(1, Math.max(0, (side - low) / (high - low))); return u * u * (3 - 2 * u); };
  const steps = Array.from({ length: 1801 }, (_, i) => i / 20);
  for (const degrees of [...steps].reverse().concat(steps))
    assert.equal(from(true, degrees), pattern(Math.sin(degrees * Math.PI / 180)) > 0 ? 'photo' : 'pole', degrees + ' degrees');
  // Both change at the same place, whichever way the camera comes from.
  const at = side => { viewSunCorona(true, side); return sunCoronaSource(); };
  for (const before of [1, 0]) for (const [side, source] of [[.12, 'pole'], [low, 'pole'], [low + 1e-9, 'photo']]) {
    at(before);
    assert.equal(at(side), source, side + ' after ' + before);
  }
  assert.equal(from(true, 0), 'pole');
  assert.equal(from(true, Math.asin(.28) * 180 / Math.PI), 'photo');
  assert.ok(pattern(.28) > .3 && pattern(.5) === 1);
  assert.match(SOLAR_INFO.sun.views.coronagraph.summary, /towards a pole of the Sun, the photograph fades into a smooth model/);
  // Every state has its own line on the filter and its own text.
  const hud = read('src/hud.js').toString(), info = SOLAR_INFO.sun.views;
  for (const state of ['loading', 'missing', 'pole', 'open']) {
    assert.match(hud, new RegExp('\\n    ' + state + ": '"));
    assert.ok(info['corona_' + state].summary && !/photographed from Earth/.test(info['corona_' + state].summary), state);
  }
  assert.match(read('src/star-assets.js').toString(), /viewSunCorona\(showOcc, /);
});
