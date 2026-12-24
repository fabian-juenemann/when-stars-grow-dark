// Separate ESA Milky Way reference landmarks (NOT part of the Zenodo dip-candidate dataset).
// Shown by default in the 3D Star Map (toggleable off via "Landmarks").
// Gaia DR4 supplies 26 high-confidence systems in gaiadr4.bh_two_body_orbit.
// The selection is confidence_level = 1. Distances use the raw catalogue parallax.
// See Gaia Collaboration et al. (2026), arXiv:2612.04279, and BLACK-HOLES.md.

import * as T from 'three';
import { equToGal, galToGalaxyUnits, GALAXY_RADIUS_LY, SOLAR_X, SOLAR_Y, SOLAR_Z } from './config.js';
import { DEEP_SKY_NEBULAE } from './scene-nebulae.js';

function hmsToDeg(h, m, s) { return (h + m / 60 + s / 3600) * 15; }
function dmsToDeg(sign, d, m, s) { return sign * (d + m / 60 + s / 3600); }

function makeLandmark(spec) {
  let l, b, pos;
  if (spec.galacticCenter) {
    l = 0; b = 0;
    pos = [0, 0, 0];
  } else {
    [l, b] = equToGal(spec.ra_deg, spec.dec_deg);
    pos = galToGalaxyUnits(l, b, spec.distLy);
  }
  return {
    ...spec,
    isContext: true,
    gal_l: +l.toFixed(4),
    gal_b: +b.toFixed(4),
    x: pos[0], y: pos[1], z: pos[2],
    coordsExact: true,
    statusBadge: 'ESA CONTEXT · NOT IN DATASET',
    classLabel: 'Published Reference · Not in Catalogue'
  };
}

// Always-visible, clickable home star reference (NOT part of the Gaia DR4 dip candidate catalogue).
export const SUN_LANDMARK = {
  id: 'SUN',
  source_id: null,
  publicId: 'The Sun',
  shortId: 'Sun (Sol)',
  kind: 'home-star',
  isContext: true,
  isHome: true,
  stageType: 'solar-home',
  stageLabel: 'Home star · G2V reference',
  shortName: 'The star at the heart of the Solar System',
  lead: 'The star at the heart of the Solar System gives Earth its light and warmth.',
  headlineMetric: '1.00 M☉',
  headlineUnit: 'G2V · ~5,772 K',
  bp_rp: 0.82,
  abs_g: 4.67,
  distLy: 0,
  distLabel: '1 AU (~8.3 light-min)',
  massLabel: '1.00 M☉ (~1.99 × 10³⁰ kg)',
  galRadiusLabel: '~26,500 ly (Orion Spur)',
  spectralLabel: 'G2V · ~5,772 K',
  companionLabel: '8 planets (Earth at 1 AU)',
  x: SOLAR_X,
  y: SOLAR_Y,
  z: SOLAR_Z,
  gal_l: 0,
  gal_b: 0,
  coordsExact: true,
  statusBadge: 'HOME STAR · REFERENCE',
  classLabel: 'G2V Main-Sequence Star · Not in Catalogue',
  summary: 'The Sun lies in the Orion Spur, about 26,500 light-years from the centre of the Milky Way. Its light takes just over eight minutes to reach Earth.',
  hypothesis: 'The Sun formed about 4.6 billion years ago. Hot gas rises through bright granules and sinks along darker edges. At a fixed distance, the Sun’s brightness typically varies by about 0.1 per cent over its eleven-year cycle.',
  caveat: 'The Sun marks home on the map. A sunshield protected Gaia as it scanned the sky from about 1.5 million kilometres beyond Earth. The sunspots come from NASA images taken in April and May 2024. The corona is a photograph of the eclipse on 8 April 2024. The granules are a model.'
};

