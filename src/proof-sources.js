// What a layer can say about how it is known: one class, what it is called in a
// sentence, and where it comes from. The layers use these words where they are built, in
// proof beside their caption (object.userData.shows), or in object.userData.proof if
// they carry no caption of their own. src/proof.js collects them for "How do we know?".

// The info panels name the same class for the same thing (evidence-class.js). A measurement is
// what an instrument recorded, unchanged in kind: a photograph, a radar map in even light, a
// place from a catalogue. Real images on a modelled globe, simulated light, a fitted orbit and
// filled gaps make a reconstruction.
export const CLASSES = {
  measured: { name: 'Measurement', means: 'Recorded by an instrument' },
  rebuilt: { name: 'Reconstruction', means: 'Built from real measurements' },
  supposed: { name: 'Hypothesis', means: 'Possible, not seen' },
  drawn: { name: 'Illustration', means: 'Drawn to help the eye' }
};

// Beside is, what and from a statement can hold:
//   many    the word for more than two of its kind, such as moons
//   images  who took the real images that a modelled globe wears, such as ['spacecraft']
//   filled  the name of such a body if its unseen parts are filled in
//   note    one more sentence that a visitor should not miss
//   stars   which stars these are: { name, parts: [[number, word]], rule, also }, or { made: true }
//           for points that have no counterpart in the sky. Numbers come from the loaded data,
//           also is one more sentence. A new layer of stars needs only this to appear in the
//           panel of every view, for example
//           { name: 'Gaia stars', parts: [[count, 'drawn']], rule: 'closer than 100 parsecs' }.
//   back    it stands behind everything else and is named last
//   at      for a part without a caption: its light, balls, still, thin or far, in the words of a layer
const known = is => (what, from, more) => ({ is, what, from: [from].flat().filter(Boolean), ...more });
export const measured = known('measured'), rebuilt = known('rebuilt'), supposed = known('supposed');
// An illustration can come from nowhere but the hand that drew it.
export const OWN = { label: 'Drawn for this documentary' };
export const drawn = (what, from = OWN, more) => known('drawn')(what, from, more);
// What the hand draws in the place of a file never has the class of the file. This one marks the place of an image.
export const OUTLINE = drawn('an outline where an image is missing', OWN, { at: { thin: true } });

const page = (label, url) => ({ label, url });
const photojournal = (label, name) => page(label, `https://science.nasa.gov/photojournal/${name}/`);
const usgs = (label, name) => page(label, `https://astrogeology.usgs.gov/search/map/${name}`);
const heasarc = (label, name) => page(label, `https://heasarc.gsfc.nasa.gov/W3Browse/${name}.html`);
const arxiv = (label, id) => page(label, `https://arxiv.org/abs/${id}`);

