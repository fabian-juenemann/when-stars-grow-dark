// Top 20 Largest Known Objects in the Universe - 1:1 Scale Studio & 3D World Registry.
// Context/educational showcase (separate from the ESA Gaia DR4 dip-candidate catalogue).
//
// Visual craft:
// - Real 4K Hubble-OPAL Jupiter & real NASA Earth (day + rotating clouds + Rayleigh rim)
// - Custom ultra-hot puffy exoplanet shader (HAT-P-67 b) with hydrodynamic escape tail
// - Full convective makeStarAsset stars with per-star wind/dust ejecta shells (Betelgeuse, VY CMa)
// - True 60-FPS Schwarzschild relativistic geodesic raymarcher (adapted from black-hole-stage.js)
//   for Sgr A*, M87*, TON 618 & Phoenix A* with Fresnel-faded twin plasma jets + synchrotron knots
// - Real ESA/Webb JWST Tarantula Nebula (weic2212a, CC BY 4.0) & real NASA/ESO Condor Galaxy
//   (PIA16613, Public Domain) with 3D parallax starfields & 1:1 Orion / ESA-Gaia Milky Way discs
// - Sersic n=4 golden cD elliptical shader + 3,800 3D globular clusters for IC 1101
// - Crossed 3-plane LOFAR-style synchrotron plasma shader for Alcyoneus & Porphyrion
// - True 3D Catmull-Rom spline filament tubes + X-ray cluster nodes for Quipu, Sloan & Herc-CrB
//   inside a translucent Planck-CMB-rimmed 93 Gly Observable Universe graticule sphere
// - Fast 256x256 IQ 2-slice DataTexture noise LUT (zero slow nested 3D loops on ANGLE/D3D11)
// - Exact horizontal 1:1 caliper ruler state (getRulerState) + balanced midpoint framing.

import * as T from 'three';
import { makeStarAsset, applyCanonicalSun, getGlobalStarFilter, onStarFilterChange } from './star-assets.js';
import { clamp, random } from '/saltkit/engine/math.js';
import { prebake, takeBaked } from './bake-slice.js';

const TAU = Math.PI * 2;
const KM_EARTH = 12_742;
const KM_JUP = 139_820;
const KM_SUN = 1_392_700;
const KM_AU = 149_597_870.7;
const KM_LY = 9.46073047e12;
const KM_KLY = KM_LY * 1e3;
const KM_MLY = KM_LY * 1e6;
const KM_GLY = KM_LY * 1e9;
const RS_PER_MSUN_KM = 2.95325;

