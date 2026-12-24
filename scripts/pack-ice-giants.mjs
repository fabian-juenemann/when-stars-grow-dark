#!/usr/bin/env node
// Build the maps of Uranus and Neptune from Hubble OPAL measurements.
//   node scripts/pack-ice-giants.mjs uranus --opal=DIR --colour=DIR [--check]
// --opal holds the published FITS maps, --colour the albedo spectrum and the
// CIE tables. The source files stay outside the repository. Their hashes are
// checked below. Add --check to verify the bundled map without writing.
// Needs the package sharp, version 0.34.5 with libvips 8.17.3 and libwebp
// 1.6.0. The project does not install it on its own. No network.
// The method, its sources and its limits are set out in PLANET-IMAGERY.md.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Sharp is a tool for this script and no dependency of the app.
const sharp = await import('sharp').then(m => m.default, error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  console.error('This script needs the package sharp, version 0.34.5, and could not find it. Nothing was written.');
  process.exit(1);
});

const WIDTH = 1024, HEIGHT = 512, RAD = Math.PI / 180;
const args = process.argv.slice(2);
const option = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const check = args.includes('--check');

// I/F factors from the OPAL readme of each year. The maps have north up and
// longitude increasing towards IAU east. Radii in km come from the readmes.
const planets = {
  uranus: {
    file: 'uranus-opal-1k.webp', title: 'Uranus, Hubble OPAL, 19 October 2026',
    column: 35, radii: [25559, 24973], year: '2026a',
    filters: [
      ['f657n', .00437, '17ef070fe2844f3d798a4a415dd5c7ba8139f86d5343ee850bcc4c27259c244f'],
      ['f547m', .00280, '93559b39bd23aa3cd83b3e44a598920fbc92ed45182097cdf6c5ba10889524e4'],
      ['f467m', .00315, 'bb7116fe19d16e9fd7d05a7a3268022d99a9bade4afc462f2181d217065ae381']
    ]
  },
  neptune: {
    file: 'neptune-opal-1k.webp', title: 'Neptune, Hubble OPAL, 28 September 2019',
    column: 41, radii: [24764, 24341], year: '2019a',
    filters: [
      ['f657n', .00414, '693076b3ad871c843e66bc9522de628285d95861a90c29eb9bf2f2c7dcb81881'],
      ['f547m', .00256, '9637b70b1860c24728f48298108fe6cdf9297eb82dd8c463ccbc7adfb2587870'],
      ['f467m', .00490, 'f5f6d55971b074e5490af9321e5b2cb814971dffb2b61c742ae7f79dde366245']
    ]
  }
};
const key = args.find(a => !a.startsWith('--'));
const planet = planets[key];
if (!planet || !option('opal') || !option('colour')) {
  throw Error('Run node scripts/pack-ice-giants.mjs uranus|neptune --opal=DIR --colour=DIR [--check]');
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
async function source(dir, name, hash) {
  const bytes = await readFile(join(dir, name));
  if (sha256(bytes) !== hash) throw Error(name + ' differs from the credited source');
  return bytes;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Simple FITS image, 32 bit floats, first row at the north pole.
function readFits(bytes) {
  const header = {};
  let offset = 0;
  for (let end = false; !end; offset += 2880) for (let i = 0; i < 36 && !end; i++) {
    const card = bytes.toString('latin1', offset + i * 80, offset + i * 80 + 80);
    end = card.startsWith('END ');
    if (card[8] === '=') header[card.slice(0, 8).trim()] = card.slice(10).split('/')[0].trim();
  }
  if (+header.BITPIX !== -32 || +header.NAXIS1 !== 721 || +header.NAXIS2 !== 361) throw Error('Unexpected FITS layout');
  // Longitude 360 repeats longitude 0. Keep 720 columns.
  return (x, y) => bytes.readFloatBE(offset + 4 * (y * 721 + (x + 720) % 720));
}

// Three filters to linear sRGB, after Irwin and colleagues (2024). A
// reference albedo spectrum follows the measured ratio at each filter and a
// straight line between them. A white reflector in sunlight becomes sRGB
// white, so the result is one 3 x 3 matrix on the three I/F values.
async function colourMatrix(dir, column) {
  const table = (await source(dir, '1995low.tab', 'd8071e071c2c0a60052ec6c164e151bd42847acf5d9bfbe1e9b2f76bf49a788b')).toString('latin1');
  const spectrum = table.trimEnd().split(/\r?\n/).map(r => [+r.slice(8, 14), +r.slice(column, column + 5)]);
  const csv = async (name, hash) => new Map((await source(dir, name, hash)).toString('latin1').trim()
    .split(/\r?\n/).map(r => r.split(',').map(Number)).map(([nm, ...v]) => [nm, v]));
  const observer = await csv('CIE_xyz_1931_2deg.csv', 'fa663e3535a7e0763a745993a1f0a192eb0275ac46ad2d1befd7626841e713c1');
  const daylight = await csv('CIE_std_illum_D65.csv', 'e76f210bffff3d552ef7113025da5f325d5dfec200dd4b878b1a2f3a507032cb');
  const albedo = nm => {
    const i = spectrum.findIndex(s => s[0] >= nm), [a, p] = spectrum[i - 1], [b, q] = spectrum[i];
    return p + (q - p) * (nm - a) / (b - a);
  };
  // Pivot and width in nm, WFC3 Instrument Handbook, Table 6.2.
  const pass = [[656.66, 12.1], [544.75, 65], [468.26, 20.09]];
  const reference = pass.map(([nm, width]) => {
    let sum = 0;
    for (let i = 0; i <= 100; i++) sum += albedo(nm + width * (i / 100 - .5));
    return sum / 101;
  });
  // Primaries and white point from the W3C description of sRGB.
  const primaries = [[.64, .33], [.30, .60], [.15, .06]].map(([x, y]) => [x / y, 1, (1 - x - y) / y]);
  const toRgb = invert(primaries[0].map((_, i) => primaries.map(p => p[i])));
  const gain = apply(toRgb, [.3127 / .3290, 1, (1 - .3127 - .3290) / .3290]);
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], white = [0, 0, 0];
  for (let nm = 380; nm <= 780; nm++) {
    const t = (nm - pass[2][0]) / (pass[1][0] - pass[2][0]), s = (nm - pass[1][0]) / (pass[0][0] - pass[1][0]);
    const share = t <= 0 ? [0, 0, 1] : t < 1 ? [0, t, 1 - t] : s < 1 ? [s, 1 - s, 0] : [1, 0, 0];
    const rgb = apply(toRgb, observer.get(nm)).map((v, i) => v / gain[i] * daylight.get(nm)[0]);
    for (let i = 0; i < 3; i++) {
      white[i] += rgb[i];
      for (let j = 0; j < 3; j++) m[i][j] += rgb[i] * albedo(nm) * share[j] / reference[j];
    }
  }
  return m.map((row, i) => row.map(v => v / white[i]));
}
function apply(m, v) { return m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); }
function invert([[a, b, c], [d, e, f], [g, h, i]]) {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C);
  return [[A * k, (c * h - b * i) * k, (b * f - c * e) * k], [B * k, (a * i - c * g) * k, (c * d - a * f) * k],
    [C * k, (b * g - a * h) * k, (a * e - b * d) * k]];
}

