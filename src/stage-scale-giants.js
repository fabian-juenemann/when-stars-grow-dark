// Twenty size comparisons for Explore. GIANTS.md lists the measurements,
// model assumptions and image credits. This is separate from the Gaia sample.

import * as T from 'three';
import { makeStarAsset, applyCanonicalSun, getGlobalStarFilter, onStarFilterChange } from './star-assets.js';
import { ensureSunMaps, sunTurnTowards, SUN_SPIN } from './sun-maps.js';
import { proveSun, renewSunCorona, sunImageState, sunMissing, sunView } from './sun-corona.js';
import { GIANTS, REFERENCES } from './proof-giants.js';
import { OUTLINE } from './proof-sources.js';
import { GAIA, bodyLayer, creditOf, earthLayer } from './picture-caption.js';
import { clamp, random } from '/saltkit/engine/math.js';
import { loadTexture, optionalAsset, twice } from './optional-asset.js';
import { EARTH_CLOUDS, EARTH_DOT_MAPS, earthClouds } from './earth-clouds.js';
import { fitVerticalFov } from '/saltkit/engine/viewport.js';
import { fadeNearCamera } from '/saltkit/engine/surface-approach.js';
import { BLACK_HOLE_PATH_GLSL, acquireBlackHoleTransfer } from './black-hole-stage.js';
import { prebake, takeBaked } from './bake-slice.js';
import { QUIPU_OBSERVER, QUIPU_TRACERS, SLOAN_COUNT, SLOAN_TRACERS } from './giant-tracers.js';
import {
  JUPITER_2K, SITE, equToGal, galToGalaxyUnits, galToSunLy, LY_PER_PC, KM_PER_AU as KM_AU, KM_PER_LY as KM_LY
} from './config.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const CMB_RADIUS_GLY = 45.25;
const HORIZON_RADIUS_GLY = 46.5;
const REFERENCE_BURST_MLY = 16_437.205;
// Nominal equatorial diameters and nominal solar diameter, IAU 2015 B3.
const KM_EARTH = 12_756.2;
const KM_JUP = 142_984;
const JUP_POLE_RATIO = 66_854 / (KM_JUP / 2);
const EARTH_POLE_RATIO = 6_356.8 / (KM_EARTH / 2);
const KM_SUN = 1_391_400;
const KM_KLY = KM_LY * 1e3;
const KM_MLY = KM_LY * 1e6;
const KM_GLY = KM_LY * 1e9;
const KM_LIGHT_DAY = 299_792.458 * 86400;
const RS_PER_MSUN_KM = 2 * 1.3271244e11 / (299_792.458 ** 2);
const TON_DIAM_KM = 2 * RS_PER_MSUN_KM * 10 ** 10.61;
const IC_SPAN_MLY = 0.850 * LY_PER_PC / 0.674;

// Local coordinates use the Sun as the origin of each sightline.
// Distant objects use the radial compression of the survey map.
function localAnchor(ra, dec, pc, minD, maxD, viewD, domain = 'mw') {
  const [x, y, z] = galToGalaxyUnits(...equToGal(ra, dec), pc * LY_PER_PC);
  return { domain, x, y, z, minD, maxD, viewD };
}

function distantAnchor(ra, dec, mly, minD, maxD, viewD) {
  const radius = mly < 54 ? 60 * (mly / 54) ** 0.55
    : 60 + 500 * Math.log(mly / 54) / Math.log(46500 / 54);
  const [x, y, z] = galToSunLy(...equToGal(ra, dec), radius);
  return { domain: 'cosmic', x, y, z, minD, maxD, viewD };
}

