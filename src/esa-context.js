// Separate ESA Milky Way reference landmarks (NOT part of the Zenodo dip-candidate dataset).
// Shown by default in the 3D Star Map (toggleable off via "Landmarks").
// Dormant black-hole rows (Gaia BH1 to BH26) come strictly from ESA Gaia DR4
// gaiadr4.bh_two_body_orbit (confidence_level = 1, published_high = True;
// Gaia Collaboration et al. 2026, arXiv:2612.04279).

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
  publicId: 'The Sun (Sol)',
  shortId: 'Sun (Sol)',
  kind: 'home-star',
  isContext: true,
  isHome: true,
  stageType: 'solar-home',
  stageLabel: 'Our Home Star · G2V Reference',
  shortName: 'Our Star at the Heart of the Solar System',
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
  statusBadge: 'OUR STAR · HOME REFERENCE',
  classLabel: 'G2V Main-Sequence Star · Not in Catalogue',
  summary: 'Our own star, orbiting roughly 26,500 light-years from the Galactic Centre inside the Orion Spur. From the Sun-Earth L2 point 1.5 million km behind Earth, ESA\'s Gaia surveyed around 2 billion celestial objects (external ESA mission figure), heavily concentrated right here in our galactic neighbourhood (a tiny fraction of the Milky Way\'s hundreds of billions of stars).',
  hypothesis: 'A steady, middle-aged yellow-white main-sequence dwarf (~4.6 billion years old). When viewed up close, magnetic sunspot groups rotate across boiling convective granules while plasma loops arch through the corona. In total brightness, the Sun varies by less than ~0.1% over its 11-year cycle, serving as our quiet baseline against the much deeper dips in this catalogue.',
  caveat: 'Not part of the Gaia DR4 dip candidate catalogue (Gaia is far too sensitive to point at the Sun and keeps a 10-metre sunshield turned permanently toward it). Shown as our home reference landmark; photosphere contrast is HDR-adapted.'
};