// Each map joins four exposures. Recover the four central meridians and the
// latitude below Hubble from the outline of the data, then the cosine of the
// emission angle at every pixel. Beyond about 70 degrees noise and the
// removed limb darkening dominate.
function emission(at) {
  const south = !(at(0, 0) > 0);
  const edge = Array.from({ length: 720 }, (_, x) => {
    let y = south ? 360 : 0;
    const step = south ? -1 : 1;
    while (at(x, y) > 0) y += step;
    return 90 - y / 2;
  });
  const wrap = d => ((d % 360) + 540) % 360 - 180;
  const near = (lon, centres) => Math.min(...centres.map(c => Math.abs(wrap(lon - c))));
  const outline = (lat0, d) => Math.atan(-Math.cos(d * RAD) / Math.tan(lat0 * RAD)) / RAD;
  const misfit = (lat0, centres) => edge.reduce((s, e, x) => s + Math.min(4, Math.abs(e - outline(lat0, near(x / 2, centres)))), 0);
  let best = { cost: Infinity };
  for (let start = 0; start < 90; start += 15) for (const tilt of [15, 25, 45, 65, 75]) {
    const fit = { lat0: south ? -tilt : tilt, centres: [0, 1, 2, 3].map(i => start + 95 * i) };
    let cost = misfit(fit.lat0, fit.centres);
    for (let step = 16; step > .2; step /= 2) for (let again = true; again;) {
      again = false;
      for (let i = -1; i < 4; i++) for (const d of [-step, step]) {
        const lat0 = i < 0 ? fit.lat0 + d : fit.lat0, centres = fit.centres.map((c, j) => j === i ? c + d : c);
        const next = Math.abs(lat0) > 5 && Math.abs(lat0) < 85 ? misfit(lat0, centres) : Infinity;
        if (next < cost) { cost = next; Object.assign(fit, { lat0, centres }); again = true; }
      }
    }
    if (cost < best.cost) best = { ...fit, cost };
  }
  const { lat0, centres, cost } = best;
  return { lat0, centres: centres.map(c => (c + 360) % 360).sort((a, b) => a - b), error: cost / 720,
    cosine: (lon, lat) => Math.sin(lat * RAD) * Math.sin(lat0 * RAD)
      + Math.cos(lat * RAD) * Math.cos(lat0 * RAD) * Math.cos(near(lon, centres) * RAD) };
}

