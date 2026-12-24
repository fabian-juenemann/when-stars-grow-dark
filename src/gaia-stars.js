// Real stars of the Gaia DR4 main catalogue, packed by scripts/pack-gaia-stars.mjs. Source, rule and limits: STAR-POSITIONS.md.
// 9 bytes for each star: Galactic longitude and latitude, distance, luminosity, colour and reddening by dust.

import { isActiveNucleus } from './stellar-surface.js';

const LY_IN_PC = 3.261563777;
// Absolute G magnitude of the Sun, Casagrande & VandenBerg 2018.
const SUN_G = 4.67;
/** Turns the file into places relative to the Sun, with a colour and a luminosity for each star. unitLy: light years in one unit of the map. */
export function readGaiaStars(buffer, tint, { unitLy, limit = Infinity }) {
  const head = new DataView(buffer);
  if (String.fromCharCode(...new Uint8Array(buffer, 0, 4)) !== 'GSTR' || head.getUint32(4, true) !== 1) throw Error('Not a file of Gaia stars');
  const all = head.getUint32(8, true);
  if (!all || buffer.byteLength !== 32 + 9 * all) throw Error('The file of Gaia stars is incomplete');
  const [near, far, brightest, faintest] = [12, 16, 20, 24].map(at => head.getFloat32(at, true));
  const [bluest, reddest, mostDust] = [28, 29, 30].map(at => head.getInt8(at)), error = head.getUint8(31);
  if (!error) throw Error('The file does not say how exact its distances are');
  // The most luminous stars come first. A small screen can stop early and keeps them.
  const count = Math.min(all, limit);
  const l = new Uint16Array(buffer, 32, all), b = new Uint16Array(buffer, 32 + 2 * all, all), depth = new Uint16Array(buffer, 32 + 4 * all, all);
  const M = new Uint8Array(buffer, 32 + 6 * all, all), colour = new Uint8Array(buffer, 32 + 7 * all, all), dust = new Uint8Array(buffer, 32 + 8 * all, all);
  const place = new Float32Array(3 * count), light = new Uint8Array(4 * count);
  const stretch = Math.log(far / near);
  let deepest = 0;
  for (let i = 0; i < count; i++) {
    const lon = l[i] / 32768 * Math.PI, lat = (b[i] / 65535 - .5) * Math.PI;
    if (depth[i] > deepest) deepest = depth[i];
    const d = near * Math.exp(depth[i] / 65535 * stretch) / unitLy, flat = d * Math.cos(lat);
    // From the Sun, the centre of the Galaxy lies towards negative X, longitude 90 towards positive Z, north towards positive Y.
    place[3 * i] = -flat * Math.cos(lon);
    place[3 * i + 1] = d * Math.sin(lat);
    place[3 * i + 2] = flat * Math.sin(lon);
    // Dust reddens a star on its way to Gaia. The published reddening is taken off again: this is the colour of the star itself.
    const own = bluest + colour[i] / 255 * (reddest - bluest) - dust[i] / 255 * mostDust;
    const rgb = tint(own);
    for (let k = 0; k < 3; k++) light[4 * i + k] = Math.round(255 * Math.min(1, Math.max(0, rgb[k])));
    light[4 * i + 3] = M[i];
  }
  // The rule in plain words: every star read here gives at least this many times the light of the Sun. The file rounds
  // magnitudes, by at most 2.5 per cent of the light.
  const last = brightest + M[count - 1] / 255 * (faintest - brightest);
  // Two lengths for the label, in light years: no distance is more uncertain than `within`, and no star is farther than `farthest`.
  const within = Math.ceil(error * LY_IN_PC / 10) * 10, farthest = Math.ceil(near * Math.exp(deepest / 65535 * stretch) / 100) * 100;
  return { all, count, place, light, brightest, faintest, within, farthest, times: Math.floor(1.025 * 10 ** ((SUN_G - last) / 2.5) / 100) * 100 };
}

/**
 * All checked stars of the study, packed by scripts/pack-study-stars.mjs from the answer of the Gaia archive.
 * The first `placed` stars have a measured distance: place holds them relative to the Sun, like the stars above.
 * The rest have only a measured direction. place then holds a vector of length 1: it belongs to a sky, not to a map.
 * light: colour from BP minus RP (white without one), then the brightness G between g[0] and g[1].
 */
