// Run with node --test scripts/test-steady-points.mjs. The width that each layer of small points names belongs to its own light profile.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { stillPattern } from '../../salt-engine/engine/still-image.js';
import { evenPoints, settling, steadyLine, steadyPoints } from '../../salt-engine/engine/steady-marks.js';
import { attachPointTriangles } from '../../salt-engine/engine/point-triangles.js';
import { recedeFragment } from '../../salt-engine/engine/recede.js';
import { shader, uniforms } from '../../salt-engine/tests/glsl.mjs';
import { createSurveyField } from '../src/survey-field.js';
import { desiPoints } from '../src/survey-detail.js';
import { drawn, OWN } from '../src/proof-sources.js';

const hooks = registerHooks({ resolve: (name, context, next) => name.startsWith('/saltkit/')
  ? { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true } : next(name, context) });
const before = globalThis.window;
globalThis.window ??= {};
const { createStarSets } = await import('../src/star-sets.js');
hooks.deregister();
if (before === undefined) delete globalThis.window;

const source = Object.fromEntries(['scene-cosmic', 'scene-solar', 'local-group', 'survey-field', 'survey-detail'].map(n => [n, readFileSync(new URL(`../src/${n}.js`, import.meta.url), 'utf8')]));
// Standard deviation as a part of the radius, for exp(-k * r * r). exp2 has k * ln 2.
const width = k => Math.sqrt(1 / (2 * k));

test('Every layer names the width of the light it draws', () => {
  // material, its profile, k. Colour and alpha both carry some profiles. The blended light then follows the square.
  for (const [file, material, profile, k] of [
    ['survey-field', 'clu', 'exp2(-32.*r2)', 32 * Math.LN2],
    ['scene-cosmic', 'material', 'exp2(-11.*r2)+.18*exp2(-3.9*r2)', 11 * Math.LN2],
    ['local-group', 'mat', 'exp2(-7.3*dot(uv,uv))', 7.3 * Math.LN2],
    ['scene-solar', 'material', 'exp(-r2 * 5.6)', 2 * 5.6],
    ['scene-solar', 'mat', 'exp(-r2 * 4.5)', 2 * 4.5]
  ]) {
    const text = source[file], calls = [...text.matchAll(new RegExp(`steady(?:Points)?(?:\\?\\.)?\\(${material},\\s*\\{\\s*core:\\s*(\\.\\d+)\\s*\\}\\)`, 'g'))];
    assert.equal(calls.length, 1, `${file}: ${material}`);
    assert.ok(text.includes(profile), `${file}: ${profile}`);
    assert.ok(Math.abs(Number(calls[0][1]) / width(k) - 1) < .02, `${file}: ${material} says ${calls[0][1]}, its light is ${width(k).toFixed(3)} wide`);
  }
});

test('The survey galaxies and the DESI positions name the shape of the light they draw', () => {
  const named = make => { let parts; make((material, { light, core }) => { assert.equal(light, 'vEnergy'); parts = Array.isArray(core) ? core : [[1, core]]; }); return parts; };
  assert.ok(source['survey-field'].includes('float psf=exp2(-11.*r2)+.18*exp2(-3.9*r2)*max(0.,1.-r2);'));
  assert.ok(source['survey-detail'].includes('vEnergy*(exp2(-7.9*r2)*max(0.,1.-r2*r2))'));
  // The light of a round galaxy and of a DESI position in a sprite of a few pixels, as wide as the shader draws it, and what the pixel grid makes of it.
  for (const [profile, sizes, parts] of [
    [r2 => 2 ** (-11 * r2) + .18 * 2 ** (-3.9 * r2) * Math.max(0, 1 - r2), [2.58, 3, 3.5, 4.27], named(even => createSurveyField(new T.Group(), './', { even }).dispose())],
    [r2 => 2 ** (-7.9 * r2) * Math.max(0, 1 - r2 * r2), [2.38, 2.6, 2.9, 3.3, 3.8, 4.78], named(even => desiPoints(new Int16Array(6), null, even))]
  ]) {
    const wave = (f, sigma) => { const a = Math.exp(-2 * (Math.PI * sigma) ** 2), c = Math.cos(2 * Math.PI * f); return 1 + 2 * a * c + 2 * a ** 4 * (2 * c * c - 1); };
    for (const size of sizes) {
      const sums = [], told = [];
      for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) {
        const x = u / 8 - .5, y = v / 8 - .5; let sum = 0;
        for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (Math.max(Math.abs(i - x), Math.abs(j - y)) < size / 2) sum += profile(4 * ((i - x) ** 2 + (j - y) ** 2) / size ** 2);
        sums.push(sum); told.push(parts.reduce((t, [share, core]) => t + share * wave(x, core * size / 2) * wave(y, core * size / 2), 0));
      }
      const mean = a => a.reduce((x, y) => x + y) / a.length, m = mean(sums), n = mean(told);
      const wrong = Math.max(...sums.map((s, i) => Math.abs(s / m / (told[i] / n) - 1)));
      assert.ok(wrong < .025, `${size} pixels: ${wrong}`);
    }
  }
});

