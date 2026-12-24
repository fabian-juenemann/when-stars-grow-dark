// Run with node --test scripts/test-earth-clouds.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import sharp from 'sharp';
import { FILLED, GAPS, OUTPUT, PEAK, SMALL, SOURCE, countShare, easeOrbits, fillGap, globalMean, isGap, readConfidence, readPalette, readWebP, reflectance, swathEdge, toLinear, toSRGB } from './pack-earth-clouds.mjs';
import { readingFiles } from './reading-files.mjs';
import { skyReading } from '../src/sky-reading.js';
import { SOLAR_INFO } from '../src/solar-info.js';
import { CLOUD_PAUSES, EARTH_CLOUDS, EARTH_DOT_MAPS, cloudsOfEarth, earthClouds, loadEarthClouds, retryEarthClouds } from '../src/earth-clouds.js';

const text = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const media = file => readFile(new URL('../vendor-media/space/' + file, import.meta.url));

test('the shipped cloud maps match the pack script, stay small and carry their credit', async () => {
  assert.deepEqual(OUTPUT.map(o => o.file), ['earth-clouds-20260320.webp', 'earth-clouds-20260320-2k.webp']);
  const notes = await text('PLANET-IMAGERY.md'), build = await text('scripts/build-dist.mjs');
  assert.deepEqual(SMALL.map(o => 'space/' + o.file), EARTH_DOT_MAPS);
  for (const { file, width, sha256 } of [...OUTPUT, ...SMALL]) {
    const bytes = await media(file), meta = readWebP(bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256);
    assert.deepEqual([meta.width, meta.height], [width, width / 2]);
    assert.ok(bytes.length < (width > 256 ? 900_000 : 16_000), file);
    if (file.includes('clouds')) assert.match(meta.xmp, /CLDPROP_L2_VIIRS_NOAA20/);
    assert.ok(notes.includes(sha256), 'the notes name the current file');
    assert.ok(build.includes(`'${file}'`), 'the build ships it');
  }
  for (const file of ['THIRD_PARTY_LICENSES.md', 'vendor-media/space/CREDITS.txt']) {
    const credits = await text(file);
    assert.match(credits, /10\.5067\/VIIRS\/CLDPROP_L2_VIIRS_NOAA20\.011/);
    assert.match(credits, /Global Imagery Browse Services \(GIBS\)/);
    for (const { file } of [...OUTPUT, ...SMALL]) assert.ok(credits.includes(file), 'the credit names the current file');
  }
  // The exact requests let anyone fetch the same inputs again.
  for (const url of [SOURCE.day, SOURCE.palette, SOURCE.glint]) assert.ok(notes.includes(url), url);
  assert.equal(SOURCE.before, SOURCE.day.replace('2026-03-20', '2026-03-19'));
});

