// Run from the app directory with node --test scripts/test-sun-maps.mjs.
// The measured Sun: map geometry, agreement of both resolutions, provenance and loading behaviour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import sharp from 'sharp';
import { Vector3 } from 'three';
import { SUN_CLOSE, SUN_GLSL, SUN_GROUP, SUN_MAP_SCALE, ensureSunMaps, setSunMapLoader, sunMapState, sunMaps, sunTurnTowards } from '../src/sun-maps.js';
import { drift, solarCentre } from './pack-sun.mjs';

// The app serves the engine under /saltkit/. Point these addresses at the copy next door.
const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/engine/' + name.split('/').at(-1), import.meta.url).href, shortCircuit: true };
  }
});
const { SUN_CONTRAST, SUN_COOL, SUN_EDGE, veilingGlare } = await import('../src/star-assets.js');
hooks.deregister();

const file = name => readFileSync(new URL('../assets/sun/' + name + '.webp', import.meta.url));
const grey = async name => {
  const { data, info } = await sharp(file(name)).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

test('The solar axis agrees with the worked example of Meeus, chapter 29', () => {
  const { B0, L0 } = solarCentre(Date.UTC(1992, 9, 13) - 69200);
  assert.ok(Math.abs(B0 * 180 / Math.PI - 5.99) < 0.02);
  assert.ok(Math.abs(L0 - 238.63) < 0.03);
  // The equator overtakes the Carrington grid and high latitudes fall behind.
  assert.ok(drift(0) > 0.5 && drift(60 * Math.PI / 180) < -1);
});

test('The map holds a quiet surface, real spots and no detail beyond the measured latitudes', async () => {
  const { data, width, height } = await grey('photosphere-4k');
  assert.deepEqual([width, height], [4096, 2048]);
  let sum = 0, darkest = 255, at = 0, dark = 0;
  for (let i = 0; i < data.length; i++) { sum += data[i]; if (data[i] < 0.6 / SUN_MAP_SCALE * 255) dark++; if (data[i] < darkest) { darkest = data[i]; at = i; } }
  assert.ok(Math.abs(sum / data.length / 255 * SUN_MAP_SCALE - 1) < 0.01);
  assert.ok(darkest / 255 * SUN_MAP_SCALE < 0.2, 'umbrae stay dark');
  assert.ok(dark / data.length > 1e-4 && dark / data.length < 5e-3);
  const latitude = 90 - (Math.floor(at / width) + 0.5) / height * 180;
  assert.ok(Math.abs(latitude) < 40, 'spots belong to the active belts');
  for (const row of [20, height - 20]) for (let x = 0; x < width; x += 16) assert.ok(Math.abs(data[row * width + x] - 255 / SUN_MAP_SCALE) < 3);
});

test('The close view lies in the right place on the global map', async () => {
  const globe = await grey('photosphere-4k'), close = await grey('ar13664-1k');
  assert.equal(close.width / close.height, SUN_CLOSE.span / SUN_CLOSE.height);
  const difference = shift => { let sum = 0, n = 0;
    for (let y = 90; y < close.height - 90; y += 3) for (let x = 90; x < close.width - 90; x += 3) {
      const longitude = SUN_CLOSE.west + (x + 0.5) / close.width * SUN_CLOSE.span + shift, latitude = SUN_CLOSE.north - (y + 0.5) / close.height * SUN_CLOSE.height;
      const c = Math.floor((longitude % 360) / 360 * globe.width), r = Math.floor((90 - latitude) / 180 * globe.height);
      sum += Math.abs(globe.data[r * globe.width + c] - close.data[y * close.width + x]); n++; }
    return sum / n; };
  const here = difference(0);
  assert.ok(here < 9 && here * 1.5 < difference(0.5) && here * 1.5 < difference(-0.5));
  const group = (SUN_GROUP.longitude - SUN_CLOSE.west) / SUN_CLOSE.span;
  assert.ok(group > 0.2 && group < 0.8);
});

test('The documented fingerprints match the maps', () => {
  const record = readFileSync(new URL('../STELLAR-SURFACES.md', import.meta.url), 'utf8');
  for (const name of ['photosphere-4k', 'faculae-2k', 'ar13664-1k']) assert.ok(record.includes(createHash('sha256').update(file(name)).digest('hex')), name);
});

test('A turn brings the largest group to the requested side', () => {
  for (const azimuth of [-2, 0, 1.3]) {
    const longitude = SUN_GROUP.longitude * Math.PI / 180;
    const spot = new Vector3(Math.sin(longitude), 0, Math.cos(longitude)).applyAxisAngle(new Vector3(0, 1, 0), sunTurnTowards(azimuth));
    assert.ok(spot.distanceTo(new Vector3(Math.sin(azimuth), 0, Math.cos(azimuth))) < 1e-9);
  }
  assert.match(SUN_GLSL, /atan\(n\.x, n\.z\)/);
});

test('A failed request keeps the quiet Sun, can be repeated and then loads each map once', async t => {
  const quiet = sunMaps.uSunMap.value, asked = [];
  assert.ok(Math.abs(quiet.image.data[0] / 255 * SUN_MAP_SCALE - 1) < 0.01);
  assert.equal(await ensureSunMaps(), false);
  assert.equal(sunMapState(), 'loading');
  t.mock.method(console, 'warn', () => {});
  // One failure is followed by a second attempt after a short pause.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const secondAttempt = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
    t.mock.timers.tick(2500);
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  let tries = 0;
  setSunMapLoader(async () => { tries++; throw Error('offline'); }, { root: 'x/' });
  // Every picture of the Sun asks. Without a network that must not become a flood of requests.
  const flood = Array.from({ length: 100 }, () => ensureSunMaps());
  await secondAttempt();
  assert.deepEqual(new Set(await Promise.all(flood)), new Set([false]));
  assert.equal(tries, 6);
  assert.equal(sunMaps.uSunMap.value, quiet);
  assert.equal(sunMaps.uSunMaps.value, 0);
  // The panels name the state of the maps, also when a request hangs and answers late.
  assert.equal(sunMapState(), 'failed');
  let now = 0, open = [];
  const failAll = text => { for (const fail of open.splice(0)) fail(Error(text)); };
  t.mock.method(performance, 'now', () => now);
  setSunMapLoader(() => new Promise((_, no) => open.push(no)), { root: 'x/' });
  const hanging = ensureSunMaps();
  assert.equal(sunMapState(), 'loading');
  now = 20000;
  assert.equal(sunMapState(), 'stalled');
  failAll('late');
  await secondAttempt();
  assert.equal(sunMapState(), 'stalled');
  failAll('late again');
  assert.equal(await hanging, false);
  assert.equal(sunMapState(), 'failed');
  setSunMapLoader(async (path, srgb, width, options) => { asked.push([path, srgb, width, options.redOnly]); return { path }; }, { root: 'x/', lean: true });
  const [a, b] = await Promise.all([ensureSunMaps(), ensureSunMaps()]);
  assert.ok(a && b);
  assert.deepEqual(asked, [['x/photosphere-4k.webp', false, 2048, true], ['x/faculae-2k.webp', false, 1024, true], ['x/ar13664-1k.webp', false, 1024, true]]);
  assert.equal(sunMaps.uSunMaps.value, 1);
  assert.equal(sunMapState(), 'ready');
  assert.equal(sunMaps.uSunClose.value.path, 'x/ar13664-1k.webp');
  // A new engine starts with the quiet Sun. The maps of the last one went with its image bank.
  const late = [];
  setSunMapLoader(path => new Promise((done, fail) => late.push({ path, done, fail })), { root: 'y/' });
  assert.equal(sunMaps.uSunMaps.value, 0);
  assert.equal(sunMaps.uSunMap.value, quiet);
  assert.equal(sunMaps.uSunFaculae.value.image.data[0], 0);
  const first = ensureSunMaps();
  // An answer to an earlier engine changes nothing and does not hold up the request of the current one.
  setSunMapLoader(async path => ({ path }), { root: 'z/' });
  for (const one of late) one.done({ path: one.path });
  assert.deepEqual([await first, sunMaps.uSunMaps.value, sunMaps.uSunMap.value === quiet], [false, 0, true]);
  assert.equal(await ensureSunMaps(), true);
  assert.equal(sunMaps.uSunMap.value.path, 'z/photosphere-4k.webp');
  // The same goes for a failure that comes late.
  setSunMapLoader(path => new Promise((done, fail) => late.push({ path, done, fail })), { root: 'y/' });
  const second = ensureSunMaps();
  setSunMapLoader(async path => ({ path }), { root: 'z/' });
  const third = ensureSunMaps();
  for (const one of late) one.fail(Error('offline'));
  assert.deepEqual([await second, await third, sunMaps.uSunMaps.value], [false, true, 1]);
});

test('The glare is continuous across the limb and falls with the square of the angle', () => {
  assert.ok(Math.abs(veilingGlare(0.9999) - veilingGlare(1.0001)) < 0.01);
  for (let x = 0.02; x < 9; x += 0.02) assert.ok(veilingGlare(x) < veilingGlare(x - 0.02), 'falls at ' + x);
  assert.ok(Math.abs(veilingGlare(40) * 1600 - 1) < 0.02, 'far away the disc acts like a point');
  // Compare the closed form with a direct sum over the disc.
  for (const x of [0, 0.6, 1.3, 3]) {
    let sum = 0;
    for (let i = 0; i < 400; i++) for (let j = 0; j < 400; j++) {
      const u = (i + 0.5) / 200 - 1, v = (j + 0.5) / 200 - 1;
      if (u * u + v * v < 1) sum += 1 / ((u - x) ** 2 + v * v + 0.0144);
    }
    assert.ok(Math.abs(sum / 40000 / Math.PI / veilingGlare(x) - 1) < 0.02, 'sum at ' + x);
  }
});

test('The raised contrast keeps the measured order and is documented', () => {
  assert.deepEqual(SUN_CONTRAST, [1.5, 2.1, 2.9]);
  const record = readFileSync(new URL('../STELLAR-SURFACES.md', import.meta.url), 'utf8');
  assert.ok(record.includes('multiplied by 1.5 in red, 2.1 in green and 2.9 in blue'));
  for (const law of [SUN_COOL, SUN_EDGE]) for (let i = 1; i < 3; i++) {
    assert.ok(law[i] > law[i - 1], 'blue light reacts most');
    assert.ok(law[i] * SUN_CONTRAST[i] > law[i - 1] * SUN_CONTRAST[i - 1]);
  }
});