// A layer of scene-cosmic.js as its text makes it: the material, and what the engine is told about it. A shader then runs on the processor.
const marks = await import('../src/ring-marks.js').catch(() => ({ MARK_SIZE: '', MARK_LIGHT: '' }));
const layer = (name, change = text => text) => {
  const text = source['scene-cosmic'], start = text.indexOf(`const ${name} = new T.ShaderMaterial(`), scope = { T, settling, SOLAR_X: 9, SOLAR_Y: 0, SOLAR_Z: 9, ...marks };
  const call = new RegExp(`(steadyPoints|evenPoints)\\(${name}, (\\{[^}]*\\})\\);`).exec(text);
  assert.ok(start > 0 && call, name);
  const material = Function(...Object.keys(scope), `return ${change(text.slice(text.indexOf('new T.', start), text.indexOf('\n  });', start) + 5))}`)(...Object.values(scope)), options = Function(`return ${call[2]}`)();
  return { material, options, steady: () => (call[1] === 'evenPoints' ? evenPoints : steadyPoints)(material, options) };
};
const camera = new T.PerspectiveCamera(50, 1, .001, 1e5), room = { modelViewMatrix: new T.Matrix4(), viewMatrix: new T.Matrix4(), projectionMatrix: camera.projectionMatrix, saltPointView: [400, 400], aPosLo: [0, 0, 0], aCol: [1, 1, 1], aStarColour: [1, 1, 1] };
// Each shader is translated once.
const texts = new Map(), run = text => { if (!texts.has(text)) texts.set(text, shader(text)); return texts.get(text); };
// One point of a layer. The result is the light that a pixel gets at x, y from its middle. rest is a frame of a still image.
// The picture is moved by across, up in pixels, because evenPoints asks for the place in the pixel.
const point = (material, values, rest = false, across = 0, up = 0) => {
  settling.value = Number(rest); const projectionMatrix = camera.projectionMatrix.clone(); projectionMatrix.elements[8] -= across / 200; projectionMatrix.elements[9] -= up / 200;
  const all = { ...uniforms(material), ...room, projectionMatrix, ...values }, v = run(material.vertexShader)(all), size = v.gl_PointSize; settling.value = 0;
  const fragment = run(material.fragmentShader);
  const light = (x, y) => { if (Math.max(Math.abs(x), Math.abs(y)) >= size / 2) return 0; const c = fragment({ ...all, ...v, gl_PointCoord: [x / size + .5, y / size + .5] })?.gl_FragColor; return c ? c[0] * c[3] : 0; };
  return Object.assign(light, { v, size });
};
// The height of the picture at which a point is as large as wanted.
const sized = (material, values, size) => { const vertex = run(material.vertexShader); let low = 20, high = 40000; for (let i = 0; i < 40; i++) { const uH = Math.sqrt(low * high); if (vertex({ ...uniforms(material), ...room, ...values, uH }).gl_PointSize < size) low = uH; else high = uH; } return { ...values, uH: high }; };
// Points as the app sends them, at a distance of 1. The strength of each comes from the shader, .92 to 1 for the marks.
const seen = { aPosHi: [0, 0, -1], position: [0, 0, -1], uReveal: 1, uOpacity: 1, aVis: 1, aSeed: 1, aMagIdx: [16.5, 3] };
const film = { ...seen, uMapMode: -1 }, map = { ...seen, uMapMode: 0 };
const known = { // aMeta: class, known, flags, seed
  'film, a star': { ...film, aMeta: [0, 0, 0, 0] }, 'film, a rotating star': { ...film, aMeta: [4, 1, 0, 0], uFilterTierA: 1 }, 'film, on the list': { ...film, aMeta: [0, 0, 4, 0], uFilterDeep: 1 },
  'map, a star': { ...map, aMeta: [0, 0, 0, 0] }, 'map, on the short list': { ...map, aMeta: [0, 0, 64, 0] }, 'map, unknown': { ...map, aMeta: [4, 0, 0, 0] }
};
const study = { // aMeta: kind, uncertain, seed, entry
  'a chosen star': { ...seen, aMeta: [1, 0, .3, 100000], aSize: 12.2, uSizeScale: .76 }, 'a star': { ...seen, aMeta: [0, 0, .3, 100000], aSize: 6.4, uSizeScale: .76 }, 'an uncertain star': { ...seen, aMeta: [0, 1, .3, 100000], aSize: 6.4, uSizeScale: .76 },
  'a chosen star in Explore': { ...seen, aMeta: [1, 0, .3, 100000], aSize: 12.2, uExplore: 1 }
};
// The pixels of one picture, moved by u, v. moves: its frames, whose mean it is.
const picture = (material, values, rest, u, v, moves = [0, 0]) => {
  const pixels = new Map();
  for (let k = 0; k < moves.length; k += 2) {
    const light = point(material, values, rest, u + moves[k], v + moves[k + 1]), R = Math.ceil(light.size / 2) + 1, [x, y] = [0, 1].map(k => (light.v.gl_Position[k] / light.v.gl_Position[3] * .5 + .5) * 400 - 200);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const l = light(i + .5 - x, j + .5 - y) * 2 / moves.length; if (l) pixels.set(100 * j + i, (pixels.get(100 * j + i) ?? 0) + l); }
  }
  return pixels;
};
// Mean light over all places between the pixels, its spread and the mean of the brightest pixel.
const look = (material, values, rest = false, moves = [0, 0], places = 8) => {
  const sums = [], tops = [];
  for (let v = 0; v < places; v++) for (let u = 0; u < places; u++) { const light = [...picture(material, values, rest, u / places + .05, v / places + .05, moves).values()]; sums.push(light.reduce((a, b) => a + b, 0)); tops.push(Math.max(...light)); }
  const mean = a => a.reduce((x, y) => x + y) / a.length, m = mean(sums);
  return { mean: m, spread: Math.sqrt(mean(sums.map(s => (s / m - 1) ** 2))), peak: mean(tops) };
};
// A still image is the mean of its frames, each shifted by a part of a pixel.
const frames = stillPattern(), settled = light => Object.assign((x, y) => { let sum = 0; for (let k = 0; k < frames.length; k += 2) sum += light(x + frames[k], y + frames[k + 1]); return sum / (frames.length / 2); }, light, { size: light.size + 1 });

