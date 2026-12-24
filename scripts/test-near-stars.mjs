// Run with node --test scripts/test-near-stars.mjs. No GPU is required.
// Every star can be reached down to 1.28 radii from its centre, whatever stage it stands on.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import * as T from 'three';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice(9), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createHypothesisStage } = await import('../src/scene-hypotheses.js');
const { closeGrain } = await import('../src/stellar-surface.js');
const { ALPHA_CEN_LANDMARK, ESA_CONTEXT } = await import('../src/esa-context.js');
const { SCALE_GIANTS_LANDMARK } = await import('../src/stage-scale-giants.js');
const { fitVerticalFov } = await import('../../salt-engine/engine/viewport.js');
const { setGlobalStarFilter } = await import('../src/star-assets.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

T.TextureLoader.prototype.load = (_url, done) => { const map = new T.Texture({ width: 2, height: 1 }); done?.(map); return map; };
const stage = await createHypothesisStage({ lean: true, load: async () => new T.Texture() });
after(() => stage.dispose());

const catalogue = JSON.parse(readFileSync(firstData('walkable_1914_public.json'), 'utf8')).stars;
const star = id => catalogue.find(s => s.source_id === id);
const G = star('5757591955950382720'), RED = star('2055081210519927552'), HOT = star('4659535360061544448'), PAIR = star('419404144874927104');
const study = (raw, stageType, more = {}) => ({ ...raw, id: `DR4_${raw.source_id}`, stageType, ...more, raw: { ...raw, stageType, ...more } });
const STUDY_STAGES = ['single-dip', 'repeated-dips', 'box-dip', 'complex-dips', 'long-fade', 'brightening',
  'dust-disk', 'ringed-companion', 'dust-cloud', 'plateau-eclipse', 'white-dwarf-debris', 'be-star-envelope', 'known-emission-star',
  'brightening-outburst', 'flare-star', 'eclipsing-binary', 'known-eclipsing-binary', 'exoplanet-transit', 'known-planet-candidate',
  'artefact-epsl', 'instrument-artefact', 'starspot-rotation', 'pulsating-star',
  'triple-system', 'quadruple-system', 'tilting-orbit', 'hot-companion', 'dust-ring', 'worlds-collide', 'breaking-planet', 'comet-swarm'];
const BINARIES = [
  { period_days: 0.33, g_depth: 0.47 }, { period_days: 2.2, g_depth: 0.7 }, { period_days: 40, g_depth: 0.2 }
];
const cases = [];
for (const type of STUDY_STAGES) for (const [name, raw] of [['G', G], ['red', RED], ['hot', HOT]]) cases.push([`${type} ${name}`, study(raw, type)]);
for (const more of BINARIES) cases.push([`binary ${more.period_days} d`, study(PAIR, 'eclipsing-binary', more)]);
cases.push(['the Sun', ESA_CONTEXT.find(item => item.stageType === 'solar-home')]);
const GIANTS = ['sun', 'rigel', 'antares', 'betelgeuse', 'vycma', 'stephenson2_18'];
for (const id of GIANTS) cases.push([id, SCALE_GIANTS_LANDMARK, id]);
for (const id of ['a', 'b', 'proxima']) cases.push([`Alpha Centauri ${id}`, ALPHA_CEN_LANDMARK, id]);

const SIZES = [[1440, 900], [800, 1000], [390, 844]];
const v = new T.Vector3(), eye = new T.Vector3();
let clock = 0;
/** Open a case and hold a zoom until the picture has settled. */
function visit(item, focus, [width, height], { phase = 0.5, filter = 'true', approach = true, still = true } = {}) {
  setGlobalStarFilter(filter);
  const camera = new T.PerspectiveCamera(40, width / height, .1, 1000);
  stage.setCase(item);
  if (focus) stage.setStageFocus(focus, { instant: true });
  const near = { camera };
  near.look = (zoom, seconds = 3, opts = {}) => {
    for (let i = 0; i < seconds * 15; i++) {
      clock += 1 / 15;
      stage.update(opts.phase ?? phase, clock, { camera, dimensions: { x: width, y: height }, still, orbitZoom: zoom, approach, ...opts });
    }
    return near.read();
  };
  near.read = () => {
    const asset = active();
    camera.getWorldPosition(eye);
    if (!asset) return { distance: eye.length(), pose: [...camera.position.toArray(), ...camera.quaternion.toArray()] };
    asset.body.updateWorldMatrix(true, false);
    asset.body.getWorldPosition(v);
    const outward = eye.clone().sub(v), distance = outward.length();
    const radius = asset.surfaceRadius(outward.normalize());
    return { distance, radius, radii: distance / radius, pose: [...camera.position.toArray(), ...camera.quaternion.toArray()], direction: v.clone().project(camera) };
  };
  // Angle between the centre of the star and a point of the picture.
  near.angle = (x, y) => {
    camera.fov = fitVerticalFov(camera.fov, camera.aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camera.getWorldPosition(eye);
    const line = new T.Vector3(x, y, 0.5).unproject(camera).sub(eye);
    return line.angleTo(active().body.getWorldPosition(v).sub(eye));
  };
  return near;
}
const active = () => stage.getApproachedStar();
const span = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));

