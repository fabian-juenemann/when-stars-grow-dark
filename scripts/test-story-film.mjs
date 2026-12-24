// node --test scripts/test-story-film.mjs
// The course of the Story: every moment has a picture, nothing jumps inside a scene, and the cuts are dark.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(name, context, next) {
  if (!name.startsWith('/saltkit/')) return next(name, context);
  return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
} });
const { createStoryFilm } = await import('../src/story-film.js');
const { filmRows } = await import('../src/star-facts.js');
const narration = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url)));
const film = createStoryFilm(narration), step = 1 / 60, last = narration.duration;
const numbers = (o, path = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'number' ? [[path + k, v]] : v && typeof v === 'object' ? numbers(v, path + k + '.') : []);

test('Every moment has one place, finite values and the same picture after a jump', () => {
  for (let t = 0; t <= last; t += .05) {
    const f = film.frame(t);
    assert.ok(['star', 'universe', 'earth', 'survey', 'ending'].includes(f.place));
    for (const [name, v] of numbers(f)) assert.ok(Number.isFinite(v), name + ' at ' + t);
    assert.ok(f.veil >= 0 && f.veil <= 1);
    assert.deepEqual(film.frame(t), f);
  }
});

test('A change of place happens in the dark, and inside a place nothing jumps', () => {
  const free = /^(wave\.\d|turns|pairs\.(first|second))$/;
  let a = film.frame(0);
  for (let t = step; t <= last; t += step) {
    const b = film.frame(t);
    if (b.place !== a.place || b.star !== a.star || b.model !== a.model) assert.ok(a.veil > .9 && b.veil > .9, `a cut in the light at ${t.toFixed(2)}: ${a.veil} ${b.veil}`);
    else {
      const before = new Map(numbers(a));
      for (const [name, v] of numbers(b)) {
        if (free.test(name) || name === 'veil' && (a.veil > .9 || b.veil > .9)) continue;
        const old = before.get(name), size = Math.max(1, Math.abs(old), Math.abs(v));
        assert.ok(Math.abs(v - old) / size < .09, `${b.place} ${name} jumps at ${t.toFixed(2)}: ${old} to ${v}`);
      }
    }
    a = b;
  }
});

test('The first star loses the share of light that Gaia measured, and gets it back', () => {
  const flux = Array.from({ length: 200 }, (_, i) => film.frame(i * film.scenes[1] / 200).flux);
  assert.ok(Math.abs(Math.min(...flux) - (1 - narration.storyStars[0].dip)) < .002);
  assert.equal(flux[0], 1);
  assert.equal(flux.at(-1), 1);
});

test('The four stars of the film come from the table with reports, by their place among the finds', () => {
  const stars = [1, 4, 5, 10, 53].map(rank => ({ source_id: 's' + rank, showcase_index: rank, plain_en: 'x' }));
  assert.deepEqual(filmRows(narration, stars).map(r => r.source_id), ['s10', 's4', 's53', 's5']);
  assert.deepEqual(filmRows(narration, stars).map(r => r.start), narration.scenes.slice(7, 11));
  assert.deepEqual(filmRows(narration, [{ source_id: 'a', showcase_index: 10 }]), []);
});

test('The voice can play: every line of the Story is a file, and the list the player goes by names it', () => {
  const root = new URL('../', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
  const list = read('audio/manifest.json'), { cuesStory } = read('data/narration.json');
  assert.ok(cuesStory.length > 50);
  for (const c of cuesStory) {
    assert.ok(existsSync(new URL('audio/' + c.audio, root)), c.audio + ' is missing');
    assert.ok(list.files.includes(c.audio), c.audio + ' is not in audio/manifest.json, the player would stay silent');
    assert.ok(Math.abs(list.durations[c.audio] - (c.end - c.start)) < .05, c.audio + ' has another length in the list');
  }
});

test('The dark day holds the visit before the deepest one, and the one after it only while the star is still faint', async () => {
  const { createVisitLine } = await import('../src/visit-line.js');
  const t_day = [1, 50, 100, 100.18, 100.25, 150, 200], line = flux_g => { const v = createVisitLine({ t_day, flux_g }), e = v.event; v.dispose(); return e; };
  assert.deepEqual(line([1, 1, .95, .7, .8, 1, 1]), [2, 3, 4]);
  assert.deepEqual(line([1, 1, .88, .7, .999, 1, 1]), [2, 3, 3]);
});

test('The film takes the numbers of its first star from the data', () => {
  const [first] = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url), 'utf8')).storyStars;
  assert.ok(first.dip > .1 && first.dip < 1);
  assert.ok(first.rounds.length === 2 && first.rounds[0] > first.rounds[1] && first.rounds[1] > 0);
});
