// One destination at a time, in the unshifted survey frame. See CLUSTERS.md,
// DESI.md and 2MRS-SHAPES.md. An id identifies a row in these releases.
// Different rows can point at the same galaxy or share packed coordinates.
const UNIT = 600 / 32767;
const LOG_SCALE = Math.log(46500 / 54) / 500;
const HUBBLE_MLY = (299792.458 / 67.4) * 3.26156378;
const ARCSEC_RAD = Math.PI / (180 * 3600);
const RGAL_WORDS = 97319 * 4;
const SOURCES = ['Cosmicflows-4', '2MRS', '6dFGS', 'SDSS', 'SDSS', 'DESI DR1 BGS Bright'];

// Reproducible with scripts/test-galaxy-record.mjs --catalogues.
// RGAL v2, 2MRS order tag 0x33078326. The 188 entries below match
// only after applying D' = 54 + .28 (D - 54). An angular cut alone
// would also affect unadjusted neighbours. Bit 0 starts at row 72527.
const VIRGO_MASK = new Uint32Array([
  0x4a110009, 0x2f2882b2, 0x6776212c, 0x2cffdbfd, 0xbf737e5d, 0x7175d3d7,
  0xb6771bfa, 0xcfa4bafb, 0xbcfcbc2b, 0x4023c5b9, 0x95073801
]);

// Huchra et al. (2012), Table A8, class -9 groups QSOs and active nuclei.
// https://arxiv.org/pdf/1108.0669#page=38
// These rows remain identifiable without the optional M2SH file. The old
// early-type bit cannot distinguish an active nucleus from an elliptical.
const ACTIVE = new Set([
  2522, 6994, 7244, 7819, 8437, 14861, 15190, 17553, 18590, 19113, 20633, 22206,
  22429, 22657, 22942, 24258, 24850, 29528, 30358, 35879, 39924, 40502, 41265
]);

// Huchra et al. (2012), arXiv:1108.0669, Table A8. Codes 19, 98 and 99
// carry no usable morphology. M2SH does not preserve the bar suffix.
const TYPES = {
  '-7': 'Unclassified elliptical', '-6': 'Compact elliptical', '-5': 'Elliptical',
  '-4': 'E/S0', '-3': 'S0-', '-2': 'S0', '-1': 'S0+', 0: 'S0/a',
  1: 'Sa', 2: 'Sab', 3: 'Sb', 4: 'Sbc', 5: 'Sc', 6: 'Scd', 7: 'Sd', 8: 'Sdm',
  9: 'Sm', 10: 'Irregular', 11: 'Compact irregular or H II region', 15: 'Peculiar',
  16: 'Irregular II', 20: 'Unspecified spiral'
};

export function surveyName(row){
  if(row.nucleus)return row.nucleus==='quasar'?'Quasar':'Active nucleus';
  return row.family==='elliptical'?'Elliptical galaxy':row.family==='lenticular'?'Lenticular galaxy':
    row.family==='spiral'?'Spiral galaxy':row.family==='irregular'?'Irregular galaxy':'Galaxy';
}

// Picking accepts all valid source classes including nuclei. The arrays
// are the decoded catalogue positions without their binary headers.
export function isSurveyTarget(catalogue, index, records) {
  const stride = catalogue === 'RGAL' ? 4 : catalogue === 'DESI' ? 3 : 0;
  if (!stride || !(records instanceof Int16Array) || records.length % stride ||
      !Number.isInteger(index) || index < 0 || index >= records.length / stride) return false;
  const i = index * stride;
  const x = records[i], y = records[i + 1], z = records[i + 2];
  if (!(x | y | z) || x * x + y * y + z * z > 32767 * 32767) return false;
  if (stride === 3) return true;
  const flags = records[i + 3] & 255;
  return flags <= 4 || flags === 129;
}

function isActive(index, records, shapes) {
  if (records.length === RGAL_WORDS && (records[4 * index + 3] & 128) && ACTIVE.has(index)) return true;
  return shapes instanceof Uint8Array && shapes.length === records.length && shapes[4 * index + 3] === 247;
}