test('Every star is reached down to 1.28 radii, on every stage and every screen', () => {
  for (const [name, item, focus] of cases) for (const size of SIZES) for (const phase of [0.1, 0.5, 0.8]) {
    const view = visit(item, focus, size, { phase });
    view.look(1, 0.5);
    const { radii, radius } = view.look(0, 4);
    const label = `${name}, ${size}, phase ${phase}`;
    assert.ok(Math.abs(radii / 1.28 - 1) < 0.01, `${label}: ${radii}`);
    assert.ok(view.camera.near < 0.7 * 0.28 * radius, `${label}: near plane ${view.camera.near}`);
    // The ground fills the lower part. Above it stands the edge of the star, with the sky in the upper corner of the picture.
    const edge = Math.asin(radius / view.read().distance);
    assert.ok(view.angle(0, -0.5) < edge, `${label}: ground`);
    assert.ok(view.angle(0, 0.97) > edge, `${label}: sky, ${view.angle(0, 0.97)} and ${edge}`);
  }
});

test('The height shrinks step by step without a jump, and the way out is the way in', () => {
  for (const [name, item, focus] of cases) {
    const view = visit(item, focus, SIZES[0], { phase: 0.3 });
    view.look(1, 1);
    const closest = stage.getClosestZoom(), steps = [];
    for (let z = 1.2; z > closest * 0.9; z *= Math.exp(-0.14)) steps.push(z);
    // A system of three or four stars, or one with a wide orbit, is seen whole from farther away, so the way down is a little longer.
    assert.ok(steps.length < (/^(triple-system|quadruple-system|tilting-orbit)/.test(name) ? 41 : 31), `${name} takes ${steps.length} notches`);
    // Frozen time and phase, so that only the zoom counts.
    const at = z => { clock += 1; return visitAt(view, z); };
    const down = steps.map(at), up = [...steps].reverse().map(at).reverse();
    // The camera rises and falls with a pulsating star, so its place depends on the moment as well.
    const beat = name.startsWith('pulsating') ? 0.5 : 0.02;
    for (let i = 0; i < steps.length; i++) assert.ok(span(down[i].pose, up[i].pose) < beat * down[i].radius, `${name} returns at zoom ${steps[i]}`);
    if (beat > 0.02) continue;
    let last = 1;
    for (let i = 1; i < steps.length; i++) {
      const share = (down[i].distance - down[i].radius) / (down[i - 1].distance - down[i - 1].radius);
      assert.ok(share <= 1.001 && share > 0.70, `${name}, step ${i}: ${share}`);
      if (i > 1 && i < steps.length - 1) assert.ok(Math.abs(share - last) < 0.14, `${name}, step ${i}: ${last} then ${share}`);
      last = share;
    }
  }
});
function visitAt(view, zoom) { return view.look(zoom, 2); }