test('The stars of the map and of the film keep the light and the peak they had', () => {
  // evenPoints took the place of four readings of the pixel, with these widths. least gives the peak that they had.
  for (const [name, values, core, sizes] of [['starMat', known['film, a star'], .167, [1.4, 2, 2.8, 4]], ['starMat', known['map, a star'], .167, [1.1, 2, 2.8]]]) for (const size of sizes) {
    const even = layer(name), four = layer(name), right = sized(even.material, values, size);
    even.steady(); steadyPoints(four.material, { core });
    const now = look(even.material, right), before = look(four.material, right), of = `${name}, ${size} pixels, alpha ${point(even.material, right).v.vAlpha ?? point(even.material, right).v.vA}`;
    assert.ok(now.spread < .025, `${of}: ${now.spread}`); assert.ok(Math.abs(now.mean / before.mean - 1) < .03, `${of}: ${now.mean / before.mean} of the light`);
    assert.ok(Math.abs(now.peak / before.peak - 1) < .05, `${of}: ${now.peak / before.peak} of the peak`);
  }
});

test('Only the marks with a ring see to themselves, and every star has all its values', () => {
  const star = layer('starMat'), walk = layer('walkableMat');
  for (const { material } of [star, walk]) assert.equal(material.uniforms.uSettling, settling, `${material.name}: one switch for all still images`);
  const beacon = Function('vDoc', 'vBeacon', 'vec4', `return ${star.options.core}`), ringed = Function('vRing', 'vUnc', 'vMark', `return ${walk.options.core}`), four = (...v) => v;
  for (const doc of [0, 1]) { assert.deepEqual(beacon(doc, .381, four), [1, 1, 0, 1]); assert.notDeepEqual(beacon(doc, .38, four), [1, 1, 0, 1]); }
  star.steady(); walk.steady();
  for (const [name, size, own] of [['a chosen star', 5, 1], ['an uncertain star', 4.5, 1], ['a star', 4.5, 0], ['a chosen star in Explore', 4.2, 0]]) {
    const right = sized(walk.material, study[name], size), { v } = point(walk.material, right);
    assert.equal(ringed(v.vRing, v.vUnc, v.vMark), own ? 1 : .171, name); assert.equal(v.vMark > 0, !!own, name); assert.equal(v.vSaltPoint[2] > 0, !own, `${name}: the engine takes four readings where the shader does not`);
    // In a still image and in a large sprite each mark is read once.
    assert.equal(point(walk.material, right, true).v.vMark, 0, name); assert.equal(point(walk.material, right, true).v.vSaltPoint[2], 0, name);
    if (own) assert.equal(point(walk.material, sized(walk.material, study[name], 7.3)).v.vMark, 0, name)
  }
  assert.ok(Math.abs(.171 / width(24.7 * Math.LN2) - 1) < .02 && source['scene-cosmic'].includes('exp2(-24.7*r2)'));
  // A star without a ring pays nothing for the marks: one reading, and no slope of the picture.
  assert.ok(!/\bdFd[xy]\b|\bfwidth\b/.test(star.material.fragmentShader + walk.material.fragmentShader));
  for (const name of ['film, a star', 'map, a star']) { const light = point(star.material, sized(star.material, known[name], 3)); assert.equal(light.v.vMark, 0, name); }
  // Also a point that is not drawn says what it is. Its values are read before it is thrown away.
  const nowhere = [[star, { ...known['film, a star'], uReveal: 0 }], [star, { ...known['film, a star'], aMeta: [0, 0, 0, 1], uReveal: .4 }], [walk, { ...study['a star'], aVis: 0 }], [walk, { ...study['a chosen star in Explore'], aPosHi: [0, 0, 1] }], [walk, { ...study['a chosen star in Explore'], aPosHi: [0, 0, -9] }]];
  for (const [{ material }, values] of nowhere) { const { v } = point(material, values); assert.ok(v.gl_Position[0] > v.gl_Position[3]); for (const name of ['vBeacon', 'vDoc', 'vRing', 'vUnc', 'vMark']) if (material.vertexShader.includes(name)) assert.ok(Number.isFinite(v[name]), `${material.name}: ${name} is ${v[name]}`); }
});