// The map marks the AB barycentre in ICRS at J2019.5, using the orbital parallax
// from Akeson et al. (2021). ALPHA-CENTAURI.md records the evidence for each orbit.
export const ALPHA_CEN_LANDMARK = (() => {
  const ra = 219.85892215;
  const dec = -60.83163195;
  const distLy = 4.34406;
  const [l, b] = equToGal(ra, dec);
  const pos = galToGalaxyUnits(l, b, distLy);
  return {
    id: 'ALPHA_CEN',
    source_id: null,
    publicId: 'Alpha Centauri',
    shortId: 'α Cen',
    kind: 'triple-star',
    isContext: true,
    isHome: false,
    isAlphaCen: true,
    stageType: 'triple-star',
    stageLabel: 'Alpha Centauri A, B and Proxima',
    shortName: 'The nearest star system to the Sun',
    lead: 'The nearest star system to the Sun: a bright pair, A and B, and the faint red star Proxima.',
    headlineMetric: '4.34 ly',
    headlineUnit: 'to A and B · 4.246 ly to Proxima',
    bp_rp: null,
    abs_g: null,
    ra_deg: ra,
    dec_deg: dec,
    gal_l: +l.toFixed(4),
    gal_b: +b.toFixed(4),
    distLy,
    distLabel: '4.34 ly (AB) · 4.246 ly (Proxima)',
    massLabel: '1.08 + 0.91 + 0.12 M☉',
    spectralLabel: 'G2V + K1V + M5.5Ve',
    companionLabel: '2 confirmed planets · 2 candidates',
    x: pos[0], y: pos[1], z: pos[2],
    coordsExact: true,
    statusBadge: 'NEARBY CONTEXT · NOT IN DATASET',
    classLabel: 'Triple star · Outside the dip catalogue',
    summary: 'A and B orbit each other every 79.76 years. Proxima takes about 511,000 years to orbit the pair, so it barely moves here.',
    hypothesis: 'The wide coral orbit of Proxima uses a smaller scale. Solid paths trace the stars and confirmed planets. Dashed paths show candidates S1 and c. Green bands show where a suitable atmosphere might allow liquid water.',
    caveat: 'The map marks the centre of mass of A and B at epoch J2019.5. The model enlarges the bodies and uses different scales for distance and time. The surfaces of the stars and planets are illustrations, except that the climate of Proxima b comes from a published simulation. Nobody has observed it.',
    worlds: [
      { id: 'a', name: 'Alpha Centauri A', aka: 'Rigil Kentaurus', focus: 'a', status: 'G2V star', tone: 'gold',
        spec: 'G2V · 1.08 M☉ · 1.22 R☉ · ~5,790 K',
        stats: [{ k: 'Mass', v: '1.08 M☉' }, { k: 'Radius', v: '1.22 R☉' }, { k: 'Temp', v: '~5,790 K' }],
        tagline: 'A gives off about 50 per cent more energy each second than the Sun.',
        note: 'The gap between A and B changes from 11.2 to 35.4 astronomical units. One unit is Earth’s average distance from the Sun.',
        highlight: 'See A and B together to follow both orbits and the dashed path of S1, a possible planet near A.' },
      { id: 's1', name: 'Alpha Centauri A · S1', aka: 'JWST/MIRI', focus: 's1', status: 'Candidate planet', tone: 'warn',
        spec: 'August 2024 · 15.5 µm · 1.51″ from A',
        stats: [{ k: 'Sighting', v: 'Aug 2024' }, { k: 'Band', v: '15.5 µm' }, { k: 'From A', v: '1.51″' }],
        tagline: 'A faint infrared source near A could be a giant planet.',
        note: 'Webb spotted S1 in August 2024. It did not reappear in February or April 2025. An earlier source called C1, seen in 2019, may be the same object.',
        highlight: 'The dashed path links both sightings in one possible orbit. The planet remains unconfirmed.' },
      { id: 'b', name: 'Alpha Centauri B', aka: 'Toliman', focus: 'b', status: 'K1V star', tone: 'gold',
        spec: 'K1V · 0.91 M☉ · 0.86 R☉ · ~5,260 K',
        stats: [{ k: 'Mass', v: '0.91 M☉' }, { k: 'Radius', v: '0.86 R☉' }, { k: 'Temp', v: '~5,260 K' }],
        tagline: 'This orange dwarf shines with about half the luminosity of the Sun.',
        note: 'B is less massive than A, so it travels farther around their shared centre of mass. Both stars complete the circuit in the same time.',
        highlight: 'No planet is confirmed around B. The timing of observations can explain a signal once attributed to a planet called Bb.' },
      { id: 'proxima', name: 'Proxima Centauri', aka: 'α Cen C', focus: 'proxima', status: 'M5.5Ve star', tone: 'red',
        spec: 'M5.5Ve · 0.12 M☉ · 0.14 R☉ · ~2,900 K',
        stats: [{ k: 'Distance', v: '4.246 ly' }, { k: 'Mass', v: '0.12 M☉' }, { k: 'Temp', v: '~2,900 K' }],
        tagline: 'The nearest star to the Sun is a red dwarf that erupts in flares.',
        note: 'Proxima is about 12,000 times as far from A and B as Earth is from the Sun. One orbit takes roughly 511,000 years, so it looks almost still.',
        highlight: 'Watch d overtake b. In the time b circles once, d completes just over two orbits. The animation keeps that ratio.' },
      { id: 'pd', name: 'Proxima d', aka: 'Faria et al. 2022', focus: 'pd', status: 'Confirmed planet', tone: 'ok',
        spec: 'Minimum 0.26 M⊕ · 5.12 days · 0.02881 au',
        stats: [{ k: 'Min. mass', v: '0.26 M⊕' }, { k: 'Year', v: '5.12 days' }, { k: 'Orbit', v: '0.0288 au' }],
        tagline: 'The pull of Proxima d makes its star wobble.',
        note: 'The wobble peaks at just 39 centimetres per second along our line of sight. It puts the planet’s minimum mass at about a quarter of Earth’s mass.',
        highlight: 'At just 4.3 million kilometres from Proxima, d receives about 1.8 times as much starlight as Earth.' },
      { id: 'pb', name: 'Proxima b', aka: 'Anglada-Escudé et al. 2016', focus: 'pb', status: 'Confirmed planet', tone: 'ok',
        spec: 'Minimum 1.055 M⊕ · 11.18 days · 0.04848 au',
        stats: [{ k: 'Min. mass', v: '1.055 M⊕' }, { k: 'Year', v: '11.18 days' }, { k: 'Starlight', v: '64% Earth' }],
        tagline: 'Nobody has seen Proxima b. The three views show possible worlds, two of them from a published climate simulation.',
        note: 'Proxima b orbits its star at a twentieth of the distance from Earth to the Sun. Even so, it receives just 64 per cent as much starlight as Earth.',
        highlight: 'Here one side always faces Proxima. The real spin of b is not yet known, nor whether it has an atmosphere.' },
      { id: 'pc', name: 'Proxima c', aka: 'Gaia DR4', focus: 'pc', status: 'Disputed planet', tone: 'warn',
        spec: 'Tentative signal · 5.8 ± 2.0 years · 1.60 ± 0.38 au',
        stats: [{ k: 'Signal', v: '5.8 ± 2 yr' }, { k: 'Model orbit', v: '~1.6 au' }, { k: 'Evidence', v: 'Tentative' }],
        tagline: 'A slight wobble in Proxima’s position hints at a third planet.',
        note: 'A study in 2020 proposed a planet with a period of 5.2 years. Later infrared measurements did not confirm the signal.',
        highlight: 'Gaia reported a possible wobble in 2026. Its period overlaps the earlier estimate. The dashed path shows one possible orbit.' }
    ]
  };
})();

