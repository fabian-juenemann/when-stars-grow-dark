// The two files of real stars, their readers and the choice between all checked stars and those looked at closely.
// Run with node --test scripts/test-gaia-stars.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { stillPattern } from '../../salt-engine/engine/still-image.js';
import { evenPoints, settling, steadyCore } from '../../salt-engine/engine/steady-marks.js';
import { shader, uniforms } from '../../salt-engine/tests/glsl.mjs';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { STATS, GALAXY_RADIUS_LY: unitLy, SOLAR_X, SOLAR_Y, SOLAR_Z, galToGalaxyUnits } = await import('../src/config.js');
const { MARK, hasPlace, sureModel, readGaiaStars, readStudyStars, studyCatalogue } = await import('../src/gaia-stars.js');
const { FILES, GAIN, NEAR_SUN, createStarSets, exposure } = await import('../src/star-sets.js');
const { MILKY_WAY, STAR_SETS, createStarSetSwitch, partOf, shortLine } = await import('../src/star-set-switch.js');
const { starSetView } = await import('../src/star-set-view.js');
const { createInfographics } = await import('../src/infographics.js');
const { starTint } = await import('../src/star-colours.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const file = name => readFileSync(new URL('../' + name, import.meta.url));
const buffer = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const packed = { gaia: file(FILES.gaia), study: file(FILES.study) };
const gaia = readGaiaStars(buffer(packed.gaia), starTint, { unitLy }), study = readStudyStars(buffer(packed.study), starTint, { unitLy });
const sun = { x: SOLAR_X, y: SOLAR_Y, z: SOLAR_Z }, rad = Math.PI / 180;
const ray = (l, b) => [-Math.cos(b * rad) * Math.cos(l * rad), Math.sin(b * rad), Math.cos(b * rad) * Math.sin(l * rad)];
/** Stars of a set within some degrees of a direction, and between two distances in parsecs. */
function around(set, n, l, b, degrees, from = 0, to = Infinity) {
  const v = ray(l, b), near = Math.cos(degrees * rad);
  let found = 0;
  for (let i = 0; i < n; i++) {
    const [x, y, z] = set.place.subarray(3 * i, 3 * i + 3), r = Math.hypot(x, y, z), pc = r * unitLy / 3.261563777;
    found += (x * v[0] + y * v[1] + z * v[2]) / r > near && pc >= from && pc <= to;
  }
  return found;
}

test('Both files are the ones that the licence notes describe', () => {
  const notes = file('THIRD_PARTY_LICENSES.md').toString();
  for (const k of ['gaia', 'study']) {
    assert.ok(notes.includes(createHash('sha256').update(packed[k]).digest('hex')), FILES[k]);
    assert.ok(notes.includes(packed[k].length.toLocaleString('en-GB') + ' bytes'), FILES[k]);
  }
  assert.ok(packed.gaia.length < 3e6 && packed.study.length < 5e5);
  assert.throws(() => readGaiaStars(buffer(packed.gaia).slice(0, -1), starTint, { unitLy }), /incomplete/);
  assert.throws(() => readStudyStars(buffer(packed.study).slice(0, -1), starTint, { unitLy }), /incomplete/);
  assert.throws(() => readStudyStars(buffer(packed.gaia), starTint, { unitLy }), /Not a file/);
  const silent = buffer(packed.gaia).slice(0);
  new DataView(silent).setUint8(31, 0);
  assert.throws(() => readGaiaStars(silent, starTint, { unitLy }), /how exact/);
});

test('The study file holds every checked star once, and 1,619 of the stars to visit stand where their page says', () => {
  const kinds = k => study.kind.filter(v => (v & 7) === k).length;
  assert.deepEqual([study.count, study.placed], [STATS.runList, 41275]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(kinds), [STATS.singleEvent, STATS.notADip, STATS.unclassified, STATS.tierB, STATS.tierAPartial, STATS.tierAComplete]);
  const visit = JSON.parse(file('data/walkable_1914_public.json')).stars, sum = v => v.reduce((a, b) => a + b, 0);
  const marked = [...study.kind].map((k, i) => k & MARK.visit ? i : -1).filter(i => i >= 0), placed = marked.filter(i => i < study.placed);
  assert.deepEqual([marked.length, placed.length, visit.filter(hasPlace).length], [1806, 1619, 1619]);
  // Every page finds a star of the file in its direction. The file takes the distance from the parallax, the page from a model of Gaia,
  // which lies about 9 per cent nearer in the middle and between half and twice as far for the weakest parallaxes. The page therefore says "about".
  const cells = new Map(), cell = v => v.map(x => Math.round(x * 500)).join(), unit = p => { const r = Math.hypot(...p); return { r, way: p.map(v => v / r) }; }, ratios = [];
  for (const i of placed) { const p = unit([...study.place.subarray(3 * i, 3 * i + 3)]), key = cell(p.way); cells.set(key, [...cells.get(key) ?? [], p]); }
  for (const s of visit.filter(hasPlace)) {
    const p = unit(galToGalaxyUnits(s.gal_l, s.gal_b, s.model_distance_pc * 3.261563777).map((v, k) => v - [SOLAR_X, SOLAR_Y, SOLAR_Z][k])); let best = { off: Infinity };
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1])
      for (const q of cells.get(cell(p.way.map((v, k) => v + [a, b, c][k] / 500))) ?? []) { const off = Math.hypot(...p.way.map((v, k) => v - q.way[k])); if (off < best.off) best = { off, ratio: p.r / q.r }; }
    assert.ok(best.off < 5e-4, s.source_id + ' ' + best.off); ratios.push(best.ratio);
  }
  ratios.sort((a, b) => a - b);
  assert.ok(ratios[0] > .45 && ratios.at(-1) < 2.3 && Math.abs(ratios[ratios.length >> 1] - .907) < .02, [ratios[0], ratios[ratios.length >> 1], ratios.at(-1)].join());
  assert.equal(sum([...study.flags].map(v => v >> 3 & 1)), 50);
  // Real directions gather where real stars do. The generated cloud had nothing at the Large Magellanic Cloud.
  assert.ok(around(study, study.count, 280.47, -32.89, 4) > 5 * around(study, study.count, 300.47, -32.89, 4));
});