// The same layer without the rings of its marks.
const bare = text => text.replace(/0\.76 \* vBeacon/g, '0.0').replace(/0\.72 \* vRing/g, '0.0').replace('15.0, 0.42)', '15.0, 0.0)');
// The ring alone: the light with it less the light without it. Its highest place, to a hundredth of a pixel around radius, and its mean one.
// The curve at rest is the mean of 13 frames and not smooth, so a coarse search would miss the top by as much as is asked here.
const ring = (name, values, rest, radius, dashes) => {
  const [on, off] = [layer(name), layer(name, bare)].map(one => { one.steady(); const light = point(one.material, values, rest); return rest ? settled(light) : light; });
  const at = (d, directions) => { let l = 0; for (let k = 0; k < directions; k++) { const w = 2 * Math.PI * (k + .5) / directions, x = d * Math.cos(w), y = d * Math.sin(w); l += on(x, y) - off(x, y); } return l / directions; };
  let top = 0, peak = 0, sum = 0, mean = 0;
  for (let i = -22; i <= 10; i++) { const d = radius + i / 100, l = at(d, dashes ? 48 : 24); if (l > top) [top, peak] = [l, d]; }
  for (let i = 0; i < 26; i++) { const d = i * on.size / 45, l = at(d, dashes ? 48 : 16); sum += d * l; mean += d * d * l; }
  return { peak, mean: mean / sum };
};

