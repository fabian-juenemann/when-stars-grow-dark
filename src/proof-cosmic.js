// How the parts of the galaxy and of the cosmic web are known.
import { FROM, OWN, drawn, measured, rebuilt } from './proof-sources.js';

const SURVEYS = { 'Cosmicflows-4': FROM.cosmicflows, '2MRS': FROM.twoMrs, '6dFGS': FROM.sixDf, SDSS: FROM.sdss, 'DESI DR1 BGS Bright': FROM.desi };
const PLACE = { note: 'Each galaxy stands at its measured place. Its look is drawn.' };

const GALAXY = ['the whole Milky Way', [FROM.arms, FROM.warp]];
export const MILKY_WAY = rebuilt(...GALAXY, { note: 'The arms of the Milky Way follow measured distances, single stars and clouds in it are generated.', stars: { made: true } });
// Behind real stars it is a dimmed map without points of its own (star-sets.js).
export const MILKY_WAY_MAP = rebuilt(...GALAXY, { note: 'The arms of the Milky Way follow measured distances, the clouds in it are generated.' });
// All that is left of it from far outside, see homePoint in scene-cosmic.js.
export const HOME_POINT = drawn('the Milky Way as one point', OWN, { note: 'From this distance the whole Milky Way is one point of light.' });
export const OLDEST_LIGHT = measured('the oldest light', FROM.planck, { note: 'The oldest light is shown in false colours.' });
export const FAR_GALAXIES = drawn('galaxies beyond the visible Universe', OWN, { note: 'What lies out there cannot be measured from here.' });
export const CLUSTERS = measured('clusters of galaxies', FROM.clusters);
export const DESI = measured('galaxies', FROM.desi, PLACE);
export const PHOTOS = measured('photographs of galaxies', FROM.legacy);

export const surveyProof = names => measured('galaxies', names.map(name => SURVEYS[name]), PLACE);
export const chartedProof = (name, survey, what = 'the ' + name[0].toLowerCase() + name.slice(1)) => rebuilt(what, SURVEYS[survey], { note: `The place of ${what} is measured, everything in it is a model.` });
export const virgoProof = name => rebuilt(name, [FROM.twoMrs, FROM.atlas3d], { many: 'galaxies of the Virgo Cluster',
  note: 'The places and the light of the Virgo galaxies are measured, the inside of each is a model.' });
export const JET = measured('the jet of M87', FROM.m87, { note: 'The width and contrast of the knots in the jet are drawn.' });
// drawn counts the single stars that the layer draws at the moment, known those with a place from a catalogue. The four
// large neighbours always give known. At 0 their measured map is not there, and the shape and the points are a model.
export function neighbour(name, { drawn: points, known }) {
  const what = /Cloud|Galaxy|Dwarf/.test(name) ? 'the ' + name : name, places = Math.min(known ?? 0, points);
  const more = { many: 'neighbouring galaxies', ...points > 0 && { stars: { ...places && { name: 'Gaia stars', parts: [[places, 'in ' + what]] }, made: points > places } } };
  if (known === 0) return drawn(what, FROM.dwarfs, { ...more, note: 'Without its map a neighbour galaxy keeps only its measured place, size and tilt.' });
  return known ? rebuilt(what, [FROM.gaiaDr3, FROM.skyview], { ...more, note: 'The light, dust and stars of the large neighbours are measured, their depth is reconstructed.' })
    : rebuilt(what, FROM.dwarfs, more);
}
export const BRIDGE = rebuilt('the bridge between the Magellanic Clouds', FROM.bridge, { note: 'The depth of the bridge is an estimate.' });
export const imageProof = (name, page) => measured('the ' + name, { label: new URL(page).hostname.replace('www.', ''), url: page }, { many: 'nebulae' });

// Real stars. All numbers come from the loaded files, never from a string (STAR-POSITIONS.md).
export const gaiaProof = count => measured('Gaia stars', FROM.gaia, { note: 'The place, light and colour of each Gaia star are measured, the red tint of dust is taken off.',
  stars: { name: 'Gaia stars', parts: [[count, 'at measured distances']] } });
const STUDY = 'Stars of this study', checked = (note, ...part) => measured('the checked stars of this study', FROM.firstSearch, { note, stars: { name: STUDY, parts: [part] } });
export const checkedProof = placed => checked('Each checked star on the map has a reported parallax error below 20 per cent.', placed, 'at measured distances');
// The sky of the Sun also holds those without a distance.
export const directionProof = count => checked('Stars without a reliable distance appear only in their measured direction.', count, 'checked');
// shown holds the stars that are drawn: the filter of the map and the reach of Explore leave out
// others. In the first catalogue a known pair that the study did not examine stood beside them for comparison.
export function screenedProof(stars) {
  const written = number => number.toLocaleString('en-GB'), screened = list => list.filter(star => !star.is_benchmark_only), all = screened(stars).length;
  return (shown = stars) => {
    const here = screened(shown), told = shown.filter(star => star.isShowcase).length, far = here.filter(star => star.distUncertain).length;
    const part = here.length < all && `of the ${written(all)} examined`;
    return measured(!here.length && shown.length ? 'a known pair of stars' : `${written(here.length)} ${part ? part + ' stars' : 'stars of this study'}`, FROM.study, {
      note: `The directions of these stars are measured.${far ? ` For ${written(far)} of them the distance is uncertain.` : ''}`,
      stars: { name: STUDY, parts: [[here.length, part || 'examined'],
        [told, 'told in detail'], [shown.length - here.length, 'for comparison']].filter(([number]) => number) } });
  };
}

// Lines and marks that no telescope has seen. Each one is named, so that a new layer
// without a statement is noticed by the test and does not hide behind these.
export function proveGuides({ grid, warpOverlay, tileMosaic, asteroidSweep, esaContext, giantPts, raysGroup, cmbHalo }) {
  const rings = drawn('rings and marks around the Sun'), thin = { at: { thin: true } };
  for (const [part, proof] of [
    [grid.group, rings], [grid.sunDot, rings],
    [warpOverlay.group, drawn('lines that show the bend of the galaxy', FROM.warp, thin)],
    [tileMosaic.group, drawn('the fields and beams of the sky search', undefined, thin)],
    [asteroidSweep.group, drawn('paths of asteroids')],
    [esaContext.group, drawn('marks for black holes', FROM.gaiaHoles)],
    [giantPts, drawn('marks for giant objects')],
    [raysGroup, drawn('lines for uncertain distances', FROM.study)],
    [cmbHalo, drawn('the glow around the oldest light', undefined, thin)]
  ]) part.userData.proof = proof;
}
