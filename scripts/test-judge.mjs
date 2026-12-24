// Run node --test scripts/test-judge.mjs offline. The entries against the data of the study, and the panel in a small stand-in for the DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { FILE, checkAll, checkEntry, indexOf, inDocument, measure, readStudy } from './judge-entries.mjs';
import { chartSteps, drawChart, median, monthly, visitDate } from '../src/judge-chart.js';
import { offeredStars, sameRelease } from '../src/judge-data.js';

const prior = globalThis.window;
globalThis.window ??= {};
const { createJudge, verdict } = await import('../src/judge.js');
if (prior === undefined) delete globalThis.window;

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r/g, '');
const study = readStudy(), words = study.file(FILE), manifest = study.file('manifest.json');
const curves = study.file('showcase_lightcurves.json'), ztf = study.file('ztf_showcase_lc.json').stars;
const copy = value => structuredClone(value);
const ground = id => ztf[id] && { points: ztf[id].pts.map(p => ({ t: p[0], band: p[2], flux: 10 ** (-.4 * p[3]) })) };
const first = () => copy(words.stars[0]);
// The stars change with the study. These tests take every star, sentence and number from the data, and rest while no star is offered.
const some = { skip: !words.stars.length && 'No star is offered' };

// ---- The entries ----

test('Every entry holds against the study, and the manifest and the document name the same stars', () => {
  const result = checkAll(words, study);
  assert.deepEqual(result.shared, []);
  for (const { gaia, problems } of result.entries) assert.deepEqual(problems, [], gaia);
  const say = 'Run node scripts/judge-entries.mjs --write';
  assert.deepEqual(manifest.judge, indexOf(words, result), say);
  assert.equal(inDocument(read('JUDGE-FOR-YOURSELF.md'), words), read('JUDGE-FOR-YOURSELF.md'), say);
});

test('The script says in plain words what an entry lacks', some, () => {
  const cases = [
    [/written for LIVE v9.*Read every sentence/, e => { e.dataset = { name: 'LIVE v9', doi: '10.5281/zenodo.1' }; }],
    [/number 987 .*not in its source/, e => { e.look.text[0].text += ' It fell by 987%.'; }],
    [/names no source/, e => { delete e.look.text[0].from; }],
    [/the study has nothing at/, e => { e.look.text[1].from = ['showcase_50_meta.json: no_such_field']; }],
    [/cannot be read/, e => { e.look.text[1].from = ['missing.json: title']; }],
    [/needs candidate_class = TIER_X/, e => { e.study.text[0].from[0] = 'walkable_1914_public.json: candidate_class = TIER_X'; }],
    [/fewer than 2 explanations/, e => { e.study.ideas.length = 1; }],
    [/the study also names/, e => { e.study.ideas.pop(); }],
    [/the study does not name it/, e => { e.study.ideas[0].model = 'no_such_model'; }],
    [/against: no sentence/, e => { e.study.ideas[0].con = []; }],
    [/first person/, e => { e.earth.text[0].text = 'We saw it too.'; }],
    [/U\+2014/, e => { e.earth.title = 'Seen\u2014twice'; }],
    [/heading has no source/, e => { e.look.title = 'A dip of 300 days'; }],
    [/life elsewhere/, e => { e.earth.title = 'Alien dust'; }],
    [/no measurements of the telescope/, e => { e.telescope = 'hubble'; }],
    [/not in walkable/, e => { e.gaia = '1'.repeat(19); }],
    [/no light curve/, e => { e.gaia = '1'.repeat(19); }],
    [/15 to 20 digits/, e => { e.gaia = Number(e.gaia); }]
  ];
  for (const [expected, change] of cases) {
    const entry = first();
    change(entry);
    const problems = checkEntry(entry, words, study);
    assert.ok(problems.some(p => expected.test(p)), `${expected}\n${problems.join('\n')}`);
  }
  const twice = copy(words.stars.find(s => s.telescope) ?? null);
  if (twice) assert.match(checkEntry({ ...twice, telescope: null }, words, study).join(), /entry says there are none/);
});

test('A dip that nobody can see, a fault and a new release of the study are found', some, () => {
  const id = words.stars[0].gaia;
  const changed = (name, change) => {
    const data = copy(study.file(name));
    change(data);
    return { file: other => other === name ? data : study.file(other) };
  };
  const flat = changed('showcase_lightcurves.json', d => { d[id].flux_g = d[id].flux_g.map((v, i) => d[id].marked[i] ? .999 : v); });
  assert.match(checkEntry(first(), words, flat).join(), /cannot be seen by eye/);
  const fault = changed('walkable_1914_public.json', d => { d.stars.find(s => s.source_id === id).is_artefact = true; });
  assert.match(checkEntry(first(), words, fault).join(), /fault of the measurement/);
  const next = changed('manifest.json', d => { d.doi = '10.5281/zenodo.99999999'; });
  const result = checkAll(words, next);
  assert.ok(result.entries.every(e => e.problems.length === 1));
  assert.deepEqual(indexOf(words, result).stars, []);
  assert.deepEqual(checkAll({ ...words, stars: [] }, study).entries, []);
});