// The panel gives the position of the body it describes. The pair and Proxima
// stand more than two degrees apart in the sky. Proxima uses its Gaia position,
// as the model does. A planet has the position of its star. SIMBAD holds the pair
// and each of its stars as separate entries.
const ALPHA_CEN_PLACES = {
  pair: {
    placeLabel: 'Centre of mass of A and B (J2019.5)', simbadName: 'alf Cen',
    ra_deg: ALPHA_CEN_LANDMARK.ra_deg, dec_deg: ALPHA_CEN_LANDMARK.dec_deg, distLabel: '4.34 ly'
  },
  proxima: {
    placeLabel: 'Proxima Centauri (J2016.0)', simbadName: 'Proxima Centauri',
    ra_deg: 217.3923215549, dec_deg: -62.676075128, distLabel: '4.246 ly'
  }
};
// The possible planet S1 has no entry of its own here, so its star stands for it.
const STAR_NAMES = { a: 'alf Cen A', s1: 'alf Cen A', b: 'alf Cen B' };
const PROXIMA_BODIES = new Set(['proxima', 'pd', 'pb', 'pc']);
export function alphaCenPlace(mode) {
  const place = ALPHA_CEN_PLACES[PROXIMA_BODIES.has(mode) ? 'proxima' : 'pair'];
  const simbadName = STAR_NAMES[mode] || place.simbadName;
  const [l, b] = equToGal(place.ra_deg, place.dec_deg);
  const body = ALPHA_CEN_LANDMARK.worlds.find(world => world.id === mode);
  return {
    ...place, simbadName, gal_l: +l.toFixed(4), gal_b: +b.toFixed(4),
    massLabel: mode === 'ab' ? '1.08 + 0.91 M☉' : body?.stats.find(row => row.k === 'Mass')?.v,
    ...(mode === 'full' && {
      distLabel: ALPHA_CEN_LANDMARK.distLabel, massLabel: ALPHA_CEN_LANDMARK.massLabel,
      companionLabel: ALPHA_CEN_LANDMARK.companionLabel
    })
  };
}

