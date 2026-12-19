// Central configuration, verified catalogue constants, and 64-bit galactic coordinate math
// for the standalone Gaia DR4 interactive 3D science documentary.

export const SITE = {
  title: 'When Stars Grow Dark',
  subtitle: 'A Private Search Through Gaia DR4',
  author: 'Created & architected by Fabian Juenemann',
  authorYear: '2026',
  version: 'v1.0.0-stage1-pk1896c',
  doi: '10.5281/zenodo.25384688',
  doiUrl: 'https://doi.org/10.5281/zenodo.25384688',
  conceptDoi: '10.5281/zenodo.25324446',
  conceptDoiUrl: 'https://doi.org/10.5281/zenodo.25324446',
  sha256sums: '8020266ed44f7e7d4351b364447f22358b0ad9dc868e9dd9dbd4143d7a323561',
  pipelineRepo: 'https://github.com/fabian-juenemann/gaia-dr4-dip-candidates',
  doiPlaceholder: 'Zenodo DOI 10.5281/zenodo.25384688 (v1.0.0-stage1-pk1896c)',
  licence: 'CC BY-NC 4.0',
  gaiaLicence: 'CC BY-NC 3.0 IGO',
  gaiaCredit: 'ESA/Gaia/DPAC',
  // Asset roots (relative-friendly; overridden cleanly by build-dist.mjs via "./media/")
  mediaRoot: window.__GAIA_MEDIA_ROOT__ || '/salt-media/scenes/cosmos/',
  matRoot: window.__GAIA_MAT_ROOT__ || '/salt-media/materials/',
  assetRoot: './assets/',
  dataRoot: './data/',
  audioRoot: './audio/'
};

// Release feature switches. Deep Dive (verbatim technical narration cut) is withdrawn for now:
// its mode button, guide-toast button and ?cut=deep deep link stay off until set back to true.
// Setting it back also needs the two-cut sentence in data/methods.json and README.md restored.
export const FEATURES = {
  deepDive: false
};

// Verified constants from Zenodo release v1.0.0 (stage 1, build v1.0.0-stage1-pk1896c)
// README.md, docs/METHODS.md, and docs/HIGHLIGHTS.md.
export const STATS = {
  // Gaia DR4 epoch-photometry span & scan grouping (METHODS.md Section 2)
  missionSpan: 'Jul 2014 to Jan 2020',
  months: 66,
  dayStart: 1666,
  dayEnd: 3672,
  rotationHours: 6,
  twinFovSpacingMin: 106.5,
  opposingFovSpacingMin: 253.5,
  scanGroupDays: 0.20,
  twinFovDeg: 106.5,

  // Verified ESA bulk-data & pipeline scale (METHODS.md Section 1)
  gaiaSourceRows: 2_000_033_276,
  gaiaSourceFiles: 2_813,
  epochPhotFiles: 33_470,
  epochPhotTb: 7.075,
  healpixRegions: 1_788,
  publicFiles: 11,
  suite1893Passed: 10_790,
  suite1893Skipped: 146,
  suite1893Failed: 0,

  // Compute infrastructure (20 parallel Spot shards plus 3 persistent control machines)
  cloudShardsParallel: 20,

  // Stage 1: frozen Zenodo release v1.0.0 (build v1.0.0-stage1-pk1896c)
  rawV1Hits: 1_204_349,
  v21Flagged: 41_722,
  v1Added: 3_437,
  fixedRoster: 4_382,
  fixedRosterCampaignOnly: 1_162,
  fixedRosterOutsideCampaign: 16,
  excludedNoHitEntries: 10_059,
  runList: 46_337,
  runlist: 46_337,
  table01Rows: 17_929,
  eventTransits: 155_610,
  artefactTests: 278_022,
  periodSources: 35_495,
  tierA: 714,
  tierATotal: 714,
  tierAComplete: 610,
  tierAPartial: 104,
  tierATest4Only: 500,
  tierAGaiaBinary: 675,
  tierAVsxOnly: 12,
  tierAUnknown: 27,
  tierB: 13_628,
  singleEvent: 27_032,
  notADip: 4_300,
  unclassified: 663,

  // Exploratory two-model visual screening & pixel audit (pk1895)
  tiefCore: 1_535,
  twoModelScreened: 1_914,
  benchmarkStars: 1,
  walkableTotal: 1_915,
  unpub1281: 1_281,
  known633: 633,
  shortlist575: 575,
  shortlist311: 311,
  shortlist264: 264,
  bothWorth435: 435,
  noFlag417: 417,
  clean410: 410,
  defaultUnion426: 426,
  showcase50: 50,
  highlightCases: 50,
  shortlist: 575,
  shortlistTotal: 575,
  shortlistUnusual: 237,
  shortlistEclipseLike: 74,
  pixelAudited: 217,
  pixelClean: 27,
  pixelCaveat: 176,
  pixelArtefact: 14,
  artefacts185: 185,
  acc106: 106,
  uninspectedLiftedLt2: 2_374,

  // Legacy caller aliases retained for scene-cosmic.js compatibility
  followCore: 1_535,
  followAfterSimbad: 1_513,
  followStay: 1_066,
  followWorthCloser: 609,
  publicFilesLoaded: 320,
  atlasChecked: 51,
  atlasQueued: 8,
  atlasNotSubmitted: 1_476,
  atlasWithinHalfDay: 5,
  atlasLowWithinHalfDay: 2,
  atlasInShortlist: 12
};