// Exact precomputed 3D coordinates matching config.js (Milky Way: 1 u = 50 kly, Sun = +0.53, 0.0013, 0)
// and scene-cosmic.js (Cosmic Web: r = 60 + 500 * ln(gly / 0.054) / ln(46.5 / 0.054)).
export const SCALE_GIANTS_LIST = [
  {
    id: 'jupiter', rank: '01', name: 'Jupiter', short: 'Jupiter', tier: 'planet',
    tierLabel: 'PLANET BASELINE', status: 'BASELINE', tone: 'gold',
    diamKm: KM_JUP, diamLabel: '139,820 km', distLabel: '5.2 AU', locLabel: 'Solar System',
    heroR: 2.35, layout: 'side',
    ruler: { span: '139,820 km', mid: '69,910 km', note: 'Equatorial diameter' },
    ratio: { ref: 'Earth', ratioText: '11.0x wider', refPct: 9.1, color: '#58b4ff' },
    credit: 'Maps: ESA/Hubble OPAL 2019 (CC BY 4.0) & NASA Earth',
    stats: [{ k: 'Diameter', v: '139,820 km' }, { k: 'vs Earth', v: '11.0x wide' }, { k: 'Mass', v: '317.8 M⊕' }],
    tagline: 'Our Solar System\'s largest planet - the starting ruler for cosmic scale.',
    note: 'More than twice as massive as every other planet combined. Eleven Earths fit edge to edge across Jupiter\'s equator, and roughly 1,300 Earths fit inside its volume.',
    highlight: 'Real 4K Hubble OPAL Jupiter beside a textured 1:1 Earth at exact equatorial diameter ratio.',
    visual: { kind: 'planet', palette: 'jupiter' },
    refs: [{ type: 'earth', id: 'earth', label: 'Earth', sub: '12,742 km · 11x smaller', diamKm: KM_EARTH, color: 0x58b4ff }],
    flyKey: 'solar:jupiter',
    world: { domain: 'solar' }
  },
  {
    id: 'hatp67b', rank: '02', name: 'HAT-P-67 b', short: 'HAT-P-67 b', tier: 'planet',
    tierLabel: 'PUFFIEST EXOPLANET', status: 'CONFIRMED', tone: 'ok',
    diamKm: KM_JUP * 2.085, diamLabel: '~291,500 km', distLabel: '~1,210 ly', locLabel: 'Milky Way · Hercules',
    heroR: 2.25, layout: 'side',
    ruler: { span: '~291,500 km', mid: '~145,750 km', note: 'Inflated radius ~2.09 R_Jup' },
    ratio: { ref: 'Jupiter', ratioText: '2.09x wider', refPct: 47.9, color: '#e6a468' },
    credit: 'HAT-P-67 b: illustrative · Ref: Hubble Jupiter & NASA Earth',
    stats: [{ k: 'Radius', v: '~2.09 R_Jup' }, { k: 'vs Earth', v: '~22.9x wide' }, { k: 'Density', v: '~0.05 g/cm³' }],
    tagline: 'One of the largest-radius confirmed exoplanets - yet lighter than cork.',
    note: 'Skimming a bright F-type subgiant every 4.81 days, intense starlight heats its atmosphere near 1,900 K, puffing it past twice Jupiter\'s width with only ~0.34 Jupiter masses.',
    highlight: '1:1 lineup: Jupiter (2.1x smaller) and tiny Earth (22.9x smaller) stand on the same equator.',
    visual: { kind: 'planet', palette: 'hotjup' },
    refs: [
      { type: 'jupiter', id: 'jup', label: 'Jupiter', sub: '139,820 km · 2.1x smaller', diamKm: KM_JUP, color: 0xe6a468 },
      { type: 'earth', id: 'earth', label: 'Earth', sub: '12,742 km · 23x smaller', diamKm: KM_EARTH, color: 0x58b4ff }
    ],
    flyKey: 'GIANT_POS_hatp67b',
    world: { domain: 'mw', x: 0.5234, y: 0.0158, z: 0.0182, minD: 0.02, maxD: 0.65, viewD: 0.055 }
  },
  {
    id: 'sun', rank: '03', name: 'The Sun (Sol)', short: 'The Sun', tier: 'star',
    tierLabel: 'STAR BASELINE · G2V', status: 'BASELINE', tone: 'gold',
    diamKm: KM_SUN, diamLabel: '1.39M km', distLabel: '1.0 AU', locLabel: 'Solar System',
    heroR: 2.40, layout: 'side',
    ruler: { span: '1.393M km', mid: '696,340 km', note: 'Photosphere diameter' },
    ratio: { ref: 'Jupiter', ratioText: '10.0x wider', refPct: 10.0, color: '#e6a468' },
    credit: 'Sun: 5,772 K true color (#ffede6) · Ref: Hubble Jupiter (1:1)',
    stats: [{ k: 'Diameter', v: '1.393M km' }, { k: 'vs Jupiter', v: '10.0x wide' }, { k: 'vs Earth', v: '109x wide' }],
    tagline: 'An ordinary yellow dwarf holding 99.86% of the Solar System\'s mass.',
    note: 'Across the Sun\'s glowing 5,772 K surface, ten Jupiters or 109 Earths line up edge to edge. Roughly 1.3 million Earths could fit inside its volume.',
    highlight: '1:1 lineup: real textured Jupiter (10x smaller) and Earth (109x smaller pinpoint bracket).',
    visual: { kind: 'star', isSun: true, archetype: 'solar-g', bpRp: 0.82, absG: 4.67, seed: 5772 },
    refs: [
      { type: 'jupiter', id: 'jup', label: 'Jupiter', sub: '10x smaller', diamKm: KM_JUP, color: 0xe6a468 },
      { type: 'pin', id: 'earth', label: 'Earth', sub: '109x smaller', diamKm: KM_EARTH, color: 0x58b4ff }
    ],
    flyKey: 'solar:sun',
    world: { domain: 'solar' }
  },
  {
    id: 'rigel', rank: '04', name: 'Rigel (Beta Orionis)', short: 'Rigel', tier: 'star',
    tierLabel: 'BLUE SUPERGIANT · B8Ia', status: 'CONFIRMED', tone: 'ok',
    diamKm: KM_SUN * 79, diamLabel: '~110M km', distLabel: '~863 ly', locLabel: 'Milky Way · Orion',
    heroR: 1.95, layout: 'orbit',
    ruler: { span: '~0.74 AU', mid: '0.37 AU', note: '110M km across (~79 R☉)' },
    ratio: { ref: 'The Sun', ratioText: '79x wider', refPct: 1.3, color: '#ffe49e' },
    credit: 'Illustrative radiative B8Ia star & stellar wind halo',
    stats: [{ k: 'Radius', v: '~79 R☉' }, { k: 'Luminosity', v: '~120,000 L☉' }, { k: 'Temp', v: '~12,100 K' }],
    tagline: 'Orion\'s blazing blue-white foot, shining 120,000 times brighter than our Sun.',
    note: 'At ~0.74 AU across, Rigel would nearly brush Mercury\'s orbit if placed at the center of our Solar System. It will exhaust its core fuel in only a few million years.',
    highlight: '1:1 orbits: Mercury (0.39 AU) skirts right past Rigel\'s photosphere; Venus (0.72 AU) loops outside.',
    visual: { kind: 'star', archetype: 'blue-supergiant', bpRp: -0.03, absG: -7.84, seed: 12100, shell: 'wind', smoothSphere: true },
    refs: [
      { type: 'ring', id: 'merc', label: 'Mercury orbit', sub: '0.39 AU (skims!)', diamKm: 2 * 0.387 * KM_AU, color: 0xd0c8bc, phase: 0.8 },
      { type: 'ring', id: 'venus', label: 'Venus orbit', sub: '0.72 AU', diamKm: 2 * 0.723 * KM_AU, color: 0xf4d294, phase: 2.6 },
      { type: 'ring', id: 'earth', label: 'Earth orbit', sub: '1.00 AU', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: -0.9 }
    ],
    flyKey: 'GIANT_POS_rigel',
    world: { domain: 'mw', x: 0.5436, y: -0.0061, z: -0.0076, minD: 0.02, maxD: 0.55, viewD: 0.048 }
  },
  {
    id: 'antares', rank: '05', name: 'Antares A', short: 'Antares', tier: 'star',
    tierLabel: 'RED SUPERGIANT · M1.5Iab', status: 'CONFIRMED', tone: 'ok',
    diamKm: KM_SUN * 680, diamLabel: '~947M km', distLabel: '~550 ly', locLabel: 'Milky Way · Scorpius',
    heroR: 1.90, layout: 'orbit',
    ruler: { span: '~6.3 AU', mid: '3.2 AU', note: '947M km across (~680 R☉)' },
    ratio: { ref: 'The Sun', ratioText: '680x wider', refPct: 0.4, color: '#ffe49e', magnified: true },
    credit: 'Illustrative supergiant · VLTI imaged giant convection cells',
    stats: [{ k: 'Radius', v: '~680 R☉' }, { k: 'Width', v: '~6.3 AU' }, { k: 'Temp', v: '~3,660 K' }],
    tagline: 'The crimson heart of Scorpius - wide enough to swallow all four rocky planets.',
    note: 'Spanning ~3.16 AU in radius, Antares A\'s outer envelope is thinner than a laboratory vacuum. VLTI interferometry directly resolved giant boiling convection cells across its disc.',
    highlight: 'Dashed rings are swallowed INSIDE Antares: Earth (1.0 AU) and Mars (1.52 AU). Jupiter orbits outside.',
    visual: { kind: 'star', archetype: 'red-supergiant', bpRp: 2.35, absG: -5.28, seed: 3660, shell: 'softdust' },
    refs: [
      { type: 'ring', id: 'earth', label: 'Earth orbit', sub: '1.0 AU (inside)', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: 2.1 },
      { type: 'ring', id: 'mars', label: 'Mars orbit', sub: '1.52 AU (inside)', diamKm: 2 * 1.524 * KM_AU, color: 0xe8825e, phase: -0.5 },
      { type: 'ring', id: 'jup', label: 'Jupiter orbit', sub: '5.20 AU', diamKm: 2 * 5.204 * KM_AU, color: 0xeec088, phase: 0.7 }
    ],
    flyKey: 'GIANT_POS_antares',
    world: { domain: 'mw', x: 0.5195, y: 0.0042, z: -0.0015, minD: 0.02, maxD: 0.50, viewD: 0.045 }
  },
  {
    id: 'betelgeuse', rank: '06', name: 'Betelgeuse', short: 'Betelgeuse', tier: 'star',
    tierLabel: 'RED SUPERGIANT · M1-2Ia', status: 'REVISED', tone: 'gold',
    diamKm: KM_SUN * 764, diamLabel: '~1.06B km', distLabel: '~548 ly', locLabel: 'Milky Way · Orion',
    heroR: 1.95, layout: 'orbit',
    ruler: { span: '~7.1 AU', mid: '3.6 AU', note: '1.06B km across (~764 R☉)' },
    ratio: { ref: 'The Sun', ratioText: '764x wider', refPct: 0.4, color: '#ffe49e', magnified: true },
    credit: 'Illustrative supergiant + asymmetric Great Dimming dust veil',
    stats: [{ k: 'Radius', v: '~764 R☉' }, { k: 'Width', v: '~7.1 AU' }, { k: 'Mass', v: '~16.5-19 M☉' }],
    tagline: 'Orion\'s pulsing red shoulder - famous for its 2019-2020 Great Dimming dust ejection.',
    note: 'A 2020 seismic revision (Joyce et al.) pinned Betelgeuse near ~764 solar radii (~3.56 AU, pulsing ~700-1,000 R☉) - still reaching across Mars and the Asteroid Belt toward Jupiter.',
    highlight: 'Dashed rings sit INSIDE: Earth, Mars, and Asteroid Belt (2.7 AU). Note the asymmetric dust plume.',
    visual: { kind: 'star', archetype: 'red-supergiant', bpRp: 2.45, absG: -5.85, seed: 3500, shell: 'betel' },
    refs: [
      { type: 'ring', id: 'earth', label: 'Earth orbit', sub: '1.0 AU (inside)', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: 2.3 },
      { type: 'ring', id: 'belt', label: 'Asteroid Belt', sub: '2.7 AU (inside)', diamKm: 2 * 2.7 * KM_AU, color: 0xb2bccb, phase: -0.7 },
      { type: 'ring', id: 'jup', label: 'Jupiter orbit', sub: '5.20 AU', diamKm: 2 * 5.204 * KM_AU, color: 0xeec088, phase: 0.6 }
    ],
    flyKey: 'GIANT_POS_betelgeuse',
    world: { domain: 'mw', x: 0.5402, y: -0.0004, z: -0.0037, minD: 0.02, maxD: 0.50, viewD: 0.045 }
  },
  {
    id: 'vycma', rank: '07', name: 'VY Canis Majoris', short: 'VY CMa', tier: 'star',
    tierLabel: 'RED HYPERGIANT · M3-M4.5', status: 'CONFIRMED', tone: 'ok',
    diamKm: KM_SUN * 1420, diamLabel: '~1.98B km', distLabel: '~3,900 ly', locLabel: 'Milky Way · Canis Major',
    heroR: 2.00, layout: 'orbit',
    ruler: { span: '~13.2 AU', mid: '6.6 AU', note: '1.98B km across (~1,420 R☉)' },
    ratio: { ref: 'The Sun', ratioText: '1,420x wider', refPct: 0.4, color: '#ffe49e', magnified: true },
    credit: 'Illustrative hypergiant + HST-inspired expelled dust arcs',
    stats: [{ k: 'Radius', v: '~1,420 R☉' }, { k: 'Width', v: '~13.2 AU' }, { k: 'Volume', v: '~2.9B Suns' }],
    tagline: 'An extreme hypergiant wrapped in massive arcs of expelled silicate dust.',
    note: 'At ~6.61 AU in radius, VY Canis Majoris completely swallows Jupiter\'s orbit (5.2 AU). Light takes nearly two hours to cross its diameter, and over five hours to loop its equator.',
    highlight: 'Dashed Jupiter orbit (5.2 AU) lies buried INSIDE. Saturn (9.54 AU) is the closest surviving planet.',
    visual: { kind: 'star', archetype: 'red-supergiant', bpRp: 2.85, absG: -9.40, seed: 3490, shell: 'vycma' },
    refs: [
      { type: 'ring', id: 'earth', label: 'Earth orbit', sub: '1.0 AU (inside)', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: 2.0 },
      { type: 'ring', id: 'jup', label: 'Jupiter orbit', sub: '5.2 AU (inside)', diamKm: 2 * 5.204 * KM_AU, color: 0xeec088, phase: 2.55 },
      { type: 'ring', id: 'sat', label: 'Saturn orbit', sub: '9.54 AU', diamKm: 2 * 9.537 * KM_AU, color: 0xf8dc8e, phase: 0.7 }
    ],
    flyKey: 'GIANT_POS_vycma',
    world: { domain: 'mw', x: 0.5696, y: -0.0056, z: -0.0668, minD: 0.04, maxD: 1.4, viewD: 0.14 }
  },
  {
    id: 'stephenson2_18', rank: '08', name: 'Stephenson 2-18', short: 'Step. 2-18', tier: 'star',
    tierLabel: 'AMONG THE LARGEST KNOWN · M6', status: 'REVISED', tone: 'gold',
    diamKm: KM_SUN * 2150, diamLabel: '~2.99B km', distLabel: '~19,500 ly', locLabel: 'Milky Way · Scutum',
    heroR: 2.05, layout: 'orbit',
    ruler: { span: '~20.0 AU', mid: '10.0 AU', note: '2.99B km across (~2,150 R☉)' },
    ratio: { ref: 'The Sun', ratioText: '2,150x wider', refPct: 0.4, color: '#ffe49e', magnified: true },
    credit: 'Illustrative supergiant · 1:1 Solar System orbits',
    stats: [{ k: 'Radius', v: '~2,150 R☉' }, { k: 'Width', v: '~20.0 AU' }, { k: 'Volume', v: '~10B Suns' }],
    tagline: 'Dropped into our Solar System, its boiling surface would engulf Saturn.',
    note: 'Catalogued as Stephenson 2 DFK 1, this red supergiant reaches ~10.0 AU in radius (assuming membership in cluster Stephenson 2 at ~19,500 ly). Roughly ten billion Suns fit inside.',
    highlight: 'Caveat: the ~2,150 R☉ radius rests on an uncertain distance; if the star is closer it is smaller. Saturn (9.54 AU) touches its edge.',
    visual: { kind: 'star', archetype: 'red-supergiant', bpRp: 3.15, absG: -10.50, seed: 3200, shell: 'softdust' },
    refs: [
      { type: 'ring', id: 'earth', label: 'Earth', sub: '1.0 AU (inside)', diamKm: 2 * 1.0 * KM_AU, color: 0x58b4ff, phase: 2.4 },
      { type: 'ring', id: 'jup', label: 'Jupiter', sub: '5.2 AU (inside)', diamKm: 2 * 5.204 * KM_AU, color: 0xeec088, phase: -1.1 },
      { type: 'ring', id: 'sat', label: 'Saturn', sub: '9.54 AU (edge!)', diamKm: 2 * 9.537 * KM_AU, color: 0xf8dc8e, phase: 1.2 },
      { type: 'ring', id: 'ura', label: 'Uranus', sub: '19.2 AU', diamKm: 2 * 19.19 * KM_AU, color: 0x7fd8e4, phase: -0.3 }
    ],
    flyKey: 'GIANT_POS_stephenson2_18',
    world: { domain: 'mw', x: 0.1799, y: 0.0013, z: 0.1719, minD: 0.08, maxD: 3.4, viewD: 0.28 }
  },
  {
    id: 'sgra', rank: '09', name: 'Sagittarius A*', short: 'Sgr A*', tier: 'bh',
    tierLabel: 'SUPERMASSIVE BLACK HOLE', status: 'CONFIRMED', tone: 'ok',
    diamKm: 2 * RS_PER_MSUN_KM * 4.3e6, diamLabel: '~25.4M km', distLabel: '26,670 ly', locLabel: 'Milky Way Center',
    heroR: 0.72, layout: 'orbit',
    ruler: { span: '~0.17 AU (2r_s)', mid: '0.085 AU', note: 'Event horizon (shadow is 2.6x wider)' },
    ratio: { ref: 'The Sun', ratioText: '18.2x wider', refPct: 5.5, color: '#ffe49e' },
    credit: 'Live Schwarzschild geodesic lensing (r_s = dashed ring)',
    stats: [{ k: 'Horizon 2r_s', v: '~0.17 AU' }, { k: 'Mass', v: '4.3M M☉' }, { k: 'vs Sun', v: '18.2x wide' }],
    tagline: 'Our Milky Way\'s central black hole - four million Suns inside Mercury\'s orbit.',
    note: 'Imaged by the Event Horizon Telescope in 2022, Sagittarius A* has an event horizon ~25.4M km wide (r_s ~ 0.085 AU). Light bending makes its dark shadow look 2.6x wider on screen.',
    highlight: 'Dashed amber ring = true event horizon (2r_s). Mercury\'s orbit (0.39 AU) loops cleanly outside.',
    visual: { kind: 'bh', discGain: 0.62, rsWorld: 0.68, jet: 0.0, tiltX: -0.06, tiltZ: 0.14, colLow: [0.58,0.14,0.03], colMid: [1.30,0.62,0.18], colHi: [1.75,1.42,1.02], ringCol: [1.55,1.08,0.58] },
    refs: [
      { type: 'ring', id: 'merc', label: 'Mercury orbit', sub: '0.39 AU', diamKm: 2 * 0.387 * KM_AU, color: 0xd0c8bc, phase: 0.5 },
      { type: 'ring', id: 'venus', label: 'Venus orbit', sub: '0.72 AU', diamKm: 2 * 0.723 * KM_AU, color: 0xf4d294, phase: -1.8 }
    ],
    flyKey: 'SGR_A',
    world: { domain: 'alias', aliasId: 'SGR_A' }
  },
  {
    id: 'm87', rank: '10', name: 'M87* (Powehi)', short: 'M87*', tier: 'bh',
    tierLabel: 'SUPERMASSIVE BLACK HOLE', status: 'CONFIRMED', tone: 'ok',
    diamKm: 2 * RS_PER_MSUN_KM * 6.5e9, diamLabel: '~38.4B km', distLabel: '~53.5 Mly', locLabel: 'Virgo Cluster · M87',
    heroR: 0.96, layout: 'orbit',
    ruler: { span: '~256 AU (2r_s)', mid: '128 AU', note: 'Event horizon (shadow is 2.6x wider)' },
    ratio: { ref: 'Neptune orbit', ratioText: '4.3x wider', refPct: 23.4, color: '#5c96ff' },
    credit: 'Live geodesic lensing + twin relativistic plasma jets',
    stats: [{ k: 'Horizon 2r_s', v: '~256 AU' }, { k: 'Mass', v: '6.5B M☉' }, { k: 'vs Neptune', v: '4.3x orbit' }],
    tagline: 'Virgo Cluster\'s monster black hole - launching a 5,000-light-year plasma jet.',
    note: 'First black hole shadow ever imaged (EHT, 2019). Its event horizon spans ~256 AU (r_s ~ 128 AU); its gravitationally lensed shadow spans ~665 AU across.',
    highlight: 'Neptune\'s entire 60 AU orbit fits 4.3x across the dashed horizon. Voyager 1 (~173 AU) sits just outside r_s.',
    visual: { kind: 'bh', rsWorld: 0.96, jet: 1.0, tiltX: -0.04, tiltZ: 0.16, colLow: [0.68,0.12,0.02], colMid: [1.38,0.50,0.12], colHi: [1.75,1.30,0.82], ringCol: [1.55,0.92,0.42], jetCol: 0x80c8ff },
    refs: [
      { type: 'ring', id: 'nep', label: 'Neptune orbit', sub: '30 AU (inside!)', diamKm: 2 * 30.07 * KM_AU, color: 0x5c96ff, phase: 2.1 },
      { type: 'ring', id: 'voy', label: 'Voyager 1', sub: '~173 AU (outside r_s)', diamKm: 2 * 173 * KM_AU, color: 0x7ef0c2, phase: 0.6 },
      { type: 'ring', id: 'ld', label: '2 light-days', sub: '~346 AU', diamKm: 2 * 346 * KM_AU, color: 0xf4d294, phase: -1.3 }
    ],
    flyKey: 'CL_VIRGO',
    world: { domain: 'cosmic', x: -3.8, y: 57.2, z: -15.4, minD: 26, maxD: 210, viewD: 42 }
  },
  {
    id: 'ton618', rank: '11', name: 'TON 618', short: 'TON 618', tier: 'bh',
    tierLabel: 'ULTRAMASSIVE QUASAR', status: 'REVISED', tone: 'gold',
    diamKm: 2 * RS_PER_MSUN_KM * 4.07e10, diamLabel: '~240B km', distLabel: '~18.2 Gly*', locLabel: 'Canes Venatici · z=2.22',
    heroR: 0.98, layout: 'orbit',
    ruler: { span: '~1,607 AU (2r_s)', mid: '803 AU', note: 'Event horizon (~40.7B M☉)' },
    ratio: { ref: 'Neptune orbit', ratioText: '26.7x wider', refPct: 3.7, color: '#5c96ff' },
    credit: 'Live geodesic lensing · hyperluminous quasar disc',
    stats: [{ k: 'Horizon 2r_s', v: '~1,607 AU' }, { k: 'Mass', v: '~40.7B M☉' }, { k: 'Luminosity', v: '~140T Suns' }],
    tagline: 'A hyperluminous quasar outshining an entire galaxy cluster with 140 trillion Suns.',
    note: 'Using the revised ~40.7B solar-mass estimate (Ge et al. 2019; earlier cited up to 66B M☉ = ~2,600 AU), TON 618\'s horizon spans ~1,607 AU. (*Comoving; lookback ~10.8 Gyr.)',
    highlight: 'Voyager 1 (~173 AU, green ring) lies deep inside the dashed event horizon.',
    visual: { kind: 'bh', discGain: 1.15, rsWorld: 0.98, jet: 0.35, tiltX: -0.08, tiltZ: -0.14, colLow: [0.62,0.56,0.58], colMid: [0.98,1.00,1.08], colHi: [1.34,1.44,1.70], ringCol: [1.12,1.20,1.42], jetCol: 0xc4d2ea },
    refs: [
      { type: 'ring', id: 'voy', label: 'Voyager 1', sub: '~173 AU (deep inside)', diamKm: 2 * 173 * KM_AU, color: 0x7ef0c2, phase: 2.0 },
      { type: 'ring', id: 'lw', label: '1 light-week', sub: '~1,210 AU', diamKm: 2 * 1210 * KM_AU, color: 0xf4d294, phase: 0.5 },
      { type: 'ring', id: 'lm', label: '2 light-weeks', sub: '~2,420 AU', diamKm: 2 * 2420 * KM_AU, color: 0x8cc8ff, phase: -1.4 }
    ],
    flyKey: 'GIANT_POS_ton618',
    world: { domain: 'cosmic', x: 56.0, y: 487.3, z: 9.2, minD: 210, maxD: 920, viewD: 68 }
  },
  {
    id: 'phoenixa', rank: '12', name: 'Phoenix A*', short: 'Phoenix A*', tier: 'bh',
    tierLabel: 'CANDIDATE ULTRAMASSIVE BH', status: 'REVISED', tone: 'gold',
    diamKm: 2 * RS_PER_MSUN_KM * 1.0e11, diamLabel: '~591B km', distLabel: '~7.8 Gly*', locLabel: 'Phoenix Cluster · z=0.60',
    heroR: 1.00, layout: 'orbit',
    ruler: { span: '~3,950 AU (2r_s)', mid: '1,975 AU', note: 'Indirect ~100B M☉ model' },
    ratio: { ref: 'TON 618', ratioText: '2.46x wider', refPct: 40.7, color: '#9cc8ff' },
    credit: 'Live geodesic lensing · indirect mass estimate (not direct)',
    stats: [{ k: 'Horizon 2r_s', v: '~3,950 AU' }, { k: 'Est. mass', v: '~100B M☉*' }, { k: 'vs Neptune', v: '~66x orbit' }],
    tagline: 'Inferred titan at the heart of the Phoenix Cluster - rivaling a whole galaxy in mass.',
    note: 'Modeled indirectly near ~100 billion solar masses (Brockamp et al. 2016) from X-ray cavities and star formation in the central Phoenix galaxy. (*Comoving; lookback ~5.8 Gyr.)',
    highlight: 'Caveat: mass is indirectly inferred (~100B M☉), not directly measured via kinematics. TON 618 (blue) fits inside!',
    visual: { kind: 'bh', obscure: 0.45, rsWorld: 1.00, jet: 0.60, tiltX: -0.02, tiltZ: 0.12, colLow: [0.72,0.36,0.14], colMid: [1.36,1.00,0.70], colHi: [1.62,1.54,1.46], ringCol: [1.32,1.08,0.82], jetCol: 0xc8d2e2 },
    refs: [
      { type: 'ring', id: 'ton', label: 'TON 618 horizon', sub: '~803 AU (inside!)', diamKm: 2 * RS_PER_MSUN_KM * 4.07e10, color: 0x9cc8ff, phase: 2.2 },
      { type: 'ring', id: 'lmo', label: '1 light-month', sub: '~5,190 AU', diamKm: 2 * 5190 * KM_AU, color: 0xf4d294, phase: 0.4 }
    ],
    flyKey: 'GIANT_POS_phoenixa',
    world: { domain: 'cosmic', x: -141.5, y: -400.4, z: -52.6, minD: 190, maxD: 820, viewD: 64 }
  },
  {
    id: 'tarantula', rank: '13', name: 'Tarantula Nebula', short: 'Tarantula', tier: 'nebula',
    tierLabel: 'STARBURST REGION · 30 DOR', status: 'CONFIRMED', tone: 'ok',
    diamKm: 340 * KM_LY, diamLabel: '~340 ly core (~1,000 ly full)', distLabel: '~160 kly', locLabel: 'Large Magellanic Cloud',
    heroR: 3.10, layout: 'side',
    ruler: { span: '~340 ly (JWST)', mid: '170 ly', note: 'Full ionized complex spans ~1,000 ly' },
    ratio: { ref: 'Orion Nebula', ratioText: '14.2x wider', refPct: 7.1, color: '#ff9ec2' },
    credit: 'Image: ESA/Webb, NASA, CSA, STScI (weic2212a, CC BY 4.0)',
    stats: [{ k: 'Full span', v: '~1,000 ly' }, { k: 'JWST frame', v: '~340 ly' }, { k: 'vs Orion', v: '~40x full' }],
    tagline: 'The brightest star-forming nursery in the entire Local Group.',
    note: 'Sitting inside the Large Magellanic Cloud, its central R136 cluster packs monster stars over 150-200 solar masses. If moved to Orion\'s distance, it would cast visible shadows on Earth.',
    highlight: 'Real JWST NIRCam mosaic (~340 ly across) scaled 1:1 beside the real Spitzer Orion Nebula (~24 ly)!',
    visual: { kind: 'jwst_nebula', tex: 'assets/giants/tarantula.webp', aspect: 4 / 3 },
    refs: [
      { type: 'orion', id: 'orion', label: 'Orion Nebula', sub: '~24 ly · 14x smaller', diamKm: 24 * KM_LY, color: 0xff9ec2 },
      { type: 'pin', id: 'prox', label: 'Sun to Proxima', sub: '4.24 ly', diamKm: 4.24 * KM_LY, color: 0xffe49e }
    ],
    flyKey: 'GIANT_POS_tarantula',
    world: { domain: 'lmc', x: 0.0825, y: -1.6792, z: -2.6862, minD: 1.0, maxD: 14.0, viewD: 1.35 }
  },
  {
    id: 'condor', rank: '14', name: 'Condor Galaxy', short: 'Condor Gal.', tier: 'galaxy',
    tierLabel: 'LARGEST SPIRAL · NGC 6872', status: 'CONFIRMED', tone: 'ok',
    diamKm: 522 * KM_KLY, diamLabel: '~522 kly', distLabel: '~212 Mly', locLabel: 'Pavo · Interacting Pair',
    heroR: 3.45, layout: 'side',
    ruler: { span: '~522 kly', mid: '261 kly', note: 'Tip-to-tip tidal spiral span' },
    ratio: { ref: 'Milky Way', ratioText: '5.2x wider', refPct: 19.2, color: '#9ec4ff' },
    credit: 'Image: NASA GSFC / ESO / JPL-Caltech / DSS (PIA16613)',
    stats: [{ k: 'Tip-to-tip', v: '~522 kly' }, { k: 'vs Milky Way', v: '~5.2x wide' }, { k: 'Companion', v: 'IC 4970' }],
    tagline: 'One of the largest known spirals - stretched five Milky Ways wide by a flyby.',
    note: 'In Pavo, NGC 6872 had its sweeping blue tidal arms pulled to 522,000 light-years roughly 130 million years ago during a grazing encounter with lenticular galaxy IC 4970 (seen above core).',
    highlight: 'Real NASA/ESO multi-wavelength image beside our entire Milky Way (~100 kly) at exact 1:1 scale.',
    visual: { kind: 'condor_img', tex: 'assets/giants/condor.webp', aspect: 16 / 9 },
    refs: [
      { type: 'mw', id: 'mw', label: 'Milky Way', sub: '100 kly · 5.2x smaller', diamKm: 100 * KM_KLY, color: 0xffe4b8 },
      { type: 'mw', id: 'm31', label: 'Andromeda (M31)', sub: '~152 kly · 3.4x smaller', diamKm: 152 * KM_KLY, color: 0x9ec4ff }
    ],
    flyKey: 'GIANT_POS_condor',
    world: { domain: 'cosmic', x: -144.5, y: -56.8, z: -43.4, minD: 55, maxD: 320, viewD: 48 }
  },
  {
    id: 'ic1101', rank: '15', name: 'IC 1101', short: 'IC 1101', tier: 'galaxy',
    tierLabel: 'GIANT cD ELLIPTICAL · A2029', status: 'REVISED', tone: 'gold',
    diamKm: 4.0 * KM_MLY, diamLabel: '~4 Mly halo', distLabel: '~1.05 Gly', locLabel: 'Abell 2029 · Serpens',
    heroR: 3.10, layout: 'side',
    ruler: { span: '~4.0 Mly', mid: '2.0 Mly', note: 'Diffuse halo (bright core ~550 kly)' },
    ratio: { ref: 'Milky Way', ratioText: '~40x halo', refPct: 2.5, color: '#ffe4b8' },
    credit: 'Sersic n=4 golden cD elliptical + 3,800 globular clusters',
    stats: [{ k: 'Halo span', v: '~4 Mly*' }, { k: 'Bright core', v: '~550 kly' }, { k: 'Stars', v: '~100 trillion' }],
    tagline: 'A supergiant golden elliptical holding roughly 100 trillion aging stars.',
    note: 'Forged by repeated galaxy mergers at the core of cluster Abell 2029, IC 1101\'s diffuse halo extends ~4 Mly (its bright stellar body is ~550 kly, where galaxy blends into cluster light).',
    highlight: 'Dashed ring = bright core (~550 kly). Milky Way (100 kly) & Andromeda (~152 kly) shown at exact 1:1 scale.',
    visual: { kind: 'ic1101' },
    refs: [
      { type: 'ring', id: 'core', label: 'Bright core', sub: '~550 kly', diamKm: 550 * KM_KLY, color: 0xf4d294, phase: 0.7 },
      { type: 'mw', id: 'm31', label: 'Andromeda', sub: '~152 kly', diamKm: 152 * KM_KLY, color: 0x9ec4ff },
      { type: 'mw', id: 'mw', label: 'Milky Way', sub: '100 kly · 40x smaller', diamKm: 100 * KM_KLY, color: 0xffe4b8 }
    ],
    flyKey: 'GIANT_POS_ic1101',
    world: { domain: 'cosmic', x: -176.3, y: 215.6, z: 20.0, minD: 110, maxD: 560, viewD: 58 }
  },
  {
    id: 'alcyoneus', rank: '16', name: 'Alcyoneus', short: 'Alcyoneus', tier: 'jet',
    tierLabel: 'GIANT RADIO GALAXY', status: 'CONFIRMED', tone: 'ok',
    diamKm: 16.3 * KM_MLY, diamLabel: '~16.3 Mly', distLabel: '~3.5 Gly*', locLabel: 'Lynx · Cosmic Void',
    heroR: 3.70, layout: 'orbit',
    ruler: { span: '~16.3 Mly', mid: '8.15 Mly', note: '5.0 Mpc projected synchrotron span' },
    ratio: { ref: 'Local Group', ratioText: '1.63x wider', refPct: 61.3, color: '#7ec8ff' },
    credit: 'Radio false color (illustrative LOFAR synchrotron plumes)',
    stats: [{ k: 'Lobe span', v: '~16.3 Mly' }, { k: 'vs Local Grp', v: '1.6x wider' }, { k: 'Survey', v: 'LOFAR · 2022' }],
    tagline: 'Twin radio-emitting plasma plumes stretching 163 Milky Ways across a void.',
    note: 'Mapped with LOFAR in 2022 (Oei et al., ~5 Mpc proper span), Alcyoneus\'s towering synchrotron plumes were launched by an ordinary ~400M M☉ black hole expanding inside a low-density void.',
    highlight: 'Our entire 10 Mly Local Group ring (containing both Milky Way & Andromeda dots) fits inside!',
    visual: { kind: 'radio', seed: 16.3, cDeep: [0.08,0.14,0.48], cMid: [0.16,0.58,0.92], cHi: [0.68,0.46,0.98], cHot: [0.95,0.96,1.0] },
    refs: [
      { type: 'lg', id: 'lg', label: 'Local Group', sub: '10 Mly (MW + M31 inside)', diamKm: 10 * KM_MLY, color: 0x7ec8ff }
    ],
    flyKey: 'GIANT_POS_alcyoneus',
    world: { domain: 'cosmic', x: 298.1, y: 204.0, z: 73.4, minD: 165, maxD: 740, viewD: 62 }
  },
  {
    id: 'porphyrion', rank: '17', name: 'Porphyrion', short: 'Porphyrion', tier: 'jet',
    tierLabel: 'LARGEST BLACK-HOLE JETS', status: 'CONFIRMED', tone: 'ok',
    diamKm: 23.0 * KM_MLY, diamLabel: '~23 Mly', distLabel: '~9.8 Gly*', locLabel: 'Draco · z=0.90',
    heroR: 3.90, layout: 'orbit',
    ruler: { span: '~23.0 Mly', mid: '11.5 Mly', note: '7.0 Mpc end-to-end jet span' },
    ratio: { ref: 'Local Group', ratioText: '2.30x wider', refPct: 43.5, color: '#7ec8ff' },
    credit: 'Radio false color (illustrative LOFAR synchrotron plumes)',
    stats: [{ k: 'Jet span', v: '~23 Mly (7 Mpc)' }, { k: 'vs Local Grp', v: '2.3x wider' }, { k: 'Survey', v: 'LOFAR · 2024' }],
    tagline: 'The largest black-hole jet system ever mapped - 23 million light-years end to end.',
    note: 'Reported in Nature (Sept 2024, Oei et al., LOFAR), Porphyrion\'s twin jets stayed collimated for roughly a billion years when the universe was 6.3 Gyr old. (*Comoving; lookback ~7.4 Gyr.)',
    highlight: '230 Milky Ways fit tip to tip across Porphyrion - 2.3x wider than our entire Local Group!',
    visual: { kind: 'radio', seed: 23.0, cDeep: [0.22,0.06,0.44], cMid: [0.68,0.18,0.68], cHi: [0.96,0.46,0.72], cHot: [0.78,0.96,1.0] },
    refs: [
      { type: 'lg', id: 'lg', label: 'Local Group', sub: '10 Mly (MW + M31 inside)', diamKm: 10 * KM_MLY, color: 0x7ec8ff }
    ],
    flyKey: 'GIANT_POS_porphyrion',
    world: { domain: 'cosmic', x: 26.8, y: 327.6, z: 299.7, minD: 200, maxD: 860, viewD: 66 }
  },
  {
    id: 'quipu', rank: '18', name: 'Quipu', short: 'Quipu', tier: 'web',
    tierLabel: 'LARGEST KNOWN SUPERSTRUCTURE', status: 'CONFIRMED', tone: 'ok',
    diamKm: 1.30 * KM_GLY, diamLabel: '~1.3 Gly', distLabel: '~425-815 Mly', locLabel: 'Southern Sky · Vela-Shapley',
    heroR: 3.45, layout: 'orbit',
    ruler: { span: '~1.30 Gly', mid: '650 Mly', note: '68 X-ray clusters · ~2x10^17 M☉' },
    ratio: { ref: 'Laniakea', ratioText: '2.50x wider', refPct: 40.0, color: '#7ec8ff' },
    credit: 'Illustrative 3D filament spline (Bohringer et al. 2025, CLASSIX)',
    stats: [{ k: 'Length', v: '~1.3 Gly' }, { k: 'Clusters', v: '68 X-ray' }, { k: 'vs Laniakea', v: '2.5x wide' }],
    tagline: 'A colossal knotted superstructure named after Incan recording cords.',
    note: 'Reported in 2025 from the CLASSIX X-ray survey (Bohringer et al.), Quipu totals ~200 quadrillion solar masses; it is the largest of five superstructures that together hold ~45% of nearby galaxy clusters in ~13% of the surveyed volume.',
    highlight: 'Dashed blue ring = our entire Laniakea supercluster basin (520 Mly) overlaid at exact 1:1 scale.',
    visual: { kind: 'web', wtype: 'quipu' },
    refs: [
      { type: 'ring', id: 'lan', label: 'Laniakea Basin', sub: '520 Mly · 2.5x smaller', diamKm: 520 * KM_MLY, color: 0x7ec8ff, phase: -0.7 }
    ],
    flyKey: 'GIANT_POS_quipu',
    world: { domain: 'cosmic', x: -32.7, y: 92.1, z: -219.8, minD: 95, maxD: 480, viewD: 74 }
  },
  {
    id: 'sloan', rank: '19', name: 'Sloan Great Wall', short: 'Sloan Wall', tier: 'web',
    tierLabel: 'GIANT GALAXY FILAMENT', status: 'CONFIRMED', tone: 'ok',
    diamKm: 1.38 * KM_GLY, diamLabel: '~1.38 Gly', distLabel: '~1.0 Gly', locLabel: 'Virgo · SDSS (SCl 126)',
    heroR: 3.55, layout: 'orbit',
    ruler: { span: '~1.38 Gly', mid: '690 Mly', note: 'Mapped in SDSS · ~1.5% of universe' },
    ratio: { ref: 'Laniakea', ratioText: '2.65x wider', refPct: 37.7, color: '#7ec8ff' },
    credit: 'Illustrative 3D arc filament (see real SDSS points in 3D space)',
    stats: [{ k: 'Length', v: '~1.38 Gly' }, { k: 'vs Laniakea', v: '2.65x wide' }, { k: 'vs Universe', v: '~1.5% span' }],
    tagline: 'A sweeping ribbon of galaxies stretching 1.38 billion light-years across SDSS.',
    note: 'Mapped in 2003 from the Sloan Digital Sky Survey, the Sloan Great Wall chains rich superclusters led by SCl 126. Click below to inspect the real SDSS DR18 & 2MRS galaxy points.',
    highlight: 'Blue ring = our Laniakea basin (520 Mly) at exact 1:1 scale.',
    visual: { kind: 'web', wtype: 'sloan' },
    refs: [
      { type: 'ring', id: 'lan', label: 'Laniakea Basin', sub: '520 Mly · 2.65x smaller', diamKm: 520 * KM_MLY, color: 0x7ec8ff, phase: -0.7 }
    ],
    flyKey: 'CL_SLOAN',
    world: { domain: 'alias', aliasId: 'CL_SLOAN' }
  },
  {
    id: 'hercrb', rank: '20', name: 'Hercules-CrB Wall', short: 'Herc-CrB?', tier: 'web',
    tierLabel: 'DEBATED GRB OVERDENSITY', status: 'DEBATED', tone: 'warn',
    diamKm: 10.0 * KM_GLY, diamLabel: '~10 Gly', distLabel: '~16-18 Gly*', locLabel: 'Hercules / CrB · z~1.6-2.1',
    heroR: 0.72, layout: 'orbit',
    ruler: { span: '~93 Gly shell', mid: '46.5 Gly', note: 'Herc-CrB (~10 Gly) = ~10.7% of sphere' },
    ratio: { ref: 'Obs. Universe', ratioText: '10.7% of span', refPct: 10.7, invert: true, color: '#e8c47a' },
    credit: 'Shell: ESA/Planck 2018 CMB rim · GRB patch illustrative & debated',
    stats: [{ k: 'Reported span', v: '~10 Gly' }, { k: 'vs Universe', v: '~10.7% span' }, { k: 'Status', v: 'Debated' }],
    tagline: 'A reported 10-billion-light-year cluster of gamma-ray bursts - still debated.',
    note: 'Proposed in 2013 (Horvath et al.) from a statistical overdensity of GRBs near z = 1.6-2.1. Follow-up studies argue it may reflect sampling bias rather than one bound structure.',
    highlight: 'Shown at exact 1:1 scale INSIDE the full 93 Gly Observable Universe sphere (with tiny 1.38 Gly Sloan Wall).',
    visual: { kind: 'web', wtype: 'hercrb' },
    refs: [
      { type: 'obs', id: 'obs', label: 'Observable Universe', sub: '93 Gly diameter', diamKm: 93.0 * KM_GLY, color: 0xe8c47a },
      { type: 'ring', id: 'sloan', label: 'Sloan Great Wall', sub: '1.38 Gly', diamKm: 1.38 * KM_GLY, color: 0x7ec8ff, phase: -0.5 }
    ],
    flyKey: 'GIANT_POS_hercrb',
    world: { domain: 'cosmic', x: -238.6, y: 317.8, z: 289.7, minD: 210, maxD: 940, viewD: 85 }
  }
];