// [num, source_id, ra, dec, distPc, distLy, m2, m2lo, m2hi, m1, periodD, ecc, incDeg, gMag, bp0, mg0, solType, tag]
const GAIA_DR4_BH_ROWS = [
  [1, "4373465352415301632", 262.1712, -0.5811, 486, 1584, 8.69, 8.5, 8.9, 0.93, 185.42, 0.43, 124.7, 13.79, 0.8, 4.64, "AS1", "DR3"],
  [2, "5870569352746779008", 207.56971, -59.23901, 1269, 4140, 8.89, 8.7, 9.0, 0.97, 1276.85, 0.52, 34.6, 12.3, 1.31, 1.56, "AS1", "DR3"],
  [3, "4318465066420528000", 294.82785, 14.93092, 599, 1955, 31.11, 30.5, 31.7, 0.81, 4399.63, 0.74, 110.3, 11.25, 0.96, 1.88, "AS1", "PRE"],
  [4, "6081751760764752640", 199.56075, -49.6459, 791, 2580, 8.29, 8.0, 9.0, 1.12, 1.88, 0.03, 97.9, 13.43, 0.65, 3.76, "AS1", ""],
  [5, "269409795101728128", 83.29966, 57.20568, 1546, 5043, 12.84, 8.0, 20.4, 0.71, 1174.46, 0.79, 147.3, 17.08, 1.09, 5.16, "ORB", ""],
  [6, "482419939396318208", 72.54241, 65.93427, 838, 2732, 9.8, 8.2, 11.5, 0.45, 2950.68, 0.49, 141.2, 14.81, -0.49, 4.48, "ORB", "sdB"],
  [7, "1107730481491145216", 90.62837, 71.24869, 2410, 7861, 14.3, 12.7, 16.2, 1.11, 1821.13, 0.19, 107.0, 15.36, 0.64, 3.32, "ORB", ""],
  [8, "1857856724589659776", 312.3822, 28.38937, 1672, 5454, 11.01, 10.4, 11.6, 1.31, 1828.48, 0.48, 118.5, 14.25, 0.54, 3.02, "ORB", ""],
  [9, "1967933059893033472", 323.78054, 43.51108, 3070, 10013, 10.23, 7.9, 13.6, 0.92, 1333.26, 0.64, 154.0, 16.76, 0.91, 3.85, "ORB", ""],
  [10, "2047645660063606144", 297.72719, 35.6969, 2609, 8511, 8.88, 7.4, 10.8, 0.45, 1820.08, 0.15, 71.6, 16.44, -0.18, 3.95, "ORB", "sdB"],
  [11, "2078568806098099840", 298.50726, 43.11638, 1218, 3973, 7.87, 6.9, 8.9, 0.94, 164.13, 0.66, 25.8, 15.71, 0.95, 5.2, "ORB", ""],
  [12, "2898663433685425024", 97.00115, -28.05122, 569, 1856, 9.4, 9.0, 9.8, 1.15, 1790.25, 0.43, 87.2, 12.12, 0.66, 3.4, "AS1", ""],
  [13, "3454703849879783936", 87.12688, 34.60511, 2474, 8070, 6.03, 4.9, 7.6, 1.42, 1147.35, 0.19, 98.2, 16.32, 0.41, 2.76, "ORB", ""],
  [14, "4103755493819511168", 278.96456, -14.05277, 1992, 6496, 9.74, 9.0, 10.6, 2.03, 1236.98, 0.21, 163.1, 14.29, 0.16, 1.48, "ORB", ""],
  [15, "4144158418573343744", 270.82126, -17.47512, 3144, 10255, 37.4, 35.7, 39.1, 0.8, 2620.75, 0.49, 103.5, 12.87, 0.88, -3.16, "AS1", "LPV"],
  [16, "4235627310590648832", 298.17786, -0.23204, 845, 2756, 7.59, 6.7, 8.6, 0.91, 925.48, 0.9, 110.3, 14.34, 0.91, 4.35, "ORB", ""],
  [17, "4306674419080509312", 285.45537, 6.67671, 812, 2647, 7.82, 6.5, 9.3, 2.18, 21.65, 0.0, 116.7, 12.57, -0.02, 1.19, "AS1", ""],
  [18, "4631221011454900864", 5.39312, -80.90726, 1193, 3890, 17.23, 16.5, 17.9, 1.01, 1901.82, 0.06, 120.5, 14.55, 0.79, 4.14, "ORB", ""],
  [19, "4649839827835173120", 77.42034, -73.49397, 1318, 4297, 7.05, 6.4, 7.8, 0.86, 621.99, 0.04, 50.6, 16.19, 1.12, 5.67, "ORB", ""],
  [20, "4794771545020267136", 88.60394, -48.53242, 1298, 4234, 7.82, 7.1, 8.6, 0.71, 585.95, 0.43, 65.6, 16.37, 0.95, 5.96, "ORB", ""],
  [21, "4967649197068254080", 32.14816, -37.37585, 202, 657, 10.24, 9.5, 11.0, 0.37, 172.78, 0.03, 160.2, 18.3, 0.32, 11.79, "ORB", "WD"],
  [22, "5318768172295153664", 123.10185, -56.87996, 1020, 3327, 12.14, 10.4, 14.1, 0.93, 104.2, 0.71, 75.2, 14.67, 0.88, 4.5, "ORB", ""],
  [23, "5370984769776187008", 177.90173, -49.36666, 1486, 4848, 7.49, 6.0, 9.6, 0.83, 2143.75, 0.85, 53.8, 16.74, 1.1, 5.98, "ORB", ""],
  [24, "5599968713481553664", 114.34413, -28.9184, 1662, 5420, 9.16, 8.0, 10.5, 0.86, 2116.83, 0.76, 24.7, 16.01, 0.79, 4.88, "ORB", ""],
  [25, "5842914917272391424", 189.23202, -71.69299, 1593, 5194, 7.37, 6.8, 8.0, 0.92, 1396.83, 0.32, 86.7, 15.57, 0.95, 4.3, "ORB", ""],
  [26, "6905816175086865792", 306.62395, -8.8344, 300, 979, 8.13, 7.3, 9.0, 0.83, 1984.44, 0.34, 53.1, 13.36, 1.11, 5.9, "AS1", ""],
];

