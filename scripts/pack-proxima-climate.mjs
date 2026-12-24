#!/usr/bin/env node
// Pack two published climate simulations of Proxima b: node scripts/pack-proxima-climate.mjs INPUT_DIRECTORY [--check]
// Input: two files of the NASA GISS ROCKE-3D page, listed below. Output: assets/proxima/climate.bin with five maps of
// 72 x 46 bytes for each view. Order, ranges and limits: src/proxima-climate.js.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readNetcdf } from './netcdf.mjs';
import { CLIMATE, encodeClimate } from '../src/proxima-climate.js';

const [input, flag] = process.argv.slice(2);
if (!input || flag && flag !== '--check') throw Error('Run node scripts/pack-proxima-climate.mjs INPUT_DIRECTORY [--check]');
const output = new URL('../assets/' + CLIMATE.asset, import.meta.url);
const { width, height } = CLIMATE;

// Every map keeps the grid of the model: 72 longitudes from 177.5 degrees west, 46 latitudes from the south pole.
// The first row is a single cell of land, which the model needs at the south pole. It takes the mean of the row
// next to it, so no land remains. The last row is one cell of sea or ice at the north pole.
function map(file, name) {
  const v = file.vars[name];
  if (v?.shape.length !== 2 || v.shape[0] !== height || v.shape[1] !== width) throw Error('Unexpected grid of ' + name);
  const values = file.read(name);
  let sum = 0, n = 0;
  for (let i = width; i < 2 * width; i++) if (!Number.isNaN(values[i])) { sum += values[i]; n++; }
  values.fill(n ? sum / n : NaN, 0, width);
  return values;
}

// The model gives the brightness of the ground in daylight only and mixes ice and sea within a cell. Where the ice comes
// and goes, light and ice do not share one mean. So take the sea out of cells with at least three quarters of ice and let
// these spread into the others.
function iceBrightness(ground, open) {
  const ice = ground.map((g, i) => open[i] > 25 || Number.isNaN(g) ? NaN : (g / 100 - CLIMATE.sea * open[i] / 100) / (1 - open[i] / 100));
  if (ice.every(Number.isNaN)) return ice.fill(0);
  while (ice.some(Number.isNaN)) {
    const before = ice.slice();
    for (let i = 0; i < ice.length; i++) {
      if (!Number.isNaN(before[i])) continue;
      const x = i % width, y = Math.floor(i / width);
      let sum = 0, n = 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const v = before[(x + dx + width) % width + Math.max(0, Math.min(height - 1, y + dy)) * width];
        if (!Number.isNaN(v)) { sum += v; n++; }
      }
      if (n) ice[i] = sum / n;
    }
  }
  return ice;
}

const parts = [];
for (const [view, { file: name, raw }] of Object.entries(CLIMATE.views)) {
  const bytes = await readFile(join(input, name));
  if (createHash('sha256').update(bytes).digest('hex') !== raw) throw Error(name + ' is not the credited file');
  const file = readNetcdf(bytes), open = map(file, 'opwatfr');
  // The star stands above 180 degrees in the files. Without that, the picture would face the wrong way.
  const light = file.read('incsw_toa'), brightest = light.indexOf(Math.max(...light.filter(v => !Number.isNaN(v)))) % width;
  if (brightest !== 0 && brightest !== width - 1) throw Error('The star does not stand above 180 degrees in ' + name);
  parts.push(encodeClimate({
    open: open.map(v => v / 100),
    ice: iceBrightness(map(file, 'grnd_alb_vis'), open),
    cover: map(file, 'pcldt').map(v => v / 100),
    water: map(file, 'cldw'),
    high: map(file, 'pcldh').map(v => v / 100)
  }, view));
}
const packed = Buffer.concat(parts);
const hash = createHash('sha256').update(packed).digest('hex');
if (flag) {
  if (!packed.equals(await readFile(output))) throw Error('The climate maps differ from their sources');
  console.log('Verified', CLIMATE.asset, hash);
} else {
  await writeFile(output, packed);
  console.log('Wrote', CLIMATE.asset, packed.length, 'bytes', hash);
}