test('The ring of a mark keeps its radius when the picture comes to rest', () => {
  for (const [name, table, from, radius, sizes] of [
    ['starMat', known, 'film, a rotating star', .68, [6, 6.6]], ['starMat', known, 'film, on the list', .68, [6]], ['starMat', known, 'map, on the short list', .68, [4.8, 5.6]], ['starMat', known, 'map, unknown', .68, [4.8]],
    ['walkableMat', study, 'a chosen star', .66, [4.56, 5.2, 6.8]], ['walkableMat', study, 'an uncertain star', .78, [4.4]]
  ]) for (const size of sizes) {
    const right = sized(layer(name).material, table[from], size), [live, still] = [false, true].map(rest => ring(name, right, rest, radius * size / 2, from === 'an uncertain star')), of = `${from}, ${size} pixels`;
    assert.ok(Math.abs(live.peak / still.peak - 1) < .02, `${of}: the peak of the ring lies at ${live.peak.toFixed(2)} pixels in motion and at ${still.peak.toFixed(2)} at rest`);
    assert.ok(Math.abs(live.mean / still.mean - 1) < .025, `${of}: its mean radius is ${live.mean.toFixed(3)} and ${still.mean.toFixed(3)}`);
    assert.ok(Math.abs(live.peak / (radius * size / 2) - 1) < .04, `${of}: ${live.peak} of ${radius * size / 2}`);
  }
});

test('A mark with a ring keeps its light in motion and its look at rest', () => {
  for (const [name, table, from, sizes] of [
    ['starMat', known, 'film, a rotating star', [6, 6.6]], ['starMat', known, 'film, on the list', [6]], ['starMat', known, 'map, on the short list', [4.8, 5.6, 6.6]], ['starMat', known, 'map, unknown', [4.8, 6]],
    ['walkableMat', study, 'a chosen star', [4.56, 5.2, 6, 6.8]], ['walkableMat', study, 'an uncertain star', [3.2, 4.4, 5.4]]
  ]) for (const size of sizes) {
    const one = layer(name), right = sized(one.material, table[from], size); one.steady();
    const { v } = point(one.material, right), live = look(one.material, right), still = look(one.material, right, true), shown = look(one.material, right, true, frames, 4), of = `${from}, ${size} pixels, alpha ${v.vAlpha.toFixed(2)}`;
    assert.ok(v.vAlpha >= .85 && v.vAlpha <= 1, of);
    // From about six pixels on the four readings move together. At seven the mark is read once, as large marks always were.
    assert.ok(live.spread < (size < 6.1 ? Math.min(.04, .7 * still.spread) : still.spread), `${of}: ${live.spread}, ${still.spread} with one reading`);
    assert.ok(Math.abs(live.mean / still.mean - 1) < .012, `${of}: the light changed by ${live.mean / still.mean}`); assert.ok(live.peak / shown.peak > .97, `${of}: the peak is ${live.peak / shown.peak} of the one at rest`);
  }
});