test('A list for another release offers no star, even after the numbers of the release were replaced in the file', () => {
  assert.equal(offeredStars(manifest).size, words.stars.length);
  // scripts/set-release.mjs replaces the whole DOI wherever it stands in the manifest.
  const next = JSON.parse(JSON.stringify(manifest).split(manifest.doi).join('10.5281/zenodo.99999999'));
  assert.equal(offeredStars(next).size, 0);
  for (const none of [null, {}, { doi: manifest.doi }, { doi: manifest.doi, judge: {} }, { judge: manifest.judge }]) assert.equal(offeredStars(none).size, 0);
  assert.ok(!sameRelease(undefined, {}) && !sameRelease('', { doi: '' }));
});

test('No code names a star of this part', () => {
  for (const file of ['src/judge.js', 'src/judge-chart.js', 'src/judge-data.js', 'scripts/judge-entries.mjs', 'scripts/test-judge.mjs', 'judge.css']) {
    assert.doesNotMatch(read(file), /(?<!\d)\d{17,20}(?!\d)/, file);
  }
});

// ---- The chart ----

test('The dots are the published measurements, and only the medians are worked out', () => {
  assert.equal(median([3, null, 1, 2, NaN]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(visitDate(1689.636), '17 August 2014');
  const nights = [1, 2, 3, 31, 32].map(t => ({ t, band: 'g', flux: t / 10 }));
  assert.deepEqual(monthly(nights, 'g'), [{ t: 2, v: .2, n: 3 }]);
  for (const entry of words.stars) {
    const curve = curves[entry.gaia], telescope = words.telescopes[entry.telescope] ?? null;
    const steps = chartSteps(curve, telescope && ground(entry.gaia), telescope);
    assert.equal(steps.length, 4);
    assert.deepEqual(steps[0].read.map(d => d.v), curve.flux_g.filter(Number.isFinite));
    assert.deepEqual(steps[1].layers.map(l => l.dots.length), [curve.flux_bp, curve.flux_rp].map(b => b.filter(Number.isFinite).length));
    assert.equal(steps[3].layers[0].dots.filter(d => d.ring).length, measure(curve).marked);
    assert.ok(steps[0].layers[0].dots.every(d => !d.ring), 'The marks wait for the last step');
    assert.equal(!!steps[2].ground, !!entry.telescope);
    if (!entry.telescope) assert.ok(steps[2].span[1] > steps[0].span[1] + 2000 && steps[2].empty === curve.t_day.at(-1));
    assert.equal(new Set(steps.map(s => s.scale.join())).size, 1);
    const visits = curve.t_day.filter((_, i) => Number.isFinite(curve.flux_bp[i]) || Number.isFinite(curve.flux_rp[i]));
    assert.deepEqual(steps[1].read.map(d => d.t), [...visits].sort((a, b) => a - b), 'Blue and red of one visit are read once');
    for (const step of steps) {
      const { svg, places } = drawChart(step, 400, 170);
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
      assert.equal(places.length, step.layers.filter(l => !l.faint).flatMap(l => l.dots).length);
      assert.ok(places.every(p => p.x >= 40 && p.x <= 400 && p.y >= 0 && p.y <= 170));
    }
  }
});

// ---- The panel ----

class Node extends EventTarget {
  constructor(tag) {
    super();
    Object.assign(this, { tagName: tag.toUpperCase(), children: [], attrs: {}, listeners: 0, hidden: false, scrollTop: 0, clientWidth: 400, clientHeight: 170, own: '' });
    const on = new Set();
    this.classList = { add: c => on.add(c), remove: c => on.delete(c), contains: c => on.has(c), toggle: (c, want) => want ? on.add(c) : on.delete(c) };
    this.style = { setProperty() {} };
  }
  get textContent() { return this.own + this.children.map(c => c.textContent ?? c).join(''); }
  set textContent(v) { this.children = []; this.own = String(v); }
  append(...items) { for (const i of items) if (i instanceof Node) i.parent = this; this.children.push(...items); }
  replaceChildren(...items) { this.children = []; this.own = ''; this.append(...items); }
  remove() { this.parent.children = this.parent.children.filter(c => c !== this); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return k in this.attrs; }
  focus() { document.activeElement = this; }
  click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
  all() { return [this, ...this.children.flatMap(c => c instanceof Node ? c.all() : [])]; }
  find(test) { return this.all().find(typeof test === 'string' ? n => n.className === test : test); }
  querySelector(q) { return this.find(q === 'button' ? n => n.tagName === 'BUTTON' : q.slice(1)); }
  getBoundingClientRect() { return { left: 0, top: 0 }; }
}
function page(t, options = {}) {
  const keep = ['document', 'window', 'ResizeObserver', 'requestAnimationFrame', 'cancelAnimationFrame'].map(k => [k, globalThis[k]]);
  t.after(() => { for (const [k, v] of keep) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });
  const frames = [];
  let observed = 0;
  Object.assign(globalThis, {
    window: new EventTarget(),
    document: { createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag), querySelector: () => above, body: new Node('body') },
    ResizeObserver: class { observe() { observed++; } disconnect() { observed--; } },
    requestAnimationFrame: f => frames.push(f), cancelAnimationFrame() { frames.length = 0; }
  });
  const drawer = new Node('aside'), scroller = new Node('div'), place = new Node('div');
  scroller.className = 'drawer-scroll';
  drawer.append(scroller);
  const asked = [];
  let closed = 0, hushed = 0, bared = false, above = null;
  const judge = createJudge({ manifest, drawer, place, still: () => true, closed: () => closed++, hush: () => hushed++, bare: on => { bared = on; },
    curveOf: id => curves[id], groundOf: async (key, id) => ground(id), load: async file => { asked.push(file); return copy(words); }, ...options });
  const button = () => place.children[0];
  const go = async () => { button().click(); await new Promise(setImmediate); };
  const panel = () => drawer.find('judge');
  const pick = value => { const input = panel().find(n => n.tagName === 'INPUT' && n.value === value); input.checked = true; input.dispatchEvent(new Event('change')); };
  const next = () => panel().find('judge-next').click();
  return { judge, drawer, scroller, place, button, go, panel, pick, next, asked, frames, observed: () => observed, closed: () => closed, hushed: () => hushed, bared: () => bared, cover: on => { above = on ? {} : null; },
    title: () => panel().find(n => n.tagName === 'H3').textContent };
}
const star = i => ({ source_id: words.stars.at(i).gaia });
const quiet = () => document.body.classList.contains('is-judging-open');

test('Nothing exists or loads before a chosen star is open and its button is pressed', some, async t => {
  const p = page(t), other = Object.keys(curves).find(id => !words.stars.some(s => s.gaia === id));
  for (const item of [null, { source_id: other }, { id: 'SUN', isContext: true }]) p.judge.setCase(item);
  assert.equal(p.place.children.length, 0);
  p.judge.setCase(star(0));
  assert.equal(p.button().textContent, 'Judge for yourself');
  assert.deepEqual([p.asked.length, p.panel(), p.observed(), p.frames.length], [0, undefined, 0, 0]);
  await p.go();
  assert.deepEqual(p.asked, [FILE]);
  assert.ok(p.panel());
  p.judge.setCase(null);
  assert.ok(p.button().hidden && !p.panel());
});

test('Another release, a missing light curve or no entries at all keep the part silent', some, async t => {
  for (const options of [{ manifest: { ...manifest, doi: '10.5281/zenodo.99999999' } }, { manifest: { ...manifest, judge: { file: FILE, stars: [] } } },
    { manifest: null }, { curveOf: () => null }]) {
    const p = page(t, options);
    for (let i = 0; i < words.stars.length; i++) p.judge.setCase(star(i));
    assert.equal(p.place.children.length, 0);
  }
  // The list and the file disagree: the words belong to another release, or the star is gone from the file.
  for (const change of [w => { w.stars[0].dataset.doi = '10.5281/zenodo.99999999'; }, w => { w.stars.shift(); }]) {
    const p = page(t, { load: async () => { const w = copy(words); change(w); return w; } });
    p.judge.setCase(star(0));
    await p.go();
    assert.ok(p.button().hidden && !p.panel());
    p.judge.setCase(null);
    p.judge.setCase(star(0));
    assert.ok(p.button().hidden);
  }
});

test('Four steps ask first, keep the first answer and end without a verdict on the visitor', some, async t => {
  const p = page(t);
  p.judge.setCase(star(0));
  await p.go();
  const story = words.stars[0], steps = () => p.panel().find('judge-steps').children.map(li => li.children[0]);
  assert.equal(p.title(), story.look.title);
  assert.equal(document.activeElement.tagName, 'H3');
  assert.ok(p.panel().find('judge-next').disabled);
  assert.deepEqual(steps().map(b => !!b.disabled), [false, true, true, true]);
  assert.doesNotMatch(p.panel().textContent, /The study marked/);
  p.pick('star');
  p.next();
  assert.equal(p.title(), story.colour.title);
  assert.equal(document.activeElement.textContent, story.colour.title);
  p.next();
  assert.equal(p.title(), story.earth.title);
  p.pick('dust');
  p.next();
  const text = p.panel().textContent;
  const name = id => words.options.find(o => o.id === id).title, curve = curves[story.gaia];
  assert.ok(text.includes(`You started with “${name('star')}” and ended with “${name('dust')}”`));
  assert.ok(text.includes(`The study marked ${measure(curve).marked} of ${curve.t_day.length} visits`));
  assert.doesNotMatch(text, /\b(correct|wrong|score|well done)\b/i);
  const open = p.panel().all().filter(n => n.tagName === 'DETAILS' && n.open).length;
  assert.equal(open, story.study.ideas.filter(i => i.answer === 'dust').length);
  steps()[0].click();
  assert.equal(p.title(), story.look.title);
  steps()[3].click();
  p.panel().find('judge-again').click();
  assert.equal(p.title(), story.look.title);
  assert.ok(p.panel().find('judge-next').disabled);
  assert.equal(p.frames.length, 0);
});

test('The last step says openly when the study lists nothing for an answer', () => {
  for (const s of words.stars) for (const o of words.options) {
    const text = verdict(words, s, 'dust', o.id), listed = s.study.ideas.some(i => i.answer === o.id);
    assert.equal(/None is established/.test(text), listed);
    if (o.id !== 'open' && !listed) assert.match(text, /does not list/);
    assert.equal(/stayed/.test(text), o.id === 'dust');
  }
});

test('Subtitles and the bar of explanations rest until the last answer is given, and come back however the panel closes', some, async t => {
  const p = page(t), escape = () => window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));
  p.judge.setCase(star(0));
  assert.ok(!quiet());
  await p.go();
  assert.ok(quiet());
  for (const leave of [escape, () => p.panel().find('judge-close').click()]) {
    leave();
    assert.ok(!quiet());
    await p.go();
    assert.ok(quiet());
  }
  p.pick('open');
  for (let i = 0; i < 3; i++) { assert.ok(quiet(), 'The question is still open'); p.next(); }
  assert.ok(!quiet());
  p.panel().find('judge-steps').children[0].children[0].click();
  assert.ok(!quiet(), 'A look back hides nothing');
  p.panel().find('judge-steps').children[3].children[0].click();
  p.panel().find('judge-again').click();
  assert.ok(quiet());
  p.judge.setCase(null);
  assert.ok(!quiet(), 'The card was left');
  // By their ids and two classes: study.css shows the subtitles in narrow windows with an !important rule almost as strong.
  assert.match(read('judge.css'), /html body\.in-case\.is-judging-open :is\(#subtitleWrap, #morphDock, #occulterBadge, #hypOverrideBanner\) \{ display: none !important; \}/);
  for (const id of ['morphDock', 'subtitleWrap', 'occulterBadge', 'hypOverrideBanner']) assert.ok(read('index.html').includes(`id="${id}"`));
});

test('The narration stops whenever the question opens, and this part never starts it again', some, async t => {
  const p = page(t);
  p.judge.setCase(star(0));
  assert.equal(p.hushed(), 0, 'The card alone keeps its narration');
  p.button().click();
  assert.equal(p.hushed(), 1, 'It stops at once, not after the texts have loaded');
  await new Promise(setImmediate);
  const asked = p.hushed();
  p.pick('open');
  for (let i = 0; i < 3; i++) p.next();
  assert.equal(p.hushed(), asked);
  p.panel().find('judge-close').click();
  await p.go();
  assert.equal(p.hushed(), asked, 'After the last answer the narration may play beside the panel');
  p.panel().find('judge-again').click();
  assert.equal(p.hushed(), asked + 1);
  assert.doesNotMatch(read('src/judge.js'), /playCueVoice|onReplayCaseVoice/);
  const hushFn = read('src/hud.js').match(/hush:(\(\)=>\{[^}]*\})/)?.[1];
  assert.ok(hushFn, 'hud passes hush to createJudge');
  let stoppedCurve = 0, hushedCase = 0;
  Function('curveTools', 'callbacks', `(${hushFn})()`)({ stop: () => stoppedCurve++ }, { onHushCase: () => hushedCase++ });
  assert.deepEqual([stoppedCurve, hushedCase], [1, 1], 'hush stops both light-curve sonification and case voice');
  assert.match(read('src/main.js'), /onHushCase: \(\) => engine\?\.hushCase\(\)/);
  // The method itself, with its two parts taken from the page: a start that is due, and the voice with a cue that waits for the sound.
  const body = read('src/engine.js').match(/\n    hushCase\(\) \{([\s\S]*?)\n    \},/)[1];
  const audio = { stopped: 0, stopVoice() { this.stopped++; } };
  let played = 0;
  const shown = [], hud = { setCaseSubtitle: text => shown.push(text) };
  const [left, text, cue] = Function('audio', 'hud', 'caseVoiceTimer', 'caseSubText', 'caseSubCueId',
    body + '\nreturn [caseVoiceTimer, caseSubText, caseSubCueId];')(audio, hud, setTimeout(() => played++, 1), 'A line', 'cue');
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.deepEqual([left, played, audio.stopped], [null, 0, 1]);
  assert.deepEqual([text, cue, shown], ['', null, ['']], 'No line runs on without its voice');
  assert.match(read('src/audio.js').match(/\n  stopVoice\(\) \{([\s\S]*?)\n  \}/)[1], /this\.pendingCaseCue = null;/);
});

