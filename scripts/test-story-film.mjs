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
const { createStoryFilm, SUN_ON_THE_WAY } = await import('../src/story-film.js');
const { filmRows } = await import('../src/star-facts.js');
const narration = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url)));
const film = createStoryFilm(narration), step = 1 / 60, last = narration.duration;
const numbers = (o, path = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'number' ? [[path + k, v]] : v && typeof v === 'object' ? numbers(v, path + k + '.') : []);

test('Every moment has one place, finite values and the same picture after a jump', () => {
  for (let t = 0; t <= last; t += .05) {
    const f = film.frame(t);
    assert.ok(['star', 'universe', 'earth', 'survey', 'flight', 'ending'].includes(f.place));
    for (const [name, v] of numbers(f)) assert.ok(Number.isFinite(v), name + ' at ' + t);
    assert.ok(f.veil >= 0 && f.veil <= 1);
    assert.deepEqual(film.frame(t), f);
  }
});

test('A change of place happens in the night with one star that stays, and inside a place nothing jumps', () => {
  const free = /^(wave\.\d|turns|pairs\.(first|second)|visits\.ray)$/;
  let a = film.frame(0);
  for (let t = step; t <= last; t += step) {
    const b = film.frame(t);
    // From place to place the night falls over everything but the star that both of them share, so that the way there is one movement.
    if (a.place !== b.place) assert.ok(a.dim > .9 && b.dim > .9 && a.veil < .01 && b.veil < .01, `a cut in the light at ${t.toFixed(2)}: ${a.dim} ${b.dim}`);
    else if (b.star !== a.star || b.model !== a.model) assert.ok(a.veil > .9 && b.veil > .9, `a cut in the light at ${t.toFixed(2)}: ${a.veil} ${b.veil}`);
    else {
      const before = new Map(numbers(a));
      for (const [name, v] of numbers(b)) {
        if (free.test(name) || ['veil', 'phase', 'dust.rocks'].includes(name) && (a.veil > .9 || b.veil > .9)) continue; // the last star goes back in time in the dark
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

test('The four stars of the film come from the table with reports, by their Gaia number', () => {
  const ids = narration.storyStars.map(s => s.source_id), stars = ['7', ...ids].map(source_id => ({ source_id, plain_en: 'x' })), shipped = JSON.parse(readFileSync(new URL('../data/walkable_1914_public.json', import.meta.url), 'utf8')).stars;
  assert.equal(new Set(ids).size, 4); assert.deepEqual(filmRows(narration, shipped).map(r => r.source_id), ids, 'the app ships all four');
  assert.deepEqual(filmRows(narration, stars).map(r => r.start), narration.scenes.slice(7, 11));
  assert.deepEqual(filmRows(narration, [{ source_id: ids[0] }]), []);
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

test('The dark day holds the look before the deepest one, and the one after it only while the star is still faint', async () => {
  const { chooseVisits } = await import('../src/visit-line.js');
  const t_day = [1, 50, 100, 100.18, 100.25, 150, 200], pick = flux_g => chooseVisits({ t_day, flux_g });
  assert.deepEqual(pick([1, 1, .95, .7, .8, 1, 1]).event, [2, 3, 4]);
  assert.deepEqual(pick([1, 1, .88, .7, .999, 1, 1]).event, [2, 3, 3]);
  const { values, before } = pick([1, 1, .95, .7, .8, 1, 1]);
  assert.equal(before, 2); assert.equal(values.length, 5, 'nothing is shown after the dark day');
});

const real = () => {
  const { stars } = JSON.parse(readFileSync(new URL('../data/lightcurves_1914.json', import.meta.url), 'utf8')), { lc } = stars[narration.storyStars[0].source_id];
  return { t_day: lc.map(p => p[0]), flux_g: lc.map(p => p[1]) };
};

test('Every look leaves the star as a dot, in a straight row until the star loses light', async () => {
  const { createVisitLine } = await import('../src/visit-line.js'), { Vector3 } = await import('three');
  const v = createVisitLine(real()), n = v.looks, size = { gap: .3, drop: 2.5, dot: 12, shown: 1, wide: 1, from: new Vector3(1, .5, 4), gaia: new Vector3(-2, -1, .4) };
  const glow = () => v.star.material.uniforms.flux.value, place = v.root.children[3].geometry.attributes.position, shade = v.root.children[3].geometry.attributes.shade;
  const show = (made, day) => { v.update({ made: Array.from({ length: n }, (_, i) => i < made ? 1 : 0), day, ray: .5 }, size); return Array.from({ length: n }, (_, i) => [place.getX(i), place.getY(i), shade.getX(i)]); };
  assert.equal(n, film.looks.length, 'the film shows as many looks as there are dots');
  assert.ok(show(0, [0, 0, 0]).every(d => d[2] === 0), 'no dot before the first look'); assert.equal(glow(), 1);
  const calm = show(n - 3, [0, 0, 0]).slice(0, n - 3);
  assert.ok(calm.every(d => Math.abs(d[1]) < .02), 'the row is straight'); assert.ok(calm.every((d, i) => !i || d[0] > calm[i - 1][0] + .25), 'the newest dot is next to the star');
  const lights = [glow()], all = [];
  for (const [i, day] of [[1, 0, 0], [1, 1, 0], [1, 1, 1]].entries()) { all.push(show(n - 2 + i, day)); lights.push(glow()); }
  assert.ok(lights[1] < lights[0] && lights[2] < lights[1] && lights[3] > lights[2] && lights[3] < 1, 'the star dims and begins to return');
  const [, second, third] = all.at(-1).slice(-3); assert.ok(second[1] < -.6 && third[1] < -.4 && third[1] > second[1], 'two dots lie clearly lower');
  v.dispose();
});

test('A dot comes when a telescope of Gaia points at the star, in the rhythm that was measured on the dark day', () => {
  const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), eye = 106.5 * Math.PI / 180;
  // At angle 0 the first telescope points at the star, and one angle between the two later the second does.
  for (const t of film.looks) { const { turn } = film.frame(t); assert.ok(Math.min(near(turn, 0), near(turn, eye)) < .01, `at ${t.toFixed(2)} Gaia looks elsewhere`); }
  for (let t = film.looks[0] - .4; t < film.looks.at(-1); t += .02) {
    const { turn } = film.frame(t), hit = Math.min(near(turn, 0), near(turn, eye)) < .02;
    if (hit) assert.ok(film.looks.some(m => Math.abs(m - t) < .05), `a telescope passes the star at ${t.toFixed(2)} and leaves no dot`);
  }
  // 4.23 and 1.78 hours between the three looks: Gaia needs six hours for a turn.
  const [a, b, c] = film.looks.slice(-3), turn = film.looks.at(-2) - film.looks.at(-4), { t_day, flux_g } = real(), deep = flux_g.indexOf(Math.min(...flux_g));
  assert.ok(Math.abs((b - a) / turn * 6 - (t_day[deep] - t_day[deep - 1]) * 24) < .05); assert.ok(Math.abs((c - b) / turn * 6 - (t_day[deep + 1] - t_day[deep]) * 24) < .05);
  let last = -Infinity; for (let t = film.scenes[2]; t < film.scenes[4]; t += .1) { const f = film.frame(t); if (f.place === 'earth') { assert.ok(f.turn >= last); last = f.turn; } }
});

test('The words about the dots come once each, and never two at a time', () => {
  const S = [0, ...film.scenes], seen = [];
  for (let t = S[4]; t < S[5]; t += .05) { const v = film.frame(t).visits; if (v.words > .05 && seen.at(-1) !== v.late) seen.push(v.late); }
  assert.deepEqual(seen, [false, true]);
  assert.ok(film.frame(S[5] - .3).visits.words < .05, 'they are gone before the next scene');
});

test('Home leads past the Sun: it hides the Earth at first, the camera stays outside it, and the Earth is there before its name', () => {
  const { distance, radius } = SUN_ON_THE_WAY, line = id => narration.cuesStory.find(c => c.id === id);
  const seen = t => { // how far the Earth stands from the edge of the Sun, in radians, seen from the camera
    const [x, y, z] = film.frame(t).way, d = Math.hypot(x - distance, y, z), e = Math.hypot(x, y, z);
    assert.ok(d > 1.4 * radius, `inside the Sun at ${t.toFixed(2)}`);
    return Math.acos(((x - distance) * x + y * y + z * z) / d / e) - Math.asin(radius / d);
  };
  assert.ok(seen(film.home + .05) < 0, 'the Sun stands before the Earth');
  let out = film.home; while (seen(out) < .02) out += .02;
  assert.ok(out - film.home > .8 && line('f03_1').start - out > 1.5, `the Earth appears ${(out - film.home).toFixed(2)} s after the cut`);
  assert.ok(film.frame(line('f03_1').start).sun);
});

test('Between the four stars the film flies from the place of one to the place of the next, and the words on the way lead over', () => {
  assert.deepEqual(film.flights.map(f => [f.from, f.to]), [[0, 1], [1, 2], [2, 3]]);
  for (const [i, { start, end }] of film.flights.entries()) {
    assert.ok(end - start > 5 && end - start < 7.5, (end - start).toFixed(2) + ' s');
    assert.ok(narration.cuesStory.every(c => c.end < start - 1 || c.start > end + 1.2 || c.start > start + 1.2 && c.end < end - .3), 'first the picture, then the words, and the new star is there before it is spoken of');
    assert.equal(film.frame(start - .02).star, i); assert.equal(film.frame(end + .02).star, i + 1);
    assert.ok(film.scenes[8 + i] > start && film.scenes[8 + i] < end);
    assert.ok(film.frame(end + .02).zoom > 2 * film.frame(end + 1.5).zoom, 'the next star grows out of a point');
  }
});

test('The film takes the numbers of its first star from the data', () => {
  const [first] = JSON.parse(readFileSync(new URL('../data/narration.json', import.meta.url), 'utf8')).storyStars;
  assert.ok(first.dip > .1 && first.dip < 1);
  assert.ok(first.rounds.length === 2 && first.rounds[0] > first.rounds[1] && first.rounds[1] > 0);
});

test('The way out to the horizon and home gives time to see what is there, and never stops', () => {
  const at = t => film.frame(t).at, when = (c, from, to) => { for (let t = from; t < to; t += step) if ((at(t) - c) * (at(from) - c) <= 0) return t; }, line = id => narration.cuesStory.find(c => c.id === id);
  const [, second] = film.scenes, horizon = line('f02_2').start, fall = line('f02_6').end + .2;
  // From the last sight of the Milky Way as a disc (about 13) over the many galaxies and their clusters to the web (about 2).
  const out = [when(12, second + 5, horizon + 2), when(2, second + 5, horizon + 2)], back = [when(2, fall, film.home), when(12, fall, film.home)];
  for (const [a, b] of [out, back]) assert.ok(b - a > 5.5 && b - a < 11, (b - a).toFixed(1) + ' s');
  // Fluent: the flight goes on all the time, and its pace changes gently.
  for (const [a, b, way] of [[second + .1, horizon + .5, -1], [fall + .3, film.home - .1, 1]]) for (let t = a; t < b; t += .1) assert.ok(way * (at(t + .1) - at(t)) > .015, 'stands still at ' + t.toFixed(1));
  // "One galaxy among hundreds of billions" is heard while many galaxies are in view, and not before.
  const many = line('f02_1b'); assert.match(many.subtitle, /^One galaxy among/);
  assert.ok(at(many.start + .4) < 9.5 && at(many.end) > 4, `${at(many.start + .4)} to ${at(many.end)}`);
  assert.ok(line('f02_1').end < many.start && many.end < horizon);
  // The words of the way home fit the picture: the whole universe, then all the galaxies, then the Milky Way as a disc, then the Sun.
  const says = (id, words) => { const c = line(id); assert.match(c.subtitle, words); return c; };
  const closer = says('f02_6', /much closer/), all = says('f02_7', /^Out of all of this/), galaxy = says('f02_8', /one galaxy/), sun = says('f02_9', /ordinary star/);
  assert.ok(at(closer.end) < 1.45); assert.ok(at(all.start) > 1.6 && at(all.end) < 8);
  assert.ok(at(galaxy.start) > 10 && at(galaxy.end - .3) < 24.5, `${at(galaxy.start)} to ${at(galaxy.end - .3)}`);
  assert.ok(sun.start > galaxy.end + .4 && sun.start < film.home - 1 && sun.end > film.home + .5 && sun.end < line('f03_1').start - 2, 'the flight to the Sun belongs to its sentence');
});

test('The way home is one curve, and the film hands over before its last sentence', () => {
  const { away, end } = film, parts = [];
  for (let t = away + .01; t <= end; t += .5) parts.push(film.frame(t));
  for (let i = 1; i < parts.length; i++) assert.ok(parts[i].arc >= parts[i - 1].arc && parts[i].look >= parts[i - 1].look && parts[i].pull >= parts[i - 1].pull);
  // The view turns to the Milky Way before the curve begins in earnest, and the camera draws back only at the very end.
  assert.ok(film.frame(away + 5).look === 1 && film.frame(away + 5).arc < .1);
  // It keeps one steady pace, so that 30 pictures a second are enough on every device: never much faster than on average.
  const pace = parts.slice(1).map((f, i) => (f.arc - parts[i].arc) / .5);
  assert.ok(Math.max(...pace) < 1.45 / 28, 'the curve hurries: ' + Math.max(...pace));
  assert.equal(film.frame(end - 2.1).pull, 0); assert.equal(film.frame(end).pull, 1);
  assert.ok(narration.handover.subtitle.endsWith('From here on, the controls are yours.') && narration.handover.start === end);
  // The light of the last star is gone before the Milky Way stands there in full light.
  assert.ok(film.frame(away - .01).last && film.frame(away + .9).one === 0 && film.frame(away + 1).dim < .1);
  assert.ok(!narration.cuesStory.some(c => c.id === narration.handover.id) && end - narration.cuesStory.at(-1).end < .61);
});

test('Every flight of the film gets all pictures, and the quiet scenes do not', () => {
  const swift = t => film.swift.some(([from, to]) => t >= from && t < to), { away, end, flights, scenes } = film;
  for (const { start, end: stop } of flights) for (let t = start; t < stop; t += .1) assert.ok(swift(t), 'flight at ' + t);
  // Out to the horizon and home, and the last pull.
  for (let t = scenes[1]; t < film.home + 5; t += .5) assert.ok(swift(t), 'journey at ' + t);
  assert.ok(swift(end - 1.9) && swift(end));
  assert.ok(!swift(5) && !swift(scenes[4]) && !swift(scenes[6] + 10) && !swift(away + 10));
  assert.ok(film.swift.reduce((sum, [from, to]) => sum + Math.min(to, end) - from, 0) < end / 2);
});