test('The Gaia stars are sorted by luminosity and gather where known clusters are', () => {
  const M = i => gaia.brightest + gaia.light[4 * i + 3] / 255 * (gaia.faintest - gaia.brightest);
  assert.ok(gaia.count >= 200000 && gaia.count <= 400000);
  for (let i = 1; i < gaia.count; i++) assert.ok(M(i) >= M(i - 1));
  // A small screen reads fewer stars. Its rule is stricter, and still true for each of them.
  const few = readGaiaStars(buffer(packed.gaia), starTint, { unitLy, limit: 120000 });
  assert.equal(few.count, 120000);
  let last = 0;
  for (let i = 0; i < gaia.count; i++) last = Math.max(last, Math.hypot(...gaia.place.subarray(3 * i, 3 * i + 3)) * unitLy);
  assert.ok(gaia.farthest >= last * .9999 && gaia.farthest < last + 101 && few.farthest <= gaia.farthest, last + ' ' + gaia.farthest);
  assert.ok(few.times > gaia.times && 10 ** ((4.67 - M(119999)) / 2.5) * 1.025 >= few.times);
  // Hunt & Reffert 2023, A&A 673, A114: Galactic longitude, latitude and distance in parsecs.
  for (const [name, l, b, pc] of [['NGC 869', 134.636, -3.727, 2280], ['NGC 884', 135.022, -3.588, 2293], ['NGC 6231', 343.469, 1.160, 1553],
    ['Trumpler 14', 287.410, -.579, 2390], ['Trumpler 16', 287.603, -.641, 2297]]) {
    const size = Math.max(.1, 5 / pc / rad), at = around(gaia, gaia.count, l, b, size, .85 * pc, 1.18 * pc);
    const beside = (around(gaia, gaia.count, l + 8 * size, b, size, .85 * pc, 1.18 * pc) + around(gaia, gaia.count, l - 8 * size, b, size, .85 * pc, 1.18 * pc)) / 2;
    assert.ok(at >= 5 && at > 3 * beside, `${name}: ${at} stars, ${beside} beside it`);
  }
});

test('Real stars and the computed galaxy are never on screen together, and a failed file changes nothing', async t => {
  const answer = [];
  t.mock.method(globalThis, 'fetch', async url => { const k = Object.keys(FILES).find(k => url.endsWith(FILES[k])); if (!k) return { ok: false, status: 404 }; answer.push(url); return down.has(k) ? { ok: false } : { ok: true, arrayBuffer: async () => buffer(packed[k]) }; });
  const down = new Set(['study']), scene = new T.Scene(), sets = createStarSets(scene, { sun, root: '', reducedMotion: true });
  const turn = async () => { for (let i = 0; i < 20 && sets.status === 'loading'; i++) await new Promise(setImmediate); };
  const far = { x: .52, y: .86, z: .84 }, shown = () => { sets.update(far, 1080, 1); return scene.children.filter(p => p.visible).map(p => p.geometry.attributes.position.count); };
  // All checked stars are the choice from the start. Until their file is here the computed galaxy stands alone.
  assert.deepEqual([sets.choice, shown(), sets.computed, sets.marked, sets.points, sets.model(.5), answer.length], ['study', [], 1, 0, true, 1, 0]);
  sets.choose('closer'); await turn();
  assert.deepEqual([sets.status, shown(), sets.computed, sets.shown], ['failed', [], 1, '']);
  down.clear(); sets.choose('study'); await turn();
  // From outside only stars with a measured distance. The 1,806 stars to visit have their own layer.
  assert.deepEqual([sets.status, shown(), sets.computed, sets.away, sets.count, sets.placed], ['ready', [study.placed - 1619], 0, true, 46337, 41275]);
  assert.deepEqual([sets.points, sets.model(.5), sets.marked], [false, .5, 1]);
  Object.assign(far, sun);
  assert.deepEqual([shown(), sets.away], [[study.placed - 1619, study.count - study.placed - 187], false]);
  // From the Sun the measured sky map stands behind the real stars, not the model.
  assert.equal(sets.model(.5), 0);
  assert.equal(sets.alone, 0);
  // Only the stars that were looked at closely: both clouds leave, the layer of the marked stars stays, and nothing is asked for again.
  sets.choose('closer');
  assert.deepEqual([shown(), sets.computed, sets.marked, sets.alone, sets.shown, sets.count, answer.length], [[], 0, 1, 1, 'closer', 46337, 2]);
  sets.prepare(); for (let i = 0; i < 20 && !sets.drawn.gaia; i++) { await new Promise(setImmediate); sets.update(sun, 1080, 1, false, 1); }
  // The film shows the same stars from farther away, with a longer exposure, and never beside another set.
  const layer = scene.children.find(p => /^Gaia DR4 stars/.test(p.name)), light = d => { sets.update({ x: sun.x, y: sun.y + d, z: sun.z }, 1080, 1, false, 1); return layer.material.uniforms.uGain.value / GAIN.gaia / exposure(d); };
  assert.deepEqual([light(1.5), light(4.4), light(9)].map(v => +v.toFixed(6)), [1, 4, 4]);
  assert.ok(layer.visible && scene.children.filter(p => p.visible).length === 1);
  // Only the film asks for them. The next view that does not ask has none, in its very first frame.
  sets.update(far, 1080, 1, false);
  assert.deepEqual([layer.visible, sets.drawn.gaia], [false, 0]);
  for (const name of ['other', 'gaia', 'galaxy']) assert.throws(() => sets.choose(name), /Unknown/);
  assert.ok(NEAR_SUN[1] * unitLy <= 600);
  sets.dispose();
  assert.equal(scene.children.length, 0);
});

