// Pack the measured maps of the four neighbour galaxies into assets/galaxies and note them in src/neighbour-maps.js.
// Usage: node scripts/pack-neighbours.mjs RAW_FOLDER [--look=PREVIEW_FOLDER] [LMC SMC M31 M33]
// RAW_FOLDER/gaia  lists written by scripts/neighbours/fetch-gaia.mjs
// RAW_FOLDER/wise22  tiles of WISE 22 for the Clouds, lmc-*.fits and smc-*.fits, 45 arcseconds per pixel.
//   THIRD_PARTY_LICENSES.md lists position, size, pixels and checksum of each.
// RAW_FOLDER/wise  RAW_FOLDER/galex  FITS cutouts from NASA SkyView: m31-w1, m31-w3, m31-fuv, m31-nuv and the same for m33
//   https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?Survey=WISE+3.4&position=10.684708,41.268750&Size=4.6&Pixels=1100&Sampler=Clip&Scaling=Linear&Return=FITS
//   Surveys WISE 3.4, WISE 12, GALEX Far UV and GALEX Near UV. For M33 position 23.462042,30.660222, size 1.6, 800 pixels.
// LOCAL-GROUP.md describes the method and its limits, THIRD_PARTY_LICENSES.md the sources and checksums.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { blur, picture, quantile } from './neighbours/util.mjs';
import { distant } from './neighbours/pack-distant.mjs';
import { cloud } from './neighbours/pack-clouds.mjs';
import { encode } from './neighbours/encode.mjs';

const { max, min, sqrt, hypot, floor, round } = Math;
const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Display levels. curve holds contrast exponents for old and young light: the bar and the young groups stand out, the faint outer disc steps back.
const LEVEL = {
  LMC: { old: .78, young: .85, dust: .42, glow: .24, stars: 17600, curve: [1.6, 1.5] }, SMC: { old: .36, young: .92, dust: .32, glow: .20, stars: 15000, curve: [1.45, 1.1] },
  M31: { old: .50, young: .30, dust: .90, glow: .05, stars: 21900 }, M33: { old: .55, young: .36, dust: .34, glow: .06, stars: 16800 }
};
const POINT = .3;   // exponent of the display brightness of single stars
const LEAN = .46;   // share of the stars in the lean profile, localStarShare() in src/local-group.js
const look = process.argv.find(a => a.startsWith('--look='))?.slice(7), [raw, ...ids] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const out = new URL('../assets/galaxies/', import.meta.url), source = new URL('../src/neighbour-maps.js', import.meta.url);
const sharp = look && (await import('sharp')).default;
mkdirSync(out, { recursive: true });
for (const id of ids.length ? ids : Object.keys(LEVEL)) {
  const map = id[0] === 'M' ? distant(id, raw) : cloud(id, raw), S = map.size, level = LEVEL[id];
  const away = Float32Array.from({ length: S * S }, (_, i) => hypot(i % S + .5 - S / 2, floor(i / S) + .5 - S / 2) * 2 / S);
  const rim = away.map(r => 1 - smooth(.86, .995, r));
  const top = m => quantile(m.filter((v, i) => away[i] < 1 && v > 0), .99);
  const scaled = (m, to, curve = 1) => { const t = top(m); return m.map((v, i) => max(0, v / t) ** curve * to * rim[i]); };
  const old = scaled(map.old, level.old, level.curve?.[0]), young = scaled(map.young, level.young, level.curve?.[1]), dust = scaled(map.dust, level.dust);
  let glow = map.glow;
  if (glow) { const t = top(young); glow = glow.map((v, i) => v * young[i] / (young[i] + .3 * t)); }   // a few young stars far out light no gas
  else {   // warm knots that stand out of the dust around them and lie beside young stars mark regions of star formation
    const wide = blur(dust, S, S, S / 70), hot = blur(young, S, S, 2.5), h = top(hot);
    glow = dust.map((v, i) => max(0, v - 1.45 * wide[i]) * min(1, .15 + 1.6 * hot[i] / h));
  }
  // The shoulder keeps the brightest region on top: no two regions end at the same full level.
  glow = scaled(blur(glow, S, S, .8), level.glow).map(v => 1 - Math.exp(-v));
  const byte = v => max(0, min(255, round(255 * v)));
  const planes = [old.map(sqrt), young.map(sqrt), dust, glow].map(m => Uint8Array.from(m, byte));
  // Colour byte: 0 to 97 cool, 158 to 255 hot. The gap belongs to the clusters of the engine.
  const chosen = map.stars.filter(s => s.g > 0 && hypot(s.x, s.y) < .97).sort((a, b) => a.g - b.g).slice(0, level.stars);
  // The magnitudes are compressed, or the few brightest stars would leave all others black. Their order stays.
  const first = chosen[floor(chosen.length * .002)].g;
  const list = chosen.map(s => {
    const c = Number.isFinite(s.c) ? s.c : .8, warm = max(0, min(1, (c - .55) / 1.6)), hot = max(0, min(1, (.55 - c) / .8));
    return { x: s.x, y: s.y, mag: byte(.16 + .84 * 10 ** (-.4 * POINT * max(0, s.g - first))), hot: c < .55 ? round(158 + 97 * hot) : round(97 * (1 - warm)) };
  });
  const file = encode(S, planes, list), name = id.toLowerCase(), sha = createHash('sha256').update(file).digest('hex');
  writeFileSync(new URL(name + '.bin', out), file);
  const faintest = [1, LEAN].map(q => chosen[round(q * chosen.length) - 1].g.toFixed(1)).join(', ');
  writeFileSync(source, readFileSync(source, 'utf8').replace(new RegExp(`(  ${id}: \\{ file: '[^']+', )[^}]*\\}`),
    `$1bytes: ${file.length}, sha256: '${sha}', stars: ${list.length}, faintest: [${faintest}] }`));
  const kpc2 = (2 * map.spec.radius / S) ** 2, total = m => (m.reduce((a, b) => a + b) * kpc2).toFixed(2);
  console.log(id, S, file.length, 'bytes', sha, 'stars', list.length, 'of', map.stars.length, 'G', first.toFixed(2), chosen.at(-1).g.toFixed(2),
    'light', total(old), total(young), 'dust', total(dust), 'glow', total(glow), map.note ?? '');
  if (!look) continue;
  await picture(sharp, `${look}/${id}-atlas.png`, S, S, [0, 1, 2].map(p => Float32Array.from(planes[p], v => v / 200)));
  for (const [k, n] of ['old', 'young', 'dust', 'glow'].entries()) await picture(sharp, `${look}/${id}-p${k}-${n}.png`, S, S, [Float32Array.from(planes[k], v => v / 220)]);
}