const FEATURED_BH_NUMS = new Set([1, 2, 3, 4, 15, 21, 26]);
const BH_HEADLINES = {
  1: 'A black hole with a Sun-like star',
  2: 'A red giant in a wide orbit',
  3: 'A metal-poor giant orbiting a massive black hole',
  4: 'The shortest orbit in this sample · 45 hours',
  6: 'A likely hot subdwarf in a wide orbit',
  10: 'A possible source of X-rays',
  15: 'The heaviest black hole in this sample',
  16: 'A highly elongated orbit',
  18: 'A black hole of about 17 solar masses',
  21: 'A white dwarf in the nearest pair in this sample',
  26: 'The second closest pair in this sample'
};

function classifyBhCompanion(bp0, mg0, tag) {
  if (tag === 'WD') return { label: 'white dwarf', hex: '#DCEBFF', r: 0.30 };
  if (tag === 'sdB') return { label: 'probable hot subdwarf', hex: '#8CC2FF', r: 0.44 };
  if (mg0 < 0.0) return { label: 'luminous giant', hex: '#FFB870', r: 1.44 };
  if (mg0 < 2.2) {
    if (bp0 < 0.25) return { label: 'blue-white star', hex: '#C8E0FF', r: 0.90 };
    if (bp0 > 1.05) return { label: 'red giant star', hex: '#FFA45B', r: 1.18 };
    return { label: 'giant star', hex: '#FFE2B8', r: 0.96 };
  }
  if (bp0 < 0.55) return { label: 'likely F-type star', hex: '#E8F1FF', r: 0.68 };
  if (bp0 < 0.85) return { label: 'likely G-type star', hex: '#FFF0D2', r: 0.58 };
  if (bp0 < 1.05) return { label: 'likely G-type or K-type star', hex: '#FFD9A8', r: 0.54 };
  return { label: 'likely K-type dwarf', hex: '#FFC488', r: 0.50 };
}

