// Run from the app directory with node --test scripts/test-stellar-surfaces.mjs.
// This exercises the CPU paths and material bindings without a canvas or graphics context.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstData } from './first-catalogue.mjs';
import { registerHooks } from 'node:module';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { colourAt, generateStellarSurface as generate, granuleShare, isActiveNucleus, lookupTeffBc, scatteredSpots, writeStellarPoint,
  closeGrain, describeStellarSurface, stellarSurfaceSource } from '../src/stellar-surface.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!['/saltkit/engine/math.js', '/saltkit/engine/stellar.js', '/saltkit/engine/stellar-pose.js'].includes(name)) return next(name, context);
    return { url: new URL('../../salt-engine/engine/' + name.split('/').at(-1), import.meta.url).href, shortCircuit: true };
  }
});
const { makeStarAsset, classifyStarProfile, estimateStarPhysics, applyCanonicalSun, setGlobalStarFilter,
  makeRingedCompanion } = await import('../src/star-assets.js');
const { thermalTint, C2 } = await import('../src/thermal-colour.js');
const { STAR_COLOURS, starTint } = await import('../src/star-colours.js');
const { displayColour, spectrumToXYZ, SOURCES } = await import('./measure-star-colours.mjs');
hooks.deregister();
const json = name => JSON.parse(readFileSync(firstData(name)));
const manifest = json('manifest.json');
const { stars } = json(manifest.walkableFile);
const get = key => stars.find(s => s.showcase_index === key);
const solar = Object.freeze({ id: 'SUN', isHome: true, bp_rp: 0.82, abs_g: 4.67 });

test('All catalogue rows keep their evidence and reproduce the same surface in a scene wrapper', () => {
  assert.equal(manifest.doiUrl, 'https://doi.org/10.5281/zenodo.25384688');
  const seeds = new Set();
  const totals = { colour: 0, temperature: 0, radius: 0, rotation: 0, young: 0, nuclei: 0 };
  for (const row of stars) {
    const s = Object.freeze(row);
    const surface = generate(s);
    const { observed, estimated, model } = surface;
    const wrapped = { raw: s, stageType: s.stage_type };
    assert.deepEqual(generate(wrapped), surface);
    assert.equal(observed.bpRp, s.bp_rp);
    assert.equal(estimated.ageGyr, null);
    assert.equal(model.kind === 'unresolved', isActiveNucleus(s));
    assert.equal(estimateStarPhysics(wrapped).rSun, estimated.radiusSolar);
    if (Number.isFinite(observed.bpRp)) totals.colour++;
    if (Number.isFinite(estimated.temperatureK)) totals.temperature++;
    if (Number.isFinite(estimated.radiusSolar)) totals.radius++;
    if (observed.rotationTable) totals.rotation++;
    if (observed.youngCandidate) totals.young++;
    if (isActiveNucleus(s)) totals.nuclei++;
    seeds.add(model.seed);
    assert.ok(!JSON.stringify(surface).includes(s.source_id));
    for (const n of Object.values(model).flat()) if (typeof n === 'number') assert.ok(Number.isFinite(n));
    for (const floor of model.limbRGB) {
      let last = 0;
      for (let i = 0; i <= 16; i++) {
        const mu = i / 16;
        const limbLaw = 1 - (1 - floor) * (1 - mu) * (1 - model.limbCurve * mu);
        const intensity = limbLaw * (1 - 0.63 * model.radiative * (1 - mu) ** 2);
        assert.ok(intensity > last && intensity <= 1);
        last = intensity;
      }
    }
  }
  assert.equal(seeds.size, 1915);
  assert.deepEqual(totals, { colour: 1915, temperature: 1913, radius: 1686, rotation: 304, young: 6, nuclei: 2 });
});

test('Hot surfaces retain their limb contrast and luminous peaks roll off without clipping a channel', () => {
  for (const row of [get(19), stars.find(s => s.simbad_types === 'WD*')]) {
    const { model } = generate(row);
    const mu = Math.sqrt(1 - 0.93 ** 2);
    const ratio = (1 - (1 - model.limbRGB[1]) * (1 - mu) * (1 - model.limbCurve * mu)) *
      (1 - 0.63 * model.radiative * (1 - mu) ** 2);
    assert.ok(ratio > 0.40 && ratio < 0.60);
  }
  // The fragment shader scales all three channels by this one brightness ratio.
  let last = 0;
  for (const peak of [0.1, 0.45, 1, 2.1, 2.11, 3, 5, 10, 20, 100]) {
    const excess = Math.max(0, peak - 2.1);
    const scale = 1 - excess ** 2 / ((2.5 + excess) * Math.max(1, peak));
    assert.ok(scale > 0 && scale <= 1);
    assert.ok(peak * scale > last && peak * scale < 4.6);
    if (peak <= 2.1) assert.equal(scale, 1);
    last = peak * scale;
  }
});