// Nearest star system to the Sun (hierarchical triple star + all confirmed & candidate exoplanets).
// Strictly context-only published reference (NOT part of the Gaia DR4 dip candidate catalogue).
export const ALPHA_CEN_LANDMARK = (() => {
  const ra = hmsToDeg(14, 39, 36.5);
  const dec = dmsToDeg(-1, 60, 50, 2);
  const [l, b] = equToGal(ra, dec);
  // Real distance is 4.37 ly (0.000087 units at 50 kly/unit); place slightly offset only for display pin clarity.
  const pos = galToGalaxyUnits(l, b, 4.37);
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
    stageLabel: 'Nearest Star System · Hierarchical Triple',
    shortName: 'Our Closest Stellar Neighbour (A, B & Proxima)',
    headlineMetric: '4.37 ly',
    headlineUnit: 'Proxima: 4.24 ly',
    bp_rp: 0.80,
    abs_g: 4.38,
    ra_deg: +ra.toFixed(4),
    dec_deg: +dec.toFixed(4),
    gal_l: +l.toFixed(4),
    gal_b: +b.toFixed(4),
    distLy: 4.37,
    distLabel: '4.37 ly (AB) · 4.24 ly (Proxima)',
    massLabel: '1.10 + 0.91 + 0.12 M☉',
    spectralLabel: 'G2V + K1V + M5.5Ve',
    companionLabel: '2 confirmed · 2 candidate exoplanets',
    x: pos[0], y: pos[1], z: pos[2],
    coordsExact: true,
    statusBadge: 'NEARBY CONTEXT · NOT IN DATASET',
    classLabel: 'Hierarchical Triple Star · Not in Catalogue',
    summary: 'Just over four light-years from Earth sits a hierarchical triple star system: the Sun-like pair Alpha Centauri A (Rigil Kentaurus, G2V) and Alpha Centauri B (Toliman, K1V) locked in an eccentric 79.9-year orbit, orbited far outside (~8,700-13,000 AU, ~550,000 yr) by the faint flaring red dwarf Proxima Centauri.',
    hypothesis: 'Solid rings mark confirmed worlds (Proxima d and habitable-zone Proxima b); dashed rings mark unconfirmed or disputed candidates (the August 2025 JWST/MIRI gas-giant candidate S1 around Alpha Centauri A, and the outer disputed super-Earth Proxima c). Green translucent bands mark the approximate habitable zones.',
    caveat: 'Not part of the Gaia DR4 dip candidate catalogue. Faint Proxima Centauri (G ~ 8.95) is measured directly by Gaia, whereas ultra-bright Alpha Centauri A and B saturate Gaia\'s standard detectors. Stellar sizes, speeds, and Proxima\'s ~0.21-light-year separation are compressed so the entire system can be explored together. A historical 2012 signal around Alpha Centauri B ("Bb") was retracted in 2015 as an observing-window alias.',
    worlds: [
      { id: 'a', name: 'Alpha Centauri A', aka: 'Rigil Kentaurus', focus: 'a', status: 'STAR · G2V', tone: 'gold',
        spec: 'G2V · 1.10 M☉ · 1.22 R☉ · 5,790 K',
        stats: [{ k: 'Mass', v: '1.10 M☉' }, { k: 'Radius', v: '1.22 R☉' }, { k: 'Temp', v: '5,790 K' }],
        tagline: 'The closest Sun-like star to Earth, slightly warmer and ~1.5x brighter than our Sun.',
        note: 'Locked with Alpha Centauri B in an eccentric 79.91-year binary orbit (e = 0.519), their separation swings from 11.2 AU (roughly Saturn\'s distance) out to 35.6 AU (near Pluto).',
        highlight: 'At magnitude -0.01 it is far too bright for standard Gaia photometry detectors. Its habitable zone sits around 1.2 to 2.1 AU, where JWST candidate S1/C1 would travel.' },
      { id: 's1', name: 'Alpha Cen A S1 / C1', aka: 'JWST/MIRI 2025', focus: 's1', status: 'CANDIDATE', tone: 'warn',
        spec: '~1.0-1.1 R_Jup · ~225 K · P ~ 2-3 yr · ~1.5-2 AU',
        stats: [{ k: 'Radius', v: '~1.0-1.1 R_Jup' }, { k: 'Temp', v: '~225 K' }, { k: 'Orbit', v: 'P ~ 2-3 yr' }],
        tagline: 'A cold, Saturn-to-Jupiter-sized gas-giant candidate: one JWST/MIRI point source in the habitable zone, not yet confirmed.',
        note: 'Spotted as a faint 15.5 µm point source by JWST/MIRI in August 2024 (Beichman, Sanghi et al., Aug 2025 ApJL) and linked to a 2019 VLT/NEAR hint ("C1"). It did not reappear in Feb/Apr 2025 follow-ups, consistent with an eccentric (e ~ 0.4) orbit carrying it briefly behind the coronagraph.',
        highlight: 'Unconfirmed pending follow-up imaging. A gas giant itself has no solid surface, yet any large moons orbiting it at ~225 K would sit inside A\'s temperate habitable zone. (Rings shown here are illustrative.)' },
      { id: 'b', name: 'Alpha Centauri B', aka: 'Toliman', focus: 'b', status: 'STAR · K1V', tone: 'gold',
        spec: 'K1V · 0.91 M☉ · 0.86 R☉ · 5,260 K',
        stats: [{ k: 'Mass', v: '0.91 M☉' }, { k: 'Radius', v: '0.86 R☉' }, { k: 'Temp', v: '5,260 K' }],
        tagline: 'A slightly smaller, cooler orange-dwarf companion to Alpha Centauri A.',
        note: 'With roughly half the Sun\'s luminosity and a calmer, longer main-sequence lifetime, Toliman sweeps around the shared A+B barycentre every 79.91 years. Too bright for standard Gaia DR4 photometry.',
        highlight: 'No confirmed planets are known around B: a 2012 radial-velocity claim ("Bb", 3.2-day period) was withdrawn in 2015 as an observing-window alias, and JWST limits exclude bright giants nearby.' },
      { id: 'proxima', name: 'Proxima Centauri', aka: 'α Cen C · 4.24 ly', focus: 'proxima', status: 'STAR · M5.5Ve', tone: 'red',
        spec: 'M5.5Ve · 0.12 M☉ · 0.15 R☉ · ~3,050 K',
        stats: [{ k: 'Distance', v: '4.24 ly' }, { k: 'Mass', v: '0.12 M☉' }, { k: 'Temp', v: '~3,050 K' }],
        tagline: 'The single closest star to the Sun: a tiny, flaring red dwarf roughly 1.5x Jupiter\'s width.',
        note: 'Gravitationally bound to A+B on an immense ~550,000-year orbit roughly 8,700 to 13,000 AU (~0.21 ly) out (compressed here so the whole triple system fits in view). Fully convective and slow-burning, it will shine for trillions of years.',
        highlight: 'Unlike ultra-bright A and B, faint Proxima (G ~ 8.95) is measured directly by Gaia. Frequent X-ray and UV superflares bathe its close-in planets.' },
      { id: 'pd', name: 'Proxima d', aka: 'Faria et al. 2022', focus: 'pd', status: 'CONFIRMED', tone: 'ok',
        spec: '≥ 0.26 M⊕ · P = 5.12 d · 0.0289 AU',
        stats: [{ k: 'Min. mass', v: '≥ 0.26 M⊕' }, { k: 'Year', v: '5.12 days' }, { k: 'Distance', v: '0.0289 AU' }],
        tagline: 'One of the lightest exoplanets ever weighed by radial velocity - roughly twice Mars\'s mass.',
        note: 'Found with ESO\'s ultra-stable VLT/ESPRESSO spectrograph after detecting a stellar wobble of just ~40 cm/s. Orbiting well inside Proxima\'s habitable zone, it completes a full year every five Earth days.',
        highlight: 'At only ~4.3 million km from Proxima, if rocky, its surface is likely scorched (~360 K equilibrium) and stripped by stellar flares. (Surface appearance is illustrative.)' },
      { id: 'pb', name: 'Proxima b', aka: 'Anglada-Escudé 2016', focus: 'pb', status: 'CONFIRMED · HZ', tone: 'ok',
        spec: '≥ 1.07 M⊕ · P = 11.18 d · 0.0485 AU',
        stats: [{ k: 'Min. mass', v: '≥ 1.07 M⊕' }, { k: 'Year', v: '11.18 days' }, { k: 'Irradiance', v: '~65% Earth' }],
        tagline: 'The closest known exoplanet to Earth, orbiting squarely inside Proxima\'s habitable zone.',
        note: 'Slightly heavier than Earth at minimum, Proxima b circles its dim red sun every 11.18 days at just 0.0485 AU - receiving roughly two-thirds of Earth\'s total starlight, mostly in the infrared.',
        highlight: 'Likely tidally locked (one permanent dayside, one frozen nightside), though a spin-orbit resonance is possible. Shown as an illustrative "eyeball" ocean-and-ice world; whether it retained an atmosphere against Proxima\'s flares remains an open question.' },
      { id: 'pc', name: 'Proxima c', aka: 'Damasso et al. 2020', focus: 'pc', status: 'DISPUTED', tone: 'warn',
        spec: '~5.8-7 M⊕ · P ~ 5.2 yr · ~1.49 AU',
        stats: [{ k: 'Est. mass', v: '~5.8-7 M⊕' }, { k: 'Year', v: '~5.2 yr' }, { k: 'Temp', v: '~39 K' }],
        tagline: 'A cold, distant super-Earth or icy mini-Neptune candidate whose existence is still debated.',
        note: 'Proposed in 2020 from 17 years of HARPS/UVES radial velocities plus a tentative Hubble/Gaia astrometric hint on a wide 1.49 AU track. However, independent re-analyses (including Artigau et al. 2022) challenged the signal.',
        highlight: 'Shown on a dashed pale-blue orbit to reflect its disputed status. If real, it would be a frigid ~39 K world; longer Gaia astrometry and direct imaging will settle it.' }
    ]
  };
})();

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
  1: 'Classic DR3 Dormant BH + G-Type Star',
  2: 'Wide Dormant BH + Red Giant',
  3: '2nd Heaviest Gaia BH · Ancient Giant',
  4: 'Shortest-Orbit Gaia DR4 BH (~45 h)',
  6: 'Dormant BH + Hot Blue Subdwarf B',
  10: 'Dormant BH + Hot Blue Subdwarf B',
  15: 'Heaviest Known Gaia Stellar BH (~37 M☉)',
  16: 'Highly Eccentric Dormant BH (e = 0.90)',
  18: 'Heavy Dormant BH (~17.2 M☉)',
  21: 'Closest Known BH to Earth (~657 ly) + WD',
  26: '2nd Closest Known Gaia BH (~979 ly)'
};