test('The star stands alone while the question is open, and a chosen model goes back to the observation', some, async t => {
  const p = page(t);
  p.judge.setCase(star(0));
  assert.equal(p.bared(), false);
  await p.go();
  assert.equal(p.bared(), true);
  p.panel().find('judge-close').click();
  assert.equal(p.bared(), false);
  await p.go();
  p.pick('open');
  for (let i = 0; i < 3; i++) { assert.equal(p.bared(), true); p.next(); }
  assert.equal(p.bared(), false);
  p.panel().find('judge-again').click();
  assert.equal(p.bared(), true);
  p.judge.setCase(null);
  assert.equal(p.bared(), false);
  // The method of the engine: the model first, then the bare star, and a new picture only for a change.
  const body = read('src/engine.js').match(/\n    bareCase\(on\) \{([\s\S]*?)\n    \},/)[1];
  const log = [], own = { setCaseModelOverride: id => log.push(['model', id]) };
  const run = (on, was, stageType) => Function('on', 'caseBare', 'activeCaseObj', 'OBSERVATIONAL_DIP_STAGES', 'refreshExample', 'hypotheses', 'stage', body + '\nreturn caseBare;')
    .call(own, on, was, { stageType }, new Set(['single-dip']), () => log.push('stage'), {}, { request: () => log.push('draw') });
  assert.equal(run(true, false, 'single-dip'), true);
  assert.deepEqual(log.splice(0), [['model', null], 'draw']);
  assert.equal(run(false, true, 'dust-disk') ?? false, false);
  assert.deepEqual(log.splice(0), ['stage', 'draw']);
  const scene = read('src/scene-hypotheses.js');
  assert.match(scene, /camState\.bare = !!bare;\n\s*const lensOverride = activeStage\.update/);
  assert.ok(scene.indexOf('if (orbit?.bare) occGroup.visible = false;') > scene.lastIndexOf('occGroup.visible = !isArc'));
  assert.match(read('src/hud.js'), /bare:on=>callbacks\.onBareCase\?\.\(on\)/);
  assert.match(read('src/main.js'), /onBareCase: on => engine\?\.bareCase\(on\)/);
});

