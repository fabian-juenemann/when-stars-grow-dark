// The caption of a saved picture. Each layer of a scene says for itself what it
// shows, in object.userData.shows, and the caption collects the layers that add light
// to this picture. If in doubt a layer is credited, but no body names a picture that
// does not show it. picture-sight.js has the tests for both.
import * as T from 'three';
import { CLEAR, drawable, sightOf } from './picture-sight.js';
import { JUPITER_VIEWS, VENUS_VIEWS, ICE_GIANTS } from './planet-views.js';
import { SOLAR_INFO } from './solar-info.js';
import { FROM, drawn, measured, rebuilt } from './proof-sources.js';

const SCOPE = 'Solar System Scope, CC BY 4.0';
const NASA_3D = 'NASA 3D Resources';
const USGS = 'USGS Astrogeology, Voyager and Galileo';
const SCHENK = 'NASA/JPL-Caltech/SSI/LPI, P. Schenk, Cassini';
export const GAIA = 'ESA/Gaia/DPAC, CC BY-NC 3.0 IGO';
// The licence asks for its address and for a word on changes. All of these are changed.
export const CHANGED = 'Changed for this view. CC BY 4.0: https://creativecommons.org/licenses/by/4.0/';
export const CHANGED_3 = 'Changed for this view. CC BY 3.0: https://creativecommons.org/licenses/by/3.0/';
export const CHANGED_NC = 'Changed for this view. CC BY-NC 3.0 IGO: https://creativecommons.org/licenses/by-nc/3.0/igo/';
// A view of the Milky Way can show many telescope images at once. Their list is longer than the caption
// of a small picture may be. The caption then names the telescopes in it and points to the list.
const RECORDS = 'https://fabian-juenemann.github.io/when-stars-grow-dark/THIRD_PARTY_LICENSES.md';
function albumLine(images) {
  const scopes = [...new Set(images.flatMap(({ telescope }) => telescope.replace(/^\S+ /, '').split(' and ')))].sort();
  const free = images.filter(({ data }) => data.includes('CC BY 4.0')).length;
  return 'Telescope images: ' + [scopes.slice(0, -1).join(', '), scopes.at(-1)].filter(Boolean).join(' and ')
    + (free ? free < images.length ? ', in part CC BY 4.0' : ', CC BY 4.0' : '') + ', credits and licences at ' + RECORDS;
}