test('scenes read the maps as sRGB and load the small one on lean devices', async () => {
  assert.equal(EARTH_CLOUDS.albedo, PEAK);
  assert.deepEqual(earthClouds(false), ['space/earth-clouds-20260320.webp', true, OUTPUT[0].width]);
  assert.deepEqual(earthClouds(true), ['space/earth-clouds-20260320-2k.webp', true, OUTPUT[1].width]);
  // One red channel has no sRGB format in WebGL 2, so the curve would stay in.
  const single = (await text('src/engine.js')).match(/singleChannelMaps = new Set\(\[(.*?)\]\)/)[1];
  assert.ok(!single.includes('earth-clouds'));
  // A shader that undoes a curve does so after the filter, which lowers the mean
  // reflectance of broken cloud from afar.
  const giants = await text('src/stage-scale-giants.js');
  assert.match(giants, /lazyTex\(path, bindEarth, \{[^}]*srgb: true[,}\s]/);
  assert.match(giants, /load\(path, true, 2048, /);
  for (const source of [giants, await text('src/scene-solar.js')]) assert.doesNotMatch(source, /\b(cl|shade|upper) \*= \1|upper \* upper/);
});

test('a cloud map that fails gives way to the smaller one and then to a clear sky', async t => {
  t.mock.method(console, 'warn', () => {});
  const [large, small] = [earthClouds(false)[0], earthClouds(true)[0]], options = {};
  for (const [lean, broken, got] of [[false, [], large], [true, [], small], [false, [large], small], [false, [large, small], null], [true, [small], null]]) {
    const asked = [];
    const map = await loadEarthClouds(async (path, srgb, width, given) => {
      asked.push(path);
      assert.deepEqual([srgb, width, given === options], [true, path === small ? 2048 : 4096, true]);
      if (broken.includes(path)) throw Error('Image fetch 404 for ' + path);
      return path;
    }, lean, options);
    assert.equal(map, got, `${lean} ${broken}`);
    // Never the same file twice in a row.
    assert.deepEqual(asked, lean ? [small] : broken.length ? [large, small] : [large]);
  }
  assert.equal(console.warn.mock.callCount(), 2, 'only a clear sky is reported');
  for (const lean of [true, false]) assert.equal(await loadEarthClouds(async () => { throw Error('Image fetch 404'); }, lean), null, 'also without options');
});

test('missing clouds are asked for again after growing pauses until they arrive or the scene ends', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const warn = t.mock.method(console, 'warn', () => {}), settle = () => new Promise(resolve => setImmediate(resolve));
  const [large, small] = [earthClouds(false)[0], earthClouds(true)[0]];
  assert.ok(CLOUD_PAUSES.every((s, i) => s >= 5 && (!i || s > CLOUD_PAUSES[i - 1])));
  for (const lean of [false, true]) {
    const scene = new AbortController(), options = { anisotropy: 8, signal: scene.signal }, got = [];
    let asked = [], online = false;
    retryEarthClouds(async (path, srgb, width, given) => {
      assert.equal(given, options);
      asked.push(path);
      if (!online) throw TypeError('Failed to fetch');
      return path;
    }, lean, options, map => got.push(map));
    for (const seconds of [...CLOUD_PAUSES, CLOUD_PAUSES.at(-1), CLOUD_PAUSES.at(-1)]) {
      t.mock.timers.tick(1000 * seconds - 1);
      await settle();
      assert.deepEqual(asked, [], `nothing before ${seconds} s`);
      t.mock.timers.tick(1);
      await settle();
      assert.deepEqual(asked, lean ? [small] : [large, small]);
      asked = [];
    }
    online = true;
    t.mock.timers.tick(1000 * CLOUD_PAUSES.at(-1));
    await settle();
    assert.deepEqual([asked, got], [[lean ? small : large], [lean ? small : large]]);
    t.mock.timers.tick(600_000);
    await settle();
    assert.equal(asked.length, 1, 'a map that arrived ends the search');
  }
  assert.equal(warn.mock.callCount(), 0, 'a repeated failure is not reported again');
  // The scene ends while it waits, and while a map is on its way.
  for (const pending of [false, true]) {
    const scene = new AbortController(), gate = Promise.withResolvers();
    let asked = 0;
    retryEarthClouds(() => { asked++; return gate.promise; }, true, { signal: scene.signal }, () => assert.fail('the scene is gone'));
    if (pending) t.mock.timers.tick(5000);
    scene.abort();
    gate.resolve('late');
    await settle();
    t.mock.timers.tick(600_000);
    await settle();
    assert.equal(asked, +pending);
  }
});

test('a visit asks for nothing that the search has already found', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const warn = t.mock.method(console, 'warn', () => {}), settle = () => new Promise(resolve => setImmediate(resolve));
  const [small] = earthClouds(true), shown = [];
  let online = false, asked = 0, reply = null;
  const clouds = cloudsOfEarth(async path => { asked++; await reply; if (!online) throw TypeError('Failed to fetch'); return path; }, true, {}, map => shown.push(map));
  await settle();
  t.mock.timers.tick(1000 * CLOUD_PAUSES[0]);
  await settle();
  assert.deepEqual([clouds.state, clouds.missed, asked, warn.mock.callCount()], ['failed', true, 2, 1], 'a repeated failure is not reported again');
  // A visit during the search joins its request.
  online = true;
  const gate = Promise.withResolvers();
  reply = gate.promise;
  t.mock.timers.tick(1000 * CLOUD_PAUSES[1]);
  await settle();
  const visit = clouds.ask();
  gate.resolve();
  assert.equal(await visit, small);
  assert.deepEqual([clouds.state, clouds.missed, clouds.value, shown, asked], ['ready', false, small, [small], 3]);
  assert.equal(await clouds.ask(), small);
  t.mock.timers.tick(600_000);
  await settle();
  assert.deepEqual([asked, shown.length], [3, 1]);
});