// All 16 unique non-Solar/non-aliased 3D beacons discoverable freely inside the Milky Way, LMC & Observable Universe!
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
  publicId: 'Top 20 Cosmic Giants',
  shortId: 'Giants 20',
  kind: 'scale-giants',
  isContext: true,
  isScaleGiants: true,
  stageType: 'scale-giants',
  statusBadge: '1:1 SCALE',
  stageLabel: '1:1 Scale Studio · 20 Cosmic Titans',
  shortName: '1:1 Scale Studio - Planets to the Observable Universe',
  headlineMetric: '20 titans',
  headlineUnit: '1:1 scale ratio',
  bp_rp: 1.0, abs_g: 0.0, ra_deg: null, dec_deg: null, gal_l: null, gal_b: null, distLy: 0, massLabel: 'Varies',
  x: 0.53, y: 0.002, z: 0,
  distLabel: '1:1 scale',
  summary: 'Compare 20 of the largest known objects in the universe side by side at exact 1:1 diameter ratio.',
  hypothesis: 'Every object is rendered at exact published diameter ratio. Revised and debated items are explicitly labeled.',
  caveat: 'Context showcase separate from the ESA Gaia DR4 dip-candidate catalogue. Distant sizes/distances use flat Lambda-CDM.'
};

// Fast smooth periodic 256x256 value-noise LUT (multi-octave upsampled from 16/32/64 lattices -> silky clouds, zero white-noise speckle!)
// Generator so the bake can run in short background slices (see bake-slice.js); yields every 16 rows.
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