// ESA-inspired restrained palette (obsidian, ivory, warm gold, ice cyan, dust amber)
export const PALETTE = {
  bg: '#04060a',
  ivory: '#f2f0ea',
  gold: '#e8c47a',
  // Kapton MLI foil gold: reserved for dip candidates and Gaia's own hardware / beams
  kaptonCore: '#f5c451',
  kaptonMid: '#e5a72c',
  kaptonGlint: '#fbe399',
  amber: '#d98a4e',
  ice: '#8ec8f6',
  rose: '#d97b73',
  sage: '#7ec4a8',
  muted: '#8d96a6',
  slate: '#4e5a6e'
};

// Galactic coordinate conventions synchronized with saltkit/engine/galaxy.js:
// - Galaxy radius = 1.0 unit = 50,000 ly
// - Sun sits at (+SOLAR_X, +SOLAR_Y, 0) = (+0.53, +0.0013, 0) (~26,500 ly from Galactic Center)
// - l = 0 deg points from Sun toward Galactic Center (-X)
// - b = +90 deg points toward Galactic North (+Y)
// - l = 90 deg (Cygnus) points toward +Z (left when facing GC with North up)
export const GALAXY_RADIUS_LY = 50_000;
export const SOLAR_X = 0.53;
export const SOLAR_Y = 0.0013;
export const SOLAR_Z = 0.0;
export const SUN_TO_GC_LY = SOLAR_X * GALAXY_RADIUS_LY; // 26,500 ly
export const LY_PER_PC = 3.261563777;
export const KM_PER_AU = 149_597_870.7;
export const KM_PER_LY = 9.4607304725808e12;
export const KM_PER_SEC_C = 299_792.458;
export const DEG2RAD = Math.PI / 180;

// Gaia epoch offset: BJD(TCB) - 2455197.5 (2010-01-01T00:00:00Z, approximately)
export const GAIA_EPOCH_MS = Date.UTC(2010, 0, 1, 0, 0, 0);

/** Convert (raDeg, decDeg) ICRS J2000 -> Galactic (lDeg, bDeg) using Hipparcos/IAU rotation matrix. */
export function equToGal(raDeg, decDeg) {
  const ra = raDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const ca = Math.cos(dec);
  const x = ca * Math.cos(ra);
  const y = ca * Math.sin(ra);
  const z = Math.sin(dec);
  // Standard ICRS -> Galactic matrix (ESA Hipparcos Vol. 1, Eq. 1.5.11)
  const gx = -0.0548755604 * x - 0.8734370902 * y - 0.4838350155 * z;
  const gy =  0.4941094279 * x - 0.4448296300 * y + 0.7469822445 * z;
  const gz = -0.8676661490 * x - 0.1980763734 * y + 0.4559837762 * z;
  const b = Math.asin(Math.max(-1, Math.min(1, gz))) / DEG2RAD;
  let l = Math.atan2(gy, gx) / DEG2RAD;
  if (l < 0) l += 360;
  return [l, b];
}

/**
 * Convert Galactic (lDeg, bDeg, distLy) -> 64-bit Galactocentric coordinates in galaxy units (1 unit = 50,000 ly).
 * Writes into `out` [x, y, z].
 */
export function galToGalaxyUnits(lDeg, bDeg, distLy, out = [0, 0, 0]) {
  const l = lDeg * DEG2RAD;
  const b = bDeg * DEG2RAD;
  const r = distLy / GALAXY_RADIUS_LY;
  const cb = Math.cos(b);
  out[0] = SOLAR_X - r * cb * Math.cos(l);
  out[1] = SOLAR_Y + r * Math.sin(b);
  out[2] = SOLAR_Z + r * cb * Math.sin(l);
  return out;
}