export const SCALE_GIANTS_LIST = [
  {
    id: 'jupiter', rank: '01', name: 'Jupiter', short: 'Jupiter', tier: 'planet',
    tierLabel: 'Gas giant', status: 'Reference', tone: 'gold',
    diamKm: KM_JUP, diamLabel: '142,984 km', distLabel: '5.2 AU orbit', locLabel: 'Solar System',
    heroR: 2.35, layout: 'side',
    ruler: { span: '142,984 km', mid: '71,492 km', note: 'Nominal equatorial diameter' },
    ratio: { ref: 'Earth', ratioText: '11.2x as wide', refPct: 100 * KM_EARTH / KM_JUP, color: '#58b4ff' },
    stats: [{ k: 'Equator', v: '142,984 km' }, { k: 'Spin', v: '~10 hours' }, { k: 'Mass', v: '318 Earths' }],
    tagline: 'Eleven Earths fit across the equator of Jupiter.',
    note: 'Its rapid spin pushes the equator outwards. The distance from pole to pole is about 9,300 km shorter than the width across the equator.',
    highlight: 'The two widths use the equator. The dark belts and pale zones trace winds blowing in opposite directions.',
    visual: { kind: 'planet', palette: 'jupiter' },
    refs: [{ type: 'earth', id: 'earth', label: 'Earth', sub: '12,756 km', diamKm: KM_EARTH, color: 0x58b4ff }],
    flyKey: 'solar:jupiter',
    world: { domain: 'solar' }
  },
  {
    id: 'hatp67b', rank: '02', name: 'HAT-P-67 b', short: 'HAT-P-67 b', tier: 'planet',
    tierLabel: 'Hot gas giant', status: 'Transit', tone: 'ok',
    diamKm: KM_JUP * 2.140, diamLabel: '~306,000 km', distLabel: '~1,210 ly', locLabel: 'Milky Way · Hercules',
    heroR: 2.25, layout: 'side',
    ruler: { span: '~306,000 km', mid: '153,000 km', note: 'Diameter from the transit radius · Wang et al. (2025)' },
    ratio: { ref: 'Jupiter', ratioText: '2.14x as wide', refPct: 100 / 2.14, color: '#e6a468' },
    credit: 'Illustration · Wang et al. (2025) · Gully-Santiago et al. (2024)',
    stats: [{ k: 'Jupiter radii', v: '2.14' }, { k: 'Period', v: '4.81 days' }, { k: 'Density', v: '0.061 g/cm³' }],
    tagline: 'Helium streams ahead of a planet twice as wide as Jupiter.',
    note: 'Astronomers detected helium absorbing starlight before the planet crossed its star. This suggests that escaping gas streams far ahead along the orbit.',
    highlight: 'The diameter comes from transits. The colours and a short stretch of the helium stream are illustrative.',
    visual: { kind: 'planet', palette: 'hotjup' },
    refs: [
      { type: 'jupiter', id: 'jup', label: 'Jupiter', sub: '142,984 km', diamKm: KM_JUP, color: 0xe6a468 },
      { type: 'earth', id: 'earth', label: 'Earth', sub: '12,756 km', diamKm: KM_EARTH, color: 0x58b4ff }
    ],
    flyKey: 'GIANT_POS_hatp67b',
    world: localAnchor(256.6107083, 44.7768861, 370.1, 0.02, 0.68, 0.055)
  },
  {
    id: 'sun', rank: '03', name: 'The Sun (Sol)', short: 'The Sun', tier: 'star',
    tierLabel: 'G2 V star', status: 'Reference', tone: 'gold',
    diamKm: KM_SUN, diamLabel: '1.39 million km', distLabel: '1 AU', locLabel: 'Solar System',
    heroR: 2.40, layout: 'side',
    ruler: { span: '1,391,400 km', mid: '695,700 km', note: 'Nominal solar diameter · IAU 2015' },
    ratio: { ref: 'Jupiter', ratioText: '9.73x as wide', refPct: 100 * KM_JUP / KM_SUN, color: '#e6a468' },
    stats: [{ k: 'Radius', v: '695,700 km' }, { k: 'Temperature', v: '5,772 K' }, { k: 'Width', v: '109 Earths' }],
    tagline: 'Sunlight escapes from the photosphere, a thin layer of hot gas.',
    note: 'Bright granules mark hot gas rising. The darker lanes between them trace cooler gas sinking back. The nominal solar radius gives a common scale for other stars.',
    highlight: 'The small ring helps locate Earth. The dot inside it shows the size of the planet.',
    visual: { kind: 'star', isSun: true, archetype: 'solar-g', bpRp: 0.82, absG: 4.67, seed: 5772 },
    refs: [
      { type: 'jupiter', id: 'jup', label: 'Jupiter', sub: '142,984 km', diamKm: KM_JUP, color: 0xe6a468 },
      { type: 'pin', id: 'earth', label: 'Earth', sub: '12,756 km', diamKm: KM_EARTH, color: 0x58b4ff }
    ],
    flyKey: 'solar:sun',
    world: { domain: 'solar' }
  },
  {
    id: 'rigel', rank: '04', name: 'Rigel (Beta Orionis)', short: 'Rigel', tier: 'star',
    tierLabel: 'Blue supergiant', status: 'Estimate', tone: 'ok',
    diamKm: KM_SUN * 78.9, diamLabel: '~110 million km', distLabel: '~860 ly', locLabel: 'Milky Way · Orion',
    heroR: 1.95, layout: 'orbit',
    ruler: { span: '~0.73 AU', mid: '0.37 AU', note: 'Approximate photospheric diameter' },
    ratio: { ref: 'Sun', ratioText: '79x as wide', refPct: 100 / 78.9, color: '#ffe49e', magnified: true },
    credit: 'Illustration · Moravveji et al. (2012) · Chesneau et al. (2014)',
    stats: [{ k: 'Radius', v: '79 ± 7 R☉' }, { k: 'Luminosity', v: '~117,000 L☉' }, { k: 'Temperature', v: '12,100 K' }],
    tagline: 'Rigel marks a foot of Orion. A hot wind flows from its blue-white surface.',
    note: 'Combining an angular diameter with a distance gives a physical radius. At 264 parsecs, the visible surface would reach almost to the mean orbit of Mercury.',
    highlight: 'The rings use orbital semimajor axes. The actual orbit of Mercury is eccentric and crosses this radius.',
    visual: { kind: 'star', archetype: 'blue-supergiant', bpRp: -0.03, absG: -7.84, seed: 12100, temperatureK: 12100, shell: 'wind', smoothSphere: true },
    refs: [
      { type: 'ring', id: 'merc', label: 'Mercury orbit', sub: '0.39 AU', diamKm: 2 * 0.387 * KM_AU, color: 0xd0c8bc, phase: 0.8 },
      { type: 'ring', id: 'venus', label: 'Venus orbit', sub: '0.72 AU', diamKm: 2 * 0.723 * KM_AU, color: 0xf4d294, phase: 2.6 },
      { type: 'ring', id: 'earth', label: 'Earth orbit', sub: '1.00 AU', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: -0.9 }
    ],
    flyKey: 'GIANT_POS_rigel',
    world: localAnchor(78.6344671, -8.2016384, 264, 0.02, 0.62, 0.048)
  },
  {
    id: 'antares', rank: '05', name: 'Antares A', short: 'Antares', tier: 'star',
    tierLabel: 'Red supergiant', status: 'Estimate', tone: 'ok',
    diamKm: KM_SUN * 680, diamLabel: '~946 million km', distLabel: '~550 ly', locLabel: 'Milky Way · Scorpius',
    heroR: 1.90, layout: 'orbit',
    ruler: { span: '~6.3 AU', mid: '3.2 AU', note: 'Infrared continuum diameter' },
    ratio: { ref: 'Sun', ratioText: '680x as wide', refPct: 100 / 680, color: '#ffe49e', magnified: true },
    credit: 'Illustration · Ohnaka et al. (2013) · VLTI and AMBER',
    stats: [{ k: 'Radius', v: '~680 R☉' }, { k: 'Diameter', v: '~6.3 AU' }, { k: 'Temperature', v: '~3,660 K' }],
    tagline: 'In the heart of Scorpius, gas moves far above the surface of Antares.',
    note: 'Interferometry resolves the disc in infrared light. In wavelengths absorbed by carbon monoxide, the star appears larger because the gas extends beyond the photosphere.',
    highlight: 'At this distance estimate, Earth and Mars would orbit inside the visible surface. Jupiter would lie outside.',
    visual: { kind: 'star', archetype: 'red-supergiant', bpRp: 2.35, absG: -5.28, seed: 3660, temperatureK: 3660, shell: 'softdust' },
    refs: [
      { type: 'ring', id: 'earth', label: 'Earth orbit', sub: '1.0 AU (inside)', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: 2.1 },
      { type: 'ring', id: 'mars', label: 'Mars orbit', sub: '1.52 AU (inside)', diamKm: 2 * 1.524 * KM_AU, color: 0xe8825e, phase: -0.5 },
      { type: 'ring', id: 'jup', label: 'Jupiter orbit', sub: '5.20 AU', diamKm: 2 * 5.204 * KM_AU, color: 0xeec088, phase: 0.7 }
    ],
    flyKey: 'GIANT_POS_antares',
    world: localAnchor(247.3519154, -26.4320026, 170, 0.02, 0.62, 0.045)
  },
  {
    id: 'betelgeuse', rank: '06', name: 'Betelgeuse', short: 'Betelgeuse', tier: 'star',
    tierLabel: 'Red supergiant', status: 'Model', tone: 'gold',
    diamKm: KM_SUN * 764, diamLabel: '~1.06 billion km', distLabel: '~550 ly', locLabel: 'Milky Way · Orion',
    heroR: 1.95, layout: 'orbit',
    ruler: { span: '~7.1 AU', mid: '3.55 AU', note: 'Pulsation model · Joyce et al. (2020)' },
    ratio: { ref: 'Sun', ratioText: '764x as wide', refPct: 100 / 764, color: '#ffe49e', magnified: true },
    credit: 'Illustration · Joyce et al. (2020) · Montargès et al. (2021)',
    stats: [{ k: 'Radius', v: '~764 R☉' }, { k: 'Diameter', v: '~7.1 AU' }, { k: 'Pulsation', v: '~400 days' }],
    tagline: 'During the Great Dimming of 2019 and 2020, the southern side of Betelgeuse faded.',
    note: 'Cooling and newly formed dust obscured part of the disc. Separately, models of the pulsations suggest a radius near 764 solar radii, with a range of roughly 700 to 880.',
    highlight: 'The dust veil illustrates the dimming. The dashed circles show Earth and a distance in the asteroid belt.',
    visual: { kind: 'star', archetype: 'red-supergiant', bpRp: 2.45, absG: -5.85, seed: 3500, temperatureK: 3600, shell: 'betel' },
    refs: [
      { type: 'ring', id: 'earth', label: 'Earth orbit', sub: '1.0 AU (inside)', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: 2.3 },
      { type: 'ring', id: 'belt', label: 'Asteroid Belt', sub: '2.7 AU (inside)', diamKm: 2 * 2.7 * KM_AU, color: 0xb2bccb, phase: -0.7 },
      { type: 'ring', id: 'jup', label: 'Jupiter orbit', sub: '5.20 AU', diamKm: 2 * 5.204 * KM_AU, color: 0xeec088, phase: 0.6 }
    ],
    flyKey: 'GIANT_POS_betelgeuse',
    world: localAnchor(88.792939, 7.407064, 168.1, 0.02, 0.62, 0.045)
  },
  {
    id: 'vycma', rank: '07', name: 'VY Canis Majoris', short: 'VY CMa', tier: 'star',
    tierLabel: 'Red hypergiant', status: 'Estimate', tone: 'ok',
    diamKm: KM_SUN * 1420, diamLabel: '~1.98 billion km', distLabel: '~3,820 ly', locLabel: 'Milky Way · Canis Major',
    heroR: 2.00, layout: 'orbit',
    ruler: { span: '~13.2 AU', mid: '6.6 AU', note: 'Photosphere only · 1,420 ± 120 solar radii' },
    ratio: { ref: 'Sun', ratioText: '1,420x as wide', refPct: 100 / 1420, color: '#ffe49e', magnified: true },
    credit: 'Illustration · Wittkowski et al. (2012) · Humphreys et al. (2021)',
    stats: [{ k: 'Radius', v: '~1,420 R☉' }, { k: 'Diameter', v: '~13.2 AU' }, { k: 'Temperature', v: '~3,490 K' }],
    tagline: 'Light takes nearly two hours to cross the diameter of VY Canis Majoris.',
    note: 'Infrared interferometry separates the photosphere from the surrounding molecules. Hubble reveals knots and arcs of dust from repeated episodes of mass loss.',
    highlight: 'At this radius the orbit of Jupiter falls inside the star. The scene compresses the much larger dust cloud.',
    visual: { kind: 'star', archetype: 'red-supergiant', bpRp: 2.85, absG: -9.40, seed: 3490, temperatureK: 3490, cells: 0.33, shell: 'vycma' },
    refs: [
      { type: 'ring', id: 'earth', label: 'Earth orbit', sub: '1.0 AU (inside)', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: 2.0 },
      { type: 'ring', id: 'jup', label: 'Jupiter orbit', sub: '5.2 AU (inside)', diamKm: 2 * 5.204 * KM_AU, color: 0xeec088, phase: 2.55 },
      { type: 'ring', id: 'sat', label: 'Saturn orbit', sub: '9.54 AU', diamKm: 2 * 9.537 * KM_AU, color: 0xf8dc8e, phase: 0.7 }
    ],
    flyKey: 'GIANT_POS_vycma',
    world: localAnchor(110.7430256, -25.7675540, 1170, 0.04, 1.4, 0.14)
  },
  {
    id: 'stephenson2_18', rank: '08', name: 'Stephenson 2-18', short: 'Step. 2-18', tier: 'star',
    tierLabel: 'Red supergiant', status: 'Uncertain', tone: 'warn',
    diamKm: KM_SUN * 2150, diamLabel: '~3 billion km (model)', distLabel: '~18 kly model', locLabel: 'Milky Way · Scutum · DFK 1',
    heroR: 2.05, layout: 'orbit',
    ruler: { span: '~20 AU', mid: '10 AU', note: 'Model at 5.5 kpc · Distance uncertain' },
    ratio: { ref: 'Sun', ratioText: '~2,150x as wide', refPct: 100 / 2150, color: '#ffe49e', magnified: true },
    credit: 'Illustration · Fok et al. (2012) · Negueruela et al. (2012)',
    stats: [{ k: 'Model radius', v: '~2,150 R☉' }, { k: 'Diameter', v: '~20 AU' }, { k: 'Assumed distance', v: '5.5 kpc' }],
    tagline: 'Would the surface of this star reach the orbit of Saturn?',
    note: 'One fit to the infrared light gives a temperature of 3,200 K. At the assumed cluster distance this implies a radius of 10 AU. Membership of the cluster remains uncertain.',
    highlight: 'Saturn lies just inside this model. A smaller distance or a higher temperature would reduce the inferred radius.',
    visual: { kind: 'star', archetype: 'red-supergiant', bpRp: 3.15, absG: -10.50, seed: 3200, temperatureK: 3200, cells: 0.36, shell: 'softdust' },
    refs: [
      { type: 'ring', id: 'earth', label: 'Earth', sub: '1.0 AU (inside)', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: 2.4 },
      { type: 'ring', id: 'jup', label: 'Jupiter', sub: '5.2 AU (inside)', diamKm: 2 * 5.204 * KM_AU, color: 0xeec088, phase: -1.1 },
      { type: 'ring', id: 'sat', label: 'Saturn', sub: '9.54 AU (inside)', diamKm: 2 * 9.537 * KM_AU, color: 0xf8dc8e, phase: 1.2 },
      { type: 'ring', id: 'ura', label: 'Uranus', sub: '19.2 AU', diamKm: 2 * 19.19 * KM_AU, color: 0x7fd8e4, phase: -0.3 }
    ],
    flyKey: 'GIANT_POS_stephenson2_18',
    world: localAnchor(279.7599167, -6.0862778, 5500, 0.08, 3.4, 0.28)
  },
  {
    id: 'sgra', rank: '09', name: 'Sagittarius A*', short: 'Sgr A*', tier: 'bh',
    tierLabel: 'Galactic centre', status: 'Orbital mass', tone: 'ok',
    diamKm: 2 * RS_PER_MSUN_KM * 4.3e6, diamLabel: '~25.4 million km', distLabel: '~27 kly', locLabel: 'Milky Way · Sagittarius',
    heroR: 0.72, layout: 'orbit',
    ruler: { span: '~0.17 AU', mid: '0.085 AU', note: 'Non-spinning model · Horizon diameter' },
    ratio: { ref: 'Sun', ratioText: '18.3x as wide', refPct: 100 * KM_SUN / (2 * RS_PER_MSUN_KM * 4.3e6), color: '#ffe49e' },
    credit: 'Schwarzschild model · GRAVITY Collaboration · Event Horizon Telescope',
    stats: [{ k: 'Horizon', v: '~0.17 AU' }, { k: 'Mass', v: '4.3M M☉' }, { k: 'Shadow', v: '~0.44 AU' }],
    tagline: 'Stars orbiting an unseen mass reveal the black hole at the centre of the Milky Way.',
    note: 'The Event Horizon Telescope resolved a bright radio ring around a dark region. In a non-spinning model, light bending makes the distant shadow about 2.6 times as wide as the horizon.',
    highlight: 'The amber dashes mark the model horizon. The glowing gas is a simulation. The outer circles show orbital distances.',
    visual: { kind: 'bh', discGain: 0.73, rsWorld: 0.72, jet: 0, tiltX: 0.10, tiltZ: 0.14, colLow: [0.41,0.095,0.022], colMid: [1.32,0.55,0.15], colHi: [1.70,1.35,0.94], ringCol: [1.55,1.08,0.58] },
    refs: [
      { type: 'ring', id: 'merc', label: 'Mercury orbit', sub: '0.39 AU', diamKm: 2 * 0.387 * KM_AU, color: 0xd0c8bc, phase: 0.5 },
      { type: 'ring', id: 'venus', label: 'Venus orbit', sub: '0.72 AU', diamKm: 2 * 0.723 * KM_AU, color: 0xf4d294, phase: -1.8 }
    ],
    flyKey: 'SGR_A',
    world: { domain: 'alias', aliasId: 'SGR_A' }
  },
  {
    id: 'm87', rank: '10', name: 'M87* (Powehi)', short: 'M87*', tier: 'bh',
    tierLabel: 'M87 nucleus', status: 'EHT mass', tone: 'ok',
    diamKm: 2 * RS_PER_MSUN_KM * 6.5e9, diamLabel: '~38 billion km', distLabel: '~55 Mly', locLabel: 'Virgo Cluster · Messier 87',
    heroR: 0.96, layout: 'orbit',
    ruler: { span: '~257 AU', mid: '128 AU', note: 'Non-spinning model · Horizon diameter' },
    ratio: { ref: 'Neptune orbit', ratioText: '4.27x as wide', refPct: 100 * 60.14 * KM_AU / (2 * RS_PER_MSUN_KM * 6.5e9), color: '#5c96ff' },
    credit: 'Schwarzschild model · Event Horizon Telescope Collaboration (2019)',
    stats: [{ k: 'Horizon', v: '~257 AU' }, { k: 'Mass', v: '6.5B M☉' }, { k: 'Shadow', v: '~667 AU' }],
    tagline: 'In 2019 the Event Horizon Telescope revealed the first image of a black hole shadow.',
    note: 'Radio interferometry resolved hot plasma around the dark centre of M87. A jet from the nucleus extends thousands of light-years beyond this close view.',
    mapNote: 'Radio interferometry resolved hot plasma around the dark centre of M87. A jet from the nucleus extends for thousands of light-years.',
    highlight: 'The model horizon spans four Neptune orbits. The jet is shown at an illustrative angle to expose the disc.',
    visual: { kind: 'bh', rsWorld: 0.96, jet: 1, tiltX: 0.32, tiltZ: 0.27, colLow: [0.53,0.09,0.02], colMid: [1.41,0.47,0.10], colHi: [1.75,1.29,0.82], ringCol: [1.55,0.92,0.42], jetCol: 0x80c8ff },
    refs: [
      { type: 'ring', id: 'nep', label: 'Neptune orbit', sub: '30 AU', diamKm: 2 * 30.07 * KM_AU, color: 0x5c96ff, phase: 2.1 },
      { type: 'ring', id: 'voy', label: '1 light-day', sub: '173 AU', diamKm: 2 * KM_LIGHT_DAY, color: 0x7ef0c2, phase: 0.6 },
      { type: 'ring', id: 'ld', label: '2 light-days', sub: '346 AU', diamKm: 4 * KM_LIGHT_DAY, color: 0xf4d294, phase: -1.3 }
    ],
    flyKey: 'GIANT_POS_m87',
    world: distantAnchor(187.7059167, 12.3911222, 16.8 * LY_PER_PC, 15, 210, 34)
  },
  {
    id: 'ton618', rank: '11', name: 'TON 618', short: 'TON 618', tier: 'bh',
    tierLabel: 'Quasar', status: 'Estimate', tone: 'gold',
    diamKm: TON_DIAM_KM, diamLabel: '~241 billion km', distLabel: '~18.3 Gly', locLabel: 'Canes Venatici · z = 2.219 · Comoving',
    heroR: 0.98, layout: 'orbit',
    ruler: { span: '~1,610 AU', mid: '804 AU', note: 'Non-spinning model · Uncertain mass' },
    ratio: { ref: 'Neptune orbit', ratioText: '26.7x as wide', refPct: 100 * 60.14 * KM_AU / TON_DIAM_KM, color: '#5c96ff' },
    credit: 'Schwarzschild model · Ge et al. (2019) · H-beta mass estimate',
    stats: [{ k: 'Horizon', v: '~1,610 AU' }, { k: 'Mass', v: '~41B M☉' }, { k: 'Redshift', v: '2.219' }],
    tagline: 'The width of a hydrogen line offers a clue to the mass powering this quasar.',
    note: 'Gas moving at different speeds broadens the line. A mass estimate from one spectrum depends on the inferred size and geometry of the gas cloud.',
    highlight: 'Ge and colleagues obtained about 41 billion solar masses. The horizon shown assumes that mass and zero spin.',
    visual: { kind: 'bh', discGain: 1.15, rsWorld: 0.98, jet: 0.25, tiltX: -0.02, tiltZ: -0.14, colLow: [0.43,0.36,0.39], colMid: [0.92,0.99,1.12], colHi: [1.34,1.44,1.70], ringCol: [1.12,1.20,1.42], jetCol: 0xc4d2ea },
    refs: [
      { type: 'ring', id: 'nep', label: 'Neptune orbit', sub: '30 AU', diamKm: 2 * 30.07 * KM_AU, color: 0x5c96ff, phase: 2.9 },
      { type: 'ring', id: 'voy', label: '1 light-day', sub: '173 AU', diamKm: 2 * KM_LIGHT_DAY, color: 0x7ef0c2, phase: 2.0 },
      { type: 'ring', id: 'lw', label: '1 light-week', sub: '~1,210 AU', diamKm: 14 * KM_LIGHT_DAY, color: 0xf4d294, phase: 0.5 },
      { type: 'ring', id: 'lm', label: '2 light-weeks', sub: '~2,420 AU', diamKm: 28 * KM_LIGHT_DAY, color: 0x8cc8ff, phase: -1.4 }
    ],
    flyKey: 'GIANT_POS_ton618',
    world: distantAnchor(187.1040200, 31.4771172, 18323.262, 210, 920, 68)
  },
  {
    id: 'phoenixa', rank: '12', name: 'Phoenix A* (model)', short: 'Phoenix A*', tier: 'bh',
    tierLabel: 'Phoenix nucleus', status: 'Scenario', tone: 'warn',
    diamKm: 2 * RS_PER_MSUN_KM * 1e11, diamLabel: '~3,950 AU (model)', distLabel: '~7.4 Gly', locLabel: 'Phoenix Cluster · z = 0.596 · Comoving',
    heroR: 1.00, layout: 'orbit',
    ruler: { span: '~3,950 AU', mid: '1,975 AU', note: 'Hypothetical mass · Non-spinning model' },
    ratio: { ref: 'TON 618', ratioText: '2.45x as wide', refPct: 100 * TON_DIAM_KM / (2 * RS_PER_MSUN_KM * 1e11), color: '#9cc8ff' },
    credit: 'Illustrative extreme case · Brockamp et al. (2016)',
    stats: [{ k: 'Model', v: '100B M☉' }, { k: 'Horizon', v: '~3,950 AU' }, { k: 'Redshift', v: '0.596' }],
    tagline: 'How large could a black hole grow at the centre of the Phoenix Cluster?',
    note: 'Brockamp and colleagues considered extreme growth in a galaxy fed by cooling gas. The mass of 100 billion Suns is a hypothetical case. The true mass remains uncertain.',
    highlight: 'With zero spin the horizon diameter scales directly with mass. Halving the assumed mass halves the width.',
    visual: { kind: 'bh', obscure: 0.45, rsWorld: 1.00, jet: 0.58, tiltX: 0.04, tiltZ: -0.22, colLow: [0.64,0.26,0.09], colMid: [1.36,1.00,0.70], colHi: [1.62,1.54,1.46], ringCol: [1.32,1.08,0.82], jetCol: 0xc8d2e2 },
    refs: [
      { type: 'ring', id: 'ton', label: 'TON 618 model', sub: '~804 AU radius', diamKm: TON_DIAM_KM, color: 0x9cc8ff, phase: 2.2 },
      { type: 'ring', id: 'lmo', label: '30 light-days', sub: '~5,190 AU', diamKm: 60 * KM_LIGHT_DAY, color: 0xf4d294, phase: 0.4 }
    ],
    flyKey: 'GIANT_POS_phoenixa',
    world: distantAnchor(356.1830, -42.7201, 7387.674, 190, 820, 64)
  },
  {
    id: 'tarantula', rank: '13', name: 'Tarantula Nebula', short: 'Tarantula', tier: 'nebula',
    tierLabel: '30 Doradus', status: 'Webb', tone: 'ok',
    diamKm: 340 * KM_LY, diamLabel: '~340 ly field', distLabel: '~163 kly', locLabel: 'Dorado · Large Magellanic Cloud',
    heroR: 3.10, layout: 'side',
    ruler: { span: '~340 ly', mid: '170 ly', note: 'Width of the original Webb mosaic' },
    ratio: { ref: 'Orion Nebula', ratioText: '14x as wide', refPct: 100 * 24 / 340, color: '#ff9ec2' },
    credit: 'ESA/Webb, NASA, CSA and STScI · NIRCam · CC BY 4.0',
    stats: [{ k: 'Webb field', v: '~340 ly' }, { k: 'Cluster', v: 'R136' }, { k: 'Camera', v: 'NIRCam' }],
    tagline: 'Intense winds from young stars in the cluster R136 hollow out a cavity in the nebula.',
    note: 'Webb records infrared light from gas, dust and newly formed stars. Colour reveals differences between wavelengths. The nebula continues beyond the softened edges of the mosaic.',
    mapNote: 'Webb recorded infrared light from the gas, the dust and the newly formed stars of this nebula.',
    highlight: 'About fourteen Orion Nebulae would fit across this field. The comparison uses 24 light-years for the nebula. Spitzer shows part of it.',
    visual: { kind: 'jwst_nebula', tex: './assets/giants/tarantula.webp', width: 1024, aspect: 4 / 3 },
    refs: [
      { type: 'orion', id: 'orion', label: 'Orion Nebula', sub: '~24 ly', diamKm: 24 * KM_LY, color: 0xff9ec2 },
      { type: 'pin', id: 'prox', label: 'Sun to Proxima', sub: '~4.246 ly', diamKm: 4.246 * KM_LY, color: 0xffe49e }
    ],
    flyKey: 'GIANT_POS_tarantula',
    world: localAnchor(84.698375, -69.0952667, 163000 / LY_PER_PC, 1, 14, 1.35, 'lmc')
  },
  {
    id: 'condor', rank: '14', name: 'Condor Galaxy', short: 'Condor Gal.', tier: 'galaxy',
    tierLabel: 'NGC 6872', status: 'Composite', tone: 'ok',
    diamKm: 522 * KM_KLY, diamLabel: '~522 kly', distLabel: '~212 Mly', locLabel: 'Pavo · Interacting galaxies',
    heroR: 3.45, layout: 'side',
    ruler: { span: '~522 kly', mid: '261 kly', note: 'Reported extent of the tidal arms' },
    ratio: { ref: 'Milky Way', ratioText: '~5.2x as wide', refPct: 100 * 100 / 522, color: '#9ec4ff' },
    credit: 'NASA Goddard, ESO, JPL-Caltech and DSS · Ultraviolet, visible and infrared',
    stats: [{ k: 'Arm span', v: '~522 kly' }, { k: 'Companion', v: 'IC 4970' }, { k: 'UV', v: 'GALEX' }],
    tagline: 'Ultraviolet light reveals young stars in two enormous tidal arms.',
    note: 'A close encounter with IC 4970 helped stretch NGC 6872. Look for the small, pale companion just above the nucleus. The blue patches along the arms trace recent star formation.',
    mapNote: 'A close encounter with IC 4970 helped stretch NGC 6872. Stars formed recently along its arms.',
    highlight: 'The ruler gives the published arm span. The faint ends fade in this composite. The comparison discs are illustrations.',
    visual: { kind: 'condor_img', tex: './assets/giants/condor.webp', width: 1280, aspect: 16 / 9 },
    refs: [
      { type: 'mw', id: 'mw', label: 'Milky Way', sub: '100 kly', diamKm: 100 * KM_KLY, color: 0xffe4b8 },
      { type: 'mw', id: 'm31', label: 'Andromeda', sub: '~152 kly', diamKm: 152 * KM_KLY, color: 0x9ec4ff }
    ],
    flyKey: 'GIANT_POS_condor',
    world: distantAnchor(304.2350105, -70.7680752, 212, 55, 320, 48)
  },
  {
    id: 'ic1101', rank: '15', name: 'IC 1101', short: 'IC 1101', tier: 'galaxy',
    tierLabel: 'Abell 2029', status: 'Diffuse light', tone: 'gold',
    diamKm: IC_SPAN_MLY * KM_MLY, diamLabel: '~4.1 Mly field', distLabel: '~1.11 Gly', locLabel: 'Serpens · z = 0.0778 · Comoving',
    heroR: 3.10, layout: 'side',
    ruler: { span: '~4.1 Mly', mid: '2.05 Mly', note: 'Equivalent span of the diffuse light profile' },
    ratio: { ref: 'Milky Way', ratioText: '~41x as wide', refPct: 10 / IC_SPAN_MLY, color: '#ffe4b8' },
    credit: 'Illustration · Uson, Boughn and Kuhn (1991) · Dullo et al. (2017)',
    stats: [{ k: 'Light profile', v: '~4.1 Mly' }, { k: 'Core radius', v: '~4.2 kpc' }, { k: 'Cluster', v: 'Abell 2029' }],
    tagline: 'At the outskirts of IC 1101, light from the galaxy blends into the glow of its cluster.',
    note: 'Deep photometry traces diffuse light to an equivalent radius near two million light-years. That limit depends on the observations. The galaxy has no sharp outer edge.',
    highlight: 'The dashed circle spans one million light-years. The halo and the points of light are illustrative.',
    visual: { kind: 'ic1101' },
    refs: [
      { type: 'ring', id: 'core', label: '1 Mly', sub: 'diameter', diamKm: KM_MLY, color: 0xf4d294, phase: 0.7 },
      { type: 'mw', id: 'm31', label: 'Andromeda', sub: '~152 kly', diamKm: 152 * KM_KLY, color: 0x9ec4ff },
      { type: 'mw', id: 'mw', label: 'Milky Way', sub: '100 kly', diamKm: 100 * KM_KLY, color: 0xffe4b8 }
    ],
    flyKey: 'GIANT_POS_ic1101',
    world: distantAnchor(227.7337500, 5.7447750, 1107.642, 110, 560, 58)
  },
  {
    id: 'alcyoneus', rank: '16', name: 'Alcyoneus', short: 'Alcyoneus', tier: 'jet',
    tierLabel: 'Radio galaxy', status: 'LOFAR', tone: 'ok',
    diamKm: 5 * LY_PER_PC * KM_MLY, diamLabel: '~16.3 Mly', distLabel: '~3.36 Gly', locLabel: 'Lynx · z = 0.247 · Comoving',
    heroR: 3.70, layout: 'orbit',
    ruler: { span: '~16.3 Mly', mid: '8.15 Mly', note: 'Projected proper span of both lobes' },
    ratio: { ref: 'Local Group', ratioText: '1.63x as wide', refPct: 100 * 10 / (5 * LY_PER_PC), color: '#7ec8ff' },
    credit: 'Illustrative radio emission · Oei et al. (2022) · LOFAR',
    stats: [{ k: 'Projected', v: '5.0 Mpc' }, { k: 'Frequency', v: '144 MHz' }, { k: 'Redshift', v: '0.247' }],
    tagline: 'Two faint lobes of plasma reach far beyond the host galaxy of Alcyoneus.',
    note: 'Electrons moving through magnetic fields emit radio waves. LOFAR reveals broad lobes that are easy to miss in a sharper map because the signal spreads over a large area.',
    highlight: 'The colours trace an illustration of the radio emission. The blue circle gives a 10 Mly comparison for the Local Group.',
    visual: { kind: 'radio', seed: 16.3, cDeep: [0.08,0.14,0.48], cMid: [0.16,0.58,0.92], cHi: [0.68,0.46,0.98], cHot: [0.95,0.96,1.0] },
    refs: [
      { type: 'lg', id: 'lg', label: 'Local Group', sub: '10 Mly (MW + M31 inside)', diamKm: 10 * KM_MLY, color: 0x7ec8ff }
    ],
    flyKey: 'GIANT_POS_alcyoneus',
    world: distantAnchor(123.590372, 52.402795, 3364.108, 165, 740, 62)
  },
  {
    id: 'porphyrion', rank: '17', name: 'Porphyrion', short: 'Porphyrion', tier: 'jet',
    tierLabel: 'Radio galaxy', status: 'LOFAR', tone: 'ok',
    diamKm: 6.43 * LY_PER_PC * KM_MLY, diamLabel: '~21 Mly', distLabel: '~10.2 Gly', locLabel: 'Draco · z = 0.896 · Comoving',
    heroR: 3.90, layout: 'orbit',
    ruler: { span: '~21 Mly', mid: '10.5 Mly', note: 'Projected proper span of both jets' },
    ratio: { ref: 'Local Group', ratioText: '2.1x as wide', refPct: 100 * 10 / (6.43 * LY_PER_PC), color: '#7ec8ff' },
    credit: 'Illustrative radio emission · Oei et al. (2024) · LOFAR',
    stats: [{ k: 'Projected', v: '6.43 Mpc' }, { k: 'Model', v: '~7 Mpc' }, { k: 'Redshift', v: '0.896' }],
    tagline: 'The jets of Porphyrion remain remarkably straight across millions of light-years.',
    note: 'The measured sky projection spans 6.43 Mpc. Allowing for an uncertain tilt gives a typical length near 7 Mpc, about 23 million light-years.',
    highlight: 'The illustration uses the projected span, as for Alcyoneus. Colours represent radio emission. The host is enlarged.',
    visual: { kind: 'radio', seed: 23.0, cDeep: [0.22,0.06,0.44], cMid: [0.68,0.18,0.68], cHi: [0.96,0.46,0.72], cHot: [0.78,0.96,1.0] },
    refs: [
      { type: 'lg', id: 'lg', label: 'Local Group', sub: '10 Mly (MW + M31 inside)', diamKm: 10 * KM_MLY, color: 0x7ec8ff }
    ],
    flyKey: 'GIANT_POS_porphyrion',
    world: distantAnchor(232.384, 60.2595556, 10224.131, 200, 860, 66)
  },
  {
    id: 'quipu', rank: '18', name: 'Quipu', short: 'Quipu', tier: 'web',
    tierLabel: 'Superstructure', status: 'CLASSIX', tone: 'ok',
    diamKm: 428 * LY_PER_PC * KM_MLY, diamLabel: '~1.40 Gly', distLabel: '~390 to 930 Mly', locLabel: 'CLASSIX · z = 0.027 to 0.065 · Comoving',
    heroR: 3.45, layout: 'orbit',
    ruler: { span: '~1.40 Gly', mid: '698 Mly', note: 'Maximum separation of two member clusters' },
    ratio: { ref: 'Laniakea', ratioText: '2.68x as wide', refPct: 100 * 520 / (428 * LY_PER_PC), color: '#7ec8ff' },
    credit: 'Böhringer et al. (2025), CC BY 4.0 · CLASSIX via VizieR · 2MRS via NASA HEASARC',
    stats: [{ k: 'Extent', v: '428 Mpc' }, { k: 'Clusters', v: '68' }, { k: 'Mean z', v: '0.043' }],
    tagline: 'Hot gas in clusters of galaxies shines in X-rays and traces the shape of Quipu.',
    note: 'The bright knots mark all 68 CLASSIX clusters, placed using sky positions and redshifts. How the survey links neighbouring clusters determines the extent of the structure.',
    mapNote: 'The structure links 68 clusters from the CLASSIX survey, placed by sky position and redshift. How the survey links neighbouring clusters determines the extent.',
    highlight: 'Brighter cores have higher X-ray luminosity. The 1,752 smaller lights mark 2MRS galaxies within 20 Mpc of a cluster in redshift space. Membership is uncertain.',
    visual: { kind: 'web', wtype: 'quipu' },
    refs: [
      { type: 'ring', id: 'lan', label: 'Laniakea', sub: '~520 Mly', diamKm: 520 * KM_MLY, color: 0x7ec8ff, phase: -0.7 }
    ],
    flyKey: 'GIANT_POS_quipu',
    world: distantAnchor(73.7095, -18.1091, 482.124, 95, 480, 74)
  },
  {
    id: 'sloan', rank: '19', name: 'Sloan Great Wall', short: 'Sloan Wall', tier: 'web',
    tierLabel: 'Galaxy wall', status: 'SDSS', tone: 'ok',
    diamKm: 450 * LY_PER_PC * KM_MLY, diamLabel: '~1.47 Gly path', distLabel: '~1.04 Gly median', locLabel: 'Sloan Digital Sky Survey · Comoving',
    heroR: 3.55, layout: 'orbit',
    ruler: { span: '~1.47 Gly', mid: '734 Mly', note: 'Length along the curve · Comoving' },
    ratio: { ref: 'Laniakea', ratioText: '2.82x as long', refPct: 100 * 520 / (450 * LY_PER_PC), color: '#7ec8ff' },
    credit: 'Gott et al. (2005) · Einasto et al. (2010) · DESI DR1 via SPARCL, CC BY 4.0',
    stats: [{ k: 'Path', v: '450 Mpc' }, { k: 'At emission', v: '419 Mpc' }, { k: 'Median z', v: '0.073' }],
    tagline: 'What looks like a single wall contains several superclusters.',
    note: 'Gott and colleagues followed a curve along the galaxy distribution. Expansion stretches the inferred length from about 419 Mpc at emission to 450 Mpc today.',
    highlight: 'The smaller lights mark 5,482 DESI galaxies within 12 Mpc of ten clusters in redshift space. They fade towards the search limit. Membership is uncertain.',
    visual: { kind: 'web', wtype: 'sloan' },
    refs: [
      { type: 'ring', id: 'lan', label: 'Laniakea', sub: '~520 Mly', diamKm: 520 * KM_MLY, color: 0x7ec8ff, phase: -0.7 }
    ],
    flyKey: 'CL_SLOAN',
    world: { domain: 'alias', aliasId: 'CL_SLOAN' }
  },
  {
    id: 'hercrb', rank: '20', name: 'Hercules-CrB Wall?', short: 'Herc-CrB?', tier: 'web',
    tierLabel: 'Gamma-ray bursts', status: 'Debated', tone: 'warn',
    diamKm: 3 * LY_PER_PC * KM_GLY, diamLabel: '~6.5 to 9.8 Gly?', distLabel: '~15 to 18 Gly', locLabel: 'Hercules and Corona Borealis · Comoving',
    heroR: 0.72, layout: 'orbit',
    ruler: { span: '~93 Gly', mid: '46.5 Gly', note: 'Observable diameter · Comoving scale' },
    ratio: { ref: 'Observable span', ratioText: 'Up to ~10.5%', refPct: 100 * 3 * LY_PER_PC / 93, color: '#e8c47a', invert: true },
    credit: 'Scale illustration · Horváth et al. (2014, 2026) · Christian (2020)',
    stats: [{ k: '2014 claim', v: '2 to 3 Gpc' }, { k: 'Redshift', v: '1.6 to 2.1' }, { k: 'Status', v: 'Disputed' }],
    tagline: 'Do gamma-ray bursts trace a vast structure in this part of the sky?',
    note: 'The shaded patch gives the scale proposed in 2014. Some later tests still find an excess of bursts. An independent tracer is needed to establish a connected structure.',
    mapNote: 'A study proposed the structure in 2014. Some later tests still find an excess of bursts. An independent tracer is needed to establish a connected structure.',
    highlight: 'The gold grid marks the observable horizon. The blue and orange shell shows the microwave background. The map visits GRB 090902B as a reference.',
    visual: { kind: 'web', wtype: 'hercrb' },
    refs: [
      { type: 'obs', id: 'obs', label: 'Observable Universe', sub: '~93 Gly', diamKm: 2 * HORIZON_RADIUS_GLY * KM_GLY, color: 0xe8c47a },
      { type: 'ring', id: 'sloan', label: 'Sloan path', sub: '~1.47 Gly', diamKm: 450 * LY_PER_PC * KM_MLY, color: 0x7ec8ff, phase: -0.5 }
    ],
    flyKey: 'GIANT_POS_hercrb',
    world: distantAnchor(264.93859, 27.32448, REFERENCE_BURST_MLY, 210, 940, 85)
  }
];