const matrix = await colourMatrix(option('colour'), planet.column);
const layers = [], fits = [];
for (const [filter, factor, hash] of planet.filters) {
  const name = `hlsp_opal_hst_wfc3-uvis_${key}-${planet.year}_${filter}_v1_globalmap.fits`;
  const at = readFits(await source(option('opal'), name, hash));
  const view = emission(at);
  fits.push({ filter, lat0: view.lat0, centres: view.centres, error: +view.error.toFixed(3) });
  layers.push({ at, factor, view });
}

// The Minnaert correction in the source leaves an error of a few per cent
// towards the edge of each exposure, and it changes with latitude. Measure it
// against the middle of the exposures at the same latitude and divide it out,
// in steps of 4 degrees of emission and in zones of 20 degrees of latitude.
const median = list => list.sort((a, b) => a - b)[list.length >> 1];
for (const layer of layers) {
  const { at, view } = layer;
  const zones = Array.from({ length: 19 }, () => Array.from({ length: 20 }, () => []));
  layer.angle = new Float64Array(720 * 361);
  for (let y = 0; y <= 360; y++) {
    const middle = [];
    for (let x = 0; x < 720; x++) {
      const angle = Math.acos(Math.min(1, view.cosine(x / 2, 90 - y / 2))) / RAD;
      layer.angle[y * 720 + x] = angle;
      if (angle < 50) middle.push(at(x, y));
    }
    if (middle.length < 60) continue;
    const level = median(middle);
    for (let x = 0; x < 720; x++) {
      const bin = Math.floor(layer.angle[y * 720 + x] / 4);
      if (bin > 9 && bin < 19) for (const z of [Math.floor(y / 20), Math.ceil(y / 20)]) zones[z][bin].push(at(x, y) / level);
    }
  }
  const ratio = zones.map(z => z.map(b => b.length < 60 ? null : median(b)));
  // A zone without its own value takes the nearest zone that has one, then
  // the last smaller angle.
  const known = (z, bin) => {
    for (; bin > 9; bin--) for (let d = 0; d < 19; d++) for (const n of [z - d, z + d]) if (ratio[n]?.[bin]) return ratio[n][bin];
    return 1;
  };
  const table = ratio.map((r, z) => r.map((v, bin) => v ?? known(z, bin)));
  layer.flatten = (y, angle) => {
    const f = Math.max(0, angle / 4 - .5), i = Math.min(18, Math.floor(f)), g = y / 20, j = Math.min(17, Math.floor(g));
    const across = z => table[z][i] + (table[z][i + 1] - table[z][i]) * (f - i);
    return across(j) + (across(j + 1) - across(j)) * (g - j);
  };
}

