// Words for the three views of Proxima b. The card uses tagline, stats, note and highlight, the reading panel uses
// intro, sections and sources. The class of evidence of each picture is in evidence-class.js. Every number is checked in scripts/test-proxima-climate.mjs or named in ALPHA-CENTAURI.md.
const simulation = ['Del Genio and colleagues on climates of Proxima b', 'https://doi.org/10.1089/ast.2017.1760'];
const model = ['Way and colleagues on the ROCKE-3D model', 'https://doi.org/10.3847/1538-4365/aa7a06'];
const maps = ['NExSS ROCKE-3D project, maps at NASA GISS', 'https://data.giss.nasa.gov/rocke3d/maps/'];
const rock = ['Kreidberg and Loeb on a bare Proxima b', 'https://arxiv.org/abs/1608.07345'];
const closeOrbit = ['A close orbit', 'The planet circles its star at about 4.8 per cent of the distance from Earth to the Sun. It receives about 64 per cent as much light as Earth.'];
const details = ['What the maps give', 'Sea, ice and clouds follow the published maps in cells up to 620 kilometres wide. Smaller details are an illustration.'];

export const PROXIMA_TEXT = {
  control: {
    label: 'Nitrogen air',
    tagline: 'Nobody has seen Proxima b and no map exists. With nitrogen air it could be an ocean that is partly frozen.',
    stats: [['Open sea', '42%'], ['Coldest place', '−59 °C'], ['Warmest place', '3 °C']],
    note: 'With nitrogen air at about the pressure of Earth, the simulation keeps 42 per cent of the sea open. Sea ice covers the rest.',
    highlight: 'Here one side always faces Proxima. The sea stays open under the star and in a belt along the equator.',
    intro: 'Nobody has seen Proxima b. This view shows one possible climate from a published computer simulation.',
    sections: [
      ['A possible climate', 'This is a hypothesis and no map of the planet exists. The simulation assumes one ocean without any land, nitrogen air and a little carbon dioxide.'],
      ['Open sea and ice', 'In this simulation 42 per cent of the sea stays open. The coldest place reaches 59 degrees below zero Celsius.'],
      ['Clouds hide the sea', 'Thin and thick clouds cover almost the whole planet. Switch them off to see the ice and the water below.'],
      details, closeOrbit
    ],
    sources: [simulation, model, maps]
  },
  co2: {
    label: 'Carbon dioxide air',
    tagline: 'Nobody has seen Proxima b and no map exists. With air of carbon dioxide it could be an ocean without any ice.',
    stats: [['Open sea', '100%'], ['Coldest place', '6 °C'], ['Warmest place', '18 °C']],
    note: 'With air of pure carbon dioxide at about the pressure of Earth, the simulation finds no ice at all. The whole ocean stays open.',
    highlight: 'Here one side always faces Proxima. The thickest clouds gather on that side and shade the sea below.',
    intro: 'Nobody has seen Proxima b. This view shows a warmer climate from a published computer simulation.',
    sections: [
      ['Another kind of air', 'This is a hypothesis and no map of the planet exists. The simulation assumes one ocean without any land and air of pure carbon dioxide.'],
      ['No ice anywhere', 'Carbon dioxide holds heat well. In this simulation the sea stays between 6 and 18 degrees Celsius, even on the night side.'],
      ['Clouds under the star', 'The star warms the same side all the time. Moist air rises there and the thickest clouds gather. Switch them off to see the open sea.'],
      details, closeOrbit
    ],
    sources: [simulation, model, maps]
  },
  rock: {
    label: 'Bare rock',
    tagline: 'Nobody has seen Proxima b and no map exists. If it has lost its air, it could be dark rock without any sea.',
    stats: [['Air', 'None'], ['Light returned', '10%'], ['Hottest place', '70 °C']],
    note: 'Outbursts of Proxima may have stripped away any air. The ground looks even here because nothing is known about its shape.',
    highlight: 'Without air, light and warmth end at the edge of night. Right under the star the ground would reach about 70 degrees Celsius.',
    intro: 'Nobody has seen Proxima b. This view shows how it could look if the planet has lost all its air.',
    sections: [
      ['A calculated view', 'This is a hypothesis and no map of the planet exists. The dark ground returns a tenth of the light and appears here 1.9 times as bright. Its fine texture is an illustration.'],
      ['Why the air may be gone', 'Proxima throws out strong bursts of radiation. Over billions of years they may have carried away the air and the water. Nobody knows whether that happened.'],
      ['Hot day and frozen night', 'Without air no wind carries warmth to the night side. Right under the star the bare ground would reach about 70 degrees Celsius.'],
      closeOrbit
    ],
    sources: [rock]
  }
};
export const PROXIMA_VIEW_LABEL = 'Three possible worlds';
export const PROXIMA_CLOUDS_LABEL = 'Clouds';
/** While the maps are not there, the card says why the planet is a plain sphere. */
export const PROXIMA_STATE_TEXT = {
  loading: 'The climate maps are loading.',
  stalled: 'The climate maps are taking too long to load. They still appear here if they arrive.',
  failed: 'The climate maps could not be loaded. The next visit tries again.'
};
/** The reading panel for that time. It speaks of the simulation, but not as if it were on screen. */
export const plainProxima = (view, state) => ({
  intro: 'Nobody has seen Proxima b. A plain sphere stands in for the planet here.',
  sections: [['What is missing', PROXIMA_STATE_TEXT[state] + ' The plain sphere only marks the place of the planet.'], view.sections[0], closeOrbit],
  sources: view.sources
});