/** Convert Galactic (lDeg, bDeg, distLy) -> Sun-centered Cartesian in light-years. */
export function galToSunLy(lDeg, bDeg, distLy, out = [0, 0, 0]) {
  const l = lDeg * DEG2RAD;
  const b = bDeg * DEG2RAD;
  const cb = Math.cos(b);
  out[0] = -distLy * cb * Math.cos(l);
  out[1] =  distLy * Math.sin(b);
  out[2] =  distLy * cb * Math.sin(l);
  return out;
}

/** Convert Gaia BP-RP colour index to a physically plausible linear sRGB-ish display star tint [r, g, b]. */
export function bpRpToRgb(bpRp) {
  const c = Number.isFinite(bpRp) ? Math.max(-0.4, Math.min(3.4, bpRp)) : 0.9;
  // Smooth spline through O/B (-0.3) -> A (0.1) -> F (0.55) -> G (0.82) -> K (1.45) -> M (2.8)
  const stops = [
    [-0.40, [0.52, 0.72, 1.00]],
    [-0.10, [0.72, 0.85, 1.00]],
    [ 0.15, [0.88, 0.94, 1.00]],
    [ 0.50, [0.99, 0.96, 0.88]],
    [ 0.82, [1.00, 0.90, 0.68]],
    [ 1.25, [1.00, 0.72, 0.38]],
    [ 1.85, [1.00, 0.49, 0.21]],
    [ 2.55, [0.94, 0.30, 0.16]],
    [ 3.40, [0.82, 0.18, 0.14]]
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [c0, a] = stops[i];
    const [c1, b] = stops[i + 1];
    if (c <= c1) {
      const t = (c - c0) / (c1 - c0);
      return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t
      ];
    }
  }
  return stops[stops.length - 1][1];
}

/** Format physical speed (in km/s) cleanly across 16 orders of magnitude. */
export function formatSpeed(kmPerSec) {
  const v = Math.abs(kmPerSec);
  if (!Number.isFinite(v) || v < 0.05) return '0.0 km/s';
  if (v < 1_000) return `${v.toFixed(v < 10 ? 1 : 0)} km/s`;
  if (v < 30_000) return `${Math.round(v).toLocaleString('en-US')} km/s`;
  const c = v / KM_PER_SEC_C;
  if (c < 200) return `${c < 10 ? c.toFixed(2) : c.toFixed(1)} c`;
  const au = v / KM_PER_AU;
  if (au < 2_500) return `${au < 10 ? au.toFixed(2) : Math.round(au).toLocaleString('en-US')} AU/s`;
  const ly = v / KM_PER_LY;
  if (ly < 1_000) return `${ly < 10 ? ly.toFixed(2) : ly < 100 ? ly.toFixed(1) : Math.round(ly).toLocaleString('en-US')} ly/s`;
  const kly = ly / 1_000;
  if (kly < 1_000) return `${kly < 10 ? kly.toFixed(2) : kly < 100 ? kly.toFixed(1) : Math.round(kly).toLocaleString('en-US')} kly/s`;
  const mly = kly / 1_000;
  return `${mly < 10 ? mly.toFixed(2) : mly.toFixed(1)} Mly/s`;
}

/** Format physical distance (in km) cleanly from orbit to cosmic web. */
export function formatDistance(km) {
  const d = Math.abs(km);
  if (!Number.isFinite(d) || d < 1) return '< 1 km';
  if (d < 1_000_000) return `${Math.round(d).toLocaleString('en-US')} km`;
  if (d < 10_000_000) return `${(d / 1_000_000).toFixed(2)}M km`;
  const au = d / KM_PER_AU;
  if (au < 5_000) return `${au < 10 ? au.toFixed(2) : au < 100 ? au.toFixed(1) : Math.round(au).toLocaleString('en-US')} AU`;
  const ly = d / KM_PER_LY;
  if (ly < 1_000) return `${ly < 10 ? ly.toFixed(2) : ly < 100 ? ly.toFixed(1) : Math.round(ly).toLocaleString('en-US')} ly`;
  const kly = ly / 1_000;
  if (kly < 1_000) return `${kly < 10 ? kly.toFixed(2) : kly < 100 ? kly.toFixed(1) : Math.round(kly).toLocaleString('en-US')} kly`;
  const mly = kly / 1_000;
  return `${mly < 10 ? mly.toFixed(2) : Math.round(mly).toLocaleString('en-US')} Mly`;
}

/** Format Gaia time (BJD - 2455197.5) as "Jan 2015" or "2015-01-12". */
export function formatGaiaDate(tDay, full = false) {
  if (!Number.isFinite(tDay)) return '';
  const d = new Date(GAIA_EPOCH_MS + tDay * 86_400_000);
  if (full) return d.toISOString().slice(0, 10);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export function fmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}