test('Film and story keep the framed limits, and a covered disc keeps its distance', () => {
  for (const [name, item, focus] of cases) {
    const film = visit(item, focus, SIZES[0], { approach: false });
    const open = film.look(1, 2).distance, near = film.look(0, 3).distance;
    assert.equal(stage.getClosestZoom(), 0.48);
    assert.equal(stage.getTurnPace(), 1);
    assert.ok(near / open > 0.25, `${name}: ${near / open}`);
    const covered = visit(item, focus, SIZES[0], { filter: 'coronagraph' });
    const start = covered.look(1, 2).distance, held = covered.look(0, 4);
    assert.ok(held.radii > 1.7 && held.distance / start < 0.75, `${name}: ${held.radii} radii`);
    setGlobalStarFilter('true');
    assert.ok(Math.abs(covered.look(0, 5).radii / 1.28 - 1) < 0.01, `${name} comes back`);
  }
  setGlobalStarFilter('true');
});

test('Behind the disc of the coronagraph the view stays the one from outside', () => {
  const lit = name => { let n = 0; stage.root.traverse(o => { if (o.name !== name) return; let p = o; while (p && p.visible) p = p.parent; if (!p) n++; }); return n; };
  const [stream, ...rest] = [cases.find(([name]) => name === 'binary 0.33 d'), ...cases];
  for (const [name, item, focus] of [stream, ...rest]) {
    const view = visit(item, focus, SIZES[0], { filter: 'coronagraph' }), fade = stage.getNearFade();
    view.look(1, 2);
    const gas = lit('L1 Mass Transfer Stream');
    for (const zoom of [0.7, 0.6, 0.48, 0]) {
      const { radii } = view.look(zoom, 2), label = `${name}, zoom ${zoom}, ${radii} radii`;
      assert.equal(stage.isNearStar(), false, label);
      assert.deepEqual([fade.x, fade.y], [0, 1], label);
      assert.equal(stage.getTurnPace(), 1, label);
      assert.ok(stage.getComposePoint().length() < 1e-9, label);
      assert.equal(lit('L1 Mass Transfer Stream'), gas, label);
    }
    // Without the disc the way down opens, and with it the view goes back outside.
    setGlobalStarFilter('true');
    view.look(0, 5);
    assert.ok(stage.isNearStar() && fade.x > 0, `${name} opens`);
    setGlobalStarFilter('coronagraph');
    view.look(0, 5);
    assert.ok(!stage.isNearStar() && fade.x === 0 && stage.getTurnPace() === 1, `${name} closes`);
  }
  setGlobalStarFilter('true');
});

test('The rings of the first view of the giants fade with their own setting', async () => {
  // A stage of its own, because every later choice of a body links the rings again.
  const fresh = await createHypothesisStage({ lean: true, load: async () => new T.Texture() });
  try {
    const setting = m => {
      if (m.uniforms) return m.uniforms.uNearFade;
      const shader = { uniforms: {}, fragmentShader: 'void main() {}' };
      m.onBeforeCompile(shader);
      return shader.uniforms.uNearFade;
    };
    fresh.setCase(SCALE_GIANTS_LANDMARK);
    const lines = new Set();
    fresh.root.traverse(o => {
      if (!o.isLineLoop || !o.material.isLineBasicMaterial) return;
      let top = o; while (top && top.name !== 'Stage: scale-giants') top = top.parent;
      if (top && o.geometry.getAttribute('position').count > 100) lines.add(o.material);
    });
    assert.ok(lines.size > 0);
    for (const line of lines) assert.notEqual(setting(line).value, fresh.getNearFade());
  } finally { fresh.dispose(); }
});