function buildGaiaDr4BlackHoles() {
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  return GAIA_DR4_BH_ROWS.map(([num, sid, ra, dec, dpc, dly, m2, m2lo, m2hi, m1, per, ecc, inc, gmag, bp0, mg0, sol, tag]) => {
    const comp = classifyBhCompanion(bp0, mg0, tag);
    const name = `Gaia BH${num}`;
    const solTxt = sol === 'AS1' ? 'sky positions and radial velocities' : 'sky positions';
    const perTxt = per < 10 ? `${per.toFixed(2)} d (~${Math.round(per * 24)} h)` : `${per.toLocaleString('en-US', { maximumFractionDigits: 1 })} d`;
    const prevTxt = tag === 'DR3' ? ' Earlier results used Gaia DR3.'
      : tag === 'PRE' ? ' The Gaia team first reported this pair in 2024.'
      : '';
    const extraNote = tag === 'WD' ? ' The visible star is a white dwarf.'
      : tag === 'sdB' ? (num === 10 ? ' Swift detected X-rays near the pair. A link is likely, but the origin of the radiation remains unclear.' : ' The colour and brightness of the star suggest a hot subdwarf.')
      : tag === 'LPV' ? ' The giant has an estimated radius about 49 times that of the Sun.'
      : '';
    const shadowScale = Math.max(0.76, Math.min(1.38, 0.78 + 0.36 * Math.log10(Math.max(4, m2) / 5.0)));
    const orbitRadius = per < 5 ? 4.4 : per < 40 ? 4.9 : Math.max(5.2, Math.min(6.9, 5.0 + Math.log10(per) * 0.48));
    const orbitSpeed = Math.max(0.09, Math.min(0.28, 0.27 - 0.042 * Math.log10(Math.max(1.5, per))));
    return makeLandmark({
      id: `GAIA_BH${num}`,
      bhNum: num,
      source_id: sid,
      publicId: name,
      shortId: name,
      kind: 'black-hole',
      featuredBh: FEATURED_BH_NUMS.has(num),
      stageType: 'black-hole',
      bhMode: 'dormant',
      bhShadowScale: shadowScale,
      compHex: comp.hex,
      compRadius: comp.r,
      orbitRadius,
      orbitSpeed,
      ecc,
      periodD: per,
      m2,
      stageLabel: 'Published Gaia reference · dormant black hole',
      shortName: BH_HEADLINES[num] || `Black hole with a ${comp.label}`,
      kicker: BH_HEADLINES[num] || '',
      lead: `A black hole, inferred from the motion of the visible star. That star is a ${comp.label} about ${fmt(dly)} light-years from the Sun.`,
      headlineMetric: `~${m2.toFixed(1)} M☉`,
      headlineUnit: `P = ${perTxt} · ${fmt(dly)} ly`,
      ra_deg: ra,
      dec_deg: dec,
      distLy: dly,
      distLabel: `~${fmt(dly)} ly (${fmt(dpc)} pc)`,
      massLabel: `~${m2.toFixed(1)} M☉ (${m2lo} to ${m2hi}) · Star ~${m1.toFixed(2)} M☉`,
      companionLabel: `${comp.label} (G = ${gmag.toFixed(1)}, e = ${ecc.toFixed(2)}${inc != null ? `, i = ${inc.toFixed(0)}°` : ''})`,
      simbadIdent: `Gaia DR4 ${sid}`,
      summary: `Gaia measured the star’s motion using ${solTxt}. Its orbit points to a black hole with about ${m2.toFixed(1)} times the Sun’s mass. One orbit takes ${perTxt}.${extraNote}${prevTxt}`,
      hypothesis: 'Gravity bends light from the star. When the two objects line up, the star can appear as several images or bright arcs. The model assumes a black hole without a bright disc.',
      caveat: 'Gaia DR4 assigns confidence level 1, its highest rating. The distance uses uncorrected parallax. The model compresses the orbit and adjusts its shape, orientation and timing.'
    });
  });
}