test('Stable string identifiers, separate companion models and in-place point colours', () => {
  const a = { source_id: String(2n ** 53n), bp_rp: 0.82, abs_g: 4.67 };
  const b = { ...a, source_id: String(2n ** 53n + 1n) };
  const host = generate(a), other = generate(b);
  assert.notEqual(host.model.seed, other.model.seed);
  assert.deepEqual(host.estimated, other.estimated);
  assert.throws(() => generate({ source_id: Number.MAX_SAFE_INTEGER + 1 }), /strings/);
  const companion = generate(a, { isCompanion: true, bpRpOverride: -0.15 });
  assert.deepEqual(companion.observed, host.observed);
  assert.deepEqual(companion.estimated, host.estimated);
  assert.notEqual(companion.model.seed, host.model.seed);
  assert.ok(companion.model.radiative > host.model.radiative);
  const pixels = new Float32Array(9).fill(-1);
  assert.equal(writeStellarPoint({ raw: a }, pixels, 3), pixels);
  assert.deepEqual(pixels, new Float32Array([-1, -1, -1, 1, 0.90, 0.68, -1, -1, -1]));
  for (const c of [-10, -0.2, 0, 0.8, 3.9, NaN, undefined]) {
    const rgb = writeStellarPoint({ bp_rp: c }, []);
    assert.ok(rgb.every(q => q >= 0 && q <= 1));
  }
});

test('Brief reading notes follow the evidence and link to a public source', () => {
  for (const s of [solar, ...stars]) {
    const text = describeStellarSurface(s);
    if (isActiveNucleus(s)) {
      assert.equal(text, '');
      assert.equal(stellarSurfaceSource(s), null);
      continue;
    }
    const { label, url } = stellarSurfaceSource(s);
    assert.ok(text && text.length <= 220 && label);
    assert.equal(new URL(url).protocol, 'https:');
    assert.doesNotMatch(text + label, /[<>:;\u2010-\u2015]|\b(?:NaN|undefined|we|us|our)\b/i);
    assert.equal(describeStellarSurface({ raw: s }), text);
  }
  for (const empty of [null, {}, { isContext: true, bp_rp: 1.5 }]) {
    assert.equal(describeStellarSurface(empty), '');
    assert.equal(stellarSurfaceSource(empty), null);
  }
  assert.match(describeStellarSurface(get(20)), /spot/);
  assert.match(describeStellarSurface(get(10)), /cool star/);
  assert.match(describeStellarSurface(get(19)), /hot surface/);
});

test('Only cool and very extended stars show a few large cells', () => {
  // Trampedach et al. (2013), equation for the typical granule: about 1.35 Mm for the Sun.
  assert.ok(Math.abs(granuleShare(5772, 1) * 695.7 - 1.35) < 0.02);
  const star = (bp_rp, abs_g) => generate({ id: 'cells', bp_rp, abs_g }).model;
  const warm = star(0.611, -2.195), clump = star(1.2, 0.4), tip = star(2.0, -2.5), red = star(2.35, -5.28);
  assert.ok(warm.giantMix < 0.05 && clump.giantMix < 0.05);
  assert.ok(tip.giantMix > 0.9 && red.giantMix > 0.9);
  assert.ok(red.granuleScale < tip.granuleScale && tip.granuleScale < 1.0 && clump.granuleScale > 1.4);
  // The pattern repeats 16 times across the disc at scale 1. The width drawn matches the calculated one.
  for (const [bp_rp, abs_g] of [[2.0, -2.5], [2.6, -2.0], [2.35, -5.28], [3.4, -2.8]]) {
    const { estimated, model } = generate({ id: 'cells', bp_rp, abs_g });
    const width = granuleShare(estimated.temperatureK, estimated.radiusSolar) / 2;
    assert.ok(Math.abs(1 / (16 * model.granuleScale) / width - 1) < 0.08);
  }
  for (let bp = -0.4; bp < 3.4; bp += 0.1) for (let g = -8; g < 12; g += 0.5) {
    const m = star(bp, g);
    assert.ok(m.granuleScale > 0.18 && m.granuleScale < 2.4 && m.giantMix >= 0 && m.giantMix <= 1);
  }
});