// Who made the map or model of each body. THIRD_PARTY_LICENSES.md has the full
// references. A body that is not in this list is drawn.
export const SOURCES = {
  sun: 'NASA/SDO and the AIA, EVE, and HMI science teams',
  mercury: SCOPE, mars: SCOPE, saturn: SCOPE,
  uranus: ICE_GIANTS.uranus.credit, neptune: ICE_GIANTS.neptune.credit,
  jupiter: JUPITER_VIEWS.hubble.credit,
  earth_solar: 'NASA Earth Observatory', moon: 'NASA/GSFC/Arizona State University',
  ceres: 'NASA/JPL-Caltech/UCLA/MPS/DLR/IDA',
  pluto: 'NASA/JHUAPL/SwRI/LPI', charon: 'NASA/JHUAPL/SwRI/LPI',
  phobos: 'NASA/JPL/DLR', deimos: NASA_3D,
  io: USGS, ganymede: USGS, callisto: USGS, europa: 'Seek9750, Wikimedia Commons, CC0',
  mimas: SCHENK, enceladus: SCHENK, tethys: SCHENK, dione: SCHENK, rhea: SCHENK, iapetus: SCHENK,
  titan: 'NASA/JPL-Caltech/SSI',
  miranda: NASA_3D, ariel: NASA_3D, umbriel: NASA_3D, titania: NASA_3D, oberon: NASA_3D,
  triton: 'NASA/JPL/USGS/LPI, P. Schenk',
  parker: NASA_3D, iss: NASA_3D, tess: NASA_3D, jwst: NASA_3D, roman: NASA_3D, bennu: NASA_3D,
  rosetta: NASA_3D, juno: NASA_3D, cassini: NASA_3D, voyager: NASA_3D
};
// The page to open for each of these makers.
const PAGES = {
  [SCOPE]: FROM.scope, [NASA_3D]: FROM.models, [USGS]: key => FROM[key], [SCHENK]: FROM.cassini,
  [SOURCES.sun]: FROM.sun, [SOURCES.uranus]: FROM.opal, [SOURCES.jupiter]: [FROM.jupiter, FROM.scope],
  [SOURCES.earth_solar]: FROM.earth, [SOURCES.moon]: FROM.moon, [SOURCES.ceres]: FROM.ceres, [SOURCES.pluto]: FROM.pluto,
  [SOURCES.phobos]: FROM.phobos, [SOURCES.europa]: FROM.europa, [SOURCES.titan]: FROM.titan, [SOURCES.triton]: FROM.triton,
  [JUPITER_VIEWS.cassini.credit]: FROM.jupiterCassini, [VENUS_VIEWS.natural.credit]: FROM.akatsuki, [VENUS_VIEWS.radar.credit]: FROM.magellan
};
export const pagesOf = (credit, key) => { const page = PAGES[credit]; return typeof page === 'function' ? page(key) : page; };
const SPACECRAFT = ['parker', 'iss', 'tess', 'jwst', 'roman', 'rosetta', 'juno', 'cassini', 'voyager'];
const COMETS = ['comet67p', 'halley'];
// Drawn in code. GAIA-SPACECRAFT.md lists what is published and what is placed by eye.
const DRAWN = { gaia: 'spacecraft Gaia after published dimensions' };
// Measured heights give these two their relief and their shadows, once the file has arrived.
export const HEIGHTS = { mars: 'Heights: NASA/JPL/GSFC, MOLA', moon: 'Heights: NASA/GSFC, LOLA' };
// The page about the maps of the Moon holds its heights too.
const HEIGHT_PAGES = { mars: FROM.marsHeights, moon: FROM.moon };
export function withHeights(key, layer) {
  const { proof } = layer, name = SOLAR_INFO[key].name.replace(/^The /, 'the ');
  return { ...layer, data: [layer.data, HEIGHTS[key]].filter(Boolean),
    proof: proof.is === 'rebuilt' ? { ...proof, from: [...new Set([...proof.from, HEIGHT_PAGES[key]])], note: `The heights of ${name} are measured.` } : proof };
}
// The clouds of Earth are a map of their own, and one can be there without the other.
export const CLOUDS = 'NASA VIIRS Atmosphere SIPS, clouds mainly of 20 March 2026';
// Maps with parts that no camera has seen, or none with enough light.
const FILLED = ['uranus', 'neptune', 'moon', 'triton', 'pluto', 'charon', 'deimos', 'miranda', 'ariel', 'umbriel', 'titania', 'oberon'];

// Whose images a globe wears, if not those of spacecraft. A body without globe or images has a note instead.
const IMAGES = { jupiter: ['telescope', 'spacecraft'], uranus: ['telescope'], neptune: ['telescope'], earth_solar: ['satellite'], sun: null, saturn: null, phobos: null, deimos: null };
const LOOKS = {
  sun: 'The spots of the Sun come from NASA images. The fine grain is drawn.', saturn: 'The cloud colours of Saturn follow real spacecraft images.',
  jupiter: 'The colours of Jupiter are strengthened.', uranus: 'The south of Uranus was out of sight and is filled in.', phobos: 'Phobos wears real spacecraft images on a simplified shape.', deimos: 'Deimos wears a map drawn from real spacecraft images on a simplified shape, with a gap in the north filled in.'
};
const VENUS_LOOKS = {
  natural: 'Venus keeps a third of its ultraviolet contrast. The eye sees less.', ultraviolet: 'Ten images by Akatsuki show Venus in ultraviolet, with the contrast raised 1.7 times.',
  radar: 'Some gaps in the radar map of Venus are filled. The colour is simulated and the light is even.'
};