const GAIA_DR4_BLACK_HOLES = buildGaiaDr4BlackHoles();

export const ESA_CONTEXT = [
  makeLandmark({
    id: 'SGR_A',
    source_id: null,
    publicId: 'Sagittarius A*',
    shortId: 'Sgr A*',
    kind: 'black-hole',
    featuredBh: true,
    stageType: 'black-hole',
    bhMode: 'accreting',
    stageLabel: 'Measured with infrared and radio telescopes',
    shortName: 'Galactic Centre Supermassive Black Hole',
    lead: 'The supermassive black hole at the centre of the Milky Way.',
    headlineMetric: '~4.3M M☉',
    headlineUnit: 'published mass estimate',
    ra_deg: hmsToDeg(17, 45, 40.04),
    dec_deg: dmsToDeg(-1, 29, 0, 28.1),
    galacticCenter: true,
    distLy: 26670,
    distLabel: '~26,670 ly',
    massLabel: '~4.3 million M☉',
    companionLabel: 'Nuclear star cluster (e.g. S2)',
    simbadIdent: 'Sgr A*',
    summary: 'A star called S2 circles the centre of the Milky Way in about 16 years. Its orbit and those of nearby stars point to a black hole about 4.3 million times as massive as the Sun.',
    hypothesis: 'Gravity bends light from the far side of the hot gas into view above and below the shadow. Gas moving towards the viewer appears brighter.',
    caveat: 'This model assumes zero spin. The gas colours, viewing angle and speed of the animation are illustrative. The Event Horizon Telescope observed the region in radio waves. Star orbits are drawn to scale with enlarged dots. Every position is calculated from an orbit fitted to published measurements. Those of S2 used here end in 2022, so its later path is a forecast.'
  }),
  ...GAIA_DR4_BLACK_HOLES,
  makeLandmark({
    id: 'LMC',
    source_id: null,
    publicId: 'Large Magellanic Cloud',
    shortId: 'LMC',
    kind: 'galaxy',
    shortName: 'Satellite Dwarf Galaxy (~163 kly)',
    headlineMetric: '163 kly',
    headlineUnit: 'distance from Sun',
    ra_deg: hmsToDeg(5, 23, 34),
    dec_deg: dmsToDeg(-1, 69, 45, 22),
    distLy: 163000,
    distLabel: '~163,000 ly',
    cloudRadius: 0.56
  }),
  makeLandmark({
    id: 'SMC',
    source_id: null,
    publicId: 'Small Magellanic Cloud',
    shortId: 'SMC',
    kind: 'galaxy',
    shortName: 'Satellite Dwarf Galaxy (~200 kly)',
    headlineMetric: '200 kly',
    headlineUnit: 'distance from Sun',
    ra_deg: hmsToDeg(0, 52, 45),
    dec_deg: dmsToDeg(-1, 72, 49, 43),
    distLy: 200000,
    distLabel: '~200,000 ly',
    cloudRadius: 0.42
  }),
  makeLandmark({
    id: 'M31',
    source_id: null,
    publicId: 'Andromeda Galaxy (M31)',
    shortId: 'M31',
    kind: 'galaxy',
    shortName: 'Nearest Major Spiral Galaxy (~2.54 Mly)',
    headlineMetric: '2.54 Mly',
    headlineUnit: 'distance from Sun',
    ra_deg: hmsToDeg(0, 42, 44.3),
    dec_deg: dmsToDeg(1, 41, 16, 9),
    distLy: 2540000,
    distLabel: '~2.54 Mly',
    cloudRadius: 3.1
  }),
  makeLandmark({
    id: 'M33',
    source_id: null,
    publicId: 'Triangulum Galaxy (M33)',
    shortId: 'M33',
    kind: 'galaxy',
    shortName: 'Local Group Spiral Galaxy (~2.73 Mly)',
    headlineMetric: '2.73 Mly',
    headlineUnit: 'distance from Sun',
    ra_deg: hmsToDeg(1, 33, 50.9),
    dec_deg: dmsToDeg(1, 30, 39, 36),
    distLy: 2730000,
    distLabel: '~2.73 Mly',
    cloudRadius: 1.38
  }),
  ...DEEP_SKY_NEBULAE
];