test('The exposure is short among the stars, long far outside, and never jumps', () => {
  assert.ok(Math.abs(exposure(0) - .05) < 1e-9 && exposure(40) > .999);
  for (let d = 0, before = exposure(0); d < 5; d += .01) { const e = exposure(d); assert.ok(e >= before && e - before < .08, `${d}`); before = e; }
  // Near the Sun a flight covers 50 light years in many frames. A step of 5 light years changes the light by less than 3 per cent.
  for (let d = 0, before = exposure(0); d < .02; d += 1e-4) { const e = exposure(d); assert.ok(e / before < 1.03, `${d} ${e / before}`); before = e; }
  assert.ok(GAIN.gaia > 0);
});

test('The catalogue of the film holds measured places only, and is empty without its file', () => {
  const visit = [{ isShowcase: true }, { isShowcase: false }], c = studyCatalogue(study, [SOLAR_X, SOLAR_Y, SOLAR_Z], visit);
  assert.deepEqual([c.mode, c.count, c.highlightIndices.length, c.pickableIndices.length], ['measured', 41275, 1, 2]);
  assert.ok(Math.abs(c.posX[7] - SOLAR_X - study.place[21]) < 1e-12);
  assert.deepEqual([studyCatalogue(null, [0, 0, 0]).mode, studyCatalogue(null, [0, 0, 0]).count], ['preview', 0]);
});

test('Each choice names its number, and the first says how small a part of the Milky Way it is', () => {
  const facts = { count: 46337, placed: 41275, closer: 1914 }, { study: all, closer } = STAR_SETS;
  assert.deepEqual(Object.keys(STAR_SETS), ['study', 'closer']);
  assert.match(all.line(facts), /^Only the 46,337 stars that this study checked\. The Milky Way has at least 100 billion stars, far too many to show\. This is about 1 star in 2 million, less than 0\.00005 per cent\.$/);
  assert.match(all.more(facts), /41,275 of the 46,337 stars have one\. The other 5,062 appear only in the view from the Sun/);
  assert.match(closer.line(facts), /^Only the 1,914 stars that were looked at closely, out of 46,337 checked ones\./);
  // The share never claims too much: rounded up in per cent, for any number of stars.
  for (const n of [1, 1914, 3000, 46337, 5e6, 3e10]) {
    const { one, cent } = partOf(n), exact = 100 * n / MILKY_WAY;
    assert.ok(Number(cent) >= exact * (1 - 1e-9) && Number(cent) <= exact * 2.01, `${n}: ${cent}`);
    assert.doesNotMatch(one + cent, /e|NaN|undefined/);
  }
  assert.equal(MILKY_WAY, 1e11);
  for (const s of Object.values(STAR_SETS)) assert.doesNotMatch([s.name, s.line(facts), s.short(facts), s.more(facts), s.source].join(' '), /\u2014|undefined|NaN|\b(we|our|us|my|I)\b/);
});

/** The film card without a browser: every part exists once and keeps what is written into it. */
function filmCard(t) {
  const part = () => { const kids = {}; return { style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {}, appendChild() {}, querySelectorAll: () => Array.from({ length: 6 }, part), get firstElementChild() { return part(); }, querySelector(q) { return kids[q] ??= part(); } }; };
  const slot = part(), before = { document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame };
  Object.assign(globalThis, { document: { createElement: () => slot }, requestAnimationFrame() {} });
  t.after(() => Object.assign(globalThis, before));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const card = createInfographics(part()), acts = { machine: [70, 38], sieve: [108, 50], deep: [158, 36] };
  // What the line says at a second of the film.
  return (key, time, stars, edition = 'story') => {
    card.update({ key, u: (time - acts[key][0]) / acts[key][1], time, edition, stars });
    const note = slot.querySelector('.ig-note');
    assert.equal(note.hidden, !note.textContent);
    return note.textContent;
  };
}