// These views have a map of their own and do not need the first one of the planet.
const OWN_MAP = ['radar', 'cassini'];
// How one body is known. Its images are real, but the globe that wears them and the light on it are a
// model. Only the radar map in even light is a plain measurement. Models of things and comets are drawn.
function bodyProof(key, real, view) {
  const what = SOLAR_INFO[key].name.replace(/^The /, 'the ').replace(/^\d+ /, ''), credit = key === 'venus' ? VENUS_VIEWS[view].credit : key === 'jupiter' && JUPITER_VIEWS[view]?.credit || SOURCES[key], from = pagesOf(credit, key);
  if (key === 'sun' && view === 'coronagraph') return drawn('the disc that covers the Sun');
  if (key === 'sun' && view === 'halpha') return drawn('the Sun in hydrogen light');
  if (COMETS.includes(key)) return drawn(what, undefined, { many: 'comets' });
  if (key === 'gaia') return drawn(what, [FROM.gaiaShield, FROM.gaiaMission], { many: 'spacecraft', note: 'The large parts of Gaia follow published sizes, and weak light is added on its dark side.' });
  if (SPACECRAFT.includes(key) || key === 'bennu') return !real ? drawn(what, undefined, { note: 'A simple drawn shape stands in for the 3D model.' })
    : drawn(what, from, key === 'bennu' ? { note: 'Bennu is a real asteroid, shown as an enlarged model.' } : { many: 'spacecraft' });
  const many = SOLAR_INFO[key].parent && 'moons', images = key in IMAGES ? IMAGES[key] : ['spacecraft'];
  if (!real && !OWN_MAP.includes(view)) return drawn(what, undefined, { many, note: `A plain globe stands in until the map of ${what} is there.` });
  if (key === 'venus') return (view === 'radar' ? measured : rebuilt)(what, from, { images: view !== 'radar' && images, note: VENUS_LOOKS[view] });
  const look = key === 'jupiter' && view === 'cassini' ? { images: ['spacecraft'], note: 'The contrast of Jupiter is raised 1.5 times.' } : { images, note: LOOKS[key] };
  return rebuilt(what, from, { many, filled: FILLED.includes(key) && what, ...look });
}

// What one body of the Solar System shows. real is false while a stand-in is on
// screen, view is the look that the visitor chose.
export function bodyLayer(key, real = true, view = 'natural') {
  return { ...bodyWords(key, real, view), proof: bodyProof(key, real, view) };
}
function bodyWords(key, real, view) {
  const { name } = SOLAR_INFO[key];
  if (key === 'venus' && (real || view === 'radar')) {
    const { caption, credit } = VENUS_VIEWS[view];
    return { key, name: caption, data: credit, filled: name, reconstructed: view !== 'radar' && name };
  }
  if (key === 'jupiter' && (real || view === 'cassini')) {
    const { caption, credit } = JUPITER_VIEWS[view] ?? JUPITER_VIEWS.hubble;
    return { key, name: caption, data: credit, reconstructed: name };
  }
  // The photograph gives the pattern. It turns to every camera, although it was taken from Earth.
  if (key === 'sun' && view === 'coronagraph') return { key, name: 'The Sun with its disc covered',
    data: real && 'Eclipse of 8 April 2024: C. Liefke, CC BY 4.0', illustrated: (real ? 'brightness and direction of the ' : '') + 'corona of the Sun' };
  if (!real || !SOURCES[key]) return { key, name, illustrated: DRAWN[key] ?? name };
  return { key, name: ICE_GIANTS[key]?.caption ?? name, data: SOURCES[key], filled: FILLED.includes(key) && name,
    illustrated: key === 'sun' && (view === 'halpha' ? 'hydrogen light and corona of the Sun' : 'glare of the Sun') };
}

// gap is true while the map of Europe clears the sky above it.
export function earthLayer(clouds, real = true, gap = false) {
  const layer = bodyLayer('earth_solar', real);
  if (!clouds) return layer;
  const { proof } = layer, note = 'The clouds are mainly those of 20 March 2026, ' + (gap ? 'left out over Europe.' : 'filled in at the poles.');
  return { ...layer, data: [layer.data, CLOUDS].filter(Boolean), filled: 'clouds at the poles of Earth',
    // The clouds alone make no globe. It stays a stand-in, and the words say what on it is real.
    proof: real ? rebuilt('Earth and its clouds', [FROM.earth, FROM.clouds], { images: IMAGES.earth_solar, note })
      : { ...proof, from: [FROM.clouds], note: proof.note + ' Only the clouds on it come from a satellite.' } };
}