function makeGlowTex(size = 128, power = 3.2) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const h = size * 0.5;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, `rgba(255,255,255,${power > 4 ? 0.55 : 0.72})`);
  g.addColorStop(0.48, 'rgba(255,255,255,0.16)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new T.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}

// High-craft 512px top-down ESA-Gaia Milky Way / Andromeda barred-spiral reference texture
// Generator so the bake can run in short background slices (see bake-slice.js); yields every 8 rows.
function* bakeGalaxyRef(isM31, size) {
  const d = new Uint8ClampedArray(size * size * 4);
  const half = size * 0.5;
  const rnd = random(isM31 ? 3131 : 1717);
  const grid = new Float32Array(128 * 128);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const vn = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = xi & 127, b = (xi + 1) & 127, c = (yi & 127) << 7, e = ((yi + 1) & 127) << 7;
    return (grid[c + a] * (1 - ux) + grid[c + b] * ux) * (1 - uy) + (grid[e + a] * (1 - ux) + grid[e + b] * ux) * uy;
  };
  const arms = isM31 ? 2 : 4;
  const twist = isM31 ? 5.2 : 4.2;
  const bc = Math.cos(0.47), bs = Math.sin(0.47);
  for (let y = 0; y < size; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const r = Math.hypot(dx, dy);
      if (r >= 0.99) continue;
      const ang = Math.atan2(dy, dx);
      const n1 = vn(dx * 8 + 11, dy * 8 + 7);
      const n2 = vn(dx * 19 - 5, dy * 19 + 23);
      const n3 = vn(dx * 42 + 17, dy * 42 - 13);
      const ph = ang * arms + Math.log(r + 0.05) * twist * (arms === 4 ? 0.55 : 0.72) + (n1 - 0.5) * 1.4;
      const arm = Math.pow(0.5 + 0.5 * Math.cos(ph), 2.1) * (0.55 + 0.45 * n2);
      const dust = Math.max(0, Math.sin(ph + 0.45)) * 0.52 * (0.4 + 0.6 * n3) * Math.exp(-Math.pow((r - 0.36) / 0.28, 2));
      const ax = dx * bc + dy * bs, ay = -dx * bs + dy * bc;
      const bar = isM31
        ? Math.exp(-(r * r) * 38)
        : Math.exp(-(ax * ax) / (0.24 * 0.24) - (ay * ay) / (0.095 * 0.095)) * 1.15;
      const disc = Math.exp(-r * 3.1) * (1 - clamp((r - 0.60) / 0.38, 0, 1));
      const glow = disc * (0.24 + 1.05 * arm) * (0.72 + 0.45 * n3);
      const tot = clamp(bar + glow, 0, 1.45) * (1 - dust * 0.65);
      const cm = clamp(bar / (bar + glow + 0.1), 0, 1);
      const ar = isM31 ? 152 : 170, ag = isM31 ? 184 : 186, ab = isM31 ? 242 : 232;
      const cr = 252, cg = 236, cb = 206;
      const o = (y * size + x) * 4;
      d[o] = clamp(Math.round((ar * (1 - cm) + cr * cm) * tot), 0, 255);
      d[o + 1] = clamp(Math.round((ag * (1 - cm) + cg * cm) * tot), 0, 255);
      d[o + 2] = clamp(Math.round((ab * (1 - cm) + cb * cm) * tot), 0, 255);
      d[o + 3] = clamp(Math.round((bar * 0.98 + glow * 0.92) * 255), 0, 255);
    }
    if ((y & 7) === 7) yield;
  }
  return d;
}

