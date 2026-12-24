// Short captions and optional reading for Explore. No DOM, network or sensor access.
// Each call creates a fresh result so one open card cannot change another.
import { getShownProximaView, proximaClimateState } from './proxima-climate.js';
import { PROXIMA_TEXT, plainProxima } from './proxima-texts.js';

const nasa = (label, path) => ['NASA ' + label, 'https://science.nasa.gov/' + path + '/'];
const doi = (label, id) => [label, 'https://doi.org/' + id];
const paper = (label, id) => [label, 'https://arxiv.org/abs/' + id];
const esa = (label, slug) => ['ESA ' + label, 'https://www.esa.int/' + slug];
const jplPlanets = ['JPL planet measurements', 'https://ssd.jpl.nasa.gov/planets/phys_par.html'];
const jplMoons = ['JPL moon measurements', 'https://ssd.jpl.nasa.gov/sats/phys_par/'];
const jplOrbits = ['JPL moon orbits', 'https://ssd.jpl.nasa.gov/sats/elem/'];
const gaiaOps = ['ESA Gaia operations', 'https://esoc.esa.int/content/gaia'];
// The same wording for Earth in the Solar System and in the Gaia view. The
// shares are counted by scripts/pack-earth-clouds.mjs.
const cloudCoverage = ["Clouds that may be missing", "Over an estimated 18 percent of the globe no cloud thickness was measured, and the satellite was less than 66 percent sure of a clear sky. Cloud may be missing there. Another 1.5 percent, small gaps, was filled in."];
const cloudSource = doi('Cloud measurements, VIIRS on NOAA-20', '10.5067/VIIRS/CLDPROP_L2_VIIRS_NOAA20.011');
const romanFirst = nasa('first images from Roman', 'mission/roman-space-telescope/first-images');
const romanField = (name, slug) => nasa('Roman WFI view of ' + name, 'asset/roman/' + slug);

function reading(intro, details, ...references) {
  return {
    intro,
    sections: details.map(([heading, text]) => ({ heading, text })),
    sources: references.map(([label, url]) => ({ label, url }))
  };
}