// Map references for the local and distant scenes. The remaining entries use existing destinations.
export const GIANT_WORLD_LANDMARKS = SCALE_GIANTS_LIST
  .filter(g => g.world && (g.world.domain === 'mw' || g.world.domain === 'lmc' || g.world.domain === 'cosmic'))
  .map(g => ({
    id: `GIANT_POS_${g.id}`,
    giantId: g.id,
    rank: g.rank,
    name: g.name,
    short: g.short,
    status: g.status,
    tier: g.tier,
    diamLabel: g.diamLabel,
    distLabel: g.distLabel,
    locLabel: g.locLabel,
    domain: g.world.domain,
    x: g.world.x, y: g.world.y, z: g.world.z,
    minD: g.world.minD, maxD: g.world.maxD, viewD: g.world.viewD,
    col: g.tier === 'bh' ? [1.0, 0.56, 0.42]
      : g.tier === 'web' || g.tier === 'jet' ? [0.64, 0.90, 1.0]
      : [1.0, 0.86, 0.48]
  }));

export const SCALE_GIANTS_LANDMARK = {
  id: 'SCALE_GIANTS',
  source_id: null,
  publicId: '20 Cosmic Giants',
  shortId: 'Giants 20',
  kind: 'scale-giants',
  isContext: true,
  isScaleGiants: true,
  stageType: 'scale-giants',
  statusBadge: 'SIZE GUIDE',
  stageLabel: 'Scale Studio · 20 Cosmic Giants',
  shortName: 'From planets to the observable Universe',
  headlineMetric: '20 examples',
  headlineUnit: 'relative sizes',
  bp_rp: 1.0, abs_g: 0.0, ra_deg: null, dec_deg: null, gal_l: null, gal_b: null, distLy: 0, massLabel: 'Varies',
  x: 0.53, y: 0.002, z: 0,
  distLabel: 'Scale comparison',
  summary: 'Compare twenty examples of cosmic scale, from the equator of Jupiter to the observable Universe.',
  hypothesis: 'The ruler can measure a diameter, a field of view or a path. Orbital guides mark radii. Comoving distances give separations on today’s scale.',
  caveat: 'Separate from the Gaia sample. The map compresses large distances and uses reference locations for extended structures.'
};

// Periodic 256 by 256 value noise from three octaves. Yield every 16 rows.
function* bakeNoiseLut(seed) {
  const N = 256;
  const rnd = random(seed);
  const makeOct = (M) => {
    const g = new Float32Array(M * M);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    return (u, v) => {
      const x = u * M, y = v * M;
      const xi = Math.floor(x), yi = Math.floor(y);
      const fx = x - xi, fy = y - yi;
      const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
      const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      const a = xi & (M - 1), b = (xi + 1) & (M - 1);
      const c = (yi & (M - 1)) * M, d = ((yi + 1) & (M - 1)) * M;
      return (g[c + a] * (1 - ux) + g[c + b] * ux) * (1 - uy) + (g[d + a] * (1 - ux) + g[d + b] * ux) * uy;
    };
  };
  const o1 = makeOct(16), o2 = makeOct(32), o3 = makeOct(64);
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const r = o1(u, v) * 0.62 + o2(u, v) * 0.30 + o3(u, v) * 0.08;
      const g = o1(u + 0.37, v + 0.19) * 0.55 + o2(u + 0.13, v + 0.71) * 0.35 + o3(u + 0.61, v + 0.43) * 0.10;
      const b = o2(u + 0.53, v + 0.29) * 0.60 + o3(u + 0.17, v + 0.83) * 0.40;
      const i = (y * N + x) * 4;
      data[i] = clamp(Math.round(r * 255), 0, 255);
      data[i + 1] = clamp(Math.round(g * 255), 0, 255);
      data[i + 2] = clamp(Math.round(b * 255), 0, 255);
      data[i + 3] = 255;
    }
    if ((y & 15) === 15) yield;
  }
  return data;
}

function buildNoiseLut(seed = 4242) {
  const N = 256;
  const data = takeBaked(`giants-noise:${seed}`, () => bakeNoiseLut(seed));
  const tex = new T.DataTexture(data, N, N, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeCircleGeo(segs = 144) {
  const pts = new Float32Array(segs * 3);
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * TAU;
    pts[i * 3] = Math.cos(a);
    pts[i * 3 + 2] = Math.sin(a);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pts, 3));
  return g;
}

