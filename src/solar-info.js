// Explore reference cards. The linked observations and methods are in sky-reading.js.
// Planet and satellite radii are rounded means from JPL. The Sun uses the IAU nominal radius.
// Cosmic distances use CLUSTERS.md. M500 is the MCXC estimate for the marked cluster.

export const SOLAR_PLANET_ORDER = [
  'sun', 'mercury', 'venus', 'earth_solar', 'mars', 'ceres',
  'comet67p', 'rosetta', 'jupiter', 'saturn', 'uranus', 'halley', 'neptune', 'pluto'
];

export const COSMIC_CARD_ORDER = [
  'LMC', 'SMC', 'M31', 'M33',
  'CL_LOCAL_GRP', 'CL_VIRGO', 'CL_FORNAX',
  'CL_CENTAURUS', 'CL_HYDRA', 'CL_LANIAKEA', 'CL_NORMA',
  'CL_PERSEUS', 'CL_LEO', 'CL_COMA',
  'CL_HERCULES', 'CL_SHAPLEY', 'CL_BOOTES_VOID', 'CL_HOROLOGIUM',
  'CL_SLOAN', 'CL_CORONA_BOR', 'CL_NGC6505', 'CL_BULLET', 'CL_PANDORA', 'CL_MACS0717'
];
export const COSMIC_CARD_SET = new Set(COSMIC_CARD_ORDER);

// The Sun lit the south of these moons in 1986 and lights the north today. Their
// opening view looks at the seam between the two.
const URANIAN_GROUND = 'In 1986 Voyager 2 mapped the sunlit south. The north lay in darkness and no camera has seen it up close since. Here it shows one plain tone, the mean colour of the ground beside it.';