function solarReading(id) {
  const planet = (name, intro, sections, ...refs) => {
    const path = id === 'earth_solar' ? 'earth' : ['pluto', 'ceres'].includes(id) ? 'dwarf-planets/' + id : id;
    const sizes = id === 'sun' ? [units] : id === 'moon' ? [jplMoons, jplOrbits] : [jplPlanets];
    return reading(intro, sections, nasa(name, path + '/facts'), ...sizes, ...refs);
  };
  const moon = (parent, name, intro, sections, ...refs) =>
    reading(intro, sections, nasa(name, parent + '/moons/' + id), jplMoons, jplOrbits, ...refs);
  switch (id) {
    case 'overview':
    case 'solar':
      return reading("The rocky planets huddle near the Sun. Beyond Mars, the planets get much bigger and the gaps between them widen.", [
        ["One familiar distance", "An astronomical unit is about 150 million kilometres, roughly the average distance between Earth and the Sun. Neptune orbits about 30 times that far out."],
        ["Reading this view", "The model compresses orbital distances and adjusts the sizes of some objects for visibility. Use the figures on the cards to compare real distances. The motion illustrates orbits at a faster pace."]
      ], nasa('Solar System', 'solar-system/facts'), nasa('Neptune', 'neptune/facts'));
    case 'sun':
      return planet('Sun', "The Sun shines because hydrogen nuclei join to make helium deep inside it. The light reaching Earth today left the Sun about eight minutes ago.", [
        ["Energy from the core", "At about 15 million degrees Celsius, nuclear fusion releases energy. It takes far longer for that energy to reach the visible surface than for light to cross the gap to Earth."],
        ["Different views", "The bright disc is the photosphere. Hydrogen light brings out gas above it. With the disc covered, the faint corona appears, here as photographed from Earth during the total eclipse of 8 April 2024."],
        ["What is measured", "The sunspots come from images taken in spring 2024. The Sun looks different today. The finest grain and the gas seen in hydrogen light are illustrations."]
      ], ['NASA/SDO images and their terms', 'https://sdo.gsfc.nasa.gov/data/rules.php'], ['Eclipse photograph by Carolin Liefke, CC BY 4.0, adapted', 'https://astro4edu.org/resources/media/ve826f38D945/']);
    case 'mercury':
      return planet('Mercury', "Mercury is closest to the Sun, yet some crater floors near its poles stay cold enough for ice.", [
        ["Permanent shade", "The planet's axis is nearly upright. Near the poles the Sun stays low, so raised crater rims can keep the ground beneath them in darkness."],
        ["Hot days and cold nights", "An almost airless surface can reach about 430 degrees Celsius in sunlight and cool to about 180 degrees below zero at night. Conditions vary with location."]
      ]);
    case 'venus':
      return planet('Venus', "Venus is close to Earth in size. Its thick blanket of carbon dioxide makes it the hottest planet in the Solar System.", [
        ["Heat trapped below the clouds", "Near the ground, temperatures reach about 465 degrees Celsius. The weight of the atmosphere creates over 90 times the pressure at sea level on Earth."],
        ["Seeing the ground", "Ordinary photographs show clouds. The Magellan spacecraft mapped the terrain with radar, using the echoes of radio pulses to see through the cloud cover."],
        ["The cloud map", "A reconstruction from ten ultraviolet images by the Akatsuki orbiter, 19 to 23 February 2018. The clouds moved in between, so the map shows no single moment. The poles are filled in. ISAS/JAXA, CC BY 4.0."],
        ["Two views of the clouds", "To the eye, Venus is almost blank. The natural view shows about a third of the measured contrast, a choice that keeps the clouds visible. The ultraviolet view shows it in grey and raises it 1.7 times."],
        ["The radar view", "Magellan lit the ground with its own radar and measured the echo, so this view has no night side. The orange colour is simulated. Some patches near the poles look filled in. NASA, JPL, USGS."]
      ], nasa('Magellan radar map', 'image-detail/venus-2'), doi('Akatsuki cloud images', '10.17597/isas.darts/vco-00016'),
      ['USGS Magellan mosaic', 'https://astrogeology.usgs.gov/search/map/venus_magellan_global_c3_mdir_synthetic_color_mosaic_4641m'], paper('Mallama and colleagues on the colour', '1609.05048'), paper('Pérez-Hoyos and colleagues on the clouds', '1801.03820'));
    case 'earth_solar':
      return planet('Earth', "Oceans cover about seven tenths of Earth. Clouds carry some of that water across the continents before it falls as rain or snow.", [
        ["Land and sea", "The average radius of Earth is about 6,371 kilometres. The equator bulges a little as the planet spins, so a measurement from pole to pole is shorter than one across the equator."],
        ["Clouds from a satellite", "VIIRS, an instrument on the NOAA-20 satellite, measured most of these clouds on 20 March 2026. Thicker clouds reflect more light and look brighter. This is not today's weather."],
        ["Where that day has gaps", "Strips along the date line and south of India come from 19 March. Within about ten degrees of each pole there was too little daylight to measure, so neighbouring clouds of that earlier day fill the gap."],
        cloudCoverage,
        ["What is simplified", "All clouds float 6 kilometres up, and thicker ones are taken to rise higher. Clouds, land and city lights come from different years. The auroras are illustrations, and one steady wind is assumed for every sea."]
      ], cloudSource);
    case 'mars':
      return planet('Mars', "Mars is cold and dry today. Branching valleys and ancient lake beds preserve evidence that water once flowed across its surface.", [
        ["Reading a delta", "A river slows as it enters a lake and drops the sediment it carried. Fan-shaped deposits at the mouths of ancient Martian channels preserve that pattern."],
        ["Evidence in rocks", "Some minerals identified on Mars form in liquid water. The rocks constrain local conditions in the past, while the duration of a warm climate remains uncertain."],
        ["Measured heights", "Until 2001 the laser MOLA on Mars Global Surveyor measured the ground from orbit. This scene uses one height every ten kilometres at the equator, at true scale. NASA/JPL/GSFC."],
        ["Real shadows", "For every point the real horizon at sunrise and sunset is worked out from those heights. So craters fill with darkness first, and high volcanoes stay lit while the plains around them lie in the night."]
      ], ['MOLA height maps at NASA PDS','https://pds-geosciences.wustl.edu/missions/mgs/megdr.html']);
    case 'jupiter':
      return planet('Jupiter', "Jupiter's stripes are clouds moving in opposite directions. The Great Red Spot is a storm wide enough to span Earth.", [
        ["A short day", "Jupiter turns in just under ten hours. Winds carry different bands at different speeds, so following one cloud gives only its local motion."],
        ["A moving surface", "The visible cloud tops sit above deeper layers of gas. The outline and colour of the Great Red Spot change over time, and this scene represents one appearance."],
        ["The view of 2019", "Hubble OPAL. NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley). The map blends into Solar System Scope imagery near the poles. Band drift is illustrative."],
        ["The view of 2000", "Cassini images of December 2000 joined with poles by Juno, a reconstruction by Björn Jónsson. Green and red were partly computed. Contrast is raised 1.5 times. NASA/JPL-Caltech/SSI/SwRI/MSSS/ASI/INAF/JIRAM, CC BY 3.0."],
        ["Two measures of size", "A sphere with the same volume would have a radius of 69,911 kilometres. Jupiter bulges at the equator. The size comparison uses its larger equatorial radius of 71,492 kilometres."]
      ], units, ['Hubble OPAL map','https://esahubble.org/images/heic1914b/'],['Cassini and Juno map','https://www.planetary.org/space-images/merged-cassini-and-juno'],['Solar System Scope maps','https://www.solarsystemscope.com/textures/']);
    case 'saturn':
      return planet('Saturn', "Saturn's rings look solid from a distance. Each speck of ice follows its own orbit.", [
        ["Inside a ring", "Particle sizes range from fine dust to large blocks. Material close to Saturn goes round faster than material farther away, so the rings cannot turn as a single sheet."],
        ["A view from the side", "The main rings are exceptionally thin for their width. Seen almost edge on, most of their broad reflective surface disappears from view."],
        ["How the rings were measured", "Cassini watched the star Beta Centauri flicker behind the rings in 2008. The light that came through gives their density every ten kilometres. The Voyager cameras measured the brightness of both sides."],
        ["Measured and continued", "Each of the 4,096 steps outwards is a measurement. A light law carries the brightness on to the angles of this view. The colour is a mean for each region, and the rings are drawn as circles without spokes."]
      ], ['Ring data at NASA PDS','https://pds-rings.seti.org/'], doi('Colwell and colleagues on the star occultations', '10.1088/0004-6256/140/6/1569'), paper('Mallama and colleagues on the brightness of Saturn', '1609.05048'));
    case 'uranus':
      return planet('Uranus', "Uranus spins almost on its side. A season there lasts about 21 Earth years.", [
        ["A tilted axis", "The rotation axis is tilted by about 98 degrees from the upright direction. During part of the orbit one pole stays sunlit while the other lies in darkness."],
        ["A long year", "A circuit of the Sun takes about 84 Earth years. The cause of the extreme tilt remains uncertain, with an ancient impact among the possibilities."],
        ["The cloud map", "Measured by Hubble on 19 October 2026 in red, green and blue light. NASA, ESA, A.A. Simon and M.H. Wong, OPAL, CC BY 4.0. The mean colour is near what the eye would see. Contrast is raised 1.5 times."],
        ["Measured and filled in", "Hubble saw the north, down to about 10 degrees above the equator. The rest continues the nearest measured colour as a reconstruction. The direction of the axis in this scene is staged."]
      ], ['Hubble OPAL maps','https://archive.stsci.edu/hlsp/opal'], doi('Irwin and colleagues on the colours', '10.1093/mnras/stad3761'));
    case 'neptune':
      return planet('Neptune', "At Neptune the Sun looks small, yet winds high in the atmosphere can exceed 2,000 kilometres an hour.", [
        ["Tracking clouds", "Repeated images let astronomers follow clouds across the planet. Their apparent motion reveals wind speeds at the heights where those clouds form."],
        ["A distant orbit", "Sunlight spreads over a larger area on the way out. At about 30 times Earth's distance from the Sun, Neptune receives roughly one nine-hundredth as much sunlight per square metre."],
        ["The cloud map", "Measured by Hubble on 28 September 2019 in red, green and blue light. NASA, ESA, A.A. Simon and M.H. Wong, OPAL, CC BY 4.0. The mean colour is near what the eye would see. The contrast is doubled."],
        ["Measured and filled in", "The dark spot near 19 degrees north is absent from the maps of 2026. Hubble saw as far as about 40 degrees north. Beyond that, the nearest measured colour continues as a reconstruction."]
      ], ['Hubble OPAL maps','https://archive.stsci.edu/hlsp/opal'], doi('Irwin and colleagues on the colours', '10.1093/mnras/stad3761'));
    case 'pluto':
      return planet('Pluto', "Part of Pluto's pale heart is a glacier of frozen nitrogen. Even at this distance from the Sun, ice can flow.", [
        ["A soft glacier", "Nitrogen ice deforms under its own weight. Water ice stays hard enough in Pluto's cold conditions to form mountains beside the plains."],
        ["One close encounter", "New Horizons photographed Pluto during its 2015 flyby. The approaching spacecraft saw one side in much finer detail than the other."]
      ], nasa('New Horizons', 'mission/new-horizons'));
    case 'ceres':
      return planet('Ceres', "The largest body in the asteroid belt has bright patches of salt. They hint at salty water beneath the surface.", [
        ["Inside Occator", "Dawn photographed bright deposits inside the roughly 90 kilometre crater. One interpretation is that brine reached the surface and left salts as the water escaped."],
        ["A limit on the evidence", "The deposits record earlier fluid movement. Their brightness alone cannot tell how much liquid is still present underground."]
      ], nasa('Dawn observations', 'image-article/apod-2018-july-19-cerealia-facula'));
    case 'moon':
      return planet('Moon', "The Moon turns once during each trip around Earth. That keeps nearly the same face in view.", [
        ["Two clocks", "The Moon circles Earth in about 27.3 days. Earth moves along its own orbit too, so just over 29 days pass from one new Moon to the next."],
        ["Sunlight on the far side", "The far side has days and nights too. The changing phase seen from Earth depends on how much of the sunlit half faces Earth."],
        ["Measured heights", "The laser LOLA on the Lunar Reconnaissance Orbiter measures the ground from orbit. This scene uses one height about every five kilometres at the equator, at true scale. NASA/GSFC, Ernie Wright (USRA)."],
        ["Real shadows", "For every point the real horizon at sunrise and sunset is worked out from those heights. That is why the shadows of the crater rims grow long towards the night side. Craters below 15 kilometres look soft."]
      ], ['LOLA heights in the CGI Moon Kit','https://science.nasa.gov/svs/cgi-moon-kit/']);
    case 'phobos':
      return moon('mars', 'Phobos', "Phobos races around Mars so quickly that it rises in the west and sets in the east.", [
        ["A fast orbit", "One circuit takes about 7 hours and 40 minutes. Mars itself takes more than 24 hours to turn once, so the moon overtakes the surface."],
        ["An enormous scar", "Stickney crater is about 9 kilometres across. The whole moon is only about 22 kilometres across on average, with an irregular outline."]
      ]);
    case 'deimos':
      return moon('mars', 'Deimos', "The smaller moon of Mars looks smoother than its neighbour Phobos. Loose material has partly filled many old craters.", [
        ["Small and uneven", "Deimos has a mean radius of about 6 kilometres. The mean describes a sphere of similar volume, so it only approximates the dimensions of this irregular moon."],
        ["A slower circuit", "Deimos takes about 30 hours to go round Mars. Its orbit lies farther out than the much faster path of Phobos."]
      ]);
    case 'io':
      return moon('jupiter', 'Io', "Hundreds of volcanoes reshape Io. Much of their heat comes from the way Jupiter and neighbouring moons tug on it.", [
        ["A changing pull", "Europa and Ganymede keep Io's orbit slightly elongated. As its distance from Jupiter varies, the moon flexes and friction heats the interior."],
        ["A young surface", "Fresh deposits cover old impact scars. Individual eruptions change quickly, so the plumes in this scene illustrate volcanic activity without tracking particular vents."]
      ]);
    case 'europa':
      return moon('jupiter', 'Europa', "Europa's cracked ice may cover a salty ocean. A magnetic measurement gave one of the strongest clues.", [
        ["A signal from below", "Galileo measured a magnetic response as Jupiter's field swept past Europa. A deep layer that conducts electricity, such as salty water, can produce that response."],
        ["What remains open", "The depth of the ocean and the ice thickness depend on models. Liquid water makes Europa interesting for studies of habitability. No evidence of life has been found there."]
      ], nasa('Europa Clipper', 'mission/europa-clipper/why-europa-ingredients-for-life'));
    case 'ganymede':
      return moon('jupiter', 'Ganymede', "Ganymede is larger than Mercury and has its own magnetic field. Auroras glow above its poles.", [
        ["Size and mass", "A diameter of about 5,260 kilometres makes Ganymede the largest moon in the Solar System. Its mixture of rock and ice gives it a lower density than Mercury."],
        ["A magnetic clue", "Changes in the auroras help scientists investigate a possible ocean beneath the ice. Its inferred depth depends on how the interior is modelled."]
      ]);
    case 'callisto':
      return moon('jupiter', 'Callisto', "Callisto has kept an extraordinary record of impacts. Bright scars overlap across its ancient surface.", [
        ["Counting impacts", "Old terrain normally accumulates more craters than younger terrain. Converting that comparison into an age depends on the number of impactors through time."],
        ["Below the surface", "Galileo measurements suggest that a salty layer of liquid water could lie beneath the ice. The visible scars alone reveal little about its depth."]
      ]);
    case 'mimas':
      return moon('saturn', 'Mimas', "One impact left a crater roughly a third as wide as Mimas itself.", [
        ["A close comparison", "Herschel crater spans about 130 kilometres on a moon roughly 400 kilometres across. Its central peak stands above a broad floor."],
        ["Why the outline changes", "Mimas is slightly elongated. Its orientation stays tied to Saturn as it orbits, so a different viewing angle can alter the apparent shape."]
      ]);
    case 'enceladus':
      return moon('saturn', 'Enceladus', "Jets of ice and water vapour escape through cracks near the south pole. They carry material from an ocean hidden beneath the crust.", [
        ["Sampling a plume", "Cassini flew through material ejected into space and detected salts and organic compounds. These samples help investigators study water that a camera cannot see."],
        ["A question about life", "The chemistry gives clues about conditions that could support life. It does not establish that organisms live in the ocean."]
      ]);
    case 'tethys':
      return moon('saturn', 'Tethys', "An immense trough cuts across much of Tethys. The ground beneath it consists largely of water ice.", [
        ["Ithaca Chasma", "This valley runs roughly 2,000 kilometres across a moon only about 1,060 kilometres in diameter. Its length follows the curved surface."],
        ["An icy interior", "The low average density points to a large share of ice. The way the long fracture formed remains uncertain."]
      ]);
    case 'dione':
      return moon('saturn', 'Dione', "Fine white lines on Dione turned out to be steep walls of ice catching sunlight.", [
        ["A closer look", "Voyager images showed pale wisps. Cassini resolved them into canyon walls, in places hundreds of metres high."],
        ["Reading the sequence", "Some fractures cut across older craters. Where the features intersect, their order gives evidence of when the crust broke relative to the impact."]
      ]);
    case 'rhea':
      return moon('saturn', 'Rhea', "Rhea is Saturn's second largest moon. Its low density suggests that much of its bulk is ice.", [
        ["Weighing a moon", "A passing spacecraft changes speed under Rhea's gravity. Combining that effect with the moon's measured size gives a density close to 1.2 times that of liquid water."],
        ["An uncertain interior", "Ice mixed with rock can explain the density. More than one distribution of those materials can give a similar result."]
      ]);
    case 'titan':
      return moon('saturn', 'Titan', "Rain feeds rivers, lakes and seas on Titan. In the deep cold, the rain is liquid methane.", [
        ["Seeing through haze", "Radar on Cassini could penetrate Titan's orange haze. Very smooth surfaces reflected little signal back to the spacecraft, helping to reveal lakes."],
        ["A landing in 2005", "The Huygens probe descended through the thick atmosphere and measured conditions at one landing site. Conditions elsewhere vary with terrain and season."]
      ], nasa('Huygens probe', 'mission/cassini-huygens'));
    case 'iapetus':
      return moon('saturn', 'Iapetus', "One side of Iapetus is much darker than the other. Astronomers noticed its changing brightness centuries before a spacecraft saw it close up.", [
        ["Ice on the move", "Dark terrain absorbs more sunlight. Ice there can turn directly into vapour and settle again on colder, brighter ground, making the contrast stronger."],
        ["Mountains near the equator", "A ridge rises roughly 10 kilometres in places. Its origin is still under investigation."]
      ]);
    case 'miranda':
      return moon('uranus', 'Miranda', "Miranda is less than 500 kilometres across, yet its surface holds cliffs, valleys and large patches of folded terrain.", [
        ["A patchwork of ages", "Three regions called coronae have bands of ridges and relatively few craters. They appear to have been reshaped after the more heavily scarred terrain around them."],
        ["Limited coverage", "Voyager 2 saw Miranda during a single flyby. The visible terrain cannot settle how much heat once came from the moon's interior."]
      ]);
    case 'ariel':
      return moon('uranus', 'Ariel', "Ariel's surface warms and cools quickly as the sunlight changes. That gives a clue to the texture of the ground.", [
        ["Heat at the surface", "A porous layer can slow the transfer of heat into deeper material. Rapid temperature changes support that explanation, although the grain structure is uncertain."],
        ["A familiar face", "Ariel keeps the same side towards Uranus. The moon rotates once in the roughly two and a half Earth days it takes to complete an orbit."]
      ]);
    case 'umbriel':
      return moon('uranus', 'Umbriel', "A bright ring stands out on one of the darkest large moons in the Solar System.", [
        ["An unexpected contrast", "Voyager 2 recorded the ring during its 1986 flyby. It spans about 140 kilometres, more than a tenth of the moon's diameter."],
        ["An open question", "Umbriel's old, cratered surface reflects little sunlight. Flyby images leave the origin of the bright material in the ring uncertain."]
      ]);
    case 'titania':
      return moon('uranus', 'Titania', "Long valleys cut across Titania, the largest moon of Uranus. They suggest that its icy crust once stretched.", [
        ["Tracing a fracture", "Shadowed edges reveal faults running in different directions. Some valleys extend for about 1,600 kilometres along the surface."],
        ["Bright walls", "Some slopes reflect more light than their surroundings. Frost is one possible explanation, but brightness alone cannot determine composition."]
      ]);
    case 'oberon':
      return moon('uranus', 'Oberon', "Oberon's surface carries many more impact scars than nearby Ariel. That suggests much of the visible ground has survived for longer.", [
        ["A brief visit", "Voyager 2 passed Uranus in January 1986. Only the sunlit part of Oberon could be photographed in visible light during that encounter."],
        ["Reading a landscape", "Craters can overlap and erase one another. The surviving craters help compare the ages of nearby regions."]
      ]);
    case 'triton':
      return moon('neptune', 'Triton', "Triton travels around Neptune in the opposite direction to the planet's spin. Its orbit suggests it was captured.", [
        ["A backwards orbit", "One lap takes about 5.9 Earth days. Large moons formed in a disc around a planet usually travel in the same direction as that planet turns."],
        ["A possible origin", "Triton resembles icy bodies beyond Neptune. A past encounter could have left it bound to the planet, although the details are uncertain."]
      ]);
    case 'charon':
      return moon('dwarf-planets/pluto', 'Charon', "Pluto and Charon always show each other the same face. From part of Pluto, Charon would hang in almost the same place in the sky.", [
        ["A shared rhythm", "The two bodies rotate once in the roughly 6.4 Earth days they take to circle their shared centre of mass."],
        ["An unusually large partner", "Charon measures about 1,210 kilometres across, just over half the diameter of Pluto. The pair's centre of mass lies outside Pluto."]
      ]);
    default:
      return null;
  }
}