test('From an open question every other place shows its own scene, and the same star stays bare and quiet', async t => {
  const hooks = registerHooks({
    resolve: (name, context, next) => name.startsWith('/saltkit/')
      ? { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true } : next(name, context)
  });
  t.after(() => hooks.deregister());
  const before = globalThis.window;
  globalThis.window ??= {};
  t.after(() => { if (before === undefined) delete globalThis.window; });
  const { ALPHA_CEN_LANDMARK, ESA_CONTEXT } = await import('../src/esa-context.js');
  const { SCALE_GIANTS_LANDMARK } = await import('../src/stage-scale-giants.js');
  const { OBSERVATIONAL_DIP_STAGES } = await import('../src/pk1895-data.js'), { firstCause } = await import('../src/star-facts.js');
  const engine = read('src/engine.js'), start = engine.indexOf('  async function openCaseDirect(');
  const opening = engine.slice(start, engine.indexOf('\n  }\n', start));
  // The lines of the engine itself: what opening a card does to the bare star, and which scene is drawn then.
  const effective = engine.match(/\n  function getEffectiveCase\(cs\) \{[\s\S]*?\n  \}/)[0];
  const from = opening.indexOf('activeCaseObj = caseObj;'), to = opening.indexOf('activeCaseModelOverride = initialModel'), shown = opening.indexOf('refreshExample(hyp,caseObj);');
  assert.ok(from > 0 && from < to && to < shown, 'The bare star ends before the scene is built');
  const run = (caseObj, prevId, fromFilm = false, asked = null) => Function('caseObj', 'prevId', 'fromFilm', 'OBSERVATIONAL_DIP_STAGES', 'firstCause', 'initialModel',
    `let caseBare = true, activeCaseObj, activeCaseModelOverride = null;${effective}\n${opening.slice(from, to)}\nactiveCaseModelOverride = initialModel || null;\nreturn { scene: getEffectiveCase(caseObj), bare: caseBare, ...initialModel && { initialModel } };`)(caseObj, prevId, fromFilm, OBSERVATIONAL_DIP_STAGES, firstCause, asked);
  const places = [ALPHA_CEN_LANDMARK, ESA_CONTEXT.find(c => c.id === 'SGR_A'), SCALE_GIANTS_LANDMARK];
  for (const place of places) {
    assert.ok(place.isContext && !OBSERVATIONAL_DIP_STAGES.has(place.stageType), place.id);
    assert.deepEqual(run(place, 'a star'), { scene: place, bare: false }, place.id);
    // The second lock: a place is never drawn as a plain star, even while a question is open.
    assert.equal(Function('cs', 'OBSERVATIONAL_DIP_STAGES', `const caseBare = true, activeCaseModelOverride = null;${effective}\nreturn getEffectiveCase(cs);`)(place, OBSERVATIONAL_DIP_STAGES), place, place.id);
  }
  const disk = { id: 'a star', stageType: 'dust-disk' };
  assert.deepEqual(run(disk, 'another star'), { scene: disk, bare: false });
  assert.deepEqual(run(disk, 'a star', true), { scene: disk, bare: false }, 'The film');
  assert.deepEqual(run(disk, 'a star'), { scene: { ...disk, stageType: 'single-dip' }, bare: true });
  // A star with a report opens on its likeliest cause, but never while its own question is open, and not in the film.
  const told = { ...disk, plain_en: 'A short report.', competing_models: [{ id: 'dust-ring' }] };
  assert.equal(run(told, 'another star').initialModel, 'dust-ring');
  assert.deepEqual([run(told, 'a star').initialModel, run(told, 'a star').bare, run(told, 'another star', true).initialModel], [undefined, true, undefined]);
  // A cause that a visitor asked for by name leads, on another star. It never gives away the answer to an open question.
  assert.equal(run(told, 'another star', false, 'triple-system').scene.stageType, 'triple-system');
  for (const star of [told, { ...told, stageType: 'box-dip' }, { ...told, stageType: 'repeated-dips' }]) {
    const open = run(star, 'a star', false, 'triple-system');
    assert.deepEqual([open.bare, open.initialModel, OBSERVATIONAL_DIP_STAGES.has(open.scene.stageType), open.scene._isHypothesisOverride], [true, undefined, true, undefined]);
  }
  // The wish travels with the flight and ends with it. The engine keeps no copy that a later visit could find.
  assert.doesNotMatch(engine, /wantedModel/);
  assert.match(engine, /openCaseDirect\(inspect\.caseObj,\{arrival:kind,initialModel,fromPoint:true\}\)/);
  // The narration of the same star waits as well. Its subtitle and its voice hang on the same cue.
  const cue = opening.match(/const cc = caseBare[\s\S]*?\n      const tell = \(\) => \{[\s\S]*?\n      \};/)[0];
  const say = (bare, told = { id: 's', subtitle: 'Told' }, open = 's') => {
    const spoken = [];
    const text = Function('open', 'caseBare', 'narration', 'caseObj', 'simTime', 'hud', 'audio', `let caseSubText, caseSubCueId, caseSubStart;const mode = 'case', activeCaseObj = { id: open };${cue}\ntell();\nreturn caseSubText;`)(
      open, bare, { caseCues: { s: told } }, { id: 's', narration: 'Told' }, 0, { setCaseSubtitle() {} }, { playCueVoice: cue => spoken.push(cue.id) });
    return [text, spoken];
  };
  assert.deepEqual(say(true), ['', []]);
  assert.deepEqual(say(false), ['Told', ['s']]);
  assert.deepEqual(say(false, undefined, 'another star'), [undefined, []], 'A star that was left meanwhile stays silent');
  // The panel tells a find in writing, so nothing stands below before the voice speaks the line.
  assert.deepEqual(say(false, { id: 's', subtitle: 'Told', lines: [] }), ['', ['s']]);
});