test('A red dwarf carries many small spots at all latitudes', () => {
  // Barnes et al. (2015): Doppler images of GJ 791.2A show spots at a range of latitudes that cover about 3 per cent.
  // The soft edge of a drawn spot takes about half of its area here.
  let cover = 0, north = 0, high = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const spots = scatteredSpots(seed);
    assert.equal(spots.length, 12);
    assert.deepEqual(scatteredSpots(seed), spots);
    for (const [latitude, , radius] of spots) {
      assert.ok(Math.abs(latitude) < 67 && radius >= 0.1 && radius <= 0.24);
      cover += (1 - Math.cos(radius)) / 2 / 200;
      north += (latitude > 0) / 2400;
      high += (Math.abs(latitude) > 45) / 2400;
    }
  }
  assert.ok(cover > 0.03 && cover < 0.08, `${cover}`);
  assert.ok(Math.abs(north - 0.5) < 0.05 && high > 0.15);

  const dwarf = { id: 'dwarf', bp_rp: 2.3, abs_g: 9.6 };
  const { model } = generate(dwarf);
  assert.deepEqual(model.spotMap, scatteredSpots(model.seed));
  // Below the level that starts flares.
  assert.ok(model.spotActivity >= 0.62 && model.spotActivity < 0.65);
  for (const other of [{ ...dwarf, abs_g: -2 }, { ...dwarf, bp_rp: 0.82, abs_g: 4.7 }, { ...dwarf, distUncertain: true }, solar]) {
    assert.equal(generate(other).model.spotMap, null);
  }
});

test('A carbon star without a distance gets the cells of a giant, never a size', () => {
  const base = { id: 'red', bp_rp: 2.285, distUncertain: true };
  const plain = generate(base), carbon = generate({ ...base, simbad_types: 'V*|C*' });
  assert.equal(plain.model.giantMix, 0);
  assert.ok(carbon.model.giantMix > 0.9 && carbon.model.granuleScale < 0.6);
  assert.equal(carbon.estimated.radiusSolar, null);
  assert.equal(carbon.model.bulgeAmp, 0);
});

test('Uncertain size, activity hints and event periods remain separate', () => {
  const base = { id: 'example', bp_rp: 1.24, abs_g: 4.60 };
  const quiet = generate(base), giant = generate({ ...base, abs_g: -2 });
  assert.ok(giant.model.granuleScale < quiet.model.granuleScale);
  assert.ok(giant.model.flowSpeed < quiet.model.flowSpeed && giant.model.bulgeAmp > 0);
  assert.deepEqual(generate({ ...base, n_rot: 30, period_d: 1.7, g_depth: 0.6 }), quiet);
  const hint = { ...base, dr4_special_tables: 'vari_rotation_modulation' };
  assert.ok(generate(hint).model.spotActivity > quiet.model.spotActivity);
  assert.equal(generate({ ...hint, is_artefact: true }).model.spotActivity, quiet.model.spotActivity);
  assert.equal(isActiveNucleus({ dr4_special_tables: 'vari_agn_extra' }), false);
  assert.equal(generate({ abs_g: 1 }).estimated.temperatureK, null);
  assert.equal(estimateStarPhysics({ abs_g: 1 }).teff, null);
  assert.equal(estimateStarPhysics({ raw: { abs_g: 1 }, bp_rp: 0.90 }).rSun, null);
  for (const condition of [{ distUncertain: true }, { has_acc: true }, { lmc_smc_region: 'LMC' },
    { parallax: -1 }, { parallax: 0.2, parallax_error: 0.05 }]) {
    const s = generate({ ...base, abs_g: -2, ...condition });
    assert.equal(s.estimated.radiusSolar, null);
    assert.equal(s.model.giantMix, 0);
    assert.equal(s.model.bulgeAmp, 0);
  }
  const compact = classifyStarProfile(stars.find(s => s.simbad_types === 'WD*'));
  assert.ok(compact.radiative > 0.9 && compact.spotActivity === 0);
});