// The layers that add light to the picture. shows is a layer, a list, or a function
// of the camera that returns one, or nothing. An object without shows belongs to the
// nearest one above it. Beside its words a layer can say:
//   light    how bright it is drawn, 1 without a word. At zero nothing of it is left.
//   radius   it is a body of this size around centre, with flatten along axis. Without
//            open it is a globe that hides what is behind it.
//   still, balls  where its objects are, if the renderer never leaves them out.
//   thin    a ribbon that shows a line and no body.
//   far      it lies behind everything, like the sky.
//   of       the objects it speaks for, if its owner draws more than one thing.
//   least    how large it has to be in the picture before "How do we know?" names it (proof.js).
//   album    it is one of the telescope images, which share one line if there are many. telescope then says whose.
//   proof    how it is known, in the words of proof-sources.js. The caption leaves it out.
// With proven, a part with a proof of its own stands apart from the owner of its caption.
export function partsIn(scene, camera, proven = false) {
  const owned = new Map();
  (function walk(object, owner) {
    if (!object.visible) return;
    if (object.userData.shows || proven && object.userData.proof) owner = object;
    if (owner && drawable(object, camera)) owned.set(owner, owned.get(owner) ?? []).get(owner).push(object);
    for (const child of object.children) walk(child, owner);
  })(scene, null);
  const parts = new Map();
  for (const [owner, objects] of owned) {
    const { shows, proof } = owner.userData, said = [typeof shows === 'function' ? shows(camera) : shows].flat().filter(Boolean);
    const own = proven && (typeof proof === 'function' ? proof(camera) : proof);
    if (own) said.push({ ...own.at, proof: own });
    for (const shown of said) {
      parts.set({ light: 1, centre: owner.getWorldPosition(new T.Vector3()), axis: new T.Vector3(0, 1, 0).transformDirection(owner.matrixWorld), ...shown },
        shown.of ? objects.filter(object => shown.of.includes(object)) : objects);
    }
  }
  return parts;
}
export function layersIn(scene, camera) {
  const parts = partsIn(scene, camera), layers = [...parts.keys()], sight = sightOf(layers, camera);
  return layers.filter(layer => sight.adds(layer, parts.get(layer)));
}

// The words of a layer are its own, or they fall into one of these classes.
const CLASSES = { words: '', data: 'Data in this scene: ', reconstructed: 'Reconstructed: ', filled: 'Unmapped parts filled in: ', illustrated: 'Illustrated: ' };
export function creditOf(layers) {
  const images = layers.filter(layer => layer.album), album = images.length > 2 && albumLine(images);
  return Object.entries(CLASSES).map(([kind, title]) => {
    const said = [...new Set(layers.flatMap(layer => album && layer.album && kind === 'data' ? album : layer[kind] || []))];
    return said.length && title + said.join(title && kind !== 'data' ? ', ' : ' · ');
  }).filter(Boolean).join(' · ');
}
const NOTICES = { 'CC BY 4.0': CHANGED, 'CC BY 3.0': CHANGED_3, 'CC BY-NC 3.0 IGO': CHANGED_NC };
// The word on changes stands once, before the addresses of all licences in the picture.
export const licensed = credit => [credit, ...Object.keys(NOTICES).filter(licence => credit.includes(licence))
  .map((licence, i) => i ? NOTICES[licence].replace('Changed for this view. ', '') : NOTICES[licence])].filter(Boolean).join(' · ');

// The body that names the picture: the one on the open card, otherwise the
// largest. The body itself must be in the frame and not behind a nearer one, even if
// its rings or its glow look out, and fill a twentieth of its height unless its card
// is open. A body around the camera is a place and no subject.
export function subjectOf(layers, camera, held = null) {
  const sight = sightOf(layers, camera), size = layer => sight.size(layer) * camera.projectionMatrix.elements[5];
  return layers.filter(layer => layer.radius > 0 && size(layer) >= (layer.key === held ? .005 : .05))
    .sort((a, b) => (b.key === held) - (a.key === held) || size(b) - size(a)).find(sight.shows);
}

// place and slug are the neutral words for the title and the file name. The body
// that names the picture replaces both, or else a layer that brings its own place:
// a stage that the camera always looks at, or a body with the camera inside.
export function captionOf(scene, camera, { title = '', place = '', slug = '', held = null } = {}) {
  const layers = layersIn(scene, camera), body = subjectOf(layers, camera, held), sight = sightOf(layers, camera);
  const named = body ?? layers.find(layer => layer.place && layer.light > CLEAR && (!(layer.radius > 0) || sight.inside(layer)));
  return { slug: named?.key ?? slug, credit: licensed(creditOf(layers)),
    subject: [title, body?.name ?? named?.place ?? place].filter(Boolean).join(' · ') };
}
