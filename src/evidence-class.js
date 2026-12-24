// Every info panel names exactly one class of evidence and says in a few words
// what that means for the picture beside it. The wording follows PLANETS.md,
// ALPHA-CENTAURI.md, BLACK-HOLES.md, LOCAL-GROUP.md and CLUSTERS.md.
// The panels and the tests share this one source.
import { generateStellarSurface, isActiveNucleus, isRemnant, undimmed } from './stellar-surface.js';

export const EVIDENCE_CLASSES = {
  measurement: 'Measurement',
  reconstruction: 'Reconstruction',
  hypothesis: 'Hypothesis',
  illustration: 'Illustration'
};

// Milliseconds until a panel stops saying that something is still loading.
export const IMAGE_LIMIT = 20000;

const entry = (kind, text) => Object.freeze({ kind, label: EVIDENCE_CLASSES[kind], text });
// A picture that is not there yet, or never came, proves nothing. The line then
// gives its state and names no class.
const waiting = text => Object.freeze({ kind: 'waiting', label: 'Loading', text });
const missing = text => Object.freeze({ kind: 'missing', label: 'Not available', text });

const GLOBE = entry('reconstruction', 'Spacecraft images on a modelled globe. The light is simulated.');
const PARTIAL = entry('reconstruction', 'Partial spacecraft images on a modelled globe. The light is simulated.');
const ROCK = entry('reconstruction', 'Spacecraft images on a simplified shape. The light is simulated.');
const CLOUDS = entry('reconstruction', 'Telescope and spacecraft images on a modelled globe. Light and winds are simulated.');
const STAR = entry('illustration', 'Size and temperature are measured. The surface is drawn.');
const SUN = entry('reconstruction', 'NASA images of the spots on a modelled globe. The fine grain and glare are drawn.');
// The other two filters draw their light. Neither shows an image from a telescope.
const SUN_RED = entry('illustration', 'The red light of hydrogen is drawn. Dark spots and bright patches follow NASA images.');
const STAR_RED = entry('illustration', 'The red light of hydrogen is drawn. This is not a photograph.');
// From very close the covering disc goes away, so the line holds for both views.
const COVERED = entry('illustration', 'The faint light around the star is drawn. Its disc is covered while the whole star is in view.');
// The pattern of the corona is right only from Earth, yet it turns with the view.
const CORONA = entry('illustration', 'The disc is covered. The corona follows an eclipse photograph and always faces the viewer.');
const CRAFT = entry('illustration', 'A real spacecraft, shown as an enlarged model.');
const COMET = entry('illustration', 'The nucleus is a model. The tail is drawn.');
const GALAXY = entry('reconstruction', 'Gaia stars and measured maps of light and dust. Their depth is reconstructed.');
// These stops show a marker among the catalogued lights. No outline, basin or
// empty region is drawn around it.
const CLUSTER = entry('illustration', 'The marker follows a catalogue position. Any glow near it is drawn.');
const MEMBER = entry('illustration', 'The marker shows one catalogued cluster in the structure. Any glow near it is drawn.');

const each = (info, ...keys) => Object.fromEntries(keys.map(key => [key, info]));

