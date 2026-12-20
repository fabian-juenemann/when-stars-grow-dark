// Native Planck PR3 SMICA temperature fluctuations. The parent is wholly
// inside the northern polar part of HEALPix face zero in Galactic coordinates.
const NSIDE = 2048;
const PARENT_NSIDE = 16;
const PARENT = 240;
const SIDE = NSIDE / PARENT_NSIDE;
const COUNT = SIDE * SIDE;
const FIRST = PARENT * COUNT;
const BASE = 12 * SIDE;
const RAD = Math.PI / 180;
const LIMIT = 450;
const SOURCE = 'https://irsa.ipac.caltech.edu/data/Planck/release_3/';

// Coordinates in the native face, with integer values at cell boundaries.
// The polar ring variable runs from 768 to 1024 across this field.
function skyAt(u, v) {
  const ring = 2 * NSIDE - u - v;
  return {
    lDeg: 45 * (1 + (u - v) / ring),
    bDeg: Math.asin(1 - ring * ring / (3 * NSIDE * NSIDE)) / RAD
  };
}

const centre = skyAt(BASE + SIDE / 2, BASE + SIDE / 2);
const l = centre.lDeg * RAD, b = centre.bDeg * RAD;
export const PLANCK_FIELD = Object.freeze({
  side: SIDE, nside: NSIDE, parentNside: PARENT_NSIDE, parent: PARENT, firstNested: FIRST,
  ...centre,
  direction: Object.freeze([-Math.cos(b) * Math.cos(l), Math.sin(b), Math.cos(b) * Math.sin(l)]),
  pixelArcmin: Math.sqrt(Math.PI / 3) * 60 / (NSIDE * RAD),
  fwhmArcmin: 5, colourLimit: LIMIT, maskedCount: 0,
  asset: 'cosmos/planck-smica-240.bin',
  sha256: '1225cafc030cc6c86bc42d596bde47855d3e1582aa7e76160f576ca0ca45a844',
  source: SOURCE + 'all-sky-maps/maps/component-maps/cmb/COM_CMB_IQU-smica_2048_R3.00_full.fits',
  sourcePage: SOURCE + 'all-sky-maps/previews/COM_CMB_IQU-smica_2048_R3.00_full/index.html',
  commonMask: SOURCE + 'ancillary-data/masks/COM_Mask_CMB-common-Mask-Int_2048_R3.00.fits',
  inpaintingMask: SOURCE + 'ancillary-data/masks/COM_Mask_CMB-Inpainting-Mask-Int_2048_R3.00.fits',
  paper: 'https://doi.org/10.1051/0004-6361/201833881',
  credit: 'ESA, Planck Collaboration',
  terms: 'https://www.cosmos.esa.int/web/esdc/terms-and-conditions',
  licence: 'https://creativecommons.org/licenses/by-nc/3.0/igo/'
});

const valid = k => Number.isFinite(k) && Math.abs(k) < 1;

/** Read the exact little-endian float32 values in K_CMB, independent of host byte order. */
export function decodePlanckField(buffer) {
  const data = ArrayBuffer.isView(buffer)
    ? new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    : new DataView(buffer);
  if (data.byteLength !== COUNT * 4) throw new RangeError('Unexpected Planck field size');
  const field = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const k = data.getFloat32(4 * i, true);
    if (!valid(k)) throw new Error('Invalid Planck temperature fluctuation');
    field[i] = k;
  }
  return field;
}

/** Fetch only the local 64 KiB asset. The reader needs no archive connection. */
export async function loadPlanckField(assetRoot = './assets/', { signal } = {}) {
  const root = String(assetRoot);
  const response = await fetch(root + (root.endsWith('/') ? '' : '/') + PLANCK_FIELD.asset, { signal });
  if (!response.ok) throw new Error('Planck temperature field unavailable');
  const data = await response.arrayBuffer();
  const field = decodePlanckField(data);
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', data));
    const hex = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    if (hex !== PLANCK_FIELD.sha256) throw new Error('Unexpected Planck field checksum');
  }
  signal?.throwIfAborted?.();
  return field;
}

function spread(bits) {
  let word = 0;
  for (let i = 0; i < 7; i++) word |= ((bits >> i) & 1) << (2 * i);
  return word;
}

/** Integer raster coordinates start at the top left. Galactic north is at the top right. */
export function planckSample(field, x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= SIDE || y >= SIDE) return null;
  if (!(field instanceof Float32Array) || field.length !== COUNT) return null;
  const u = SIDE - 1 - y, v = x;
  const index = y * SIDE + x;
  const nested = FIRST + (spread(u) | (spread(v) << 1));
  // The packer requires both confidence masks and both inpainting masks
  // to accept every cell. Never report a corrupted sample as a temperature.
  const k = field[index], masked = !valid(k);
  return {
    x, y, index, nested, ...skyAt(BASE + u + 0.5, BASE + v + 0.5),
    kelvin: masked ? null : k, microK: masked ? null : 1e6 * k, masked
  };
}

// Keep exact HEALPix edges stable across the trigonometric round trip.
function cell(value) {
  const edge = Math.round(value);
  if (Math.abs(value - edge) >= 1e-10) return Math.floor(value);
  return edge === 0 ? 0 : edge;
}

/** Locate the native pixel containing a Galactic direction, or null outside the field. */
export function planckPixel(lDeg, bDeg) {
  if (!Number.isFinite(lDeg) || !Number.isFinite(bDeg) || bDeg < 0 || bDeg > 90) return null;
  const longitude = ((lDeg % 360) + 360) % 360;
  if (longitude >= 90) return null;
  const ring = NSIDE * Math.sqrt(3 * (1 - Math.sin(bDeg * RAD)));
  const azimuth = longitude / 45 - 1;
  const u = cell(NSIDE - BASE - 0.5 * ring * (1 - azimuth));
  const v = cell(NSIDE - BASE - 0.5 * ring * (1 + azimuth));
  if (u < 0 || u >= SIDE || v < 0 || v >= SIDE) return null;
  return { x: v, y: SIDE - 1 - u };
}

// Custom diverging sRGB palette at equally spaced temperature intervals.
// Only the colour is bounded. The native samples are never rescaled.
const COLOURS = [
  [11, 24, 69], [18, 59, 129], [34, 112, 177], [107, 187, 219],
  [245, 242, 217],
  [255, 190, 96], [232, 111, 45], [178, 51, 35], [95, 17, 36]
];

/** Return an RGB triplet for a temperature difference in microkelvin. */
export function planckColour(microK, out = [0, 0, 0]) {
  if (!Number.isFinite(microK)) return null;
  const last = COLOURS.length - 1;
  const pos = (1 + Math.max(-1, Math.min(1, microK / LIMIT))) * last / 2;
  const i = Math.min(last - 1, Math.floor(pos));
  for (let c = 0; c < 3; c++) {
    const a = COLOURS[i][c];
    out[c] = Math.round(a + (COLOURS[i + 1][c] - a) * (pos - i));
  }
  return out;
}