export function readStudyStars(buffer, tint, { unitLy }) {
  const head = new DataView(buffer);
  if (String.fromCharCode(...new Uint8Array(buffer, 0, 4)) !== 'GSTD' || head.getUint32(4, true) !== 2) throw Error('Not a file of study stars');
  const count = head.getUint32(8, true), placed = head.getUint32(12, true);
  if (!count || placed > count || buffer.byteLength !== 32 + 8 * count + 2 * placed) throw Error('The file of study stars is incomplete');
  const near = head.getFloat32(16, true), stretch = Math.log(head.getFloat32(20, true) / near), g = [head.getInt8(24), head.getInt8(25)], blue = head.getInt8(26), red = head.getInt8(27);
  const short = (at, n) => new Uint16Array(buffer, at, n), bytes = k => new Uint8Array(buffer, 32 + 4 * count + 2 * placed + k * count, count);
  const l = short(32, count), b = short(32 + 2 * count, count), depth = short(32 + 4 * count, placed), mag = bytes(0), colour = bytes(1), kind = bytes(2), flags = bytes(3);
  const place = new Float32Array(3 * count), light = new Uint8Array(4 * count);
  for (let i = 0; i < count; i++) {
    const lon = l[i] / 32768 * Math.PI, lat = (b[i] / 65535 - .5) * Math.PI, d = i < placed ? near * Math.exp(depth[i] / 65535 * stretch) * LY_IN_PC / unitLy : 1, flat = d * Math.cos(lat);
    place[3 * i] = -flat * Math.cos(lon); place[3 * i + 1] = d * Math.sin(lat); place[3 * i + 2] = flat * Math.sin(lon);
    const rgb = colour[i] === 255 ? [1, 1, 1] : tint(blue + colour[i] / 254 * (red - blue));
    for (let k = 0; k < 3; k++) light[4 * i + k] = Math.round(255 * Math.min(1, Math.max(0, rgb[k])));
    light[4 * i + 3] = mag[i];
  }
  return { count, placed, place, light, g, blue, red, mag, colour, kind, flags };
}
/** Marks in `kind`, above the class of the study in the lowest three bits: a star to visit, distance to 10 per cent, already known to change. */
export const MARK = { visit: 8, good: 16, known: 32 };
/** Is the parallax at least five times its error? */
export const sureParallax = star => (Number.isFinite(star.parallax_snr) ? star.parallax_snr : star.parallax_error > 0 ? star.parallax / star.parallax_error : 0) >= 5;
/** Is a distance from a model of the star's light good enough for a place? Not without a sure parallax, and not for a source that may lie outside the Milky Way or moves in a way the model does not know. */
export const sureModel = star => Number.isFinite(star.model_distance_pc) && star.model_distance_pc > 0 && sureParallax(star) && !star.has_acc && !star.lmc_smc_region && !isActiveNucleus(star);
/** Does the study give this star a distance? It does where the parallax is at least five times its error. */
export const hasPlace = star => Number(star.distance_pc) > 0 || sureModel(star);

/**
 * Takes the place of the generated cloud of data/catalog.bin, in the same shape: the stars with a measured distance.
 * sun: place of the Sun on the map. visit: the entries of the 1,915 stars to visit, for the names and the picking.
 * Without a file (study = null) the catalogue is empty and asks again later. No invented stars stand in.
 */
export function studyCatalogue(study, sun, visit = []) {
  const n = study?.placed ?? 0, at = k => Float64Array.from({ length: n }, (_, i) => sun[k] + study.place[3 * i + k]);
  const stories = visit.filter(e => e.isShowcase);
  return {
    mode: n ? 'measured' : 'preview', count: n, posX: at(0), posY: at(1), posZ: at(2),
    gMag: Float32Array.from({ length: n }, (_, i) => study.g[0] + study.mag[i] / 255 * (study.g[1] - study.g[0])),
    bpRp: Float32Array.from({ length: n }, (_, i) => study.colour[i] === 255 ? NaN : study.blue + study.colour[i] / 254 * (study.red - study.blue)),
    cls: Uint8Array.from({ length: n }, (_, i) => study.kind[i] & 7), known: Uint8Array.from({ length: n }, (_, i) => study.kind[i] & MARK.known ? 1 : 0),
    flags: Uint16Array.from({ length: n }, (_, i) => study.flags[i]), highlightIndices: stories, pickableIndices: [...visit]
  };
}