test('The dashes of a small ring do not flicker, and its middle is always there', () => {
  for (const size of [3.2, 3.8, 4.4]) {
    const [on, off] = [layer('walkableMat'), layer('walkableMat', bare)], right = sized(on.material, study['an uncertain star'], size); on.steady(); off.steady();
    // How much of the ring changes when the picture comes to rest at the same place. A dash that is there or not changes all of it.
    let moved = 0, all = 0; for (const [u, v] of [[.04, .1], [.21, .54], [.37, .88], [.54, .29], [.71, .63], [.88, .96]]) {
      const [live, still] = [false, true].map(rest => { const [a, b] = [on, off].map(({ material }) => picture(material, right, rest, u, v, rest ? frames : [0, 0])); return new Map([...a].map(([k, l]) => [k, l - (b.get(k) ?? 0)])); });
      let change = 0, whole = 0; for (const k of new Set([...live.keys(), ...still.keys()])) { change += ((live.get(k) ?? 0) - (still.get(k) ?? 0)) ** 2; whole += (still.get(k) ?? 0) ** 2; } moved += Math.sqrt(change); all += Math.sqrt(whole);
    }
    assert.ok(all > 0 && moved / all < .65, `${size} pixels: ${moved / all} of the ring changes`);
  }
  // A direction from the middle to itself is no number on some cards.
  for (const size of [4.4, 9]) {
    const { material, steady } = layer('walkableMat'), right = sized(material, study['an uncertain star'], size); steady(); const { v } = point(material, right);
    const out = shader(material.fragmentShader, { atan: (y, x) => x || y ? Math.atan2(y, x) : NaN })({ ...uniforms(material), ...v, gl_PointCoord: [.5, .5] }); assert.ok(out?.gl_FragColor[0] > .5, `${size} pixels: the middle is missing`);
  }
});

test('The orbits are bands of one pixel around the whole circle', () => {
  const text = source['scene-solar'], start = text.indexOf('function makeOrbitGuides('), make = Function('T', 'PALETTE', 'steadyLine', 'drawn', 'OWN', `return ${text.slice(start, text.indexOf('\n}\n', start) + 2)}`)(T, { ivory: 0xf4efe2 }, steadyLine, drawn, OWN);
  const rings = [{ r: 3, tiltX: .2, tiltZ: -.1, alpha: .05 }, { r: 5, tiltX: 0, tiltZ: .3, alpha: .04 }], size = [1280, 800], eye = new T.PerspectiveCamera(50, 1.6, .01, 1e4);
  eye.position.set(1, 4, 12); eye.lookAt(0, 0, 0); eye.updateMatrixWorld();
  for (const [lunar, pieces] of [[true, 128], [false, 512]]) {
    const band = make(rings, lunar), { attributes: g, instanceCount } = band.geometry, vertex = shader(band.material.vertexShader), all = { ...uniforms(band.material), saltLineView: size, modelViewMatrix: eye.matrixWorldInverse, projectionMatrix: eye.projectionMatrix };
    assert.ok(band.isMesh && band.name === band.material.name && band.renderOrder < 0); assert.equal(band.geometry.boundingSphere?.radius, 5, 'the ball of the largest orbit'); assert.equal(instanceCount, 2); assert.equal(g.position.count, 4 * pieces);
    const at = (a, i) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k));
    for (const [k, { r }] of rings.entries()) { const ends = [];
      for (let i = 0; i < 4 * pieces; i++) { const { gl_Position: p, vAlpha } = vertex({ ...all, position: at(g.position, i), saltLineEnd: at(g.saltLineEnd, i), saltLineSide: at(g.saltLineSide, i), aOrbitX: at(g.aOrbitX, k), aOrbitZ: at(g.aOrbitZ, k) }); assert.ok(vAlpha >= 0 && vAlpha <= rings[k].alpha + 1e-6); ends.push([0, 1].map(c => (p[c] / p[3] * .5 + .5) * size[c])); }
      const middle = (i, j) => [(ends[i][0] + ends[j][0]) / 2, (ends[i][1] + ends[j][1]) / 2], turn = new T.Euler(rings[k].tiltX, 0, rings[k].tiltZ);
      for (let i = 0; i < pieces; i++) {
        const [a, b, next] = [middle(4 * i, 4 * i + 1), middle(4 * i + 2, 4 * i + 3), middle(4 * ((i + 1) % pieces), 4 * ((i + 1) % pieces) + 1)], w = 2 * Math.PI * i / pieces, p = new T.Vector3(r * Math.cos(w), 0, r * Math.sin(w)).applyEuler(turn).project(eye);
        // One pixel of line and half a pixel of soft edge on both sides. Each piece starts on the orbit, where the last one ends.
        assert.ok(Math.abs(Math.hypot(ends[4 * i][0] - ends[4 * i + 1][0], ends[4 * i][1] - ends[4 * i + 1][1]) - 2) < 1e-6); assert.ok(Math.hypot(b[0] - next[0], b[1] - next[1]) < .01, `piece ${i} of ${pieces} ends beside the next`);
        assert.ok(Math.hypot(a[0] - (p.x * .5 + .5) * size[0], a[1] - (p.y * .5 + .5) * size[1]) < .01)
      }
    }
  }
});