test('For and against leave with the model, and Escape brings a hidden interface back before anything closes', () => {
  const lines = read('src/hud.js').match(/\n    setModelOverrideState\(modelId, opts = \{\}\) \{([\s\S]*?)\n      curveTools/)[1];
  const hidden = (was, next) => Function('activeModelOverride', 'modelId', 'el', 'currentCase', lines + '\nreturn el.caseHypCard.hidden;')(was, next, { caseHypCard: { hidden: false } }, null);
  assert.equal(hidden('dust-disk', null), true);
  assert.equal(hidden('dust-disk', 'exocomet'), false);
  assert.equal(hidden(null, null), false, 'The note of a fault stays');
  // The keys of the page, with stand-ins that write down who was asked.
  const chain = read('src/main.js').match(/\n    if \(k === 'escape'\) \{\n([\s\S]*?)\n    \}\n/)[1], asked = [];
  const press = (away, tag = 'BODY', type) => {
    asked.length = 0;
    const engine = { mode: 'case', closeCase: () => asked.push('card') };
    const hud = { leaveCinema: () => asked.push('cinema') && false };
    const page = { body: { classList: { contains: name => name === 'hud-hidden' && away } }, querySelector: () => null };
    const ev = { target: { type, blur: () => asked.push('blur') } };
    Function('hud', 'engine', 'document', 'helpPop', 'setHelpOpen', 'toggleHudVisibility', 'tag', 'ev', 'starSwitch', chain)(hud, engine, page, null, () => {}, on => asked.push(['hidden', on]), tag, ev, null);
    return [...asked];
  };
  assert.deepEqual(press(true), [['hidden', false]]);
  assert.deepEqual(press(false), ['cinema', 'card']);
  assert.deepEqual(press(false, 'INPUT', 'radio'), ['blur', 'cinema', 'card']);
  assert.deepEqual(press(false, 'INPUT', 'checkbox'), ['blur', 'cinema', 'card']);
  assert.deepEqual(press(false, 'INPUT', 'text'), ['blur']);
  assert.deepEqual(press(false, 'TEXTAREA'), ['blur']);
});

test('The first step keeps the first answer, and after the study the answers are set until a new start', some, async t => {
  const p = page(t), picked = () => p.panel().all().filter(n => n.tagName === 'INPUT' && n.checked).map(n => n.value);
  const to = i => p.panel().find('judge-steps').children[i].children[0].click();
  const locked = () => p.panel().all().filter(n => n.tagName === 'INPUT').every(n => n.disabled);
  p.judge.setCase(star(0));
  await p.go();
  p.pick('star');
  p.next();
  assert.deepEqual(picked(), ['star']);
  p.pick('dust');
  to(0);
  assert.deepEqual(picked(), ['star']);
  p.pick('companion');
  to(1);
  assert.deepEqual(picked(), ['dust'], 'Another first answer leaves the later one alone');
  assert.ok(!locked());
  p.next();
  p.next();
  assert.match(p.panel().textContent, /You started with “A companion passing by” and ended with “Dust in front of the star”/);
  for (const [i, answer] of [[0, 'companion'], [1, 'dust'], [2, 'dust']]) {
    to(i);
    assert.deepEqual(picked(), [answer]);
    assert.ok(locked());
    assert.match(p.panel().textContent, /Your answers are set/);
  }
  to(3);
  p.panel().find('judge-again').click();
  assert.deepEqual([picked(), locked()], [[], false]);
});

test('Escape closes what lies above the panel first', some, async t => {
  const p = page(t), press = () => { const e = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }); window.dispatchEvent(e); return e.defaultPrevented; };
  p.judge.setCase(star(0));
  await p.go();
  p.cover(true);
  assert.equal(press(), false, 'The page handles it');
  assert.ok(p.judge.isOpen);
  p.cover(false);
  assert.equal(press(), true);
  assert.ok(!p.judge.isOpen);
  const above = read('src/judge.js').match(/const ABOVE = '([^']+)'/)[1];
  for (const id of ['helpPopover', 'audioPopover', 'exploreIntro', 'visitCard']) assert.ok(above.includes(`#${id}:not([hidden])`) && read('index.html').includes(`id="${id}"`));
  assert.match(above, /dialog\[open\], body\.cinema-view, body\.hud-hidden$/);
  // A key pressed inside the panel still reaches the page when it is Escape.
  assert.match(read('src/judge.js'), /if \(event\.key !== 'Escape'\) event\.stopPropagation\(\);/);
});

