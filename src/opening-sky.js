// The montage uses observed relative G fluxes, not a simultaneous sky or
// a timing model. A spot is held at its measured level for legibility.
export const CUTS = [
  [0, 4.7, 'To our eyes, most stars seem unchanged', 'from one night to the next.'],
  [4.95, 4.95, 'For more than a decade, Gaia returned', 'to the same stars, again and again.'],
  [10.2, 3.05, 'Each time, it measured their light.'],
  [13.55, 3.2, 'Some stars shone brighter than before.'],
  [17.05, 4, 'But it was the missing light', 'that drew us in.']
];
export const TITLE = 21.98;
export const END = 27.5;
export const SCORE_RATE = 15.54 / TITLE;
const PROGRESS = 'gaia_opening_seen_v1';

export function offerPrologue(params, storage, reduceMotion) {
  if (params.has('cut') || params.has('edition') || params.get('intro') === '0') return false;
  if (params.get('intro') === '1') return true;
  if (reduceMotion) return false;
  try { return !!storage && storage.getItem(PROGRESS) !== '1'; }
  catch { return false; }
}

export function markPrologueSeen(storage) {
  try { storage?.setItem(PROGRESS, '1'); } catch { /* Replay still works. */ }
}

// Public source IDs stay strings. Times in this table are Gaia visit times
// (BJD TCB minus 2455197.5) and editorial entrance times in seconds.
const visits = new Map([
  ['5236194299339482624', [3163.831, 13.45, 1]],
  ['2946383750160742400', [3326.071, 13.98, 1]],
  ['1997098877126219648', [1789.876, 14.45, 1]],
  ['5889475352109299840', [3167.104, 17.12, -1]],
  ['2990849649654146688', [2134.552, 17.78, -1]],
  ['2198108637988867072', [1929.377, 18.42, -1]]
]);

export function visitFor(id, curves) {
  const cue = visits.get(id), curve = curves?.[id];
  if (!cue || curve?.source_id !== id) return null;
  const [epoch, delay, direction] = cue;
  const i = curve.t_day?.indexOf(epoch);
  if (!(i >= 0) || !curve.marked?.[i]) return null;
  const g = curve.flux_g?.[i];
  if (!Number.isFinite(g) || g <= 0 || direction * (g - 1) <= 0 || (curve.flags?.[i] & 12)) return null;
  return { epoch, delay, g };
}

const rad = Math.PI / 180;
const tilt = 66 * rad;
const sn = Math.sin(tilt), cs = Math.cos(tilt);
// Oblique cylindrical sky projection. Rotate the catalogue before mapping it
// into a rectangle so the main sources stay clear of the type on a phone.
export function openingPoint(l, b) {
  if (!Number.isFinite(l) || !Number.isFinite(b) || Math.abs(b) > 90) return null;
  const longitude = (l - 357) * rad, latitude = b * rad;
  const x = Math.cos(longitude) * Math.cos(latitude);
  const y = Math.sin(longitude) * Math.cos(latitude), z = Math.sin(latitude);
  const u = (Math.atan2(y * cs - z * sn, x) / (Math.PI * 2) - 104 / 360 + 1.5) % 1;
  return [u, .5 - Math.asin(Math.max(-1, Math.min(1, y * sn + z * cs))) / Math.PI];
}

// A monotone display curve for six small highlights. All intensities
// are illustrative. No interpolated point is added to the study data.
export function openingIntensity(g) {
  return Math.min(1, Math.max(.028, .57 * g ** 3.15));
}

// The halo emphasises the direction of a change in relative G flux.
// Its screen radius does not represent a physical stellar diameter.
export function openingHalo(g) {
  return Math.min(2.2, Math.max(.34, g ** 1.30));
}

export function openingScale(width, height, density) {
  return Math.min(density || 1, 2, Math.sqrt(2700000 / Math.max(1, width * height)));
}