test('Evening out the galaxies changes only their vertex shader', () => {
  let gal; createSurveyField(new T.Group(), './', { even: material => { gal = material; } }).dispose();
  const { vertexShader, fragmentShader } = gal, values = text => text.match(/varying/g).length;
  evenPoints(gal, { light: 'vEnergy', core: .27 });
  assert.equal(gal.fragmentShader, fragmentShader);
  // The engine leaves the comments out.
  const code = text => text.replace(/\/\/[^\n]*/g, ' ');
  assert.ok(gal.vertexShader.includes(code(vertexShader).replace('void main()', 'void saltPointMain()')));
  assert.equal(values(gal.vertexShader), values(vertexShader));
  createSurveyField(new T.Group(), './', { even: evenPoints }).dispose();
  const plain = desiPoints(new Int16Array(6)).material, desi = desiPoints(new Int16Array(6), null, evenPoints).material;
  assert.equal(desi.fragmentShader, plain.fragmentShader);
  assert.ok(desi.uniforms.saltPointView && desi.vertexShader.includes('void saltPointMain()'));
});

test('Drawn as triangles, both layers keep their light even, and only once', () => {
  let gal; createSurveyField(new T.Group(), './', { even: material => { gal = evenPoints(material, { light: 'vEnergy', core: .27 }); } }).dispose();
  const field = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Int16Array(6), 3, true)), layers = [];
  const later = { aPacked: [Float32Array, 1], aShape: [Uint8Array, 4], aKs: [Uint8Array, 1], aPhoto: [Uint8Array, 4] };
  const drawn = [[new T.Points(field, gal), points => layers.push(attachPointTriangles(points, { extent: 600, maxDiameterPx: 168, later: Object.fromEntries(Object.entries(later).map(([k, [type, itemSize]]) => [k, { type, itemSize }])) }))]];
  for (const [points, attach] of drawn) attach(points);
  const deep = desiPoints(new Int16Array(6), (points, options) => layers.push(attachPointTriangles(points, options)), evenPoints);
  for (const { material: { vertexShader: text, uniforms } } of [gal && drawn[0][0], deep]) {
    const count = part => text.split(part).length - 1;
    // The size and the place that evenPoints has corrected are the ones that the triangle takes.
    assert.deepEqual(['void saltPointMain()', 'saltPointMain();', 'void saltMain()', 'saltMain();', 'void main()', 'saltDiameter*=saltWide/saltSigma', 'gl_PointSize'].map(count), [1, 1, 1, 1, 1, 1, 0]);
    assert.ok(text.indexOf('void saltPointMain()') < text.indexOf('void saltMain()') && text.indexOf('void saltMain()') < text.indexOf('void main()'));
    assert.ok(text.indexOf('max(saltDiameter,1.)/uSaltView') > text.indexOf('saltDiameter*=saltWide/saltSigma'));
    assert.ok(uniforms.saltPointView && uniforms.saltSettling === settling && uniforms.uSaltRows);
    // The other way round is refused. So is a second pass, which changes nothing.
    assert.throws(() => evenPoints(new T.ShaderMaterial({ blending: T.AdditiveBlending, vertexShader: text, fragmentShader: 'void main(){}' }), { light: 'vEnergy' }), TypeError);
  }
  const { material } = deep, before = material.vertexShader;
  evenPoints(material, { light: 'vEnergy', core: .295 });
  assert.equal(material.vertexShader, before);
  for (const layer of layers) layer.dispose();
  assert.ok(material.vertexShader.includes('void saltPointMain()') && !material.uniforms.uSaltRows);
});