test('Every material that blends colour already multiplied by its opacity fades in full', () => {
  let seen = 0;
  stage.root.traverse(o => {
    const m = o.material;
    if (!m?.isShaderMaterial || !m.transparent || !m.uniforms.uNearFade) return;
    if (m.blending !== T.CustomBlending || m.blendSrc !== T.OneFactor || m.blendDst !== T.OneMinusSrcAlphaFactor) return;
    seen++;
    assert.ok(m.premultipliedAlpha, m.name);
    assert.match(m.fragmentShader, /gl_FragColor \*= clamp/, m.name);
    // The flag changes nothing else: this chunk is the only shader text that reads it.
    assert.doesNotMatch(m.fragmentShader, /premultiplied_alpha_fragment/, m.name);
  });
  assert.ok(seen > 0);
});

test('Nothing is flown through: whatever comes close to the camera has faded', () => {
  for (const [name, item, focus] of cases) {
    const view = visit(item, focus, SIZES[0]);
    const setting = view.look(1, 1) && stage.getNearFade();
    assert.deepEqual([setting.x, setting.y], [0, 1], `${name} opens as before`);
    for (const zoom of [0.7, 0.4, 0.2, 0.1, 0]) {
      const { distance, radius } = view.look(zoom, 2), height = distance - radius;
      if (zoom < 0.7) assert.ok(setting.x * 0.08 * height + setting.y <= 0.01, `${name}, zoom ${zoom}`);
      assert.ok(setting.x * height + setting.y >= 1, `${name}, zoom ${zoom}: the ground stays`);
      assert.ok(view.camera.near < 0.45 * height);
    }
  }
  const kept = new Set();
  stage.root.traverse(obj => { if (obj.material?.uniforms?.uNearFade) kept.add(obj.material); });
  assert.ok(kept.size > 25, `${kept.size} materials fade`);
});

test('Turning slows with the height and the camera stays with the ground', () => {
  const spinning = study(G, 'starspot-rotation');
  const view = visit(spinning, null, SIZES[0]);
  view.look(1, 1);
  assert.equal(stage.getTurnPace(), 1);
  view.look(0, 4);
  assert.ok(stage.getTurnPace() < 0.12);
  // One twentieth of a turn of the star goes by and the ground below stays nearly the same.
  const under = () => { const a = active(); return a.body.worldToLocal(view.camera.getWorldPosition(new T.Vector3())).normalize(); };
  const before = under();
  for (let i = 0; i < 20; i++) view.look(0, 0.05, { phase: 0.5 + i * 0.0025 });
  assert.ok(under().angleTo(before) < 0.06, `${under().angleTo(before)} rad`);
  assert.ok(Math.abs(view.read().radii / 1.28 - 1) < 0.01);
  // Far out again it looks along the line of sight of the light curve.
  const home = visit(spinning, null, SIZES[0]).look(1, 1).pose;
  visit(spinning, null, SIZES[0]);
  const back = visit(spinning, null, SIZES[0]);
  back.look(0, 4);
  for (let i = 0; i < 20; i++) back.look(0, 0.05, { phase: 0.5 + i * 0.01 });
  assert.ok(span(back.look(1, 12).pose, home) < 0.02);
});

test('Dragging up lowers the view until it looks straight down, and dragging down raises it again', () => {
  const view = visit(study(G, 'single-dip'), null, SIZES[0]);
  view.look(1, 1);
  view.look(0, 4);
  const pace = stage.getTurnPace(), tilted = view.angle(0, 0), before = view.read().radii;
  view.look(0, 3, { orbitPitch: -1.9 * pace, orbitLook: -1.9 });
  // The star stands beside the card, so only its height in the picture tells the tilt.
  const { x, y } = view.read().direction;
  assert.ok(tilted > 0.6 && Math.abs(y) < 0.02 && Math.abs(x) < 0.6, `${tilted} then ${x}, ${y}`);
  assert.ok(Math.abs(view.read().radii - before) < 0.005);
  view.look(0, 3, { orbitPitch: 0, orbitLook: 0 });
  assert.ok(Math.abs(view.angle(0, 0) - tilted) < 0.02);
  // At the limit of the pitch a drag up still lowers the view.
  view.look(1, 3, { orbitPitch: -1.1, orbitLook: -1.1 });
  view.look(0, 4, { orbitPitch: -1.1, orbitLook: -1.1 });
  assert.ok(Math.abs(view.read().direction.y) > 0.5);
  view.look(0, 3, { orbitPitch: -1.1, orbitLook: -3 });
  assert.ok(Math.abs(view.read().direction.y) < 0.02);
  // On a small screen the free part keeps its middle where the star stood before the tilt.
  const phone = visit(study(G, 'single-dip'), null, SIZES[2]), studyLayout = { x: 0.5, y: 0.3, scale: 0.9, height: 0.4 };
  phone.look(1, 1, { studyLayout, pictureScale: 0.9 });
  assert.ok(stage.getComposePoint().length() < 1e-9);
  phone.look(0, 4, { studyLayout, pictureScale: 0.9 });
  const point = stage.getComposePoint().clone().project(phone.camera);
  assert.ok(Math.abs(point.x) < 0.1 && Math.abs(point.y) < 0.9, point.toArray().join());
});