export const SOLAR_INFO = {
  sun: {
    name: 'The Sun',
    badge: 'Star · G2 V',
    giantId: 'sun',
    stats: [
      { k: 'Nominal radius', v: '695,700 km' },
      { k: 'Surface', v: '5,772 K' },
      { k: 'Mass share', v: '99.86%' }
    ],
    tagline: 'A nearby star with a changing surface.',
    summary: 'These dark spots are real. NASA’s Solar Dynamics Observatory photographed them in April and May 2024. Strong magnetic fields keep them cooler. The largest group is over ten times as wide as Earth.',
    highlight: 'This group and a neighbour set off most flares before the strongest solar storm on Earth in two decades. Move closer and the glare fades, as if through a solar filter, until dark cores appear.',
    // The text follows the chosen filter. Without its images the Sun wears a plain stand-in, and the text says so.
    views: {
      true_loading: {
        summary: 'Dark spots come and go on the Sun. Strong magnetic fields keep them cooler than the gas around them. This plain disc is a model without spots.',
        highlight: 'NASA images from April and May 2024 are on their way. They show real spots.'
      },
      true_missing: {
        summary: 'Dark spots come and go on the Sun. Strong magnetic fields keep them cooler than the gas around them. This plain disc is a model without spots.',
        highlight: 'The NASA images of real spots have not loaded. Visit the Sun again to retry.'
      },
      halpha: {
        summary: 'Hydrogen glows in deep red light at 656 nanometres. This view illustrates the chromosphere, a thin layer of gas just above the visible surface.',
        highlight: 'Solar telescopes see bright patches, dark threads and glowing loops like these. Spots and patches follow NASA images from spring 2024. Threads and loops are invented.'
      },
      halpha_loading: {
        summary: 'Hydrogen glows in deep red light at 656 nanometres. This view illustrates the chromosphere, a thin layer of gas just above the visible surface.',
        highlight: 'NASA images from April and May 2024 are on their way. They place the dark spots and the bright patches.'
      },
      halpha_missing: {
        summary: 'Hydrogen glows in deep red light at 656 nanometres. This view illustrates the chromosphere, a thin layer of gas just above the visible surface.',
        highlight: 'The NASA images of real spots have not loaded, so no place on this globe is real. Visit the Sun again to retry.'
      },
      coronagraph: {
        summary: 'With the disc covered, the faint corona appears. These streamers are real. They were photographed from Earth during the total eclipse of 8 April 2024. On a flight towards a pole of the Sun, the photograph fades into a smooth model.',
        highlight: 'Gas at over a million degrees follows the magnetic field outwards. Next to the disc it shines only about two millionths as brightly as the Sun. The pink prominences at the edge hold much cooler gas.'
      },
      corona_loading: {
        summary: 'With the disc covered, the faint corona appears. This smooth glow is a model of its average brightness.',
        highlight: 'A photograph from the total eclipse of 8 April 2024 is on its way. It shows the real streamers.'
      },
      corona_missing: {
        summary: 'With the disc covered, the faint corona appears. This smooth glow is a model of its average brightness.',
        highlight: 'The photograph of the real streamers has not loaded. Choose Corona again to retry.'
      },
      corona_pole: {
        summary: 'With the disc covered, the faint corona appears. Above a pole of the Sun this smooth glow is a model of its average brightness.',
        highlight: 'From Earth, an eclipse always shows the Sun from the side. Fly back towards its equator to see the photographed streamers.'
      },
      corona_open: {
        summary: 'From here the disc is not covered, and the bright surface hides the faint corona.',
        highlight: 'Move until the whole Sun is in view. A dark disc then covers the surface, as the Moon does during a total eclipse.'
      }
    },
    children: [
      { key: 'parker', label: 'Parker Probe', kind: 'mission' },
      { key: 'mercury', label: 'Mercury', kind: 'planet' },
      { key: 'earth_solar', label: 'Earth', kind: 'planet' },
      { key: 'case:ALPHA_CEN', label: 'Alpha Centauri →', kind: 'mission' }
    ]
  },
  mercury: {
    name: 'Mercury',
    badge: 'Terrestrial planet · 0.39 AU',
    stats: [
      { k: 'Mean radius', v: '2,439 km' },
      { k: 'Year', v: '88 days' },
      { k: 'Moons', v: '0' }
    ],
    tagline: 'Ice survives in the shadows of this sunlit world.',
    summary: 'Daytime temperatures can reach 430 °C. With almost no atmosphere to carry heat to the night side, the ground can cool to around minus 180 °C.',
    highlight: 'Mercury turns three times in the time it takes to circle the Sun twice.'
  },
  venus: {
    name: 'Venus',
    badge: 'Terrestrial planet · 0.72 AU',
    stats: [
      { k: 'Mean radius', v: '6,052 km' },
      { k: 'Year', v: '225 days' },
      { k: 'Surface', v: '~465 °C' }
    ],
    tagline: 'A thick atmosphere traps heat on a planet much like Earth in size.',
    summary: 'Sulphuric acid clouds reflect much of the sunlight that reaches Venus. Below them, carbon dioxide traps enough heat to melt lead.',
    highlight: 'In the Akatsuki images behind this map, the cloud tops circle Venus in about five Earth days. The rocky planet takes 243 days to turn once.',
    views: {
      radar: { highlight: 'Radar passes through the clouds. With it Magellan mapped the ground from 1990 to 1992. This ground takes 243 days to turn once, while the cloud tops circle the planet in about five.' }
    }
  },
  earth_solar: {
    name: 'Earth',
    badge: 'Terrestrial planet · 1.00 AU',
    stats: [
      { k: 'Mean radius', v: '6,371 km' },
      { k: 'Year', v: '365.25 days' },
      { k: 'Moons', v: '1' }
    ],
    tagline: 'A thin layer of air separates the oceans from space.',
    summary: 'Water evaporates from the sea, forms clouds and returns to the surface as rain or snow. Rivers carry some of that water back to the oceans.',
    highlight: 'The clouds combine data from the NOAA-20 satellite, mainly from 20 March 2026. Two strips are from the day before and the poles are filled in. Small gaps, about 1.5 percent of the globe, are filled in too. Cloud may be missing over about 18 percent. The auroras are an illustration.',
    views: { clear: { highlight: 'The cloud map has not arrived, so the sky is clear everywhere. The app keeps asking for it. The auroras are an illustration.' } },
    children: [
      { key: 'moon', label: 'Moon', kind: 'moon' },
      { key: 'iss', label: 'ISS', kind: 'mission' },
      { key: 'tess', label: 'TESS', kind: 'mission' },
      { key: 'jwst', label: 'JWST', kind: 'mission' },
      { key: 'roman', label: 'Roman', kind: 'mission' }
    ]
  },
  mars: {
    name: 'Mars',
    badge: 'Terrestrial planet · 1.52 AU',
    stats: [
      { k: 'Mean radius', v: '3,390 km' },
      { k: 'Year', v: '687 days' },
      { k: 'Moons', v: '2' }
    ],
    tagline: 'Iron in the dust gives Mars its rusty colour.',
    summary: 'Dry channels and sediment in ancient lake beds show that water once flowed across Mars. Much of the water left near the surface is frozen.',
    highlight: 'Look for Phobos and Deimos. Both moons are too small for gravity to have pulled them into spheres.',
    // The words about shadows wait until the measured heights are on screen.
    views: {
      measured: {
        highlight: 'Follow the line between day and night. Craters fill with darkness and Olympus Mons throws its shadow far across the plains. The heights behind these shadows were measured from orbit with a laser.',
        without: 'The measured heights are not on screen, so craters and volcanoes cast no shadows.'
      }
    },
    children: [
      { key: 'phobos', label: 'Phobos', kind: 'moon' },
      { key: 'deimos', label: 'Deimos', kind: 'moon' },
      { key: 'ceres', label: 'Ceres', kind: 'planet' },
      { key: 'bennu', label: 'Bennu', kind: 'mission' },
      { key: 'comet67p', label: 'Comet 67P', kind: 'mission' }
    ]
  },
  jupiter: {
    name: 'Jupiter',
    badge: 'Gas giant · 5.20 AU',
    giantId: 'jupiter',
    stats: [
      { k: 'Mean radius', v: '69,911 km' },
      { k: 'Day', v: '9.9 hours' },
      { k: 'Large moons', v: '4 Galilean' }
    ],
    tagline: 'The largest planet spins once in less than ten hours.',
    summary: 'Rapid rotation makes Jupiter bulge around its equator. Winds at different latitudes carry clouds in opposite directions, tracing the planet\'s stripes.',
    highlight: 'Look south of the equator for the Great Red Spot, a storm wider than Earth.',
    views: {
      cassini: { highlight: 'Cassini took this map on its way to Saturn in December 2000, when the Great Red Spot was pale. Look closely at the wake of small swirls beside it. Juno added both poles years later.' }
    },
    children: [
      { key: 'io', label: 'Io', kind: 'moon' },
      { key: 'europa', label: 'Europa', kind: 'moon' },
      { key: 'ganymede', label: 'Ganymede', kind: 'moon' },
      { key: 'callisto', label: 'Callisto', kind: 'moon' },
      { key: 'juno', label: 'Juno', kind: 'mission' }
    ]
  },
  saturn: {
    name: 'Saturn',
    badge: 'Gas giant · 9.54 AU',
    stats: [
      { k: 'Mean radius', v: '58,232 km' },
      { k: 'Day', v: '~10.7 hours' },
      { k: 'Largest moon', v: 'Titan' }
    ],
    tagline: 'Countless pieces of ice orbit Saturn in thin rings.',
    summary: 'Particles in the inner rings travel faster than those farther out. The gravity of nearby moons shapes some gaps and edges.',
    highlight: 'Move below the rings. The dense B ring blocks much of the sunlight and looks dark from its unlit side.',
    views: {
      measured: {
        highlight: 'Every fine line in the rings was measured by Cassini and Voyager. Cross to their unlit side and the picture turns inside out. The dense B ring goes dark and the thin C ring glows.',
        without: 'The measured fine lines of the rings are not on screen. Each region shows one typical brightness.'
      }
    },
    children: [
      { key: 'mimas', label: 'Mimas', kind: 'moon' },
      { key: 'enceladus', label: 'Enceladus', kind: 'moon' },
      { key: 'tethys', label: 'Tethys', kind: 'moon' },
      { key: 'dione', label: 'Dione', kind: 'moon' },
      { key: 'rhea', label: 'Rhea', kind: 'moon' },
      { key: 'titan', label: 'Titan', kind: 'moon' },
      { key: 'iapetus', label: 'Iapetus', kind: 'moon' },
      { key: 'cassini', label: 'Cassini', kind: 'mission' }
    ]
  },
  uranus: {
    name: 'Uranus',
    badge: 'Ice giant · 19.2 AU',
    stats: [
      { k: 'Mean radius', v: '25,362 km' },
      { k: 'Axial tilt', v: '97.8°' },
      { k: 'Large moons', v: '5' }
    ],
    tagline: 'The rings of Uranus share the planet\'s extreme tilt.',
    summary: 'Uranus takes 84 Earth years to travel around the Sun. Near each pole, one period of continuous daylight can last about 42 years.',
    highlight: 'Hubble measured this pale colour and the bright northern hood in October 2026, shown with 1.5 times the contrast. The south lay hidden, so its even tone is a reconstruction.',
    children: [
      { key: 'miranda', label: 'Miranda', kind: 'moon' },
      { key: 'ariel', label: 'Ariel', kind: 'moon' },
      { key: 'umbriel', label: 'Umbriel', kind: 'moon' },
      { key: 'titania', label: 'Titania', kind: 'moon' },
      { key: 'oberon', label: 'Oberon', kind: 'moon' }
    ]
  },
  neptune: {
    name: 'Neptune',
    badge: 'Ice giant · 30.1 AU',
    stats: [
      { k: 'Mean radius', v: '24,622 km' },
      { k: 'Year', v: '164.8 years' },
      { k: 'Winds', v: '2,000+ km/h' }
    ],
    tagline: 'A distant ice giant with winds faster than a jet aircraft.',
    summary: 'Methane absorbs some of the red light in the atmosphere. Bright clouds of methane ice reveal how the air moves above the haze.',
    highlight: 'Hubble measured the pale blue, a faint dark spot and its bright clouds on 28 September 2019, shown with twice the contrast. Its maps of 2026 no longer show that spot. The far north lay hidden and is a reconstruction.',
    children: [
      { key: 'triton', label: 'Triton', kind: 'moon' }
    ]
  },
  pluto: {
    name: 'Pluto',
    badge: 'Dwarf planet · 39.5 AU',
    stats: [
      { k: 'Mean radius', v: '1,188 km' },
      { k: 'Year', v: '248 years' },
      { k: 'Largest moon', v: 'Charon' }
    ],
    tagline: 'Frozen nitrogen moves slowly across a bright plain.',
    summary: 'New Horizons found mountains of water ice beside a glacier called Sputnik Planitia. Softer nitrogen ice flows around the mountains.',
    highlight: 'Charon and Pluto keep the same faces towards one another. Their shared centre of mass lies outside Pluto.',
    children: [
      { key: 'charon', label: 'Charon', kind: 'moon' },
      { key: 'voyager', label: 'Voyager 1', kind: 'mission' }
    ]
  },

  // Earth's Moon
  moon: {
    name: 'The Moon',
    badge: 'Natural satellite · Earth',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [
      { k: 'Mean radius', v: '1,737 km' },
      { k: 'Orbit', v: '27.3 days' },
      { k: 'Mean distance', v: '384,400 km' }
    ],
    tagline: 'Ancient lava flows form the dark patches visible from Earth.',
    summary: 'A large impact early in Earth\'s history probably supplied the debris from which the Moon formed. Later impacts left the craters that cover the highlands.',
    highlight: 'The Moon spins at the same rate as it orbits Earth. This keeps nearly the same face towards Earth.',
    views: {
      measured: {
        highlight: 'Along the line between day and night the crater rims catch the first light while their floors stay dark. These shadows come from heights that a laser measured from orbit.',
        without: 'The measured heights are not on screen, so crater rims cast no shadows.'
      }
    }
  },

  // Mars moons
  phobos: {
    name: 'Phobos',
    badge: 'Moon · Mars (inner)',
    parent: 'mars', parentLabel: 'Mars',
    stats: [
      { k: 'Mean radius', v: '11.1 km' },
      { k: 'Orbit', v: '7.65 hours' },
      { k: 'Stickney', v: '~9 km wide' }
    ],
    tagline: 'The larger moon of Mars rises in the west.',
    summary: 'Phobos orbits faster than Mars turns beneath it. The grooves near its large crater, Stickney, are still the subject of debate.'
  },
  deimos: {
    name: 'Deimos',
    badge: 'Moon · Mars (outer)',
    parent: 'mars', parentLabel: 'Mars',
    stats: [
      { k: 'Mean radius', v: '6.2 km' },
      { k: 'Orbit', v: '30.3 hours' },
      { k: 'From Mars', v: '~23,500 km' }
    ],
    tagline: 'The smaller moon of Mars has a blanket of loose dust.',
    summary: 'Dust partly fills old impact craters and softens their outlines. Deimos takes almost four times as long as Phobos to complete an orbit.',
    highlight: 'The map is a reconstruction from Viking images. Part of the north holds no detail in it. That gap shows one plain tone, the mean colour of the ground beside it.'
  },

  // Jupiter's 4 Galilean moons
  io: {
    name: 'Io',
    badge: 'Volcanic moon · Jupiter',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [
      { k: 'Mean radius', v: '1,821.5 km' },
      { k: 'Orbit', v: '1.77 days' },
      { k: 'Volcanoes', v: 'Hundreds' }
    ],
    tagline: 'Tides inside this rocky moon power hundreds of volcanoes.',
    summary: 'Europa and Ganymede keep Io\'s orbit slightly elongated. Jupiter\'s changing pull flexes the moon as it travels, generating heat inside.',
    highlight: 'Sulphur compounds colour the ground yellow and orange. The moving plumes illustrate eruptions.'
  },
  europa: {
    name: 'Europa',
    badge: 'Icy moon · Jupiter',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [
      { k: 'Mean radius', v: '1,561 km' },
      { k: 'Orbit', v: '3.55 days' },
      { k: 'Surface', v: 'Water ice' }
    ],
    tagline: 'Fractures crisscross a bright shell of water ice.',
    summary: 'The way Europa responds to Jupiter\'s changing magnetic field points to a conducting layer beneath the ice. A salty ocean could explain it.',
    highlight: 'Reports of water vapour escaping through the crust remain uncertain. Any mist shown here illustrates that possibility.'
  },
  ganymede: {
    name: 'Ganymede',
    badge: 'Giant moon · Jupiter',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [
      { k: 'Mean radius', v: '2,631 km' },
      { k: 'Orbit', v: '7.15 days' },
      { k: 'From Jupiter', v: '~1.07M km' }
    ],
    tagline: 'The largest moon in the Solar System has its own magnetic field.',
    summary: 'Charged particles light up bands of gas near the poles. The movement of these auroras suggests that a salty ocean lies beneath the ice.'
  },
  callisto: {
    name: 'Callisto',
    badge: 'Ancient moon · Jupiter',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [
      { k: 'Mean radius', v: '2,410 km' },
      { k: 'Orbit', v: '16.69 days' },
      { k: 'From Jupiter', v: '~1.88M km' }
    ],
    tagline: 'Impacts have left a long record in the crust of Callisto.',
    summary: 'Bright patches mark places where impacts exposed fresher material. The rings around the Valhalla basin spread across much of one side of the moon.'
  },

  // Saturn's 7 major rounded moons
  mimas: {
    name: 'Mimas',
    badge: 'Icy moon · Saturn',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Mean radius', v: '198 km' },
      { k: 'Orbit', v: '0.94 days' },
      { k: 'Herschel', v: '~130 km wide' }
    ],
    tagline: 'One impact scar spans about a third of this moon.',
    summary: 'The large crater is named Herschel. Cassini measurements of small changes in the moon\'s orbit suggest that an ocean may lie under the ice.',
    highlight: 'The gravity of Mimas helps shape the inner edge of the Cassini Division in Saturn\'s rings.'
  },
  enceladus: {
    name: 'Enceladus',
    badge: 'Ocean moon · Saturn',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Mean radius', v: '252 km' },
      { k: 'Orbit', v: '1.37 days' },
      { k: 'Jet region', v: 'South pole' }
    ],
    tagline: 'Jets erupt from cracks near the south pole.',
    summary: 'Cassini flew through the spray and sampled ice grains and water vapour. Salts in some of the grains point to liquid water in contact with rock.',
    highlight: 'Some of the escaping grains supply Saturn\'s faint E ring.'
  },
  tethys: {
    name: 'Tethys',
    badge: 'Icy moon · Saturn',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Mean radius', v: '531 km' },
      { k: 'Orbit', v: '1.89 days' },
      { k: 'Density', v: '0.98 g/cm³' }
    ],
    tagline: 'A long valley cuts through a world made mostly of water ice.',
    summary: 'The low average density of Tethys leaves little room for rock. The enormous impact crater Odysseus spans much of one hemisphere.'
  },
  dione: {
    name: 'Dione',
    badge: 'Icy moon · Saturn',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Mean radius', v: '561 km' },
      { k: 'Orbit', v: '2.74 days' },
      { k: 'From Saturn', v: '~378,000 km' }
    ],
    tagline: 'Bright ice cliffs trace fractures across darker ground.',
    summary: 'From a distance, the cliffs look like pale streaks. Close views from Cassini showed places where the crust broke and exposed fresh ice.'
  },
  rhea: {
    name: 'Rhea',
    badge: 'Icy moon · Saturn',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Mean radius', v: '764 km' },
      { k: 'Orbit', v: '4.52 days' },
      { k: 'From Saturn', v: '~527,000 km' }
    ],
    tagline: 'Saturn\'s second largest moon has an ancient, cratered surface.',
    summary: 'Some younger impacts scattered bright material in rays across older craters. Cassini also detected a very thin envelope of oxygen and carbon dioxide.'
  },
  titan: {
    name: 'Titan',
    badge: 'Moon with a dense atmosphere · Saturn',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Mean radius', v: '2,575 km' },
      { k: 'Orbit', v: '15.95 days' },
      { k: 'Air pressure', v: '~1.5 bar' }
    ],
    tagline: 'Methane falls as rain and collects in rivers and lakes.',
    summary: 'The dense atmosphere of Titan hides most of the landscape. Cassini used radar to map smooth lakes and long fields of dunes beneath the haze.',
    highlight: 'The Huygens probe descended through the clouds and landed on an icy plain in 2005.'
  },
  iapetus: {
    name: 'Iapetus',
    badge: 'Two-tone moon · Saturn',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Mean radius', v: '734 km' },
      { k: 'Orbit', v: '79.3 days' },
      { k: 'Ridge height', v: 'Up to 20 km' }
    ],
    tagline: 'One side of this moon reflects much more sunlight than the other.',
    summary: 'Dark dust warms in sunlight and helps ice turn directly into vapour. The vapour can settle as frost on colder ground and increase the contrast.',
    highlight: 'Look along the equator for a ridge that rises as high as 20 kilometres in places.'
  },

  // Uranus's 5 major rounded moons
  miranda: {
    name: 'Miranda',
    badge: 'Icy moon · Uranus',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Mean radius', v: '236 km' },
      { k: 'Orbit', v: '1.41 days' },
      { k: 'From Uranus', v: '~130,000 km' }
    ],
    tagline: 'Broad bands of ridges interrupt older cratered ground.',
    summary: 'Voyager 2 photographed the southern regions in the sunlight of 1986, during a single flyby. The ridges and long cliffs show where the icy crust moved.',
    highlight: URANIAN_GROUND
  },
  ariel: {
    name: 'Ariel',
    badge: 'Icy moon · Uranus',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Mean radius', v: '579 km' },
      { k: 'Orbit', v: '2.52 days' },
      { k: 'From Uranus', v: '~191,000 km' }
    ],
    tagline: 'Deep valleys cross some of the brightest ground around Uranus.',
    summary: 'Smooth valley floors contain fewer craters than the plains beside them. They may record later flows of material from inside the moon.',
    highlight: URANIAN_GROUND
  },
  umbriel: {
    name: 'Umbriel',
    badge: 'Icy moon · Uranus',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Mean radius', v: '585 km' },
      { k: 'Orbit', v: '4.14 days' },
      { k: 'From Uranus', v: '~266,000 km' }
    ],
    tagline: 'A pale ring stands out against a dark, cratered surface.',
    summary: 'Voyager 2 photographed the ring in a crater called Wunda. The images leave the origin of the bright material uncertain.',
    highlight: URANIAN_GROUND
  },
  titania: {
    name: 'Titania',
    badge: 'Icy moon · Uranus',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Mean radius', v: '789 km' },
      { k: 'Orbit', v: '8.71 days' },
      { k: 'From Uranus', v: '~436,000 km' }
    ],
    tagline: 'The largest moon of Uranus has a cracked outer shell.',
    summary: 'Long faults cross ancient impact basins. They suggest that the icy crust stretched as the interior changed.',
    highlight: URANIAN_GROUND
  },
  oberon: {
    name: 'Oberon',
    badge: 'Icy moon · Uranus',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Mean radius', v: '761 km' },
      { k: 'Orbit', v: '13.46 days' },
      { k: 'From Uranus', v: '~584,000 km' }
    ],
    tagline: 'Dark patches fill the floors of some large craters.',
    summary: 'The heavily cratered landscape records a long history of impacts. Voyager 2 also saw a high peak rising above the moon\'s curved outline.',
    highlight: URANIAN_GROUND
  },

  // Neptune & Pluto moons
  triton: {
    name: 'Triton',
    badge: 'Retrograde moon · Neptune',
    parent: 'neptune', parentLabel: 'Neptune',
    stats: [
      { k: 'Mean radius', v: '1,353 km' },
      { k: 'Orbit', v: '5.88 days' },
      { k: 'From Neptune', v: '~355,000 km' }
    ],
    tagline: 'This large moon moves against Neptune\'s spin.',
    summary: 'An encounter with Neptune may have captured Triton from an independent orbit around the Sun. Frozen nitrogen covers parts of the surface.',
    highlight: 'Voyager 2 saw plumes rising above the south polar region. Most of the north lay in darkness in 1989. Here it shows one plain tone, the mean colour of the ground beside it.'
  },
  charon: {
    name: 'Charon',
    badge: 'Largest moon · Pluto',
    parent: 'pluto', parentLabel: 'Pluto',
    stats: [
      { k: 'Mean radius', v: '606 km' },
      { k: 'Orbit', v: '6.39 days' },
      { k: 'Width', v: '51% of Pluto' }
    ],
    tagline: 'Pluto\'s largest moon is about half as wide as Pluto.',
    summary: 'A long belt of canyons crosses the equatorial region. The fractures may have opened as a buried ocean froze and expanded.'
  },

  // Spacecraft, observatories and Bennu
  parker: {
    name: 'Parker Solar Probe',
    badge: 'NASA · Solar probe',
    parent: 'sun', parentLabel: 'Sun',
    stats: [{ k: 'Heat shield', v: '11.4 cm' }, { k: 'Above Sun', v: '~6.1M km' }, { k: 'Peak speed', v: '~690,000 km/h' }],
    tagline: 'A thick carbon shield protects instruments close to the Sun.',
    summary: 'Flybys of Venus helped the probe move into tighter orbits. It sampled the solar wind close to its source in the Sun\'s outer atmosphere.'
  },
  iss: {
    name: 'International Space Station',
    badge: 'Laboratory · Low Earth orbit',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Altitude', v: '~400 km' }, { k: 'Orbit', v: '~90 minutes' }, { k: 'Span', v: '109 m' }],
    tagline: 'A laboratory in free fall above Earth.',
    summary: 'Astronauts study how plants, fluids and the human body respond to weightlessness. A little atmospheric drag still slows the station, so engines lift its orbit from time to time.'
  },
  tess: {
    name: 'TESS',
    badge: 'NASA · Space telescope',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Cameras', v: '4' }, { k: 'Orbit', v: '13.7 days' }, { k: 'Per sector', v: '~27 days' }],
    tagline: 'Four cameras watch for planets passing in front of stars.',
    summary: 'TESS typically watches one area of sky for about 27 days. A repeating dip in brightness can reveal how long a planet takes to orbit its star.'
  },
  jwst: {
    name: 'James Webb (JWST)',
    badge: 'Space telescope · NASA, ESA and CSA',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Mirror', v: '6.5 m' }, { k: 'Orbit', v: 'Near L2' }, { k: 'Light', v: 'Infrared' }],
    tagline: 'A large sunshield helps Webb detect faint infrared light.',
    summary: 'The mirror has 18 gold-coated segments. Together they collect light from objects as varied as forming stars, distant galaxies and planets passing in front of their stars.'
  },
  roman: {
    name: 'Nancy Grace Roman',
    badge: 'NASA · Infrared space telescope',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Mirror', v: '2.4 m' }, { k: 'Orbit', v: 'Near L2' }, { k: 'Launch', v: 'August 2026' }],
    tagline: 'Roman can survey large areas of the infrared sky.',
    summary: 'NASA launched the telescope on 30 August 2026. Its surveys will study the expansion of the Universe and search for planets through brief changes in starlight.'
  },
  bennu: {
    name: '101955 Bennu',
    badge: 'Near-Earth asteroid · OSIRIS-REx',
    parent: 'mars', parentLabel: 'Mars',
    stats: [{ k: 'Diameter', v: '~490 m' }, { k: 'Sample', v: '121.6 g' }, { k: 'Return', v: '2023' }],
    tagline: 'Gravity holds this loose collection of rocks together.',
    summary: 'OSIRIS-REx briefly touched the asteroid in 2020. A capsule returned 121.6 grams of rock and dust to Earth three years later.'
  },
  juno: {
    name: 'Juno',
    badge: 'NASA · Jupiter orbiter',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [{ k: 'Arrival', v: 'July 2016' }, { k: 'Orbit', v: 'Polar' }, { k: 'Power', v: 'Solar panels' }],
    tagline: 'A polar orbit gave Juno a view of both ends of Jupiter.',
    summary: 'The spacecraft found groups of huge storms at the poles. Changes in its radio signal also helped measure how far the winds extend below the clouds.'
  },
  cassini: {
    name: 'Cassini-Huygens',
    badge: 'Saturn orbiter · NASA, ESA and ASI',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [{ k: 'At Saturn', v: '13 years' }, { k: 'Orbits', v: '294' }, { k: 'Lander', v: 'Huygens' }],
    tagline: 'Cassini explored Saturn and its moons for 13 years.',
    summary: 'The spacecraft flew through the spray from Enceladus and mapped lakes on Titan. The Huygens probe it carried landed on Titan in 2005.'
  },
  voyager: {
    name: 'Voyager 1',
    badge: 'NASA · Interstellar probe',
    parent: 'pluto', parentLabel: 'Pluto',
    stats: [{ k: 'Launch', v: '1977' }, { k: 'Last flyby', v: 'Saturn' }, { k: 'Signal time', v: '~1 day' }],
    tagline: 'Voyager 1 has crossed into interstellar space.',
    summary: 'After visiting Jupiter and Saturn, the probe continued outwards. In 2012 it crossed the boundary where the solar wind gives way to the surrounding interstellar material.'
  },
  ceres: {
    name: '1 Ceres',
    badge: 'Dwarf planet · Asteroid belt · 2.77 AU',
    stats: [{ k: 'Mean radius', v: '470 km' }, { k: 'Year', v: '4.60 years' }, { k: 'Day', v: '~9 hours' }],
    tagline: 'The largest object in the asteroid belt is a dwarf planet.',
    summary: 'The Dawn spacecraft found bright deposits of salt in Occator Crater. They give clues to the movement of salty water beneath the surface.',
    highlight: 'Look for the bright spots against the much darker floor of Occator.',
    children: [
      { key: 'mars', label: 'Mars', kind: 'planet' },
      { key: 'bennu', label: 'Bennu', kind: 'mission' },
      { key: 'comet67p', label: 'Comet 67P', kind: 'mission' },
      { key: 'jupiter', label: 'Jupiter', kind: 'planet' }
    ]
  },
  comet67p: {
    name: 'Comet 67P',
    badge: 'Comet · Churyumov-Gerasimenko',
    stats: [{ k: 'Length', v: '~4 km' }, { k: 'Orbit', v: '~6.4 years' }, { k: 'Lander', v: 'Philae' }],
    tagline: 'A narrow neck connects two lobes of ice and dust.',
    summary: 'As sunlight heats comet 67P, ice turns directly into gas and carries dust away from the surface. The two kinds of material form different tails.',
    highlight: 'The ion tail generally points away from the Sun. Dust spreads out along a curved path.',
    children: [
      { key: 'rosetta', label: 'ESA Rosetta', kind: 'mission' },
      { key: 'halley', label: 'Comet Halley', kind: 'mission' },
      { key: 'ceres', label: 'Ceres', kind: 'planet' },
      { key: 'jupiter', label: 'Jupiter', kind: 'planet' }
    ]
  },
  rosetta: {
    name: 'ESA Rosetta',
    badge: 'ESA · Comet mission',
    stats: [{ k: 'Launch', v: '2004' }, { k: 'Arrival', v: '2014' }, { k: 'Final descent', v: '2016' }],
    tagline: 'Rosetta accompanied a comet as it travelled around the Sun.',
    summary: 'The spacecraft reached 67P in August 2014 and released the Philae lander in November. The mission ended with a controlled descent in September 2016.',
    highlight: 'The view enlarges the spacecraft so it remains visible beside the comet.',
    children: [
      { key: 'comet67p', label: 'Comet 67P', kind: 'mission' },
      { key: 'halley', label: 'Comet Halley', kind: 'mission' },
      { key: 'gaia', label: 'ESA Gaia', kind: 'mission' },
      { key: 'ceres', label: 'Ceres', kind: 'planet' }
    ]
  },
  halley: {
    name: 'Comet 1P/Halley',
    badge: 'Short-period comet · Retrograde',
    stats: [{ k: 'Period', v: '~76 years' }, { k: 'Nucleus', v: '~15 by 8 km' }, { k: 'Next visit', v: '2061' }],
    tagline: 'Halley travels around the Sun in the opposite direction to the planets.',
    summary: 'Edmond Halley linked sightings in 1531, 1607 and 1682 to the same returning comet. Gravitational encounters with planets change the interval between visits.',
    highlight: 'The tails show the comet when it is active near the Sun. They fade as it travels outwards.',
    children: [
      { key: 'comet67p', label: 'Comet 67P', kind: 'mission' },
      { key: 'rosetta', label: 'ESA Rosetta', kind: 'mission' },
      { key: 'uranus', label: 'Uranus', kind: 'planet' },
      { key: 'neptune', label: 'Neptune', kind: 'planet' }
    ]
  },
  earth: {
    name: 'ESA Europe',
    badge: 'ESA · Gaia mission centres',
    stats: [{ k: 'Gaia launch', v: 'Dec 2013' }, { k: 'Operations', v: 'Darmstadt' }, { k: 'Science', v: 'Near Madrid' }],
    tagline: 'Two centres in Europe helped run the Gaia mission.',
    summary: 'Teams in Darmstadt controlled the spacecraft. The science operations team near Madrid worked with researchers across Europe to turn the observations into a catalogue.',
    highlight: 'The clouds combine data from the NOAA-20 satellite, mainly from 20 March 2026. Two strips are from the day before and the poles are filled in. Small gaps, about 1.5 percent of the globe, are filled in too. Cloud may be missing over about 18 percent. Europe is kept clear for the map. Patches of wind on the sea are an illustration.',
    views: { clear: { highlight: 'The cloud map has not arrived, so the sky is clear everywhere. The app keeps asking for it. Patches of wind on the sea are an illustration.' } },
    children: [
      { key: 'gaia', label: 'Gaia L2', kind: 'mission' },
      { key: 'earth_solar', label: 'Earth (Solar)', kind: 'planet' },
      { key: 'solar', label: 'Solar Overview', kind: 'planet' }
    ]
  },
  gaia: {
    name: 'ESA Gaia',
    badge: 'Space observatory · Retired in 2025',
    stats: [{ k: 'Launch', v: 'Dec 2013' }, { k: 'Sunshield', v: '10 m wide' }, { k: 'DR4 span', v: '66 months' }],
    tagline: 'Gaia measured the positions, motions and brightness of stars.',
    summary: 'During its survey, Gaia circled the L2 region about 1.5 million kilometres beyond Earth. The spacecraft retired in March 2025.',
    highlight: 'The main dimensions are published, others are estimated from photographs. The weak light on the shaded side is added as an aid to the eye. The orbit represents Gaia\'s observing years.',
    children: [
      { key: 'earth', label: 'ESA Europe', kind: 'planet' },
      { key: 'jwst', label: 'JWST (L2)', kind: 'mission' },
      { key: 'roman', label: 'Roman (L2)', kind: 'mission' },
      { key: 'earth_solar', label: 'Earth (Solar)', kind: 'planet' }
    ]
  },

  // Local Group galaxies and the wider survey map
  LMC: {
    name: 'Large Magellanic Cloud',
    badge: 'Satellite galaxy · Local Group',
    stats: [{ k: 'Map distance', v: '~163 kly' }, { k: 'Shape', v: 'Barred' }, { k: 'Points', v: 'Gaia stars' }],
    tagline: 'A bright bar cuts across this nearby galaxy.',
    summary: 'The bar lies off centre. A little way from it, massive young stars light up the gas of the Tarantula Nebula.',
    highlight: 'Gaia star counts give this galaxy its shape and colour. Its depth is a reconstruction.',
    children: [
      { key: 'SMC', label: 'Small Magellanic Cloud', kind: 'planet' },
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' }
    ]
  },
  SMC: {
    name: 'Small Magellanic Cloud',
    badge: 'Dwarf galaxy · Local Group',
    stats: [{ k: 'Map distance', v: '~200 kly' }, { k: 'Shape', v: 'Irregular' }, { k: 'Points', v: 'Gaia stars' }],
    tagline: 'A faint bridge of gas and stars links the two Magellanic Clouds.',
    summary: 'The Small Cloud stretches along the line of sight. A wing of young stars reaches out towards its larger neighbour.',
    highlight: 'Gaia star counts give this galaxy its shape and colour. Its depth is a reconstruction.',
    children: [
      { key: 'LMC', label: 'Large Magellanic Cloud', kind: 'planet' },
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' }
    ]
  },
  M31: {
    name: 'Andromeda Galaxy (M31)',
    badge: 'Spiral galaxy · Local Group',
    stats: [{ k: 'Map distance', v: '~2.54 Mly' }, { k: 'Disc tilt', v: '77.5°' }, { k: 'Points', v: 'Gaia stars' }],
    tagline: 'Andromeda is the nearest large spiral galaxy to the Milky Way.',
    summary: 'Dust lanes cross the bright disc. A steep viewing angle makes the disc look narrow from Earth. M32 and M110 are two of its smaller companions.',
    highlight: 'Look down on the disc to see its ring of young stars. Ultraviolet and infrared maps show where it lies.',
    children: [
      { key: 'M33', label: 'Triangulum (M33)', kind: 'planet' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' },
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' }
    ]
  },
  M33: {
    name: 'Triangulum Galaxy (M33)',
    badge: 'Spiral galaxy · Local Group',
    stats: [{ k: 'Map distance', v: '~2.73 Mly' }, { k: 'Disc tilt', v: '54°' }, { k: 'Points', v: 'Gaia stars' }],
    tagline: 'Young stars trace the open spiral arms of Triangulum.',
    summary: 'M33 has a much less prominent central bulge than Andromeda. One of its largest bright clouds, NGC 604, contains many hot young stars.',
    highlight: 'Ultraviolet and infrared maps show where the arms lie. The view from above is a reconstruction.',
    children: [
      { key: 'M31', label: 'Andromeda (M31)', kind: 'planet' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' },
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' }
    ]
  },
  CL_LOCAL_GRP: {
    name: 'Local Group',
    badge: 'Galaxy group · Local map',
    stats: [{ k: 'M31 distance', v: '~2.54 Mly' }, { k: 'Group span', v: '~10 Mly' }, { k: 'Marker', v: 'Midpoint' }],
    tagline: 'The Milky Way and Andromeda dominate this group of galaxies.',
    summary: 'Smaller companions include Triangulum, the Magellanic Clouds and many faint dwarf galaxies. The marker lies halfway between the two large spirals.',
    highlight: 'The local view uses a linear distance scale. The survey view compresses distances along the line of sight.',
    children: [
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' },
      { key: 'M31', label: 'Andromeda (M31)', kind: 'planet' },
      { key: 'M33', label: 'Triangulum (M33)', kind: 'planet' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' }
    ]
  },
  CL_VIRGO: {
    name: 'Virgo Cluster',
    badge: 'X-ray cluster · Virgo A',
    giantId: 'm87',
    stats: [{ k: 'Distance', v: '~54 Mly' }, { k: 'Redshift', v: '0.0036' }, { k: 'M500 (Suns)', v: '~121 trillion' }],
    tagline: 'More than a thousand galaxies gather in Virgo.',
    summary: 'The marker follows the X-ray glow of hot gas near the giant galaxy M87. A black hole at the centre of M87 casts a shadow visible to radio telescopes.',
    highlight: 'Hubble observations give the distance. The map uses the slightly different estimate from the cluster\'s redshift.',
    children: [
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' },
      { key: 'CL_FORNAX', label: 'Fornax Cluster', kind: 'mission' },
      { key: 'CL_CENTAURUS', label: 'Centaurus', kind: 'mission' },
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' }
    ]
  },
  CL_FORNAX: {
    name: 'Fornax Cluster',
    badge: 'X-ray cluster · Southern sky',
    stats: [{ k: 'Distance', v: '~65 Mly' }, { k: 'Redshift', v: '0.0051' }, { k: 'M500 (Suns)', v: '~19 trillion' }],
    tagline: 'A compact cluster surrounds the giant galaxy NGC 1399.',
    summary: 'A faint halo of stars extends far beyond the bright centre. Some of these stars may travel through the cluster between galaxies.',
    highlight: 'The distance from Hubble is about 65 million light-years. The redshift used for the marker gives about 74 million.',
    children: [
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' },
      { key: 'CL_HOROLOGIUM', label: 'Horologium', kind: 'mission' }
    ]
  },
  CL_CENTAURUS: {
    name: 'Centaurus Cluster',
    badge: 'Abell 3526 · Hydra-Centaurus',
    stats: [{ k: 'Distance', v: '~165 Mly' }, { k: 'Redshift', v: '0.0114' }, { k: 'M500 (Suns)', v: '~162 trillion' }],
    tagline: 'A galaxy near the centre has blown cavities in the hot gas.',
    summary: 'Astronomers see ripples and gaps in X-ray images near NGC 4696. Jets powered by its central black hole may have pushed the gas aside in repeated bursts.',
    highlight: 'The marker follows the X-ray position of Abell 3526. The colours of nearby survey dots cannot identify galaxy shapes reliably.',
    children: [
      { key: 'CL_HYDRA', label: 'Hydra Cluster', kind: 'mission' },
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_NORMA', label: 'Norma Cluster', kind: 'mission' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' }
    ]
  },
  CL_HYDRA: {
    name: 'Hydra Cluster',
    badge: 'Abell 1060 · Hydra-Centaurus',
    stats: [{ k: 'Distance', v: '~182 Mly' }, { k: 'Redshift', v: '0.0126' }, { k: 'M500 (Suns)', v: '~99 trillion' }],
    tagline: 'The outskirts of a giant galaxy merge into a sea of stars.',
    summary: 'Near NGC 3311, the spread in stellar speeds grows rapidly with distance from the centre. The gravity of the wider cluster helps explain those motions.',
    highlight: 'The marker follows the hot gas of Abell 1060, also known as the Hydra Cluster.',
    children: [
      { key: 'CL_CENTAURUS', label: 'Centaurus', kind: 'mission' },
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' }
    ]
  },
  CL_LANIAKEA: {
    name: 'Laniakea Basin',
    badge: 'Supercluster · Galaxy motions',
    stats: [{ k: 'Marker', v: '~210 Mly' }, { k: 'Model span', v: '~520 Mly' }, { k: 'Flow model', v: '2014' }],
    tagline: 'The motion of nearby galaxies reveals a large region of shared flow.',
    summary: 'Laniakea includes the Milky Way in a model published in 2014. Its boundary depends on how astronomers reconstruct galaxy motions from measurements of distance and speed.',
    highlight: 'The marker represents an early estimate of the Great Attractor, a concentration of matter within this region.',
    children: [
      { key: 'CL_NORMA', label: 'Norma Cluster', kind: 'mission' },
      { key: 'CL_CENTAURUS', label: 'Centaurus', kind: 'mission' },
      { key: 'CL_SHAPLEY', label: 'Shapley', kind: 'mission' },
      { key: 'CL_PERSEUS', label: 'Perseus-Pisces', kind: 'mission' }
    ]
  },
  CL_NORMA: {
    name: 'Norma Cluster',
    badge: 'Abell 3627 · Great Attractor region',
    stats: [{ k: 'Distance', v: '~227 Mly' }, { k: 'Redshift', v: '0.0157' }, { k: 'M500 (Suns)', v: '~214 trillion' }],
    tagline: 'Dust in the Milky Way partly hides this cluster.',
    summary: 'A galaxy called ESO 137-001 is moving through hot gas in the cluster. Pressure strips gas from the galaxy and leaves a long tail behind it.',
    highlight: 'Gaps in galaxy surveys near the plane of the Milky Way can reflect dust and incomplete coverage.',
    children: [
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_CENTAURUS', label: 'Centaurus', kind: 'mission' },
      { key: 'CL_SHAPLEY', label: 'Shapley', kind: 'mission' }
    ]
  },
  CL_PERSEUS: {
    name: 'Perseus-Pisces Supercluster',
    badge: 'Supercluster · Abell 426',
    stats: [{ k: 'Marker', v: '~259 Mly' }, { k: 'Redshift', v: '0.0179' }, { k: 'M500 (Suns)', v: '~615 trillion' }],
    tagline: 'A long ridge of galaxies stretches from Perseus towards Pisces.',
    summary: 'The marker sits on the Perseus Cluster, also called Abell 426. Hot gas between its galaxies makes the cluster especially bright in X-rays.',
    highlight: 'The numbers describe Abell 426. Other parts of the ridge lie at different distances.',
    children: [
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' },
      { key: 'CL_MACS0717', label: 'MACS J0717', kind: 'mission' }
    ]
  },
  CL_LEO: {
    name: 'Leo Cluster',
    badge: 'Abell 1367 · Coma supercluster',
    stats: [{ k: 'Distance', v: '~309 Mly' }, { k: 'Redshift', v: '0.0214' }, { k: 'M500 (Suns)', v: '~214 trillion' }],
    tagline: 'The Leo Cluster lies along a filament that leads towards Coma.',
    summary: 'This cluster, Abell 1367, contains galaxies rich in hydrogen. Radio telescopes can trace gas that extends beyond the visible starlight.',
    highlight: 'Choose Coma to follow the same part of the cosmic web farther across the sky.',
    children: [
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' },
      { key: 'CL_SLOAN', label: 'Sloan Great Wall', kind: 'mission' }
    ]
  },
  CL_COMA: {
    name: 'Coma Cluster',
    badge: 'Abell 1656 · Northern sky',
    stats: [{ k: 'Distance', v: '~333 Mly' }, { k: 'Redshift', v: '0.0231' }, { k: 'M500 (Suns)', v: '~428 trillion' }],
    tagline: 'The speeds of Coma\'s galaxies revealed a puzzle about gravity.',
    summary: 'In 1933 Fritz Zwicky found that the visible galaxies seemed to contain too little mass to keep the cluster together. This became an early clue to dark matter.',
    highlight: 'Coma lies close to the north Galactic pole. Relatively little dust in the Milky Way blocks the view.',
    children: [
      { key: 'CL_LEO', label: 'Leo Cluster', kind: 'mission' },
      { key: 'CL_HERCULES', label: 'Hercules', kind: 'mission' },
      { key: 'CL_SLOAN', label: 'Sloan Great Wall', kind: 'mission' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' }
    ]
  },
  CL_HERCULES: {
    name: 'Hercules Supercluster',
    badge: 'Supercluster · Abell 2151a',
    stats: [{ k: 'Marker', v: '~532 Mly' }, { k: 'Redshift', v: '0.0370' }, { k: 'M500 (Suns)', v: '~132 trillion' }],
    tagline: 'The Hercules Supercluster contains several smaller clusters.',
    summary: 'Abell 2147, Abell 2151 and Abell 2152 are among its members. Positions and velocities reveal smaller groups even within Abell 2151.',
    highlight: 'The marker and the measurements refer to Abell 2151a, a component of the larger complex.',
    children: [
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' },
      { key: 'CL_CORONA_BOR', label: 'Corona Borealis', kind: 'mission' },
      { key: 'CL_BOOTES_VOID', label: 'Bootes Void', kind: 'mission' }
    ]
  },
  CL_SHAPLEY: {
    name: 'Shapley Supercluster',
    badge: 'Supercluster · Abell 3558',
    stats: [{ k: 'Marker', v: '~688 Mly' }, { k: 'Redshift', v: '0.0480' }, { k: 'M500 (Suns)', v: '~397 trillion' }],
    tagline: 'Several rich clusters form a chain in the heart of Shapley.',
    summary: 'Abell 3558 lies between Abell 3556 and Abell 3562. Redshift surveys help distinguish their galaxies from others that happen to lie in the same direction.',
    highlight: 'The distance and mass refer to Abell 3558. The wider supercluster includes many other concentrations of matter.',
    children: [
      { key: 'CL_NORMA', label: 'Norma Cluster', kind: 'mission' },
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_SLOAN', label: 'Sloan Great Wall', kind: 'mission' },
      { key: 'CL_HOROLOGIUM', label: 'Horologium', kind: 'mission' }
    ]
  },
  CL_BOOTES_VOID: {
    name: 'Bootes Void',
    badge: 'Cosmic void · Historical centre',
    stats: [{ k: 'Centre', v: '~740 Mly' }, { k: 'Model width', v: '~300 Mly' }, { k: 'Survey', v: '1987' }],
    tagline: 'Galaxies are unusually sparse in this region of the sky.',
    summary: 'Astronomers found the gap by measuring the distances of galaxies in several directions. Later searches found galaxies inside the region as well.',
    highlight: 'The marker is the centre of a sphere fitted to the survey in 1987. The actual boundary is uneven.',
    children: [
      { key: 'CL_CORONA_BOR', label: 'Corona Borealis', kind: 'mission' },
      { key: 'CL_HERCULES', label: 'Hercules', kind: 'mission' },
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' }
    ]
  },
  CL_HOROLOGIUM: {
    name: 'Horologium-Reticulum',
    badge: 'Supercluster · Abell 3266',
    stats: [{ k: 'Marker', v: '~842 Mly' }, { k: 'Redshift', v: '0.0589' }, { k: 'M500 (Suns)', v: '~456 trillion' }],
    tagline: 'This southern supercluster contains a cluster caught in a merger.',
    summary: 'The marker sits at Abell 3266. Groups of galaxies within it move at different speeds, offering clues to how the cluster is coming together.',
    highlight: 'The quoted distance and mass apply to Abell 3266, one part of a much larger structure.',
    children: [
      { key: 'CL_FORNAX', label: 'Fornax Cluster', kind: 'mission' },
      { key: 'CL_SHAPLEY', label: 'Shapley', kind: 'mission' },
      { key: 'CL_BULLET', label: 'Bullet Cluster', kind: 'mission' }
    ]
  },
  CL_SLOAN: {
    name: 'Sloan Great Wall',
    badge: 'Galaxy wall · Abell 1750',
    giantId: 'sloan',
    stats: [{ k: 'To A1750', v: '~1.21 Gly' }, { k: 'Path length', v: '~1.47 Gly' }, { k: 'Redshift', v: '0.0852' }],
    tagline: 'Several strands of galaxies form a broad wall in the Sloan survey.',
    summary: 'A curved path along the wall measures about 1.47 billion light-years on today\'s distance scale. Its length depends on where that path begins and ends.',
    highlight: 'The marker follows Abell 1750, one cluster in the wall. Other parts lie closer to Earth.',
    children: [
      { key: 'CL_SHAPLEY', label: 'Shapley', kind: 'mission' },
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' },
      { key: 'CL_CORONA_BOR', label: 'Corona Borealis', kind: 'mission' },
      { key: 'observable', label: 'Observable Universe', kind: 'planet' }
    ]
  },
  CL_CORONA_BOR: {
    name: 'Corona Borealis',
    badge: 'Supercluster · Abell 2065',
    stats: [{ k: 'Marker', v: '~1.03 Gly' }, { k: 'Redshift', v: '0.0723' }, { k: 'M500 (Suns)', v: '~351 trillion' }],
    tagline: 'Several clusters gather in the Northern Crown.',
    summary: 'The marker follows Abell 2065. Its neighbours include Abell 2061 and Abell 2067. Gravity may be drawing some of these clusters towards one another.',
    highlight: 'The distance and mass refer to Abell 2065. Identifying which clusters will stay together requires a model of their motion.',
    children: [
      { key: 'CL_BOOTES_VOID', label: 'Bootes Void', kind: 'mission' },
      { key: 'CL_HERCULES', label: 'Hercules', kind: 'mission' },
      { key: 'CL_SLOAN', label: 'Sloan Great Wall', kind: 'mission' }
    ]
  },
  CL_NGC6505: {
    name: 'NGC 6505',
    badge: 'Einstein ring · Euclid',
    stats: [{ k: 'Map position', v: '~614 Mly' }, { k: 'Lens redshift', v: '0.04243' }, { k: 'Ring radius', v: '2.50″' }],
    tagline: 'One distant galaxy appears four times around a nearer one.',
    summary: 'From Earth, two galaxies line up almost perfectly. Gravity bends the light of the more distant one into a ring. Look for its four bright patches in Euclid’s photograph.',
    highlight: 'The map uses the 2MRS survey position. The ring is much too small to see at this scale and depends on the viewing direction.',
    children: [
      { key: 'CL_PANDORA', label: "Pandora’s Cluster", kind: 'mission' },
      { key: 'CL_BULLET', label: 'Bullet Cluster', kind: 'mission' }
    ]
  },
  CL_BULLET: {
    name: 'Bullet Cluster',
    badge: 'Colliding clusters · 1E 0657-558',
    stats: [{ k: 'Marker', v: '~3.99 Gly' }, { k: 'Redshift', v: '0.2965' }, { k: 'M500 (Suns)', v: '~1.04 quadrillion' }],
    tagline: 'A collision separated hot gas from most of the cluster\'s mass.',
    summary: 'Gas slowed down as the two clusters passed through each other. The galaxies continued ahead. Gravity bends light most strongly near the galaxies, providing evidence for dark matter.',
    highlight: 'X-rays trace the gas. Distortions in images of more distant galaxies reveal how the mass is distributed.',
    children: [
      { key: 'CL_PANDORA', label: "Pandora's Cluster", kind: 'mission' },
      { key: 'CL_NGC6505', label: 'NGC 6505', kind: 'mission' },
      { key: 'CL_MACS0717', label: 'MACS J0717', kind: 'mission' }
    ]
  },
  CL_PANDORA: {
    name: "Pandora's Cluster",
    badge: 'Gravitational lens · Abell 2744',
    stats: [{ k: 'Marker', v: '~4.11 Gly' }, { k: 'Redshift', v: '0.3066' }, { k: 'M500 (Suns)', v: '~736 trillion' }],
    tagline: 'Gravity turns this cluster into a natural telescope.',
    summary: 'A galaxy behind Abell 2744 can appear brighter, stretched or even repeated in several places. Astronomers use these images to study galaxies too faint to see otherwise.',
    highlight: 'Each apparent copy follows a different path through the cluster\'s gravitational field.',
    children: [
      { key: 'CL_BULLET', label: 'Bullet Cluster', kind: 'mission' },
      { key: 'CL_MACS0717', label: 'MACS J0717', kind: 'mission' },
      { key: 'CL_NGC6505', label: 'NGC 6505', kind: 'mission' }
    ]
  },
  CL_MACS0717: {
    name: 'MACS J0717.5+3745',
    badge: 'Cluster merger · X-ray source',
    stats: [{ k: 'Marker', v: '~6.86 Gly' }, { k: 'Redshift', v: '0.5460' }, { k: 'M500 (Suns)', v: '~1.30 quadrillion' }],
    tagline: 'Four clusters meet where a long filament feeds the growing system.',
    summary: 'X-ray observations reveal hot gas in the collision. The motions of galaxies help astronomers reconstruct how the different parts of the cluster approached one another.',
    highlight: 'The marker follows the combined X-ray source. The filament is not drawn on this map.',
    children: [
      { key: 'CL_BULLET', label: 'Bullet Cluster', kind: 'mission' },
      { key: 'CL_PANDORA', label: "Pandora's Cluster", kind: 'mission' },
      { key: 'CL_PERSEUS', label: 'Perseus-Pisces', kind: 'mission' },
      { key: 'observable', label: 'Observable Universe', kind: 'planet' }
    ]
  }
};
