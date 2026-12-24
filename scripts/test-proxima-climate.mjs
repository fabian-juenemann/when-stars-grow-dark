// Run node --test scripts/test-proxima-climate.mjs offline. No GPU is required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import {
  CLIMATE, PROXIMA_VIEWS, PROXIMA_FRAGMENT, ROCK_ALBEDO, ASKEW, decodeClimate, cloudOpacity, cloudAt, waterAt, sampleMap, toMap, fromMap, cubeDirection,
  bakeClimate, bakeNoise, makeProximaB, proximaClimate, setProximaClimateLoader, ensureProximaClimate, proximaClimateState,
  setProximaView, getProximaView, setProximaClouds, stepProximaClimate
} from '../src/proxima-climate.js';
import { IMAGE_LIMIT, alphaEvidence } from '../src/evidence-class.js';
import { PROXIMA_TEXT, PROXIMA_VIEW_LABEL, PROXIMA_CLOUDS_LABEL, PROXIMA_STATE_TEXT } from '../src/proxima-texts.js';

const file = await readFile(new URL('../assets/' + CLIMATE.asset, import.meta.url));
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const climate = decodeClimate(bytes);
const { width, height } = CLIMATE;
const drain = work => { let step = work.next(); while (!step.done) step = work.next(); return step.value; };
const close = (a, b, tolerance, text = '') => assert.ok(Math.abs(a - b) <= tolerance, `${text} ${a} differs from ${b}`);

// Area of a cell on the sphere. The first and the last row are half as high.
const area = row => {
  const edge = d => Math.sin(Math.max(-90, Math.min(90, d)) * Math.PI / 180);
  return edge(-88 + 4 * row) - edge(-92 + 4 * row);
};
function mean(value, weight = () => 1) {
  let sum = 0, all = 0;
  for (let i = 0; i < width * height; i++) {
    const row = Math.floor(i / width), longitude = 2.5 + 5 * (i % width), w = area(row) * weight(longitude > 180 ? longitude - 360 : longitude, 4 * row - 90);
    sum += w * value(i);
    all += w;
  }
  return sum / all;
}

test('The packed maps are the credited ones and a broken file is refused', () => {
  assert.equal(file.length, 33120);
  assert.equal(createHash('sha256').update(file).digest('hex'), 'b9e666094bed95a57c15e314e1d6238374b06d81e35dd81ab574fa91dc5becba');
  assert.throws(() => decodeClimate(bytes.slice(1)), /not complete/);
  assert.throws(() => decodeClimate(null), /not complete/);
});

test('The open sea covers the published 42 and 100 per cent of the planet', () => {
  close(mean(i => climate.control.open[i]), 0.42, 0.005);
  close(mean(i => climate.co2.open[i]), 1, 0.001);
  close(mean(i => climate.control.cover[i]), 0.968, 0.003);
  close(mean(i => climate.co2.cover[i]), 0.858, 0.003);
});

test('No cell of land remains at the south pole and each pole has one value', () => {
  for (const view of Object.values(climate)) for (const map of Object.values(view)) for (const row of [0, height - 1]) {
    const line = map.slice(row * width, (row + 1) * width);
    assert.ok(line.every(v => v === line[0]));
  }
  assert.equal(climate.co2.open[0], 1);
});

test('The maps keep the published value in the middle of a cell and run smoothly over the seam and the poles', () => {
  for (const [view, maps] of Object.entries(climate)) for (const [name, map] of Object.entries(maps)) {
    for (const [column, row] of [[0, 23], [71, 30], [35, 12], [18, 5]]) {
      close(sampleMap(map, 2.5 + 5 * column, 4 * row - 90), map[column + row * width], 1e-6, view + ' ' + name);
    }
    for (let latitude = -88; latitude <= 88; latitude += 8) {
      close(sampleMap(map, -0.001, latitude), sampleMap(map, 0.001, latitude), 1e-3, name);
      close(sampleMap(map, 179.999, latitude), sampleMap(map, -179.999, latitude), 1e-3, name);
    }
    for (const pole of [-90, 90]) for (let longitude = 0; longitude < 360; longitude += 30) {
      close(sampleMap(map, longitude, pole), sampleMap(map, 0, pole), 1e-6, name);
      close(sampleMap(map, longitude, pole * 0.9999), sampleMap(map, longitude + 180, pole * 0.9999), 2e-3, name);
    }
  }
});