test('The shared notes are checked, and the closest measured visit counts even when the first one has no value', some, () => {
  const bad = copy(words);
  bad.notes.colours[0].text = 'We worked this out.';
  assert.ok(checkAll(bad, study).shared.some(p => /first person/.test(p)));
  const lost = copy(words);
  lost.notes.colours[0].from = ['showcase_50_meta.json: no_such_field'];
  assert.match(checkAll(lost, study).entries[0].problems.join(), /note below the colours/);
  const { loss } = measure({ t_day: [10, 11, 20], flux_g: [null, .9, .5], flux_bp: [], flux_rp: [], marked: [] });
  assert.ok(Math.abs(loss('G', 'day 10') - .1) < 1e-9);
});

test('Escape and the close button lead back to the button, with the card where it was', some, async t => {
  const p = page(t);
  p.judge.setCase(star(-1));
  for (const leave of [() => window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' })),
    () => p.panel().find('judge-close').click()]) {
    p.scroller.scrollTop = 120;
    await p.go();
    assert.ok(p.judge.isOpen && p.drawer.classList.contains('is-judging'));
    p.pick('open');
    p.scroller.scrollTop = 0;
    leave();
    assert.ok(!p.judge.isOpen && !p.panel() && !p.drawer.classList.contains('is-judging'));
    assert.equal(document.activeElement, p.button());
    assert.deepEqual([p.scroller.scrollTop, p.observed(), p.frames.length], [120, 0, 0]);
  }
  assert.equal(p.closed(), 2);
  assert.equal(p.asked.length, 1, 'The texts are asked for once');
  const after = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' });
  window.dispatchEvent(after);
  assert.ok(!after.defaultPrevented, 'Escape belongs to the page again');
});