test('A small layout keeps a star off the centre in its free part, all the way down', () => {
  // The same shift of the projection as composeStar() in the engine.
  const placed = (view, layout) => {
    const { camera } = view;
    camera.fov = fitVerticalFov(camera.fov, camera.aspect);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const m = camera.projectionMatrix.elements;
    m[0] *= layout.scale; m[5] *= layout.scale;
    const o = stage.getComposePoint().clone().project(camera);
    m[8] += o.x - (layout.x * 2 - 1); m[9] += o.y - (1 - layout.y * 2);
    return active().body.getWorldPosition(new T.Vector3()).project(camera);
  };
  for (const [size, studyLayout] of [[[390, 844], { x: 0.5, y: 0.3, scale: 0.9, height: 0.4 }], [[844, 390], { x: 0.25, y: 0.5, scale: 0.93, height: null }]]) {
    const opts = { studyLayout, pictureScale: studyLayout.scale };
    const usual = visit(study(G, 'single-dip'), null, size);
    usual.look(1, 1, opts); usual.look(0, 4, opts);
    const place = placed(usual, studyLayout);
    for (const more of BINARIES) for (const type of ['eclipsing-binary', 'known-eclipsing-binary']) for (const phase of [0, 0.25, 0.5, 0.75]) {
      const view = visit(study(PAIR, type, more), null, size, { phase }), label = `${type} ${more.period_days} d, ${size}, phase ${phase}`;
      view.look(1, 1, opts);
      view.look(0, 4, opts);
      const at = placed(view, studyLayout);
      assert.ok(Math.abs(at.x - place.x) < 0.12 && Math.abs(at.y - place.y) < 0.25 && at.z < 1, `${label}: ${at.toArray()} and ${place.toArray()}`);
      // On the way the star never leaves the picture either.
      for (const zoom of [0.6, 0.35, 0.2]) { view.look(zoom, 2, opts); const p = placed(view, studyLayout); assert.ok(Math.abs(p.x) < 1.6 && Math.abs(p.y) < 2.4 && p.z < 1, `${label}, zoom ${zoom}: ${p.toArray()}`); }
    }
  }
});

test('The camera keeps its height above a pulsating star, and the film keeps the picture from afar', () => {
  for (const [name, raw] of [['G', G], ['Mira', RED], ['hot', HOT]]) {
    const view = visit(study(raw, 'pulsating-star'), null, SIZES[0]);
    view.look(1, 1); view.look(0, 4);
    const u = active().bodyMat.uniforms, heights = [];
    for (let i = 0; i < 40; i++) {
      const { distance } = view.look(0, 0.5, { phase: (i % 20) / 20 }), scale = active().body.getWorldScale(new T.Vector3()).x;
      heights.push(distance / scale / (1 + u.uPulseAmp.value * Math.sin(u.uPulsePhase.value)));
    }
    assert.ok(Math.min(...heights) > 1.27 && Math.max(...heights) < 1.45, `${name}: ${Math.min(...heights)} to ${Math.max(...heights)}`);
    assert.ok(u.uNear.value > 0.9);
    visit(study(raw, 'pulsating-star'), null, SIZES[0], { approach: false }).look(0, 3);
    assert.equal(u.uNear.value, 0);
  }
  const solar = readFileSync(new URL('../src/scene-solar.js', import.meta.url), 'utf8');
  assert.match(solar, /sun\.closeUp = lastFree;/);
});