function missionReading(id) {
  switch (id) {
    case 'parker':
      return reading("Parker Solar Probe flew through the Sun's outer atmosphere. It sampled the stream of particles that later sweeps past Earth.", [
        ["A first crossing", "In 2021 the spacecraft crossed into the corona, where magnetic forces still strongly influence the escaping gas. The boundary moves with solar activity."],
        ["Measuring the solar wind", "Instruments record particles and fields along the flight path. A single pass samples only part of the atmosphere, so successive orbits matter."]
      ], nasa('Parker Solar Probe', 'mission/parker-solar-probe'));
    case 'iss':
      return reading("The International Space Station circles Earth in roughly 90 minutes. Its crew can see about 16 sunrises in a day.", [
        ["Why objects float", "Earth's gravity keeps the station moving along a curved path. The crew and everything around them fall together, so loose objects appear to float."],
        ["Where to look", "The orbit changes as the atmosphere slows the station and engines lift it back up. The scene illustrates the orbit without tracking its current position."]
      ], ['NASA station facts', 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/']);
    case 'tess':
      return reading("Four cameras on TESS watch stars for repeated dips in brightness. A planet crossing a star can leave just such a pattern.", [
        ["The size of a shadow", "For a small dark planet crossing a uniformly bright star, the fraction of light blocked is close to the fraction of the stellar disc it covers."],
        ["Checking the signal", "A pair of stars eclipsing each other can mimic a planet. Follow-up observations help establish what caused the dimming."]
      ], nasa('TESS', 'mission/tess'), nasa('TESS cameras', 'exoplanets/tess-spacecraft/cameras'));
    case 'jwst':
      return reading("Webb's golden mirror collects infrared light. A large sunshield keeps the telescope cold enough to detect faint heat signals.", [
        ["Eighteen mirrors working together", "Eighteen hexagonal segments line up to form a mirror about 6.5 metres across. Precise adjustments allow the light from each segment to combine into one image."],
        ["Why orbit so far away?", "Webb circles a region called L2, about 1.5 million kilometres beyond Earth. This keeps the Sun, Earth and Moon on the shielded side for most observations."],
        ["Reading the colours", "Infrared light lies beyond human vision. Published pictures assign visible colours to different bands of that light."]
      ], nasa('Webb fact sheet', 'mission/webb/fact-sheet'));
    case 'roman':
      return reading("NASA released Roman's first images on 7 December 2026. Its Wide Field Instrument picks out individual stars across crowded regions of sky.", [
        ["A wide view", "Roman's 2.4 metre mirror gathers infrared light. In the mosaic of the Galactic centre, a dark band of dust branches across a dense field of stars."],
        ["Stars that change", "Repeated visits to the Large Magellanic Cloud caught stars brightening and fading in its crowded central bar. The rhythm of each star helps identify its type."],
        ["Young stars in Orion", "Roman resolved discs of gas and dust around young stars in the Orion Nebula. Some of these discs may form planets."],
        ["Beyond the Milky Way", "Faint shells around Fornax A hint at a past merger. In a separate field, Roman captured images and spectra of galaxies in the direction of the cluster Abell 3128."],
        ["Planets through gravity", "When a foreground star bends the light of a more distant star, it can briefly brighten the background star. A planet can add a short change to that signal."]
      ], romanFirst, nasa('Roman launch', 'mission/roman-space-telescope/roman-launch'), nasa('Roman mission', 'mission/roman-space-telescope'), nasa('Roman observatory', 'mission/roman-space-telescope/observatory-technical'));
    case 'bennu':
      return reading("Bennu is a loose collection of rock held together by weak gravity. A spacecraft brought a small part of it back to Earth.", [
        ["A sample from space", "OSIRIS-REx collected material in October 2020. A return capsule delivered the rocks and dust to Earth in September 2023."],
        ["What one sample can tell", "Laboratory instruments can examine individual grains for clues to the early Solar System. The material comes from one site on a varied surface."]
      ], nasa('OSIRIS-REx', 'mission/osiris-rex'), nasa('Mass of the returned sample', 'blogs/osiris-rex/2024/02/15/nasa-announces-osiris-rex-bulk-sample-mass'));
    case 'juno':
      return reading("Juno sweeps over Jupiter's poles. Tiny changes in its speed give clues about the giant planet's hidden interior.", [
        ["A gravity experiment", "Jupiter pulls a little harder where more mass lies beneath the spacecraft. The resulting shifts in a radio signal reveal small changes in Juno's motion."],
        ["Below the clouds", "Gravity measurements restrict how mass could be distributed inside Jupiter. Several internal structures can fit similar measurements."]
      ], nasa('Juno mission', 'mission/juno'));
    case 'cassini':
      return reading("Cassini spent 13 years exploring Saturn and its moons. It carried a second explorer, Huygens, down to Titan.", [
        ["Two vantage points", "Cassini mapped Titan from orbit around Saturn. Huygens descended through Titan's haze and reached the surface in January 2005, sampling the atmosphere on the way."],
        ["A historical orbit", "Cassini entered Saturn's atmosphere in September 2017. Its flight here recalls the observing years."]
      ], nasa('Cassini mission', 'mission/cassini'), nasa('Cassini measurements', 'mission/cassini/cassini-quick-facts'), nasa('Huygens probe', 'mission/cassini-huygens'));
    case 'voyager':
      return reading("Voyager 1 has travelled so far that a radio signal takes roughly a day to reach Earth.", [
        ["Crossing a boundary", "In August 2012 Voyager 1 crossed the heliopause. This is the boundary between the bubble formed by the solar wind and the surrounding interstellar environment."],
        ["A moving distance", "A light-day is the distance light travels in 24 hours, about 26 billion kilometres. The separation changes as Earth orbits and Voyager travels outwards."]
      ], nasa('Voyager 1', 'mission/voyager/voyager-1'), nasa('Voyager and the light-day', 'mission/voyager/voyager-1/voyager-1-what-is-a-light-day'));
    case 'comet67p':
      return reading("Comet 67P has two rounded lobes joined by a narrow neck. The layers inside them suggest that two smaller bodies came together.", [
        ["Following the layers", "Rosetta's camera traced terraces and exposed layers on the cliffs. Their different orientations fit two separate centres better than one continuous body."],
        ["Near the Sun", "Heating turns some of the frozen material directly into gas. Escaping gas carries dust with it, changing the appearance of the comet along its orbit."]
      ], esa('structure of 67P', 'media/the-comet-s-two-lobes'), esa('Rosetta', 'articles/about-us/directorates/science/rosetta/rosetta-factsheet'));
    case 'rosetta':
      return reading("Rosetta travelled alongside a comet as it approached the Sun. Its small lander Philae touched down on the nucleus.", [
        ["Time to watch a comet change", "Rosetta reached comet 67P in 2014. By staying close, it could observe how sunlight changed activity on different parts of the nucleus."],
        ["Two landings", "Philae reached the comet on 12 November 2014. The Rosetta orbiter ended its own mission with a controlled descent on 30 September 2016."]
      ], esa('Rosetta mission', 'articles/about-us/directorates/science/rosetta/rosetta-factsheet'));
    case 'halley':
      return reading("Halley's Comet returns to the inner Solar System roughly once in a human lifetime. Its next visit is expected in 2061.", [
        ["An uneven timetable", "The comet last passed close to the Sun in 1986. Gravitational pulls from planets can change the interval between visits by several years."],
        ["Two kinds of tail", "Sunlight pushes dust grains away from the Sun. Charged gas responds to the solar wind, so the two tails can point in different directions."]
      ], nasa('Halley', 'solar-system/comets/1p-halley'));
    case 'earth':
      return reading("Gaia's journey was guided from Europe. Teams in Germany and Spain handled different parts of the mission.", [
        ["Flying the spacecraft", "ESA's mission control centre in Darmstadt tracked Gaia's path, sent commands and planned manoeuvres around the distant L2 point."],
        ["From signals to science", "The science operations centre near Madrid coordinated scientific operations. Turning repeated observations into a star catalogue requires further calibration and analysis."],
        cloudCoverage
      ], gaiaOps, cloudSource);
    case 'gaia':
      return reading("Gaia repeatedly measured where stars appeared in the sky. Their tiny apparent shifts reveal distance and motion.", [
        ["A moving viewpoint", "As Gaia travelled around the Sun, nearby stars appeared to shift against the distant sky. This repeating change of angle is called parallax."],
        ["Why repeated visits matter", "A star also moves through space. Measurements spread over several years help separate its motion from the annual parallax pattern."],
        ["The orbit shown here", "During observations Gaia circled the L2 region about 1.5 million kilometres beyond Earth. The view reconstructs its observing years. The spacecraft retired in 2025."],
        ["The spacecraft on screen", "The 10.2 metre shield, the tent, the mirrors and the angle between the openings follow published dimensions. Others, such as the height of the openings, are estimated from photographs. Small parts are an illustration."],
        ["Added light and beams", "In space the side behind the shield is almost black. The weak light there is added as an aid to the eye. The pale beams only mark the two directions of view, 106.5 degrees apart. Gaia sent out no light."]
      ], gaiaOps, ['ESA Gaia sunshield', 'https://sci.esa.int/web/gaia/-/49710-gaia-sunshield-deployment-test'], paper('The Gaia mission', '1609.04153'));
    default:
      return null;
  }
}

function nebulaReading(id) {
  switch (id) {
    case 'M1_CRAB':
      return reading("Astronomers saw a new star in the sky in 1054. The tangled cloud left by that explosion is the Crab Nebula.", [
        ["A new kind of star", "The collapsing core formed a rapidly spinning neutron star. Beams of radiation sweep past Earth at regular intervals, so the object appears to pulse."],
        ["Visible filaments", "At about 6,500 light-years, Hubble resolves threads of expanding gas. Between them, fast particles moving through magnetic fields produce a diffuse glow. Overlapping threads can lie at different depths."]
      ], ['ESA Hubble image of the Crab', 'https://esahubble.org/images/heic0515a/']);
    case 'NGC7293_HELIX':
      return reading("The Helix formed when an ageing star shed its outer layers. Small, dense knots in the gas have tails that point away from the hot stellar remnant.", [
        ["Close to Earth", "At roughly 650 light-years, the Helix is close enough for telescopes to resolve individual knots. The processes that formed so many of them remain uncertain."],
        ["A misleading name", "Astronomers call this a planetary nebula because some such clouds looked like small discs through early telescopes. The gas came from a star."]
      ], ['ESA Hubble image of the Helix', 'https://esahubble.org/images/heic0307a/'], ['ESA Webb study of the Helix', 'https://esawebb.org/news/weic2601/']);
    case 'M57_RING':
      return reading("The Ring Nebula is a shell of gas seen nearly end on. Looking through its thicker rim makes a bright ring appear in the sky.", [
        ["Depth in a flat picture", "An elongated inner structure passes through a broader ring of gas. The image combines Hubble observations with a view of the outer halo from the Large Binocular Telescope."],
        ["Reading the colours", "The blue centre traces helium. Light from nitrogen and sulphur contributes to the red outer ring. These colours distinguish gases observed through different filters."],
        ["A distance from Gaia", "The central star shifts slightly against the background as Earth orbits the Sun. This parallax places the star about 2,580 light-years away with an uncertainty of roughly 100 light-years."]
      ], ['ESA Hubble and LBT composite', 'https://esahubble.org/images/heic1310b/'], nasa('Hubble and M57', 'mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-57'), paper('Ring Nebula distance and structure', '2308.09027'));
    case 'M2_9_TWINJET':
      return reading("A pair of stars lies between the two wings of the Twin Jet Nebula. Gas has escaped in opposite directions.", [
        ["A changing pattern", "Over several decades, bright patches in the inner wings have shifted. The pattern appears to turn around the central stars roughly once a century."],
        ["Timing an outflow", "The outer dust knots may have travelled for about 2,500 years at a steady speed. Their motion suggests a distance of 4,240 light-years, uncertain by about 650 light-years."]
      ], paper('Corradi and colleagues on the outflow', '1102.5634'), ['ESA Hubble image of the Twin Jet', 'https://esahubble.org/images/heic1518a/']);
    case 'M42_ORION':
      return reading("The hazy patch in Orion's sword is a cloud where stars are forming. Infrared light reveals young stars hidden by dust.", [
        ["Seeing through a cloud", "Dust absorbs and scatters visible light more readily than much of the infrared light detected by Spitzer. The densest regions can still hide what lies behind them."],
        ["A colour translation", "Spitzer recorded four bands of infrared light. Blue mainly shows starlight, while orange and red reveal dust warmed by stars. Green picks out hot gas and dust."],
        ["A closer look with Roman", "A separate mosaic from Roman combines eight views of the nebula. Around some young stars it reveals small discs of gas and dust where planets may form."],
        ["Locating the cloud", "Radio measurements place the Orion Nebula Cluster about 1,270 light-years away, with an uncertainty of roughly six light-years. The cloud extends both in front of and behind the cluster."]
      ], ['NASA Spitzer view of Orion', 'https://www.spitzer.caltech.edu/image/ssc2006-16a1-orion-in-the-infrared'], ['Spitzer position of the Orion Nebula', 'https://www.spitzer.caltech.edu/image/ssc2006-21a1-orion-nebula'], paper('Radio parallaxes in Orion', '2602.22048'), romanField('Orion', 'orion-nebula'), romanFirst);
    case 'NGC3324_CARINA':
      return reading("The Cosmic Cliffs are the edge of a cavity in a cloud of gas and dust. Hot young stars have carved into the cloud.", [
        ["Where the light comes from", "Intense ultraviolet light and winds from stars beyond the top of the original Webb image erode the rim. The region lies roughly 7,600 light-years away."],
        ["A small part of Carina", "Webb's near-infrared image covers part of NGC 3324 in the larger Carina complex. The marker identifies the observed field. Its colours represent infrared wavelengths."]
      ], ['ESA and Webb on the Cosmic Cliffs', 'https://esawebb.org/images/weic2205a/']);
    case 'NGC6543_CATEYE':
      return reading("Faint rings surround the bright centre of the Cat's Eye. They preserve a record of gas lost by an ageing star.", [
        ["Counting shells", "Hubble images reveal at least eleven concentric shells. Their spacing suggests that the star lost gas in repeated episodes. How often depends on the distance and the expansion speed."],
        ["A change near the centre", "The inner loops and knots have a different pattern. They point to a later change in the way material escaped from the star."],
        ["A revised distance", "Gaia measurements place the nebula about 4,400 light-years away. This revises the shorter distance given with the original Hubble image."]
      ], ["ESA Hubble image of the Cat's Eye", 'https://esahubble.org/images/heic0414a/'], nasa('Gaia distance and the Hubble view', 'missions/hubble/two-observatories-one-cosmic-eye-hubble-and-euclid-view-cats-eye-nebula'));
    case 'MYCN18_HOURGLASS':
      return reading("Gas shed by an ageing star forms two broad lobes with a narrow waist. Look for fine patterns across the walls of the Hourglass.", [
        ["Separating the gases", "Hubble observed the nebula about 8,000 light-years away through three filters. Nitrogen appears red, hydrogen green and oxygen blue. The colours help trace how the gases overlap."],
        ["A question of shape", "A fast stellar wind meeting denser material near the waist could help produce the outline. The image alone cannot recover the history of the outflow."]
      ], ['ESA and Hubble on the Hourglass', 'https://esahubble.org/images/opo9607a/']);
    case 'NGC7635_BUBBLE':
      return reading("A hot star blows a bubble in the surrounding gas. The star sits off centre because the gas is denser on one side.", [
        ["A wind from a star", "A stream of fast particles pushes the surrounding material into a shell. The shell expands farther where the cloud offers less resistance."],
        ["A bright rim", "At the adopted distance of 7,100 light-years the bubble spans about seven light-years. Near the edge, the line of sight passes through more glowing gas. This makes the rim stand out."]
      ], ['ESA Hubble image of the Bubble', 'https://esahubble.org/images/heic1608a/'], nasa('Bubble size and distance', 'asset/hubble/bubble-nebula-ngc-7635'));
    case 'M16_PILLARS':
      return reading("The Pillars of Creation are long columns of cold gas and dust. Young stars are forming inside them while nearby stars wear away their edges.", [
        ["Two views of one cloud", "The pillars block much of the visible light behind them. Hubble's infrared filters reveal many of the stars that visible images hide."],
        ["A limit to the view", "Some of the densest dust still blocks infrared light. A star seen against a pillar could lie inside it or farther away along the same line of sight."],
        ["Distance to the cluster", "Gaia observations put the nearby star cluster NGC 6611 about 5,560 light-years away, with an uncertainty near 23 light-years. This gives a guide to the distance of the surrounding cloud."]
      ], ['ESA Hubble infrared image of the Pillars', 'https://esahubble.org/images/heic1501b/'], paper('Gaia distances in NGC 6611', '2207.08452'));
    default:
      return null;
  }
}

const gaiaSky = esa('Gaia sky map', 'media/interactive-map-of-the-sky-from-gaia-s-early-data-release-3');
const arms = paper('Reid and colleagues on spiral structure', '1910.03357');
const dwarfs = paper('McConnachie, Local Group catalogue', '1204.1562');
const pandas = paper('PAndAS images of NGC 147 and NGC 185', '1409.7065');
const gaiaClouds = paper('Gaia on the Magellanic Clouds', '2012.01771');
const gaiaDr3 = ['ESA Gaia Data Release 3', 'https://www.cosmos.esa.int/web/gaia/dr3'];
const galex = nasa('GALEX', 'mission/galex');
const wise = nasa('WISE', 'mission/neowise');
const lmcDistance = doi('Large Cloud distance', '10.1038/s41586-019-0999-4');
const smcDistance = paper('Small Cloud distance', '2010.08754');
const m31Image = nasa('Hubble mosaic of M31', 'asset/hubble/hubble-m31-phatphast-mosaic');
const m33Image = ['Hubble on NGC 604', 'https://esahubble.org/images/heic1901b/'];

// The four large neighbours follow measured maps. While such a map is missing, a painted model stands in,
// and no sentence may then call the shape or the points on screen measured.
const NOT_ON_SCREEN = "The measured map is not on screen. The shape, the dust and every point are a painted model.";

function galaxyReading(id, angle, painted = false) {
  switch (id) {
    case 'discover':
      return reading("The broad spiral is the Milky Way. The two smaller patches beside it are nearby galaxies called the Magellanic Clouds.", [
        ["Finding the Sun", "The Sun lies in the Milky Way's disc, roughly halfway from the centre to the outer edge drawn here. Looking across that disc from Earth gives the Milky Way its familiar band of light."],
        ["Reading this view", "Gaia measured stars from near Earth. This view from outside combines those observations with a model of the Galaxy, including the shapes of the distant spiral arms."],
        ["The two Clouds", "The Large and Small Magellanic Clouds lie roughly 160,000 and 200,000 light-years away. The local map uses the same distance scale for both galaxies and the Milky Way."]
      ], gaiaSky, arms, lmcDistance, smcDistance);
    case 'galaxy':
      return reading("The Milky Way is a flattened spiral galaxy. The Sun sits inside its disc, so a view from outside has to be reconstructed.", [
        ["A map from within", "Gaia measured stellar positions and motions. Radio observations locate young stars behind dust, helping astronomers trace parts of the spiral arms."],
        ["What fills the gaps", "The model uses those constraints to suggest the shape of the disc. Individual dust lanes, coloured knots and the far side of the galaxy are less certain."]
      ], gaiaSky, arms);
    case 'galaxy_face':
      return reading("Looking down on the Milky Way makes its spiral pattern easier to follow. Young stars mark parts of the arms.", [
        ["Radio landmarks", "Some clouds around young stars amplify radio waves. Astronomers measure the small apparent shifts of these sources as Earth orbits the Sun to estimate their distances."],
        ["Joining the points", "The spiral curves connect regions traced by observations. Their shapes are less certain where few distances are available, especially on the far side."]
      ], arms);
    case 'galaxy_edge':
      return reading("From the side, the Milky Way appears as a thin band with a thicker centre. Dust hides much of the light along the middle.", [
        ["Looking through the disc", "A line of sight along the disc passes through many clouds. Even a small amount of dust in each cloud can obscure stars farther away."],
        ["A reconstructed profile", "The outer disc bends and thickens. The model extends the observed trends into poorly mapped regions, so individual silhouettes are illustrative."]
      ], gaiaSky, arms);
    case 'galaxy_bar':
      return reading("A long concentration of stars crosses the middle of the Milky Way. Astronomers call this structure the Galactic bar.", [
        ["Finding its shape", "Combining Gaia distances with infrared observations reveals concentrations of stars behind dusty regions that block much of their visible light."],
        ["A crowded centre", "The angle and length inferred for the bar depend on which stars are counted. The model gives one possible view of that distribution."],
        ["Looking through the disc", "Roman's infrared mosaic of the Galactic centre shows fine branches of dust against a dense field of stars. Stars that appear side by side can lie at very different distances."]
      ], esa('evidence for the Galactic bar', 'ESA_Multimedia/Images/2019/07/Revealing_the_galactic_bar'), romanField('the Galactic centre', 'galactic-center'));
    case 'galaxy_arm':
      return reading("Inside a spiral arm the pattern becomes hard to recognise. Gas, young stars and dust lie at many different distances.", [
        ["A patchy pattern", "The brightest young stars live for only a short time and tend to remain near the clouds where they formed. Older stars also fill the gaps between arms."],
        ["What is measured", "Radio measurements give precise distances to some regions of star formation. The small clouds and individual points of light between them are a reconstruction."]
      ], arms, gaiaSky);
    case 'sun_gal':
      return reading("The Sun lies far from the bright centre of the Milky Way, in a smaller spiral feature called the Local Arm.", [
        ["Measuring the distance", "One model based on radio measurements places the Sun about 26,600 light-years from the Galactic centre, with an uncertainty of roughly 500 light-years."],
        ["Distance from a changing view", "Astronomers track small apparent shifts as Earth moves round the Sun. Nearer sources generally shift through larger angles."]
      ], arms);
    case 'solar_sky':
      return reading("The Milky Way wraps around the sky because the Sun lies inside its disc. Dark streaks trace clouds in front of distant stars.", [
        ["Along the disc", "Looking along the plane of the galaxy puts many more stars in the same patch of sky than looking out above it. Their light blends into a pale band."],
        ["What the gaps mean", "Dust absorbs and scatters visible light. A dark patch can conceal a dense field of stars, so brightness alone cannot show where the galaxy ends."]
      ], gaiaSky);
    case 'lmc':
      return reading("The two Magellanic Clouds look like detached pieces of the Milky Way. Each is a nearby galaxy with its own stars and gas.", [
        ["Two distances", "Eclipsing stars put the Large Cloud about 162,000 light-years away and the Small Cloud about 204,000. The map uses rounded values of 163,000 and 200,000 light-years."],
        ["Seeing depth", "Each galaxy extends towards and away from Earth. Rotating the view explores a model of that depth, which remains less certain than the pattern on the sky."]
      ], lmcDistance, smcDistance);
    case 'LMC':
      return reading("A bright bar crosses the Large Magellanic Cloud away from its centre. Nearby, the Tarantula Nebula marks a region of intense star formation.", [
        ["Using pairs of stars", "For two stars that eclipse one another, orbital speeds and eclipse timings help reveal their physical sizes. Comparing those sizes with their angular sizes gives a distance."],
        ["A distance benchmark", "A study of 20 such pairs found about 162,000 light-years, precise to roughly one per cent. The map uses 163,000 light-years. The stars span a range of distances."],
        ...painted ? [["A painted model", NOT_ON_SCREEN + " Only the direction, the distance and the tilt of 34 degrees follow published values."]] : [
          ["What the map shows", "Counts of Gaia stars shape the bar and the arm. Dust makes the stars behind it look redder, and the mean colour of old giant stars traces it. Infrared light marks the red clouds."],
          ["Points and depth", "Each point is one of the brightest members, except for 90 generated ones in and around the cluster R136. The depth comes from a disc tilted by 34 degrees and is a reconstruction."]
        ],
        ["A pulse in the crowd", "Roman caught pulsating stars in the bar of the Large Magellanic Cloud. Even among close neighbours, repeated images can reveal which star is changing brightness."]
      ], esa('Gaia on the Large Cloud', 'media/large-magellanic-cloud'), lmcDistance, romanField('the Large Magellanic Cloud', 'large-magellanic-cloud'), nasa('Roman and variable stars', 'missions/roman-space-telescope/nasas-roman-captures-oddball-stars-blinking-in-large-magellanic-cloud'),
        ...painted ? [] : [gaiaClouds, wise], paper('Tilt of the Large Cloud', '1305.4641'));
    case 'SMC':
      return reading("The Small Magellanic Cloud has a ragged outline. Its stars also spread over a considerable distance along the line of sight.", [
        ["A distance with depth", "Eclipsing stars give a distance of roughly 204,000 light-years to the centre. The map uses 200,000 light-years. Stars on the near and far sides can lie at very different distances."],
        ...painted ? [["A painted model", NOT_ON_SCREEN + " The tilted layer that gives them depth is a reconstruction. No flat disc matches all the measured distances."]] : [
          ["An irregular neighbour", "Counts of Gaia stars trace the old body, the young bar and the wing. The mean colour of old giant stars traces the dust, infrared light the red clouds."],
          ["Points and depth", "Each point is one of the brightest members, except for 54 generated ones in the cluster NGC 346. The tilted layer behind the map is a reconstruction. No flat disc matches all the measured distances."]
        ]
      ], smcDistance, ...painted ? [] : [gaiaClouds, wise], paper('Tilt of the Small Cloud', '1410.7588'));
    case 'M31': {
      const vantage = angle === 'pole' && painted
        ? ["Looking down on the disc", "From Earth the disc is seen at a steep tilt. This view from above shows a painted model. Its arms, its ring and its dust lanes only illustrate how such a galaxy may look."]
        : angle === 'pole' ? ["Looking down on the disc", "This view unfolds ultraviolet and infrared maps onto a flat disc. The ring of young stars is measured. The steep tilt seen from Earth stretches details more than four times in one direction, so shapes are uncertain."]
        : angle === 'edge'
          ? ["Looking along the disc", "Dust dims the light of stars behind it. Viewed from the side the dark lanes overlap, while the central bulge extends above and below them. This angle is reconstructed."]
          : ["A tilted disc", "From Earth the disc appears narrow because of its tilt. Dust on the nearer side blocks light from stars farther back, creating dark lanes against the bright bulge."];
      return reading("Andromeda is the nearest large spiral galaxy to the Milky Way. Its light has travelled for about two and a half million years.", [
        vantage,
        ["The viewing angle", "The model places Andromeda 2.54 million light-years away and tilts the disc by 77.5 degrees from a face-on view. The outer disc bends, so a single tilt is an approximation."],
        ["Stars in a mosaic", "Hubble's combined survey image separates about 200 million stars. " + (painted ? NOT_ON_SCREEN
          : "The dots here are the few that shine brightly enough for Gaia. The haze between them follows ultraviolet and infrared maps.")]
      ], m31Image, dwarfs, ...painted ? [] : [gaiaDr3, galex, wise], paper('Distance to Andromeda and its satellites', '1211.2638'));
    }
    case 'M33':
      return reading("Triangulum's loose spiral arms contain bright pockets of young stars. One cloud, NGC 604, spans roughly 1,500 light-years.", [
        ["What lights the cloud", "Massive young stars emit ultraviolet light that strips electrons from hydrogen atoms. The gas glows as electrons rejoin the atoms."],
        [angle === 'pole' ? "Looking down on M33" : "Reading the arms", (painted ? NOT_ON_SCREEN + " The disc is tilted 54 degrees from a face-on view and lies 2.73 million light-years away."
          : "The dots are Gaia stars and the arms follow ultraviolet and infrared maps. The depth is inferred from a disc tilted 54 degrees from a face-on view, at a distance of 2.73 million light-years.")]
      ], m33Image, ...painted ? [] : [gaiaDr3, galex, wise], nasa('Hubble on M33', 'mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-33'));
    case 'M32':
      return reading("Small, bright M32 appears against the much larger disc of Andromeda. It is a compact galaxy in its own right.", [
        ["A close alignment", "Two galaxies can overlap on the sky while lying at different depths. The apparent gap between their centres gives only part of the three-dimensional separation."],
        ["How far away?", "The map uses a distance of about 2.63 million light-years, with an uncertainty of about 250,000 light-years. That leaves M32's depth relative to Andromeda uncertain."]
      ], dwarfs, m31Image);
    case 'M110':
      return reading("M110 is a small companion of Andromeda. Dark patches interrupt the smooth glow of its stars.", [
        ["Hidden material", "Hubble images show gas and dust near the central region. Dust dims the starlight behind it, making dark clouds visible against the surrounding galaxy."],
        ["Two names", "M110 also appears in catalogues as NGC 205. Its adopted distance is about 2.69 million light-years, with an uncertainty of roughly 90,000 light-years."]
      ], nasa('Hubble on M110', 'mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-110'), dwarfs);
    case 'NGC147':
      return reading("The faint outskirts of NGC 147 stretch into two tails. A gravitational encounter may have drawn stars away from the galaxy.", [
        ["Finding faint stars", "Researchers counted individual stars far beyond the bright centre. Their distribution revealed the tails, which are difficult to see in the galaxy's combined light."],
        ["Distance in this view", "The adopted distance is about 2.20 million light-years, uncertain by roughly 90,000 light-years. The model simplifies the outer structure."]
      ], pandas, dwarfs);
    case 'NGC185':
      return reading("NGC 185 and NGC 147 appear close together in the sky. The outer stars of NGC 185 form a much more regular shape.", [
        ["Two companions", "The same survey mapped stars around both galaxies. Long tails are prominent around NGC 147, while NGC 185 keeps a smoother outline down to the survey limit."],
        ["A line of sight", "The adopted distance to NGC 185 is about 2.01 million light-years, with an uncertainty near 85,000 light-years. Apparent closeness alone cannot establish a shared orbit."]
      ], pandas, dwarfs);
    case 'SGR_D':
      return reading("The Milky Way is pulling stars away from the Sagittarius dwarf galaxy. Those stars form long streams around the larger galaxy.", [
        ["Tidal forces", "Gravity pulls more strongly on the near side of the dwarf than the far side. Stars near its outskirts can escape onto orbits of their own."],
        ["Where the marker sits", "The marker follows the remaining central body about 85,000 light-years away, uncertain by roughly 7,000 light-years. The streams extend far beyond it."]
      ], dwarfs, nasa('Sagittarius tidal stream', 'image-article/apod-2005-may-29-the-sagittarius-dwarf-tidal-stream'));
    case 'FORNAX_D':
      return reading("The Fornax dwarf is a small companion of the Milky Way. It has several dense, round groups of old stars of its own.", [
        ["Finding a member", "Matching a group's stellar velocities and chemical signatures to the galaxy helps establish whether it belongs to Fornax or simply lies in the same direction."],
        ["A shared name", "The dwarf lies about 480,000 light-years away, with an uncertainty near 40,000. The much more distant Fornax Cluster is a separate collection of galaxies."]
      ], dwarfs, paper('Pace and colleagues on Fornax', '2105.00064'));
    case 'SCULPTOR_D':
      return reading("Most stars in the Sculptor dwarf are more than ten billion years old. They preserve a record of the early life of a small galaxy.", [
        ["Dating a population", "Stars of different masses exhaust their fuel at different rates. Comparing stellar colours and brightness with models helps estimate when these populations formed."],
        ["A nearby laboratory", "The map adopts about 280,000 light-years, uncertain by about 20,000. At this distance telescopes can separate individual stars for study."]
      ], dwarfs, paper('Stellar ages in Sculptor', '1103.0015'));
    default:
      return null;
  }
}

const mcxc = ['NASA HEASARC X-ray clusters', 'https://heasarc.gsfc.nasa.gov/W3Browse/rosat/mcxc.html'];
const planck = paper('Planck cosmological parameters', '1807.06209');
const distanceMeasure = paper('Hogg on cosmic distances', 'astro-ph/9905116');
const structure = nasa('Hubble and the cosmic web', 'mission/hubble/science/science-highlights/mapping-the-cosmic-web');
const virgoDistance = paper('Hubble Virgo distances', 'astro-ph/0702510');
const radioM87 = doi('Event Horizon Telescope observations', '10.3847/2041-8213/ab0c57');
const laniakea = doi('Tully and colleagues on Laniakea', '10.1038/nature13674');
const sloanWall = doi('Einasto and colleagues on the Sloan Great Wall', '10.1088/0004-637X/736/1/51');
const comaPair = paper('Filaments in the Coma region', '1910.11879');

function clusterReading(id) {
  function markerDetail() {
    if (id === 'CL_SLOAN' || id === 'sloan') {
      return ["How far is the wall?", "The median redshift of the full wall is about 0.073. In the model this gives about 1.04 billion light-years. Abell 1750 lies farther away."];
    }
    return ["What M500 measures", "The X-ray catalogue estimates the mass inside a sphere around the marked cluster. Its average density is 500 times the critical density of the Universe at that epoch. The unit is the mass of the Sun."];
  }
  function cluster(intro, field, anchor, z, distance, ...references) {
    return reading(intro, [
      field,
      markerDetail(),
      ["Locating the marker", "The X-ray catalogue places " + anchor + " at redshift " + z + ". In the model this gives a present-day distance of about " + distance + " light-years. The map compresses that distance."],
      ["Reading the distance", "Redshift measures how far light has shifted towards longer wavelengths. Converting it to distance depends on cosmic expansion. Local motions can also shift the light."]
    ], ...references, mcxc, distanceMeasure);
  }
  switch (id) {
    case 'CL_NGC6505':
      return reading("The gravity of NGC 6505 bends light from a galaxy almost directly behind it. From near Earth, Euclid saw that light form an Einstein ring.", [
        ["One galaxy, four images", "The four bright patches around the ring show the same background galaxy. Its light reaches the telescope along different paths. Moving far to one side changes the alignment."],
        ["Two redshifts", "The Euclid team measured a redshift of 0.04243 for NGC 6505 and 0.4058 for the galaxy behind it. The greater shift in the second spectrum places the source much farther away."],
        ["Which galaxy is marked?", "The marker follows the existing 2MRS entry for NGC 6505. Its redshift gives 614.34 million light-years in the map model. The Euclid measurement gives about 609 million light-years for the same galaxy."]
      ], esa('Euclid image of the Einstein ring', 'media/close-up-of-the-einstein-ring-around-galaxy-ngc-6505'),
      ['Euclid measurements of NGC 6505', 'https://arxiv.org/html/2502.06505v1'],
      ['NASA HEASARC 2MRS', 'https://heasarc.gsfc.nasa.gov/W3Browse/all/twomassrsc.html'], distanceMeasure);
    case 'local_group':
    case 'CL_LOCAL_GRP':
      return reading("The Milky Way and Andromeda are the two largest members of the Local Group. Many smaller galaxies travel around them.", [
        ["A point between galaxies", "The marker sits halfway from the centre of the Milky Way to Andromeda. The actual centre of mass depends on the masses of both galaxies and their surroundings."],
        ["Changing scales", "In the local view, Andromeda lies about 2.54 million light-years from the Sun. The wider survey compresses distances and uses its own estimates, so positions on the two maps can differ."]
      ], dwarfs, paper('Cosmicflows-4 distances', '2209.11238'));
    case 'virgo':
    case 'CL_VIRGO':
      return reading("Virgo is the nearest large cluster of galaxies. Much of its ordinary matter lies in hot gas between the galaxies.", [
        ["A distance from starlight", "In a distant galaxy more stars blend into each pixel, making the light look smoother. Hubble measurements of this graininess put Virgo about 54 million light-years away."],
        markerDetail(),
        ["Why the map differs", "The X-ray marker uses the cluster redshift of 0.0036. This gives about 52 million light-years in the expansion model. Local motions matter at this distance."],
        ["The apparent depth", "In the 2MRS survey, the model draws 188 nearby entries towards Virgo's distance to reduce the spread caused by their motion. That adjustment cannot establish cluster membership."],
        clusterPhotographs
      ], virgoDistance, mcxc, legacySurveys, nasa('Hubble and M87', 'mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-87'), ['2MRS catalogue', 'https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html']);
    case 'virgo_core':
      return reading("Near the centre of Virgo sits M87, a giant galaxy. A black hole in its nucleus bends light into a bright ring.", [
        ["Two centres", "The marker follows the X-ray position of the Virgo A cluster. M87's compact radio source lies about 3.3 arcminutes away on the sky, roughly a tenth of the Moon's apparent width."],
        ["Different scales", "X-rays trace gas across the cluster. Radio telescopes working together resolved the much smaller region of hot plasma around the black hole."],
        clusterPhotographs
      ], mcxc, radioM87, legacySurveys);
    case 'CL_FORNAX':
      return reading("Fornax is a nearby cluster in the southern sky. A faint envelope of stars surrounds the giant galaxy NGC 1399 near its centre.", [
        ["Light between galaxies", "Deep images show stars far outside the bright centre. Their motions help distinguish stars bound to one galaxy from those travelling through the wider cluster."],
        ["Shells around Fornax A", "Roman saw faint shells of stars around another cluster member, NGC 1316, also called Fornax A. Their nested shapes preserve a record of a past galaxy merger."],
        markerDetail(),
        ["Two distance estimates", "Hubble measurements of fluctuations in starlight give about 65 million light-years. The catalogue redshift gives about 74 million in the map model. Local motions affect that estimate."]
      ], paper('Hubble Fornax distances', '0901.1138'), ['Fornax Deep Survey', 'https://elt.eso.org/public/archives/releases/sciencepapers/eso1612/eso1612a.pdf'], mcxc, romanField('Fornax A', 'fornax-a'));
    case 'CL_CENTAURUS':
      return cluster("The hot gas in Centaurus carries marks of repeated bursts of energy from a black hole in its central galaxy.",
        ["Ripples in the gas", "X-ray images around NGC 4696 show cavities and ripples. Some may be pressure waves travelling through gas heated by earlier outbursts."],
        "Abell 3526", "0.0114", "165 million", ['Chandra on Centaurus', 'https://www.chandra.harvard.edu/photo/2017/ngc4696/']);
    case 'CL_HYDRA':
      return cluster("Some stars in Hydra appear to travel through the cluster itself, far beyond the bright parts of individual galaxies.",
        ["Measuring faint light", "The spread of stellar speeds around the giant galaxy NGC 3311 suggests that some outer stars respond mainly to the gravity of the whole cluster."],
        "Abell 1060", "0.0126", "182 million", paper('Stellar motions around NGC 3311', '1009.3281'));
    case 'CL_LANIAKEA':
      return reading("The Milky Way belongs to a region where many galaxies share a pattern of motion. Astronomers named this region Laniakea.", [
        ["Following the flow", "Comparing independent galaxy distances with redshifts reveals departures from the expansion of the Universe. These motions help trace the pull of nearby concentrations of matter."],
        ["The Great Attractor", "The marker uses a historical estimate of a region drawing galaxies towards it, about 210 million light-years away. The original model alone allows an uncertainty of roughly 17 million light-years."],
        ["A changing boundary", "The inferred boundary depends on distances and the reconstruction method. Newer data allow Laniakea to lie within a larger region of flow towards Shapley."]
      ], laniakea, ['Original Great Attractor fit', 'https://www.adsabs.harvard.edu/pdf/1988ApJ...326...19L'], paper('Newer Cosmicflows-4 results', '2409.17261'));
    case 'CL_NORMA':
      return cluster("Norma lies behind a dusty part of the Milky Way. Hot gas in the cluster can strip colder gas from galaxies passing through it.",
        ["A galaxy with a tail", "The spiral galaxy ESO 137-001 leaves streams of gas behind it. Pressure from the surrounding gas pushes on its clouds far more than on its stars."],
        "Abell 3627", "0.0157", "227 million", ['Hubble on gas stripping in Norma', 'https://esahubble.org/videos/heic1404d/']);
    case 'CL_PERSEUS':
      return cluster("The Perseus Cluster is one knot in a long chain of galaxies. The chain runs across the sky towards Pisces.",
        ["Tracing a ridge", "Astronomers use positions and redshifts to follow the ridge through several clusters. A large part lies across the line of sight, giving it a pronounced length on the sky."],
        "Abell 426", "0.0179", "259 million", doi('Arecibo Pisces and Perseus survey', '10.3847/1538-3881/aaf890'), nasa('X-rays from Perseus', 'svs/colossal-cosmic-waves'));
    case 'CL_LEO':
      return cluster("The Leo Cluster lies at one end of a network of galaxies stretching towards the Coma Cluster.",
        ["A chain in space", "Groups of galaxies have similar distances along this route. Together they trace a filament. An individual galaxy projected on the filament may still lie well in front of it."],
        "Abell 1367", "0.0214", "309 million", comaPair, paper('Gas in the Leo Cluster', '0711.0684'));
    case 'CL_COMA':
      return cluster("Coma is a crowded cluster near the north pole of the Milky Way's sky. From Earth, the view passes through relatively little of the dusty Galactic disc.",
        ["A web of neighbours", "The dense cluster sits among smaller galaxy groups. Mapping their redshifts reveals several filaments, including a connection towards the Leo Cluster."],
        "Abell 1656", "0.0231", "333 million", comaPair, nasa('Coma and dark matter', 'dark-matter'));
    case 'CL_HERCULES':
      return cluster("Several galaxy clusters make up the Hercules Supercluster. Even one of its members, Abell 2151, breaks into smaller groups.",
        ["A choice of centre", "The marker selects the X-ray component called Abell 2151a. Other major members include Abell 2147 and Abell 2152, each with its own centre."],
        "Abell 2151a", "0.0370", "532 million", paper('Structure of the Hercules Supercluster', '2111.03053'));
    case 'CL_SHAPLEY':
      return cluster("The heart of the Shapley Supercluster contains several rich clusters packed into a short chain.",
        ["A crowded ridge", "Abell 3558 lies between other major clusters including Abell 3556 and Abell 3562. Redshift surveys help separate their galaxies from others in the foreground."],
        "Abell 3558", "0.0480", "688 million", paper('Shapley Supercluster Survey', '1407.4628'));
    case 'CL_BOOTES_VOID':
      return reading("The Bootes Void is a region with unusually few bright galaxies. Galaxies still exist inside it.", [
        ["Finding a gap", "Redshift surveys revealed a shortage of galaxies at similar distances in several patches of sky. A wider survey in 1987 helped estimate the size of the underdense region."],
        ["An approximate centre", "The marker follows a sphere fitted to the historical survey. Its redshift places the centre about 740 million light-years away in this model. The real boundary is uneven."],
        ["A model width", "The historical fit gives a radius in velocity units of 3,100 kilometres per second. Interpreting this as cosmic expansion on the map's distance scale gives a width of about 300 million light-years."],
        ["Checking an empty patch", "Limited survey coverage can also leave gaps. Astronomers compare the observed numbers with how many galaxies the survey could have detected there."]
      ], ['Kirshner and colleagues, 1987', 'https://articles.adsabs.harvard.edu/pdf/1987ApJ...314..493K'], doi('Later observations in the void', '10.3847/1538-4357/ac1078'));
    case 'CL_HOROLOGIUM':
      return cluster("Horologium-Reticulum is a sprawling chain of clusters in the southern sky. The marker picks out a member where groups of galaxies are merging.",
        ["A cluster in motion", "Different groups in Abell 3266 move at different speeds. Comparing galaxy velocities with the distribution of hot gas helps reconstruct the history of the merger."],
        "Abell 3266", "0.0589", "842 million", paper('Dynamics of Abell 3266', '1703.02616'));
    case 'sloan':
    case 'CL_SLOAN':
      return cluster("The Sloan Great Wall is a chain of superclusters. From a distance, their separate strands can appear to form a single wall.",
        ["Following the curve", "Tracing the chain gives about 1.47 billion light-years on today's scale. Abell 1750 marks one dense region along that path. The result depends on how the path is drawn."],
        "Abell 1750", "0.0852", "1.21 billion", sloanWall, cosmicMap);
    case 'CL_CORONA_BOR':
      return cluster("Several clusters gather in the small constellation of Corona Borealis. Gravity may be drawing parts of the group closer together.",
        ["A test of gravity", "Astronomers compare the estimated masses, separations and motions of the clusters. Whether the entire region will collapse depends on the unseen matter between them."],
        "Abell 2065", "0.0723", "1.03 billion", paper('Collapse in Corona Borealis', '2103.02326'));
    case 'CL_BULLET':
      return cluster("Two galaxy clusters collided here. Their hot gas slowed down, while the galaxies travelled farther through the collision.",
        ["Finding the missing mass", "X-rays locate the hot gas. Distortions in the light of more distant galaxies trace gravity. Most of the inferred mass lies apart from the gas, strong evidence for dark matter."],
        "the Bullet Cluster", "0.2965", "3.99 billion", paper('Clowe and colleagues on gravitational lensing', 'astro-ph/0608407'));
    case 'CL_PANDORA':
      return cluster("Pandora's Cluster acts as a giant lens. Its gravity bends light from more distant galaxies and can show the same galaxy several times.",
        ["An imperfect magnifier", "The arc shapes depend on how matter is distributed across the cluster. Reconstructing the original size and brightness of a distant galaxy requires a model of that mass."],
        "Abell 2744", "0.3066", "4.11 billion", ['Webb on Pandora’s Cluster', 'https://esawebb.org/images/weic2220b/']);
    case 'CL_MACS0717':
      return cluster("Four galaxy clusters are colliding here. A long filament channels more galaxies into the region.",
        ["Reconstructing a collision", "Galaxies, hot gas and the mass inferred from bent light trace different parts of the merger. No single point describes all four components."],
        "MACS J0717.5+3745", "0.5460", "6.86 billion", structure);
    default:
      return null;
  }
}

const earlyLight = esa('Planck and the microwave background', 'articles/about-us/directorates/science/planck/planck-and-the-cosmic-microwave-background');
const planckSky = esa('and the Planck Collaboration, 2018 temperature map', 'media/planck-s-view-of-the-cosmic-microwave-background');
const cosmicMap = paper('Gott and colleagues on mapping the Universe', 'astro-ph/0310571');
const desiCatalogue = ['DESI DR1 large-scale structure catalogues', 'https://data.desi.lbl.gov/doc/releases/dr1/#large-scale-structure-catalogs'];
const legacySurveys = ['DESI Legacy Imaging Surveys', 'https://www.legacysurvey.org/acknowledgment/'];
const galaxyAppearance = ["Reading the colours", "Each survey has a colour of its own here. It says nothing about the true colour of a galaxy. The points show positions alone. Outlines, measured colours and photographs appear in the Cosmic Web."];
const galaxyPhotographs = ["Real photographs", "Once loaded, real photographs show 2,547 galaxies as seen from Earth. The others are models that follow measured sizes and orientations where available. All are enlarged. Their tilt and brightness on screen are modelled."];
const clusterPhotographs = ["Real photographs", "Once loaded, real photographs show most bright galaxies here as seen from Earth, but larger than life. Up close a model takes over. From any other direction their tilt is a reconstruction. The faint ones are models."];
const surveyGap = ["Is that a void?", "Some regions really do contain fewer galaxies. A gap can also mean the survey missed that part of the sky, dust obscured it or the galaxies were too faint to detect."];

function surveyReading(id) {
  switch (id) {
    case 'observable':
    case 'horizon':
      return reading("The horizon marks the farthest places whose signals could have reached Earth. The total size of the Universe remains unknown.", [
        ["Why so far", "The Universe is about 13.8 billion years old. Space expanded while light travelled, so the present distance to the horizon is roughly 46 billion light-years in the standard model."],
        ["What the points show", "Each point is a catalogued galaxy or quasar in its measured direction. Every survey looks out from the Milky Way, so it sits in the middle. Dark wedges are parts of the sky without data, not empty space."],
        ["Reading the map", "Distances are compressed. The map holds a selection from each survey, so thinning points and sharp edges do not mean fewer galaxies. The nearer half of the DESI layer is dimmed to open the view."],
        ["Two different limits", "The faint sphere carries ESA's Planck map of the oldest light visible directly, in false colour. That light last scattered a little inside the observable horizon."],
        ["Beyond the horizon", "A distant observer would have a different horizon. Any structures shown beyond the horizon seen from Earth are imagined. Their positions cannot be measured from here."]
      ], cosmicMap, planck, earlyLight, planckSky, desiCatalogue);
    case 'cmb':
      return reading("ESA's Planck map shows the oldest light visible directly. Its colours reveal tiny differences in microwave temperature across the sky.", [
        ["The last scattering", "About 380,000 years after the Big Bang, electrons joined atomic nuclei to form neutral atoms. Light could then travel long distances without scattering off free electrons."],
        ["Why microwaves", "As space expanded, the light stretched to longer wavelengths. Today the glow has the spectrum of a body at about 2.7 degrees above absolute zero."],
        ["Reading the colours", "The Planck team used false colour to show differences of only a few parts in 100,000. A camera sensitive only to visible light cannot record these microwaves."],
        ["Why a sphere?", "Each direction marks a place where the light last scattered on its way to Earth. Together these places form the surface of last scattering, just inside the observable horizon."]
      ], planckSky, earlyLight, planck);
    case 'web':
      return reading("Galaxies trace long filaments that meet in dense knots. The pattern here comes from the positions of objects in astronomical catalogues.", [
        ["Following the pattern", "Gravity drew matter into slightly denser regions over time. Only catalogued galaxies, quasars and clusters trace the pattern here. The 300,017 points from DESI carry their measured colour."],
        ["Measuring depth", "Survey teams measure sky positions and shifts in the wavelengths of light. Interpreting those shifts with a model of cosmic expansion gives an estimate of distance."],
        galaxyPhotographs,
        surveyGap,
        ["A closer look at Abell 3128", "Roman recorded both images and spectra in this cluster field. A spectrum separates the light into wavelengths, helping astronomers tell which galaxies lie at similar distances."]
      ], structure, distanceMeasure, legacySurveys, mcxc, romanField('Abell 3128', 'abell-3128'));
    case 'catalogue':
    case 'survey_only':
    case 'catalogue_only':
    case 'survey':
      return reading("Each point marks a record from an astronomical survey. Two surveys can record the same galaxy, and a single cluster marker can represent hundreds of galaxies.", [
        ["What is included", "The core catalogues contain 97,319 galaxy and quasar records and 1,743 X-ray cluster records. The DESI Bright Galaxy Survey adds 300,017 measured redshifts in two regions of the sky."],
        ["Counting the records", "Cosmicflows-4 contributes 871 entries, 2MRS 43,448 and 6dFGS 24,000. A further 21,000 galaxy and 8,000 quasar records are labelled as Sloan data in this map."],
        ["Interpreting the spacing", "The map compresses distances and reduces the apparent spread around Virgo. The DESI sample spans redshifts from 0.1 to 0.4. Its sharp edges reflect that selection."],
        galaxyAppearance,
        surveyGap
      ], doi('Cosmicflows-4', '10.3847/1538-4357/ac94d8'),
      ['NASA HEASARC 2MRS', 'https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html'],
      ['NASA HEASARC 6dFGS', 'https://heasarc.gsfc.nasa.gov/W3Browse/all/sixdfgs.html'],
      ['Sloan Digital Sky Survey DR18', 'https://sdss.org/dr18'], mcxc,
      desiCatalogue);
    default:
      return null;
  }
}

const alphaOrbits = paper('Akeson and colleagues on the three stars', '2104.10086');
const proximaPlanets = paper('NIRPS measurements of Proxima b and d', '2507.21751');
const alphaCatalogue = ['NASA Exoplanet Archive', 'https://exoplanetarchive.ipac.caltech.edu/overview/alpha%20centauri'];
const alphaImage = ['ESA Webb observations of Alpha Centauri A', 'https://esawebb.org/news/weic2515/'];

function alphaReading(focus) {
  switch (focus) {
    case 'full':
      return reading("The nearest stars beyond the Sun are a family of three. Two bright stars orbit each other, with tiny red Proxima much farther out.", [
        ["Which is nearest?", "Proxima is about 4.246 light-years away, the bright pair about 4.34. The light arriving at Earth today left the three stars more than four years ago."],
        ["Two clocks", "The bright pair circle each other in about 80 years. The much wider orbit of Proxima may take half a million years. Observations cover only a tiny part of that path."],
        ["Reading this view", "Distances, sizes and orbital speeds use different scales to bring the three stars and their planets into view. Proxima b and d are confirmed. Proxima c and S1 remain candidates."]
      ], alphaOrbits, proximaPlanets, alphaCatalogue, alphaImage);
    case 'ab':
      return reading("The two bright stars of Alpha Centauri move around a shared centre. Each pulls the other along a path that changes speed as they approach and separate.", [
        ["A changing gap", "Their separation varies from about 11 to 35 times the distance from Earth to the Sun. One circuit takes 79.76 years."],
        ["Weighing a pair", "Astronomers track the changing gap and measure how fast the stars move along the line of sight. Combining these measurements reveals the orbit and each star's mass."]
      ], alphaOrbits);
    case 'a':
      return reading("Alpha Centauri A resembles the Sun in colour and temperature. A faint spot beside it has raised the possibility of a giant planet.", [
        ["The heavier star", "The orbit of the pair gives A about 1.08 times the mass of the Sun. Both stars are still fusing hydrogen in their cores."],
        ["Looking beside a star", "Webb used a mask to suppress the glare from A. Light from its close companion B also reaches the detector and complicates the search for faint planets."]
      ], alphaOrbits, alphaImage);
    case 'b':
      return reading("The orange star in the bright pair is Alpha Centauri B. It is smaller and cooler than the Sun.", [
        ["Following the orbit", "B has about 91 per cent of the Sun's mass. As the lighter star it follows a larger path around the shared centre of mass."],
        ["A misleading signal", "An apparent signal once attributed to a planet called Alpha Centauri Bb can arise from the timing of observations and the removal of other signals. No planet here is confirmed."]
      ], alphaOrbits, paper('Rajpaul and colleagues on Alpha Centauri Bb', '1510.05598'), alphaCatalogue);
    case 'p':
    case 'proxima':
      return reading("Proxima Centauri is the closest star to the Sun. Even at this distance the little red dwarf is too faint to see with the naked eye.", [
        ["A distant member", "Proxima has about 12 per cent of the Sun's mass. It lies roughly 12,000 times as far from the other two stars as Earth lies from the Sun."],
        ["Looking for planets", "Two planets pull the star back and forth every five and eleven days. Astronomers compare measurements at different wavelengths to separate these signals from activity on the star."]
      ], alphaOrbits, proximaPlanets);
    case 's1':
      return reading("Webb saw a faint spot beside Alpha Centauri A in 2024. The spot could be a giant planet, but its identity remains open.", [
        ["One sighting by Webb", "The MIRI camera detected S1 at a wavelength of 15.5 micrometres in August 2024. Follow-up observations in February and April 2025 did not recover it."],
        ["Why it might disappear", "An orbit could carry a planet behind the instrument's mask or into bright glare. Whether the earlier source C1 seen from Chile in 2019 is the same object is uncertain."],
        ["An imagined world", "The dashed path shows one orbit that could link C1 and S1. The source appears as a point of infrared light. Its colour and cloud bands here are imagined."]
      ], alphaImage, paper('Webb imaging and candidate orbits', '2508.03814'));
    case 'pb': {
      // The view on screen, not the one just chosen. Without its maps the planet is a plain sphere.
      const shown = getShownProximaView(), state = proximaClimateState(shown);
      const view = state === 'ready' ? PROXIMA_TEXT[shown] : plainProxima(PROXIMA_TEXT[shown], state);
      return reading(view.intro, view.sections, ...view.sources, proximaPlanets, alphaCatalogue);
    }
    case 'pd':
      return reading("Proxima d circles its star in just over five Earth days. Its pull makes Proxima move more slowly than a walking person.", [
        ["Measuring a tiny signal", "Teams compared spectra in visible and infrared light. The signal repeats every 5.12 days, even after allowing for changes on the star itself."],
        ["A small world", "The measured minimum mass is 0.26 Earth masses with an uncertainty of about 0.04. Orbital tilt affects the true mass. The rocky surface shown here is imagined."]
      ], proximaPlanets, alphaCatalogue);
    case 'pc':
      return reading("Proxima c is a proposed outer planet. Hints of a slow wobble in the star are still too uncertain to confirm it.", [
        ["Motion along the line of sight", "A study of changes in the star's spectrum suggested an orbit of about 1,900 days. Newer measurements of the spectrum have yet to confirm it."],
        ["Motion across the sky", "The dashed path uses a tentative Gaia fit of 2,106 days with an uncertainty of 730 days. Its radius is about 1.6 times the distance from Earth to the Sun. This still needs confirmation."],
        ["An illustrative surface", "The cold blue world shows a possibility. Its size, composition and appearance remain unknown."]
      ], ['Damasso and colleagues on the proposed planet', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6962037/'], proximaPlanets, paper('Gaia study of nearby stars, section 5.2', '2612.03619'), alphaCatalogue);
    default:
      return null;
  }
}

const gaiaOrbitTable = ['Gaia DR4 orbit catalogue', 'https://gaia.aip.de/metadata/gaiadr4/bh_two_body_orbit/'];
const gaiaDiscovery = ['ESA Gaia DR4, chapter 24.7', 'https://gea.esac.esa.int/archive/documentation/GDR4/Gaia_archive/chap_cu9pvp/sec_cu9pvp_dpacp225/'];
const gaiaPaper = paper('Gaia study of dormant black holes', '2612.04279');

// Numbered as in the high confidence subset of the Gaia DR4 orbit catalogue.
const gaiaStories = [
  null,
  "A star like the Sun circles an invisible companion in about half a year. Its motion revealed one of the first black holes found with Gaia.",
  "A red giant swings around this black hole once every three and a half years. Starlight carries a record of the journey.",
  "An ancient star with very few heavy elements orbits a black hole about 31 times as massive as the Sun.",
  "A star races around this black hole in about 45 hours. It has the shortest orbital period among these 26 Gaia systems.",
  "The star takes over three years to circle this black hole. Its stretched orbit brings it much closer at one end of the journey.",
  "The blue star beside this black hole may be a hot subdwarf. A single orbit takes about eight years.",
  "The unseen companion here appears to weigh about 14 times as much as the Sun. The visible star takes nearly five years to circle it.",
  "The star in this pair speeds up as it approaches the black hole. The two take about five years to complete a circuit.",
  "This distant pair takes just under four years to complete an orbit. Even a small error in distance affects the inferred mass.",
  "A hot blue star may share this orbit with a black hole. Astronomers have found a nearby source of X-rays whose origin is still uncertain.",
  "The star in this pair makes a circuit in less than half an Earth year. Its orbit brings the two bodies much closer together at some times than at others.",
  "Gaia followed a star whose direction and speed both change. Together these clues reveal a dark partner with roughly nine times the mass of the Sun.",
  "The unseen member of this pair appears to weigh about six times as much as the Sun. The stars that gave rise to black holes can lose much of their mass.",
  "The visible star here has roughly twice the mass of the Sun. Even so, its dark partner appears to be nearly five times more massive than the star.",
  "A red giant orbits the heaviest black hole in this Gaia sample. The inferred mass is about 37 times that of the Sun.",
  "The gap between this black hole and its star grows about nineteenfold over one part of their orbit. Both speed up as the gap closes.",
  "This star makes a nearly circular journey around its dark partner in about 22 days. Many of the other pairs take years.",
  "A star with about the mass of the Sun circles a much heavier black hole. The two stay at almost the same separation throughout their orbit.",
  "The motion of this faint star repeats roughly every 622 days. Its path is close to a circle when seen from above the orbit.",
  "This star has less mass than the Sun. Its movement betrays a dark neighbour with about eleven times the star's mass.",
  "A white dwarf orbits the nearest black hole in this Gaia sample. Both objects are remnants of stars that have exhausted their main fuel.",
  "This star rounds a tight bend as it passes its dark companion. It completes the whole circuit in about 104 days.",
  "During this long orbit, the gap between the star and the black hole changes by more than a factor of ten.",
  "This pair takes almost six years to complete a circuit. The star moves quickest when the two are closest.",
  "A star with about the mass of the Sun traces a gentle ellipse. Its dark companion is about eight times as massive as the star.",
  "One of the nearest black holes in this Gaia sample takes more than five years to complete an orbit with its companion."
];

function blackHoleReading(index, extra) {
  const intro = gaiaStories[index];
  if (!intro) return null;
  const details = [
    ["Seeing the pull", "Gaia tracks the visible star against the sky. A repeating wobble reveals an unseen companion so massive that an ordinary star of that mass should shine brightly."]
  ];
  const positive = n => Number.isFinite(n) && n > 0;
  if (positive(extra?.m2) && positive(extra?.periodD)) {
    const period = extra.periodD < 2 ? Math.round(extra.periodD * 24) + " hours" : Number(extra.periodD.toFixed(1)) + " days";
    details.push(["Fitting the orbit", "One circuit takes about " + period + ". The Gaia catalogue estimates a black hole mass of " + extra.m2.toFixed(1) + " times the Sun's mass. The estimate depends on the orbit and the mass assigned to the star."]);
  }
  if (positive(extra?.distLy)) {
    details.push(["Distance to the pair", "The map uses about " + Math.round(extra.distLy).toLocaleString('en-GB') + " light-years, calculated from the star's apparent annual shift on the sky. The Gaia paper corrects this shift for a small bias, so its distances differ."]);
  }
  if (index === 4) details.push(["Two published masses", "The online Gaia orbit table gives about 8.3 solar masses for BH4. Table 1 in the accompanying paper lists 8.9. This map uses the online table."]);
  details.push(["Light near a black hole", "Gravity bends light from the star and the sky. The view enlarges this effect and adjusts the orbit and timing. It shows a system without a bright disc. A small flow of gas remains possible."]);
  return reading(intro, details, gaiaOrbitTable, gaiaDiscovery, gaiaPaper);
}

const units = paper('International Astronomical Union reference sizes', '1510.07674');
const horizons = nasa('Black hole anatomy', 'universe/black-holes/anatomy');
const quipu = paper('Böhringer and colleagues on Quipu', '2501.19236');

function giantReading(id) {
  switch (id) {
    case 'giants':
    case 'SCALE_GIANTS':
      return reading("How big is a star with a hazy edge, or a galaxy whose light gradually fades? Each comparison uses a different way to decide where an object ends.", [
        ["Choosing the boundary", "A planet can block starlight. A star has a layer where most visible light escapes. A black hole model uses mass and spin to predict a horizon diameter."],
        ["Looking across the sky", "A pair of radio jets has a length projected on the sky. A network of galaxy clusters has an extent that depends on which neighbours the survey includes."],
        ["Reading the ruler", "An astronomical unit is about 150 million kilometres, close to the distance from Earth to the Sun. A megaparsec is about 3.26 million light-years."]
      ], units, horizons, quipu);
    case 'hatp67b':
      return reading("This planet is more than twice as wide as Jupiter yet has much less mass. Some of its atmosphere is escaping into space.", [
        ["A very light planet", "The dip in starlight during a crossing gives a radius of 2.14 times Jupiter's. Combining that size with the pull on the star gives an average density around 6 per cent that of water."],
        ["A stream ahead", "Helium absorbs a particular wavelength of infrared light even before the planet starts to cross its star. This reveals gas extending ahead of the planet along its orbit."]
      ], paper('Wang and colleagues on the density', '2504.13997'), paper('Helium flowing from the planet', '2307.08959'));
    case 'rigel':
      return reading("Blue Rigel marks one of Orion's feet. If it replaced the Sun, Mercury would dip into the star during part of its orbit.", [
        ["A hot surface", "Rigel's surface temperature is around 12,100 kelvin, more than twice that of the Sun. Its large surface also helps it radiate far more energy."],
        ["From an angle to a size", "A tiny angular width combined with a distance near 860 light-years gives a radius of about 79 solar radii with an uncertainty of roughly seven. A revised distance changes that size."]
      ], paper('Moravveji and colleagues on Rigel', '1202.1836'), nasa('Mercury', 'mercury/facts'));
    case 'antares':
      return reading("Red Antares would surround the orbits of Earth and Mars if it stood in the Sun's place. Its apparent size depends on the wavelength of light.", [
        ["Finding the surface", "Combining infrared light from several telescopes reveals a disc roughly 680 times as wide as the Sun. The physical size depends on the distance adopted."],
        ["Gas above the disc", "Carbon monoxide absorbs certain wavelengths. At these wavelengths the star looks wider because the molecules extend high into the atmosphere."],
        ["Boiling gas", "Infrared images fit cells of hot gas in many sizes. The largest would span almost half the width of the star. The cells drawn here are an illustration."]
      ], paper('Interferometry of Antares', '1304.4800'), paper('Ohnaka and colleagues on Antares', '1708.06372'), paper('Montargès and colleagues on its cells', '1705.07829'));
    case 'betelgeuse':
      return reading("This red star in Orion slowly swells and shrinks. During its great dimming in 2019 and 2020, dust obscured part of the star.", [
        ["Listening to a star", "A cycle lasting about 400 days helps astronomers model the star's interior. One study inferred a radius near 764 times the Sun's, with a plausible range of roughly 700 to 880."],
        ["How dust forms", "Hot gas rose out of the atmosphere and cooled. Dust could then form and absorb some of the light travelling towards Earth."]
      ], paper('Joyce and colleagues on pulsations', '2006.09837'), nasa('Hubble and the dimming', 'missions/hubble/hubble-finds-that-betelgeuses-mysterious-dimming-is-due-to-a-traumatic-outburst'));
    case 'vycma':
      return reading("VY Canis Majoris has shed gas and dust in repeated outbursts. The star alone is wide enough to enclose Jupiter's orbit.", [
        ["Separating the layers", "Astronomers use infrared wavelengths where molecules block relatively little light. Combining several telescopes gives a radius of about 1,420 solar radii with an uncertainty of 120."],
        ["An outflow in pieces", "Knots and arcs far beyond the star record separate ejections. Their uneven distribution gives clues to how a massive star loses material late in its life."]
      ], paper('Wittkowski and colleagues on the stellar radius', '1203.5194'), nasa('Hubble and stellar outbursts', 'missions/hubble/astronomers-map-a-hypergiant-stars-massive-outbursts'));
    case 'stephenson2_18':
      return reading("This red star could be wide enough to contain Saturn's orbit. That estimate depends on an uncertain distance.", [
        ["A possible neighbour", "The model puts the star in a cluster about 18,000 light-years away. Its membership is uncertain. If it lies closer to Earth, less total light is needed to explain its apparent brightness."],
        ["Estimating the radius", "Combining the assumed distance with infrared measurements and a temperature near 3,200 kelvin suggests a radius of about 2,150 solar radii. A preliminary fit from 2026 finds less light, which would mean about 1,840."]
      ], paper('Fok and colleagues on red supergiants', '1209.6427'), paper('Negueruela and colleagues on cluster membership', '1208.3282'), paper('Siebert and colleagues on the gas around the star, not yet accepted', '2609.31362'));
    case 'sgra':
      return reading("Stars near the centre of the Milky Way swing around a dark object. Their paths reveal a black hole with about 4.3 million times the mass of the Sun.", [
        ["The stellar orbits", "Infrared telescopes can see through much of the dust towards Sagittarius A*. Tracking several stars gives a distance of about 27,000 light-years and a measure of the central mass."],
        ["Following the stars", "Choose Star orbits below the black hole to watch 25 stars on orbits fitted to observations. Zoom out for the widest. S2 returns every 16 years and passes at about 120 times the distance from Earth to the Sun."],
        ["Shadow and horizon", "Light cannot escape from inside the event horizon. Gravity also bends light passing nearby, so the apparent shadow is wider. The model assumes a black hole with no spin."],
        ["Seeing the ring", "The Event Horizon Telescope combined radio measurements from across Earth to reveal a bright ring. The moving gas in this view illustrates how such a ring can form."]
      ], paper('GRAVITY observations of stellar orbits', '2409.12261'), paper('Young stars around Sagittarius A*', '2205.07595'), paper('The star S301', '2607.12664'), ['ESO image of Sagittarius A*', 'https://www.eso.org/public/images/eso2208-eht-mwa/'], horizons);
    case 'm87':
      return reading("The black hole at the centre of M87 was the first whose shadow astronomers imaged. Glowing gas around it makes that shadow visible.", [
        ["An Earth-sized telescope", "Radio observatories around the world recorded the same source. Combining their signals revealed a bright ring with a darker interior."],
        ["From a ring to a mass", "At a distance of about 55 million light-years, models of the ring imply a mass near 6.5 billion Suns. A model with no spin gives a horizon diameter of about 257 astronomical units."],
        ["Two nearby markers", "This stop marks the nucleus of the galaxy. The Virgo Cluster marker follows the centre of a much larger region of hot gas seen in X-rays."]
      ], paper('Event Horizon Telescope measurements of M87', '1906.11243'), horizons, mcxc);
    case 'ton618':
      return reading("The light of TON 618 comes from gas heated as it falls towards a distant black hole. Its spectrum gives a clue to the mass hidden inside.", [
        ["A broad line", "Light from approaching gas shifts to shorter wavelengths. Light from receding gas shifts to longer ones. Together they spread one hydrogen line over a wide range of wavelengths."],
        ["Estimating a mass", "One spectrum and an estimate of the size of the emitting region suggest about 41 billion solar masses. The gas geometry adds uncertainty. The horizon shown assumes that mass and zero spin."]
      ], paper('Ge and colleagues on quasar spectra', '1903.08830'), horizons);
    case 'phoenixa':
      return reading("Could the central black hole in the Phoenix Cluster grow to 100 billion times the mass of the Sun? This view explores that unconfirmed possibility.", [
        ["A supply of gas", "Hot gas in the cluster loses energy and cools. How much reaches the black hole and how much forms stars changes the expected growth."],
        ["What the model assumes", "The 100 billion figure is a proposed extreme case. With no spin, doubling the assumed mass doubles the width of the event horizon. The actual mass remains uncertain."]
      ], paper('Brockamp and colleagues on possible growth', '1509.04782'), horizons);
    case 'tarantula':
      return reading("In the Large Magellanic Cloud, a cluster of young stars lights up the Tarantula Nebula. Their winds have hollowed out a cavity around them.", [
        ["Looking through dust", "Webb's infrared camera reveals young stars hidden in dusty gas. Colours distinguish infrared wavelengths invisible to the human eye."],
        ["How wide is the cloud?", "The Webb mosaic covers about 340 light-years across. The glowing gas continues beyond the edges of that field."]
      ], ['ESA Webb view of the Tarantula Nebula', 'https://esawebb.org/images/weic2212a/']);
    case 'condor':
      return reading("A smaller galaxy helped stretch the spiral arms of the Condor Galaxy. The two arms now span more than half a million light-years.", [
        ["Following young stars", "Ultraviolet light from young stars traces the outer arms of NGC 6872. The GALEX telescope revealed features that are faint in visible light."],
        ["Choosing the ends", "Measuring from one arm tip to the other gives about 522,000 light-years. That span includes the long extensions pulled out during the encounter with IC 4970."]
      ], nasa('Ultraviolet observations of NGC 6872', 'svs/the-largest-known-spiral-galaxy'));
    case 'ic1101':
      return reading("IC 1101 lies in the centre of a galaxy cluster. Its faint outer stars blend into the light between galaxies, making its size hard to define.", [
        ["Measuring a fading glow", "Astronomers measure the average brightness in progressively larger rings. One deep study followed the light to a radius of roughly two million light-years on the distance scale used here."],
        ["Where to stop", "The outermost light depends on how accurately the foreground and background are removed. A fainter detection threshold changes the quoted width."]
      ], ['Uson and colleagues on the outer light', 'https://adsabs.harvard.edu/pdf/1991ApJ...369...46U'], paper('Dullo and colleagues on the core', '1707.02277'));
    case 'alcyoneus':
      return reading("Two vast clouds of radio emission lie on opposite sides of this galaxy. Jets from near its central black hole supplied them with energy.", [
        ["Finding a faint glow", "Fast electrons moving through magnetic fields emit radio waves. The LOFAR array picked up emission spread over a large area of sky."],
        ["A minimum length", "The outer ends span about 16.3 million light-years across the sky. A tilt out of the plane of the sky would make the true length greater."]
      ], paper('Oei and colleagues on Alcyoneus', '2202.05427'));
    case 'porphyrion':
      return reading("A pair of jets from one galaxy reaches across a distance comparable to the gaps in the cosmic web. Radio waves reveal how far the jets have travelled.", [
        ["Across the sky", "Combining the angular extent with the distance scale at the time of emission gives a projected span of about 21 million light-years. The bright galaxy occupies a tiny fraction of it."],
        ["Allowing for tilt", "The pair could be longer if one jet points partly towards Earth. A statistical estimate gives about 23 million light-years. The comparison uses the projected span."]
      ], ['Oei and colleagues on Porphyrion', 'https://www.nature.com/articles/s41586-024-07879-y']);
    case 'quipu':
      return reading("Quipu is a branching chain of galaxy clusters. Astronomers traced it by looking for X-rays from the hot gas held inside each cluster.", [
        ["Linking neighbours", "The CLASSIX study linked nearby clusters to identify a group of 68. The most widely separated members are roughly 1.4 billion light-years apart in the study's model."],
        ["Reading the pattern", "The knots mark clusters with measured positions and redshifts. Brighter knots represent a greater X-ray output. Their arrangement suggests how the clusters group together."],
        ["Visiting one cluster", "The map stops at one member near the middle of the group. Changing the maximum distance between linked neighbours would change which clusters belong."]
      ], quipu);
    case 'hercrb':
      return reading("A group of distant gamma-ray bursts prompted the suggestion of a huge wall of galaxies. Astronomers still disagree about whether such a structure exists.", [
        ["Scattered flashes", "A study found more bursts than expected in one part of the sky at redshifts from 1.6 to 2.1. The proposed region could span roughly 6.5 to 9.8 billion light-years."],
        ["Testing the pattern", "Detectors cover the sky unevenly and only some bursts have measured redshifts. Analyses that account for the choice of samples have questioned the evidence."],
        ["A reference point", "The map visits the burst GRB 090902B at redshift 1.822. One burst fixes a direction and distance. It cannot establish the shape of the proposed wall."]
      ], paper('Horváth and colleagues on the claim', '1401.0533'), paper('Christian on the statistical evidence', '2006.00141'), ['NASA report on GRB 090902B', 'https://gcn.gsfc.nasa.gov/reports/report_249_1.pdf']);
    default:
      return null;
  }
}

// Accept the navigation key or its underlying landmark ID. The lower-case
// lmc stop covers both Clouds. Upper-case LMC selects the Large Cloud alone.
export function skyReading(id, extra = {}) {
  if (typeof id !== 'string' || id.length === 0) return null;
  let key = id.replace(/^(?:case|solar|nebula|visit|find|GIANT|giant):|^GIANT_POS_/, '');
  if (key.startsWith('view:')) {
    const [, name, angle, surplus] = key.split(':');
    if (surplus !== undefined || (angle !== undefined && !['pole', 'edge'].includes(angle))) return null;
    return galaxyReading(name, angle, extra?.painted);
  }
  if (key === 'ALPHA_CEN' || key === 'alpha_cen' || key === 'alphacen') {
    return alphaReading(extra?.focus ?? 'full');
  }
  const alpha = /^(?:(?:alphacen|ALPHA_CEN|alpha_cen):|ac_)([a-z0-9]+)$/.exec(key);
  if (alpha) return alphaReading(alpha[1]);
  const hole = /^GAIA_BH([1-9]|1\d|2[0-6])$/.exec(key);
  if (hole) return blackHoleReading(Number(hole[1]), extra);
  if (key === 'SUN') key = 'sun';
  if (key === 'SGR_A' || key === 'sgr_a') key = 'sgra';
  return solarReading(key) || missionReading(key) || nebulaReading(key)
    || galaxyReading(key, extra?.angle, extra?.painted) || clusterReading(key) || surveyReading(key) || giantReading(key);
}