// Keep the measurement up to 63 degrees from the point below Hubble and let
// it fade out by 72 degrees. The rest is a reconstruction. Where part of a
// row was seen, it takes the zonal value of that row without the bright clouds:
// the mean of all pixels within 3 per cent of the 30th percentile. Beyond the
// last such row it takes the mean of the nearest six degrees of latitude.
const grid = new Float64Array(720 * 361 * 3), seen = new Float64Array(720 * 361);
for (const [c, { at, factor, angle, flatten }] of layers.entries()) {
  const value = new Float64Array(720 * 361), weight = new Float64Array(720 * 361), rows = [];
  for (let y = 0; y <= 360; y++) {
    const good = [];
    let share = 0;
    for (let x = 0; x < 720; x++) {
      const k = y * 720 + x;
      weight[k] = 1 - smooth(63, 72, angle[k]);
      seen[k] += weight[k] / 3;
      share += weight[k] / 720;
      value[k] = weight[k] ? at(x, y) * factor / flatten(y, angle[k]) : 0;
      if (weight[k] > .5) good.push(value[k]);
    }
    good.sort((p, q) => p - q);
    const level = good[Math.floor(good.length * .3)], calm = good.filter(v => Math.abs(v / level - 1) < .03);
    rows.push({ share, zonal: calm.reduce((s, v) => s + v / calm.length, 0) });
  }
  const valid = rows.flatMap((r, y) => r.share > .5 ? [y] : []), first = valid[0], last = valid.at(-1);
  const hold = (from, step) => { let s = 0; for (let i = 0; i < 12; i++) s += rows[from + i * step].zonal / 12; return s; };
  const north = hold(first, 1), south = hold(last, -1);
  // Neighbouring rows are averaged over 3 degrees before they fill a gap.
  const raw = rows.map((r, y) => {
    const edge = Math.abs(y - first) < Math.abs(y - last) ? north : south;
    return y < first || y > last ? edge : edge + (r.zonal - edge) * smooth(.5, .95, r.share);
  });
  const fill = raw.map((_, y) => {
    let s = 0, w = 0;
    for (let d = -6; d <= 6; d++) if (y + d >= 0 && y + d <= 360) { s += raw[y + d] * (7 - Math.abs(d)); w += 7 - Math.abs(d); }
    return s / w;
  });
  for (let k = 0; k < 720 * 361; k++) grid[k * 3 + c] = fill[k / 720 | 0] + (value[k] - fill[k / 720 | 0]) * weight[k];
}