test('a scene that has closed asks for no smaller map', async t => {
  t.mock.method(console, 'warn', () => {});
  for (const closed of [false, true]) {
    const scene = new AbortController(), asked = [];
    const map = await loadEarthClouds(async path => { asked.push(path); if (closed) scene.abort(); throw TypeError('Failed to fetch'); }, false, { signal: scene.signal });
    assert.equal(map, null);
    assert.deepEqual(asked, [false, true].slice(0, closed ? 1 : 2).map(lean => earthClouds(lean)[0]));
  }
});

test('a card says nothing about the day of the clouds while they are missing', () => {
  for (const key of ['earth_solar', 'earth']) {
    const { highlight, views } = SOLAR_INFO[key];
    assert.match(highlight, /20 March 2026/);
    assert.match(views.clear.highlight, /^The cloud map has not arrived, so the sky is clear everywhere\. /);
    assert.doesNotMatch(views.clear.highlight, /2026|combine|filled in|percent/);
    // What else is drawn by hand is still named.
    assert.equal(views.clear.highlight.split('. ').at(-1), highlight.split('. ').at(-1));
  }
});

test('the transfer curve keeps the light of a quarter covered pixel', () => {
  // Three black texels and a white one hold a quarter of the light.
  const texels = [0, 0, 0, 1].map(v => Math.round(255 * toSRGB(v)));
  const decode = b => toLinear(b / 255);
  assert.ok(Math.abs(texels.reduce((s, b) => s + decode(b) / 4, 0) - .25) < 1e-6);
  for (let b = 0; b < 256; b++) assert.equal(Math.round(255 * toSRGB(decode(b))), b);
});

test('every size shows the same clouds with the same mean', async () => {
  const means = [], decode = b => toLinear(b / 255);
  for (const file of [...OUTPUT, SMALL[1]].map(o => o.file)) {
    const { data } = await sharp(await media(file)).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
    let sum = 0;
    for (const b of data) sum += decode(b);
    means.push(sum / data.length);
  }
  for (const mean of means) assert.ok(Math.abs(mean / means[0] - 1) < .015, means.join(' '));
});

