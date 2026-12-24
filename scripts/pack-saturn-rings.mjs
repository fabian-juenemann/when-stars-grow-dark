#!/usr/bin/env node
// Pack the profiles of Saturn's rings: node scripts/pack-saturn-rings.mjs INPUT_DIRECTORY [--check]
// Input: three tables of the PDS Ring-Moon Systems Node, listed below. Output: assets/planets/saturn-rings.bin with
// 4,096 steps of three unsigned 16-bit numbers (little endian). Sources and limits: PLANET-IMAGERY.md.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RINGS, RING_RANGE, VOYAGER, ringLight } from '../src/saturn-rings.js';

const [input, flag] = process.argv.slice(2);
if (!input || flag && flag !== '--check') throw Error('Run node scripts/pack-saturn-rings.mjs INPUT_DIRECTORY [--check]');
const output = new URL('../assets/' + RINGS.asset, import.meta.url);
const table = async (name, hash) => {
  const bytes = await readFile(join(input, name));
  if (createHash('sha256').update(bytes).digest('hex') !== hash) throw Error(`${name} is not the credited table`);
  return bytes.toString('latin1').trim().split(/\r?\n/).map(line => line.split(',').map(Number));
};
const [star, lit, unlit] = await Promise.all([
  table('UVIS_HSP_2008_343_BETCEN_I_TAU10KM.TAB', '916727a7fd8b50702fd95df7ec62f116e68ff5ac8c5cb7c4248bab2ae991500c'),
  table('IS2_P0001_V01_KM010.TAB', 'd274257639f52eb7f37ac457096263e25c1a8f04b6334513a4ae49fa77242e03'),
  table('IS1_P0001_V01_KM010.TAB', 'd0d16ef9851dffc861de0b0d6f57b6c558e2917cac2fe9493c9bc9c4e3b06d1d')
]);

const { steps, inner, outer } = RINGS, step = (outer - inner) / steps;
// Exact mean over each step of samples that stand for 10 km. Steps without samples stay undefined.
function mean(rows, value) {
  const sum = new Float64Array(steps), weight = new Float64Array(steps);
  for (const row of rows) for (let i = Math.max(0, Math.floor((row[0] - 5 - inner) / step)); i < steps && inner + i * step < row[0] + 5; i++) {
    const overlap = Math.min(row[0] + 5, inner + (i + 1) * step) - Math.max(row[0] - 5, inner + i * step);
    if (overlap > 0) { sum[i] += overlap * value(row); weight[i] += overlap; }
  }
  return Array.from(sum, (s, i) => weight[i] ? s / weight[i] : undefined);
}
// Average the light that passes, never the optical depth. Small negative values are noise around zero.
const passes = mean(star, row => Math.exp(-Math.max(0, row[4])));
const bright = mean(lit, row => Math.max(0, row[1])), dark = mean(unlit, row => Math.max(0, row[1]));
const angles = ([incidence, emission, phase]) => [incidence, emission].map(a => Math.abs(Math.cos(a * Math.PI / 180))).concat(phase * Math.PI / 180);
const [sun, eye, phase] = angles(VOYAGER.lit), [sun2, eye2, phase2] = angles(VOYAGER.unlit);

const packed = Buffer.alloc(steps * 6), clipped = [0, 0, 0];
for (let i = 0; i < steps; i++) {
  const held = 1 - (passes[i] ?? 1), r = inner + (i + 0.5) * step;
  let strength = 0, rest = 0;
  // Below 0.4 per cent the profiles hold noise and stray light only. The faint D ring is not drawn.
  if (held > 0.004 && r > 74490) {
    // The Voyager 2 profile ends inside the F ring. Its dust gets a low assumed value.
    strength = bright[i] === undefined ? held * 0.08 : bright[i] / ringLight([held, 1, 0], sun, eye, phase, true);
    // A thin ring next to a sharp edge cannot scatter more than its share.
    strength = Math.min(strength, held * 0.45);
    rest = Math.max(0, (dark[i] ?? 0) - ringLight([held, strength, 0], sun2, eye2, phase2, false));
  }
  [strength || rest ? held : 0, strength, rest].forEach((value, k) => {
    if (value > RING_RANGE[k]) clipped[k]++;
    packed.writeUInt16LE(Math.round(Math.min(1, value / RING_RANGE[k]) * 65535), (i * 3 + k) * 2);
  });
}
if (clipped.some(Boolean)) throw Error('Values outside the range: ' + clipped);
const hash = createHash('sha256').update(packed).digest('hex');
if (flag) {
  if (!packed.equals(await readFile(output))) throw Error('The ring table differs from its sources');
  console.log('Verified', RINGS.asset, hash);
} else {
  await writeFile(output, packed);
  console.log('Wrote', RINGS.asset, packed.length, 'bytes', hash);
}
