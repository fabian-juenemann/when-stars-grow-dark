// The montage uses measured changes in brightness, not a simultaneous sky or
// a timing model. A star is held at its measured level for legibility.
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

/** The stars that change during the words, all over the sky and close around the text. Each one changes by its own
 * strongest measured change, first the brighter ones, then the fainter ones, from the middle outwards. */
export function openingAccents(stars, most = { brighter: 36, fainter: 72 }) {
  const pools = { brighter: [], fainter: [] };
  for (const s of stars || []) {
    const point = openingPoint(s.gal_l, s.gal_b), change = Math.abs(s.g_depth);
    if (!point || !Number.isFinite(s.g_depth) || s.is_artefact || s.cause_kind === 'measurement') continue;
    const [x, y] = point, up = s.event_sign === 'brightening';
    if ((!up && s.event_sign !== 'dip') || change < (up ? .1 : .2) || (!up && change >= 1)) continue;
    // The lines of text stay free, and so does the very edge.
    if ((Math.abs(x - .5) < .3 && Math.abs(y - .5) < .085) || x < .02 || x > .98 || y < .03 || y > .97) continue;
    pools[up ? 'brighter' : 'fainter'].push({ star: s, x, y, g: up ? 1 + change : 1 - change, change });
  }
  const out = [];
  for (const [kind, first, spread] of [['brighter', 13.55, 1.5], ['fainter', 17.1, 2.1]]) {
    let left = most[kind];
    for (const spot of pools[kind].sort((a, b) => b.change - a.change)) {
      if (!left) break;
      if (out.some(o => Math.hypot((o.x - spot.x) * 1.7, o.y - spot.y) < .055)) continue;
      const away = Math.min(1, Math.hypot((spot.x - .5) * 1.7, spot.y - .5));
      out.push({ ...spot, delay: first + spread * away }); left--;
    }
  }
  return out;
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

// A monotone display curve for the changing stars. All intensities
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