test('The cube maps join at every edge', () => {
  const size = 24, { ground, cloud } = drain(bakeClimate(climate.control, 'control', size));
  const texels = [];
  for (let face = 0; face < 6; face++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const [x, y, z] = cubeDirection(face, (2 * i + 1) / size - 1, (2 * j + 1) / size - 1), n = Math.hypot(x, y, z);
    texels.push({ face, at: (j * size + i) * 4, x: x / n, y: y / n, z: z / n, edge: i === 0 || j === 0 || i === size - 1 || j === size - 1 });
  }
  let across = 0, inside = 0, pairs = 0;
  const step = (a, b) => Math.abs(ground[a.face][a.at] - ground[b.face][b.at]) + Math.abs(cloud[a.face][a.at + 1] - cloud[b.face][b.at + 1]);
  for (const a of texels.filter(t => t.edge)) {
    let other = null, same = null, far = 9, near = 9;
    for (const b of texels) {
      if (a === b) continue;
      const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
      if (b.face !== a.face && d < far) { far = d; other = b; }
      if (b.face === a.face && d < near) { near = d; same = b; }
    }
    across += step(a, other);
    inside += step(a, same);
    pairs++;
  }
  assert.ok(across / pairs < 1.5 * inside / pairs + 1, `${across / pairs} against ${inside / pairs}`);
});

test('The star stands over the middle of the open sea and over the thickest clouds', () => {
  assert.deepEqual(toMap(-1, 0, 0).map(Math.abs), [0, 0]);
  for (const [longitude, latitude] of [[0, 0], [90, 0], [-90, 10], [140, -60], [-20, 85]]) {
    const back = toMap(...fromMap(longitude, latitude));
    close(back[0], longitude, 1e-9);
    close(back[1], latitude, 1e-9);
  }
  // stage-alpha-cen.js moves the planet by the phase and turns it by the opposite angle. The star is the origin.
  const planet = new T.Object3D(), east = new T.Vector3(), before = new T.Vector3();
  for (const phase of [0, 1.1, 2.9, 5]) {
    planet.position.set(Math.cos(phase), 0, Math.sin(phase)).multiplyScalar(1.36);
    planet.rotation.y = -phase;
    planet.updateMatrixWorld();
    const star = planet.worldToLocal(new T.Vector3()).normalize();
    const [longitude, latitude] = toMap(star.x, star.y, star.z);
    close(longitude, 0, 1e-6);
    close(latitude, 0, 1e-6);
    // The planet turns in the direction of its orbit, so its evening side lies to the east and trails behind.
    east.set(...fromMap(90, 0)).applyQuaternion(planet.quaternion);
    before.set(Math.sin(phase), 0, -Math.cos(phase));
    close(east.dot(before), 1, 1e-6);
  }
  assert.equal(sampleMap(climate.control.open, 0, 0), 1);
  assert.ok(sampleMap(climate.control.open, 180, 40) < 0.05);
  // Mean direction of the open water and of the cloud water: both lie within 25 degrees of the star.
  for (const [view, name] of [['control', 'open'], ['co2', 'water']]) {
    const map = climate[view][name], sum = [0, 0, 0];
    for (let i = 0; i < width * height; i++) {
      const row = Math.floor(i / width);
      fromMap(2.5 + 5 * (i % width), 4 * row - 90).forEach((v, k) => { sum[k] += v * map[i] * area(row); });
    }
    const [longitude, latitude] = toMap(...sum);
    assert.ok(Math.abs(longitude) < 25 && Math.abs(latitude) < 5, `${view} ${name} ${longitude} ${latitude}`);
  }
});

