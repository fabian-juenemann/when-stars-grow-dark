// Run node scripts/test-light-travel.mjs offline. No graphics or network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lightTravel, estimateTravel } from '../src/light-travel.js';

// Independent midpoint integration in z, and the analytic age difference
// for a flat matter and Lambda universe. All results are in Myr or Mly.
function reference(z) {
  const H = 299792.458 * 3.26156378 / 67.4;
  const n = 4096;
  let radial = 0;
  for (let i = 0; i < n; ++i) {
    const x = z * (i + .5) / n;
    radial += 1 / Math.sqrt(.315 * (1 + x) ** 3 + .685);
  }
  const r = Math.sqrt(.685 / .315);
  const age = x => 2 * H * Math.asinh(r / (1 + x) ** 1.5) / (3 * Math.sqrt(.685));
  return { distance: H * z * radial / n, time: age(0) - age(z) };
}

function checkCard(c) {
  assert.ok(c && c.heading && c.text.length <= 220);
  assert.doesNotMatch(c.text, /[<>:;\u2010-\u2015\u2212]|NaN|undefined|Infinity/);
  assert.ok(c.sources.length);
  for (const s of c.sources) {
    assert.ok(s.label);
    assert.equal(new URL(s.url).protocol, 'https:');
  }
  assert.match(c.time, /^About .+ years$/);
  assert.match(c.distance, /^About .+ light-years$/);
}

function checkRounded(label, exact, digits) {
  const match = /^About ([0-9.,]+)( million| billion)? /.exec(label);
  assert.ok(match, label);
  const value = Number(match[1].replaceAll(',', '')) * (match[2] === ' billion' ? 1000 : match[2] ? 1 : 1e-6);
  const halfUnit = .5 * 10 ** (Math.floor(Math.log10(exact)) + 1 - digits);
  assert.ok(Math.abs(value - exact) <= halfUnit + 1e-6, label + ' compared with ' + exact);
}

test('Nearby clocks use stellar distances and preserve the identities of the two Clouds', () => {
  for (const id of ['M31','M33','LMC','SMC','M32','M110','NGC147','NGC185','SGR_D','FORNAX_D','SCULPTOR_D']) {
    const c = lightTravel(id);
    checkCard(c);
    assert.equal(c.redshift, null);
    assert.equal(c.method, 'local');
    assert.deepEqual(c, lightTravel('view:' + id));
  }
  assert.equal(lightTravel('view:M31:edge').time, 'About 2.54 million years');
  assert.match(lightTravel('lmc').text, /162,000.*204,000/);
  assert.equal(lightTravel('virgo_core').distance, 'About 54 million light-years');
  assert.equal(lightTravel('CL_FORNAX').time, 'About 65 million years');
  assert.equal(lightTravel('GIANT_POS_m87').time, 'About 55 million years');
  assert.equal(lightTravel('giant:condor').method, 'local');
});

test('Named redshifts reproduce the independent light travel and present distance calculation', () => {
  const rows = {
    CL_CENTAURUS: .0114, CL_HYDRA: .0126, CL_NORMA: .0157, CL_PERSEUS: .0179,
    CL_LEO: .0214, CL_COMA: .0231, CL_HERCULES: .037, CL_SHAPLEY: .048,
    CL_HOROLOGIUM: .0589, CL_CORONA_BOR: .0723, CL_SLOAN: .0852, CL_BULLET: .2965,
    CL_PANDORA: .3066, CL_MACS0717: .546, CL_NGC6505: .04243, ton618: 2.219,
    phoenixa: .596, ic1101: .0778, alcyoneus: .24674, porphyrion: .896, quipu: .0335, hercrb: 1.822
  };
  for (const [id, z] of Object.entries(rows)) {
    const c = lightTravel(id), exact = reference(z);
    checkCard(c);
    assert.equal(c.method, 'redshift');
    assert.equal(c.redshift, z);
    assert.ok(exact.time < exact.distance);
    checkRounded(c.time, exact.time, z < .05 ? 2 : 3);
    checkRounded(c.distance, exact.distance, z < .05 ? 2 : 3);
  }
  assert.match(lightTravel('GIANT:sloan').text, /Abell 1750/);
  assert.match(lightTravel('GIANT:hercrb').text, /GRB 090902B/);
  assert.match(lightTravel('CL_NGC6505').text, /foreground/);
  assert.match(lightTravel('quipu').text, /marked cluster/);
});

test('A selected map distance stays an estimate across the survey and DESI ranges', () => {
  for (const z of [.0002, .002, .02, .1, .158, .3, .4, .55, 1, 2.219, 4, 5.9]) {
    const exact = reference(z);
    const c = estimateTravel(exact.distance);
    checkCard(c);
    assert.equal(c.method, 'estimate');
    assert.equal(c.redshift, null);
    assert.match(c.text, /rounded position/);
    checkRounded(c.time, exact.time, 2);
    checkRounded(c.distance, exact.distance, 2);
  }
});

test('Invalid values, unsupported scales and empty regions acquire no clock', () => {
  for (const id of [null, 4, {}, '', 'unknown', '__proto__', 'constructor', 'GIANT:virgo',
    'view:CL_COMA', 'view:M31:other', 'cmb', 'web', 'CL_LANIAKEA', 'CL_BOOTES_VOID', 'CL_LOCAL_GRP']) {
    assert.equal(lightTravel(id), null);
  }
  for (const distance of [null, {}, '400', NaN, -1, 0, 1e-6, .000999, Infinity, 27476, 45250, 46500]) {
    assert.equal(estimateTravel(distance), null);
  }
  checkCard(estimateTravel(.001));
  checkCard(estimateTravel(27475));
  lightTravel('CL_COMA').sources[0].url = '';
  checkCard(lightTravel('CL_COMA'));
});