// This is the catalogue classification filter for galaxy models. It is
// independent of whether the source can be selected as a destination.
export function isGalaxyRecord(catalogue, index, records, shapes = null) {
  if (!isSurveyTarget(catalogue, index, records)) return false;
  if (catalogue === 'DESI') return true;
  const kind = records[index * 4 + 3] & 7;
  return kind !== 4 && (kind !== 1 || !isActive(index, records, shapes));
}

// Invert Hogg (1999), equations 14 and 15, using the map's flat matter and
// Lambda model. Three Newton steps, each with a six-point Gauss rule, cover
// the full 2MRS, 6dFGS and DESI ranges. The result is a redshift estimate.
function inverseExpansion(z) {
  return 1 / Math.sqrt(.315 * (1 + z) ** 3 + .685);
}

function estimateRedshift(distanceMly) {
  const x = distanceMly / HUBBLE_MLY;
  let z = x + .23625 * x * x;
  for (let i = 0; i < 3; i++) {
    const h = z * .5;
    const a = h * .2386191860831969, b = h * .6612093864662645, c = h * .9324695142031521;
    const path = h * (
      .4679139345726910 * (inverseExpansion(h - a) + inverseExpansion(h + a)) +
      .3607615730481386 * (inverseExpansion(h - b) + inverseExpansion(h + b)) +
      .1713244923791704 * (inverseExpansion(h - c) + inverseExpansion(h + c)));
    z -= (path - x) / inverseExpansion(z);
  }
  return z;
}

// Same pole, signs and oblate reconstruction as survey-field.js. The observed
// ratio and angle constrain only one projection. The choice of near side and
// intrinsic thickness are illustrative. No fitted angle means no fitted axis.
function orient(target, dx, dy, dz) {
  const { axisRatio: q, paDeg, type } = target;
  if (q === null || paDeg === null) return;
  const ex = .4559837762 * dz - .7469822445 * dy;
  const ey = .7469822445 * dx - .4838350155 * dz;
  const ez = .4838350155 * dy - .4559837762 * dx;
  const norm = Math.hypot(ex, ey, ez);
  if (norm < 1e-10) return;
  const theta = paDeg * Math.PI / 180;
  const a = Math.cos(theta) / norm, b = Math.sin(theta) / norm;
  const x = (dy * ez - dz * ey) * a + ex * b;
  const y = (dz * ex - dx * ez) * a + ey * b;
  const z = (dx * ey - dy * ex) * a + ez * b;
  const q0 = Math.min(q, type !== null && type >= -7 && type <= -4 ? .57
    : type !== null && type >= -3 && type <= 0 ? .25 : .16);
  const cos = Math.sqrt(Math.max(0, (q * q - q0 * q0) / (1 - q0 * q0)));
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  target.major = { x, y, z };
  target.normal = {
    x: dx * cos + (y * dz - z * dy) * sin,
    y: dy * cos + (z * dx - x * dz) * sin,
    z: dz * cos + (x * dy - y * dx) * sin
  };
  target.thickness = q0;
}

/**
 * Decode a zero-based row from decoded RGAL or DESI positions. Optional
 * shapes and ks are aligned with RGAL and contain four and three bytes
 * per full catalogue row respectively. Missing measurements stay null.
 * x, y, z and radius use compressed scene units. The two distances are
 * estimates in Mly. diameterLy refers only to the Ks 20 mag/arcsec² isophote.
 */