function tracker(t) {
  const pool = [];
  t.after(() => {
    setGlobalStarFilter('true');
    for (const item of pool.reverse()) item.dispose();
  });
  return { track: item => { pool.push(item); return item; }, count: () => pool.length };
}

function checkBindings(material) {
  for (const stage of ['vertexShader', 'fragmentShader']) {
    const code = material[stage].replace(/\/\/[^\n]*/g, '');
    const declared = new Set();
    for (const [, name] of code.matchAll(/uniform\s+(?:highp\s+)?\w+\s+(\w+)/g)) {
      assert.ok(material.uniforms[name], material.name + ' missing ' + name);
      declared.add(name);
    }
    for (const name of code.match(/\bu[A-Z]\w*/g) || []) {
      assert.ok(declared.has(name), material.name + ' ' + stage + ' has no declaration for ' + name);
    }
    for (const [, lo, hi] of code.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) {
      assert.ok(Number(lo) < Number(hi), material.name + ' reversed smoothstep');
    }
  }
  for (const [, type, name] of material.fragmentShader.matchAll(/varying\s+(\w+)\s+(\w+)/g)) {
    assert.ok(material.vertexShader.includes('varying ' + type + ' ' + name + ';'));
  }
}

test('Reusable materials preserve typed data, filters, body rotation and local time', t => {
  const { track, count } = tracker(t);
  const first = makeStarAsset({ track, lean: true });
  const second = makeStarAsset({ track, lean: true });
  const camera = new PerspectiveCamera(38, 1.5, 0.01, 100);
  camera.position.set(0, 0, 7);
  const u = first.bodyMat.uniforms;
  assert.equal(first.body.geometry, second.body.geometry);
  assert.equal(u.uField.value, second.bodyMat.uniforms.uField.value);
  assert.equal(u.uCycle, first.loopsMat.uniforms.uCycle);
  first.root.traverse(node => { if (node.material) checkBindings(node.material); });
  assert.throws(() => checkBindings({ ...first.bodyMat, vertexShader: first.bodyMat.vertexShader,
    fragmentShader: first.bodyMat.fragmentShader + '\nfloat stale = uTime * uFlowSpeed;' }), /no declaration/);
  const baseline = count(), original = first.body.material;
  for (const row of stars) first.applyCase(row);
  assert.equal(count(), baseline);
  assert.equal(first.body.material, original);
  const profile = first.applyCase(get(20));
  const savedSpot = profile.spots[0].clone();
  first.body.rotation.y = 0.25;
  first.update(1.0, camera, 720);
  const firstFrame = u.uCycle.value.clone();
  const originalScale = u.uGranuleScale.value;
  assert.ok(u.uEye.value.distanceTo(new Vector3(0, 0, 7).applyQuaternion(first.body.quaternion.clone().invert())) < 1e-10);
  first.update(3.0, camera, 720);
  assert.ok(!u.uCycle.value.equals(firstFrame));
  first.update(1.0, camera, 1080);
  assert.ok(u.uCycle.value.equals(firstFrame));
  assert.equal(u.uGranuleScale.value, originalScale);
  for (const mode of ['halpha', 'coronagraph', 'true']) {
    setGlobalStarFilter(mode);
    first.update(1.0, camera, 720);
    assert.ok(u.uCycle.value.equals(firstFrame));
    assert.ok(u.uSpots.value[0].equals(savedSpot));
    // In visible light the glare hides the corona. The other two views show it, and visible light has its glare instead.
    assert.deepEqual([first.corona.visible, first.glint.visible], mode === 'true' ? [false, true] : [true, first.glint.visible], mode);
  }
  first.applyCase(get(10));
  assert.ok(profile.spots[0].equals(savedSpot));
  first.applyCase(solar);
  applyCanonicalSun(first, { near: 0.1 });
  const scale = u.uGranuleScale.value;
  applyCanonicalSun(first, { near: 1 });
  assert.equal(u.uGranuleScale.value, scale);
  // Only the Sun shows the measured maps, and every view of it shares them.
  assert.equal(u.uSun.value, 1);
  assert.equal(u.uSunMap, second.bodyMat.uniforms.uSunMap);
  assert.equal(u.uSpotActivity.value, 0);
  first.applyCase(get(20));
  assert.equal(u.uSun.value, 0);
  for (const s of stars.filter(isActiveNucleus)) {
    assert.equal(first.applyCase(s).physics.teff, null);
    for (const mode of ['halpha', 'coronagraph', 'true']) {
      setGlobalStarFilter(mode);
      first.update(0, camera, 720);
      assert.ok(first.glint.visible && !first.body.visible && !first.corona.visible && !first.loops.visible);
    }
  }
  first.applyCase(get(20));
  first.update(0, camera, 720);
  assert.ok(first.body.visible && first.glintMat.uniforms.uPointScale.value === 0);
});