test('Jupiter beside the Sun fades with the other bodies for comparison and stays whole as a subject', () => {
  let asset, scene;
  const find = () => { const all = []; scene.traverse(o => { if (o.isMesh && o.material.name === 'Giants 4K Jupiter') all.push(o); }); return all; };
  const view = visit(SCALE_GIANTS_LANDMARK, 'sun', SIZES[0]);
  view.look(1, 1); view.look(0, 4);
  asset = active(); scene = asset.root; while (scene.parent) scene = scene.parent;
  const fades = find().map(o => o.material.uniforms.uNearFade);
  assert.ok(fades.length > 1 && fades.every(share => share && share === fades[0]), 'one share for the material');
  const others = []; scene.traverse(o => { if (o.material?.uniforms?.uNearFade) others.push(o.material.uniforms.uNearFade); });
  assert.ok(new Set(others).size > 1, 'the rest of the stage has its own share');
  assert.ok(fades[0].value.y < 0.01, `${fades[0].value.y}`);
  view.look(1, 4);
  assert.ok(fades[0].value.y > 0.99);
});

test('The gas between two close stars fades on the way down and is back in the framed view', () => {
  for (const more of BINARIES.slice(0, 2)) {
    const view = visit(study(PAIR, 'eclipsing-binary', more), null, SIZES[0]);
    let scene, stream;
    const light = () => stream.visible ? stream.material.uniforms.uOpacity.value : 0;
    view.look(1, 1);
    scene = active()?.root ?? null; while (scene?.parent) scene = scene.parent;
    scene.traverse(o => { if (o.name === 'L1 Mass Transfer Stream' && (!stream || o.visible)) stream = o; });
    const framed = light();
    assert.ok(framed > 1, `${more.period_days} d: ${framed}`);
    view.look(0, 4);
    assert.equal(light(), 0);
    view.look(1, 4);
    assert.equal(light(), framed);
  }
});

test('The bare star of an open question can be approached like any other and shows no cause on the way', () => {
  // "Judge for yourself" hides whatever stands in front of the star until the last answer.
  for (const type of ['single-dip', 'box-dip', 'long-fade', 'complex-dips']) for (const bare of [false, true]) {
    const view = visit(study(G, type), null, SIZES[0]);
    view.look(1, 1, { bare });
    let scene = active().root; while (scene.parent) scene = scene.parent;
    const covers = () => {
      let n = 0;
      scene.traverse(o => { if (!/silhouette/i.test(o.material?.name ?? '')) return; let p = o; while (p && p.visible) p = p.parent; if (!p) n++; });
      return n;
    };
    if (bare) assert.equal(covers(), 0, type); else assert.ok(covers() > 0, type);
    for (const zoom of [0.6, 0.3, 0]) { view.look(zoom, 3, { bare }); if (bare) assert.equal(covers(), 0, `${type}, zoom ${zoom}`); }
    assert.ok(Math.abs(view.read().radii / 1.28 - 1) < 0.01, `${type}: ${view.read().radii}`);
  }
});

test('Alpha Centauri has cells of its measured temperatures and radii', () => {
  for (const [id, kelvin, radius] of [['a', 5790, 1.2175], ['b', 5260, 0.8591], ['proxima', 3050, 0.141]]) {
    visit(ALPHA_CEN_LANDMARK, id, SIZES[0]).look(0, 3);
    const { share, strength, soft } = closeGrain(kelvin, radius);
    assert.deepEqual(active().bodyMat.uniforms.uGrain.value.toArray(), [share, strength, soft], id);
  }
});