test('A failed load says so and offers another try, and a card that changed meanwhile stays quiet', some, async t => {
  let broken = true, wait;
  const p = page(t, { load: async () => { if (broken) throw Error('offline'); await wait; return copy(words); } });
  p.judge.setCase(star(0));
  await p.go();
  assert.equal(p.button().textContent, 'Could not load. Try again');
  assert.ok(!p.panel() && !p.button().hasAttribute('aria-busy'));
  broken = false;
  let done;
  wait = new Promise(resolve => { done = resolve; });
  await p.go();
  assert.equal(p.button().textContent, 'Loading');
  p.judge.setCase(null);
  p.judge.setCase(star(-1));
  assert.equal(p.button().textContent, 'Judge for yourself');
  done();
  await new Promise(setImmediate);
  assert.ok(!p.panel());
  await p.go();
  assert.equal(p.title(), words.stars.at(-1).look.title);
  const seen = words.stars.findIndex(s => s.telescope);
  if (seen < 0) return;
  const empty = page(t, { groundOf: async () => null });
  empty.judge.setCase(star(seen));
  await empty.go();
  assert.equal(empty.button().textContent, 'Could not load. Try again');
});

test('Arrow keys read each dot aloud, and the chart cuts or glides once and then rests', some, async t => {
  const p = page(t);
  p.judge.setCase(star(0));
  await p.go();
  const chart = p.panel().find('judge-chart'), read = p.panel().find('judge-read');
  const press = key => chart.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key }));
  const days = curves[words.stars[0].gaia].t_day, flux = curves[words.stars[0].gaia].flux_g;
  press('ArrowRight');
  assert.ok(read.textContent.startsWith(visitDate(days[flux.findIndex(Number.isFinite)]) + ': '));
  assert.match(read.textContent, /^\d+ \w+ \d{4}: \d+\.\d% of the usual light/);
  press('End');
  assert.ok(read.textContent.startsWith(visitDate(days[flux.findLastIndex(Number.isFinite)]) + ': '));
  assert.equal(read.attrs['aria-live'], 'polite');
  const moving = page(t, { still: () => false });
  moving.judge.setCase(star(0));
  await moving.go();
  assert.equal(moving.frames.length, 0, 'The first picture stands still');
  moving.pick('open');
  moving.next();
  assert.equal(moving.frames.length, 0, 'The same years need no movement');
  moving.next();
  const start = performance.now();
  for (let i = 1; moving.frames.length && i < 50; i++) moving.frames.shift()(start + i * 100);
  assert.equal(moving.frames.length, 0);
});

test('The page takes the part from the card alone, never from the film or a rehearsal', () => {
  const hud = read('src/hud.js');
  assert.match(hud, /judge\.setCase\(fromFilm\|\|uiRehearsal\|\|caseObj\.plain_en\?null:caseObj\)/);
  assert.equal(hud.match(/judge\.setCase\(null\)/g).length, 1);
  assert.match(read('index.html'), /judge\.css/);
  assert.doesNotMatch(read('src/judge.js'), /localStorage|sessionStorage|sendBeacon|document\.cookie/);
});