// Bodies that wear a map, and objects that are one loaded model.
const MAPPED = {
  ...each(GLOBE, 'mercury', 'mars', 'moon', 'ceres', 'ganymede', 'callisto', 'mimas', 'tethys', 'dione', 'rhea', 'iapetus'),
  ...each(PARTIAL, 'miranda', 'ariel', 'umbriel', 'titania', 'oberon', 'charon'),
  ...each(ROCK, 'phobos', 'deimos'),
  earth_solar: entry('reconstruction', 'Satellite images on a modelled globe. The light is simulated and the auroras are drawn.'),
  venus: entry('reconstruction', 'Akatsuki images with a third of their ultraviolet contrast on a modelled globe. The eye sees less.'),
  jupiter: entry('reconstruction', 'Telescope and spacecraft images on a modelled globe. The auroras are drawn.'),
  saturn: entry('reconstruction', 'Cloud colours follow spacecraft images. The rings and auroras are drawn.'),
  uranus: entry('reconstruction', 'Hubble images with raised contrast. The hidden south is filled in and the rings are drawn.'),
  neptune: entry('reconstruction', 'Hubble images with raised contrast. The hidden far north is filled in.'),
  io: entry('reconstruction', 'Spacecraft images on a modelled globe. The plumes are drawn.'),
  europa: entry('reconstruction', 'Spacecraft images on a modelled globe. The faint plume is drawn.'),
  enceladus: entry('reconstruction', 'Spacecraft images on a modelled globe. The jets are drawn.'),
  earth: entry('reconstruction', 'Satellite images on a modelled globe. The light is simulated and the borders are drawn.'),
  titan: entry('reconstruction', 'Infrared spacecraft images on a modelled globe. The haze is drawn.'),
  triton: entry('reconstruction', 'Partial spacecraft images on a modelled globe. The plumes are drawn.'),
  pluto: entry('reconstruction', 'Partial spacecraft images on a modelled globe. The blue haze is drawn.')
};
// Bodies with more than one view. Venus in natural colour stands above. `measured` holds
// while the measured rings of Saturn or the heights of Mars and the Moon are on screen.
const HEIGHTS = entry('reconstruction', 'Spacecraft images and measured heights on a modelled globe. The light is simulated.');
const VIEWS = {
  venus: {
    ultraviolet: entry('reconstruction', 'Ten ultraviolet images by Akatsuki on a modelled globe. The contrast is raised 1.7 times.'),
    radar: entry('measurement', 'A radar map by Magellan with some filled gaps. The colour is simulated and the light is even.')
  },
  jupiter: {
    hubble: entry('reconstruction', 'Hubble images of 2019 on a modelled globe. Colour is strengthened and auroras are drawn.'),
    cassini: entry('reconstruction', 'Cassini and Juno images, contrast raised 1.5 times. Some colour is computed, auroras are drawn.')
  },
  saturn: { measured: entry('reconstruction', 'Cloud colours follow spacecraft images. The rings are measured and the auroras are drawn.') },
  mars: { measured: HEIGHTS },
  moon: { measured: HEIGHTS }
};
const MODELS = {
  ...each(CRAFT, 'parker', 'iss', 'tess', 'jwst', 'roman', 'juno', 'cassini', 'voyager', 'rosetta'),
  bennu: entry('illustration', 'A real asteroid, shown as an enlarged model.')
};
const GALAXIES = each(GALAXY, 'LMC', 'SMC', 'M31', 'M33');
// Nothing in these views waits for a picture of the object itself.
const DRAWN = {
  gaia: entry('illustration', 'A real spacecraft, drawn enlarged. The main dimensions are published, others are estimated.'),
  ...each(COMET, 'comet67p', 'halley'),
  ...each(CLUSTER, 'CL_VIRGO', 'CL_FORNAX', 'CL_CENTAURUS', 'CL_HYDRA', 'CL_NORMA', 'CL_LEO', 'CL_COMA',
    'CL_NGC6505', 'CL_BULLET', 'CL_PANDORA', 'CL_MACS0717'),
  ...each(MEMBER, 'CL_PERSEUS', 'CL_HERCULES', 'CL_SHAPLEY', 'CL_HOROLOGIUM', 'CL_SLOAN', 'CL_CORONA_BOR'),
  CL_LOCAL_GRP: entry('illustration', 'The marker shows a midpoint between galaxies with measured distances.'),
  CL_LANIAKEA: entry('illustration', 'The marker shows an early estimate of the Great Attractor. The basin is not drawn.'),
  CL_BOOTES_VOID: entry('illustration', 'The marker shows the centre fitted to a galaxy survey from 1987. No outline is drawn.')
};