test('Cloud and ground return the light that the model publishes', () => {
  // Visual albedo of the model in boxes of 30 x 30 degrees, latitude from +45 to -45, longitude from -75 to +75 degrees,
  // weighted with area and starlight. Read from vis_alb, incsw_toa and axyp of the credited files.
  const published = {
    control: [[50.6, 36.0, 27.6, 32.1, 40.3, 58.8], [44.8, 17.8, 20.2, 30.9, 27.9, 32.7], [43.8, 19.4, 23.4, 31.9, 28.2, 33.3], [50.8, 34.7, 26.4, 31.3, 40.3, 58.4]],
    co2: [[62.8, 70.6, 69.6, 57.3, 40.5, 44.2], [40.5, 41.9, 46.9, 47.7, 44.5, 39.8], [40.8, 42.9, 47.2, 48.2, 45.4, 39.6], [61.1, 69.6, 70.4, 58.5, 43.1, 45.2]]
  };
  for (const [view, boxes] of Object.entries(published)) {
    const { open, ice, cover, water } = climate[view];
    let error = 0, all = 0;
    boxes.forEach((row, j) => row.forEach((albedo, i) => {
      const inBox = (lon, lat) => Math.abs(lon - (30 * i - 75)) < 15 && Math.abs(lat - (45 - 30 * j)) <= 15
        ? Math.max(0, Math.cos(lon * Math.PI / 180) * Math.cos(lat * Math.PI / 180)) * (Math.abs(lat - (45 - 30 * j)) === 15 ? 0.5 : 1) : 0;
      const drawn = 100 * mean(k => {
        const cloud = cover[k] * cloudOpacity(view, water[k]), ground = open[k] * CLIMATE.sea + (1 - open[k]) * ice[k];
        return ground * (1 - cloud) + CLIMATE.views[view].top * cloud;
      }, inBox), light = Math.cos((30 * i - 75) * Math.PI / 180);
      error += light * (drawn - albedo) ** 2;
      all += light;
    }));
    // The fit in every cell misses by 5.1 and 9.4 points. Averages over boxes have to do at least as well.
    const limit = { control: 5.1, co2: 9.4 }[view], miss = Math.sqrt(error / all);
    assert.ok(miss < limit, `${view} misses the published albedo by ${miss.toFixed(2)} points`);
  }
});

test('The soft detail keeps the published cloud and the clear share of a cell', () => {
  for (const cover of [0.45, 0.8, 0.97, 1]) for (const inside of [0.08, 0.3, 0.6, 0.9]) {
    let sum = 0, clear = 0;
    for (let i = 0; i < 4000; i++) {
      const v = cloudAt((i + 0.5) / 4000, cover, inside);
      assert.ok(v >= 0 && v <= 1.0001);
      sum += v / 4000;
      clear += v === 0 ? 1 / 4000 : 0;
    }
    close(sum, cover * inside, 0.004, `${cover} ${inside}`);
    close(clear, 1 - cover, 0.001);
  }
  for (const open of [0.02, 0.1, 0.42, 0.7, 0.97, 1, 0]) for (const soft of [0.07, 0.4, 0.97]) {
    let sum = 0;
    for (let i = 0; i < 4000; i++) sum += waterAt((i + 0.5) / 4000, open, soft) / 4000;
    close(sum, open, 0.002, `${open} ${soft}`);
  }
  // The rank of the noise is even: each tenth holds about a tenth of the sphere.
  const { data, size, slope } = drain(bakeNoise()), share = new Array(10).fill(0);
  assert.equal(data.length, size ** 3 * 4);
  assert.ok(slope > 8 && slope < 14, String(slope));
  for (let i = 0; i < data.length; i += 4) share[Math.min(9, Math.floor(10 / (1 + Math.exp(-1.702 * (data[i] / 127.5 - 1) * 3.2))))] += 40 / data.length;
  for (const v of share) close(v, 1, 0.15);
  // The finer layer of a close-up joins the same noise read at another place. The open share of the ice stays.
  const parts = ['part', 'ragged'].map(name => +PROXIMA_FRAGMENT.match(new RegExp(name + ' = ([\\d.]+) \\* near'))[1]), count = size ** 3;
  for (const w of parts) for (const open of [0.2, 0.5, 0.85]) {
    let sum = 0;
    for (let i = 0; i < count; i += 3) {
      const other = i * 7919 % count, x = ((data[i * 4] / 127.5 - 1) + w * (data[other * 4] / 127.5 - 1)) * 3.2 / Math.hypot(1, w);
      sum += waterAt(1 / (1 + Math.exp(-1.702 * x)), open, 0.12);
    }
    close(sum / Math.ceil(count / 3), open, 0.02, `${w} ${open}`);
  }
});