// The page to open for each source. The documents of this repository hold every address
// with its licence, version and processing. scripts/test-proof.mjs compares them.
export const FROM = {
  study: page('Study catalogue from Gaia DR4, release 2.1', 'https://doi.org/10.5281/zenodo.25637048'),
  firstSearch: page('Study catalogue from Gaia DR4, release 1.0.1', 'https://doi.org/10.5281/zenodo.25384688'),
  gaia: page('ESA Gaia DR4', 'https://gea.esac.esa.int/archive/documentation/GDR4/'),
  sky: page('NASA Deep Star Maps', 'https://svs.gsfc.nasa.gov/4851'),
  // The Solar System
  scope: page('Solar System Scope', 'https://www.solarsystemscope.com/textures/'),
  sun: page('NASA Solar Dynamics Observatory', 'https://sdo.gsfc.nasa.gov/data/'),
  eclipse: page('Eclipse photograph by C. Liefke', 'https://astro4edu.org/resources/media/ve826f38D945/'),
  jupiter: page('Hubble OPAL 2019', 'https://esahubble.org/images/heic1914b/'),
  jupiterCassini: page('Cassini and Juno maps by B. Jónsson', 'https://www.planetary.org/space-images/merged-cassini-and-juno'),
  opal: page('Hubble OPAL programme', 'https://archive.stsci.edu/hlsp/opal'),
  akatsuki: page('Akatsuki by ISAS/JAXA', 'https://doi.org/10.17597/isas.darts/vco-00016'),
  magellan: usgs('Magellan radar map', 'venus_magellan_global_c3_mdir_synthetic_color_mosaic_4641m'),
  earth: page('NASA Blue Marble', 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/'),
  clouds: page('NOAA-20 clouds', 'https://doi.org/10.5067/VIIRS/CLDPROP_L2_VIIRS_NOAA20.011'),
  moon: page('NASA Moon maps', 'https://science.nasa.gov/svs/cgi-moon-kit/'),
  marsHeights: page('MOLA heights of Mars', 'https://pds-geosciences.wustl.edu/missions/mgs/megdr.html'),
  ceres: photojournal('Dawn map of Ceres', 'colorized-map-of-ceres-mercator-projection'),
  pluto: photojournal('New Horizons maps', 'global-mosaics-of-pluto-and-charon'),
  phobos: usgs('Viking map of Phobos', 'phobos_viking_global_mosaic_5m'),
  io: usgs('Voyager and Galileo maps', 'io_voyager_galileo_ssi_global_mosaic_1km'),
  ganymede: usgs('Voyager and Galileo maps', 'ganymede_voyager_galileo_ssi_color_global_mosaic_1_4km'),
  callisto: usgs('Voyager and Galileo maps', 'callisto_galileo_voyager_global_mosaic_1km'),
  europa: page('Voyager and Galileo maps', 'https://commons.wikimedia.org/wiki/File%3AMoon_Europa_color_map.jpg'),
  titan: photojournal('Cassini maps', 'titan-global-map-june-2015'),
  triton: photojournal('Voyager 2 map of Triton', 'map-of-triton'),
  cassini: moon => photojournal('Cassini maps', `color-maps-of-${moon}-2014`),
  models: page('NASA 3D Resources', 'https://github.com/nasa/NASA-3D-Resources'),
  gaiaShield: page('ESA on the sunshield of Gaia', 'https://sci.esa.int/web/gaia/-/45313-deployable-sunshield'),
  gaiaMission: arxiv('The Gaia mission 2016', '1609.04153'),
  saturnRings: page('Ring table of Saturn', 'https://pds-rings.seti.org/saturn/saturn_rings_table.html'),
  saturnProfile: page('Ring profiles by Cassini and Voyager', 'https://pds-rings.seti.org/'),
  uranusRings: page('Ring table of Uranus', 'https://pds-rings.seti.org/uranus/uranus_rings_table.html'),
  eRing: photojournal('Cassini image of the E ring', 'the-enceladus-ring'),
  hexagon: photojournal('Cassini image of the hexagon', 'saturns-hexagon-as-summer-solstice-approaches'),
  plumes: {
    io: photojournal('New Horizons image of a plume', 'a-plumefall-on-io'),
    enceladus: photojournal('Cassini map of the jets', 'enceladus-jet-sources'),
    europa: page('Hubble on possible plumes', 'https://science.nasa.gov/missions/hubble/hubble-spots-possible-water-plumes-erupting-on-jupiters-moon-europa/'),
    triton: photojournal('Voyager 2 image of plumes', 'tritons-volcanic-plumes')
  },
  plutoHaze: photojournal('New Horizons image of the haze', 'plutos-blue-sky'),
  moonOrbits: page('JPL orbits of the moons', 'https://ssd.jpl.nasa.gov/sats/elem/sep.html'),
  borders: page('Natural Earth', 'https://www.naturalearthdata.com/'),
  // Stars and black holes
  proxima: page('NASA ROCKE-3D climate models', 'https://data.giss.nasa.gov/rocke3d/maps/'),
  bareRock: arxiv('Kreidberg and Loeb 2016', '1608.07345'),
  proximaB: page('Suárez Mascareño et al. 2025', 'https://doi.org/10.1051/0004-6361/202553728'),
  alphaCen: page('Akeson et al. 2021', 'https://doi.org/10.3847/1538-3881/abfaff'),
  nearStars: page('Gaia Collaboration 2026', 'https://arxiv.org/pdf/2612.03619v2'),
  habitable: arxiv('Kopparapu et al. 2014', '1404.5292'),
  s1: page('Beichman et al. 2025', 'https://doi.org/10.3847/2041-8213/adf53f'),
  proximaC: page('Damasso et al. 2020', 'https://doi.org/10.1126/sciadv.aax7467'),
  proximaD: page('Faria et al. 2022', 'https://doi.org/10.1051/0004-6361/202142337'),
  eht: page('Event Horizon Telescope', 'https://eventhorizontelescope.org/publications/first-sagittarius-event-horizon-telescope-results-iv-variability-morphology-and'),
  gravity: arxiv('GRAVITY Collaboration 2024', '2409.12261'),
  s301: arxiv('Abd El Dayem et al. 2026', '2607.12664'),
  youngStars: arxiv('von Fellenberg et al. 2022', '2205.07595'),
  gaiaHoles: page('Gaia Collaboration 2026', 'https://arxiv.org/pdf/2612.04279'),
  // Galaxies and the web
  arms: page('Reid et al. 2019', 'https://arxiv.org/pdf/1910.03357#page=5'),
  warp: page('Poggio et al. 2025', 'https://arxiv.org/pdf/2407.18659#page=8'),
  gaiaDr3: page('Gaia DR3', 'https://gea.esac.esa.int/archive/'),
  skyview: page('WISE and GALEX at NASA SkyView', 'https://skyview.gsfc.nasa.gov/'),
  dwarfs: page('McConnachie 2012', 'https://arxiv.org/pdf/1204.1562#page=89'),
  bridge: arxiv('OGLE-IV survey', '1405.7364'),
  planck: page('ESA Planck', 'https://www.esa.int/media/planck-s-view-of-the-cosmic-microwave-background'),
  cosmicflows: arxiv('Cosmicflows-4', '2209.11238'),
  twoMrs: heasarc('2MRS', 'catalog/twomassrsc'),
  sixDf: page('6dFGS', 'https://heasarc.gsfc.nasa.gov/w3browse/all/sixdfgs.html'),
  sdss: page('SDSS', 'https://www.sdss.org/dr18/data_access/'),
  desi: page('DESI DR1', 'https://data.desi.lbl.gov/doc/releases/dr1/'),
  clusters: heasarc('MCXC', 'rosat/mcxc'),
  legacy: page('Legacy Surveys', 'https://www.legacysurvey.org/acknowledgment/'),
  atlas3d: page('ATLAS3D', 'https://groups.physics.ox.ac.uk/atlas3d/tables.html'),
  m87: arxiv('Meyer et al. 2013', '1308.4633')
};

// The sky behind most scenes. Its publisher gives the number of stars. From another 'star'
// the sky would look different, so a view from there says where the map was made. At the 'centre'
// of the Galaxy it is no more than a backdrop.
const SKY_STARS = 1.7e9;
export const skyProof = place => (place === 'centre' ? drawn : measured)('the stars behind', FROM.sky, { back: true,
  note: place && (place === 'centre' ? 'The sky behind is a map made from Earth, not the view from this place.' : 'The stars behind are shown as seen from Earth.'),
  stars: { name: 'Stars behind', rule: `a NASA map of ${SKY_STARS / 1e9} billion catalogue stars` } });
