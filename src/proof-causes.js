// How the stages of the cases are known. A star of the study has a measured colour and a
// drawn surface. Whatever stands around it is an idea that could explain the light curve.
import { FROM, OWN, drawn, supposed } from './proof-sources.js';
import { isActiveNucleus } from './stellar-surface.js';

const CAUSES = {
  observed: 'an unknown body in front of the star',
  'dust-disk': 'a tilted curtain of dust',
  'dust-cloud': 'a cloud of dust',
  'plateau-eclipse': 'a companion star with a veil of dust',
  'white-dwarf-debris': 'fragments of a small body',
  'be-star-envelope': 'a disc of gas around the star',
  'brightening-outburst': 'gas thrown out by the star',
  microlensing: 'a dark body that bends the light',
  'eclipsing-binary': 'a companion star',
  'exoplanet-transit': 'a small dark body in front of the star',
  'starspot-rotation': 'a turning star with dark spots',
  'pulsating-star': 'a star that swells and shrinks',
  'triple-system': 'a third star',
  'quadruple-system': 'four stars in two pairs',
  'tilting-orbit': 'two stars on an orbit that tips',
  'hot-companion': 'a hot dwarf star with a disc of gas',
  'dust-ring': 'a ring of dust',
  'worlds-collide': 'dust from small worlds that collided',
  'breaking-planet': 'a planet that falls apart',
  'comet-swarm': 'a swarm of comets'
};
// Parts with words of their own, by the name of the object or of its material.
const PARTS = { 'Brightening luminous swell': 'an unknown source of more light', 'Ringed Companion': 'a companion with rings' };
const OF_THE_STAR = ['Plateau Giant Extended Atmosphere'];
// In these stages the star itself is the idea.
const STAR_IS_THE_IDEA = ['microlensing', 'starspot-rotation', 'pulsating-star'];
// The shader of this stage makes up the stars behind the lens.
const OWN_STARS = { microlensing: { stars: { made: true } } };
// Catalogues other than the study already name the cause of these cases.
const SETTLED = ['known-eclipsing-binary', 'known-emission-star'];

// The seven lessons with a known weakness in the readings, in the words of study-reading.js. What
// Gaia recorded is real, and what the weakness left unexplained is said.
const FAULTS = {
  'two-fov-alternation': ['the two telescopes of Gaia in turn', 'The low readings favour one of the two telescopes, so the instrument is the likely cause.'],
  'bandpass-flux-conflict': ['the colour bands of Gaia in conflict', 'The colour bands contradict each other. Light from another star or an error in the readings is the likely cause.'],
  'bandpass-jump-mismatch': ['the colour bands of Gaia in conflict', 'The colour bands disagree from one visit to the next, so nobody can be sure of an eclipse.'],
  'gap-bridging': ['a gap between the visits of Gaia', 'A normal reading lies inside the long dip. The low readings are still unexplained.'],
  'epsl-early-mission-glitch': ['scattered readings from the first month of Gaia', 'The readings varied widely while red light stayed steady, so the instrument is the likely cause.'],
  'epsl-early-mission-outlier': ['scattered readings from the first month of Gaia', 'Red light stayed near its usual level at the dips, so the instrument is the likely cause.'],
  'scan-angle-neighbour-blend': ['the light of a neighbouring star', 'The light changes with the direction of the scan, so a neighbouring star is the likely cause.']
};

// What is real about the star of an open case in each light. Gaia measured the direction of every source,
// but its place only where the distance is good. An active nucleus is no star and has no surface.
function starNote(source, filter) {
  if (isActiveNucleus(source)) return 'The direction and colour of this source are measured. It may be the active centre of a distant galaxy and is drawn as a point.';
  const where = source.distUncertain ? 'direction' : 'place';
  if (filter === 'halpha') return `The ${where} of the star is measured, the red light of hydrogen is drawn.`;
  if (filter === 'coronagraph') return `The ${where} of the star is measured, the covering disc and the faint light around it are drawn.`;
  return `The ${where} and colour of the star are measured, its surface is calculated.`;
}
// The star of an open case, or a black hole that is visited. filter is the light that the visitor chose.
export function starProof(source, place, filter = 'true') {
  const { isContext, source_id, bhNum, stageType } = source;
  if (isContext && !source_id) return drawn(place, stageType === 'black-hole' ? FROM.eht : FROM.nearStars);
  return drawn(place, isContext || bhNum ? FROM.gaiaHoles : FROM.study, { note: starNote(source, filter) });
}

const isStar = object => object.children.some(child => child.name === object.name + ' Body');

// host tells how the star of the open case is known, stageType which look is on, and mechanism
// which weakness of the readings the study found in this case, if any.
export function proveCauses(stages, { host, stageType, mechanism }) {
  for (const [key, what] of Object.entries(CAUSES)) {
    const think = (words, more) => { const idea = supposed(words, FROM.study, { note: 'Gaia saw only the change in light.', ...more }), settled = drawn(words, FROM.study, more);
      return () => SETTLED.includes(stageType()) ? settled : idea; };
    const { group } = stages[key];
    let star = STAR_IS_THE_IDEA.includes(key) && group;
    group.userData.proof = think(what, OWN_STARS[key]);
    group.traverse(object => {
      const own = PARTS[object.name] ?? PARTS[object.material?.name];
      if (own) object.userData.proof = think(own);
      else if (object.userData.isOrbitGuide) object.userData.proof = drawn('the orbit lines', OWN, { at: { still: true, thin: true } });
      else if (OF_THE_STAR.includes(object.material?.name) || !star && isStar(object)) (star ||= object, object.userData.proof = host);
    });
  }
  // The trace of an instrument is no body at all. Without a known weakness it is one idea among others.
  const { group } = stages['artefact-epsl'], fault = supposed('a fault inside Gaia', FROM.study, { note: 'Gaia saw only the change in light.' });
  const lessons = new Map(Object.entries(FAULTS).map(([key, [what, note]]) => [key, drawn(what, FROM.study, { note })]));
  group.userData.proof = () => lessons.get(mechanism()) ?? fault;
  group.children.find(isStar).userData.proof = host;
}