test('Visible light at the disc edge responds to a change in extinction in the same frame', t => {
  const { track } = tracker(t);
  const asset = makeStarAsset({ track, lean: true });
  const camera = new PerspectiveCamera(38, 1.5, 0.01, 100);
  camera.position.set(0, 0, 7);
  const limb = asset.bodyMat.uniforms.uLimbGlow.value;
  const halo = asset.coronaMat.uniforms;
  for (const row of [get(19), stars.find(s => s.simbad_types === 'WD*'), solar]) {
    asset.applyCase(row);
    asset.update(1.0, camera, 720);
    halo.uIntensity.value = 1;
    halo.uTransmitTint.value.setRGB(1, 1, 1);
    asset.body.onBeforeRender();
    const open = limb.clone();
    assert.ok(open.r > 0 && open.g > 0 && open.b > 0);
    // A scene can set foreground extinction after updating the stellar orbit.
    for (const amount of [1, 0.3, 0, 1]) {
      halo.uIntensity.value = amount;
      halo.uTransmitTint.value.setRGB(1, 0.8, 0.6);
      asset.body.onBeforeRender();
      assert.equal(limb, asset.bodyMat.uniforms.uLimbGlow.value);
      const share = { r: 1, g: 0.8, b: 0.6 };
      for (const channel of ['r', 'g', 'b']) assert.ok(Math.abs(limb[channel] - open[channel] * amount * share[channel]) < 1e-12);
    }
  }
});

test('Glare and occulting disc keep to the edge of a star anywhere in the picture', t => {
  const { track } = tracker(t);
  t.after(() => setGlobalStarFilter('true'));
  const parent = new Group(), asset = makeStarAsset({ track, lean: true, radius: 1.7 });
  parent.rotation.set(0.4, -1.1, 0.3);
  parent.add(asset.root);
  applyCanonicalSun(asset);
  const camera = new PerspectiveCamera(75, 1.6, 0.01, 200), point = new Vector3(), centre = new Vector3();
  camera.rotation.set(0.2, 0.5, -0.7);
  for (const mode of ['true', 'coronagraph']) for (const place of [[0, 0, -9], [8, 3, -9], [-12, -6, -9], [2, -6, -7]]) {
    setGlobalStarFilter(mode);
    camera.updateMatrixWorld();
    parent.position.set(...place).applyQuaternion(camera.quaternion);
    parent.updateMatrixWorld(true);
    asset.update(1, camera, 720);
    parent.updateMatrixWorld(true);
    asset.body.onBeforeRender();
    asset.root.getWorldPosition(centre);
    const quad = mode === 'true' ? asset.glint : asset.root.children.find(m => /Occult/.test(m.name));
    // The outer edge of the disc of a sphere is the sine of its radius over its distance.
    const wanted = Math.asin(1.7 * asset.bodyMat.uniforms.uOblateXZ.value / centre.length());
    const edge = mode === 'true' ? Math.sqrt(asset.glintMat.uniforms.uLimb.value.x) : 0;
    const angles = Array.from({ length: 16 }, (_, i) => {
      const turn = i / 8 * Math.PI, size = edge || 1;
      return quad.localToWorld(point.set(Math.cos(turn) * size, Math.sin(turn) * size, 0)).angleTo(centre);
    });
    if (edge) for (const angle of angles) assert.ok(Math.abs(angle / wanted - 1) < 0.002, `${mode} ${place}: ${angle} against ${wanted}`);
    else assert.ok(Math.max(...angles) / Math.min(...angles) < 1.0001 && Math.min(...angles) > wanted, `${mode} ${place}`);
  }
});