test('A change of the body goes on from the same place', () => {
  const view = visit(ALPHA_CEN_LANDMARK, 'a', SIZES[0], { still: false });
  view.look(1, 2);
  view.look(0, 4);
  for (const next of ['pb', 'b', 'full']) {
    const from = view.camera.position.clone();
    stage.setStageFocus(next);
    const moved = [];
    for (let i = 0; i < 4; i++) { clock += 0.001; stage.update(0.5, clock, { camera: view.camera, dimensions: { x: 1440, y: 900 }, orbitZoom: 0.95 }); moved.push(view.camera.position.distanceTo(from)); }
    assert.ok(moved.at(-1) < 0.1, `${next}: ${moved}`);
    view.look(0, 5);
  }
  // Two views without a surface to reach.
  stage.setStageFocus('pb');
  view.look(1, 4);
  assert.equal(stage.getClosestZoom(), 0.48);
});

test('Wheel, pinch and keys share one limit, and the way past the star starts there', () => {
  const code = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const cut = (first, after) => { const i = code.indexOf(first); assert.ok(i > 0, first); return code.slice(i, code.indexOf(after, i) + after.length); };
  const tracks = [], hud = { setPhaseTrackState: on => tracks.push(on) };
  const make = (views, film, orbit) => new Function('hypotheses', 'caseFromFilm', 'caseOrbit', 'hud', `let caseAutoTrack = true; const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    ${cut('  const caseNear = ', ';\n')} ${cut('  const zoomCase = ', '\n  };\n')} return { zoomCase, caseNear, get tracks() { return caseAutoTrack; } };`)(views, film, orbit, hud);
  const orbit = { tZoom: 1 }, views = { closest: 0.1, getClosestZoom() { return this.closest; } };
  const free = make(views, false, orbit);
  // A slow pinch changes the distance by less than one per cent for each event.
  free.zoomCase(1, 3.6);
  assert.ok(free.tracks && !tracks.length);
  free.zoomCase(0.995, 3.6);
  assert.ok(!free.tracks && tracks.length === 1 && tracks[0] === false, 'the automatic camera lets go');
  for (let i = 0; i < 40; i++) free.zoomCase(Math.exp(-0.14), 3.6);
  assert.equal(orbit.tZoom, 0.1);
  // The coronagraph holds the camera further out. The first notch out moves at once, and the wish to be near is kept until then.
  views.closest = 0.5;
  assert.equal(orbit.tZoom, 0.1);
  free.zoomCase(Math.exp(0.14), 3.6);
  assert.ok(Math.abs(orbit.tZoom - 0.5 * Math.exp(0.14)) < 1e-12);
  assert.equal(make(views, true, orbit).caseNear(), 0.48, 'the film keeps its limit');
  assert.equal(make(null, false, orbit).caseNear(), 0.48);
  assert.equal(code.match(/zoomCase\(/g).length, 3, 'one call for each kind of input');
  assert.ok(!/caseOrbit\.tZoom = clamp\([^;]*0\.48/.test(code));
  assert.match(code, /caseOrbit\.zoom <= \(dwell \? nearest \* 1\.08 : 0\.58\)/);
  assert.match(code, /still: reduced, approach: false/);
});

test('No fragment shader reads a matrix that three.js declares for the vertex shader only', async () => {
  // Such a program does not compile. Its part of the picture is missing, and only the console of the browser says so.
  const { readdir, readFile } = await import('node:fs/promises'), src = new URL('../src/', import.meta.url);
  let seen = 0;
  for (const name of (await readdir(src)).filter(name => name.endsWith('.js'))) {
    const text = await readFile(new URL(name, src), 'utf8');
    for (const [, body] of text.matchAll(/fragmentShader:\s*(?:\/\*[^*]*\*\/\s*)?`([^`]*)`/g)) {
      seen++;
      for (const matrix of ['modelMatrix', 'modelViewMatrix', 'projectionMatrix', 'normalMatrix']) {
        if (new RegExp(`\\b${matrix}\\b`).test(body.replace(/\/\/.*/g, ''))) assert.match(body, new RegExp(`uniform mat[34] ${matrix};`), `${name}: ${matrix} in a fragment shader`);
      }
    }
  }
  assert.ok(seen > 100, `${seen} shaders`);
});