test('the reading files link to notes that readers can open', async () => {
  const reading = await text('GIANTS.md');
  assert.ok(readingFiles.includes('PLANET-IMAGERY.md'), 'this file is published beside the others');
  assert.match(reading, /\]\(PLANET-IMAGERY\.md#earth-clouds\)/);
});

test('optical thickness turns into the two-stream reflectance', () => {
  assert.equal(reflectance(0), 0);
  assert.ok(Math.abs(reflectance(13) - .5) < .01, 'half the light at a thickness of about 13');
  assert.ok(reflectance(100) < PEAK, 'the thickest class fits below the peak');
  const table = readPalette('<ColorMapEntry rgb="1,2,3" transparent="false" sourceValue="[1,2)" value="[4,9)" ref="1"/>');
  assert.equal(table.get(0x010203), 6);
});

test('places without a thickness and without a confident clear sky are counted, recorded and named', async () => {
  const table = readConfidence('<ColorMapEntry rgb="1,2,3" transparent="false" sourceValue="[0,1)" value="[0.65,0.66)" ref="1"/>'
    + '<ColorMapEntry rgb="4,5,6" transparent="false" sourceValue="100" value="[1.0]" ref="2"/>');
  assert.deepEqual([...table.values()], [.65, 1]);
  assert.equal(isGap(0, .65), true);
  assert.equal(isGap(0, .66), false, 'the mask leans towards a clear sky');
  assert.equal(isGap(.01, .1), false, 'the map holds a value');
  // Equal areas count equally. A row at the pole is small.
  assert.ok(Math.abs(globalMean(new Float32Array(8192).fill(1), 128, 64) - 1) < 3e-4);
  const cap = new Float32Array(8192).fill(1, 0, 128 * 16), share = .5 * (1 - Math.SQRT1_2);
  assert.ok(Math.abs(globalMean(cap, 128, 64) - share) < 3e-4);
  // Another fiftieth percent of the globe stops the build.
  for (const recorded of [GAPS, FILLED]) {
    assert.equal(countShare(recorded, recorded), recorded);
    assert.throws(() => countShare(recorded + .0002, recorded), /is counted/);
    assert.throws(() => countShare(NaN, recorded));
  }
  const notes = await text('PLANET-IMAGERY.md');
  assert.ok(notes.includes(`Small gaps inside clouds, an estimated ${(100 * FILLED).toFixed(1)} % of the globe, take the mean of their neighbours.`));
  // The count stands for source pixels. The finished map can show cloud there.
  assert.ok(notes.includes(`counts the pixels that have no thickness and a confidence below 66 %. They cover an estimated ${(100 * GAPS).toFixed(1)} % of the globe.`));
  assert.match(notes, /does not confirm cloud, so this is the share where cloud may be missing/);
  assert.match(notes, /counted in the source pixels of the composite, before they are averaged/);
  // The brightness was sampled in one region and stays a statement about it.
  assert.match(notes, /compared in one region only, the Indian Ocean from 20° south to 4° north and 62° to 94° east/);
  assert.match(notes, /in this region and says nothing about the rest of the globe/);
  const claims = await Promise.all(['PLANET-IMAGERY.md', 'THIRD_PARTY_LICENSES.md', 'vendor-media/space/CREDITS.txt', 'src/sky-reading.js', 'src/solar-info.js', 'scripts/pack-earth-clouds.mjs'].map(text));
  for (const claim of claims) assert.doesNotMatch(claim, /shows clear sky there|is drawn as clear sky|draws as clear sky|places look clear/);
  // The count is no measurement of cloud.
  for (const claim of claims) assert.doesNotMatch(claim, /cloud without a (?:retrieved )?thickness|counts? a pixel as cloud|mask reports cloud|cloud by the mask|satellite saw cloud|less cloudy|mostly faint/i);
  for (const claim of claims.slice(1, 3)) assert.match(claim, /there was no thickness and the cloud mask of the same satellite \(CLDMSK_L2_VIIRS_NOAA20\) was less than 66 percent confident of a clear sky/);
  for (const url of [SOURCE.maskPalette]) assert.ok(notes.includes(url), url);
  assert.equal(SOURCE.dayMask, SOURCE.day.replace('Cloud_Optical_Thickness', 'Clear_Sky_Confidence_Day'));
  assert.equal(SOURCE.beforeMask, SOURCE.before.replace('Cloud_Optical_Thickness', 'Clear_Sky_Confidence_Day'));
  assert.match(await text('src/sky-reading.js'), new RegExp(`an estimated ${Math.round(100 * GAPS)} percent of the globe no cloud thickness was measured, and the satellite was less than 66 percent sure of a clear sky\\.`));
});

test('a gap is filled only inside a cloud and never against the cloud mask', () => {
  const w = 5, h = 5, ring = new Float32Array(w * h).fill(.4);
  ring[2 * w + 2] = 0;
  assert.ok(Math.abs(fillGap(ring, 2, 2, w, h, .3) - .4) < 1e-6);
  assert.equal(fillGap(ring, 2, 2, w, h, .66), 0, 'the mask is sure of a clear sky');
  assert.equal(fillGap(ring, 2, 2, w, h, NaN), 0, 'the mask says nothing');
  assert.equal(fillGap(ring, 1, 1, w, h, .3), 0, 'a retrieved value is no gap');
  const thin = Float32Array.from(ring);
  thin[w + 1] = thin[w + 2] = 0;
  assert.ok(fillGap(thin, 2, 2, w, h, .3) > 0, 'six neighbours are enough');
  thin[w + 3] = 0;
  assert.equal(fillGap(thin, 2, 2, w, h, .3), 0, 'five are not');
  const edge = new Float32Array(w * h).fill(.4);
  edge[2 * w] = 0;
  assert.ok(fillGap(edge, 0, 2, w, h, .3) > 0, 'across the date line');
});

test('the taper at an orbit border follows the distance alone and never adds cloud', async () => {
  assert.doesNotMatch(await text('scripts/pack-earth-clouds.mjs'), /Math\.random|noise|seed/i);
  // Bright and dark passes of constant reflectance. Whatever structure the
  // result has across the rows was made by the taper.
  const w = 4096, h = 2048, orbit = 25.36 * w / 360, shape = swathEdge(), map = new Float32Array(w * h).fill(.3);
  const top = 114, bottom = h - 115, border = (y, k) => Math.round(100 + k * orbit + shape[y]), at = (y, x) => y * w + (x % w + w) % w;
  for (let y = top; y <= bottom; y++) for (let k = 1; k < 13; k += 2) for (let x = border(y, k); x < border(y, k + 1); x++) map[at(y, x)] = .6;
  const day = { map, top, bottom };
  easeOrbits(day);
  assert.notEqual(day.map, map);
  for (let i = 0; i < map.length; i++) assert.ok(day.map[i] <= map[i]);
  for (const k of [3, 5, 7]) {
    const rows = Array.from({ length: 45 }, (_, i) => 300 + 32 * i);
    for (let d = 0, last = 0; d < 90; d += 6) {
      const values = rows.map(y => day.map[at(y, border(y, k) + d)]), low = Math.min(...values), high = Math.max(...values);
      assert.ok(high - low < .03, `${d} pixels from the border the rows span ${low} to ${high}`);
      assert.ok(low >= last - .01, 'the cloud thickens steadily away from the border');
      last = low;
    }
    assert.ok(day.map[at(1024, border(1024, k) + 2)] < .36 && day.map[at(1024, border(1024, k) + 70)] === map[at(1024, border(1024, k) + 70)]);
  }
});

test('the map holds real contrast, a closed date line and filled poles', async () => {
  const { data, info } = await sharp(await media(OUTPUT[0].file)).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const light = Float64Array.from({ length: 256 }, (_, b) => toLinear(b / 255));
  let mean = 0, weight = 0, seam = 0, inside = 0, thick = 0;
  for (let y = 0; y < h; y++) {
    const c = Math.cos((y + .5) / h * Math.PI - Math.PI / 2);
    for (let x = 0; x < w; x++) { const v = light[data[y * w + x]]; mean += c * v; if (v > .7) thick += c; }
    weight += c * w;
    if (y < h / 12 || y >= h * 11 / 12) continue;
    seam += Math.abs(data[y * w] - data[y * w + w - 1]);
    for (let x = 1; x < w; x += 16) inside += Math.abs(data[y * w + x] - data[y * w + x - 1]) / (w / 16);
  }
  mean = mean / weight * PEAK;
  assert.ok(mean > .16 && mean < .19, 'mean reflectance ' + mean);
  assert.ok(thick / weight > .02 && thick / weight < .2, 'thick cloud is a minority');
  assert.ok(seam < 2 * inside, 'no step at the date line');
  // Beyond 85 degrees everything is filled. One place there may well be clear.
  for (const top of [0, h - Math.round(h / 36)]) {
    const cap = data.subarray(top * w, (top + Math.round(h / 36)) * w);
    assert.ok(cap.reduce((sum, v) => sum + light[v], 0) / cap.length > .02, 'no empty polar cap');
  }
});

test('the clear sky covers the ESA member states and nothing on the far side', async () => {
  const { latitude, longitude, inner, outer } = EARTH_CLOUDS.gap, r = Math.PI / 180;
  const away = (lat, lon) => Math.acos(Math.sin(lat * r) * Math.sin(latitude * r)
    + Math.cos(lat * r) * Math.cos(latitude * r) * Math.cos((lon - longitude) * r)) / r;
  // Lisbon, Dublin, Helsinki, Bucharest, Athens, Tromsoe
  for (const [lat, lon] of [[38.7, -9.1], [53.3, -6.3], [60.2, 24.9], [44.4, 26.1], [38, 23.7], [69.6, 19]])
    assert.ok(away(lat, lon) < (inner + outer) / 2);
  assert.ok(outer < 40);
  assert.ok(away(0, -30) > outer);
});

test('the notes describe height, shadows and limb of the clouds as each view draws them', async () => {
  const notes = await text('PLANET-IMAGERY.md'), view = name => notes.match(new RegExp(`\\n  \\* \\*\\*${name}.*`))[0];
  const shader = (source, name) => source.slice(source.indexOf(name)).match(/fragmentShader: `([^]*?)\n    `/)[1];
  // The Gaia scene draws the layer with the engine, on rays beside the ground too.
  assert.match(await text('src/scene-earth-gaia.js'), /new Globe\(/);
  assert.match(view('Gaia scene'), /6 km up and cast their shadows from there.*shades its flanks\. Just outside the ground edge a strip/);
  // The distant Earth is one sphere. It reads the layer above the ground point,
  // towards the Sun for the shadow, and once more for a flank.
  const solar = shader(await text('src/scene-solar.js'), 'CLOUD_ALBEDO: EARTH_CLOUDS');
  assert.match(solar, /float climb\(float mu\) \{ return \.00188 /);
  assert.ok(Math.abs((1 + 6 / 6371) ** 2 - 1 - .00188) < 1e-5, 'that is 6 km');
  assert.match(solar, /shade = risen > 0\. \? cloudAt\(cloudShare\(eave\), eave, /);
  assert.match(solar, /#ifdef CLOUD_RELIEF/);
  assert.match(view('Solar System'), /The height of 6 km, the shadows and the shaded flanks are the same\. The layer is read only inside the ground edge, so no cloud stands out beyond the limb\./);
  // The comparison reads the map once, where it reads the ground.
  const beside = shader(await text('src/stage-scale-giants.js'), "name: 'Giants NASA Earth'");
  assert.deepEqual(beside.match(/texture2D\(\w+, \w+\)/g), ['texture2D(uDay, uv)', 'texture2D(uClouds, uv)']);
  assert.match(view('Size comparison'), /Clouds lie on the ground\. They have no height, no shaded flanks and no cloud beyond the limb, and they dim only the ground right below them\./);
  assert.match(notes, /If the larger pair is late or fails, the small one is shown in its place/);
  // The average is one of texels.
  for (const claim of [notes, await text('src/earth-clouds.js')]) assert.doesNotMatch(claim, /keeps its mean reflectance/);
});

test('the cards say that the clouds are a composite', async () => {
  assert.equal(EARTH_CLOUDS.day, '2026-03-20');
  const cards = (await text('src/solar-info.js')).split('\n').filter(line => /highlight:.*clouds combine/.test(line));
  assert.equal(cards.length, 2);
  const filled = (100 * FILLED).toFixed(1), missing = Math.round(100 * GAPS);
  for (const card of cards) {
    assert.match(card, /mainly from 20 March 2026\. Two strips are from the day before and the poles are filled in\. /);
    assert.ok(card.includes(`Small gaps, about ${filled} percent of the globe, are filled in too. Cloud may be missing over about ${missing} percent.`));
  }
  // Both views of Earth offer the same longer note and its source.
  const [solar, gaia] = ['earth_solar', 'earth'].map(id => {
    const { sections, sources } = skyReading(id);
    return [sections.find(({ heading }) => heading === 'Clouds that may be missing'), sources.find(({ url }) => url.includes('CLDPROP_L2_VIIRS_NOAA20'))];
  });
  assert.deepEqual(gaia, solar);
  assert.ok(solar[0].text.startsWith(`Over an estimated ${missing} percent of the globe`) && solar[0].text.endsWith(`Another ${filled} percent, small gaps, was filled in.`));
  assert.ok(solar[1]);
  const reading = await text('src/sky-reading.js');
  assert.match(reading, /measured most of these clouds on 20 March 2026/);
  assert.match(reading, /Strips along the date line and south of India come from 19 March.*neighbouring clouds of that earlier day fill the gap/);
  assert.doesNotMatch(reading, /One real day/);
  // Only the Gaia scene draws patches of wind on the sea.
  assert.match(reading, /one steady wind is assumed for every sea/);
  assert.match(cards.find(card => card.includes('Europe is kept clear')), /Patches of wind on the sea are an illustration/);
});