// What stands in the view while a picture loads, and when it does not arrive.
const STAND_IN = {
  loading: entry('illustration', 'The surface is a stand-in until the images have loaded.'),
  stalled: entry('illustration', 'The images are taking too long to load. The surface is only a stand-in.'),
  failed: entry('illustration', 'The images could not be loaded. The surface is only a stand-in.')
};
// A painted galaxy keeps only the measured place, size and tilt.
const NO_GALAXY = {
  loading: entry('illustration', 'A drawn model of the galaxy until its measured map has loaded.'),
  stalled: entry('illustration', 'A drawn model of the galaxy. Its measured map is taking too long to load.'),
  failed: entry('illustration', 'A drawn model of the galaxy. Its measured map could not be loaded.')
};
const NO_CORONA = {
  loading: entry('illustration', 'The disc is covered. A smooth glow stands in for the corona until the photograph has loaded.'),
  stalled: entry('illustration', 'The photograph is taking too long to load. A smooth glow takes the place of the corona.'),
  failed: entry('illustration', 'The photograph could not be loaded. A smooth glow takes the place of the corona.'),
  // The view from here has no photograph, or shows the surface after all.
  pole: entry('illustration', 'The disc is covered. No eclipse photograph shows a pole of the Sun, so the smooth glow is a model.'),
  open: entry('reconstruction', 'The disc is not covered from here. NASA images of the spots lie on a modelled globe.'),
  plain: entry('illustration', 'The disc is not covered from here. Its plain surface is only a stand-in for the images.')
};
// A plain shape of the same size takes the place of every spacecraft and of Bennu.
const NO_MODEL = {
  loading: entry('illustration', 'A simple shape until the detailed model has loaded.'),
  stalled: entry('illustration', 'The detailed model is taking too long to load. A simple shape takes its place.'),
  failed: entry('illustration', 'The detailed model could not be loaded. A simple shape takes its place.')
};
const NO_PHOTO = {
  loading: waiting('The telescope image has not arrived yet.'),
  stalled: missing('The image is taking too long to load. It still appears here if it arrives.'),
  failed: missing('The telescope image could not be loaded.')
};
// The size comparison draws the edge of the missing image at its true scale.
const OUTLINE = {
  loading: waiting('The telescope image has not arrived yet. An outline shows its size.'),
  stalled: missing('The image is taking too long to load. An outline shows its size.'),
  failed: missing('The telescope image could not be loaded. An outline shows its size.')
};
// `image` is 'ready', 'loading', 'failed' or, past the time limit, 'stalled'.
// An unknown state counts as loading, so that no label speaks for a picture
// before it is there.
const shown = (info, image, instead) => image === 'ready' ? info : instead[image] ?? instead.loading;

const HOLE = entry('illustration', 'The mass comes from observations. The paths of light are calculated and the gas is drawn.');
// Two scales around Sagittarius A*: the drawn gas and the orbits of the stars.
// Every position comes from the fitted orbit, also on dates with an observation.
const CENTRE_ORBITS = entry('reconstruction', 'Each position is computed from published orbits, fitted to observations. The dots are enlarged.');
const CENTRE_SECOND = entry('reconstruction', 'The dotted line is a second orbit that also fits the observations of the star S301.');
const GIANT_STAR = entry('illustration', 'The size is an estimate from measurements. The surface is drawn.');
// The map marks only the place of a giant, also where the size comparison
// shows an image, a catalogue or a debated structure.
const MARKER = entry('illustration', 'The marker follows a published direction and distance. It is not a picture of the object.');
const MARKERS = {
  quipu: entry('illustration', 'The marker shows one catalogued cluster near the middle of Quipu. No outline is drawn.'),
  hercrb: entry('illustration', 'The marker shows where the gamma-ray burst GRB 090902B was seen. The wall is not drawn.')
};
const LOBES = entry('illustration', 'The length on the sky is measured. The radio glow is drawn.');

const GIANTS = {
  jupiter: CLOUDS,
  hatp67b: entry('illustration', 'The size is measured. The appearance is drawn.'),
  sun: SUN,
  rigel: GIANT_STAR,
  antares: GIANT_STAR,
  betelgeuse: GIANT_STAR,
  vycma: GIANT_STAR,
  stephenson2_18: entry('illustration', 'The size comes from an uncertain model. The surface is drawn.'),
  sgra: HOLE,
  m87: HOLE,
  ton618: entry('illustration', 'The mass is an estimate. The paths of light are calculated and the gas is drawn.'),
  phoenixa: entry('hypothesis', 'An extreme case from theory. The true mass is uncertain.'),
  tarantula: entry('measurement', 'An infrared image from the Webb telescope.'),
  condor: entry('measurement', 'Telescope images in ultraviolet, visible and infrared light.'),
  ic1101: entry('illustration', 'The extent of the light is measured. The galaxy is drawn.'),
  alcyoneus: LOBES,
  porphyrion: LOBES,
  quipu: entry('measurement', 'Each light marks a catalogued cluster or galaxy.'),
  sloan: entry('measurement', 'Each small light marks a catalogued galaxy.'),
  hercrb: entry('hypothesis', 'A proposed structure that astronomers still debate.')
};