function makeGalaxyRefTex(isM31 = false, size = 512) {
  const d = takeBaked(`giants-galaxy:${isM31 ? 1 : 0}:${size}`, () => bakeGalaxyRef(isM31, size));
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.putImageData(new ImageData(d, size, size), 0, 0);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Dashed line circle geometry using LineSegments (clean, zero computeLineDistances needed)
function makeDashedCircleGeo(segs = 128) {
  const pts = [];
  for (let i = 0; i < segs; i += 2) {
    const a0 = (i / segs) * TAU;
    const a1 = ((i + 0.95) / segs) * TAU;
    pts.push(Math.cos(a0), 0, Math.sin(a0), Math.cos(a1), 0, Math.sin(a1));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  return g;
}

/** Bake the heavy procedural textures of this stage in short background slices before it is built. */
export async function prebakeScaleGiantsStage(lean) {
  const size = lean ? 256 : 512;
  await prebake('giants-noise:4242', () => bakeNoiseLut(4242));
  await prebake(`giants-galaxy:0:${size}`, () => bakeGalaxyRef(false, size));
  await prebake(`giants-galaxy:1:${size}`, () => bakeGalaxyRef(true, size));
}

export function buildScaleGiantsStage(lean, track) {
  const group = new T.Group();
  group.name = 'Stage: scale-giants (Top 20 1:1 Studio)';

  const noiseLut = track(buildNoiseLut(4242));
  const glowTex = track(makeGlowTex(128, 3.0));
  const sharpDotTex = track(makeGlowTex(64, 5.2));
  const mwTex = track(makeGalaxyRefTex(false, lean ? 256 : 512));
  const m31Tex = track(makeGalaxyRefTex(true, lean ? 256 : 512));
  const loader = new T.TextureLoader();
  const texCache = new Map();
  function lazyTex(url, onReady, opts = {}) {
    if (texCache.has(url)) {
      const cached = texCache.get(url);
      if (cached) onReady(cached);
      return;
    }
    texCache.set(url, null);
    loader.load(url, tex => {
      if (opts.wrapS) tex.wrapS = opts.wrapS;
      if (opts.srgb) tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      track(tex);
      texCache.set(url, tex);
      onReady(tex);
    });
  }

  let activeItem = SCALE_GIANTS_LIST[7]; // Stephenson 2-18 default
  let curDist = 11.2, targetDist = 11.2;
  let curAimX = 0, targetAimX = 0;
  let curAimY = -0.22, targetAimY = -0.22;
  const cam = { dist: 11.2, fov: 40, elev: 0.22, az: 0.14, shiftX: 0.23, shiftY: 0.0, driftAz: 0.005, driftEl: 0.003 };
  const heroRoot = new T.Group();
  group.add(heroRoot);

  // =========================================================================
  // 1. REAL 4K JUPITER & PUFFY ULTRA-HOT EXOPLANET (HAT-P-67 b) + REAL EARTH
  // =========================================================================
  const jupMat = track(new T.ShaderMaterial({
    name: 'Giants 4K Jupiter',
    uniforms: { uTime: { value: 0 }, uMap: { value: null }, uHasMap: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vL; varying vec2 vUv; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); vL=normalize(normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uMap; uniform float uHasMap;
      varying vec3 vN; varying vec3 vL; varying vec2 vUv;
      void main(){
        vec3 col;
        if (uHasMap > 0.5) {
          vec2 uv = vec2(fract(vUv.x + uTime * 0.011), vUv.y);
          col = pow(texture2D(uMap, uv).rgb, vec3(2.2)) * 1.15;
        } else {
          float b = 0.5 + 0.5 * sin(vL.y * 28.0);
          col = mix(vec3(0.56, 0.28, 0.15), vec3(0.90, 0.78, 0.60), b);
        }
        vec3 s = normalize(vec3(0.62, 0.24, 0.74));
        float ndl = dot(vN, s);
        float lit = smoothstep(-0.18, 0.28, ndl) * (0.12 + 0.96 * max(0.0, ndl));
        float fres = pow(1.0 - clamp(vN.z, 0.0, 1.0), 3.4);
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
    uniforms: { uTime: { value: 0 }, uDay: { value: null }, uClouds: { value: null }, uHasDay: { value: 0 }, uHasClouds: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec2 vUv; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uDay; uniform sampler2D uClouds; uniform float uHasDay; uniform float uHasClouds;
      varying vec3 vN; varying vec2 vUv;
      void main(){
        vec2 uv = vec2(fract(vUv.x + uTime * 0.016), vUv.y);
        vec3 col = uHasDay > 0.5 ? pow(texture2D(uDay, uv).rgb, vec3(2.2)) * 1.18 : vec3(0.10, 0.34, 0.72);
        if (uHasClouds > 0.5) {
          float cl = texture2D(uClouds, vec2(fract(uv.x + uTime * 0.004), uv.y)).r;
          col = mix(col, vec3(0.96, 0.98, 1.0), cl * 0.68);
        }
        vec3 s = normalize(vec3(0.62, 0.24, 0.74));
        float ndl = dot(vN, s);
        float lit = smoothstep(-0.14, 0.24, ndl) * (0.12 + 1.05 * max(0.0, ndl));
        float fres = pow(1.0 - clamp(vN.z, 0.0, 1.0), 2.8);
        vec3 outC = col * (lit + 0.08) + vec3(0.28, 0.66, 1.0) * fres * (0.45 + 0.55 * max(0.0, ndl));
        gl_FragColor = vec4(outC, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  // Ultra-hot puffy gas giant (HAT-P-67 b) with IQ noise-LUT domain-warped turbulent jets + escaping H-alpha halo & tail
  const hotJupGroup = new T.Group();
  const hotJupMat = track(new T.ShaderMaterial({
    name: 'Giants HAT-P-67 b',
    uniforms: { uTime: { value: 0 }, uNoise: { value: noiseLut } },
    vertexShader: `varying vec3 vN; varying vec3 vL; void main(){ vN=normalize(normalMatrix*normal); vL=normalize(normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; varying vec3 vN; varying vec3 vL;
      float n3(vec3 q){
        vec3 w = pow(abs(normalize(q + vec3(1e-5))), vec3(4.0));
        w /= (w.x + w.y + w.z);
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
        // Side-lit toward sunlit +X (opposite escape tail streaming toward -X)
        vec3 s = normalize(vec3(0.84, 0.22, 0.49));
        float ndl = dot(vN, s);
        float day = smoothstep(-0.22, 0.58, ndl);
        vec3 nightCol = mix(vec3(0.05, 0.04, 0.13), vec3(0.28, 0.09, 0.18), band * (0.45 + 0.55 * fine));
        float ember = smoothstep(0.60, 0.88, fine * (0.62 + 0.38 * band)) * (1.0 - abs(rp.y) * 0.85);
        nightCol += vec3(0.95, 0.28, 0.06) * ember * 0.62;
        vec3 dayCol = mix(vec3(0.38, 0.13, 0.09), vec3(0.96, 0.42, 0.16), band);
        dayCol = mix(dayCol, vec3(1.26, 0.78, 0.42), smoothstep(0.52, 0.90, fine * (0.55 + 0.45 * band)) * max(0.0, ndl));
        vec3 col = mix(nightCol, dayCol * (0.28 + 0.82 * max(0.0, ndl)), day);
        float fres = pow(1.0 - clamp(vN.z, 0.0, 1.0), 3.0);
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
    vertexShader: `varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vN; void main(){ float nz = clamp(-vN.z, 0.0, 1.0); float fadeOut = smoothstep(0.0, 0.62, nz); float f = pow(fadeOut, 2.2); gl_FragColor = vec4(mix(vec3(0.45,0.28,0.88), vec3(1.0,0.48,0.24), f) * f * 0.34, 1.0); }`
  })));
  hotJupHalo.scale.setScalar(1.30);
  const hotJupTailGeo = track(new T.CylinderGeometry(1.95, 0.96, 4.4, 32, 1, true));
  hotJupTailGeo.rotateZ(Math.PI / 2);
  hotJupTailGeo.translate(-2.45, 0, 0);
  const hotJupTail = new T.Mesh(hotJupTailGeo, track(new T.ShaderMaterial({
    name: 'Giants HAT-P-67 b escape tail', transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uNoise: { value: noiseLut } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN; void main(){ float edge = pow(clamp(-vN.z, 0.0, 1.0), 2.6); float along = smoothstep(0.04, 0.36, vUv.y) * pow(1.0 - vUv.y, 1.85); float w = 0.52 + 0.48 * texture2D(uNoise, vec2(vUv.y * 0.22 - uTime * 0.035, vUv.x * 0.45)).r; vec3 c = mix(vec3(0.95, 0.42, 0.26), vec3(0.46, 0.30, 0.88), vUv.y); gl_FragColor = vec4(c * edge * along * w * 0.46, 1.0); }`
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

  // Soft billowing dust/wind shell for Rigel, Antares, Betelgeuse (Great Dimming!), VY CMa (HST arcs!)
  const shellMat = track(new T.ShaderMaterial({
    name: 'Giants star ejecta shell', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uNoise: { value: noiseLut }, uCol: { value: new T.Color(0xc86428) }, uMode: { value: 0 }, uOp: { value: 0.35 } },
    vertexShader: `varying vec3 vN; varying vec3 vL; void main(){ vN=normalize(normalMatrix*normal); vL=normalize(normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; uniform vec3 uCol; uniform float uMode; uniform float uOp;
      varying vec3 vN; varying vec3 vL;
      float n3s(vec3 q){
        vec3 w = pow(abs(normalize(q + vec3(1e-5))), vec3(4.0));
        w /= (w.x + w.y + w.z);
        return texture2D(uNoise, q.yz * 0.26).r * w.x
             + texture2D(uNoise, q.xz * 0.26).g * w.y
             + texture2D(uNoise, q.xy * 0.26).b * w.z;
      }
      void main(){
        vec3 p = vL + vec3(uTime * 0.008, -uTime * 0.005, uTime * 0.006);
        float n1 = n3s(p * 1.45);
        float n2 = n3s(p * 3.1 + vec3(n1 * 0.85, -n1 * 0.65, 0.42));
        float wisp = smoothstep(0.32, 0.82, n1 * 0.58 + n2 * 0.42);
        float nz = clamp(abs(vN.z), 0.0, 1.0);
        // Very steep dome fade so outer shell dissolves completely invisibly with zero circular arc or polar pinch
        float rim = smoothstep(0.24, 0.96, nz) * pow(nz, 2.85) * 1.45;
        float asym = 1.0;
        if (abs(uMode - 1.0) < 0.2) asym = smoothstep(-0.22, 0.72, dot(vL, normalize(vec3(-0.65, -0.58, 0.45))));
        if (abs(uMode - 2.0) < 0.2) asym = 0.25 + 1.15 * smoothstep(0.28, 0.84, n3s(vL * 1.85 + vec3(0.45, -0.32, 0.22)));
        gl_FragColor = vec4(uCol * wisp * rim * asym * uOp, 1.0);
      }
    `
  }));
  const shellOuter = new T.Mesh(track(new T.SphereGeometry(1, 36, 24)), shellMat);
  const shellInner = new T.Mesh(track(new T.SphereGeometry(1, 36, 24)), shellMat);
  shellOuter.renderOrder = 4;
  shellInner.renderOrder = 3;
  heroRoot.add(shellInner, shellOuter);

  // =========================================================================
  // 3. REAL 60-FPS SCHWARZSCHILD RELATIVISTIC GEODESIC BLACK HOLE RAYMARCHER
  // =========================================================================
  const bhGroup = new T.Group();
  const bhTiltGroup = new T.Group();
  bhGroup.add(bhTiltGroup);
  const bhMat = track(new T.ShaderMaterial({
    name: 'Giants Relativistic Black Hole',
    transparent: true, depthWrite: false, side: T.BackSide, blending: T.NormalBlending,
    defines: { BH_STEPS: lean ? 28 : 42 },
    uniforms: {
      uTime: { value: 0 },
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
      float fbm(vec2 p){
        float a = texture2D(uNoise, p * 0.075).r;
        float b = texture2D(uNoise, mat2(0.8,-0.6,0.6,0.8) * p * 0.165 + vec2(0.31, 0.17)).g;
        return a * 0.65 + b * 0.35;
      }
      // Units r_s = 1 (M = 0.5). Observed light uses the Schwarzschild redshift factor of a circular emitter,
      //   g = sqrt(1 - 3M/r) / (1 - Omega * lambda),  Omega = sqrt(M / r^3),
      // lambda = the photon's conserved angular momentum about the disc axis (= -hVec.y, since rays are traced backwards;
      // the disc rotates about +y, matching the animated texture, so the side moving toward the camera brightens).
      // Specific intensity I_obs = g^3 I_em (Liouville), colour temperature T_obs = g T_em: the approaching side
      // brightens and turns bluer, the receding side dims and reddens, and gravitational redshift darkens the
      // innermost disc. The illustrative inner edge (~1.5-2 r_s) lies inside the Schwarzschild ISCO (3 r_s),
      // as for a rapidly spinning (Kerr) hole; there g -> 0 smoothly suppresses the emission.
      vec3 sampleDisc(vec3 p, float lam){
        float r = length(p.xz);
        if (r < 1.50 || r > 6.8) return vec3(0.0);
        float inner = smoothstep(1.50, 2.05, r);
        float outer = 1.0 - smoothstep(3.6, 6.8, r);
        float invR = 1.0 / max(r, 1.0);
        float radial = inner * outer * (2.35 * invR * sqrt(invR));
        float ang = atan(p.z, p.x);
        float phi = ang + uTime * 0.48 * invR - log(r) * 3.8;
        float n1 = fbm(vec2(cos(phi) * 2.1 + r * 0.55, sin(phi) * 2.1));
        float rings = 0.66 + 0.34 * sin(r * 9.5 + n1 * 3.4);
        float streaks = 0.42 + 0.88 * fbm(vec2(cos(phi) * 3.6 + r * 0.9, sin(phi) * 3.6 - n1));
        float dens = radial * rings * streaks;
        float Om = sqrt(0.5 * invR * invR * invR);
        float g = sqrt(max(0.0, 1.0 - 1.5 * invR)) / clamp(1.0 - Om * lam, 0.40, 2.2);
        float beam = min(g * g * g, 3.0) * 1.35;   // display clip at 3x; 1.35 keeps the mean exposure of v27d
        float temp = clamp(1.05 - (r - 1.55) * 0.24 + (g - 1.0) * 0.55, 0.0, 1.32);
        vec3 col = mix(uColLow, uColMid, smoothstep(0.0, 0.52, temp));
        col = mix(col, uColHi, smoothstep(0.52, 1.25, temp));
        return col * dens * beam * 1.28 * uDiscGain;
      }
      void main(){
        vec3 ro = uCamLocal;
        vec3 rd = normalize(vLocal - uCamLocal);
        vec3 hVec = cross(ro, rd);
        float h2 = dot(hVec, hVec);
        float lam = -hVec.y;   // physical photon L_y: the traced ray runs backwards (k = -rd); the disc texture spins about +y
        float impact = sqrt(h2);
        const float R_BOUND = 7.4;
        if (impact > R_BOUND) discard;
        vec3 p = ro;
        float bProj = dot(ro, rd);
        float discS = bProj * bProj - (dot(ro, ro) - R_BOUND * R_BOUND);
        if (dot(ro, ro) > R_BOUND * R_BOUND && discS > 0.0) {
          p = ro + rd * max(0.0, -bProj - sqrt(discS));
        }
        vec3 v = rd;
        vec3 accum = vec3(0.0);
        float trans = 1.0;
        bool swallowed = false;
        float minR = 100.0;
        for (int i = 0; i < BH_STEPS; i++) {
          float r2p = dot(p, p);
          float r = sqrt(r2p);
          minR = min(minR, r);
          if (r < 1.0) { swallowed = true; break; }
          if (r > R_BOUND + 1.2 && dot(p, v) > 0.0) break;
          float dt = clamp(0.24 * r + 0.08 * max(0.0, r - 2.2), 0.16, 1.95);
          if (r < 6.9) dt = min(dt, max(0.18, abs(p.y) * 0.85 + 0.14));
          vec3 acc = (-1.5 * h2 / (r2p * r2p * r)) * p;
          vec3 pNext = p + v * dt + 0.5 * acc * dt * dt;
          vec3 vNext = normalize(v + acc * dt);
          if (p.y * pNext.y <= 0.0) {
            float f = abs(p.y) / max(0.0001, abs(p.y - pNext.y));
            vec3 dCol = sampleDisc(mix(p, pNext, f), lam);
            dCol *= mix(vec3(1.0), vec3(0.70, 0.42, 0.24) * 0.55, uObscure);
            float lum = max(dCol.r, max(dCol.g, dCol.b));
            accum += dCol * trans;
            trans *= exp(-clamp(lum * 0.62, 0.0, 2.4));
            if (trans < 0.015) break;
          }
          p = pNext; v = vNext;
        }
        float alpha = 1.0 - trans;
        if (swallowed) {
          alpha = 1.0;
        } else {
          float pr = exp(-pow((minR - 1.50) * 6.0, 2.0));
          float prSharp = exp(-pow((minR - 1.50) * 18.0, 2.0)) * 0.68;
          float aa = smoothstep(1.00, 1.08, minR);
          vec3 ring = uRingCol * (pr + prSharp) * aa;
          float haze = exp(-pow(max(0.0, impact - 2.65) * 0.46, 2.0)) * 0.11 * uDiscGain * (1.0 - 0.6 * uObscure);
          accum += ring + uColMid * haze * 0.65;
          alpha = clamp(max(alpha, max((pr + prSharp) * 0.92, haze * 1.4)), 0.0, 1.0);
        }
        if (alpha < 0.006) discard;
        gl_FragColor = vec4(clamp(accum, vec3(0.0), vec3(4.0)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const bhSphere = new T.Mesh(track(new T.SphereGeometry(7.6, 40, 28)), bhMat);
  bhSphere.renderOrder = 3;
  bhTiltGroup.add(bhSphere);
  // Crisp dashed event-horizon (r_s = 1.0) & outer shadow (2.598 r_s) rings inside the tilted BH frame
  const dashedCircleGeo = track(makeDashedCircleGeo(128));
  const bhRsRing = new T.LineSegments(dashedCircleGeo, track(new T.LineBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false, blending: T.AdditiveBlending })));
  bhRsRing.renderOrder = 7;
  bhTiltGroup.add(bhRsRing);
  // Twin flared Fresnel relativistic plasma jets with animated glowing synchrotron knots
  const bhJetMat = track(new T.ShaderMaterial({
    name: 'Giants BH relativistic jet', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uNoise: { value: noiseLut }, uCol: { value: new T.Color(0x80c8ff) }, uGain: { value: 1.0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; uniform vec3 uCol; uniform float uGain;
      varying vec2 vUv; varying vec3 vN;
      void main(){
        float edge = pow(abs(vN.z), 2.4);
        float core = pow(abs(vN.z), 9.0) * 0.85;
        float along = smoothstep(0.0, 0.30, vUv.y) * smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - vUv.y, 1.55);
        float knot = 0.65 + 0.55 * texture2D(uNoise, vec2(vUv.y * 0.35 - uTime * 0.09, vUv.x * 0.25)).r;
        float a = (edge * 0.34 + core * 0.42) * along * knot * uGain;
        gl_FragColor = vec4(mix(uCol, vec3(0.95, 0.98, 1.0), core * 0.65) * a, 1.0);
      }
    `
  }));
  const bhJetGeo = track(new T.CylinderGeometry(1.18, 0.24, 10.6, 32, 1, true));
  bhJetGeo.translate(0, 5.30 + 1.05, 0);
  const bhJetTop = new T.Mesh(bhJetGeo, bhJetMat);
  const bhJetBot = new T.Mesh(bhJetGeo, bhJetMat);
  bhJetBot.rotation.z = Math.PI;
  bhJetTop.renderOrder = bhJetBot.renderOrder = 4;
  bhTiltGroup.add(bhJetTop, bhJetBot);
  heroRoot.add(bhGroup);

  // =========================================================================
  // 4. REAL JWST TARANTULA & NASA/ESO CONDOR (3D MULTI-LAYER + PARALLAX STARS)
  // =========================================================================
  const plateGroup = new T.Group();
  const plateMat = track(new T.ShaderMaterial({
    name: 'Giants real telescope plate', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { uMap: { value: null }, uHasMap: { value: 0 }, uGain: { value: 1.0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uHasMap; uniform float uGain; varying vec2 vUv;
      void main(){
        if (uHasMap < 0.5) discard;
        vec3 c = pow(texture2D(uMap, vUv).rgb, vec3(2.15)) * uGain;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const plateFrontMat = track(plateMat.clone());
  plateFrontMat.uniforms = { uMap: plateMat.uniforms.uMap, uHasMap: plateMat.uniforms.uHasMap, uGain: { value: 0.16 } };
  const plateMain = new T.Mesh(track(new T.PlaneGeometry(2, 2)), plateMat);
  const plateBack = new T.Mesh(track(new T.PlaneGeometry(2, 2)), plateFrontMat);
  plateBack.position.z = -0.08; plateBack.scale.setScalar(1.02);
  const plateFront = new T.Mesh(track(new T.PlaneGeometry(2, 2)), plateFrontMat);
  plateFront.position.z = 0.08; plateFront.scale.setScalar(0.98);
  plateGroup.add(plateBack, plateMain, plateFront);
  heroRoot.add(plateGroup);

  // =========================================================================
  // 5. IC 1101 - SERSIC n=4 GOLDEN cD ELLIPTICAL + 3,800 GLOBULAR CLUSTERS
  // =========================================================================
  const icGroup = new T.Group();
  const icMat = track(new T.ShaderMaterial({
    name: 'Giants IC 1101 Sersic cD', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { uNoise: { value: noiseLut } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D uNoise; varying vec2 vUv;
      void main(){
        vec2 p = (vUv * 2.0 - 1.0) * vec2(1.0, 1.24);
        float r = length(p);
        if (r >= 1.0) discard;
        // Sersic n=4 profile: intensely bright warm core + ultra-extended champagne intracluster halo
        float sersic = exp(-5.4 * (pow(max(r, 0.002) / 0.14, 0.28) - 1.0));
        float halo = exp(-r * r * 3.8) * 0.22;
        float rim = 1.0 - smoothstep(0.68, 1.0, r);
        float mott = 0.90 + 0.20 * texture2D(uNoise, vUv * 0.35).r;
        float coreT = exp(-r * 6.5);
        vec3 col = mix(vec3(0.86, 0.68, 0.44), vec3(1.0, 0.95, 0.86), coreT);
        col = mix(vec3(0.58, 0.48, 0.38), col, smoothstep(0.92, 0.22, r));
        float lum = (sersic * 0.52 + halo) * rim * mott;
        gl_FragColor = vec4(col * lum, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const icSprite = new T.Mesh(track(new T.PlaneGeometry(2.2, 2.2)), icMat);
  const icSprite2 = new T.Mesh(track(new T.PlaneGeometry(2.2, 2.2)), icMat);
  icSprite2.rotation.y = Math.PI * 0.5;
  icGroup.add(icSprite, icSprite2);
  // 3,800 sparkling 3D globular clusters & dwarf-satellite pinpoints
  const gcCount = lean ? 1400 : 3800;
  const gcPos = new Float32Array(gcCount * 3);
  const gcCol = new Float32Array(gcCount * 3);
  const gcRnd = random(1101);
  for (let i = 0; i < gcCount; i++) {
    const a = gcRnd() * TAU, v = gcRnd() * 2 - 1, s = Math.sqrt(Math.max(0, 1 - v * v));
    const rr = Math.pow(gcRnd(), 2.15) * 1.05;
    gcPos[i * 3] = rr * s * Math.cos(a);
    gcPos[i * 3 + 1] = rr * v * 0.80;
    gcPos[i * 3 + 2] = rr * s * Math.sin(a) * 0.88;
    const isBlue = gcRnd() < 0.22;
    const lum = 0.28 + Math.pow(gcRnd(), 2.4) * 0.72;
    gcCol[i * 3] = (isBlue ? 0.74 : 1.0) * lum;
    gcCol[i * 3 + 1] = (isBlue ? 0.86 : 0.88) * lum;
    gcCol[i * 3 + 2] = (isBlue ? 1.0 : 0.68) * lum;
  }
  const gcGeo = track(new T.BufferGeometry());
  gcGeo.setAttribute('position', new T.BufferAttribute(gcPos, 3));
  gcGeo.setAttribute('color', new T.BufferAttribute(gcCol, 3));
  const gcPts = new T.Points(gcGeo, track(new T.PointsMaterial({ size: 0.045, sizeAttenuation: true, map: sharpDotTex, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false, blending: T.AdditiveBlending })));
  icGroup.add(gcPts);
  heroRoot.add(icGroup);

  // =========================================================================
  // 6. CROSSED 3-PLANE LOFAR-STYLE SYNCHROTRON RADIO GALAXY (ALCYONEUS/PORPHYRION)
  // =========================================================================
  const radioGroup = new T.Group();
  const radioMat = track(new T.ShaderMaterial({
    name: 'Giants LOFAR synchrotron radio plumes', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uNoise: { value: noiseLut }, uSeed: { value: 16.3 },
      uDeep: { value: new T.Color(0.08, 0.14, 0.48) }, uMid: { value: new T.Color(0.16, 0.58, 0.92) },
      uHi: { value: new T.Color(0.68, 0.46, 0.98) }, uHot: { value: new T.Color(0.95, 0.96, 1.0) }
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uNoise; uniform float uSeed;
      uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uHi; uniform vec3 uHot;
      varying vec2 vUv;
      float fbm(vec2 p){
        float a = texture2D(uNoise, p * 0.14).r;
        float b = texture2D(uNoise, mat2(0.8,-0.6,0.6,0.8) * p * 0.30 + vec2(0.41, 0.19)).g;
        float c = texture2D(uNoise, p * 0.62 - vec2(0.13, 0.62)).b;
        return a * 0.52 + b * 0.31 + c * 0.17;
      }
      void main(){
        vec2 p = vUv * 2.0 - 1.0; // x in [-1, 1], y in [-1, 1]
        float ax = abs(p.x);
        if (ax > 0.98) discard;
        // Subtle gentle S-bend precession of the relativistic spine jet
        float bend = 0.045 * sin(p.x * 4.2 + uSeed) + 0.025 * sin(p.x * 9.0 - uSeed * 1.3);
        float dy = p.y - bend;
        // Collimated twin spine jets (razor sharp near AGN, flaring slightly outward)
        float jetW = 0.010 + ax * 0.022;
        float jet = exp(-(dy * dy) / (jetW * jetW)) * smoothstep(0.02, 0.09, ax) * (1.0 - smoothstep(0.78, 0.93, ax));
        float flow = 0.68 + 0.52 * fbm(vec2(ax * 6.0 - uTime * 0.35, dy * 18.0 + uSeed));
        jet *= flow;
        // Blazing FR-II terminal hotspots where jets slam into the intergalactic medium
        float hsX = (ax - 0.84) / 0.055;
        float hsY = dy / 0.052;
        float hotspot = exp(-(hsX * hsX + hsY * hsY)) * 1.55;
        // Swirling billowing synchrotron backflow plumes/lobes
        vec2 wp = vec2(p.x * 2.4, dy * 4.2) + vec2(fbm(vec2(p.x * 3.1, dy * 3.8 + uSeed)) - 0.5) * 0.95;
        float fil = fbm(wp * 2.1 - vec2(uTime * 0.03 * sign(p.x), 0.0));
        float fil2 = 1.0 - abs(fbm(wp * 4.2 + vec2(uSeed * 0.7, 1.3)) * 2.0 - 1.0);
        float lobeEnv = smoothstep(0.24, 0.62, ax) * (1.0 - smoothstep(0.78, 0.97, ax));
        float lobeW = 0.08 + 0.28 * pow(clamp((ax - 0.22) / 0.72, 0.0, 1.0), 0.72);
        float lobe = exp(-(dy * dy) / (lobeW * lobeW)) * lobeEnv * (0.28 + 0.92 * fil) * (0.55 + 0.85 * fil2 * fil2);
        float outerMist = exp(-(dy * dy) / ((lobeW * 1.75) * (lobeW * 1.75))) * smoothstep(0.32, 0.68, ax) * (1.0 - smoothstep(0.80, 0.98, ax)) * 0.24 * fil;
        float dens = lobe * 0.95 + outerMist + jet * 0.85 + hotspot;
        if (dens < 0.01) discard;
        vec3 col = mix(uDeep, uMid, smoothstep(0.05, 0.42, dens));
        col = mix(col, uHi, smoothstep(0.36, 0.92, dens));
        col = mix(col, uHot, smoothstep(0.82, 1.65, jet * 1.2 + hotspot));
        gl_FragColor = vec4(col * dens * 0.46, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  const rGeo = track(new T.PlaneGeometry(2.15, 0.96));
  for (const rx of [0, 0.68, -0.68]) {
    const m = new T.Mesh(rGeo, radioMat);
    m.rotation.x = rx;
    m.renderOrder = 3;
    radioGroup.add(m);
  }
  // Golden elliptical host galaxy & blazing AGN core
  const hostSp = new T.Sprite(track(new T.SpriteMaterial({ map: glowTex, color: 0xffe4a8, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending })));
  hostSp.scale.set(0.14, 0.09, 1);
  const hostHalo = new T.Sprite(track(new T.SpriteMaterial({ map: glowTex, color: 0xffb868, transparent: true, opacity: 0.48, depthWrite: false, blending: T.AdditiveBlending })));
  hostHalo.scale.set(0.32, 0.20, 1);
  radioGroup.add(hostHalo, hostSp);
  heroRoot.add(radioGroup);

  // =========================================================================
  // 7. 3D COSMIC-WEB SPLINE FILAMENTS + PARALLAX SPARK CLOUD
  // =========================================================================
  const webGroup = new T.Group();
  heroRoot.add(webGroup);
  let webDisposables = [];
  function clearWeb() {
    while (webGroup.children.length) webGroup.remove(webGroup.children[0]);
    for (const d of webDisposables) d.dispose?.();
    webDisposables = [];
  }
  function buildWeb(wtype, R) {
    clearWeb();
    const rnd = random(wtype === 'quipu' ? 2025 : wtype === 'sloan' ? 1380 : 1093);
    const curves = [];
    if (wtype === 'quipu') {
      // Sweeping main Incan cord spine + 11 delicate knotted side-filament cords
      const mainPts = [];
      for (let i = 0; i <= 10; i++) {
        const u = (i / 10) * 2 - 1;
        mainPts.push(new T.Vector3(u * R, Math.sin(u * 2.5) * R * 0.20, Math.cos(u * 1.8) * R * 0.14));
      }
      curves.push({ c: new T.CatmullRomCurve3(mainPts), r: 0.055, main: true });
      for (let k = 0; k < 11; k++) {
        const t0 = 0.08 + (k / 10) * 0.84;
        const p0 = curves[0].c.getPoint(t0);
        const dir = k * 2.18;
        const len = R * (0.22 + (k % 3) * 0.10 + rnd() * 0.08);
        const p1 = p0.clone().add(new T.Vector3(Math.cos(dir) * len * 0.35, -len * 0.45 + (rnd() - 0.5) * 0.18, Math.sin(dir) * len * 0.38));
        const p2 = p1.clone().add(new T.Vector3(Math.cos(dir + 0.5) * len * 0.42, -len * 0.48 + (rnd() - 0.5) * 0.20, Math.sin(dir - 0.4) * len * 0.42));
        curves.push({ c: new T.CatmullRomCurve3([p0, p1, p2]), r: 0.028, main: false });
      }
    } else if (wtype === 'sloan') {
      // Grand multi-strand Sloan Great Wall arc anchored by dense SCl 126 supercluster chain
      for (let s = 0; s < 5; s++) {
        const pts = [];
        const offY = (s - 2) * 0.14;
        const offZ = ((s % 2) * 2 - 1) * 0.16 * (s === 0 ? 0.2 : 1);
        for (let i = 0; i <= 10; i++) {
          const u = (i / 10) * 2 - 1;
          const x = u * R * (s === 2 ? 1.0 : 0.78 + rnd() * 0.18);
          const y = Math.sin(u * 1.55 + s * 0.15) * R * 0.28 + offY + (rnd() - 0.5) * 0.14;
          const z = Math.cos(u * 1.25 - s * 0.12) * R * 0.20 + offZ + (rnd() - 0.5) * 0.14;
          pts.push(new T.Vector3(x, y, z));
        }
        curves.push({ c: new T.CatmullRomCurve3(pts), r: s === 2 ? 0.068 : 0.032, main: s === 2 });
      }
    } else {
      // Hercules-CrB debated ~10 Gly GRB overdensity web (delicate rose-gold filaments inside 93 Gly sphere)
      for (let s = 0; s < 6; s++) {
        const pts = [];
        const a0 = (s / 6) * TAU;
        for (let i = 0; i <= 4; i++) {
          const t = (i / 4) * 2 - 1;
          pts.push(new T.Vector3(
            Math.cos(a0 + t * 0.9) * R * (0.4 + 0.55 * rnd()),
            Math.sin(t * 1.4 + s) * R * 0.42,
            Math.sin(a0 + t * 0.9) * R * (0.35 + 0.48 * rnd())
          ));
        }
        curves.push({ c: new T.CatmullRomCurve3(pts), r: 0.045, main: s < 2 });
      }
    }

    // Soft organic filament glow puffs (replaces sharp-edged TubeGeometry pipes!)
    const hN = lean ? 420 : 950;
    const hPos = new Float32Array(hN * 3);
    const hCol = new Float32Array(hN * 3);
    for (let i = 0; i < hN; i++) {
      const cv = curves[i < hN * 0.5 ? 0 : Math.floor(rnd() * curves.length)];
      const t = rnd();
      const env = Math.sin(t * Math.PI);
      const pt = cv.c.getPoint(t);
      const sp = (cv.main ? 0.14 : 0.10) * (wtype === 'hercrb' ? 1.5 : 1.0);
      hPos[i * 3] = pt.x + (rnd() - 0.5) * sp;
      hPos[i * 3 + 1] = pt.y + (rnd() - 0.5) * sp;
      hPos[i * 3 + 2] = pt.z + (rnd() - 0.5) * sp;
      const lum = (cv.main ? 0.16 : 0.09) * (0.25 + 0.75 * env);
      if (wtype === 'hercrb') { hCol[i * 3] = 1.0 * lum; hCol[i * 3 + 1] = 0.48 * lum; hCol[i * 3 + 2] = 0.78 * lum; }
      else if (cv.main) { hCol[i * 3] = 1.0 * lum; hCol[i * 3 + 1] = 0.78 * lum; hCol[i * 3 + 2] = 0.44 * lum; }
      else { hCol[i * 3] = 0.48 * lum; hCol[i * 3 + 1] = 0.72 * lum; hCol[i * 3 + 2] = 1.0 * lum; }
    }
    const hGeo = new T.BufferGeometry();
    hGeo.setAttribute('position', new T.BufferAttribute(hPos, 3));
    hGeo.setAttribute('color', new T.BufferAttribute(hCol, 3));
    const hMat = new T.PointsMaterial({ size: wtype === 'hercrb' ? 0.44 : 0.52, sizeAttenuation: true, map: glowTex, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, blending: T.AdditiveBlending });
    webGroup.add(new T.Points(hGeo, hMat));
    webDisposables.push(hGeo, hMat);

    // Glowing X-ray supercluster cluster nodes (68 for Quipu, 52 for Sloan, 24 GRB beacons for Herc-CrB)
    const nNodes = wtype === 'quipu' ? 68 : wtype === 'sloan' ? 52 : 24;
    const nPos = new Float32Array(nNodes * 3);
    const nCol = new Float32Array(nNodes * 3);
    for (let i = 0; i < nNodes; i++) {
      const cv = curves[i < nNodes * 0.55 ? 0 : Math.floor(rnd() * curves.length)];
      const pt = cv.c.getPoint(rnd());
      const sp = wtype === 'hercrb' ? 0.16 : 0.11;
      nPos[i * 3] = pt.x + (rnd() - 0.5) * sp;
      nPos[i * 3 + 1] = pt.y + (rnd() - 0.5) * sp;
      nPos[i * 3 + 2] = pt.z + (rnd() - 0.5) * sp;
      if (wtype === 'hercrb') { nCol[i * 3] = 1.0; nCol[i * 3 + 1] = 0.72; nCol[i * 3 + 2] = 0.90; }
      else { nCol[i * 3] = 1.0; nCol[i * 3 + 1] = 0.88; nCol[i * 3 + 2] = 0.64; }
    }
    const nGeo = new T.BufferGeometry();
    nGeo.setAttribute('position', new T.BufferAttribute(nPos, 3));
    nGeo.setAttribute('color', new T.BufferAttribute(nCol, 3));
    const nMat = new T.PointsMaterial({ size: wtype === 'hercrb' ? 0.22 : 0.26, sizeAttenuation: true, map: glowTex, vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, blending: T.AdditiveBlending });
    webGroup.add(new T.Points(nGeo, nMat));
    webDisposables.push(nGeo, nMat);

    // 10,000 crisp pinpoint galaxies tracing the filaments with organic tapered ends
    const gN = lean ? 3600 : 10000;
    const gPos = new Float32Array(gN * 3);
    const gCol = new Float32Array(gN * 3);
    for (let i = 0; i < gN; i++) {
      const cv = curves[rnd() < 0.50 ? 0 : Math.floor(rnd() * curves.length)];
      const t = rnd();
      const env = 0.25 + 0.75 * Math.sin(t * Math.PI);
      const pt = cv.c.getPoint(t);
      const spread = (cv.main ? 0.34 : 0.22) * (wtype === 'hercrb' ? 1.5 : 1.0);
      gPos[i * 3] = pt.x + (rnd() + rnd() + rnd() - 1.5) * spread;
      gPos[i * 3 + 1] = pt.y + (rnd() + rnd() + rnd() - 1.5) * spread;
      gPos[i * 3 + 2] = pt.z + (rnd() + rnd() + rnd() - 1.5) * spread;
      const lum = (0.24 + Math.pow(rnd(), 2.3) * 0.74) * env;
      if (wtype === 'hercrb') {
        gCol[i * 3] = 1.0 * lum; gCol[i * 3 + 1] = (0.50 + rnd() * 0.30) * lum; gCol[i * 3 + 2] = (0.78 + rnd() * 0.20) * lum;
      } else {
        const isBlue = rnd() < 0.38;
        gCol[i * 3] = (isBlue ? 0.66 : 1.0) * lum;
        gCol[i * 3 + 1] = (isBlue ? 0.84 : 0.82) * lum;
        gCol[i * 3 + 2] = (isBlue ? 1.0 : 0.56) * lum;
      }
    }
    const gGeo = new T.BufferGeometry();
    gGeo.setAttribute('position', new T.BufferAttribute(gPos, 3));
    gGeo.setAttribute('color', new T.BufferAttribute(gCol, 3));
    const gMat = new T.PointsMaterial({ size: 0.048, sizeAttenuation: true, map: sharpDotTex, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false, blending: T.AdditiveBlending });
    webGroup.add(new T.Points(gGeo, gMat));
    webDisposables.push(gGeo, gMat);
  }

  // Subtle 3D parallax pinpoint stars for Tarantula & Condor
  const pStarN = lean ? 1000 : 2200;
  const pStarPos = new Float32Array(pStarN * 3);
  const pStarCol = new Float32Array(pStarN * 3);
  const pStarGeo = track(new T.BufferGeometry());
  pStarGeo.setAttribute('position', new T.BufferAttribute(pStarPos, 3));
  pStarGeo.setAttribute('color', new T.BufferAttribute(pStarCol, 3));
  const pStarPts = new T.Points(pStarGeo, track(new T.PointsMaterial({ size: 0.048, sizeAttenuation: true, map: sharpDotTex, vertexColors: true, transparent: true, opacity: 0.82, depthWrite: false, blending: T.AdditiveBlending })));
  heroRoot.add(pStarPts);
  function fillParallaxStars(isTarantula, rx, ry) {
    const rnd = random(isTarantula ? 3030 : 6872);
    for (let i = 0; i < pStarN; i++) {
      let x, y, z, rC, gC, bC;
      if (isTarantula && i < pStarN * 0.24) {
        // Dense blazing electric blue-white R136 central cluster!
        const a = rnd() * TAU, rr = Math.pow(rnd(), 2.4) * rx * 0.26;
        x = Math.cos(a) * rr + rx * 0.05;
        y = Math.sin(a) * rr - ry * 0.06;
        z = (rnd() - 0.5) * 0.55;
        const l = 0.55 + rnd() * 0.45;
        rC = 0.72 * l; gC = 0.88 * l; bC = 1.0 * l;
      } else {
        const a = rnd() * TAU, rr = Math.pow(rnd(), 0.75);
        x = Math.cos(a) * rr * rx * 0.92;
        y = Math.sin(a) * rr * ry * 0.92;
        z = (rnd() - 0.5) * (isTarantula ? 1.1 : 0.42);
        const l = 0.24 + Math.pow(rnd(), 2.3) * 0.68;
        const blue = rnd() < 0.45;
        rC = (blue ? 0.76 : 1.0) * l; gC = (blue ? 0.88 : 0.90) * l; bC = (blue ? 1.0 : 0.72) * l;
      }
      pStarPos[i * 3] = x; pStarPos[i * 3 + 1] = y; pStarPos[i * 3 + 2] = z;
      pStarCol[i * 3] = rC; pStarCol[i * 3 + 1] = gC; pStarCol[i * 3 + 2] = bC;
    }
    pStarGeo.attributes.position.needsUpdate = true;
    pStarGeo.attributes.color.needsUpdate = true;
  }

  // =========================================================================
  // 8. REFERENCE OVERLAYS (REBUILT ON ITEM SWITCH) + MOVING ORBIT MARKERS
  // =========================================================================
  const refGroup = new T.Group();
  group.add(refGroup);
  const circleGeo = track(makeCircleGeo(144));
  const unitSphereGeo = track(new T.SphereGeometry(1, 24, 16));
  const refLabels = [];
  const orbitingDots = [];
  const rulerItems = [];
  let refDisposables = [];
  let heroRulerHalf = 2.0;

  function clearRefs() {
    while (refGroup.children.length) refGroup.remove(refGroup.children[0]);
    for (const d of refDisposables) d.dispose?.();
    refDisposables = [];
    refLabels.length = 0;
    orbitingDots.length = 0;
    rulerItems.length = 0;
  }

  function ensureEarthLoaded() {
    lazyTex('media/space/earth-day-2k.webp', t => { earthMat.uniforms.uDay.value = t; earthMat.uniforms.uHasDay.value = 1; }, { wrapS: T.RepeatWrapping });
    lazyTex('media/space/earth-clouds.webp', t => { earthMat.uniforms.uClouds.value = t; earthMat.uniforms.uHasClouds.value = 1; }, { wrapS: T.RepeatWrapping });
  }
  function ensureJupiterLoaded() {
    lazyTex('assets/planets/jupiter-4k.webp', t => { jupMat.uniforms.uMap.value = t; jupMat.uniforms.uHasMap.value = 1; }, { wrapS: T.RepeatWrapping });
  }

  function syncShellForFilter(item) {
    if (!item || item.visual.kind !== 'star' || !item.visual.shell) {
      shellOuter.visible = shellInner.visible = false;
      return;
    }
    const mode = getGlobalStarFilter();
    const R = item.heroR || 2.2;
    const sh = item.visual.shell;
    // In Coronagraph, dedicated CORONA_FS renders the VLT/SPHERE dust nebula & O/B wind (no double-stacking).
    if (mode === 'coronagraph') {
      shellOuter.visible = shellInner.visible = false;
      return;
    }
    shellOuter.visible = true;
    shellInner.visible = (sh === 'vycma' || sh === 'betel') && mode === 'true';
    shellMat.uniforms.uMode.value = sh === 'betel' ? 1.0 : sh === 'vycma' ? 2.0 : 0.0;
    if (mode === 'halpha') {
      // Strictly monochrome 656.3 nm narrowband: zero electric-blue smoke on Rigel or brown-orange on supergiants!
      shellMat.uniforms.uCol.value.setHex(sh === 'wind' ? 0xb41e34 : 0x8e1622);
      shellMat.uniforms.uOp.value = sh === 'wind' ? 0.06 : 0.09;
    } else {
      shellMat.uniforms.uCol.value.setHex(sh === 'wind' ? 0x6ea8ff : sh === 'betel' ? 0xc8642c : sh === 'vycma' ? 0xd47030 : 0xb85222);
      shellMat.uniforms.uOp.value = sh === 'vycma' ? 0.24 : sh === 'betel' ? 0.16 : sh === 'wind' ? 0.18 : 0.12;
    }
    shellOuter.scale.setScalar(R * (sh === 'vycma' ? 2.15 : sh === 'betel' ? 1.72 : sh === 'wind' ? 1.62 : 1.48));
    shellInner.scale.setScalar(R * (sh === 'vycma' ? 1.56 : 1.38));
  }
  const unsubFilter = onStarFilterChange(() => {
    if (activeItem) syncShellForFilter(activeItem);
  });
  track({ dispose: unsubFilter });

  function applyItem(item) {
    activeItem = item;
    const vk = item.visual.kind;
    const R = item.heroR || 2.2;
    jupHero.visible = vk === 'planet' && item.visual.palette === 'jupiter';
    hotJupGroup.visible = vk === 'planet' && item.visual.palette === 'hotjup';
    starAsset.root.visible = vk === 'star';
    shellInner.visible = shellOuter.visible = false;
    bhGroup.visible = vk === 'bh';
    plateGroup.visible = vk === 'jwst_nebula' || vk === 'condor_img';
    pStarPts.visible = vk === 'jwst_nebula' || vk === 'condor_img';
    icGroup.visible = vk === 'ic1101';
    radioGroup.visible = vk === 'radio';
    webGroup.visible = vk === 'web';
    heroRulerHalf = R;
    let visualHalfH = R;

    if (vk === 'planet') {
      if (item.visual.palette === 'jupiter') {
        ensureJupiterLoaded();
        jupHero.scale.set(R, R * 0.935, R);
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
          oblateXZ: v.smoothSphere ? 1.025 : undefined,
          oblateY: v.smoothSphere ? 0.975 : undefined
        }
      );
      if (v.isSun) {
        applyCanonicalSun(starAsset, { near: 0.92 });
      }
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
      heroRulerHalf = rs; // Exact 2 * r_s event horizon span on the ruler!
      visualHalfH = rs * 2.65;
    } else if (vk === 'jwst_nebula' || vk === 'condor_img') {
      const asp = item.visual.aspect || 1.333;
      const isCondor = vk === 'condor_img';
      plateGroup.scale.set(R, R / asp, 1);
      plateGroup.rotation.set(isCondor ? -0.10 : 0, isCondor ? -0.06 : 0, 0);
      // Keep Condor on a single razor-sharp plate (no triple-ghosting of IC 4970 or foreground stars!)
      plateBack.visible = plateFront.visible = !isCondor;
      plateMat.uniforms.uGain.value = isCondor ? 1.58 : 1.18;
      plateMat.uniforms.uHasMap.value = 0;
      lazyTex(item.visual.tex, t => {
        if (activeItem.visual.tex === item.visual.tex) {
          plateMat.uniforms.uMap.value = t;
          plateMat.uniforms.uHasMap.value = 1;
        }
      });
      fillParallaxStars(vk === 'jwst_nebula', R, R / asp);
      visualHalfH = R / asp;
    } else if (vk === 'ic1101') {
      icGroup.scale.setScalar(R);
      visualHalfH = R * 0.85;
    } else if (vk === 'radio') {
      radioGroup.scale.setScalar(R / 0.95);
      radioMat.uniforms.uSeed.value = item.visual.seed || 16.3;
      radioMat.uniforms.uDeep.value.setRGB(...item.visual.cDeep);
      radioMat.uniforms.uMid.value.setRGB(...item.visual.cMid);
      radioMat.uniforms.uHi.value.setRGB(...item.visual.cHi);
      radioMat.uniforms.uHot.value.setRGB(...item.visual.cHot);
      visualHalfH = R * 0.44;
    } else if (vk === 'web') {
      buildWeb(item.visual.wtype, R);
      visualHalfH = item.visual.wtype === 'hercrb' ? R * 0.55 : R * 0.42;
    }

    // Build exact 1:1 references & compute balanced horizontal midpoint
    clearRefs();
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
        ensureEarthLoaded();
        const px = sideCursorX + Math.max(0.18, rW);
        const sp = new T.Mesh(unitSphereGeo, earthMat);
        sp.position.set(px, 0, 0);
        sp.scale.setScalar(rW);
        refGroup.add(sp);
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
        sp.scale.set(rW, rW * 0.935, rW);
        refGroup.add(sp);
        refLabels.push({ pos: new T.Vector3(px, Math.max(0.32, rW + 0.24), 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: '', kind: 'planet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        sideCursorX = px + rW + 0.72;
        maxX = Math.max(maxX, px + rW);
      } else if (rf.type === 'orion') {
        hasSideRef = true;
        const px = sideCursorX + Math.max(0.28, rW);
        const om = new T.MeshBasicMaterial({ color: 0xffd0e0, transparent: true, opacity: 0.95, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending });
        lazyTex('assets/nebulae/orion.webp', t => { om.map = t; om.needsUpdate = true; }, { srgb: true });
        const og = new T.PlaneGeometry(rW * 2.1, rW * 2.1);
        const mp = new T.Mesh(og, om);
        mp.position.set(px, 0, 0);
        refGroup.add(mp);
        refDisposables.push(og, om);
        refLabels.push({ pos: new T.Vector3(px, Math.max(0.34, rW + 0.24), 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: '', kind: 'comet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        sideCursorX = px + Math.max(0.35, rW) + 0.85;
        maxX = Math.max(maxX, px + Math.max(0.4, rW));
      } else if (rf.type === 'mw') {
        hasSideRef = true;
        const visR = Math.max(0.08, rW);
        const mm = new T.MeshBasicMaterial({ map: rf.id === 'm31' ? m31Tex : mwTex, transparent: true, opacity: 0.96, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending });
        const mg = new T.PlaneGeometry(visR * 2, visR * 2);
        const mp = new T.Mesh(mg, mm);
        const px = sideCursorX + Math.max(0.26, visR);
        mp.position.set(px, 0, 0);
        mp.rotation.set(rf.id === 'm31' ? -0.32 : -0.18, 0.08, 0.14);
        refGroup.add(mp);
        refDisposables.push(mg, mm);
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
        // 1:1 Local Group ring WITH tiny actual Milky Way & Andromeda dots spaced 2.54 Mly apart inside!
        const rm = new T.LineBasicMaterial({ color: rf.color, transparent: true, opacity: 0.78, depthWrite: false, blending: T.AdditiveBlending });
        const ln = new T.LineLoop(circleGeo, rm);
        ln.scale.setScalar(rW); ln.rotation.x = 0.28; ln.renderOrder = 6;
        refGroup.add(ln); refDisposables.push(rm);
        const sep = 2.54 * KM_MLY * uPerKm;
        const dMat1 = new T.MeshBasicMaterial({ color: 0xffe4b8 });
        const dMat2 = new T.MeshBasicMaterial({ color: 0x9ec4ff });
        const mwD = new T.Mesh(unitSphereGeo, dMat1); mwD.position.set(-sep * 0.5, 0, 0); mwD.scale.setScalar(0.055);
        const m31D = new T.Mesh(unitSphereGeo, dMat2); m31D.position.set(sep * 0.5, 0, 0); m31D.scale.setScalar(0.068);
        refGroup.add(mwD, m31D); refDisposables.push(dMat1, dMat2);
        refLabels.push({ pos: new T.Vector3(0, -rW * Math.sin(0.28) - 0.34, rW * Math.cos(0.28)), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: rf.sub, kind: 'comet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        maxExt = Math.max(maxExt, rW * 1.05);
      } else if (rf.type === 'obs') {
        // Full 93 Gly Observable Universe shell with faint Planck CMB rim & golden meridian graticule!
        heroRulerHalf = rW; // Ruler shows the full 93 Gly shell diameter!
        const om = new T.LineBasicMaterial({ color: rf.color, transparent: true, opacity: 0.36, depthWrite: false, blending: T.AdditiveBlending });
        refDisposables.push(om);
        for (const [rx, ry, rz] of [[0,0,0],[Math.PI/2,0,0],[Math.PI/2,Math.PI/3,0],[Math.PI/2,-Math.PI/3,0]]) {
          const ln = new T.LineLoop(circleGeo, om);
          ln.scale.setScalar(rW); ln.rotation.set(rx, ry, rz);
          refGroup.add(ln);
        }
        for (const lat of [-0.52, 0.52]) {
          const lr = Math.cos(lat) * rW, ly = Math.sin(lat) * rW;
          const lm = new T.LineBasicMaterial({ color: rf.color, transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending });
          const ln = new T.LineLoop(circleGeo, lm);
          ln.scale.setScalar(lr); ln.position.y = ly;
          refGroup.add(ln); refDisposables.push(lm);
        }
        const cmbMat = new T.ShaderMaterial({
          transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
          uniforms: { uMap: { value: null }, uHas: { value: 0 } },
          vertexShader: `varying vec3 vN; varying vec2 vUv; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `uniform sampler2D uMap; uniform float uHas; varying vec3 vN; varying vec2 vUv; void main(){ float f = pow(1.0 - clamp(abs(vN.z), 0.0, 1.0), 1.9); vec3 c = uHas > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.45, 0.58, 0.85); gl_FragColor = vec4(mix(c, vec3(0.92, 0.78, 0.48), 0.35) * f * 0.28, 1.0); }`
        });
        lazyTex('assets/cosmos/planck-cmb.webp', t => { cmbMat.uniforms.uMap.value = t; cmbMat.uniforms.uHas.value = 1; });
        const cmbSp = new T.Mesh(unitHiSphere, cmbMat);
        cmbSp.scale.setScalar(rW);
        refGroup.add(cmbSp); refDisposables.push(cmbMat);
        refLabels.push({ pos: new T.Vector3(-rW * 0.62, rW * 0.72, 0), id: `giant_${item.id}_${rf.id}`, name: rf.label, sub: rf.sub, kind: 'comet' });
        rulerItems.push({ label: rf.label, sub: rf.sub, color: hex });
        minX = Math.min(minX, -rW); maxX = Math.max(maxX, rW);
        maxExt = Math.max(maxExt, rW * 1.05);
        visualHalfH = Math.max(visualHalfH, rW);
      } else if (rf.type === 'ring' && rW >= 0.08) {
        const inside = rW < (vk === 'bh' ? heroRulerHalf * 2.55 : R * 1.02);
        const tilt = vk === 'bh' ? (item.visual.tiltX || 0.24) : vk === 'star' ? 0.40 : 0.22;
        if (inside) {
          if (vk === 'star') {
            // Alternating dark/bright dashed ring so engulfed orbits stay sharp over white-hot stellar cores
            const dBack = new T.LineBasicMaterial({ color: 0x0b0d14, transparent: true, opacity: 0.78, depthTest: false, depthWrite: false });
            const db = new T.LineSegments(dashedCircleGeo, dBack);
            db.scale.setScalar(rW); db.rotation.set(tilt, Math.PI / 128, 0); db.renderOrder = 7;
            refGroup.add(db); refDisposables.push(dBack);
          }
          const dm = new T.LineBasicMaterial({
            color: vk === 'star' ? new T.Color(rf.color).lerp(new T.Color(0xffffff), 0.48) : rf.color,
            transparent: true, opacity: vk === 'star' ? 0.94 : 0.76, depthTest: false, depthWrite: false,
            blending: vk === 'star' ? T.NormalBlending : T.AdditiveBlending
          });
          const dl = new T.LineSegments(dashedCircleGeo, dm);
          dl.scale.setScalar(rW); dl.rotation.x = tilt; dl.renderOrder = 8;
          refGroup.add(dl); refDisposables.push(dm);
        } else {
          const rm = new T.LineBasicMaterial({ color: rf.color, transparent: true, opacity: 0.86, depthWrite: false, blending: T.AdditiveBlending });
          const ln = new T.LineLoop(circleGeo, rm);
          ln.scale.setScalar(rW); ln.rotation.x = tilt; ln.renderOrder = 6;
          refGroup.add(ln); refDisposables.push(rm);
        }
        // Tiny glowing orbiting marker dot
        const pm = new T.MeshBasicMaterial({ color: rf.color, depthTest: !inside });
        const dot = new T.Mesh(unitSphereGeo, pm);
        dot.scale.setScalar(clamp(rW * 0.032, 0.035, 0.075));
        dot.renderOrder = 9;
        refGroup.add(dot); refDisposables.push(pm);
        const ph = rf.phase ?? (-0.6 + ringIdx * 1.45);
        orbitingDots.push({ mesh: dot, r: rW, tilt, phase: ph, speed: 0.14 / Math.sqrt(Math.max(0.25, rW)) });
        // Only place crisp 3D labels on the 2 most informative outer/edge rings; full list always sits cleanly in bottom ruler!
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
        const pm = new T.MeshBasicMaterial({ color: rf.color });
        const dot = new T.Mesh(unitSphereGeo, pm);
        dot.position.set(px, 0, 0); dot.scale.setScalar(Math.max(0.03, rW));
        refGroup.add(dot); refDisposables.push(pm);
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

    // Subtle horizontal equator alignment hairline for side-by-side lineups
    if (hasSideRef) {
      const lg = new T.BufferGeometry().setFromPoints([new T.Vector3(minX - 0.35, 0, -0.05), new T.Vector3(maxX + 0.35, 0, -0.05)]);
      const lm = new T.LineBasicMaterial({ color: 0xe8c47a, transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending });
      refGroup.add(new T.Line(lg, lm));
      refDisposables.push(lg, lm);
    }

    // Hero label cleanly above hero (for Herc-CrB inside 93 Gly sphere, anchor directly above the central pink GRB patch!)
    const isHerc = vk === 'web' && item.visual.wtype === 'hercrb';
    refLabels.push({
      pos: new T.Vector3(isHerc ? -0.35 : 0, isHerc ? R + 0.56 : visualHalfH + 0.38, 0),
      id: `giant_hero_${item.id}`,
      name: item.name,
      sub: item.diamLabel,
      kind: 'sun'
    });

    // Center camera midpoint cleanly on the entire lineup (hero + references)
    targetAimX = hasSideRef ? (minX + maxX) * 0.5 + (vk === 'condor_img' ? 0.35 : 0.14) : 0;
    targetAimY = isHerc ? -0.45 : -0.24;
    const halfSpan = Math.max((maxX - minX) * 0.5, maxExt, visualHalfH * 1.18);
    targetDist = clamp(halfSpan * (hasSideRef ? 2.95 : 3.25), 9.2, 24.8);
    if (vk === 'planet' && item.visual.palette === 'jupiter') targetDist = Math.max(targetDist, 10.6);
    if (vk === 'bh') targetDist = clamp((item.visual.rsWorld || 0.95) * (item.visual.jet > 0.5 ? 16.0 : 14.2), 11.2, 17.8);
    if (isHerc) targetDist = 25.2;
    if (vk === 'radio') targetDist = 14.0;
    if (vk === 'condor_img') targetDist = clamp(halfSpan * 2.92, 12.6, 16.2);
    if (vk === 'jwst_nebula') targetDist = clamp(halfSpan * 2.58, 10.4, 13.8);
  }

  function setFocus(id) {
    const found = SCALE_GIANTS_LIST.find(g => g.id === id);
    if (!found) return activeItem.id;
    applyItem(found);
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
  let lastT = null;

  return {
    group,
    cam,
    lens: { bloom: 0.28, exposure: 0.98, knee: 0.72, sky: 0.28 },
    setFocus,
    getFocus: () => activeItem.id,
    getAimOffset(out) { out.set(curAimX, curAimY, 0); },
    configure(cs) {
      const startId = cs?.raw?.initialGiantId || cs?.initialGiantId || 'stephenson2_18';
      const found = SCALE_GIANTS_LIST.find(g => g.id === startId) || SCALE_GIANTS_LIST[7];
      applyItem(found);
      curDist = targetDist; curAimX = targetAimX; curAimY = targetAimY;
      cam.dist = curDist;
      lastT = null;
    },
    update(_p, time, _flux, camera, height) {
      const dt = lastT === null ? 0.016 : clamp(time - lastT, 0, 0.08);
      lastT = time;
      const k = 1 - Math.exp(-5.5 * dt);
      const isCorStar = activeItem.visual.kind === 'star' && getGlobalStarFilter() === 'coronagraph';
      // Coronagraph pull-back: the Sun frames ~3 R_sun vertically (Proba-3 ASPIICS field ~1.1-3 R_sun) so the
      // helmet-streamer cusps and polar plumes fit on screen; other stars keep the original framing.
      const wantDist = targetDist * (isCorStar ? (activeItem.visual.isSun ? 1.95 : 1.46) : 1.0);
      curDist += (wantDist - curDist) * k;
      curAimX += (targetAimX - curAimX) * k;
      curAimY += (targetAimY - curAimY) * k;
      cam.dist = curDist;

      jupMat.uniforms.uTime.value = time;
      earthMat.uniforms.uTime.value = time;
      if (hotJupGroup.visible) {
        hotJupMat.uniforms.uTime.value = time;
        hotJupTail.material.uniforms.uTime.value = time;
      }
      if (starAsset.root.visible) {
        starAsset.body.rotation.y = time * (activeItem.visual.isSun ? 0.036 : 0.022);
        starAsset.bodyMat.uniforms.uIntensity.value = activeItem.visual.isSun ? 0.96 : 0.94;
        starAsset.coronaMat.uniforms.uIntensity.value = getGlobalStarFilter() === 'coronagraph' ? 1.05 : (activeItem.visual.isSun ? 0.78 : 0.74);
        starAsset.update?.(time, camera, height || 1080);
        if (shellOuter.visible) {
          shellMat.uniforms.uTime.value = time;
          shellOuter.rotation.y = time * 0.025;
          shellInner.rotation.y = -time * 0.035;
        }
      }
      if (bhGroup.visible && camera) {
        const rs = activeItem.visual.rsWorld || 0.95;
        bhTiltGroup.updateMatrixWorld(false);
        _invQ.copy(bhTiltGroup.quaternion).invert();
        bhMat.uniforms.uCamLocal.value.copy(camera.position).applyQuaternion(_invQ).divideScalar(rs);
        bhMat.uniforms.uTime.value = time;
        bhJetMat.uniforms.uTime.value = time;
      }
      if (icGroup.visible) {
        gcPts.rotation.y = time * 0.018;
        if (camera) {
          icSprite.lookAt(camera.position);
          icSprite2.visible = false;
        }
      }
      if (radioGroup.visible) radioMat.uniforms.uTime.value = time;
      if (webGroup.visible) webGroup.rotation.y = Math.sin(time * 0.12) * 0.16;
      if (pStarPts.visible) pStarPts.rotation.y = Math.sin(time * 0.08) * 0.05;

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
      for (const rl of refLabels) {
        _proj.copy(rl.pos).project(camera);
        if (!Number.isFinite(_proj.x) || !Number.isFinite(_proj.y) || !Number.isFinite(_proj.z) || _proj.z < -1 || _proj.z > 1) continue;
        const x = (_proj.x * 0.5 + 0.5) * width;
        const y = (-_proj.y * 0.5 + 0.5) * height;
        if (x < 16 || x > width - 356 || y < 60 || y > height - 108) continue;
        out.push({ id: rl.id, name: rl.name, sub: rl.sub, kind: rl.kind, x, y, dist: 1, stopKey: '' });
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
      if ((vkR === 'star' || vkR === 'planet') && dist > heroRulerHalf * 1.05) {
        // Spheres: span the true perspective silhouette (tangent rays in the camera-right plane), not the
        // centre-plane diameter, so the caliper meets the visible limb even when the hero sits off-axis.
        _rD.divideScalar(dist);
        _rRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _rRight.addScaledVector(_rD, -_rRight.dot(_rD)).normalize();
        const sa = heroRulerHalf / dist;
        const ca = Math.sqrt(Math.max(0, 1 - sa * sa));
        _pL.copy(_rE).addScaledVector(_rD, ca * dist).addScaledVector(_rRight, -sa * dist).project(camera);
        _pR.copy(_rE).addScaledVector(_rD, ca * dist).addScaledVector(_rRight, sa * dist).project(camera);
      } else {
        _pL.set(-heroRulerHalf, 0, 0).add(_rC).project(camera);
        _pR.set(heroRulerHalf, 0, 0).add(_rC).project(camera);
      }
      if (!Number.isFinite(_pL.x) || !Number.isFinite(_pR.x)) return null;
      const x0 = (_pL.x * 0.5 + 0.5) * width;
      const x1 = (_pR.x * 0.5 + 0.5) * width;
      const pxW = Math.max(40, Math.min(width - 456, Math.abs(x1 - x0)));
      return {
        pxW,
        span: activeItem.ruler?.span || activeItem.diamLabel,
        mid: activeItem.ruler?.mid || '',
        note: activeItem.ruler?.note || '',
        credit: activeItem.credit || '',
        items: rulerItems
      };
    },
    dispose() {
      clearRefs();
      clearWeb();
    }
  };
}