test('The film says that the Gaia stars beside "67M" are another selection, with their number from the file', async t => {
  let ok = true;
  t.mock.method(globalThis, 'fetch', async () => ok ? { ok, arrayBuffer: async () => buffer(packed.gaia) } : { ok });
  const says = filmCard(t), layer = async lean => {
    const sets = createStarSets(new T.Scene(), { sun, root: '', lean, reducedMotion: true });
    sets.prepare(); for (let i = 0; i < 20; i++) await new Promise(setImmediate);
    sets.update({ x: 1, y: 3, z: 1 }, 1080, 1, false, 1);
    return sets;
  };
  const sets = await layer(false);
  assert.equal(says('machine', 98, sets.drawn), `The picture shows ${gaia.count.toLocaleString('en-US')} real Gaia stars, luminous ones with a well known distance. They are not a selection from the 67 million. The galaxy and its small points are a model.`);
  assert.match(says('machine', 92, sets.drawn), /real Gaia stars, [^.]*\. The galaxy/);
  assert.match(says('machine', 92, sets.drawn, 'deep'), /not a selection from the 41,722\./);
  // A small screen reads fewer stars and says so. Stars that are not on screen are not mentioned.
  const few = (await layer(true)).drawn.gaia;
  assert.ok(few > 0 && few < gaia.count);
  assert.match(says('machine', 98, { gaia: few }), new RegExp(`shows ${few.toLocaleString('en-US')} real`));
  sets.update({ x: 1, y: 3, z: 1 }, 1080, 1, false);
  assert.equal(says('machine', 98, sets.drawn), '');
  ok = false;
  assert.equal(says('machine', 98, (await layer(false)).drawn), '');
});

test('Where the film says 46,337 it also says how many of these stars are drawn, with both numbers from the file', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => buffer(packed.study) }));
  const says = filmCard(t), sets = createStarSets(new T.Scene(), { sun, root: '' });
  assert.equal(says('sieve', 112, sets.drawn), '');
  assert.equal(await sets.load('study'), true);
  const line = '41,275 of the 46,337 stars are drawn. The other 5,062 have no reliable distance. The galaxy and its small points are a model.';
  // Every moment in which the card tells the whole run list, in both editions, and moments beside them.
  for (const [key, time, edition] of [['machine', 107, 'story'], ['sieve', 112, 'story'], ['deep', 161, 'story'], ['deep', 170, 'story'], ['machine', 104, 'deep'], ['sieve', 125, 'deep']]) assert.equal(says(key, time, sets.drawn, edition), line, key + time);
  for (const [key, time, edition] of [['machine', 98, 'story'], ['sieve', 118, 'story'], ['deep', 163, 'story'], ['deep', 176, 'story'], ['machine', 80, 'deep'], ['sieve', 135, 'deep']]) assert.equal(says(key, time, sets.drawn, edition), '', key + time);
  assert.match(says('sieve', 112, { study: 46337, placed: 46000 }), /^46,000 of the 46,337 stars are drawn\. The other 337 /);
});

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const section = (source, first, after) => { const i = source.indexOf(first), j = source.indexOf(after, i + first.length); assert.ok(i >= 0 && j > i, first); return source.slice(i, j); };

test('A change from one set to another fades, and no frame shows two sets', async t => {
  t.mock.method(globalThis, 'fetch', async url => ({ ok: true, arrayBuffer: async () => buffer(url.endsWith(FILES.gaia) ? packed.gaia : packed.study) }));
  let calm = false, now = 1;
  const scene = new T.Scene(), sets = createStarSets(scene, { sun, root: '', reducedMotion: () => calm }), eye = { x: .52, y: .86, z: .84 };
  // One frame as Explore makes it: decide, read the light of the galaxy, then draw.
  const frame = (at = eye) => {
    now += 1 / 60; sets.decide(at, now);
    const generated = sets.computed, neighbours = sets.points, model = sets.model(.6);
    sets.update(at, 1080, now);
    const real = scene.children.filter(p => p.visible).map(p => p.name);
    assert.ok(real.length + (generated > 0) <= 1, [generated, ...real].join());
    assert.ok(!(neighbours && real.length), 'generated points of the neighbour galaxies beside real stars');
    assert.deepEqual([sets.computed, sets.points, sets.model(.6)], [generated, neighbours, model], 'the second call of a frame changes nothing');
    return real.join();
  };
  frame();
  assert.deepEqual([sets.computed, sets.shown], [1, '']);
  for (const [next, name] of [['study', /^Checked/], ['closer', /^$/], ['study', /^Checked/]]) {
    sets.choose(next);
    for (let i = 0; i < 50 && sets.status === 'loading'; i++) await new Promise(setImmediate);
    let frames = 0;
    for (; sets.moving && frames < 200; frames++) frame();
    assert.ok(frames > 20 && frames < 120, next + ' ' + frames);
    assert.match(frame(), name);
  }
  // With reduced motion the change takes one frame.
  calm = true; sets.choose('closer');
  assert.deepEqual([frame(), sets.marked, sets.computed], ['', 1, 0]);
  sets.choose('study');
  assert.match(frame(), /^Checked/);
  // Far outside the whole Milky Way is a small picture. The model stands for it, and no label is needed.
  assert.equal(sets.shown, 'study');
  assert.deepEqual([frame({ x: 0, y: 0, z: 40 }), sets.shown, sets.computed], ['', '', 1]);
  const engine = read('src/engine.js');
  assert.ok(engine.indexOf('cosmic.starSets.decide({x:curCamX') < engine.indexOf('galaxyOp: 0.96*cosmic.starSets.model(starBackdrop)'));
  assert.match(section(engine, '  function exploreViewKey() {', '\n  }'), /cosmic\.starSets\.choice, cosmic\.starSets\.status, starBackdrop/);
  assert.match(section(read('src/scene-cosmic.js'), '    dispose() {\n      if(closing.signal.aborted)return;', '\n    }\n'), /starSets\.dispose\(\)/);
});

