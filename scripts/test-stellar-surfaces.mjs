// Run from the app directory with node --test scripts/test-stellar-surfaces.mjs.
// This exercises the CPU paths and material bindings without a canvas or graphics context.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { generateStellarSurface as generate, isActiveNucleus, writeStellarPoint,
  describeStellarSurface, stellarSurfaceSource } from '../src/stellar-surface.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!['/saltkit/engine/math.js', '/saltkit/engine/stellar.js', '/saltkit/engine/stellar-pose.js'].includes(name)) return next(name, context);
    return { url: new URL('../../salt-engine/engine/' + name.split('/').at(-1), import.meta.url).href, shortCircuit: true };
  }
});
const { makeStarAsset, classifyStarProfile, estimateStarPhysics, applyCanonicalSun, setGlobalStarFilter,
  makeRingedCompanion } = await import('../src/star-assets.js');
hooks.deregister();
const json = name => JSON.parse(readFileSync(new URL('../data/' + name, import.meta.url)));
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
  }
  first.applyCase(get(10));
  assert.ok(profile.spots[0].equals(savedSpot));
  first.applyCase(solar);
  applyCanonicalSun(first, { near: 0.1 });
  const scale = u.uGranuleScale.value;
  applyCanonicalSun(first, { near: 1 });
  assert.equal(u.uGranuleScale.value, scale);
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
    const glint = asset.glintMat.uniforms;
    const meanRadius = (halo.uOblateXZ.value + halo.uOblateY.value) / 2;
    const planeRadius = meanRadius * 7 / Math.sqrt(49 - meanRadius ** 2) / 4.2;
    const atEdge = Math.exp(-9.5 * Math.max(0, planeRadius - 0.22)) * glint.uOuterGlow.value;
    assert.ok(atEdge > 0 && planeRadius < 0.55);
    // A scene can set foreground extinction after updating the stellar orbit.
    for (const amount of [1, 0.3, 0, 1]) {
      halo.uIntensity.value = amount;
      halo.uTransmitTint.value.setRGB(1, 0.8, 0.6);
      asset.body.onBeforeRender();
      const expected = halo.uColorInner.value.clone().multiplyScalar((0.28 + 0.055) * halo.uBaseIntensity.value)
        .add(glint.uColor.value.clone().multiplyScalar(atEdge))
        .multiply(halo.uTransmitTint.value).multiplyScalar(amount);
      assert.equal(limb, asset.bodyMat.uniforms.uLimbGlow.value);
      for (const channel of ['r', 'g', 'b']) assert.ok(Math.abs(limb[channel] - expected[channel]) < 1e-12);
    }
    asset.glint.visible = false;
    asset.body.onBeforeRender();
    assert.ok(limb.equals(halo.uColorInner.value.clone().multiplyScalar(0.335 * halo.uBaseIntensity.value)
      .multiply(halo.uTransmitTint.value)));
  }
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