const GIANT_STARS = new Set(['rigel', 'antares', 'betelgeuse', 'vycma', 'stephenson2_18']);

const ALPHA_SYSTEM = entry('reconstruction', 'Orbits follow published measurements. Bodies are enlarged and surfaces are drawn.');
// A filter hides the orbits and planets of both wide views. What remains is drawn light.
const ALPHA_FILTERED = {
  halpha: entry('illustration', 'The red light of hydrogen is drawn. Published orbits place the enlarged stars.'),
  coronagraph: entry('illustration', 'The faint light around the stars is drawn. Published orbits place the enlarged stars.')
};
const ALPHA = {
  full: ALPHA_SYSTEM,
  ab: ALPHA_SYSTEM,
  a: STAR,
  b: STAR,
  proxima: STAR,
  pd: entry('illustration', 'The planet is real. The cratered surface is imagined.'),
  s1: entry('hypothesis', 'Not confirmed as a planet. The cloud bands are imagined.'),
  pc: entry('hypothesis', 'Astronomers debate the signal. The icy world is imagined.')
};

// Proxima b wears one of three possible worlds, and a plain sphere until its climate maps are there.
const CLIMATE = entry('hypothesis', 'The picture and its figures follow a published climate simulation. The finest details are drawn.');
const BARE_ROCK = entry('hypothesis', 'The picture and its figures are calculated for a planet without air. The fine texture is drawn.');
const NO_CLIMATE = { loading: entry('illustration', 'The plain sphere is only a stand-in for the climate maps. The figures are a hypothesis.') };
const PROXIMA_FACTS = entry('measurement', 'The year is measured. Minimum mass and starlight are calculated from measurements.');

const STUDY = entry('measurement', 'The chart plots Gaia data. The star in the view is drawn.');
const NUCLEUS = entry('measurement', 'The chart plots Gaia data. The unresolved source is drawn as a point.');
// Until the measured curve is there, the chart shows a drawn outline.
const SKETCH = entry('illustration', 'The curve is a sketch because the Gaia data have not loaded. The star is drawn.');
const NUCLEUS_SKETCH = entry('illustration', 'The curve is a sketch because the Gaia data have not loaded. The source is drawn as a point.');
const ARTEFACT = entry('measurement', 'Gaia recorded this signal. The instrument is the likely cause.');
const THEORY = entry('hypothesis', 'One possible explanation, drawn to compare with the Gaia data.');
// Close to the surface the picture leads, and the chart follows in the second line.
const CLOSE = entry('illustration', 'Gaia sees one point of light. This surface is computed from its colour, brightness and distance.');
const CLOSE_UNSIZED = entry('illustration', 'Gaia sees one point of light. This surface follows its colour. Its true size is unknown.');
const CLOSE_HOT = entry('illustration', 'Gaia sees one point of light. This surface is computed. Gas this hot forms few small cells.');
const CLOSE_REMNANT = entry('illustration', 'Gaia sees one point of light. The high gravity of a white dwarf keeps this computed surface smooth.');
const CLOSE_HOT_UNSIZED = entry('illustration', 'Gaia sees one point of light. Gas this hot forms few small cells. The true size is unknown.');
const TELESCOPE = entry('measurement', 'A telescope image. The distance is an estimate.');
const DORMANT = entry('illustration', 'Gaia measured the orbit. The view compresses it and calculates the light.');

const own = (table, key) => Object.hasOwn(table, key) ? table[key] : null;

// `filter` is 'true', 'halpha' or 'coronagraph'. Every view that a star fills
// can wear one. `image` is the state of the images that belong to the filter.
function sunEvidence(image, filter) {
  if (filter === 'coronagraph') return shown(CORONA, image, NO_CORONA);
  return shown(filter === 'halpha' ? SUN_RED : SUN, image, STAND_IN);
}
const starEvidence = (info, filter) => filter === 'coronagraph' ? COVERED : filter === 'halpha' ? STAR_RED : info;