// Build distinct violet-rose beacon dots for BH landmarks (neighbor galaxies are always
// rendered in higher fidelity by src/local-group.js to avoid duplicate sprites).
export function buildEsaContextGroup() {
  const group = new T.Group();
  group.name = 'ESA Milky Way Context (optional, not in dataset)';
  group.visible = false;
  const disposables = [];

  // Miniature Schwarzschild shadow + Einstein-ring gravitational-lens markers for Sgr A* & Gaia BH1-BH26.
  const bhList = ESA_CONTEXT.filter(x => x.kind === 'black-hole');
  const pos = new Float32Array(bhList.length * 3);
  const massAttr = new Float32Array(bhList.length);
  const accAttr = new Float32Array(bhList.length);
  bhList.forEach((b, i) => {
    pos[i * 3] = b.x; pos[i * 3 + 1] = b.y; pos[i * 3 + 2] = b.z;
    const isAcc = b.bhMode === 'accreting';
    accAttr[i] = isAcc ? 1.0 : 0.0;
    massAttr[i] = isAcc ? 1.72 : (b.bhShadowScale || 1.0);
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('aMass', new T.BufferAttribute(massAttr, 1));
  geo.setAttribute('aAcc', new T.BufferAttribute(accAttr, 1));
  const mat = new T.ShaderMaterial({
    name: 'ESA Context BH gravitational-lens markers',
    transparent: true, depthWrite: false, blending: T.NormalBlending,
    uniforms: { uTime: { value: 0 }, uH: { value: 914 } },
    vertexShader: `
      attribute float aMass;
      attribute float aAcc;
      uniform float uH;
      varying float vAcc;
      varying float vSeed;
      void main() {
        vAcc = aAcc;
        vSeed = position.x * 13.7 + position.z * 29.1;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((0.020 * aMass) * uH / max(0.08, -mv.z), 10.0 * aMass, 28.0 * aMass);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying float vAcc;
      varying float vSeed;
      float ringProfile(float offset) { return exp(-offset * offset); }
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = length(q);
        if (r > 1.0) discard;
        float ang = atan(q.y, q.x);
        float pulse = 0.90 + 0.10 * sin(uTime * 2.0 + vSeed);
        // Pitch-black event-horizon shadow punching cleanly into the Milky Way backdrop
        float shadow = 1.0 - smoothstep(0.28, 0.44, r);
        // Razor-sharp photon ring + faint Einstein-ring gravitational lensing arcs
        float ring = ringProfile((r - 0.50) * 14.0) * pulse;
        float arcWave = 0.62 + 0.38 * cos(ang * 2.0 - uTime * 0.45 + vSeed);
        float einOuter = ringProfile((r - 0.68) * 9.0) * arcWave * 0.48;
        float halo = ringProfile((r - 0.52) * 3.8) * 0.24;
        vec3 dormCol = mix(vec3(0.84, 0.58, 1.0), vec3(0.88, 0.95, 1.0), smoothstep(-0.68, -0.46, -r));
        vec3 accCol = mix(vec3(1.0, 0.56, 0.18), vec3(1.0, 0.90, 0.66), smoothstep(-0.72, -0.44, -r));
        vec3 ringCol = mix(dormCol, accCol, vAcc);
        float glow = ring * 1.45 + einOuter + halo;
        vec3 col = mix(ringCol * glow, vec3(0.01, 0.012, 0.025), shadow * (1.0 - clamp(ring * 0.85, 0.0, 1.0)));
        float a = clamp(max(shadow * 0.92, clamp(glow * 0.82, 0.0, 0.96)), 0.0, 1.0);
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const pts = new T.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.still = true;
  pts.renderOrder = 14;
  group.add(pts);
  disposables.push(geo, mat);

  return {
    group,
    update(visible, time, viewH) {
      group.visible = !!visible;
      if (!group.visible) return;
      mat.uniforms.uTime.value = time;
      mat.uniforms.uH.value = viewH;
    },
    dispose() { disposables.forEach(d => d.dispose()); }
  };
}