test('The surveys work with and without steady points', t => {
  const seen = [], steady = (material, options) => { seen.push([material.name, ...Object.values(options)]); return material; };
  const layer = createSurveyField(new T.Group(), './', { steady, even: steady });
  t.after(() => layer.dispose());
  desiPoints(new Int16Array(6), null, steady);
  assert.deepEqual(seen, [['MCXC X-ray clusters', .15], ['Survey galaxies and quasars', 'vEnergy', [[.57, .252], [.43, .31]]], ['DESI DR1 BGS Bright galaxies', 'vEnergy', .295]]);
  createSurveyField(new T.Group(), './').dispose();
  assert.ok(desiPoints(new Int16Array(6)).isPoints);
});

test('Every layer of small points steps back to the same share of its light, also as triangles', () => {
  let gal; createSurveyField(new T.Group(), './', { even: material => { gal = evenPoints(material, { light: 'vEnergy', core: .27 }); } }).dispose();
  const byte = itemSize => ({ type: Uint8Array, itemSize }), layers = [], attach = (points, options) => layers.push(attachPointTriangles(points, options));
  attach(new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Int16Array(6), 3, true)), gal),
    { extent: 600, maxDiameterPx: 168, later: { aPacked: { type: Float32Array, itemSize: 1 }, aShape: byte(4), aKs: byte(1), aPhoto: byte(4) } });
  const real = new T.Scene(), sets = createStarSets(real, { sun: { x: 0, y: 0, z: 0 }, root: '' });
  assert.equal(real.children.length, 3);
  const share = .1, more = { textureLod: () => [.6, .4, .2, 1], log2: Math.log2 }, value = (type, k) => type === 'float' ? .4 + .1 * k : Array.from({ length: +type[3] }, (_, i) => .35 + .1 * k + .05 * i);
  const kinds = { 'the galaxies of the surveys': gal, 'the DESI galaxies': desiPoints(new Int16Array(6), attach, evenPoints).material,
    ...Object.fromEntries(real.children.map(({ name, material }) => [name, material])), ...Object.fromEntries(['starMat', 'walkableMat'].map(name => [name, layer(name).steady()])) };
  for (const [name, material] of Object.entries(kinds)) {
    // The renderer puts the defines and the sampler in. Here their values stand in the text.
    const fragmentShader = Object.entries(material.defines ?? {}).reduce((text, [word, value]) => text.replace(new RegExp(`\\b${word}\\b`, 'g'), value), material.fragmentShader).replaceAll('uniform sampler2D', 'uniform float');
    const receded = recedeFragment(fragmentShader), [full, dim] = [fragmentShader, receded].map(text => shader(text, more)), triangles = /vSaltAt/.test(fragmentShader);
    assert.equal(triangles, /galaxies/.test(name), name);
    assert.equal(receded.match(/void main\(\)/g).length, 1, name);
    const inputs = Object.fromEntries([...fragmentShader.replace(/\/\/[^\n]*/g, '').matchAll(/(?:varying|uniform)\s+(?:highp\s+)?(float|vec[234])\s+([\w\s,]+);/g)].flatMap(([, type, names]) => names.split(',').map((one, k) => [one.trim(), value(type, k)])));
    let lit = 0, gone = 0;
    for (let y = -1.2; y <= 1.2; y += .3) for (let x = -1.2; x <= 1.2; x += .15) {
      const at = { ...inputs, gl_PointCoord: [x * .5 + .5, y * .5 + .5], vSaltAt: [x, y], uSaltPresence: share }, a = full(at), b = dim(at);
      assert.equal(!a, !b, `${name}: the same pixels at ${x}, ${y}`);
      if (!a) { gone++; continue; }
      lit += a.gl_FragColor.slice(0, 3).some(part => part > 1e-3);
      a.gl_FragColor.forEach((part, i) => assert.ok(Math.abs(b.gl_FragColor[i] - part * (i < 3 ? share : 1)) <= 1e-12 * Math.max(1, part), `${name}: channel ${i} at ${x}, ${y}`));
    }
    assert.ok(lit > 20 && (gone > 20 || !triangles), `${name}: ${lit} lit, ${gone} gone`);
  }
  for (const one of [...layers, sets]) one.dispose();
});