// A key that nobody has classified gets no label. The tests ask for every stop.
// `view` is the look of Venus or Jupiter that the visitor chose, or 'measured'.
export function solarEvidence(key, image, filter, view) {
  if (typeof key !== 'string') return null;
  if (key.startsWith('GIANT_POS_')) return markerEvidence(key.slice(10));
  if (key === 'sun') return sunEvidence(image, filter);
  if (own(VIEWS, key) && own(VIEWS[key], view)) return shown(VIEWS[key][view], image, STAND_IN);
  if (own(MAPPED, key)) return shown(MAPPED[key], image, STAND_IN);
  if (own(MODELS, key)) return shown(MODELS[key], image, NO_MODEL);
  if (own(GALAXIES, key)) return shown(GALAXIES[key], image, NO_GALAXY);
  return own(DRAWN, key);
}

// The size comparison: images, catalogue points and models.
export function giantEvidence(id, image, filter) {
  if (id === 'sun') return sunEvidence(image, filter);
  if (id === 'jupiter') return shown(GIANTS.jupiter, image, STAND_IN);
  if (GIANT_STARS.has(id)) return starEvidence(GIANTS[id], filter);
  if (id === 'tarantula' || id === 'condor') return shown(GIANTS[id], image, OUTLINE);
  return own(GIANTS, id);
}

// The same objects as places on the map.
function markerEvidence(id) {
  return own(MARKERS, id) || own(GIANTS, id) && MARKER;
}

// `proxima` holds the view on Proxima b and the state of its maps.
export function alphaEvidence(mode, filter, proxima = {}) {
  if (mode === 'pb') return shown(proxima.view === 'rock' ? BARE_ROCK : CLIMATE, proxima.image, NO_CLIMATE);
  const info = own(ALPHA, mode) ?? ALPHA_SYSTEM;
  if (info === ALPHA_SYSTEM) return own(ALPHA_FILTERED, filter) ?? info;
  return info === STAR ? starEvidence(info, filter) : info;
}

export function nebulaEvidence(image) {
  return shown(TELESCOPE, image, NO_PHOTO);
}

// `measured` says that the chart holds the Gaia curve and not the sketch.
// `near` says that the camera is close to the surface of a star.
// `centre` is the view of Sagittarius A*, 'close' or 'orbits'.
export function caseEvidence(obj, { model = null, alpha = 'full', giant = null, centre = 'close', image, filter, proxima, measured = false, near = false } = {}) {
  if (!obj) return null;
  if (obj.isScaleGiants) return giantEvidence(giant, image, filter);
  if (obj.isAlphaCen) return alphaEvidence(alpha, filter, proxima);
  if (obj.isHome) return sunEvidence(image, filter);
  if (obj.bhMode === 'dormant') return DORMANT;
  if (obj.id === 'SGR_A' && centre === 'orbits') return CENTRE_ORBITS;
  if (obj.kind === 'black-hole') return HOLE;
  if (obj.isContext) return solarEvidence(obj.id, image, filter);
  if (model && model !== 'artefact-epsl') return THEORY;
  const nucleus = isActiveNucleus(obj);
  if (near && !nucleus) return closeEvidence(obj);
  if (!measured) return nucleus ? NUCLEUS_SKETCH : SKETCH;
  if (obj.is_artefact || obj.stageType === 'instrument-artefact') return ARTEFACT;
  return nucleus ? NUCLEUS : STUDY;
}

function closeEvidence(obj) {
  const surface = generateStellarSurface(undimmed(obj)), { estimated, model } = surface, hot = model.radiative > 0.55;
  if (isRemnant(surface)) return CLOSE_REMNANT;
  return estimated.radiusSolar ? hot ? CLOSE_HOT : CLOSE : hot ? CLOSE_HOT_UNSIZED : CLOSE_UNSIZED;
}

// Two views hold two kinds of evidence. The dotted line of an orbit and the facts of Proxima b get a line of their own.
export function secondEvidence(obj, { centre = 'close', alpha, model = null, measured = false, near = false } = {}) {
  // A star of the study, close up. Beside a possible explanation the surface takes the second line.
  if (near && obj && !obj.isContext && !obj.isHome && !obj.isScaleGiants && !obj.isAlphaCen && !isActiveNucleus(obj)) {
    return model && model !== 'artefact-epsl' ? closeEvidence(obj) : caseEvidence(obj, { model, measured });
  }
  if (obj?.isAlphaCen && alpha === 'pb') return PROXIMA_FACTS;
  return obj?.id === 'SGR_A' && centre === 'orbits' ? CENTRE_SECOND : null;
}