test('A clear place under a full cover stays clear and is a number on every graphics chip', () => {
  assert.equal(cloudAt(0, 1, 1), 0);
  for (const rank of [0, 1e-7, 0.5, 1]) for (const inside of [0, 0.5, 1]) assert.ok(Number.isFinite(cloudAt(rank, 1, inside)));
  // The language of the shader leaves pow(0, 0) open.
  const body = PROXIMA_FRAGMENT.slice(PROXIMA_FRAGMENT.indexOf('float cloudAt('));
  assert.match(body.slice(0, body.indexOf('}')), /> 0\.0? \? pow\(/);
});

test('The noise repeats without a step and its slopes match its values', () => {
  const { data, size, slope } = drain(bakeNoise()), at = (x, y, z, k) => data[(((x + size) % size) + ((y + size) % size) * size + ((z + size) % size) * size * size) * 4 + k] / 127.5 - 1;
  let edge = 0, inner = 0, wrong = 0, sum = 0;
  for (let a = 0; a < size; a += 3) for (let b = 0; b < size; b += 3) {
    edge += Math.abs(at(-1, a, b, 0) - at(0, a, b, 0)) + Math.abs(at(a, b, -1, 0) - at(a, b, 0, 0));
    inner += Math.abs(at(30, a, b, 0) - at(31, a, b, 0)) + Math.abs(at(a, b, 30, 0) - at(a, b, 31, 0));
    for (const [k, d] of [[1, [1, 0, 0]], [2, [0, 1, 0]], [3, [0, 0, 1]]]) {
      const rise = (at(a + d[0], b + d[1], 20 + d[2], 0) - at(a - d[0], b - d[1], 20 - d[2], 0)) * 3.2 * size / 2, given = at(a, b, 20, k) * 4.2 * slope;
      wrong += (rise - given) ** 2;
      sum += given ** 2;
    }
  }
  assert.ok(edge < 1.4 * inner);
  assert.ok(wrong < 0.05 * sum, String(wrong / sum));
});

test('Bending the edges moves nothing by a whole cell and keeps the open sea', () => {
  const { data, size } = drain(bakeNoise()), n = size / 4, low = new Float32Array(n ** 3 * 3);
  const [, wave] = PROXIMA_FRAGMENT.match(/noise\(grain, ([\d.]+), foot \+ 0\.12\)/), [, strength] = PROXIMA_FRAGMENT.match(/uGround, p \+ ([\d.]+) \* shift/);
  for (let i = 0; i < size ** 3; i++) {
    const cell = (i % size >> 2) + (Math.floor(i / size) % size >> 2) * n + (Math.floor(i / size / size) >> 2) * n * n;
    for (let k = 0; k < 3; k++) low[cell * 3 + k] += (data[i * 4 + 1 + k] / 127.5 - 1) * 4.2 / 64;
  }
  const slope = p => {
    const at = p.toArray().map(v => (((v / wave) % 1) + 1) % 1 * n - 0.5), from = at.map(Math.floor), out = new T.Vector3();
    for (let c = 0; c < 8; c++) {
      const step = [c & 1, c >> 1 & 1, c >> 2], w = step.reduce((m, h, i) => m * (h ? at[i] - from[i] : 1 - at[i] + from[i]), 1);
      const [x, y, z] = step.map((h, i) => (from[i] + h + n) % n), cell = (x + y * n + z * n * n) * 3;
      out.add(new T.Vector3(low[cell], low[cell + 1], low[cell + 2]).multiplyScalar(w));
    }
    return out;
  };
  const askew = new T.Matrix3().fromArray(ASKEW), back = askew.clone().transpose(), p = new T.Vector3();
  let before = 0, after = 0, all = 0, most = 0;
  for (let latitude = -88; latitude <= 88; latitude += 4) for (let longitude = -178; longitude < 180; longitude += 4) {
    p.set(...fromMap(longitude, latitude));
    const grain = p.clone().applyMatrix3(askew), move = grain.clone().cross(slope(grain)).applyMatrix3(back).multiplyScalar(+strength);
    const w = Math.cos(latitude * Math.PI / 180), moved = toMap(...p.clone().add(move).toArray());
    before += w * sampleMap(climate.control.open, longitude, latitude);
    after += w * sampleMap(climate.control.open, ...moved);
    all += w;
    most = Math.max(most, move.length() * 180 / Math.PI);
  }
  assert.ok(most > 1 && most < 4, `${most} degrees`);
  close(after / all, before / all, 0.003);
});

test('Each slope belongs to the direction in which its noise was read', () => {
  // Reading at p.yzx turns the slope back with .wyz, reading at p.zxy with .zwy. The other way round draws streaks.
  const back = { wide: 'yzw', cells: 'yzw', near: 'zwy', dust: 'wyz', wisps: 'wyz', tufts: 'zwy' }, turned = { yzx: 'wyz', zxy: 'zwy' };
  for (const [name, swizzle] of Object.entries(back)) {
    const read = PROXIMA_FRAGMENT.match(new RegExp(`\\b${name} = noise\\(\\w+(?:\\.(\\w+))?`));
    assert.equal(turned[read[1]] ?? 'yzw', swizzle, name);
    assert.match(PROXIMA_FRAGMENT.match(/rise = [^;]+;/g).join(), new RegExp(`${name}\\.${swizzle}\\b`));
  }
});

test('One pixel reads at most six textures, eight in a close-up, and knows no land', () => {
  const body = PROXIMA_FRAGMENT.slice(PROXIMA_FRAGMENT.indexOf('void main'));
  const [rock, air] = body.slice(body.indexOf('uRock > 0.5')).split('} else if');
  const reads = part => part.match(/\bnoise\(|\btexture\w*\(/g).length;
  const usual = air.replace(/if \(near > 0\.0\) \{[^}]+\}/g, '');
  assert.ok(reads(rock) <= 6 && reads(usual) <= 6 && reads(air) <= 8, `${reads(rock)}, ${reads(usual)} and ${reads(air)}`);
  // With the clouds switched off their map, their noise and their shadow cost nothing.
  const clear = air.replace(/\n {4}if \(uClouds > 0\.0\) \{[^]*?\n {4}\}/, '');
  assert.ok(reads(clear) === 4, String(reads(clear)));
  assert.doesNotMatch(clear.replace(/uClouds > 0/g, ''), /uCloudMap|uClouds|cloudAt/);
  assert.doesNotMatch(PROXIMA_FRAGMENT, /texture2D|\bland\b|continent|coast/i);
});

test('The material carries the light uniforms of the stage', () => {
  const kept = [], { mesh, mat } = makeProximaB({ geo: new T.SphereGeometry(1, 8, 6), radius: 0.078, track: x => { kept.push(x); return x; } });
  for (const name of ['uSunDir', 'uSecondDir', 'uThirdDir', 'uSunTint', 'uSecondTint', 'uThirdTint', 'uIrradiance', 'uSinRadius']) assert.ok(mat.uniforms[name].value.isVector3, name);
  for (const name of ['uExposure', 'uTime']) assert.equal(typeof mat.uniforms[name].value, 'number');
  assert.equal(mesh.scale.x, 0.078);
  assert.deepEqual(kept, [mat]);
  assert.equal(mat.uniforms.uReveal, proximaClimate.uReveal);
});

test('Views and clouds fade, a missing file leaves a plain sphere and is asked for again', async t => {
  t.mock.method(console, 'warn', () => {});
  let asked = 0, told = 0, frames = 0, less = false, fail = true;
  const reveal = proximaClimate.uReveal, clouds = proximaClimate.uClouds;
  setProximaClimateLoader(null);
  assert.equal(proximaClimateState(), 'failed');
  assert.equal(await ensureProximaClimate(), false);

  setProximaClimateLoader(async path => { asked++; assert.equal(path, CLIMATE.asset); if (fail) throw Error('offline'); return bytes; }, { lean: true, changed: () => told++, frame: () => frames++, still: () => less });
  assert.equal(proximaClimateState(), 'loading');
  const first = ensureProximaClimate(), second = ensureProximaClimate();
  stepProximaClimate(5);
  assert.equal(reveal.value, 0);
  assert.deepEqual([await first, await second, asked], [false, false, 1]);
  assert.equal(proximaClimateState(), 'failed');
  assert.equal(told, 1);
  // Bare rock needs no file.
  setProximaView('rock');
  assert.deepEqual([proximaClimateState(), proximaClimateState('control')], ['ready', 'failed']);
  stepProximaClimate(0, true);
  assert.deepEqual([reveal.value, proximaClimate.uRock.value], [1, 1]);
  setProximaView('control');
  stepProximaClimate(0, true);
  assert.deepEqual([reveal.value, proximaClimate.uRock.value], [0, 0]);

  fail = false;
  assert.equal(await ensureProximaClimate(), true);
  assert.equal(asked, 2);
  assert.equal(await ensureProximaClimate(), true);
  assert.equal(asked, 2);
  assert.equal(proximaClimateState(), 'ready');
  while (stepProximaClimate(0.05));
  assert.equal(reveal.value, 1);
  const map = proximaClimate.uGround.value;

  setProximaView('co2');
  assert.equal(getProximaView(), 'co2');
  assert.equal(stepProximaClimate(0.1), true);
  assert.ok(reveal.value < 1 && proximaClimate.uGround.value === map);
  while (stepProximaClimate(0.05));
  assert.ok(proximaClimate.uGround.value !== map && reveal.value === 1);
  close(proximaClimate.uCloudTop.value, 0.7, 0);
  setProximaView('nothing');
  assert.equal(getProximaView(), 'co2');

  setProximaClouds(false);
  stepProximaClimate(0.2);
  assert.ok(clouds.value > 0 && clouds.value < 1);
  assert.ok(frames > 0);
  // With reduced motion every fade ends at once and no further picture is asked for.
  frames = 0;
  less = true;
  assert.equal(stepProximaClimate(0), false);
  assert.deepEqual([clouds.value, frames], [0, 0]);
  setProximaClimateLoader(null);
  assert.deepEqual([clouds.value, reveal.value, getProximaView()], [1, 0, 'control']);
});

test('A loader that fails at once is reported like any other and asked again', async t => {
  t.mock.method(console, 'warn', () => {});
  let asked = 0;
  setProximaClimateLoader(() => { asked++; throw Error('at once'); }, { lean: true });
  assert.equal(await ensureProximaClimate(), false);
  assert.equal(proximaClimateState(), 'failed');
  assert.equal(await ensureProximaClimate(), false);
  assert.equal(asked, 2);
  setProximaClimateLoader(null);
});

test('A silent server never holds the maps for good: the card says so and the next visit asks anew', async t => {
  t.mock.method(console, 'warn', () => {});
  let clock = 1000, told = 0;
  t.mock.method(performance, 'now', () => clock);
  const signals = [], answers = [];
  setProximaClimateLoader((path, signal) => new Promise((resolve, reject) => {
    signals.push(signal);
    answers.push(resolve);
    signal.addEventListener('abort', () => reject(signal.reason));
  }), { lean: true, changed: () => told++ });
  const first = ensureProximaClimate();
  clock += IMAGE_LIMIT - 1;
  assert.equal(proximaClimateState(), 'loading');
  clock += 1;
  assert.equal(proximaClimateState(), 'stalled');
  assert.equal(told, 0);
  // Meanwhile the noise is done, so the bare rock is there without the file.
  setProximaView('rock');
  while (proximaClimateState() !== 'ready') { clock += 1; await new Promise(resolve => setTimeout(resolve, 0)); }
  setProximaView('control');
  assert.equal(proximaClimateState(), 'stalled');

  const again = ensureProximaClimate();
  assert.equal(proximaClimateState(), 'loading');
  assert.deepEqual(signals.map(signal => signal.aborted), [true, false]);
  answers[0](bytes); // The old answer comes too late and changes nothing.
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(proximaClimateState(), 'loading');
  const before = told;
  answers[1](bytes);
  assert.deepEqual([await first, await again], [true, true]);
  assert.equal(proximaClimateState(), 'ready');
  assert.equal(told, before + 1);
  // Another engine takes over. Its planet starts plain and the late work of the old one goes nowhere.
  let late;
  setProximaClimateLoader((path, signal) => new Promise(resolve => { late = resolve; signals.push(signal); }), { lean: true });
  const old = ensureProximaClimate();
  setProximaClimateLoader(async () => bytes, { lean: true });
  assert.equal(signals.at(-1).aborted, true);
  late(bytes);
  assert.equal(await old, false);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(proximaClimate.uNoise.value.image.width, 1);
  assert.equal(proximaClimateState(), 'loading');
  setProximaClimateLoader(null);
});

test('The card hears about a long silence even while no picture is drawn', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let clock = 1000, told = [];
  t.mock.method(performance, 'now', () => clock);
  setProximaClimateLoader(() => new Promise(() => {}), { lean: true, changed: () => told.push(proximaClimateState()) });
  void ensureProximaClimate();
  clock += IMAGE_LIMIT + 50;
  t.mock.timers.tick(IMAGE_LIMIT + 50);
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.deepEqual(told, ['stalled']);
  setProximaClimateLoader(null);
});

test('The words are short, plain and say that nobody has seen the planet', () => {
  assert.deepEqual(Object.keys(PROXIMA_TEXT), PROXIMA_VIEWS);
  const sentences = text => text.split(/(?<=[.!?])\s+/).length;
  const plain = text => assert.doesNotMatch(text, /[<>:;\u2010-\u2015\u2212]| - |\b(?:undefined|null|NaN|Infinity|I|me|my|we|us|our|ours|eyeball|JWST|Webb)\b/i, text);
  for (const [view, text] of Object.entries(PROXIMA_TEXT)) {
    const { intro, sections, sources, tagline, note, highlight, label, stats } = text;
    assert.ok(intro.length <= 160 && sentences(intro) <= 2, `${view} ${intro.length}`);
    assert.ok(sections.length >= 2 && sections.length <= 5);
    assert.equal(new Set(sections.map(s => s[0])).size, sections.length);
    for (const [heading, words] of sections) assert.ok(heading && words.length <= 220, `${heading} ${words.length}`);
    for (const words of [tagline, note, highlight]) assert.ok(words.length <= 160 && sentences(words) <= 2, `${view} ${words.length}`);
    [intro, tagline, note, highlight, label, ...sections.flat(), ...sources.map(s => s[0]), ...stats.map(s => s[0])].forEach(plain);
    const evidence = alphaEvidence('pb', 'true', { view, image: 'ready' });
    assert.equal(evidence.kind, 'hypothesis');
    assert.match(evidence.text, view === 'rock' ? /calculated for a planet without air/ : /follow a published climate simulation/);
    for (const words of [intro, tagline]) assert.match(words, /Nobody has seen/);
    assert.match(tagline, /no map exists/);
    for (const [, url] of sources) assert.equal(new URL(url).protocol, 'https:');
    assert.equal(stats.length, 3);
  }
  [PROXIMA_VIEW_LABEL, PROXIMA_CLOUDS_LABEL, ...Object.values(PROXIMA_STATE_TEXT)].forEach(plain);
  // Numbers in the words.
  assert.match(PROXIMA_TEXT.control.note, new RegExp(`${Math.round(100 * mean(i => climate.control.open[i]))} per cent`));
  close((1 - ROCK_ALBEDO) ** 0.25 * (0.641 * 1361 / 5.670374e-8) ** 0.25 - 273.15, 70, 0.5);
  close(5 * Math.PI / 180 * 7127, 620, 5);
});