// Reflectance to linear sRGB, resampled in linear light. The rows of the
// sphere in the scene follow the reduced latitude, the source follows the
// planetographic latitude.
const linear = new Float64Array(720 * 361 * 3);
for (let k = 0; k < 720 * 361; k++) linear.set(apply(matrix, grid.subarray(k * 3, k * 3 + 3)), k * 3);
const cubic = t => [((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2];
const pixels = Buffer.alloc(WIDTH * HEIGHT * 3);
let low = 1, high = 0;
for (let j = 0; j < HEIGHT; j++) {
  const reduced = (90 - (j + .5) * 180 / HEIGHT) * RAD;
  const row = (90 - Math.atan(Math.tan(reduced) * planet.radii[0] / planet.radii[1]) / RAD) * 2;
  const y0 = Math.floor(row), wy = cubic(row - y0);
  for (let i = 0; i < WIDTH; i++) {
    const column = (i + .5) * 720 / WIDTH, x0 = Math.floor(column), wx = cubic(column - x0);
    for (let c = 0; c < 3; c++) {
      let v = 0;
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
        const y = Math.min(360, Math.max(0, y0 + a - 1)), x = (x0 + b + 719) % 720;
        v += linear[(y * 720 + x) * 3 + c] * wy[a] * wx[b];
      }
      low = Math.min(low, v); high = Math.max(high, v);
      const encoded = 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
      pixels[(j * WIDTH + i) * 3 + c] = Math.min(255, Math.max(0, Math.round(encoded)));
    }
  }
}

// Lossy coding left steps of two levels along its blocks in these smooth
// maps. Lossless coding costs 40 to 75 KB more and the noise of the
// measurement itself keeps the gradients free of bands. Verify the format, the
// credit and the pixels before anything is written.
const input = sharp(pixels, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } });
const credit = `${planet.title}. Credit: NASA, ESA, A.A. Simon, M.H. Wong (OPAL)`;
const licence = 'https://creativecommons.org/licenses/by/4.0/';
const encoded = await input.withIccProfile('srgb').withXmp(`<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/">
<rdf:Description><dc:source>https://doi.org/10.17909/T9G593</dc:source><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${credit}. CC BY 4.0. Colour and unseen latitudes: When Stars Grow Dark.</rdf:li></rdf:Alt></dc:rights><xmpRights:WebStatement>${licence}</xmpRights:WebStatement></rdf:Description>
</rdf:RDF></x:xmpmeta>`).webp({ lossless: true, effort: 6 }).toBuffer();
const map = await sharp(encoded).metadata(), tags = map.xmp?.toString() ?? '';
if (map.format !== 'webp' || map.width !== WIDTH || map.height !== HEIGHT || map.space !== 'srgb' ||
    !tags.includes(credit) || !tags.includes(licence) || !(low > 0) || !(high < 1) ||
    !(await sharp(encoded).raw().toBuffer()).equals(pixels)) {
  throw Error('Check the map format, the attribution and the pixels');
}
const output = new URL(`../assets/planets/${planet.file}`, import.meta.url);
if (!check) await writeFile(output, encoded);
else if (!(await readFile(output)).equals(encoded)) throw Error('The bundled map differs from the regenerated bytes');

const band = (from, to) => {
  const a = Math.round((90 - to) / 180 * HEIGHT), b = Math.round((90 - from) / 180 * HEIGHT), sum = [0, 0, 0];
  for (let i = a * WIDTH; i < b * WIDTH; i++) for (let c = 0; c < 3; c++) sum[c] += pixels[i * 3 + c] / ((b - a) * WIDTH);
  return sum.map(Math.round);
};
console.log(JSON.stringify({
  file: planet.file, width: WIDTH, height: HEIGHT, bytes: encoded.length, sha256: sha256(encoded),
  measuredShare: +seenShare().toFixed(3), exposures: fits, matrix: matrix.map(r => r.map(v => +v.toFixed(4))),
  meanColour: { '60 to 80 N': band(60, 80), '10 S to 10 N': band(-10, 10), '60 to 80 S': band(-80, -60) },
  sharp: sharp.versions.sharp, vips: sharp.versions.vips, webp: sharp.versions.webp
}, null, 2));
// Share of the surface that comes from the measurement.
function seenShare() {
  let sum = 0, total = 0;
  for (let k = 0; k < seen.length; k++) { const w = Math.cos((90 - (k / 720 | 0) / 2) * RAD); sum += seen[k] * w; total += w; }
  return sum / total;
}