export function galaxyRecord(catalogue, index, records, shapes = null, ks = null) {
  if (!isSurveyTarget(catalogue, index, records)) return null;
  const desi = catalogue === 'DESI';
  const i = index * (desi ? 3 : 4);
  const kind = desi ? 5 : records[i + 3] & 7;
  const nucleus = kind === 4 ? 'quasar' : kind === 1 && isActive(index, records, shapes) ? 'active' : null;
  const x = records[i] * UNIT, y = records[i + 1] * UNIT, z = records[i + 2] * UNIT;
  const range = Math.hypot(x, y, z);
  const mapDistanceMly = range < 60 ? 54 * (range / 60) ** (1 / .55) : 54 * Math.exp((range - 60) * LOG_SCALE);
  const bit = index - 72527;
  const adjusted = !nucleus && kind === 1 && records.length === RGAL_WORDS && bit >= 0 && bit < 352 &&
    !!(VIRGO_MASK[bit >>> 5] & (1 << (bit & 31)));
  const distanceMly = adjusted ? 54 + (mapDistanceMly - 54) / .28 : mapDistanceMly;
  if (!(distanceMly > 0)) return null;
  // SDSS publishes separate classifications, redshifts and warning flags.
  // https://www.sdss4.org/dr17/spectro/catalogs/
  // RGAL retains only the source category and display position for these
  // entries. Treat both classes of nucleus as map locations with no fitted z.
  const distanceKind = kind === 0 ? 'distance-modulus' : kind === 3 || nucleus ? 'survey-map'
    : adjusted ? 'virgo-adjusted' : 'comoving';
  const redshift = (distanceKind === 'comoving' || adjusted) && distanceMly <= 6000
    ? estimateRedshift(distanceMly) : null;
  const target = {
    id: catalogue + ':' + index, catalogue, index, kind, source: SOURCES[kind], nucleus,
    seed: index + 1 + (desi ? 0x10000000 : 0),
    x, y, z, mapDistanceMly, distanceMly, distanceKind, redshift,
    radius: null, diameterLy: null, semiMajorArcsec: null, axisRatio: null, paDeg: null,
    type: nucleus === 'active' ? -9 : null,
    morphology: nucleus === 'active' ? 'Quasar or active nucleus' : nucleus === 'quasar' ? 'Quasar' : null,
    family: null, early: null,
    major: null, normal: null, thickness: null, ksMag: null, ksError: null
  };
  if (kind !== 1) return target;

  if (ks instanceof Uint8Array && ks.length === records.length / 4 * 3) {
    const j = index * 3;
    const m = ks[j] | ks[j + 1] << 8;
    if (m > 0 && m < 65535) {
      target.ksMag = m / 1000;
      if (ks[j + 2] > 0 && ks[j + 2] < 255) target.ksError = ks[j + 2] / 1000;
    }
  }
  // 2MRS Ks measures the combined aperture, without a separate nuclear
  // flux or a resolved host. Do not turn its light profile into a host model.
  // https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html
  if (nucleus || !(shapes instanceof Uint8Array) || shapes.length !== records.length) return target;
  const log = shapes[i], ratio = shapes[i + 1], angle = shapes[i + 2], code = shapes[i + 3];
  if (log === 255 && ratio === 255 && angle === 255 && code === 255) return target;
  if (log < 255) {
    const a = 10 ** (log / 64);
    target.semiMajorArcsec = a;
    target.radius = range * a * ARCSEC_RAD;
    // Angular diameter distance equals D_C / (1 + z) in this flat model.
    // Peculiar velocities can dominate the estimate for nearby galaxies.
    if (redshift !== null) target.diameterLy = 2e6 * a * ARCSEC_RAD * distanceMly / (1 + redshift);
  }
  if (ratio > 0 && ratio < 255) target.axisRatio = Math.max(.1, ratio / 254);
  if (angle < 255) target.paDeg = angle * 180 / 254;
  const type = code === 127 ? null : code > 127 ? code - 256 : code;
  target.type = type;
  target.morphology = TYPES[type] ?? null;
  if (type !== null && type >= -7 && type <= 0) {
    target.family = type <= -5 ? 'elliptical' : 'lenticular';
    target.early = true;
  } else if ((type >= 1 && type <= 9) || type === 20) {
    target.family = 'spiral';
    target.early = false;
  } else if (type === 10 || type === 11 || type === 16) {
    target.family = 'irregular';
    target.early = false;
  }
  orient(target, x / range, y / range, z / range);
  return target;
}