test('A star without a place has no point, no ring, no pick and no line in the list of the view', () => {
  const cosmic = read('src/scene-cosmic.js'), engine = read('src/engine.js');
  const star = (index, distance_pc, isShowcase) => ({ index: 100000 + index, caseObj: { distance_pc }, isShowcase });
  const all = [star(0, 900, true), star(1, null, true), star(2, 800, false), star(3, null, false)], points = { array: new Float32Array(4).fill(1) };
  const run = Function('hasPlace', 'walkableEntries', 'walkableVisAttr', `const highlights = walkableEntries.filter(e => e.isShowcase), shownHighlights = [...highlights], visibleWalkableEntries = [...walkableEntries], projectedView = {}, walkableMat = { uniforms: { uSelectedIdx: { value: -1 } } };
    let walkablePoints = {};
    ${section(cosmic, '  let walkableTest = null, placesOnly = false;', '\n  function rebuildUncertaintyRays(cat)')}
    const featuredOnly = true, catalog = {};
    return { away: showPlacesOnly, choose(i) { walkableMat.uniforms.uSelectedIdx.value = i; setWalkableFilter(walkableTest); }, rings() { ${section(cosmic, '      const list = featuredOnly', '\n      _hlOut.mapLayoutVersion')} return list; }, list: visibleWalkableEntries };`)(hasPlace, all, points);
  const seen = () => [[...points.array].map(Number), run.rings().map(e => e.index % 10), run.list.map(e => e.index % 10)];
  run.away(true);
  assert.deepEqual(seen(), [[1, 0, 1, 0], [0], [0, 2]]);
  // The star that a visitor has chosen is drawn, and so is its ring.
  run.choose(100001);
  assert.deepEqual(seen(), [[1, 1, 1, 0], [0, 1], [0, 1, 2]]);
  run.choose(-1); run.away(false);
  assert.deepEqual(seen(), [[1, 1, 1, 1], [0, 1], [0, 1, 2, 3]]);
  assert.match(section(engine, '  function getActivePickList() {', '\n  }'), /return cosmic\.visibleWalkableEntries;/);
  assert.match(section(engine, '    getStarView() {', '\n    },'), /entries: \[\.\.\.cosmic\.visibleWalkableEntries\]/);
  // A search by name still finds every star.
  assert.match(section(engine, '  function getHighlightEntry(id) {', '\n  }'), /cosmic\.walkableEntries/);
});

/** The rules of proof.css that name a part of the switch inside the panel. */
const rules = (css, part) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, names]) => names.includes(part) && /star-sets|\.vi-panel/.test(names)).map(([, , body]) => body).join(' ');

