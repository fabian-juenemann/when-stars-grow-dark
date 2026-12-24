// Plans the order of the walk through the finds: node scripts/plan-walk.mjs [--write]
// Neighbours differ in their cause, in the picture that they open with and, as far as possible, in the colour of the star.
// The front is chosen by hand. It opens with causes that the Story does not show, and what the Story has shown comes later, with others between.
// The stars of the film close the walk. The same input gives the same order. Writes src/star-walk.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { firstCause } from '../src/star-facts.js';

export const FRONT = [113, 75, 68, 2, 130, 128, 86, 14, 157, 39, 3, 158, 12, 34, 29, 50, 17, 95, 1], FILM_LAST = [5, 4, 53, 10];
/** The colour of a star as people name it. A star whose heat the table leaves open counts by its measured colour. */
export const colourOf = star => { const k = star.temperature_k; return k ? k >= 1e4 ? 'blue' : k >= 7500 ? 'white' : k >= 6000 ? 'pale yellow' : k >= 5000 ? 'yellow' : k >= 3900 ? 'orange' : 'red' : star.bp_rp < 0 ? 'blue' : 'unknown'; };
/** How much two neighbours have in common. */
export const alike = (a, b) => !a || !b ? 0 : (a.cause === b.cause ? 1000 : 0) + (a.picture === b.picture ? 100 : 0) + (a.colour === b.colour ? 3 : 0);
export const cardOf = star => ({ n: star.showcase_index, cause: star.cause_kind, picture: firstCause(star) ?? 'none ' + star.showcase_index, colour: colourOf(star) });

export function planWalk(stars) {
  const cards = new Map(stars.filter(s => s.is_showcase && s.showcase_index).map(s => [s.showcase_index, cardOf(s)])), take = list => list.map(n => cards.get(n));
  const front = take(FRONT), end = take(FILM_LAST), rest = [...cards.values()].filter(c => c.n && !FRONT.includes(c.n) && !FILM_LAST.includes(c.n)).sort((a, b) => a.n - b.n);
  // Almost every second find is a pair or a group of suns. They take every second place, and then the stars trade places while that helps.
  const suns = rest.filter(c => c.cause === 'eclipsing'), others = rest.filter(c => c.cause !== 'eclipsing'), way = [];
  while (suns.length || others.length) way.push((others.length && (way.length % 2 === 0 || !suns.length) ? others : suns).shift());
  let seed = 4242; const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const at = i => i < 0 ? front.at(-1) : i < way.length ? way[i] : end[0], near = i => alike(at(i - 1), at(i)) + alike(at(i), at(i + 1)) + (at(i).picture === at(i - 2)?.picture ? 1 : 0) + (at(i).picture === at(i + 2)?.picture ? 1 : 0);
  // The finds with a low number are the best known ones, so a small pull keeps them early.
  const pull = (i, j) => (i - j) * (way[j].n - way[i].n) / 4000;
  for (let step = 0, heat = 40; step < 900000; step++, heat = Math.max(.25, heat * .99999)) {
    const i = Math.floor(random() * way.length), j = Math.floor(random() * way.length); if (i === j) continue;
    const before = near(i) + near(j), gain = pull(i, j); [way[i], way[j]] = [way[j], way[i]];
    const worse = near(i) + near(j) - before - gain; if (worse > 0 && Math.exp(-worse / heat) < random()) [way[i], way[j]] = [way[j], way[i]];
  }
  return [...front, ...way, ...end];
}

if (process.argv[1] && import.meta.filename === (await import('node:path')).resolve(process.argv[1])) {
  const stars = JSON.parse(readFileSync(new URL('../data/walkable_1914_public.json', import.meta.url), 'utf8')).stars, walk = planWalk(stars), same = key => walk.filter((c, i) => i && c[key] === walk[i - 1][key]).length;
  console.log(`${walk.length} stars, neighbours with the same cause ${same('cause')}, picture ${same('picture')}, colour ${same('colour')}`);
  if (process.argv.includes('--write')) {
    const rows = walk.map(c => c.n), lines = []; while (rows.length) lines.push('  ' + rows.splice(0, 20).join(', '));
    writeFileSync(new URL('../src/star-walk.js', import.meta.url), '// The order of the walk through the finds, by their number. Written by scripts/plan-walk.mjs, which says how it was chosen.\nexport const WALK = [\n' + lines.join(',\n') + '\n];\n');
  } else walk.slice(0, 24).forEach((c, i) => console.log(i + 1, c.n, c.picture, c.cause, c.colour));
}