test('The glare begins at the outline of a flattened star from every side', t => {
  const { track } = tracker(t);
  const root = new Group(), asset = makeStarAsset({ track, lean: true, radius: 1.3, oblateXZ: 1.17, oblateY: 0.86 });
  root.rotation.set(0.3, 0.2, -0.6);
  root.add(asset.root);
  const u = asset.bodyMat.uniforms, limb = asset.glintMat.uniforms.uLimb.value, at = asset.glintMat.uniforms.uLimbAt.value, point = new Vector3(), way = new Vector3(), eye = new Vector3();
  // limbDistance() of the shader.
  const distance = (x, y) => {
    const a = x * limb.w - y * limb.z, b = x * limb.z + y * limb.w, r2 = x * x + y * y;
    const p = limb.x + limb.y - r2, c = limb.x * limb.y - a * a * limb.y - b * b * limb.x;
    return Math.sqrt(Math.max(1 + (Math.sqrt(Math.max(p * p - 4 * c, 0)) - p) / (limb.x + limb.y), 1));
  };
  const camera = new PerspectiveCamera(40, 1.5, 0.01, 500);
  for (const place of [[0, 0, 40], [0, 4, 0.01], [2.5, 2, -1.8], [-30, 4, 22]]) {
    camera.position.set(...place);
    camera.lookAt(0, 0, 0);
    root.updateMatrixWorld(true);
    asset.update(1, camera, 720);
    assert.ok(u.uOblateXZ.value > u.uOblateY.value * 1.2);
    root.updateMatrixWorld(true);
    asset.glint.onBeforeRender();
    camera.getWorldPosition(eye);
    const flat = asset.glint.matrixWorld.clone().invert(), start = eye.clone().applyMatrix4(flat), reach = new Float64Array(24);
    for (let i = 0; i <= 240; i++) for (let k = 0; k < 480; k++) {
      const polar = i / 240 * Math.PI, turn = k / 240 * Math.PI;
      point.set(Math.sin(polar) * Math.cos(turn) * u.uOblateXZ.value, Math.cos(polar) * u.uOblateY.value, Math.sin(polar) * Math.sin(turn) * u.uOblateXZ.value);
      asset.body.localToWorld(point).applyMatrix4(flat);
      way.subVectors(point, start);
      const x = start.x - way.x * start.z / way.z - at.x, y = start.y - way.y * start.z / way.z - at.y;
      const a = x * limb.w - y * limb.z, b = x * limb.z + y * limb.w, bin = Math.floor((Math.atan2(y, x) / Math.PI + 1) * 12) % 24;
      reach[bin] = Math.max(reach[bin], Math.sqrt(a * a / limb.x + b * b / limb.y));
    }
    // The star fills the outline in every direction and nowhere passes it.
    for (const far of reach) assert.ok(far > 0.998 && far < 1 + 1e-9, `${place}: the star reaches ${far}`);
    // Just outside the outline the distance grows at once, in all directions, and far away it no longer knows the shape.
    for (let k = 0; k < 24; k++) {
      const c = Math.cos(k / 12 * Math.PI), s = Math.sin(k / 12 * Math.PI), a = c * limb.w - s * limb.z, b = c * limb.z + s * limb.w;
      const edge = 1 / Math.sqrt(a * a / limb.x + b * b / limb.y);
      assert.ok(Math.abs(distance(c * edge, s * edge) - 1) < 1e-6 && distance(c * edge * 1.05, s * edge * 1.05) > 1.03);
      assert.ok(Math.abs(distance(40 * c, 40 * s) / (40 / Math.sqrt((limb.x + limb.y) / 2)) - 1) < 1e-3);
    }
  }
});