test('The switch lives in the view info panel, takes clicks and taps, and gives the keys back to the flight afterwards', () => {
  const css = read('proof.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const controls = read('controls.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(controls, /#freeBar \.star-sets/);
  assert.doesNotMatch(read('index.html'), /id="starSets"/);
  assert.match(css, /\.vi-panel \{[^}]*pointer-events: auto;/);
  // 44 pixels for a finger, for the choices, the heading that opens and the buttons in the line.
  const touch = section(css, '@media (pointer: coarse) {', '\n}');
  for (const part of ['.ss-row label', '.ss-act', '.star-sets summary']) assert.match(rules(touch, part), /min-height: 44px/, part);
  assert.match(rules(css, '.ss-act'), /display: block/, 'a tall button inside a line of text would tear the lines apart');

  const heard = {}, parts = {}, node = () => ({ classList: { toggle(name, on) { this[name] = on; } }, addEventListener(type, f) { heard[type] = f; }, querySelector: q => parts[q] ??= node(), querySelectorAll: () => [], append() {}, insertAdjacentHTML() {} });
  const before = globalThis.document, chosen = [];
  globalThis.document = { createElement: node };
  const host = node(), panel = createStarSetSwitch(host, id => chosen.push(id));
  globalThis.document = before;
  // One kind of star alone: the words speak of that kind, and nothing claims the other stars.
  const kind = { label: 'Dust', count: 115, note: 'Most likely dust.' }, words = shortLine({ kind, closer: 2648, choice: 'closer', galaxies: true });
  assert.equal(words, 'Only the kind “Dust”: 115 of the 2,648 stars that were looked at closely. Faint points far behind: galaxies.');
  // From outside, a star without a sure distance is not in the picture. The line says so.
  panel.show({ visible: true, choice: 'closer', status: 'ready', count: 46337, placed: 41275, closer: 2648, near: false, galaxies: false, kind: { ...kind, unplaced: 1 } });
  assert.match(parts['.ss-line'].textContent, /^Only the kind “Dust”: 115 of the 2,648 stars that were looked at closely\. Most likely dust\. One of them has no sure distance and appears only in the view from the Sun\.$/);
  // detail counts the clicks of a mouse or a finger. The arrow keys of a radio group send a click without any.
  const click = (detail, kind) => { let left = 0; const target = { blur() { left++; }, closest: q => q.split(', ').includes(kind) ? target : null }; heard.click({ detail, target }); return left; };
  assert.deepEqual(['input', 'summary', 'button'].map(kind => [click(1, kind), click(0, kind)]), [[1, 0], [1, 0], [1, 0]]);
  panel.show({ visible: true, short: true, choice: 'study', status: 'ready', count: 46337, placed: 41275, closer: 1914 });
  assert.deepEqual([host.hidden, host.classList['is-short']], [false, true]);

  const main = read('src/main.js'), flown = [];
  const key = Function('window', 'document', 'hud', 'engine', 'pressFlightKey', 'flightKey', 'helpPop', 'heard', section(main, "  window.addEventListener('keydown', ev => {", "\n  window.addEventListener('keyup'"));
  key({ addEventListener(type, f) { heard[type] = f; } }, { body: { matches: () => false, classList: { contains: () => false } }, querySelector: () => null }, {}, { mode: 'free' }, () => flown.push(1), event => event.key, null);
  const press = tagName => { flown.length = 0; heard.keydown({ key: ' ', target: { tagName } }); return flown.length; };
  assert.deepEqual([press('SUMMARY'), press('BUTTON'), press('BODY')], [0, 0, 1]);

  // Escape closes the view info panel first. Only the next one stops a flight, and the one after that leaves Explore.
  let open = true, flying = true;
  const left = [], chain = section(main, "    if (k === 'escape') {\n", '\n    }\n');
  const escape = Function('hud', 'engine', 'document', 'helpPop', 'tag', 'ev', `const k = 'escape';\n${chain}\n}`);
  for (let i = 0; i < 3; i++) escape({ leaveCinema: () => false }, { mode: 'free', proof: { line: { release: () => { const was = open; open = false; if (was) left.push('panel'); return was; } } }, stopHere: () => { const was = flying; flying = false; if (was) left.push('flight'); return was; }, leaveExplore: () => left.push('explore') },
    { body: { classList: { contains: () => false } }, querySelector: () => null }, null, 'BODY', {});
  assert.deepEqual(left, ['panel', 'flight', 'explore']);
  for (const [details, seen] of [[{ open: true }, true], [{ open: true }, false], [{ open: false }, true]]) {
    const box = Object.assign(node(), { checkVisibility: () => seen, querySelector: q => q === 'details' ? details : node() }), was = details.open;
    globalThis.document = { createElement: () => box };
    const { close } = createStarSetSwitch(node(), () => {});
    globalThis.document = before;
    assert.deepEqual([close(), details.open], [was && seen, was && !seen]);
  }
});

test('The star-set switch moves into the panel at the Milky Way and leaves the picture free', () => {
  const engine = read('src/engine.js'), css = read('proof.css');
  assert.match(STAR_SETS.study.short({ count: 46337, placed: 41275 }), /^41,275 of 46,337 stars of this study: .* 20 per cent\.$/);
  assert.match(STAR_SETS.study.short({ count: 46337, placed: 41275, near: true }), /^All 46,337 stars of this study, in the direction/);
  assert.match(STAR_SETS.closer.short({ closer: 1914 }), /^Only stars of this study that were looked at closely, 1,914 in all\.$/);
  assert.match(engine, /showStarSets\(showSets\?'full':!realGalaxiesVisible&&cosmic\.starSets\.shown\?'short':''\);/);
  // In the Solar System nothing of it is left.
  assert.match(engine, /\} else \{\s+sky\.set\(0\.65\);\s+showStarSets\(''\);/);
  assert.match(engine, /starSetsListeners\.push\(state => proof\.setStarSets\(state\)\);/);
  // During a flight lesson the view info button stays hidden, and flight-tutorial no longer tracks #starSets.
  assert.match(css, /#app:has\(#flightTutorial:not\(\[hidden\]\)\) #proofLine/);
  assert.doesNotMatch(read('src/flight-tutorial.js'), /'starSets'/);
});

// The branches of the shader that the defines of a layer choose, as the card reads them.
const chosen = (text, defines) => {
  const on = [true];
  return text.split('\n').filter(line => {
    const [, word, name] = /^\s*#(ifdef|ifndef|else|endif)\s*(\w*)/.exec(line) ?? [];
    if (name) on.push(name in defines === (word === 'ifdef')); else if (word === 'else') on.push(!on.pop()); else if (word) on.pop();
    return !word && on.every(Boolean);
  }).join('\n');
};

test('The real stars keep their light while the view turns, and a still image smooths them once', () => {
  const scene = new T.Scene(), sets = createStarSets(scene, { sun: { x: 0, y: 0, z: 0 }, root: '' }), camera = new T.PerspectiveCamera(50, 1, .001, 1e5), run = new Map();
  const program = (text, defines) => { const own = chosen(text, defines); if (!run.has(own)) run.set(own, shader(own, { log2: Math.log2 })); return run.get(own); };
  /** The picture of one star, moved by parts of a pixel. moves: the frames of a still image, whose mean it is. */
  const picture = (m, values, x, y, moves, rest) => {
    const pixels = new Map(), n = moves.length / 2;
    for (let k = 0; k < n; k++) {
      const projectionMatrix = camera.projectionMatrix.clone(); projectionMatrix.elements[8] -= (x + moves[2 * k]) / 200; projectionMatrix.elements[9] -= (y + moves[2 * k + 1]) / 200;
      const all = { ...uniforms(m), viewMatrix: new T.Matrix4(), projectionMatrix, saltPointView: [400, 400], position: [0, 0, -1], aLight: [1, 1, 1, 0], uFade: 1, uRange: [-5, -5], ...values };
      settling.value = Number(rest); const v = program(m.vertexShader, m.defines)(all), size = v.gl_PointSize, draw = program(m.fragmentShader, m.defines); settling.value = 0;
      const [cx, cy] = [0, 1].map(i => (v.gl_Position[i] / v.gl_Position[3] * .5 + .5) * 400 - 200), reach = Math.ceil(size / 2) + 1;
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
        const a = i + .5 - cx, b = j + .5 - cy;
        if (Math.max(Math.abs(a), Math.abs(b)) >= size / 2) continue;
        const c = draw({ ...all, ...v, gl_PointCoord: [a / size + .5, b / size + .5] })?.gl_FragColor;
        if (c) pixels.set(100 * j + i, (pixels.get(100 * j + i) ?? 0) + c[0] * c[3] / n);
      }
    }
    return [...pixels.values()];
  };
  const look = (m, values, moves = [0, 0], rest = false, places = 5) => {
    const sums = [], tops = [], mean = a => a.reduce((p, q) => p + q) / a.length;
    for (let j = 0; j < places; j++) for (let i = 0; i < places; i++) { const l = picture(m, values, (i + .5) / places, (j + .5) / places, moves, rest); sums.push(l.reduce((p, q) => p + q, 0)); tops.push(Math.max(...l)); }
    const light = mean(sums);
    return { light, peak: mean(tops), flicker: Math.sqrt(mean(sums.map(s => (s / light - 1) ** 2))) };
  };
  const layers = scene.children.map(p => p.material);
  assert.equal(layers.length, 3);
  for (const m of layers) {
    assert.ok(steadyCore(m) !== null, m.name);
    assert.equal(m.uniforms.saltSettling, settling, `${m.name}: one switch for all still images`);
    const text = m.vertexShader;
    assert.equal(evenPoints(m, { light: 'vLight' }).vertexShader, text, 'asked twice, smoothed once');
  }
  // From a small window to a large one, from a star that is just seen to a bright one.
  for (const uH of [600, 720, 900, 1080]) for (const uGain of [.003, .03, 1]) {
    const moving = look(layers[0], { uGain, uH }), resting = look(layers[0], { uGain, uH }, [...stillPattern()], true), of = `${uH} pixels, light ${uGain}`;
    assert.ok(moving.flicker < .025, `${of}: flickers by ${moving.flicker}`);
    assert.ok(Math.abs(resting.light / moving.light - 1) < .02, `${of}: ${resting.light / moving.light} of the light at rest`);
    // The mean over the pixel lowers a small peak a little, and nothing else may.
    assert.ok(resting.peak / moving.peak > .75 && resting.peak / moving.peak < 1.02, `${of}: ${resting.peak / moving.peak} of the peak at rest`);
  }
  // A star behind the camera, and a layer that is dark, draw nothing at all.
  const at = values => program(layers[0].vertexShader, layers[0].defines)({ ...uniforms(layers[0]), viewMatrix: new T.Matrix4(), projectionMatrix: camera.projectionMatrix, saltPointView: [400, 400], position: [0, 0, 1], aLight: [1, 1, 1, 0], uGain: 1, uFade: 1, ...values }).gl_PointSize;
  assert.deepEqual([at({}), at({ position: [0, 0, -1], uFade: 0 })], [0, 0]);
  // A small star is drawn a little wider while the view turns. For the frames of a still image it keeps the size of its own shader.
  const small = { position: [0, 0, -1], uGain: .003, uH: 600 };
  assert.ok(at(small) > 3.1);
  settling.value = 1; const still = at(small); settling.value = 0;
  assert.equal(still, 3);
  sets.dispose();
});

test('No line about the stars claims the measured galaxies behind the Milky Way', () => {
  const facts = { count: 46337, placed: 41275, closer: 1914, galaxies: true }, none = { ...facts, galaxies: false };
  for (const [id, set] of Object.entries(STAR_SETS)) {
    // They look like stars, so the open line says it too, at its end, and only while they are in the picture.
    for (const near of [false, true]) for (const say of [set.line, set.short]) {
      const text = say({ ...facts, near });
      assert.match(text, / Faint points far behind: galaxies\.$/, id);
      assert.equal(say({ ...none, near }), text.replace(/ Faint points far behind:.*$/, ''), id);
      assert.ok(text.length < 230, `${id}: ${text.length} letters are too many for a phone`);
    }
    assert.doesNotMatch(set.more(none), /galaxies/, id);
  }
});

test('A choice of stars never moves the camera, so both can be compared from one place', () => {
  const body = section(read('src/engine.js'), '  function chooseStars(id){', '\n  }');
  assert.match(body, /cosmic\.starSets\.choose\(id\);/);
  assert.doesNotMatch(body, /goFreeStop|freePos|camera/);
  const [, , , x, y, z] = starSetView('galaxy');
  assert.deepEqual([x, y, z], [0, 0, 0]);
  assert.deepEqual(starSetView('studySky').slice(0, 3), [SOLAR_X, SOLAR_Y, SOLAR_Z]);
});

test('One frame knows one time, so computed points and real stars never share it', () => {
  const engine = read('src/engine.js'), scene = read('src/scene-cosmic.js');
  // In Explore, and in the film during the search, on the flights from star to star and on the way home.
  assert.equal([...engine.matchAll(/const starNow=performance\.now\(\)\/1000;\s+cosmic\.starSets\.decide\(\{[^}]*\},starNow(?:,(?:true|false),storyJump)?\);/g)].length, 4);
  assert.equal([...engine.matchAll(/neighbourPoints: cosmic\.starSets\.points,starNow,\s*nebulaeOp: \.78/g)].length, 2);
  assert.match(scene, /starSets\.update\(\{[^}]*\}, dimensions\.y, starNow, /);
});

test('A star of the study without a colour is white in the film and on the map too', () => {
  const catalogue = studyCatalogue(study, [0, 0, 0]), none = [...study.colour.keys()].filter(i => study.colour[i] === 255);
  assert.equal(none.length, 2);
  for (const i of none) { assert.deepEqual([...study.light.subarray(4 * i, 4 * i + 3)], [255, 255, 255]); if (i < study.placed) assert.ok(Number.isNaN(catalogue.bpRp[i])); }
  assert.equal(catalogue.bpRp.filter(Number.isNaN).length, none.filter(i => i < study.placed).length);
  assert.match(read('src/scene-cosmic.js'), /const rgb = Number\.isFinite\(cat\.bpRp\[i\]\) \? bpRpToRgb\(cat\.bpRp\[i\]\) : \[1, 1, 1\];/);
});

test('The line follows the galaxies as they come and go', () => {
  const engine = read('src/engine.js'), told = [], cosmic = { galaxiesDrawn: false, catalog: { mode: 'real' }, starSets: { away: true, choice: 'study', status: 'ready' } };
  const show = Function('cosmic', 'told', `const hud = {}, starSetsListeners = [s => told.push([s.short, s.galaxies])]; const closeStars = 3, shownKind = null; let starSetsShown = '', starSetsAway = null, starSetsBehind = false;
    ${section(engine, '  function tellStarSets(){', '\n  function chooseStars')}; return showStarSets;`)(cosmic, told);
  show('full'); show('full');
  cosmic.galaxiesDrawn = true; show('full'); show('full'); show('short');
  cosmic.galaxiesDrawn = false; show('short');
  assert.deepEqual(told, [[false, false], [false, true], [true, true], [true, false]]);
  // The rule is the one that lets a pointer choose a galaxy: a layer that is on and ready.
  assert.match(read('src/scene-cosmic.js'), /get galaxiesDrawn\(\) \{ return survey\.catalogueVisible \|\| survey\.desiVisible; \}/);
});

test('Both files are among the entries that the licence list must hold', async () => {
  const { entries } = await import('./reading-files.mjs'), list = read('THIRD_PARTY_LICENSES.md');
  for (const name of Object.values(FILES)) { assert.ok(entries.includes(name), name); assert.ok(list.includes('`' + name + '`'), name); }
  // Every table of the archive that the scripts ask is named there.
  for (const [table] of (read('scripts/pack-gaia-stars.mjs') + read('scripts/pack-study-stars.mjs')).matchAll(/gaiadr4\.\w+/g)) assert.ok(list.includes('`' + table + '`'), table);
  for (const name of ['pack-gaia-stars.mjs', 'pack-study-stars.mjs']) assert.match(read('scripts/' + name), /FROM gaiadr4\.gaia_source|gaia-archive\.mjs/);
});

test('A distance from a model gives a place only with a sure parallax, and both rules agree', async () => {
  const { resolveStarDistance } = await import('../src/pk1895-data.js');
  const star = { source_id: '1', model_distance_pc: 500, parallax_snr: 30 };
  assert.deepEqual([sureModel(star), hasPlace(star), resolveStarDistance(star).distUncertain], [true, true, false]);
  assert.match(resolveStarDistance(star).distNote, /model/);
  assert.equal(hasPlace({ model_distance_pc: 500, parallax: 2, parallax_error: .1 }), true);
  for (const other of [{ parallax_snr: 4.9 }, { parallax_snr: null }, { parallax_snr: null, parallax: 2, parallax_error: 0 }, { has_acc: true }, { lmc_smc_region: 'LMC' }, { dr4_special_tables: 'vari_agn' }]) {
    assert.equal(hasPlace({ ...star, ...other }), false, JSON.stringify(other));
    assert.equal(resolveStarDistance({ ...star, ...other }).distUncertain, true, JSON.stringify(other));
  }
  // No distance at all is never the Sun and never the other side of the sky.
  for (const none of [0, -40, null, NaN]) assert.ok(!hasPlace({ ...star, model_distance_pc: none }) && resolveStarDistance({ ...star, model_distance_pc: none }).distLy > 0);
});