function classifyBhCompanion(bp0, mg0, tag) {
  if (tag === 'WD') return { label: 'white dwarf', hex: '#DCEBFF', r: 0.30 };
  if (tag === 'sdB') return { label: 'hot subdwarf B (sdB) star', hex: '#8CC2FF', r: 0.44 };
  if (mg0 < 0.0) return { label: 'luminous giant (LPV)', hex: '#FFB870', r: 1.44 };
  if (mg0 < 2.2) {
    if (bp0 < 0.25) return { label: 'hot blue-white evolved star', hex: '#C8E0FF', r: 0.90 };
    if (bp0 > 1.05) return { label: 'red giant star', hex: '#FFA45B', r: 1.18 };
    return { label: 'yellow/metal-poor giant', hex: '#FFE2B8', r: 0.96 };
  }
  if (bp0 < 0.55) return { label: 'warm F-type star', hex: '#E8F1FF', r: 0.68 };
  if (bp0 < 0.85) return { label: 'Sun-like G-type star', hex: '#FFF0D2', r: 0.58 };
  if (bp0 < 1.05) return { label: 'late-G / early-K star', hex: '#FFD9A8', r: 0.54 };
  return { label: 'orange K-type dwarf', hex: '#FFC488', r: 0.50 };
}

function buildGaiaDr4BlackHoles() {
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  return GAIA_DR4_BH_ROWS.map(([num, sid, ra, dec, dpc, dly, m2, m2lo, m2hi, m1, per, ecc, inc, gmag, bp0, mg0, sol, tag]) => {
    const comp = classifyBhCompanion(bp0, mg0, tag);
    const name = `Gaia BH${num}`;
    const solTxt = sol === 'AS1' ? 'combined astrometric + RV (AstroSpectroSB1)' : 'astrometric (Orbital)';
    const perTxt = per < 10 ? `${per.toFixed(2)} d (~${Math.round(per * 24)} h)` : `${per.toLocaleString('en-US', { maximumFractionDigits: 1 })} d`;
    const prevTxt = tag === 'DR3' ? ' Originally published in El-Badry et al. (2023); updated with Gaia DR4 orbital solution.'
      : tag === 'PRE' ? ' Originally published by the Gaia Collaboration (2024) ahead of DR4; updated with Gaia DR4 solution.'
      : '';
    const extraNote = tag === 'WD' ? ' Visible companion is a compact white dwarf.'
      : tag === 'sdB' ? ' Visible companion is a hot blue subdwarf B (sdB) star.'
      : tag === 'LPV' ? ' Visible giant is flagged as a long-period variable in Gaia DR4.'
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
      stageLabel: 'Dormant Black Hole · Relativistic Lens (ESA DR4)',
      shortName: BH_HEADLINES[num] || `Gaia DR4 Dormant BH + ${comp.label}`,
      headlineMetric: `~${m2.toFixed(1)} M☉`,
      headlineUnit: `P = ${perTxt} · ${fmt(dly)} ly`,
      ra_deg: ra,
      dec_deg: dec,
      distLy: dly,
      distLabel: `~${fmt(dly)} ly (${fmt(dpc)} pc)`,
      massLabel: `~${m2.toFixed(1)} M☉ [${m2lo}-${m2hi}] BH + ~${m1.toFixed(2)} M☉ star`,
      companionLabel: `${comp.label} (G = ${gmag.toFixed(1)}, e = ${ecc.toFixed(2)}${inc != null ? `, i = ${inc.toFixed(0)}°` : ''})`,
      simbadIdent: `Gaia DR4 ${sid}`,
      summary: `Solid (confidence level 1) dormant stellar-mass black hole from ESA Gaia DR4 (gaiadr4.bh_two_body_orbit, ${solTxt}), at ~${fmt(dpc)} pc (~${fmt(dly)} ly) via 1/parallax. Orbital period ${perTxt}, eccentricity ${ecc.toFixed(2)}.${extraNote}${prevTxt}`,
      hypothesis: `With no luminous accretion disc, this ~${m2.toFixed(1)} solar-mass black hole is dark; shown as a pitch-black Schwarzschild shadow bending background starlight into Einstein-ring arcs while its ${comp.label} (~${m1.toFixed(2)} M☉) orbits and stretches into a lensed arc whenever passing behind the hole.`,
      caveat: 'External published ESA Gaia DR4 reference object (Gaia Collaboration et al. 2026, arXiv:2612.04279), strictly separate from the dip-candidate dataset. Event-horizon radius, orbit scale, and lensing amplitude are magnified for visual clarity.'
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
    stageLabel: 'Illustrative Relativistic Black Hole (Context)',
    shortName: 'Galactic Centre Supermassive Black Hole',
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
    summary: 'Supermassive black hole at the dynamical centre of the Milky Way (not part of the Gaia DR4 dip candidate catalogue). Shown strictly as a published galactic reference landmark alongside the Sun.',
    hypothesis: 'Hot, magnetized, radiatively inefficient plasma swirling around the event horizon, with gravitational lensing bending light from the far side of the accretion disc over and under the shadow and Doppler beaming brightening the approaching side.',
    caveat: 'External ESA / EHT / GRAVITY reference object, NOT detected or included in this Zenodo v1.0.0 dip candidate catalogue. Visual is an illustrative relativistic raymarch, not a direct telescope image.'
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
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = length(q);
        if (r > 1.0) discard;
        float ang = atan(q.y, q.x);
        float pulse = 0.90 + 0.10 * sin(uTime * 2.0 + vSeed);
        // Pitch-black event-horizon shadow punching cleanly into the Milky Way backdrop
        float shadow = 1.0 - smoothstep(0.28, 0.44, r);
        // Razor-sharp photon ring + faint Einstein-ring gravitational lensing arcs
        float ring = exp(-pow((r - 0.50) * 14.0, 2.0)) * pulse;
        float arcWave = 0.62 + 0.38 * cos(ang * 2.0 - uTime * 0.45 + vSeed);
        float einOuter = exp(-pow((r - 0.68) * 9.0, 2.0)) * arcWave * 0.48;
        float halo = exp(-pow((r - 0.52) * 3.8, 2.0)) * 0.24;
        vec3 dormCol = mix(vec3(0.84, 0.58, 1.0), vec3(0.88, 0.95, 1.0), smoothstep(0.68, 0.46, r));
        vec3 accCol = mix(vec3(1.0, 0.56, 0.18), vec3(1.0, 0.90, 0.66), smoothstep(0.72, 0.44, r));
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