// All six circles share one line buffer. The parallels have a lower
// intensity. The meridians meet on the polar axis, 60 degrees apart.
function makeHorizonGrid(segments = 144) {
  const pos = new Float32Array(6 * segments * 3);
  const rgb = new Uint8Array(pos.length);
  const indices = new Uint16Array(6 * segments * 2);
  let p = 0, e = 0;
  for (let ring = 0; ring < 6; ring++) {
    const meridian = ring >= 3;
    const ang = (meridian ? (ring - 3) * 2 : ring - 1) * Math.PI / 6;
    const a = Math.cos(ang), b = Math.sin(ang);
    const base = ring * segments;
    const gain = meridian ? 195 : ring === 1 ? 255 : 128;
    for (let j = 0; j < segments; j++) {
      const t = TAU * j / segments;
      const c = Math.cos(t), s = Math.sin(t);
      pos[p] = a * c;
      pos[p + 1] = meridian ? s : b;
      pos[p + 2] = meridian ? b * c : a * s;
      rgb[p] = rgb[p + 1] = rgb[p + 2] = gain;
      p += 3;
      indices[e++] = base + j;
      indices[e++] = base + (j + 1) % segments;
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(rgb, 3, true));
  geo.setIndex(new T.BufferAttribute(indices, 1));
  return geo;
}

// Rotated coordinates in ten-thousandths of the half span. Each triple
// marks one cluster. GIANTS.md gives the selection, transform and limits.
// Quipu, derived from Böhringer et al. (2025), A&A 695 A59, Table A.1,
// CC BY 4.0, via CDS VizieR J/A+A/695/A59, SSID 1. No flux cut.
const QUIPU = new Int16Array([
   -4722, -2789,  2590,   -8371, -2830,  1229,   -4306, -1838,  2039,
   -5491, -2297,  1589,   -3219, -2300,  2005,   -6628,  -837,  1371,
   -6872, -2142,   731,   -6543,  -695,  1154,   -2543, -1588,  1632,
   -6257,  -724,   936,   -9934,   553,   454,   -8265,  -963,   394,
  -10000,     0,     0,   -1391,   198,  1797,   -7702,  -772,   -38,
   -5414, -1330,    17,   -1854,  -707,   771,    -455,  -170,  1095,
   -2026, -1810,   559,   -7319,  1069,  -891,    -329,    72,   769,
   -7218,   457, -1455,    5261,  1444,  1453,     616,   719,  -144,
    1128,  -726,   -61,    1613,  -161,  -375,    1842,  -737,  -475,
    6139,  1708,   -72,    3129,   672,  -785,    1091,   451, -1462,
    2789, -1057,  -832,    3880,  -643,  -827,    5513,   611, -1117,
    4680, -1646,  -554,    3480,  -432, -1602,    3762,   105, -1904,
    7458,     9,  -724,    3698,     9, -1998,   10000,     0,     0,
    6606, -3119,   498,    3698,  1100, -2970,    5453,  -374, -1521,
    6340, -2986,   234,    6097,  -229, -1559,    8403,     9, -1116,
    6719, -3702,   670,    4431,    25, -2672,    5703, -2814,  -438,
    7064, -4056,   923,    7548,  -861, -1249,    8239, -1064,  -966,
    5037, -4620,   528,    4356, -2353, -1491,    4703, -1952, -1707,
    8416, -1200,  -960,    6823,   892, -3211,    8369, -1380,  -866,
    9096, -1246,  -846,    6888,   459, -3092,    4996,  -455, -3412,
    8485,   359, -3243,    9266, -1563, -1368,    4426, -2991, -2009,
    6936, -2424, -1778,    6845, -2575, -1769,    5947, -4261,  -302,
    4359, -3356, -2221,    7667, -3575, -2019
]);

// The same catalogue rows supply LX500. Stored in units of 10^34 W.
const QUIPU_LX = new Uint16Array([
   133,  632,  183,  143,  107,  686,   95,  120,   79,  298,  348,  243,
   337,  110,  225,  121, 2392,  226,  354,  143,   59,  908,  744, 1113,
  1900,  261,  155,  505,   97,  194,   52,  384,  208,  464,  254,  137,
   179,  567,  899,   69,   98,  318,  103, 1014,  253,  357,  121,   54,
   185,  105,  307,  178,  145,   60, 1182,  806, 1423,  507,  296,  178,
   201,  285,   65,  152,  257,  103,  278,  473
]);

// Comoving R200 in kpc from M200 and z in the same VizieR rows.
// See GIANTS.md for the critical density and scale conversion.
const QUIPU_R200 = new Uint16Array([
   998, 1387, 1067, 1015,  952, 1410,  936,  983,  895, 1185, 1235, 1140,
  1226,  960, 1122,  981, 1813, 1113, 1218, 1025,  843, 1499, 1435, 1552,
  1727, 1148, 1029, 1327,  939, 1082,  821, 1245, 1102, 1293, 1143, 1007,
  1069, 1352, 1500,  872,  944, 1200,  948, 1527, 1151, 1225,  983,  828,
  1070,  957, 1196, 1056, 1015,  846, 1580, 1463, 1641, 1328, 1189, 1065,
  1099, 1180,  860, 1031, 1148,  945, 1161, 1302
]);

// Rich clusters in the Sloan Great Wall, Einasto et al. (2010), Table 1.
// These occupy only part of the length traced by Gott et al. (2005).
const SLOAN = new Int16Array([
   -2403,  -425,  1235,    -368,  1267,   604,    2399,   871,  1325,
    3769,   901,   980,    6880,  1181,  -489,    7128,  1301, -1020,
    7022,   878,  -738,    9129,   442,  -561,    8845, -1424,   610,
    9626, -1589,  1413
]);

// Number of galaxies per cluster in column 9 of that table.
const SLOAN_MEMBERS = new Uint8Array([78, 105, 78, 104, 48, 29, 78, 117, 74, 90]);

// Prepare the six compact point fields in short background slices. A switch
// copies only the active range into the reusable GPU buffer.
function* bakeCloudFields(lean) {
  const capacity = lean ? 5120 : 11264;
  const fields = new Map();
  let count = 0;
  let rnd, xyz, rgba;

  function add(x, y, z, diameter, colour, power) {
    const n = count++;
    xyz[n * 3] = Math.round(x * 26213.6);
    xyz[n * 3 + 1] = Math.round(y * 26213.6);
    xyz[n * 3 + 2] = Math.round(z * 26213.6);
    const gain = 255 * Math.sqrt(0.5 * power);
    rgba[n * 4] = Math.min(255, Math.round(gain * colour[0]));
    rgba[n * 4 + 1] = Math.min(255, Math.round(gain * colour[1]));
    rgba[n * 4 + 2] = Math.min(255, Math.round(gain * colour[2]));
    rgba[n * 4 + 3] = Math.min(255, Math.round(diameter * 800));
  }

  const warm = [1, 0.86, 0.66], cool = [0.68, 0.84, 1], white = [1, 0.97, 0.90];
  const rose = [1, 0.55, 0.66];
  function* halo() {
    const n = lean ? 1400 : 3800;
    for (let i = 0; i < n; i++) {
      if ((i & 127) === 127) yield;
      const a = rnd() * TAU, cos = rnd() * 2 - 1, sin = Math.sqrt(1 - cos * cos);
      const r = 0.033 + rnd() ** 1.58 * 0.96;
      const flux = rnd() ** 3;
      add(r * sin * Math.cos(a), r * cos * (0.84 - 0.24 * r), r * sin * Math.sin(a) * 0.78,
        0.006 + 0.008 * flux, rnd() < 0.24 ? cool : warm, (0.09 + 0.9 * flux) * (lean ? 1.4 : 1));
    }
  }

  // Radio emission is illustrative. A tapered spine ends in a hollow
  // backflow of fine strands. The shorter lobe and the opening angles
  // differ from one side to the other, including in an end-on view.
  function* radio(v, diffuse) {
    const n = lean ? 2460 : 5520;
    const gain = lean ? 1.82 : 1;
    const mist = Math.floor(n * 0.48);
    const jet = Math.floor(n * 0.11);
    for (const sign of [-1, 1]) {
      const far = sign < 0;
      const turn = diffuse ? (far ? 0.075 : -0.035) : (far ? -0.022 : 0.013);
      const width = diffuse ? (far ? 0.226 : 0.154) : (far ? 0.103 : 0.134);
      const base = diffuse ? (far ? 0.42 : 0.49) : (far ? 0.61 : 0.54);
      const depth = diffuse ? 0.061 : 0.025;
      const tip = diffuse ? 0.94 : 0.97;
      const axisY = t => t * (turn + 0.021 * Math.sin(6.6 * t + sign) + 0.009 * Math.sin(12.8 * t));
      const axisZ = t => depth * t * Math.sin(5.6 * t + sign);

      // Inner, collimated beam with brighter knots.
      for (let i = 0; i < jet; i++) {
        if ((i & 127) === 127) yield;
        const t = (i + rnd()) / jet * tip;
        const axis = TAU * rnd();
        const spread = (0.002 + 0.005 * t) * rnd();
        const taper = diffuse ? 0.09 + 0.94 * (1 - clamp((t - 0.11) / 0.26, 0, 1)) : 0.78 + 0.17 * Math.cos(20 * t);
        add(sign * t, axisY(t) + spread * Math.cos(axis), axisZ(t) + spread * Math.sin(axis),
          0.013 + t * 0.008, i % 4 === 0 ? v.cHot : v.cHi, (0.17 + rnd() * 0.34) * taper * gain);
      }
      // A low surface brightness cocoon gives depth to the arcs.
      for (let i = 0; i < mist; i++) {
        if ((i & 127) === 127) yield;
        const u = rnd(), a = TAU * rnd();
        const t = base + (1 - base) * u;
        const env = Math.sqrt(Math.max(0, 4 * u * (1 - u))) * (0.5 + 0.60 * u);
        const r = width * env * Math.sqrt(rnd());
        add(sign * t, axisY(t) + Math.cos(a) * r, axisZ(t) + Math.sin(a) * r * 0.82,
          0.055 + rnd() * 0.10, i % 3 === 0 ? v.cMid : v.cDeep, (0.007 + 0.016 * rnd()) * env * gain);
      }
      // Distinct arcs turn away from the head and break into streamers.
      const perStrand = lean ? 48 : 72;
      const strands = Math.floor((n - mist - jet) / perStrand);
      for (let k = 0; k < strands; k++) {
        if ((k & 1) === 1) yield;
        const a = rnd() * TAU;
        const extent = 0.18 + rnd() * (0.84 - base);
        const depthRatio = 0.34 + 0.66 * rnd();
        const twist = (rnd() - 0.47) * 3.9;
        const power = (0.025 + 0.065 * rnd()) * gain;
        const colour = k % 5 === 0 ? v.cHi : v.cMid;
        for (let i = 0; i < perStrand; i++) {
          const u = (i + rnd()) / perStrand;
          const angle = a + u * twist + 0.32 * Math.sin(7.5 * u + k);
          const t = 0.988 - extent * u + (rnd() - 0.5) * 0.008;
          const env = Math.sin(Math.PI * u);
          const r = width * depthRatio * Math.sqrt(env) * (1 + 0.13 * Math.sin(10.0 * u + a)) + 0.012 * rnd();
          add(sign * t, axisY(t) + r * Math.cos(angle), axisZ(t) + 0.82 * r * Math.sin(angle),
            0.016 + 0.032 * u + rnd() * 0.021, colour, power * (0.2 + 0.8 * env));
        }
      }
      add(sign * tip, axisY(tip), axisZ(tip), diffuse ? 0.098 : 0.075, v.cHi, diffuse ? 0.13 : 0.72);
      if (!diffuse) add(sign * tip, axisY(tip), axisZ(tip), 0.035, v.cHot, 1.6);
    }
    add(0, 0, 0, 0.24, warm, 0.14);
    add(0, 0, 0, 0.082, warm, 1.20);
    add(0, 0, 0, 0.029, white, 1.88);
  }

  // Depth changes the colour within each structure. Only measured
  // redshift positions enter the field. No links or interpolated sources.
  const paint = [1, 1, 1];
  function depthColour(quipu, x, y, z) {
    if (quipu) {
      const o = QUIPU_OBSERVER;
      const d = 213.84 * Math.hypot(x - o[0], y - o[1], z - o[2]);
      const t = clamp((d - 114) / 160, 0, 1);
      paint[0] = 1; paint[1] = .94 - .19 * t; paint[2] = .83 - .32 * t;
    } else {
      const d = 225 * Math.hypot(x, y + 310 / 225, z);
      const t = clamp((d - 305) / 77, 0, 1);
      paint[0] = .81 - .28 * t; paint[1] = .92 - .16 * t; paint[2] = 1;
    }
    return paint;
  }

  function* clusters(quipu) {
    const data = quipu ? QUIPU : SLOAN;
    for (let i = 0; i < data.length; i += 3) {
      const row = i / 3;
      const weight = quipu
        ? Math.log(QUIPU_LX[row] / 52) / Math.log(2392 / 52)
        : Math.log(SLOAN_MEMBERS[row] / 29) / Math.log(117 / 29);
      // The Quipu core spans twice R200. Sloan only encodes richness.
      const core = quipu ? 2 * QUIPU_R200[row] / 213840 : .010 + .006 * weight;
      const x = data[i] * .0001, y = data[i + 1] * .0001, z = data[i + 2] * .0001;
      add(x, y, z, core * 16, depthColour(quipu, x, y, z), .64 + 1.14 * weight);
    }
    // The compressed tracers share the centre buffer. The 2MRS sample
    // adds a Ks display value after the three measured coordinates.
    const raw = atob(quipu ? QUIPU_TRACERS : SLOAN_TRACERS);
    const stride = quipu ? 7 : 6;
    function word(i) {
      const n = raw.charCodeAt(i) + raw.charCodeAt(i + 1) * 256;
      return (n > 32767 ? n - 65536 : n) / 26213.6;
    }
    for (let i = 0; i < raw.length; i += stride) {
      if (i % (256 * stride) === 0) yield;
      const x = word(i), y = word(i + 2), z = word(i + 4);
      const hue = depthColour(quipu, x, y, z);
      if (quipu) {
        const strength = clamp((raw.charCodeAt(i + 6) - 8) / 72, 0, 1);
        add(x, y, z, .006 + .006 * strength, hue, .27 + .65 * strength);
      } else {
        // A hard spherical search limit could look like a physical edge.
        // Taper only the outer four Mpc, once during preparation.
        let nearest2 = 1;
        for (let j = 0; j < SLOAN.length; j += 3) {
          const dx = x - SLOAN[j] * .0001;
          const dy = y - SLOAN[j + 1] * .0001;
          const dz = z - SLOAN[j + 2] * .0001;
          nearest2 = Math.min(nearest2, dx * dx + dy * dy + dz * dz);
        }
        const t = clamp((225 * Math.sqrt(nearest2) - 8) * .25, 0, 1);
        add(x, y, z, .005, hue, .18 * (1 - .8 * t * t * (3 - 2 * t)));
      }
    }
  }

  for (const item of SCALE_GIANTS_LIST) {
    const v = item.visual;
    if (v.kind !== 'radio' && v.kind !== 'web' && v.kind !== 'ic1101') continue;
    const size = v.kind === 'ic1101' ? (lean ? 1400 : 3800) : v.kind === 'radio' ? capacity
      : v.wtype === 'hercrb' ? 962 : v.wtype === 'quipu' ? QUIPU.length / 3 + 1752 : SLOAN.length / 3 + SLOAN_COUNT;
    count = 0;
    xyz = new Int16Array(size * 3);
    rgba = new Uint8Array(size * 4);
    rnd = random(Number(item.rank) * 8581);
    if (v.kind === 'ic1101') yield* halo();
    else if (v.kind === 'radio') yield* radio(v, item.id === 'alcyoneus');
    else if (v.wtype !== 'hercrb') yield* clusters(v.wtype === 'quipu');
    else {
      // The disputed region is shown as a soft scale guide at the distance
      // of one example burst. No galaxy filament or GRB catalogue is implied.
      for (let i = 0; i < 960; i++) {
        if ((i & 127) === 127) yield;
        const a = rnd() * TAU, r = Math.sqrt(rnd());
        const x = r * Math.cos(a), y = r * Math.sin(a);
        add(x, y * 0.74, (rnd() - 0.5) * 0.47, 0.26, rose, 0.041 * (1.0 - r * r));
      }
      add(0, 0, 0, 0.30, rose, 0.78);
      add(0, 0, 0, 0.14, white, 1.6);
    }
    fields.set(item.id, { count, xyz, rgba });
    yield;
  }
  return fields;
}

// The elliptical halo, radio lobes and two cluster fields are mutually
// exclusive. Allocate one reusable point buffer only on first inspection.
// Normalised xyz, square-root RGB and diameter cost ten bytes per sample.
function buildCloud(lean, track) {
  const capacity = Math.max(lean ? 5120 : 11264, SLOAN.length / 3 + SLOAN_COUNT);
  const xyz = new Int16Array(capacity * 3);
  const rgba = new Uint8Array(capacity * 4);
  const geometry = track(new T.BufferGeometry());
  const positions = new T.BufferAttribute(xyz, 3, true).setUsage(T.DynamicDrawUsage);
  const colours = new T.BufferAttribute(rgba, 4, true).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('aLight', colours);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1.65);
  const material = track(new T.ShaderMaterial({
    name: 'Giants illustration and cluster markers',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: {
      uHeight: { value: 720 }, uPhase: { value: 0 },
      uRadio: { value: false }, uCluster: { value: false }
    },
    vertexShader: `
      uniform float uHeight, uPhase;
      uniform bool uRadio, uCluster;
      attribute vec4 aLight;
      varying vec4 vLight;
      void main(){
        vec3 p = position * 1.25;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        gl_Position = projectionMatrix * mv;
        float diameter = aLight.a * (255.0 / 800.0);
        float px = uHeight * projectionMatrix[1][1] * diameter / max(0.01, -mv.z);
        bool centre = uCluster && aLight.a > .2;
        gl_PointSize = centre ? clamp(px, 19.0, 116.0)
          : uCluster ? clamp(px, 2.4, 6.) : clamp(px, 1.5, 116.0);
        float coverage = uCluster ? 1.0 : min(1.0, px / 1.5);
        float span = centre ? min(16.0, gl_PointSize * .46) : 0.;
        vLight = vec4(2.0 * aLight.rgb * aLight.rgb * coverage * coverage, span);
        if (uRadio) {
          float pulse = 0.5 + 0.5 * cos(34.0 * abs(p.x) - uPhase);
          vLight.rgb *= 0.93 + 0.14 * pulse * (1.0 - smoothstep(0.008, 0.035, diameter));
        }
      }
    `,
    fragmentShader: `
      varying vec4 vLight;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(p,p);
        if (vLight.a > 0.) {
          // Leave light between adjacent peaks low enough for the
          // catalogue galaxies to remain visible against the gas profile.
          float x = r2 * vLight.a * vLight.a;
          float core = 1. / (1. + 1.4 * x);
          float wing = 1. / (1. + .075 * x);
          vec3 peak = vec3(max(vLight.r, vLight.b));
          vec3 light = mix(vLight.rgb, peak, .38) * (.97 * core * sqrt(core));
          light += vLight.rgb * wing * (.11 * wing + .020);
          gl_FragColor = vec4(light * (1. - smoothstep(.5, 1., r2)), 1.);
          return;
        }
        float h = max(0.0, 1.0 - r2);
        float w = h * h * h;
        gl_FragColor = vec4(vLight.rgb * w * (0.28 + 0.72 * w), 1.0);
      }
    `
  }));
  const points = new T.Points(geometry, material);
  points.name = 'Giant scale field';
  points.renderOrder = 2;
  function set(item, field) {
    const { count } = field;
    xyz.set(field.xyz);
    rgba.set(field.rgba);
    const offset = item.visual.wtype === 'hercrb' ? item.heroR * REFERENCE_BURST_MLY * KM_MLY * 2 / item.diamKm : 0;
    points.position.set(offset, 0, 0);
    points.scale.setScalar(item.heroR);
    material.uniforms.uRadio.value = item.visual.kind === 'radio';
    material.uniforms.uCluster.value = item.visual.wtype === 'quipu' || item.visual.wtype === 'sloan';
    geometry.setDrawRange(0, count);
    positions.clearUpdateRanges(); positions.addUpdateRange(0, count * 3);
    colours.clearUpdateRanges(); colours.addUpdateRange(0, count * 4);
    positions.needsUpdate = colours.needsUpdate = true;
  }
  return { points, set };
}