test('A black body keeps the colour that is published for the Sun', () => {
  // Harre & Heller (2021) publish #ffede6 for the disc of the Sun.
  const sun = thermalTint(5772).map(v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  [255, 237, 230].forEach((v, i) => assert.ok(Math.abs(sun[i] - v) < 6));
  let last = 0;
  for (const kelvin of [2600, 3600, 4800, 5772, 8000, 12000, 25000]) {
    const [r, , b] = thermalTint(kelvin);
    assert.ok(b / r > last);
    last = b / r;
  }
  assert.ok(last > 1);
});

test('A spectrum becomes the same display colour as in the app', () => {
  // The spectra of the archive run from 336 to 1020 nm in steps of 2 nm.
  const grid = Array.from({ length: 343 }, (_, i) => 336 + 2 * i);
  for (const kelvin of [3500, 5772, 12000]) {
    const [X, Z, noise] = spectrumToXYZ(grid.map(l => l ** -5 / (Math.exp(C2 / (l * kelvin)) - 1)), grid.map(() => 0));
    assert.equal(noise, 0);
    displayColour(X, Z).forEach((v, k) => assert.ok(Math.abs(v - thermalTint(kelvin)[k]) < 0.006, `${kelvin} K`));
  }
  assert.ok(SOURCES.length === 85 && SOURCES.every(s => /^\d+-\d+$/.test(s.range) && s.bytes > 0 && /^[0-9a-f]{64}$/.test(s.sha256)));
});

test('Every star takes its colour from measured spectra of stars like it', t => {
  for (const rows of Object.values(STAR_COLOURS)) rows.forEach(([at, ...rgb], i) => {
    assert.ok(!i || at > rows[i - 1][0]);
    assert.equal(Math.max(...rgb), 1);
    assert.ok(rgb.every(v => v >= 0.02));
    // The next redder star never holds more blue for its red.
    assert.ok(!i || rgb[2] / rgb[0] <= rows[i - 1][3] / rows[i - 1][1]);
  });
  assert.deepEqual(starTint(-9), STAR_COLOURS.ordinary[0].slice(1));
  assert.deepEqual(starTint(9, 'carbon'), STAR_COLOURS.carbon.at(-1).slice(1));
  const middle = starTint(1.125);
  [0, 1, 2].forEach(k => assert.ok(Math.abs(middle[k] - (starTint(1)[k] + starTint(1.25)[k]) / 2) < 1e-12));
  // The way from a colour to a temperature and back.
  for (const bp of [-0.3, 0.1, 0.82, 1.7, 2.9]) assert.ok(Math.abs(colourAt(lookupTeffBc(bp)[0]) - bp) < 1e-9);
  assert.deepEqual([colourAt(90000), colourAt(1000)], [-0.45, 3.5]);

  const { track } = tracker(t);
  const asset = makeStarAsset({ track, lean: true });
  const tint = () => asset.bodyMat.uniforms.uTint.value.toArray();
  for (const row of stars) {
    if (!Number.isFinite(row.bp_rp)) continue;
    const profile = asset.applyCase(row);
    assert.deepEqual(tint(), starTint(row.bp_rp, profile.colourFamily));
    const carbon = !!row.simbad_types?.split('|').includes('C*');
    assert.equal(profile.colourFamily === 'carbon', carbon);
    if (profile.physics.category === 'Red Dwarf') assert.equal(profile.colourFamily, 'dwarf');
    if (/Giant|Supergiant/.test(profile.physics.category)) assert.notEqual(profile.colourFamily, 'dwarf');
  }
  // A published temperature moves both, and a cool giant is deeper red than a black body.
  asset.applyCase(solar);
  assert.deepEqual(tint(), starTint(0.82));
  asset.setTemperature(3600);
  assert.deepEqual(tint(), starTint(colourAt(3600)));
  assert.ok(tint()[2] < 0.7 * thermalTint(3600)[2]);
});

test('Every star dazzles from afar and shows its surface up close', t => {
  const { track } = tracker(t);
  const asset = makeStarAsset({ track, lean: true });
  const camera = new PerspectiveCamera(38, 1.5, 0.01, 1000);
  const { uGlare } = asset.bodyMat.uniforms;
  for (const row of [get(19), solar]) {
    asset.applyCase(row);
    const seen = [40, 9, 6, 4, 2.2].map(dist => {
      camera.position.set(0, 0, dist);
      camera.updateMatrixWorld();
      asset.update(1.0, camera, 720);
      return uGlare.value;
    });
    assert.equal(seen[0], 1);
    seen.slice(1).forEach((v, i) => assert.ok(v <= seen[i]));
    assert.ok(seen.at(-1) < 0.5);
  }
  // A quasar in the same slot stays a point, without the glare of the star shown before it.
  camera.position.set(0, 0, 40);
  camera.updateMatrixWorld();
  asset.update(1.1, camera, 720);
  assert.equal(uGlare.value, 1);
  asset.applyCase(stars.find(isActiveNucleus));
  asset.update(1.2, camera, 720);
  assert.equal(uGlare.value, 0);
  assert.equal(asset.body.visible, false);
});

test('The Sun fills an upright picture with the same glare as a square one, and a wide picture stays as it was', t => {
  const asset = makeStarAsset({ track: tracker(t).track, lean: true }), { uGlare } = asset.bodyMat.uniforms;
  applyCanonicalSun(asset);
  assert.equal(asset.bodyMat.uniforms.uSun.value, 1);
  const glare = (aspect, distance) => {
    const camera = new PerspectiveCamera(38, aspect, .01, 1000);
    camera.position.set(0, 0, distance);
    camera.updateMatrixWorld();
    asset.update(1, camera, 720);
    return uGlare.value;
  };
  const seen = [2.4, 3, 3.6, 4.5, 9].map(distance => {
    const square = glare(1, distance);
    for (const wide of [1.5, 16 / 9, 21 / 9]) assert.equal(glare(wide, distance), square);
    // The Sun fills the same share of the shorter side.
    for (const upright of [390 / 844, .75]) assert.ok(Math.abs(glare(upright, distance / upright) - square) < 1e-9, `${upright} at ${distance}`);
    return square;
  });
  assert.ok(seen[0] < .1 && seen.at(-1) === 1 && new Set(seen).size > 3, seen.join(' '));
});

test('The ring and body share a finite light source in world coordinates', t => {
  const { track } = tracker(t);
  const companion = makeRingedCompanion({ track, lean: true });
  const body = companion.bodyMat.uniforms, rings = companion.ringMat.uniforms;
  for (const key of ['uStarPos', 'uStarRadius', 'uStarCol', 'uBodyRadius', 'uRIn', 'uROut', 'uSeed', 'uOpacity']) {
    assert.equal(body[key], rings[key]);
  }
  checkBindings(companion.bodyMat);
  checkBindings(companion.ringMat);
  const parent = new Group(), source = new Group();
  parent.add(source);
  parent.position.set(4, 5, 6);
  parent.rotation.y = Math.PI / 2;
  parent.scale.setScalar(2);
  source.position.set(1, 0, 0);
  source.scale.setScalar(1.5);
  companion.setLight(source);
  assert.ok(body.uStarPos.value.distanceTo(new Vector3(4, 5, 4)) < 1e-10);
  assert.ok(Math.abs(body.uStarRadius.value - 3) < 1e-10);
});

test('Close to the surface every star shows cells of its own size', () => {
  const sun = closeGrain(5772, 1);
  assert.ok(Math.abs(sun.share - 0.0019) < 0.0002 && Math.abs(sun.strength - 1) < 0.01 && sun.soft === 0);
  // The contrast follows simulations: strongest near 6,900 K, faint on red dwarfs, gone on hot stars.
  const strength = kelvin => closeGrain(kelvin, 1).strength;
  assert.ok(strength(6890) > strength(5772) && strength(5772) > strength(4400) && strength(4400) > strength(3700));
  assert.ok(Math.abs(strength(8000) ** 2 - 0.87) < 0.01);
  assert.ok(strength(8500) < strength(8000));
  assert.ok(closeGrain(4000, 60).strength > 1.5 * strength(4000), 'giants have the strong cells of the Sun');
  // Beyond the last granules soft patches follow. Only luminous stars have a computed reason for them.
  assert.deepEqual(closeGrain(20000, 3), { share: 0.03, strength: 0.35, soft: 1 });
  assert.ok(closeGrain(30000, 12).strength > 0.55);
  for (const radius of [1.5, 3, 20]) for (let kelvin = 8000; kelvin < 10000; kelvin += 10) {
    const step = closeGrain(kelvin + 10, radius).share / closeGrain(kelvin, radius).share;
    assert.ok(step > 0.8 && step < 1.25, `no jump of the width at ${kelvin} K, ${radius}: ${step}`);
  }
  let seen = 0;
  for (const s of stars) {
    const { model, estimated } = generate(s);
    if (model.kind !== 'photosphere') continue;
    const { share, strength, soft } = model.grain;
    assert.ok([share, strength, soft].every(Number.isFinite) && share > 0 && strength > 0.3 && strength < 1.2, s.source_id);
    // Wide enough for a pixel at 1.28 radii on a screen of 1,080 lines, except on white dwarfs.
    if (estimated.radiusSolar > 0.1 || estimated.radiusSolar === null) assert.ok(share * 0.49 * 11000 > 3.2, `${s.source_id}: ${share}`);
    seen++;
  }
  assert.ok(seen > 1700, seen);
});