// The comparison discs cover very few pixels. Evaluate the bars, dust and
// rings here instead of baking two large RGBA canvases during the film.
function referenceDisc(noise, andromeda) {
  return new T.ShaderMaterial({
    name: andromeda ? 'Andromeda reference disc' : 'Milky Way reference disc',
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending,
    uniforms: { uNoise: { value: noise }, uM31: { value: andromeda } },
    vertexShader: `varying vec2 vP; void main(){ vP=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D uNoise;
      uniform bool uM31;
      varying vec2 vP;
      void main(){
        float r = length(vP);
        float px = max(fwidth(r), 0.001);
        if (r > 1.0) discard;
        vec2 n = texture2D(uNoise, 0.46 * vP + vec2(0.1, 0.3)).rg - 0.5;
        float fine = texture2D(uNoise, 1.25 * vP + n * 0.11).b - 0.5;
        float textureGain = 1.0 - smoothstep(0.022, 0.095, px);
        float a = atan(vP.y, vP.x + 0.00001);
        float theta = a + 3.9 * log(r + 0.08) + n.x * 0.52;
        float arms = 0.5 + 0.5 * cos(theta * (uM31 ? 2.0 : 4.0));
        vec2 b = mat2(0.89, -0.455, 0.455, 0.89) * vP;
        b *= uM31 ? vec2(4.5, 5.2) : vec2(3.1, 8.5);
        float bar = exp(-dot(b,b));
        float ring = (r - 0.43 + n.y * 0.09) / (0.066 + px);
        float lane = exp(-ring * ring);
        float knots = (0.65 + 0.35 * arms) * (1.0 + n.y + fine * textureGain * 1.1);
        float dust = uM31 ? lane : arms * arms;
        float light = uM31 ? 0.37 * arms + 0.55 * lane : arms * arms;
        float falloff = exp(-r * 2.1) * (1.0 - smoothstep(0.70, 1.0, r));
        vec3 disc = vec3(0.46, 0.66, 1.0) * (0.38 + 2.0 * light * knots) * falloff;
        disc += vec3(1.0, 0.61, 0.28) * bar * 1.4 + vec3(1.0, 0.9, 0.72) * exp(-120.0 * r * r);
        disc *= 1.0 - 0.45 * dust * (0.65 + n.y) * smoothstep(0.05, 0.36, r);
        gl_FragColor = vec4(disc, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

// Alternating dark and light strokes remain visible over luminous
// photospheres. Store both halves in the same line buffer.
function makeDashedCircleGeo(segs = 128, contrast = false) {
  const pos = new Float32Array((contrast ? 2 : 1) * segs * 3);
  const rgb = contrast ? new Uint8Array(pos.length) : null;
  let p = 0;
  for (let i = 0; i < segs; i += contrast ? 1 : 2) {
    const a0 = i * TAU / segs;
    const a1 = (i + (contrast ? 1 : 0.95)) * TAU / segs;
    pos[p] = Math.cos(a0);
    pos[p + 2] = Math.sin(a0);
    pos[p + 3] = Math.cos(a1);
    pos[p + 5] = Math.sin(a1);
    if (contrast) rgb.fill(i % 2 ? 10 : 255, p, p + 6);
    p += 6;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  if (contrast) geo.setAttribute('color', new T.BufferAttribute(rgb, 3, true));
  return geo;
}

// Without the engine's bank, and for the smallest maps, a picture is a texture of its own.
async function plainImage(path, srgb, _width, { globe, signal, onLease }) {
  const map = await loadTexture(path.startsWith('space/') ? SITE.mediaRoot + path : path, signal);
  if (srgb) map.colorSpace = T.SRGBColorSpace;
  if (globe || path.startsWith('space/')) map.wrapS = T.RepeatWrapping;
  map.anisotropy = 4;
  onLease({ release: () => map.dispose() });
  return map;
}

// Keep expensive work out of the first frame after a change of focus.
export async function prebakeScaleGiantsStage(lean) {
  await prebake('giants-noise:4242', () => bakeNoiseLut(4242), 3);
  await prebake('giants-fields:' + lean, () => bakeCloudFields(lean), 3);
}

// `load` lends the image bank of the engine, so that a planet shown elsewhere is not held twice.
export function buildScaleGiantsStage(lean, track, load = null, maxAniso = 4) {
  load ??= plainImage;
  const group = new T.Group();
  group.name = 'Stage: scale-giants';
  const noiseLut = track(buildNoiseLut(4242));
  const unitPlate = track(new T.PlaneGeometry(2, 2));
  const images = new Map();
  let disposed = false;

  // One request and one consumer per path. Rapid A, B, A switches can replace
  // a pending material, so only its latest callback gets the image. Selecting
  // the subject again repeats a request that has failed or gone silent.
  function lazyTex(path, onReady, { from = load, repeats = false, srgb = false, width, ...view }) {
    if (disposed) return null;
    let entry = images.get(path);
    if (!entry) {
      const request = async signal => {
        let lease = null;
        const texture = await from(path, srgb, width, { anisotropy: 8, ...view, signal, onLease: own => { lease = own; } });
        return { texture, lease };
      };
      entry = {
        held: null,
        asset: optionalAsset({
          request: repeats ? request : twice(request), // The caller may ask again by itself.
          use(held) { entry.held = held; entry.onReady(held.texture); },
          discard(held) { if (entry.held === held) entry.held = null; held.lease?.release(); } // also at the end of the stage
        })
      };
      images.set(path, entry);
    }
    const { asset } = entry;
    entry.onReady = onReady;
    itemImages.add(asset);
    if (asset.value) onReady(asset.value.texture);
    else void asset.ask();
    return asset;
  }

  let activeItem = SCALE_GIANTS_LIST[7]; // Stephenson 2-18 default
  // Every image in the present view, and the one that is the subject itself.
  // The panel names no class of evidence for an image that is not there.
  const itemImages = new Set();
  let subjectImage = null;
  let curDist = 11.2, targetDist = 11.2;
  let curAimX = 0, targetAimX = 0;
  let curAimY = -0.22, targetAimY = -0.22;
  let frameW = 0, frameH = 0;
  const cam = { dist: 11.2, fov: 40, elev: 0.22, az: 0.14, shiftX: 0.23, shiftY: 0.0, driftAz: 0.005, driftEl: 0.003 };
  const heroRoot = new T.Group();
  group.add(heroRoot);

  // =========================================================================
  // 1. Jupiter, the inflated gas giant HAT-P-67 b and Earth.
  // =========================================================================
  // A displayed star illuminates the comparison planets. For a lineup
  // without a star, the shared source is a fixed direction in world space.
  // The fourth component distinguishes a position from a direction.
  const source = new T.Vector4();
  const centre = new T.Vector3();
  const uSource = { value: source };
  const comparisonFrame = `
    varying vec3 vN, vL, vWorldP;
    varying vec2 vUv;
    uniform vec4 uSource;
  `;
  const comparisonVertex = comparisonFrame + `
    void main() {
      vUv = uv;
      vL = normal;
      vN = transpose(mat3(viewMatrix)) * (normalMatrix * normal);
      vWorldP = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }
  `;
  const comparisonLight = `
    vec3 n = normalize(vN);
    vec3 s = normalize(uSource.xyz - uSource.w * vWorldP);
    vec3 eye = normalize(cameraPosition - vWorldP);
    float ndv = clamp(dot(n, eye), 0., 1.);
    float ndl = dot(n, s);
  `;
  const jupMat = track(new T.ShaderMaterial({
    name: 'Giants 4K Jupiter',
    uniforms: { uSource, uTime: { value: 0 }, uMap: { value: null }, uHasMap: { value: 0 } },
    vertexShader: comparisonVertex,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uMap; uniform float uHasMap;
      ${comparisonFrame}
      void main(){
        vec3 col;
        if (uHasMap > 0.5) {
          vec2 uv = vec2(vUv.x - uTime * 0.011, vUv.y);
          col = texture2D(uMap, uv).rgb * 1.15;
        } else {
          float b = 0.5 + 0.5 * sin(vL.y * 28.0);
          col = mix(vec3(0.56, 0.28, 0.15), vec3(0.90, 0.78, 0.60), b);
        }
        ${comparisonLight}
        float lit = smoothstep(-0.18, 0.28, ndl) * (0.12 + 0.96 * max(0.0, ndl));
        float fres = pow(1.0 - ndv, 3.4);
        float aurora = smoothstep(0.91, 0.99, abs(vL.y)) * (0.5 + 0.5 * sin(atan(vL.z, vL.x) * 3.0 + uTime * 1.2)) * 0.28;
        vec3 outC = col * (lit + 0.08) + vec3(0.95, 0.80, 0.62) * fres * 0.26 * (0.35 + 0.65 * max(0.0, ndl)) + vec3(0.28, 0.62, 1.0) * aurora;
        gl_FragColor = vec4(outC, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const earthMat = track(new T.ShaderMaterial({
    name: 'Giants NASA Earth',
    defines: { CLOUD_ALBEDO: EARTH_CLOUDS.albedo.toFixed(4) },
    uniforms: { uSource, uTime: { value: 0 }, uDay: { value: null }, uClouds: { value: null }, uHasDay: { value: 0 }, uHasClouds: { value: 0 } },
    vertexShader: comparisonVertex,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uDay; uniform sampler2D uClouds; uniform float uHasDay; uniform float uHasClouds;
      ${comparisonFrame}
      void main(){
        vec2 uv = vec2(vUv.x - uTime * 0.016, vUv.y);
        vec3 col = uHasDay > 0.5 ? texture2D(uDay, uv).rgb : vec3(0.04, 0.10, 0.20);
        float cl = uHasClouds > 0.5 ? CLOUD_ALBEDO * texture2D(uClouds, uv).r : 0.;
        ${comparisonLight}
        // Sunlight, air and cloud as for Earth in the Solar System scene. A faint
        // fill on the night side keeps the full width readable.
        float lit = max(0., ndl), day = .16 + .84 * smoothstep(-.18, .12, ndl), phase = dot(eye, s);
        vec3 extinction = vec3(.079, .166, .39);
        vec3 sky = exp2(-extinction * inversesqrt(ndv * ndv + .004));
        vec3 source = exp2(-extinction * inversesqrt(lit * lit + .003));
        vec3 light = 2.1 * lit * source + vec3(.02) + vec3(.079, .140, .252) * day;
        vec3 air = .13 * (1. + phase * phase) * vec3(.62, .87, 1.225) * (1. - sky) * max(sqrt(source), vec3(.45)) * day;
        vec3 outC = light * (col * sky * (1. - cl) * (1. - cl) / (1. - cl * col) + cl * sqrt(sky)) + air * (1. - .5 * cl);
        gl_FragColor = vec4(outC, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  // A schematic stretch of the escaping gas inferred from helium absorption.
  const hotJupGroup = new T.Group();
  const hotJupMat = track(new T.ShaderMaterial({
    name: 'Giants HAT-P-67 b',
    uniforms: { uSource, uTime: { value: 0 }, uNoise: { value: noiseLut } },
    vertexShader: comparisonVertex,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; ${comparisonFrame}
      float n3(vec3 q){
        vec3 w = q * q;
        w *= w;
        w /= max(1e-8, w.x + w.y + w.z);
        return texture2D(uNoise, q.yz * 0.22).r * w.x
             + texture2D(uNoise, q.xz * 0.22).g * w.y
             + texture2D(uNoise, q.xy * 0.22).b * w.z;
      }
      void main(){
        float ang = uTime * 0.045;
        float ca = cos(ang), sa = sin(ang);
        vec3 rp = vec3(vL.x * ca - vL.z * sa, vL.y, vL.x * sa + vL.z * ca);
        float lat = asin(clamp(rp.y, -1.0, 1.0));
        vec3 sp = vec3(rp.x * 1.15, rp.y * 2.9, rp.z * 1.15);
        float w1 = n3(sp * 1.65) - 0.5;
        float w2 = n3(sp * 3.4 + vec3(w1 * 1.8, -w1 * 1.2, 0.7)) - 0.5;
        float band = 0.5 + 0.5 * sin((lat + w1 * 0.22 + w2 * 0.09) * 19.0);
        float fine = n3(vec3(rp.x * 4.2 + w1 * 2.4, rp.y * 9.5 + w2 * 1.6, rp.z * 4.2 - w1 * 2.0));
        // Lighting and viewing geometry are illustrative.
        ${comparisonLight}
        float day = smoothstep(-0.22, 0.58, ndl);
        vec3 nightCol = mix(vec3(0.05, 0.04, 0.13), vec3(0.28, 0.09, 0.18), band * (0.45 + 0.55 * fine));
        float ember = smoothstep(0.60, 0.88, fine * (0.62 + 0.38 * band)) * (1.0 - abs(rp.y) * 0.85);
        nightCol += vec3(0.95, 0.28, 0.06) * ember * 0.62;
        vec3 dayCol = mix(vec3(0.38, 0.13, 0.09), vec3(0.96, 0.42, 0.16), band);
        dayCol = mix(dayCol, vec3(1.26, 0.78, 0.42), smoothstep(0.52, 0.90, fine * (0.55 + 0.45 * band)) * max(0.0, ndl));
        vec3 col = mix(nightCol, dayCol * (0.28 + 0.82 * max(0.0, ndl)), day);
        float fres = pow(1.0 - ndv, 3.0);
        vec3 rim = mix(vec3(0.52, 0.32, 0.92), vec3(1.0, 0.54, 0.24), day);
        gl_FragColor = vec4(col + rim * fres * 0.68, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const unitHiSphere = track(new T.SphereGeometry(1, lean ? 40 : 64, lean ? 28 : 48));
  const jupHero = new T.Mesh(unitHiSphere, jupMat);
  heroRoot.add(jupHero);
  const hotJupBody = new T.Mesh(unitHiSphere, hotJupMat);
  const hotJupHalo = new T.Mesh(unitHiSphere, track(new T.ShaderMaterial({
    name: 'Giants HAT-P-67 b halo', transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
    uniforms: { uSource },
    vertexShader: comparisonVertex,
    fragmentShader: `
      ${comparisonFrame}
      void main(){
        ${comparisonLight}
        float mu = clamp(-dot(n, eye), 0., 1.);
        float h = max(0., 1.30 * sqrt(1. - mu * mu) - 1.);
        vec3 tangent = n + eye * mu;
        float sunlight = dot(tangent, s) * inversesqrt(max(.0001, dot(tangent, tangent)));
        vec3 col = mix(vec3(.38, .24, .78), vec3(1., .47, .17), smoothstep(-.75, .45, sunlight));
        gl_FragColor = vec4(col * (0.50 * exp2(-18.0 * h) * smoothstep(0.0, 0.4, mu)), 1.0);
      }
    `
  })));
  hotJupHalo.scale.setScalar(1.30);
  const hotJupTailGeo = track(new T.CylinderGeometry(1.45, 0.90, 4.4, 32, 14, true));
  hotJupTailGeo.rotateZ(Math.PI / 2);
  hotJupTailGeo.translate(-2.45, 0, 0);
  const hotJupTail = new T.Mesh(hotJupTailGeo, track(new T.ShaderMaterial({
    name: 'Giants HAT-P-67 b helium stream', transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uNoise: { value: noiseLut } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN;
      void main(){
        vUv = uv;
        vN = normalize(normalMatrix * normal);
        vec3 pos = position + vec3(0.0, 1.8 * uv.y * uv.y, 0.32 * uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise;
      varying vec2 vUv; varying vec3 vN;
      void main(){
        float mu = clamp(-vN.z, 0.0, 1.0);
        float along = smoothstep(0.04, 0.27, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.62);
        vec2 filaments = texture2D(uNoise, vec2(vUv.y * 0.19 - uTime * 0.03, vUv.x)).rg;
        float w = 0.24 + filaments.r * filaments.g * 1.55;
        vec3 c = mix(vec3(0.86, 0.31, 0.24), vec3(0.46, 0.26, 0.84), vUv.y);
        gl_FragColor = vec4(c * mu * mu * along * w * 0.45, 1.0);
      }
    `
  })));
  hotJupTail.renderOrder = 1;
  hotJupGroup.add(hotJupBody, hotJupHalo, hotJupTail);
  heroRoot.add(hotJupGroup);

  // =========================================================================
  // 2. CONVECTIVE STARS + PER-STAR ASTROPHYSICAL WIND / EJECTA SHELLS
  // =========================================================================
  const starAsset = makeStarAsset({
    radius: 1.0, bpRp: 0.82, absG: 4.67, archetype: 'solar-g', lean,
    name: 'Giants star', seed: 5772, starOrder: 2, coronaOrder: 3, track
  });
  heroRoot.add(starAsset.root);
  let sunStart = null;

  // A single projected layer scatters light around the limb and can absorb
  // light in front of the photosphere. The profiles are illustrative.
  const shellMat = track(new T.ShaderMaterial({
    name: 'Giants wind and dust', transparent: true, depthWrite: false, premultipliedAlpha: true,
    uniforms: {
      uTime: { value: 0 }, uNoise: { value: noiseLut }, uCol: { value: new T.Color() },
      uMode: { value: 0 }, uScale: { value: 1 }, uGain: { value: 1 }, uDust: { value: 0 }
    },
    vertexShader: `
      varying vec3 vN; varying vec3 vP; varying vec3 vView;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        vN = normalMatrix * normal;
        vP = position;
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; uniform vec3 uCol;
      uniform float uMode, uScale, uGain, uDust;
      varying vec3 vN; varying vec3 vP; varying vec3 vView;
      void main(){
        float mu = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
        float radius = sqrt(max(0.0, 1.0 - mu * mu)) * uScale;
        float fade = smoothstep(0.06, 0.50, mu);
        vec3 p = normalize(vP);
        vec2 q = vec2(p.x + 0.63 * p.z, p.y - 0.44 * p.z);
        vec2 n = texture2D(uNoise, 0.25 * q + vec2(uTime * 0.0014, 0.29)).rg - 0.5;
        float wisps = texture2D(uNoise, 0.64 * q + 0.16 * n - uTime * 0.001).b;
        float gas = smoothstep(0.16, 0.84, 0.48 + 0.75 * n.r + 0.66 * n.g + 0.47 * (wisps - 0.5));
        float limb = smoothstep(0.83, 1.08, radius);
        float veil = 0.0;
        float scatter = 0.14 + 0.92 * gas;
        if (uMode == 1.0) {
          // A cool, dusty southern patch during the Great Dimming.
          float south = dot(p, vec3(-0.13, -0.80, 0.58));
          float mask = smoothstep(0.28, 0.70, south + n.x * 0.26 + 0.20 * (wisps - 0.5));
          veil = (0.56 + 0.40 * gas) * mask;
          scatter *= 0.14 + 1.60 * mask;
        } else if (uMode == 2.0) {
          // Separate curved ridges and small knots seen in the ejecta.
          float arc1 = (dot(p, vec3(0.58, 0.54, 0.61)) + n.g * 0.19 - 0.37) * 19.0;
          float arc2 = (dot(p, vec3(-0.71, -0.53, 0.46)) + n.r * 0.16 - 0.69) * 25.0;
          float ridges = exp2(-arc1 * arc1) + 1.35 * exp2(-arc2 * arc2);
          scatter = gas * (0.35 + ridges * 1.7 + 1.2 * smoothstep(0.5, 0.8, wisps));
          veil = 0.22 * gas;
        } else if (uMode == 3.0) {
          // The wind thins out smoothly, without a visible outer edge.
          scatter = 0.48 + 0.70 * gas;
          fade = mu * mu;
        }
        float radial = exp2(-2.6 * max(0.0, radius - 1.02));
        vec3 light = uCol * (scatter * limb * fade * radial * uGain);
        gl_FragColor = vec4(light, veil * uDust * (1.0 - limb) * fade);
      }
    `
  }));
  const shellOuter = new T.Mesh(track(new T.SphereGeometry(1, 40, 28)), shellMat);
  shellOuter.renderOrder = 4;
  heroRoot.add(shellOuter);

  // =========================================================================
  // 3. Lensed thin discs using the ray paths shared with the black hole stage.
  // =========================================================================
  const bhGroup = new T.Group();
  const bhTiltGroup = new T.Group();
  bhGroup.add(bhTiltGroup);
  const { paths } = acquireBlackHoleTransfer(lean, track);
  const bhMat = track(new T.ShaderMaterial({
    name: 'Giants Schwarzschild disc',
    transparent: true, depthWrite: false, side: T.BackSide, premultipliedAlpha: true,
    uniforms: {
      uTime: { value: 0 },
      uPaths: { value: paths },
      uNoise: { value: noiseLut },
      uCamLocal: { value: new T.Vector3(0, 3, 14) },
      uColLow: { value: new T.Color(0.58, 0.14, 0.03) },
      uColMid: { value: new T.Color(1.30, 0.62, 0.18) },
      uColHi: { value: new T.Color(1.75, 1.42, 1.02) },
      uRingCol: { value: new T.Color(1.55, 1.08, 0.58) },
      uDiscGain: { value: 1.0 },  // relative disc luminosity (low-luminosity Sgr A* vs hyperluminous TON 618)
      uObscure: { value: 0.0 }    // dusty-torus extinction of an obscured type-2 nucleus (Phoenix A*, illustrative)
    },
    vertexShader: `varying vec3 vLocal; void main(){ vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; uniform vec3 uCamLocal;
      uniform vec3 uColLow; uniform vec3 uColMid; uniform vec3 uColHi; uniform vec3 uRingCol;
      uniform float uDiscGain; uniform float uObscure;
      varying vec3 vLocal;
      ${BLACK_HOLE_PATH_GLSL}

      // r is the areal radius in Schwarzschild radii. Circular orbits end
      // at the ISCO, r = 3. The swirl depicts shear on a shortened timescale.
      vec4 emission(float r, vec2 unit, float lambda, float clockShift) {
        if (r <= 3.0 || r >= 7.4) return vec4(0.0);
        float invR = 1.0 / r;
        float omega = sqrt(0.5 * invR * invR * invR);
        float shift = sqrt(1.0 - 1.5 * invR) * clockShift / max(0.35, 1.0 - omega * lambda);
        float hot = clamp(1.0 - (r - 3.2) * 0.23 + (shift - 1.0) * 0.64, 0.0, 1.3);
        float spiral = 0.12 * uTime - 3.4 * log(r);
        vec2 axis = vec2(cos(spiral), sin(spiral));
        vec2 p = mat2(axis.x, axis.y, -axis.y, axis.x) * unit;
        vec2 clouds = texture2D(uNoise, 0.17 * p + vec2(0.089 * r, 0.3)).rg - 0.5;
        float fine = texture2D(uNoise, 0.29 * p + vec2(0.012 * uTime, 0.24 * r) + clouds * 0.08).b;
        float lanes = 0.84 + 0.16 * sin(10.0 * r + 5.2 * clouds.x + 1.6 * fine);
        float textureLight = max(0.26, 0.49 + fine + 0.85 * clouds.y) * lanes;
        float edge = smoothstep(3.0, 3.27, r) * (1.0 - smoothstep(4.2, 7.4, r));
        float radial = edge * (10.8 * invR * invR);
        float beam = min(3.0, shift * shift * shift);
        vec3 col = mix(uColLow, uColMid, smoothstep(0.0, 0.65, hot));
        col = mix(col, uColHi, smoothstep(0.65, 1.23, hot));
        col *= mix(vec3(1.0), vec3(0.56, 0.32, 0.14), uObscure);
        return vec4(col * (radial * textureLight * beam * uDiscGain), min(0.9, edge * textureLight * 0.72));
      }

      // Beloborodov's light bending approximation gives only the angular
      // offset to the shared observer. The subsequent path is integrated.
      float fromInfinity(float cosine, float potential) {
        return acos(clamp(1.0 - (1.0 - cosine) / potential, -1.0, 1.0));
      }

      void main(){
        vec3 ray = normalize(vLocal - uCamLocal);
        float d = length(uCamLocal);
        vec3 eye = uCamLocal / d;
        float mu = clamp(-dot(eye, ray), 0.0, 1.0);
        float potential = max(0.01, 1.0 - 1.0 / d);
        float clockShift = inversesqrt(potential);
        vec3 angular = cross(uCamLocal, ray) * clockShift;
        float b = length(angular);
        float pixel = max(0.001, fwidth(b));
        if (b >= 8.0 || mu <= 0.0) discard;

        // A ray stays in the plane of the observer, the centre and the
        // initial tangent. The two disc crossings are pi radians apart.
        vec3 tangent = cross(angular, eye) / max(0.00001, b);
        float cosNode = eye.y < 0.0 ? tangent.y : -tangent.y;
        float sinNode = max(0.00001, abs(eye.y));
        float a = atan(sinNode, cosNode);
        vec2 node = normalize(eye.xz * cosNode + tangent.xz * sinNode + vec2(1e-8));
        float sinRef = b / MAX_B;
        float cosRef = sqrt(max(0.0, 1.0 - sinRef * sinRef));
        float offset = fromInfinity(mu, potential) - fromInfinity(cosRef, 23.0 / 24.0);
        float x = pathX(asin(sinRef));
        float phi = a + offset;
        float u1 = pathAt(x, max(0.0, phi));
        float u2 = pathAt(x, phi + 3.141592654);
        vec4 front = emission(b / max(0.000001, u1), node, -angular.y, clockShift);
        vec4 back = emission(b / max(0.000001, u2), -node, -angular.y, clockShift);
        vec4 disc = front + (1.0 - front.a) * back;

        // Smooth the unresolved windings around the critical curve in
        // screen pixels. A captured ray can still meet the near side.
        float delta = b - CRITICAL;
        float w = max(0.015, 0.82 * pixel);
        float line = exp2(-delta * delta / (w * w)) * (0.014 / w);
        float skirt = exp2(-delta * delta * 43.0);
        float shadow = 1.0 - smoothstep(-pixel, pixel, delta);
        float fog = exp2(-max(0.0, delta) * max(0.0, delta) * 0.33) * (1.0 - shadow);
        vec3 ring = uRingCol * (line * 0.84 + skirt * 0.15) + uColMid * (fog * 0.028);
        vec3 colour = disc.rgb + ring * uDiscGain * (1.0 - 0.66 * front.a);
        float alpha = max(shadow, max(disc.a, 0.7 * line + 0.15 * skirt));
        if (alpha < 0.002 && fog < 0.02) discard;
        gl_FragColor = vec4(colour, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const bhSphere = new T.Mesh(track(new T.SphereGeometry(8.15, 32, 20)), bhMat);
  bhSphere.renderOrder = 3;
  bhTiltGroup.add(bhSphere);
  // The horizon marker is a face-on size guide, independent of the disc tilt.
  const dashedCircleGeo = track(makeDashedCircleGeo(128));
  const stellarCircleGeo = track(makeDashedCircleGeo(128, true));
  const ringFace = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2);
  const bhRsRing = new T.LineSegments(dashedCircleGeo, track(new T.LineBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false, blending: T.AdditiveBlending })));
  bhRsRing.renderOrder = 7;
  bhTiltGroup.add(bhRsRing);
  // Twin flared Fresnel relativistic plasma jets with animated glowing synchrotron knots
  const bhJetMat = track(new T.ShaderMaterial({
    name: 'Giants BH relativistic jet', transparent: true, depthWrite: false, side: T.FrontSide, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uNoise: { value: noiseLut }, uCol: { value: new T.Color(0x80c8ff) }, uGain: { value: 1.0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; uniform vec3 uCol; uniform float uGain;
      varying vec2 vUv; varying vec3 vN;
      void main(){
        float mu = min(1.0, abs(vN.z));
        float core = mu * mu * mu * mu;
        float along = smoothstep(0.02, 0.22, vUv.y) * (1.0 - smoothstep(0.26, 0.98, vUv.y));
        vec2 swirl = texture2D(uNoise, vec2(vUv.x, 0.42 * vUv.y - 0.03 * uTime)).rg;
        float knot = texture2D(uNoise, vec2(0.03 * swirl.x, vUv.y * 0.66 - 0.06 * uTime)).b;
        float grain = 0.23 + 0.76 * swirl.y + 0.95 * knot * knot;
        float sheath = mu * mu * (1.0 - core) * 0.5;
        float energy = (0.26 * core + sheath) * grain * along * uGain;
        gl_FragColor = vec4(mix(uCol, vec3(0.86, 0.93, 1.0), core * 0.46) * energy, 1.0);
      }
    `
  }));
  const bhJetGeo = track(new T.CylinderGeometry(1.18, 0.24, 10.6, 32, 1, true));
  bhJetGeo.translate(0, 5.30 + 1.05, 0);
  const bhJetTop = new T.Mesh(bhJetGeo, bhJetMat);
  const bhJetBot = new T.Mesh(bhJetGeo, bhJetMat);
  bhJetBot.rotation.z = Math.PI;
  bhJetTop.renderOrder = bhJetBot.renderOrder = 2;
  bhTiltGroup.add(bhJetTop, bhJetBot);
  heroRoot.add(bhGroup);

  // One camera-facing image per observation. The edges of both source
  // images are already feathered. Extra copies would double the stars.
  const plateMat = track(new T.ShaderMaterial({
    name: 'Giants telescope plate', transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uMap: { value: null }, uGain: { value: 1.0 } },
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uGain;
      varying vec2 vUv;
      void main(){
        vec3 c = texture2D(uMap, vUv).rgb;
        // A gentle shadow lift keeps the outer arm and infrared wisps
        // visible without bleaching the star cluster or galactic nucleus.
        c = c * (0.15 + 0.85 * c) * uGain;
        gl_FragColor = vec4(c / (1.0 + 0.34 * c), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const plate = new T.Mesh(unitPlate, plateMat);
  // The edge of an image stands at its place and scale until the image itself is there.
  const frameGeo = track(new T.BufferGeometry().setFromPoints(
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new T.Vector3(x, y, 0))));
  const frameMat = track(new T.LineBasicMaterial({ color: 0xf0cf88, transparent: true, opacity: 0.6, depthWrite: false }));
  const plateFrame = new T.LineLoop(frameGeo, frameMat);
  plate.name = 'Telescope image';
  plateFrame.name = 'Outline of the telescope image';
  heroRoot.add(plate, plateFrame);

  // The central light distribution rounds off inside the more elongated
  // envelope. This is a display profile, without a photometric calibration.
  const icMat = track(new T.ShaderMaterial({
    name: 'Giants IC 1101 halo', transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uNoise: { value: noiseLut } },
    vertexShader: `
      varying vec2 vP;
      void main(){
        vP = 2.0 * uv - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uNoise;
      varying vec2 vP;
      void main(){
        vec2 p = mat2(0.984, -0.178, 0.178, 0.984) * vP;
        float q = mix(0.87, 0.62, smoothstep(0.025, 0.48, length(p)));
        float r = length(p * vec2(1.0, 1.0 / q));
        if (r > 1.0) discard;
        vec2 n = texture2D(uNoise, 0.64 * p + 0.12).rg - 0.5;
        float mottling = 1.0 + n.x * 0.22 + n.y * 0.13;
        float body = exp2(-8.1 * (sqrt(sqrt(max(0.00666, r) / 0.082)) - 1.0));
        float haze = exp2(-5.3 * r * r) * (1.0 - smoothstep(0.67, 1.0, r));
        vec3 light = vec3(1.0, 0.91, 0.78) * min(2.15, 0.40 * body);
        light += vec3(1.0, 0.66, 0.34) * (0.31 * exp2(-6.0 * r));
        light += vec3(0.78, 0.69, 0.54) * (0.13 * haze * mottling);
        gl_FragColor = vec4(light * (1.0 - smoothstep(0.71, 1.0, r)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const icSprite = new T.Mesh(unitPlate, icMat);
  heroRoot.add(icSprite);
  const fields = takeBaked('giants-fields:' + lean, () => bakeCloudFields(lean));
  let cloud = null;

  // =========================================================================
  // 4. Comparison markers, orbits and ruler.
  // =========================================================================
  const refGroup = new T.Group();
  group.add(refGroup);
  // The orbits and bodies for comparison belong to the whole star. They fade on the way down to its surface.
  const refShare = { value: new T.Vector2(0, 1) };
  const circleGeo = track(makeCircleGeo(144));
  const unitSphereGeo = track(new T.SphereGeometry(1, 24, 16));
  let orionPlate = null;
  const refLabels = [];
  const orbitingDots = [];
  const rulerItems = [];
  let refDisposables = [];
  let heroRulerHalf = 2.0;

  // Earth is small in every comparison and needs the 2K maps only once its disc
  // has this many pixels.
  const DOT_PIXELS = 80;
  const EARTH_MAPS = ['space/earth-day-2k.webp', earthClouds(true)[0]];
  // A comparison without Earth gives the 2K maps back after this many
  // milliseconds, so a step to a neighbour and back does not load them again.
  const EARTH_STAY = 20_000;
  let earthMesh = null;
  // The pair of daylight and clouds that fits the current comparison, the pair
  // on screen, the time of the next request in milliseconds, and the timer that
  // gives the 2K maps back. While the 2K pair is not whole, the small one fills
  // in for it.
  let earthPair = null, earthShown = null, earthNext = 0, earthTimer = 0;

  function clearRefs() {
    earthMesh = earthPair = null;
    while (refGroup.children.length) refGroup.remove(refGroup.children[0]);
    for (const d of refDisposables) d.dispose?.();
    refDisposables = [];
    orionPlate = null;
    parts = {};
    refLabels.length = 0;
    orbitingDots.length = 0;
    rulerItems.length = 0;
  }

  function useEarthMaps(pair) {
    if (earthPair !== pair) { earthPair = pair; earthNext = 0; }
    showEarth();
  }
  function setEarth(pair, day = null, clouds = null) {
    const u = earthMat.uniforms;
    u.uDay.value = day; u.uHasDay.value = day ? 1 : 0;
    u.uClouds.value = clouds; u.uHasClouds.value = clouds ? 1 : 0;
    earthShown = pair;
  }
  // The 2K pair is borrowed and counts in the budget of the bank. On a lean
  // device the Solar System draws the same two maps.
  const borrowed = new Map();
  function borrow(path) {
    if (borrowed.has(path)) return;
    const entry = { texture: null, lease: null, request: new AbortController() };
    borrowed.set(path, entry);
    load(path, true, 2048, { globe: true, anisotropy: Math.min(8, maxAniso), signal: entry.request.signal, onLease: lease => { entry.lease = lease; } }).then(texture => {
      if (borrowed.get(path) !== entry) entry.lease?.release();
      else { entry.texture = texture; bindEarth(); }
    }, () => { if (borrowed.get(path) === entry) borrowed.delete(path); });
  }
  // The comparison closes or shows no Earth for a while. The material lets go
  // first, because the bank may free a map that nobody holds. A request on its
  // way ends, and a map that still arrives is returned. The next view starts with the small pair.
  function returnEarth() {
    clearTimeout(earthTimer);
    earthTimer = 0;
    if (earthShown === EARTH_MAPS) setEarth(null);
    for (const { lease, request } of borrowed.values()) { request.abort(); lease?.release(); }
    borrowed.clear();
    if (earthPair) earthPair = EARTH_DOT_MAPS;
    earthNext = 0;
  }
  // Clouds always lie on their own daylight. A whole pair on screen stays until
  // the pair that fits is whole. Before that the first whole pair is shown, or
  // else daylight under a clear sky. True means that nothing is missing.
  function bindEarth() {
    const clouded = !!earthMat.uniforms.uClouds.value;
    if (!earthPair || (earthPair === earthShown && clouded)) return true;
    const pairs = (earthPair === EARTH_MAPS ? [EARTH_MAPS, EARTH_DOT_MAPS] : [EARTH_DOT_MAPS])
      .map(pair => [pair, ...pair.map(path => (borrowed.get(path) ?? images.get(path)?.held)?.texture)]);
    const best = pairs.find(([, day, clouds]) => day && clouds) ?? (clouded ? null : pairs.find(([, day]) => day));
    if (best && (best[0] !== earthShown || !clouded)) setEarth(...best);
    return best?.[0] === earthPair && !!best[2];
  }
  // This runs with every frame, so a map that failed to load is asked for again
  // after five seconds.
  function showEarth() {
    if (bindEarth() || performance.now() < earthNext) return;
    earthNext = performance.now() + 5000;
    for (const path of EARTH_DOT_MAPS) lazyTex(path, bindEarth, { from: plainImage, repeats: true, srgb: true, width: 256 });
    if (earthPair === EARTH_MAPS) for (const path of EARTH_MAPS) borrow(path);
  }
  function ensureJupiterLoaded() {
    return lazyTex(lean ? JUPITER_2K : SITE.assetRoot + 'planets/jupiter-4k.webp', t => {
      jupMat.uniforms.uMap.value = t;
      jupMat.uniforms.uHasMap.value = 1;
    }, { srgb: true, width: lean ? 2048 : 4096, globe: true });
  }

  // What each object shows. It hangs on the meshes that draw the object, for the
  // caption of a saved picture, and the labels and the ruler read the same report.
  // A globe without its map is an illustration, a photograph that did not arrive
  // leaves its place empty.
  let parts = {};
  const scenePlace = () => ({ key: 'size-' + activeItem.id, place: activeItem.name + ', size comparison' });
  group.userData.shows = scenePlace;
  refGroup.userData.proof = REFERENCES.guides;
  proveSun(starAsset, getGlobalStarFilter, () => GIANTS[activeItem.id]);
  function report(id, part, ...meshes) {
    parts[id] = part;
    // A reference never speaks with the words of the giant. Without words of its own it fails the test.
    const proof = () => (id === 'hero' ? GIANTS[activeItem.id] : REFERENCES[id]);
    for (const mesh of meshes) mesh.userData.shows = () => ({ proof: proof(), ...part(), ...scenePlace() });
  }
  // drawn is what the shader adds to the map.
  const globe = (key, real, drawn) => {
    const layer = bodyLayer(key, real, sunView(getGlobalStarFilter()));
    return real ? { ...layer, illustrated: layer.illustrated || drawn } : { ...layer, missing: 'Illustration' };
  };
  const jupiter = () => globe('jupiter', jupMat.uniforms.uHasMap.value > 0, ['limb haze', 'auroras']);
  const earth = () => {
    // Clouds are only drawn over their own daylight.
    const { uHasDay, uHasClouds } = earthMat.uniforms, real = uHasDay.value > 0;
    return { ...earthLayer(uHasClouds.value > 0, real), ...(real ? { illustrated: 'limb haze' } : { missing: 'Illustration' }) };
  };
  const photo = (mesh, data) => () => mesh.visible ? { data } : { missing: 'Not loaded', proof: OUTLINE };

  function syncShellForFilter(item) {
    const sh = item?.visual?.shell;
    const mode = getGlobalStarFilter();
    // The coronagraph has its own wind and ejecta model in the star renderer.
    shellOuter.visible = !!sh && mode !== 'coronagraph';
    if (!shellOuter.visible) return;
    const u = shellMat.uniforms;
    const narrow = mode === 'halpha';
    u.uMode.value = sh === 'betel' ? 1 : sh === 'vycma' ? 2 : sh === 'wind' ? 3 : 0;
    u.uScale.value = sh === 'vycma' ? 2.05 : sh === 'betel' ? 1.72 : sh === 'wind' ? 1.62 : 1.48;
    u.uDust.value = narrow ? 0 : 1;
    u.uCol.value.setHex(narrow ? 0xb41e34 : sh === 'wind' ? 0x6ea8ff : sh === 'betel' ? 0xc8642c : sh === 'vycma' ? 0xd47030 : 0xb85222);
    u.uGain.value = narrow ? 0.08 : sh === 'vycma' ? 0.19 : sh === 'betel' ? 0.16 : sh === 'wind' ? 0.15 : 0.115;
    shellOuter.scale.setScalar(item.heroR * u.uScale.value);
  }
  const unsubFilter = onStarFilterChange(() => {
    if (activeItem) syncShellForFilter(activeItem);
  });
  track({ dispose: unsubFilter });

  function applyItem(item) {
    activeItem = item;
    itemImages.clear();
    subjectImage = null;
    const vk = item.visual.kind;
    const R = item.heroR || 2.2;
    jupHero.visible = vk === 'planet' && item.visual.palette === 'jupiter';
    hotJupGroup.visible = vk === 'planet' && item.visual.palette === 'hotjup';
    starAsset.root.visible = vk === 'star';
    if (starAsset.root.visible) source.set(0, 0, 0, 1);
    else if (hotJupGroup.visible) source.set(.84, .22, .49, 0).normalize();
    else source.set(.62, .24, .74, 0).normalize();
    shellOuter.visible = false;
    bhGroup.visible = vk === 'bh';
    plate.visible = plateFrame.visible = false;
    icSprite.visible = vk === 'ic1101';
    if (icSprite.visible || vk === 'radio' || vk === 'web') {
      if (!cloud) {
        cloud = buildCloud(lean, track);
        heroRoot.add(cloud.points);
      }
      cloud.points.visible = true;
      cloud.set(item, fields.get(item.id));
    } else if (cloud) cloud.points.visible = false;
    heroRulerHalf = R;
    let visualHalfH = R;

    if (vk === 'planet') {
      if (item.visual.palette === 'jupiter') {
        subjectImage = ensureJupiterLoaded();
        jupHero.scale.set(R, R * JUP_POLE_RATIO, R);
      } else {
        hotJupGroup.scale.setScalar(R);
      }
    } else if (vk === 'star') {
      starAsset.root.scale.setScalar(R);
      const v = item.visual;
      starAsset.applyCase(
        { id: item.id, bp_rp: v.bpRp ?? 0.82, abs_g: v.absG ?? 4.67, raw: { bp_rp: v.bpRp ?? 0.82, abs_g: v.absG ?? 4.67 } },
        {
          forceArchetype: v.archetype || 'solar-g',
          bpRpOverride: v.bpRp,
          absGOverride: v.absG,
          bulgeAmp: v.smoothSphere ? 0.0 : undefined,
          spotActivity: v.smoothSphere ? 0.0 : undefined,
          giantMix: v.smoothSphere ? 0.0 : undefined,
          radiative: v.smoothSphere ? 0.92 : undefined,
          oblateXZ: v.smoothSphere ? 1.0 : undefined,
          oblateY: v.smoothSphere ? 1.0 : undefined
        }
      );
      if (v.isSun) {
        applyCanonicalSun(starAsset, { near: 0.92 });
        sunStart = null;
      } else if (v.archetype === 'red-supergiant') {
        // Cells on Betelgeuse span more than 60 % of its radius (López Ariste et al. 2018), so 30 % of the diameter.
        // Antares shows sizes from 5 to 45 % (Montargès et al. 2017). The two others have never been resolved: chosen by eye.
        starAsset.bodyMat.uniforms.uGranuleScale.value = 1 / (16 * (v.cells ?? 0.30));
      }
      // Published temperatures set the colour. Dust reddens a supergiant further, which is not drawn on the disc.
      if (v.temperatureK) starAsset.setTemperature(v.temperatureK);
      syncShellForFilter(item);
    } else if (vk === 'bh') {
      const rs = item.visual.rsWorld || 0.9;
      bhTiltGroup.scale.setScalar(rs);
      bhTiltGroup.rotation.set(item.visual.tiltX || 0.24, 0, item.visual.tiltZ || 0.14);
      bhMat.uniforms.uColLow.value.setRGB(...item.visual.colLow);
      bhMat.uniforms.uColMid.value.setRGB(...item.visual.colMid);
      bhMat.uniforms.uColHi.value.setRGB(...item.visual.colHi);
      bhMat.uniforms.uRingCol.value.setRGB(...item.visual.ringCol);
      bhMat.uniforms.uDiscGain.value = item.visual.discGain ?? 1.0;
      bhMat.uniforms.uObscure.value = item.visual.obscure || 0;
      const jg = item.visual.jet || 0;
      bhJetTop.visible = bhJetBot.visible = jg > 0.01;
      bhJetMat.uniforms.uGain.value = jg;
      if (item.visual.jetCol) bhJetMat.uniforms.uCol.value.setHex(item.visual.jetCol);
      heroRulerHalf = rs;
      visualHalfH = rs * 2.65;
    } else if (vk === 'jwst_nebula' || vk === 'condor_img') {
      const asp = item.visual.aspect;
      plate.scale.set(R, R / asp, 1);
      plateFrame.scale.copy(plate.scale);
      plateFrame.visible = true;
      plateMat.uniforms.uGain.value = vk === 'condor_img' ? 1.68 : 1.42;
      subjectImage = lazyTex(item.visual.tex, t => {
        if (activeItem === item) {
          plateMat.uniforms.uMap.value = t;
          plate.visible = true;
          plateFrame.visible = false;
        }
      }, { width: item.visual.width, height: Math.round(item.visual.width / asp), anisotropy: 4 });
      visualHalfH = R / asp;
    } else if (vk === 'ic1101') {
      icSprite.scale.set(R, R, 1);
      visualHalfH = R * 0.78;
    } else if (vk === 'radio') {
      visualHalfH = R * 0.36;
    } else if (vk === 'web') {
      visualHalfH = item.visual.wtype === 'hercrb' ? R * 0.78 : R * 0.36;
    }

    // Apply a single length scale to all the comparison objects.
    clearRefs();
    const hero = item.visual.palette === 'jupiter' ? jupiter : item.visual.isSun ? () => globe('sun', !sunMissing(getGlobalStarFilter()))
      : item.visual.tex ? photo(plate, item.credit) : () => ({ words: item.credit, data: vk === 'star' && getGlobalStarFilter() === 'true' && GAIA });
    report('hero', hero, heroRoot);
    const uPerKm = heroRulerHalf / (item.diamKm * 0.5);
    let minX = -R;
    let maxX = R;
    let sideCursorX = R + (vk === 'planet' ? 0.78 : vk === 'condor_img' ? 0.42 : 0.72);
    let maxExt = R * 1.15;

    // Hero legend chip
    rulerItems.push({
      label: item.short || item.name, sub: item.diamLabel.replace(/\s*\(.*/, ''),
      color: vk === 'bh' ? '#ffd28a' : '#f0cf88', isHero: true
    });
    if (vk === 'bh') {
      rulerItems.push({ label: 'Horizon 2r_s', sub: 'dashed', color: '#ffd28a', dashed: true });
    }

    // Faint clean 3D equator baseline under side-by-side lineups
    let hasSideRef = false;
    let ringIdx = 0;

    for (const rf of (item.refs || [])) {
      const rW = (rf.diamKm * 0.5) * uPerKm;
      const hex = '#' + new T.Color(rf.color).getHexString();
      if (rf.type === 'earth') {
        hasSideRef = true;
        const px = sideCursorX + Math.max(0.18, rW);
        const sp = new T.Mesh(unitSphereGeo, earthMat);
        earthMesh = sp;
        useEarthMaps(EARTH_DOT_MAPS);
        sp.position.set(px, 0, 0);
        sp.scale.set(rW, rW * EARTH_POLE_RATIO, rW);
        refGroup.add(sp);
        report(rf.id, earth, sp);
        refLabels.push({ pos: new T.Vector3(px, Math.max(0.30, rW + 0.22), 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: '', kind: 'planet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        sideCursorX = px + Math.max(0.28, rW) + 0.72;
        maxX = Math.max(maxX, px + Math.max(0.35, rW));
      } else if (rf.type === 'jupiter') {
        hasSideRef = true;
        ensureJupiterLoaded();
        const px = sideCursorX + rW;
        const sp = new T.Mesh(unitSphereGeo, jupMat);
        sp.position.set(px, 0, 0);
        sp.scale.set(rW, rW * JUP_POLE_RATIO, rW);
        refGroup.add(sp);
        report(rf.id, jupiter, sp);
        refLabels.push({ pos: new T.Vector3(px, Math.max(0.32, rW + 0.24), 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: '', kind: 'planet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        sideCursorX = px + rW + 0.72;
        maxX = Math.max(maxX, px + rW);
      } else if (rf.type === 'orion') {
        hasSideRef = true;
        const px = sideCursorX + Math.max(0.28, rW);
        const om = new T.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending });
        const mp = new T.Mesh(unitPlate, om), frame = new T.LineLoop(frameGeo, frameMat);
        mp.name = 'Orion image';
        frame.name = 'Outline of the Orion image';
        mp.visible = false;
        orionPlate = new T.Group().add(mp, frame);
        orionPlate.scale.set(rW, rW, 1);
        orionPlate.position.set(px, 0, 0);
        const holder = orionPlate;
        lazyTex(SITE.assetRoot + 'nebulae/orion.webp', t => {
          if (holder.parent || activeItem === item) {
            om.map = t; om.needsUpdate = true; mp.visible = true; frame.visible = false;
          }
        }, { srgb: true, width: 640, anisotropy: 4 });
        refGroup.add(orionPlate);
        report(rf.id, photo(mp, 'NASA/JPL-Caltech/T. Megeath, Spitzer'), orionPlate);
        refDisposables.push(om);
        refLabels.push({ pos: new T.Vector3(px, Math.max(0.34, rW + 0.24), 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: '', kind: 'comet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        sideCursorX = px + Math.max(0.35, rW) + 0.85;
        maxX = Math.max(maxX, px + Math.max(0.4, rW));
      } else if (rf.type === 'mw') {
        hasSideRef = true;
        const visR = rW;
        const mm = referenceDisc(noiseLut, rf.id === 'm31');
        const mp = new T.Mesh(unitPlate, mm);
        mp.scale.set(visR, visR, 1);
        const px = sideCursorX + Math.max(0.26, visR);
        mp.position.set(px, 0, 0);
        mp.rotation.set(rf.id === 'm31' ? -0.32 : -0.18, 0.08, 0.14);
        refGroup.add(mp);
        report(rf.id, () => ({ illustrated: rf.label }), mp);
        refDisposables.push(mm);
        if (rW < 0.20) {
          const bm = new T.LineBasicMaterial({ color: rf.color, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending });
          const br = new T.LineLoop(circleGeo, bm);
          br.position.set(px, 0, 0); br.rotation.x = Math.PI / 2; br.scale.setScalar(0.20);
          refGroup.add(br); refDisposables.push(bm);
        }
        refLabels.push({ pos: new T.Vector3(px, Math.max(0.36, visR + 0.26) * (rf.id === 'm31' ? -1 : 1), 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: '', kind: 'comet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        sideCursorX = px + Math.max(0.42, visR) + 0.78;
        maxX = Math.max(maxX, px + Math.max(0.45, visR));
      } else if (rf.type === 'lg') {
        // The dots are enlarged. Their separation corresponds to 2.54 Mly.
        const rm = new T.LineBasicMaterial({ color: rf.color, transparent: true, opacity: 0.78, depthWrite: false, blending: T.AdditiveBlending });
        const ln = new T.LineLoop(circleGeo, rm);
        ln.scale.setScalar(rW); ln.rotation.x = 0.28; ln.renderOrder = 6;
        refGroup.add(ln); refDisposables.push(rm);
        const sep = 2.54 * KM_MLY * uPerKm;
        const dMat1 = new T.MeshBasicMaterial({ color: 0xffe4b8 });
        const dMat2 = new T.MeshBasicMaterial({ color: 0x9ec4ff });
        const mwD = new T.Mesh(unitSphereGeo, dMat1); mwD.position.set(-sep * 0.5, 0, 0); mwD.scale.setScalar(0.055);
        const m31D = new T.Mesh(unitSphereGeo, dMat2); m31D.position.set(sep * 0.5, 0, 0); m31D.scale.setScalar(0.068);
        report(rf.id, () => ({ illustrated: rf.label }), ln, mwD, m31D);
        refGroup.add(mwD, m31D); refDisposables.push(dMat1, dMat2);
        refLabels.push({ pos: new T.Vector3(0, -rW * Math.sin(0.28) - 0.34, rW * Math.cos(0.28)), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: rf.sub, kind: 'comet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        maxExt = Math.max(maxExt, rW * 1.05);
      } else if (rf.type === 'obs') {
        // The last scattering surface lies inside the particle horizon.
        heroRulerHalf = rW;
        const gridGeo = makeHorizonGrid();
        const gridMat = new T.LineBasicMaterial({
          color: rf.color, vertexColors: true, transparent: true, opacity: 0.28,
          depthWrite: false, blending: T.AdditiveBlending
        });
        // In the diagram the burst lies on +X. Rotate both sky layers into
        // that frame, keeping projected Galactic north towards the top.
        const { x, y, z } = item.world;
        const sightline = new T.Vector3(x, y, z).normalize();
        const depth = new T.Vector3().crossVectors(sightline, new T.Vector3(0, 1, 0)).normalize();
        const north = new T.Vector3().crossVectors(depth, sightline);
        const grid = new T.LineSegments(gridGeo, gridMat);
        grid.setRotationFromMatrix(new T.Matrix4().makeBasis(sightline, north, depth).transpose());
        grid.scale.setScalar(rW);
        refGroup.add(grid);
        refDisposables.push(gridMat, gridGeo);
        const cmbMat = new T.ShaderMaterial({
          name: 'Giants last scattering surface',
          transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
          uniforms: { uMap: { value: null } },
          vertexShader: `
            varying vec3 vN, vEye;
            varying vec2 vUv;
            void main(){
              // Longitude zero is at -X and increases towards +Z.
              // Repeat wrapping preserves derivatives across the seam.
              vUv = vec2(0.5 - uv.x, uv.y);
              vN = normalMatrix * normal;
              vec4 mv = modelViewMatrix * vec4(position,1.0);
              vEye = mv.xyz;
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform sampler2D uMap;
            varying vec3 vN, vEye;
            varying vec2 vUv;
            void main(){
              float f = 1.0 - clamp(abs(dot(normalize(vN), normalize(vEye))), 0.0, 1.0);
              vec3 c = texture2D(uMap, vUv).rgb;
              gl_FragColor = vec4(mix(c, vec3(0.92, 0.78, 0.48), 0.25) * f * f * 0.32, 1.0);
            }
          `
        });
        // Without the measured map there is no shell to show.
        const cmbSp = new T.Mesh(unitHiSphere, cmbMat);
        cmbSp.visible = false;
        refGroup.add(cmbSp);
        // A map that is already here answers at once.
        lazyTex(SITE.assetRoot + 'cosmos/planck-2k.webp', t => {
          if (!cmbSp.parent) return;
          cmbMat.uniforms.uMap.value = t;
          cmbSp.visible = true;
        }, { width: 2048, globe: true, anisotropy: 4, blocks: false });
        report(rf.id, photo(cmbSp, 'ESA/Planck Collaboration, ESA Standard Licence'), cmbSp);
        cmbSp.quaternion.copy(grid.quaternion);
        cmbSp.scale.setScalar(rW * CMB_RADIUS_GLY / HORIZON_RADIUS_GLY);
        refDisposables.push(cmbMat);
        refLabels.push({ pos: new T.Vector3(-rW * 0.62, rW * 0.72, 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: rf.sub, kind: 'comet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        minX = Math.min(minX, -rW); maxX = Math.max(maxX, rW);
        maxExt = Math.max(maxExt, rW * 1.05);
        visualHalfH = Math.max(visualHalfH, rW);
      } else if (rf.type === 'ring') {
        const inside = rW < heroRulerHalf;
        const tilt = vk === 'bh' ? (item.visual.tiltX || 0.24) : vk === 'star' ? 0.40 : 0.22;
        if (inside) {
          const dm = new T.LineBasicMaterial({
            vertexColors: vk === 'star',
            color: vk === 'star' ? new T.Color(rf.color).lerp(new T.Color(0xffffff), 0.48) : rf.color,
            transparent: true, opacity: vk === 'star' ? 0.94 : 0.76, depthTest: false, depthWrite: false,
            blending: vk === 'star' ? T.NormalBlending : T.AdditiveBlending
          });
          const dl = new T.LineSegments(vk === 'star' ? stellarCircleGeo : dashedCircleGeo, dm);
          dl.scale.setScalar(rW); dl.rotation.x = tilt; dl.renderOrder = 8;
          refGroup.add(dl); refDisposables.push(dm);
        } else {
          const rm = new T.LineBasicMaterial({ color: rf.color, transparent: true, opacity: 0.86, depthWrite: false, blending: T.AdditiveBlending });
          const ln = new T.LineLoop(circleGeo, rm);
          ln.scale.setScalar(rW); ln.rotation.x = tilt; ln.renderOrder = 6;
          refGroup.add(ln); refDisposables.push(rm);
        }
        const ph = rf.phase ?? (-0.6 + ringIdx * 1.45);
        // Distance and size guides have no orbiting body.
        if ((vk === 'star' && rf.id !== 'belt') || (vk === 'bh' && (rf.id === 'nep' || rf.id === 'merc' || rf.id === 'venus'))) {
          const pm = new T.MeshBasicMaterial({ color: rf.color, depthTest: !inside, transparent: true, depthWrite: false });
          const dot = new T.Mesh(unitSphereGeo, pm);
          dot.scale.setScalar(clamp(rW * 0.026, 0.019, 0.055));
          dot.renderOrder = 9;
          refGroup.add(dot); refDisposables.push(pm);
          // Keep Solar System period ratios in the animated orbit guides.
          const speed = vk === 'star' ? -0.09 * (2 * KM_AU / rf.diamKm) ** 1.5 : 0;
          orbitingDots.push({ mesh: dot, r: rW, tilt, phase: ph, speed });
        }
        // Label the outer guides in the scene. The ruler includes all rings.
        if (ringIdx >= (item.refs.length - 2) || rW >= R * 0.85) {
          const lx = Math.cos(ph) * rW;
          const lz = Math.sin(ph) * rW;
          const ly = -lz * Math.sin(tilt) + (ringIdx % 2 === 0 ? 0.24 : -0.26);
          refLabels.push({ pos: new T.Vector3(lx, ly, lz * Math.cos(tilt)), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: rf.sub, kind: 'comet' });
        }
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex, dashed: inside });
        minX = Math.min(minX, -Math.min(rW, 6.2));
        maxX = Math.max(maxX, Math.min(rW, 6.2));
        maxExt = Math.max(maxExt, Math.min(rW * 1.05, 6.4));
        ringIdx++;
      } else if (rf.type === 'pin') {
        hasSideRef = true;
        const px = sideCursorX;
        // Earth remains a physical sphere even when only a few pixels
        // wide. The surrounding pin and the distance guides are labels.
        const isEarth = rf.id === 'earth' && item.visual.isSun;
        const pm = isEarth ? earthMat : new T.MeshBasicMaterial({ color: rf.color });
        const dot = new T.Mesh(unitSphereGeo, pm);
        dot.position.set(px, 0, 0);
        dot.scale.set(rW, isEarth ? rW * EARTH_POLE_RATIO : rW, rW);
        refGroup.add(dot);
        if (isEarth) {
          earthMesh = dot;
          useEarthMaps(EARTH_DOT_MAPS);
          report(rf.id, earth, dot);
        } else refDisposables.push(pm);
        const bm = new T.LineBasicMaterial({ color: rf.color, transparent: true, opacity: 0.78, depthWrite: false, blending: T.AdditiveBlending });
        const br = new T.LineLoop(circleGeo, bm);
        br.position.set(px, 0, 0); br.rotation.x = Math.PI / 2; br.scale.setScalar(0.14);
        refGroup.add(br); refDisposables.push(bm);
        refLabels.push({ pos: new T.Vector3(px, -0.34, 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: rf.sub, kind: 'mission' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        sideCursorX = px + 0.85;
        maxX = Math.max(maxX, px + 0.55);
      }
    }

    if (earthPair) { clearTimeout(earthTimer); earthTimer = 0; }
    else if (borrowed.size && !earthTimer) earthTimer = setTimeout(returnEarth, EARTH_STAY);

    // Subtle horizontal equator alignment hairline for side-by-side lineups
    if (hasSideRef) {
      const lg = new T.BufferGeometry().setFromPoints([new T.Vector3(minX - 0.35, 0, -0.05), new T.Vector3(maxX + 0.35, 0, -0.05)]);
      const lm = new T.LineBasicMaterial({ color: 0xe8c47a, transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending });
      refGroup.add(new T.Line(lg, lm));
      refDisposables.push(lg, lm);
    }

    refGroup.traverse(obj => { if (obj.material) fadeNearCamera(obj.material, refShare); });

    // The label follows the illustrated burst field inside the horizon.
    const isHerc = vk === 'web' && item.visual.wtype === 'hercrb';
    refLabels.push({
      pos: new T.Vector3(isHerc ? cloud.points.position.x : 0, isHerc ? R + 0.56 : visualHalfH + 0.38, 0),
      id: `giant_hero_${item.id}`,
      name: item.name,
      sub: item.diamLabel,
      kind: 'sun'
    });

    // Centre the view on the subject and its comparisons.
    targetAimX = hasSideRef ? (minX + maxX) * 0.5 + (vk === 'condor_img' ? 0.35 : 0.14) : 0;
    targetAimY = isHerc ? -0.45 : -0.24;
    const halfSpan = Math.max((maxX - minX) * 0.5, maxExt, visualHalfH * 1.18);
    targetDist = clamp(halfSpan * (hasSideRef ? 2.95 : 3.25), 9.2, 24.8);
    if (vk === 'planet' && item.visual.palette === 'jupiter') targetDist = Math.max(targetDist, 10.6);
    if (vk === 'bh') targetDist = clamp((item.visual.rsWorld || 0.95) * (item.visual.jet > 0.5 ? 16.0 : 14.2), 11.2, 17.8);
    if (isHerc) targetDist = 25.2;
    if (vk === 'radio') targetDist = 12.6;
    if (vk === 'web' && !isHerc) targetDist = 11.6;
    if (vk === 'condor_img') targetDist = clamp(halfSpan * 2.92, 12.6, 16.2);
    if (vk === 'jwst_nebula') targetDist = clamp(halfSpan * 2.58, 10.4, 13.8);

    // Keep the main luminous disc and the comparison guides in the clear
    // part of the screen. The far ends of long jets can extend beyond it.
    frameW = vk === 'bh' ? Math.max(5.2 * R, 1.08 * maxX) : isHerc ? heroRulerHalf * 1.10 :
      hasSideRef ? targetAimX + R : Math.max(R, maxX) * 1.03;
    frameH = vk === 'bh' ? Math.max(4.2 * R, 0.755 * maxX) : vk === 'star' ? Math.max(1.04 * R, 0.62 * frameW) :
      isHerc ? heroRulerHalf * 1.14 : vk === 'ic1101' ? R : Math.max(visualHalfH, 0.48 * R);
  }

  function select(item) {
    if (activeItem !== item) applyItem(item);
    else for (const image of itemImages) void image.ask();
    if (item.visual.isSun) { void ensureSunMaps(); renewSunCorona(); }
  }
  // Any other name changes nothing and gets no answer.
  function setFocus(id) {
    const found = SCALE_GIANTS_LIST.find(g => g.id === id);
    if (!found) return null;
    select(found);
    return found.id;
  }

  applyItem(activeItem);
  curDist = targetDist;
  curAimX = targetAimX;
  curAimY = targetAimY;
  cam.dist = curDist;

  const _proj = new T.Vector3();
  const _pL = new T.Vector3();
  const _pR = new T.Vector3();
  const _rC = new T.Vector3();
  const _rE = new T.Vector3();
  const _rD = new T.Vector3();
  const _rRight = new T.Vector3();
  const _invQ = new T.Quaternion();
  const framedAim = new T.Vector3();
  const sheetLayout = globalThis.matchMedia?.('(max-width: 640px)');
  const compactLayout = globalThis.matchMedia?.('(max-width: 960px)');
  let lastT = null, lastPrepared = null, lag = 0;
  framedAim.set(curAimX, curAimY, 0);

  // The host applies the aspect correction after it has set the camera.
  // Frame against that final field of view, including on high DPI phones.
  function prepareCamera(time, width, height, wide = 1, state) {
    // Reduced motion: a new object is in place at once, the camera does not sway, and the clock of the object stands.
    const still = !!state?.still, sway = still ? 0 : 1;
    if (still && lastT !== null) lag += time - lastT;
    const snap = lastT === null || still;
    const dt = snap ? 0 : clamp(time - lastT, 0, 0.08);
    lastPrepared = lastT = time;
    const aspect = Math.max(0.1, width / Math.max(1, height));
    const phone = sheetLayout?.matches ?? width <= 640;
    const compact = compactLayout?.matches ?? width <= 960;
    const zoom = state?.zoom || 1;
    cam.fov = phone ? clamp(2 * Math.atan(0.31 * aspect) / DEG, 11, 40) : 40;
    const baseTan = Math.tan(cam.fov * 0.5 * DEG);
    const tanY = Math.tan(fitVerticalFov(cam.fov, aspect) * 0.5 * DEG);
    const tanX = aspect * tanY;

    const shift = phone ? 0 : compact ? 0.465 : clamp(380 / (globalThis.innerWidth || width), 0.23, 0.39);
    const lift = phone ? 0.465 : 0;
    cam.shiftY = clamp((0.88 - aspect) / 0.42, 0, 1) * 0.44 - lift * tanY / baseTan;
    cam.shiftX = shift * tanX / (Math.min(aspect, 2.2) * baseTan);
    cam.elev = 0.22 + Math.atan(lift * tanY);
    const marginX = phone ? 0.89 : 0.925 - shift;
    const marginY = phone ? (aspect > 0.6 ? 0.26 : 0.295) : 0.79;
    const scale = Math.max(frameW / (tanX * marginX), frameH / (tanY * marginY),
      targetDist * (phone ? 0.31 : Math.tan(20 * DEG)) / tanY);
    const kind = activeItem.visual.kind;
    const corona = kind === 'star' && getGlobalStarFilter() === 'coronagraph';
    const desired = scale * (corona ? (activeItem.visual.isSun ? 1.95 : 1.46) : 1);
    const k = snap ? 1 : 1 - Math.exp(-5.5 * dt);
    curDist += (desired - curDist) * k;
    curAimX += (targetAimX - curAimX) * k;
    curAimY += (targetAimY - curAimY) * k;
    cam.dist = curDist;

    // Solve the near limit along the actual orbit arm. This also covers
    // a tilted view with a planet to one side of the centre of rotation.
    const az = cam.az + (state?.yaw || 0) + Math.sin(time * 0.11) * cam.driftAz * sway;
    const radius = kind === 'bh' ? activeItem.heroR * 3.2 :
      kind === 'planet' || kind === 'star' ? activeItem.heroR * 1.13 : 0;
    if (radius && curDist * zoom < radius + Math.hypot(curAimX, curAimY)) {
      const el = clamp(cam.elev + (state?.pitch || 0) + Math.cos(time * 0.085) * cam.driftEl * sway, -1.18, 1.18);
      const dx = shift * tanX, dy = -lift * tanY;
      const armX = Math.cos(az) * dx + Math.sin(az) * (Math.cos(el) - dy * Math.sin(el));
      const armY = Math.sin(el) + dy * Math.cos(el);
      const a = 1 + dx * dx + dy * dy;
      const b = curAimX * armX + curAimY * armY;
      const c = curAimX * curAimX + curAimY * curAimY - radius * radius;
      if (b * b > a * c) cam.dist = Math.max(cam.dist, (Math.sqrt(b * b - a * c) - b) / (a * zoom));
    }

    framedAim.set(curAimX, curAimY, 0);
    // The side drawer remains on tablets even where the host tapers its
    // horizontal offset. Complete the offset along the same right vector.
    if (wide < 1 && shift) {
      const correction = shift * (1 - wide) * cam.dist * zoom * tanX;
      framedAim.x += correction * Math.cos(az);
      framedAim.z -= correction * Math.sin(az);
    }
  }

  return {
    group,
    cam,
    prepareCamera,
    lens: { bloom: 0.28, exposure: 0.98, knee: 0.72, sky: 0.28 },
    setFocus,
    getFocus: () => activeItem.id,
    leave: returnEarth,
    stars: [starAsset],
    fading: refGroup,
    getStar: () => activeItem.visual.kind === 'star' ? starAsset : null,
    getPivot(out) { return out.set(curAimX, curAimY, 0); },
    getAimOffset(out) { out.set(framedAim.x, framedAim.y, framedAim.z); },
    configure(cs) {
      const startId = cs?.raw?.initialGiantId || cs?.initialGiantId || 'stephenson2_18';
      const found = SCALE_GIANTS_LIST.find(g => g.id === startId) || SCALE_GIANTS_LIST[7];
      select(found);
      curDist = targetDist; curAimX = targetAimX; curAimY = targetAimY;
      cam.dist = curDist;
      framedAim.set(curAimX, curAimY, 0);
      lastPrepared = lastT = null;
    },
    update(_p, time, _flux, camera, height, width, wide, state) {
      if (lastPrepared !== time) prepareCamera(time, width || 1280, height || 720, wide, state);
      refShare.value.y = state?.outside ?? 1;
      refGroup.visible = refShare.value.y > 0.004;
      time -= lag;
      jupMat.uniforms.uTime.value = time;
      earthMat.uniforms.uTime.value = time;
      if (hotJupGroup.visible) {
        hotJupMat.uniforms.uTime.value = time;
        hotJupTail.material.uniforms.uTime.value = time;
      }
      if (starAsset.root.visible) {
        starAsset.root.getWorldPosition(centre);
        source.set(centre.x, centre.y, centre.z, 1);
        if (activeItem.visual.isSun) {
          sunStart ??= time;
          starAsset.body.rotation.y = sunTurnTowards(-0.3) + (time - sunStart) * SUN_SPIN;
        } else starAsset.body.rotation.y = time * 0.022;
        starAsset.bodyMat.uniforms.uIntensity.value = activeItem.visual.isSun ? 0.96 : 0.94;
        starAsset.coronaMat.uniforms.uIntensity.value = getGlobalStarFilter() === 'coronagraph' ? 1.05 : (activeItem.visual.isSun ? 0.78 : 0.74);
        starAsset.update?.(time, camera, height || 1080);
        if (shellOuter.visible) {
          shellMat.uniforms.uTime.value = time;
          shellOuter.rotation.y = activeItem.visual.shell === 'betel' ? 0.04 * Math.sin(time * 0.12) : time * 0.018;
        }
      }
      if (bhGroup.visible && camera) {
        const rs = activeItem.visual.rsWorld || 0.95;
        _invQ.copy(bhTiltGroup.quaternion).invert();
        bhMat.uniforms.uCamLocal.value.copy(camera.position).applyQuaternion(_invQ).divideScalar(rs);
        bhRsRing.quaternion.multiplyQuaternions(_invQ, camera.quaternion).multiply(ringFace);
        bhMat.uniforms.uTime.value = time;
        bhJetMat.uniforms.uTime.value = time;
      }
      if (earthPair === EARTH_DOT_MAPS && camera) {
        const away = earthMesh.getWorldPosition(centre).distanceTo(camera.position);
        if (earthMesh.scale.x * camera.projectionMatrix.elements[5] * (height || 720) > DOT_PIXELS * away) {
          useEarthMaps(EARTH_MAPS);
        }
      }
      showEarth();
      if (camera) {
        if (plate.visible) plate.quaternion.copy(camera.quaternion);
        if (plateFrame.visible) plateFrame.quaternion.copy(camera.quaternion);
        orionPlate?.quaternion.copy(camera.quaternion);
        if (icSprite.visible) icSprite.quaternion.copy(camera.quaternion);
      }
      if (cloud?.points.visible) {
        const u = cloud.points.material.uniforms;
        u.uHeight.value = 0.5 * (height || 720) * activeItem.heroR;
        u.uPhase.value = time * 1.1;
      }

      for (const od of orbitingDots) {
        const a = od.phase + time * od.speed;
        const x = Math.cos(a) * od.r;
        const z = Math.sin(a) * od.r;
        od.mesh.position.set(x, -z * Math.sin(od.tilt), z * Math.cos(od.tilt));
      }

      const vk = activeItem.visual.kind;
      const isSun = vk === 'star' && !!activeItem.visual.isSun;
      return {
        bloom: isSun ? 0.22 : vk === 'bh' ? 0.28 : vk === 'star' ? 0.24 : vk === 'radio' ? 0.32 : 0.22,
        exposure: isSun ? 0.98 : vk === 'bh' ? 1.00 : 0.96,
        knee: isSun ? 0.64 : 0.72,
        sky: 0.24
      };
    },
    projectLabels(camera, width, height) {
      if (!camera || !width || !height) return [];
      const out = [];
      let guide = 0;
      const phone = sheetLayout?.matches ?? width <= 640;
      // On a phone the ruler stands between the subject and the bottom sheet.
      const aboveRuler = height * 0.45 - 66;
      // The sheet of a phone hides the ruler, so each label says it as well.
      const own = `giant_${activeItem.id}_`;
      if (refShare.value.y > 0.5) for (const rl of refLabels) {
        const gap = parts[rl.id.startsWith(own) ? rl.id.slice(own.length) : 'hero']?.().missing, sub = gap ?? rl.sub;
        _proj.copy(rl.pos).project(camera);
        if (!Number.isFinite(_proj.x) || !Number.isFinite(_proj.y) || !Number.isFinite(_proj.z) || _proj.z < -1 || _proj.z > 1) continue;
        let x = (_proj.x * 0.5 + 0.5) * width;
        let y = (-_proj.y * 0.5 + 0.5) * height;
        if (x < 0 || x > width || y < 0 || y > height) continue;
        if (phone || rl.kind === 'sun') {
          const labelWidth = Math.ceil(rl.name.length * 7.6 + (sub ? sub.length * 6.5 + 12 : 0) + 34);
          x = clamp(x - 0.43 * labelWidth, 16, Math.max(16, width - labelWidth - 16));
          if (rl.kind === 'sun') y = Math.max(60, y - 18);
          // Keep the labels of the shorter guides clear of the subject
          // when the bottom sheet takes up most of a phone screen.
          if (phone && rl.kind === 'comet' && activeItem.layout === 'orbit') {
            y = rl.id === 'giant_hercrb_obs' ? 64 : aboveRuler - (guide++ * 24);
          } else if (phone && rl.id === 'giant_tarantula_prox') {
            y = Math.max(y, aboveRuler);
          }
        }
        if (!phone && rl.id === 'giant_hercrb_sloan') y += 52;
        if (y < 58 || y > height - 108) continue;
        out.push({ id: rl.id, name: rl.name, sub, kind: rl.kind, missing: !!gap, x, y, dist: 1, stopKey: '' });
      }
      return out;
    },
    getRulerState(camera, width, height) {
      if (!camera || !width || !height) return null;
      const vkR = activeItem?.visual?.kind;
      heroRoot.getWorldPosition(_rC);
      camera.getWorldPosition(_rE);
      _rD.subVectors(_rC, _rE);
      const dist = _rD.length();
      if ((vkR === 'star' || vkR === 'planet' || activeItem.id === 'hercrb') && dist > heroRulerHalf * 1.05) {
        // Tangent rays match the apparent limb of an off-axis sphere.
        _rD.divideScalar(dist);
        _rRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _rRight.addScaledVector(_rD, -_rRight.dot(_rD)).normalize();
        const sa = heroRulerHalf / dist;
        const ca = Math.sqrt(Math.max(0, 1 - sa * sa));
        _pL.copy(_rE).addScaledVector(_rD, ca * dist).addScaledVector(_rRight, -sa * dist).project(camera);
        _pR.copy(_rE).addScaledVector(_rD, ca * dist).addScaledVector(_rRight, sa * dist).project(camera);
      } else if (vkR === 'bh' || vkR === 'jwst_nebula' || vkR === 'condor_img' || vkR === 'ic1101') {
        _rRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _pL.copy(_rC).addScaledVector(_rRight, -heroRulerHalf).project(camera);
        _pR.copy(_rC).addScaledVector(_rRight, heroRulerHalf).project(camera);
      } else {
        _pL.set(-heroRulerHalf, 0, 0).add(_rC).project(camera);
        _pR.set(heroRulerHalf, 0, 0).add(_rC).project(camera);
      }
      if (!Number.isFinite(_pL.x) || !Number.isFinite(_pR.x)) return null;
      const x0 = (_pL.x * 0.5 + 0.5) * width;
      const x1 = (_pR.x * 0.5 + 0.5) * width;
      const pxW = clamp(Math.abs(x1 - x0), 48, Math.max(48, width - (width <= 820 ? 78 : 482)));
      const image = activeItem.visual.isSun ? sunImageState(getGlobalStarFilter()) : subjectImage?.state ?? null;
      return {
        id: activeItem.id,
        image,
        near: refShare.value.y <= 0.5,
        pxW,
        span: activeItem.ruler?.span || activeItem.diamLabel,
        mid: activeItem.ruler?.mid || '',
        note: activeItem.ruler?.note || '',
        credit: creditOf(Object.values(parts).map(part => part())),
        items: rulerItems
      };
    },
    dispose() {
      disposed = true;
      returnEarth();
      for (const { asset } of images.values()) asset.forget();
      clearRefs();
      cloud = null;
      fields.clear();
    }
  };
}
