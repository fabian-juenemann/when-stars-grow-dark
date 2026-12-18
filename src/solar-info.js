// Curated Solar System reference cards for interactive Free Flight orbit-focus.
// Figures from NASA NSSDCA / JPL Planetary Fact Sheets & mission archives (context only,
// not part of the ESA Gaia DR4 dip-candidate catalogue).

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
  'CL_SLOAN', 'CL_CORONA_BOR', 'CL_BULLET', 'CL_PANDORA', 'CL_MACS0717'
];
export const COSMIC_CARD_SET = new Set(COSMIC_CARD_ORDER);

export const SOLAR_INFO = {
  sun: {
    name: 'The Sun',
    badge: 'STAR · G2V YELLOW DWARF',
    giantId: 'sun',
    stats: [
      { k: 'Radius', v: '696,340 km' },
      { k: 'Surface', v: '5,772 K' },
      { k: 'Mass share', v: '99.86%' }
    ],
    tagline: 'True 5,772 K broadband white light (#ffede6) - switch filters below for H-alpha or Coronagraph.',
    summary: 'Our home star holds nearly all the mass of the Solar System. From space its photosphere shines bright neutral white with a faint warm tint; steady granulation and dark sunspots provide our baseline against every Gaia DR4 dip candidate.',
    highlight: 'In broadband visible light, prominences and the corona are drowned out by the photosphere. Switch to H-alpha (656.3 nm) for the chromosphere and prominences, or Corona to mask the disc and reveal the white-light corona.',
    children: [
      { key: 'parker', label: 'Parker Probe', kind: 'mission' },
      { key: 'mercury', label: 'Mercury', kind: 'planet' },
      { key: 'earth_solar', label: 'Earth', kind: 'planet' },
      { key: 'case:ALPHA_CEN', label: 'Alpha Centauri →', kind: 'mission' }
    ]
  },
  mercury: {
    name: 'Mercury',
    badge: 'TERRESTRIAL PLANET · 0.39 AU',
    stats: [
      { k: 'Radius', v: '2,440 km' },
      { k: 'Year', v: '88 days' },
      { k: 'Moons', v: '0' }
    ],
    tagline: 'An iron-heavy, cratered world baked by a Sun three times wider in its sky.',
    summary: 'With almost no atmosphere to hold heat, Mercury swings from roughly +430 C at noon to -180 C at night. Permanently shadowed polar craters still shelter pockets of water ice.',
    highlight: 'Locked in a 3:2 spin-orbit resonance: three rotations every two orbits around the Sun.'
  },
  venus: {
    name: 'Venus',
    badge: 'TERRESTRIAL PLANET · 0.72 AU',
    stats: [
      { k: 'Radius', v: '6,052 km' },
      { k: 'Year', v: '225 days' },
      { k: 'Surface', v: '~465 C' }
    ],
    tagline: 'Earth\'s near-twin in size, trapped beneath a runaway carbon-dioxide greenhouse.',
    summary: 'Thick sulfuric-acid clouds race around the planet in about four days while the rock below turns slowly backward. Surface pressure sits near 92 times Earth\'s sea-level air.',
    highlight: 'Bright clouds reflect roughly 76% of incoming sunlight, making Venus the brightest planet in our night sky.'
  },
  earth_solar: {
    name: 'Earth',
    badge: 'TERRESTRIAL PLANET · 1.00 AU',
    stats: [
      { k: 'Radius', v: '6,371 km' },
      { k: 'Year', v: '365.25 d' },
      { k: 'Moons', v: '1' }
    ],
    tagline: 'The only known world with liquid surface oceans, plate tectonics, and life.',
    summary: 'A thin nitrogen-oxygen atmosphere and global magnetic field shield the surface from harsh solar particles, lighting up green-violet auroral ovals around the night-side poles.',
    highlight: 'Spin around to the night hemisphere for city lights, polar aurorae, and nearby spacecraft at Sun-Earth L2.',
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
    badge: 'TERRESTRIAL PLANET · 1.52 AU',
    stats: [
      { k: 'Radius', v: '3,390 km' },
      { k: 'Year', v: '687 days' },
      { k: 'Moons', v: '2' }
    ],
    tagline: 'A cold desert planet carved by ancient rivers, mega-canyons, and giant shield volcanoes.',
    summary: 'Iron-oxide dust gives Mars its rust tint and pale peach haze. Its surface holds Olympus Mons, Valles Marineris, and layered polar caps of water and dry ice.',
    highlight: 'Two tiny, irregular moons, Phobos and Deimos, circle close overhead.',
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
    badge: 'GAS GIANT · 5.20 AU',
    giantId: 'jupiter',
    stats: [
      { k: 'Radius', v: '69,911 km' },
      { k: 'Day', v: '9.9 h' },
      { k: 'Major moons', v: '4 Galilean' }
    ],
    tagline: 'More than twice as massive as every other planet in the Solar System combined.',
    summary: 'Rapid 10-hour rotation stretches Jupiter visibly flat at the poles and drives counter-flowing ammonia cloud belts plus the centuries-old Great Red Spot.',
    highlight: 'Turn to the night side and look near the poles for the faint aurora ovals (in visible light they only show against the dark hemisphere), and around Io\'s orbit for the faint ionized sulfur plasma torus.',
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
    badge: 'GAS GIANT · 9.54 AU',
    stats: [
      { k: 'Radius', v: '58,232 km' },
      { k: 'Day', v: '10.7 h' },
      { k: 'Major moons', v: '7 rounded' }
    ],
    tagline: 'Crowned by razor-thin water-ice rings spanning over 280,000 kilometres.',
    summary: 'Despite its vast span, Saturn\'s average density is lower than liquid water. Its ring system divides cleanly into the C, B, Cassini, A, and braided F regions, sculpted by orbiting moons.',
    highlight: 'Orbit over the north pole for the standing six-sided jet stream, plus the faint outer E ring fed by Enceladus.',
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
    badge: 'ICE GIANT · 19.2 AU',
    stats: [
      { k: 'Radius', v: '25,362 km' },
      { k: 'Axial tilt', v: '97.8 deg' },
      { k: 'Major moons', v: '5 rounded' }
    ],
    tagline: 'An ice giant rolling sideways along its orbit with vertical, whisper-thin rings.',
    summary: 'Methane in the upper hydrogen-helium atmosphere absorbs red sunlight, giving Uranus its calm pale-cyan glow. Its extreme tilt sends each pole into roughly 42 years of continuous light or darkness.',
    highlight: 'All five major moons orbit in the planet\'s steeply tilted equatorial plane. (Voyager 2 maps cover mainly their southern hemispheres.)',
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
    badge: 'ICE GIANT · 30.1 AU',
    stats: [
      { k: 'Radius', v: '24,622 km' },
      { k: 'Year', v: '164.8 yr' },
      { k: 'Winds', v: '>2,000 km/h' }
    ],
    tagline: 'The outermost major planet, swept by the fastest sustained winds in the Solar System.',
    summary: 'Radiating over twice the internal heat it receives from the distant Sun, Neptune powers supersonic methane-ice streaks across its azure haze. It was first predicted by mathematics from Uranus\'s orbital pull.',
    highlight: 'Its largest moon Triton orbits backward and is likely a captured Kuiper Belt world.',
    children: [
      { key: 'triton', label: 'Triton', kind: 'moon' }
    ]
  },
  pluto: {
    name: 'Pluto',
    badge: 'DWARF PLANET · 39.5 AU',
    stats: [
      { k: 'Radius', v: '1,188 km' },
      { k: 'Year', v: '248 yr' },
      { k: 'Largest moon', v: 'Charon' }
    ],
    tagline: 'A geologically active Kuiper Belt world crowned by a vast nitrogen-ice heart.',
    summary: 'New Horizons revealed convecting glaciers in Sputnik Planitia, towering water-ice mountains, and reddish tholin plains, all wrapped in tenuous layered blue nitrogen haze.',
    highlight: 'Pluto and Charon are mutually tidally locked: both keep the same face toward each other, orbiting a shared centre of mass that lies outside Pluto.',
    children: [
      { key: 'charon', label: 'Charon', kind: 'moon' },
      { key: 'voyager', label: 'Voyager 1', kind: 'mission' }
    ]
  },

  // --- Earth's Moon ---
  moon: {
    name: 'The Moon',
    badge: 'NATURAL SATELLITE · EARTH',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [
      { k: 'Radius', v: '1,737 km' },
      { k: 'Orbit', v: '27.3 days' },
      { k: 'Distance', v: '384,400 km' }
    ],
    tagline: 'Unusually large for a rocky planet\'s moon, stabilizing Earth\'s axial tilt.',
    summary: 'Likely forged from debris after a giant Mars-sized impact early in Solar System history. Dark basalt maria record ancient lava floods, while bright highlands preserve four billion years of craters.',
    highlight: 'Rendered with real NASA LRO height-map crater relief and faint blue Earthshine on the night side.'
  },

  // --- Mars moons ---
  phobos: {
    name: 'Phobos',
    badge: 'MOON · MARS (INNER)',
    parent: 'mars', parentLabel: 'Mars',
    stats: [
      { k: 'Mean radius', v: '11.3 km' },
      { k: 'Orbit', v: '7.7 hours' },
      { k: 'Stickney', v: '~9 km wide' }
    ],
    tagline: 'Skims so low it laps Mars\'s rotation, rising in the west and setting in the east.',
    summary: 'The larger and darker of Mars\'s two irregular moons, scarred by the huge Stickney crater and long parallel grooves. Tidal forces slowly pull it inward toward Mars over tens of millions of years.'
  },
  deimos: {
    name: 'Deimos',
    badge: 'MOON · MARS (OUTER)',
    parent: 'mars', parentLabel: 'Mars',
    stats: [
      { k: 'Mean radius', v: '6.2 km' },
      { k: 'Orbit', v: '30.3 hours' },
      { k: 'Distance', v: '23,463 km' }
    ],
    tagline: 'A tiny, dusty outer moon blanketed in fine regolith that softens its craters.',
    summary: 'Roughly half the width of Phobos and much farther from Mars, Deimos looks almost like a bright star from the Martian surface. Its gravity is so weak a fast bicycle leap could escape it.'
  },

  // --- Jupiter's 4 Galilean moons ---
  io: {
    name: 'Io',
    badge: 'VOLCANIC MOON · JUPITER',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [
      { k: 'Radius', v: '1,822 km' },
      { k: 'Orbit', v: '1.77 days' },
      { k: 'Active vents', v: '400+' }
    ],
    tagline: 'The most volcanically active world in the Solar System.',
    summary: 'Caught in an orbital tug-of-war with Jupiter, Europa, and Ganymede, Io\'s rocky crust flexes by up to 100 metres each orbit. Tidal friction melts its interior, painting the globe in yellow-orange sulfur and dark silicate calderas.',
    highlight: 'Animated umbrella plumes sit at real coordinates for Pele (~350 km), Tvashtar (~330 km), and Prometheus (~100 km), plus glowing night-side lava hotspots like Loki Patera.'
  },
  europa: {
    name: 'Europa',
    badge: 'OCEAN MOON · JUPITER',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [
      { k: 'Radius', v: '1,561 km' },
      { k: 'Orbit', v: '3.55 days' },
      { k: 'Ocean depth', v: '~60-150 km' }
    ],
    tagline: 'A fractured water-ice shell hiding a global salty ocean twice Earth\'s volume.',
    summary: 'Almost free of impact craters, Europa\'s bright surface is crisscrossed by reddish-brown lineae where warm ice wells up and freezes. Its buried ocean likely rests directly on rocky seafloor, heated by Jupiter\'s tides.',
    highlight: 'Faint, intermittent south-polar mist jets illustrate the tentative water-vapor plumes reported in Hubble ultraviolet observations (still under investigation by Europa Clipper & JUICE).'
  },
  ganymede: {
    name: 'Ganymede',
    badge: 'GIANT MOON · JUPITER',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [
      { k: 'Radius', v: '2,634 km' },
      { k: 'Orbit', v: '7.15 days' },
      { k: 'Rank', v: '#1 largest' }
    ],
    tagline: 'Larger than Mercury and the only moon known to generate its own magnetic field.',
    summary: 'A patchwork of ancient, dark, cratered plains and younger grooved bands of bright water ice. Beneath its crust lies a deep, likely layered salty ocean squeezed between high-pressure ice sheets.'
  },
  callisto: {
    name: 'Callisto',
    badge: 'ANCIENT MOON · JUPITER',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [
      { k: 'Radius', v: '2,410 km' },
      { k: 'Orbit', v: '16.69 days' },
      { k: 'Valhalla basin', v: '~3,800 km' }
    ],
    tagline: 'The oldest, most heavily cratered surface in the Solar System.',
    summary: 'Orbiting outside Jupiter\'s orbital resonance and strongest radiation belts, Callisto escaped dramatic tidal resurfacing. Every bright white speck marks a crater punch exposing fresh subsurface water ice.'
  },

  // --- Saturn's 7 major rounded moons ---
  mimas: {
    name: 'Mimas',
    badge: 'ICY MOON · SATURN',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Radius', v: '198 km' },
      { k: 'Orbit', v: '0.94 days' },
      { k: 'Herschel crater', v: '~130 km' }
    ],
    tagline: 'Smallest body known to be rounded by its own gravity, dominated by Herschel crater.',
    summary: 'An impact nearly a third as wide as Mimas itself left a bull\'s-eye basin with a 6-kilometre central peak. Orbital wobble clues from Cassini even hint at a young buried ocean beneath the ice.',
    highlight: 'Mimas\'s gravity helps keep Saturn\'s wide Cassini Division swept clear of dense ring particles. (Cassini enhanced-color mosaic PIA18437.)'
  },
  enceladus: {
    name: 'Enceladus',
    badge: 'OCEAN MOON · SATURN',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Radius', v: '252 km' },
      { k: 'Orbit', v: '1.37 days' },
      { k: 'Reflectivity', v: '~99%' }
    ],
    tagline: 'Fresh-snow mirror spraying a confirmed global subsurface ocean straight into space.',
    summary: 'Tidal heating fractures Enceladus\'s south pole into warm blue-tinted "tiger stripe" fissures. Over 100 supersonic geysers blast water ice, salts, silica grains, and organic molecules into orbit.',
    highlight: 'Watch the south-polar cryovolcanic jets streaming outward - those exact icy grains continuously feed Saturn\'s faint outer E ring.'
  },
  tethys: {
    name: 'Tethys',
    badge: 'ICY MOON · SATURN',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Radius', v: '533 km' },
      { k: 'Orbit', v: '1.89 days' },
      { k: 'Ithaca Chasma', v: '~2,000 km' }
    ],
    tagline: 'Nearly pure water ice slashed by a canyon stretching three-quarters around the globe.',
    summary: 'Alongside the 450-kilometre Odysseus impact basin sits Ithaca Chasma, a vast rift valley up to 100 km wide and 3-5 km deep. Its low density points to a tiny rocky core wrapped in solid ice.'
  },
  dione: {
    name: 'Dione',
    badge: 'ICY MOON · SATURN',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Radius', v: '561 km' },
      { k: 'Orbit', v: '2.74 days' },
      { k: 'Ice cliffs', v: 'up to 1 km' }
    ],
    tagline: 'Dark trailing hemisphere woven with gleaming braided tectonic ice fractures.',
    summary: 'Once mistaken for painted frost, Dione\'s wispy streaks turned out to be bright vertical ice cliffs hundreds of metres tall. Its leading side is dusted bright by fine ice grains from Enceladus.'
  },
  rhea: {
    name: 'Rhea',
    badge: 'ICY MOON · SATURN',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Radius', v: '764 km' },
      { k: 'Orbit', v: '4.52 days' },
      { k: 'Rank', v: '#2 at Saturn' }
    ],
    tagline: 'Saturn\'s second-largest moon, a crisp, heavily cratered "dirty snowball" world.',
    summary: 'Composed roughly three-quarters of water ice and one-quarter rock, Rhea shows stark bright ray craters such as Inktomi beside an ultra-tenuous oxygen and carbon-dioxide exosphere.'
  },
  titan: {
    name: 'Titan',
    badge: 'HAZY OCEAN MOON · SATURN',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Radius', v: '2,575 km' },
      { k: 'Orbit', v: '15.95 days' },
      { k: 'Air pressure', v: '1.45 bar N2' }
    ],
    tagline: 'The only moon with a dense atmosphere and liquid rivers, rain, and seas on its surface.',
    summary: 'Larger than Mercury, Titan runs a cryogenic weather cycle at -179 C using liquid methane and ethane over water-ice bedrock. Beneath the golden organic smog and dark equatorial dunes sits a deep water ocean.',
    highlight: 'Note the subtle Cassini ISS infrared surface contrast peeking beneath golden smog and a razor-thin detached blue upper haze rim.'
  },
  iapetus: {
    name: 'Iapetus',
    badge: 'TWO-TONE MOON · SATURN',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [
      { k: 'Radius', v: '735 km' },
      { k: 'Orbit', v: '79.3 days' },
      { k: 'Ridge height', v: 'up to 20 km' }
    ],
    tagline: 'Saturn\'s walnut-shaped yin-yang moon: charcoal dark on one face, bright snow on the other.',
    summary: 'Its leading hemisphere sweeps up dark reddish dust drifting inward from outer moon Phoebe; sunlight warms that dust and drives clean ice to freeze onto the blindingly bright trailing hemisphere.',
    highlight: 'A dramatic equatorial mountain ridge up to 20 km tall wraps more than halfway around its waist.'
  },

  // --- Uranus's 5 major rounded moons ---
  miranda: {
    name: 'Miranda',
    badge: 'ICY MOON · URANUS',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Radius', v: '236 km' },
      { k: 'Orbit', v: '1.41 days' },
      { k: 'Verona Rupes', v: '~20 km cliff' }
    ],
    tagline: 'A Frankenstein patchwork of giant grooved coronae and the Solar System\'s tallest cliff.',
    summary: 'Tidal heating and tectonic upwelling tore Miranda\'s icy crust into bizarre racetrack-like terraces and Verona Rupes, a fault scarp roughly ten times deeper than Earth\'s Grand Canyon.'
  },
  ariel: {
    name: 'Ariel',
    badge: 'ICY MOON · URANUS',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Radius', v: '579 km' },
      { k: 'Orbit', v: '2.52 days' },
      { k: 'Surface', v: 'Brightest (5)' }
    ],
    tagline: 'The brightest and youngest-looking of Uranus\'s five major moons.',
    summary: 'Crisscrossed by vast intersecting canyon valleys (chasmata) with smooth, cryovolcanically flooded floors, Ariel shows strong signs of past internal warmth and resurfacing.'
  },
  umbriel: {
    name: 'Umbriel',
    badge: 'ICY MOON · URANUS',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Radius', v: '585 km' },
      { k: 'Orbit', v: '4.14 days' },
      { k: 'Surface', v: 'Darkest (5)' }
    ],
    tagline: 'An ancient, soot-dark world punctuated by the mysterious glowing ring of Wunda crater.',
    summary: 'Nearly the same size as Ariel yet reflecting far less sunlight, Umbriel\'s battered crust looks largely untouched since early formation - save for a bright band of fresh ice or frost inside Wunda.'
  },
  titania: {
    name: 'Titania',
    badge: 'ICY MOON · URANUS',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Radius', v: '789 km' },
      { k: 'Orbit', v: '8.71 days' },
      { k: 'Rank', v: '#1 at Uranus' }
    ],
    tagline: 'Uranus\'s largest moon, split by the 1,500-kilometre Messina Chasmata fault valley.',
    summary: 'Built from roughly equal parts rock and water ice, Titania likely expanded slightly as its interior froze, cracking open towering global fault scarps alongside ancient basins like Gertrude.'
  },
  oberon: {
    name: 'Oberon',
    badge: 'ICY MOON · URANUS',
    parent: 'uranus', parentLabel: 'Uranus',
    stats: [
      { k: 'Radius', v: '761 km' },
      { k: 'Orbit', v: '13.46 days' },
      { k: 'Peak limb', v: '~11 km tall' }
    ],
    tagline: 'The outermost major moon of Uranus, scarred by dark-floored craters.',
    summary: 'Old, heavily cratered, and faintly reddish, Oberon spends part of its orbit outside Uranus\'s magnetosphere. Some large craters hold mysterious dark, carbonaceous-looking floor deposits.'
  },

  // --- Neptune & Pluto moons ---
  triton: {
    name: 'Triton',
    badge: 'CAPTURED MOON · NEPTUNE',
    parent: 'neptune', parentLabel: 'Neptune',
    stats: [
      { k: 'Radius', v: '1,353 km' },
      { k: 'Orbit', v: '5.88 d (retro)' },
      { k: 'Surface', v: '~-235 C' }
    ],
    tagline: 'A giant Kuiper Belt interloper orbiting Neptune backward, venting nitrogen geysers.',
    summary: 'Triton\'s dimpled "cantaloupe terrain" and pinkish south-polar nitrogen-ice cap are remarkably young. In 1989 Voyager 2 spotted dark cryovolcanic plumes shooting ~8 km high before shearing sideways in thin wind.',
    highlight: 'Look across the southern limb for faint wind-sheared nitrogen geyser streaks.'
  },
  charon: {
    name: 'Charon',
    badge: 'BINARY PARTNER · PLUTO',
    parent: 'pluto', parentLabel: 'Pluto',
    stats: [
      { k: 'Radius', v: '606 km' },
      { k: 'Orbit', v: '6.39 d (locked)' },
      { k: 'Size ratio', v: '51% of Pluto' }
    ],
    tagline: 'Half Pluto\'s diameter, crowned by a rust-red polar cap stolen from Pluto\'s escaping air.',
    summary: 'Charon\'s dark north pole, Mordor Macula, traps methane molecules drifting away from Pluto until sunlight bakes them into reddish tholins. A jagged equatorial canyon belt girdles the entire moon.'
  },

  // --- 9 NASA spacecraft & asteroid landmarks ---
  parker: {
    name: 'Parker Solar Probe',
    badge: 'SPACECRAFT · NASA · 2018-PRESENT',
    parent: 'sun', parentLabel: 'Sun',
    stats: [{ k: 'Shield', v: '11.4 cm carbon' }, { k: 'Perihelion', v: '~6.1M km' }, { k: 'Top speed', v: '~690,000 km/h' }],
    tagline: 'The fastest human-made object ever built, flying directly through the Sun\'s corona.',
    summary: 'Using repeated Venus gravity assists to dive closer to the Sun, Parker studies how the corona heats to millions of degrees and accelerates the solar wind.'
  },
  iss: {
    name: 'International Space Station',
    badge: 'ORBITAL LAB · LEO · 1998-PRESENT',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Altitude', v: '~420 km' }, { k: 'Speed', v: '7.66 km/s' }, { k: 'Span', v: '109 m' }],
    tagline: 'Humanity\'s continuously crewed microgravity laboratory circling Earth 16 times a day.',
    summary: 'Built by five partner agencies, the ISS orbits just above Earth\'s atmosphere for astronomy, Earth observation, materials, and human-spaceflight research.'
  },
  tess: {
    name: 'TESS',
    badge: 'SPACE TELESCOPE · NASA · 2018-PRESENT',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Cameras', v: '4 wide-field' }, { k: 'Orbit', v: '13.7 days' }, { k: 'Focus', v: 'Bright transits' }],
    tagline: 'All-sky transit hunter watching hundreds of thousands of bright nearby stars for dips.',
    summary: 'While Gaia monitors two billion stars sparsely over years, TESS stares continuously at sky sectors for 27 days at a time - a key companion catalogue for cross-checking periodic dip candidates.'
  },
  jwst: {
    name: 'James Webb (JWST)',
    badge: 'SPACE TELESCOPE · NASA/ESA/CSA',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Mirror', v: '6.5 m gold' }, { k: 'Station', v: 'Sun-Earth L2' }, { k: 'Band', v: 'Infrared' }],
    tagline: 'Observing the early cosmos, exoplanet atmospheres, and dusty stars from Sun-Earth L2.',
    summary: 'Orbiting near Sun-Earth L2, where ESA\'s Gaia also worked until its retirement in March 2025, Webb\'s tennis-court-sized sunshield keeps its infrared instruments cold enough to peer straight through cosmic dust.'
  },
  roman: {
    name: 'Nancy Grace Roman',
    badge: 'SPACE TELESCOPE · NASA',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Mirror', v: '2.4 m' }, { k: 'Station', v: 'Sun-Earth L2' }, { k: 'Field', v: '100x Hubble' }],
    tagline: 'Wide-field infrared observatory, launched in August 2026 toward Sun-Earth L2 to map dark energy and exoplanets.',
    summary: 'With Hubble-class sharpness across a field of view roughly 100 times wider, Roman surveys billions of galaxies and monitors the Galactic bulge for microlensing and transit events.'
  },
  bennu: {
    name: '101955 Bennu',
    badge: 'ASTEROID · OSIRIS-REX TARGET',
    parent: 'mars', parentLabel: 'Mars',
    stats: [{ k: 'Diameter', v: '~490 m' }, { k: 'Sample', v: '121.6 g returned' }, { k: 'Type', v: 'B-type rubble pile' }],
    tagline: 'A loosely bound carbon-rich rubble pile preserving pristine early Solar System chemistry.',
    summary: 'In 2020 NASA\'s OSIRIS-REx touched down on Bennu and delivered 121.6 grams of water-bearing clay and organic-rich asteroid dust back to Earth in September 2023.'
  },
  juno: {
    name: 'Juno',
    badge: 'ORBITER · NASA · AT JUPITER SINCE 2016',
    parent: 'jupiter', parentLabel: 'Jupiter',
    stats: [{ k: 'Solar span', v: '20 m' }, { k: 'Orbit', v: 'Polar' }, { k: 'Target', v: 'Jupiter & moons' }],
    tagline: 'Solar-powered polar explorer peering beneath Jupiter\'s cloud tops and skimming Io.',
    summary: 'Juno mapped Jupiter\'s colossal polar cyclones, auroral ovals, and deep gravitational structure, plus close extended-mission flybys past Ganymede, Europa, and volcanic Io.'
  },
  cassini: {
    name: 'Cassini-Huygens',
    badge: 'ORBITER · NASA/ESA/ASI · 1997-2017',
    parent: 'saturn', parentLabel: 'Saturn',
    stats: [{ k: 'At Saturn', v: '13 years' }, { k: 'Orbits', v: '294' }, { k: 'Lander', v: 'Huygens on Titan' }],
    tagline: 'Captured the global moon mosaics, ring dynamics, and Enceladus plumes shown here.',
    summary: 'Over 13 years in Saturn orbit, Cassini imaged Enceladus\'s south-polar geysers, landed ESA\'s Huygens probe on Titan, and ended with a deliberate plunge into Saturn to protect its ocean moons.'
  },
  voyager: {
    name: 'Voyager 1',
    badge: 'INTERSTELLAR PROBE · NASA · 1977',
    parent: 'pluto', parentLabel: 'Pluto',
    stats: [{ k: 'Distance', v: '~173 AU' }, { k: 'Light time', v: '~1 day (Nov 2026)' }, { k: 'Launch', v: 'Sep 1977' }],
    tagline: 'The farthest human-made object from Earth, cruising beyond the heliosphere.',
    summary: 'After flybys of Jupiter and Saturn - and turning back in 1990 for the Pale Blue Dot portrait - Voyager 1 crossed into interstellar space in August 2012.'
  },
  ceres: {
    name: '1 Ceres',
    badge: 'DWARF PLANET · ASTEROID BELT · 2.77 AU',
    stats: [{ k: 'Radius', v: '470 km' }, { k: 'Year', v: '4.60 yr' }, { k: 'Belt mass', v: '~39%' }],
    tagline: 'The largest body in the main asteroid belt, spotted with dazzling bright salt flats.',
    summary: 'Visited by NASA\'s Dawn orbiter (2015-2018), Ceres is a dark, cratered rock-and-ice world holding nearly 40% of the entire asteroid belt\'s mass. Inside Occator Crater, gleaming white faculae mark salty sodium-carbonate brine left behind by past cryovolcanism.',
    highlight: 'NASA Dawn HAMO global imagery (PIA20354). Occator Crater\'s bright white salt deposits (Cerealia Facula) glint on the sunlit northern face.',
    children: [
      { key: 'mars', label: 'Mars', kind: 'planet' },
      { key: 'bennu', label: 'Bennu', kind: 'mission' },
      { key: 'comet67p', label: 'Comet 67P', kind: 'mission' },
      { key: 'jupiter', label: 'Jupiter', kind: 'planet' }
    ]
  },
  comet67p: {
    name: 'Comet 67P',
    badge: 'COMET · JUPITER FAMILY · ROSETTA',
    stats: [{ k: 'Size', v: '~4.3 x 4.1 km' }, { k: 'Orbit', v: '6.44 yr' }, { k: 'Escort', v: 'ESA Rosetta' }],
    tagline: 'Churyumov-Gerasimenko: the double-lobed comet orbited and landed on by ESA.',
    summary: 'From 2014 to 2016 ESA\'s Rosetta spacecraft flew alongside 67P and deployed the Philae lander onto its dark, porous "rubber-duck" nucleus. Sunlight boils off trapped water, CO2, and dust into two distinct tails whenever it swings into the inner Solar System.',
    highlight: 'The straight pale-blue ion tail is pushed strictly away from the Sun by the solar wind; the wider golden dust tail curves slightly behind the comet\'s path. (Tail and nucleus enlarged for visibility.)',
    children: [
      { key: 'rosetta', label: 'ESA Rosetta', kind: 'mission' },
      { key: 'halley', label: 'Comet Halley', kind: 'mission' },
      { key: 'ceres', label: 'Ceres', kind: 'planet' },
      { key: 'jupiter', label: 'Jupiter', kind: 'planet' }
    ]
  },
  rosetta: {
    name: 'ESA Rosetta',
    badge: 'SPACECRAFT · ESA · 2004-2016',
    stats: [{ k: 'Span', v: '32 m wings' }, { k: 'Lander', v: 'Philae (2014)' }, { k: 'At 67P', v: '786 days' }],
    tagline: 'Humanity\'s first mission to orbit a comet and set a lander gently on its nucleus.',
    summary: 'Launched in 2004, ESA\'s Rosetta chased Comet 67P across 6.4 billion kilometres before arriving in August 2014. Its huge 32-metre solar wings powered 11 science instruments as it escorted 67P past perihelion, deployed the Philae lander in November 2014, and ended with a controlled touchdown in September 2016.',
    highlight: 'Official NASA 3D Resources spacecraft model orbiting right alongside Comet 67P (scale enlarged for visibility).',
    children: [
      { key: 'comet67p', label: 'Comet 67P', kind: 'mission' },
      { key: 'halley', label: 'Comet Halley', kind: 'mission' },
      { key: 'gaia', label: 'ESA Gaia', kind: 'mission' },
      { key: 'ceres', label: 'Ceres', kind: 'planet' }
    ]
  },
  halley: {
    name: 'Comet 1P/Halley',
    badge: 'SHORT-PERIOD COMET · RETROGRADE',
    stats: [{ k: 'Orbit', v: '75-79 yr' }, { k: 'Nucleus', v: '~15 x 8 km' }, { k: 'Next pass', v: 'July 2061' }],
    tagline: 'The most famous periodic comet in history, seen from Earth since at least 240 BCE.',
    summary: 'Named after Edmond Halley, who linked repeated sightings in 1531, 1607, and 1682 to a single orbiting body, Halley swings backwards (162.3 deg tilt) from 0.59 AU inside Venus\'s orbit out to 35.1 AU beyond Neptune. In 1986 ESA\'s Giotto probe flew within 596 km, revealing a jet-black, potato-shaped nucleus erupting with bright sunlit gas jets.',
    highlight: 'Passed its farthest point (aphelion) in December 2023 and is now heading slowly back inward. Shown with active sunlit jets and full dual tail as seen near the inner Solar System (enlarged for visibility).',
    children: [
      { key: 'comet67p', label: 'Comet 67P', kind: 'mission' },
      { key: 'rosetta', label: 'ESA Rosetta', kind: 'mission' },
      { key: 'uranus', label: 'Uranus', kind: 'planet' },
      { key: 'neptune', label: 'Neptune', kind: 'planet' }
    ]
  },
  earth: {
    name: 'ESA Europe',
    badge: 'MISSION HOME · 23 MEMBER STATES',
    stats: [{ k: 'Launch', v: 'Dec 2013' }, { k: 'Operations', v: 'ESOC · Darmstadt' }, { k: 'Science', v: 'ESAC · Madrid' }],
    tagline: 'Thousands of engineers, scientists, and data-processing teams across Europe.',
    summary: 'ESA\'s Gaia mission was built and operated across Europe, with spacecraft control at ESOC in Germany, science operations at ESAC in Spain, and the Data Processing and Analysis Consortium (DPAC) spanning hundreds of European institutes.',
    children: [
      { key: 'gaia', label: 'Gaia L2', kind: 'mission' },
      { key: 'earth_solar', label: 'Earth (Solar)', kind: 'planet' },
      { key: 'solar', label: 'Solar Overview', kind: 'planet' }
    ]
  },
  gaia: {
    name: 'ESA Gaia',
    badge: 'SPACE OBSERVATORY · RETIRED MARCH 2025',
    stats: [{ k: 'Station', v: 'L2 until 2025' }, { k: 'Sunshield', v: '10 m wide' }, { k: 'DR4 span', v: '66 months' }],
    tagline: 'Europe\'s billion-star surveyor behind every light curve in this documentary.',
    summary: 'Stationed at the Sun-Earth L2 Lagrange point behind Earth, Gaia spun steadily for over a decade with twin silicon-carbide telescopes and a gigapixel camera, measuring positions, motions, and repeated G/BP/RP brightness of roughly two billion objects.',
    highlight: 'Kept shielded from the Sun and Earth\'s glare by a 10-metre deployable sunshield to stay thermally stable near -110 C.',
    children: [
      { key: 'earth', label: 'ESA Europe', kind: 'planet' },
      { key: 'jwst', label: 'JWST (L2)', kind: 'mission' },
      { key: 'roman', label: 'Roman (L2)', kind: 'mission' },
      { key: 'earth_solar', label: 'Earth (Solar)', kind: 'planet' }
    ]
  },

  // Clickable Cosmic Web, Supercluster & Local Group info cards (context only, NOT in Gaia DR4 dip dataset)
  LMC: {
    name: 'Large Magellanic Cloud',
    badge: 'SATELLITE GALAXY · LOCAL GROUP',
    stats: [{ k: 'Distance', v: '~163 kly' }, { k: 'Stars', v: '~30 billion' }, { k: 'Diameter', v: '~32 kly' }],
    tagline: 'Our brightest neighbouring galaxy, twisted into a single-arm spiral by the Milky Way.',
    summary: 'The Large Magellanic Cloud (LMC) is the Milky Way\'s largest satellite galaxy, visible to the naked eye from the southern hemisphere. Tidal encounters with both the Milky Way and the Small Magellanic Cloud pulled its gas into a warped off-centre bar and fuelled the Tarantula Nebula, the fiercest starburst region in the Local Group.',
    highlight: 'Gaia tracked millions of individual LMC stars across the sky, mapping its internal rotation and showing it is likely on its first high-speed infall past the Milky Way.',
    children: [
      { key: 'SMC', label: 'Small Magellanic Cloud', kind: 'planet' },
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' }
    ]
  },
  SMC: {
    name: 'Small Magellanic Cloud',
    badge: 'DWARF GALAXY · LOCAL GROUP',
    stats: [{ k: 'Distance', v: '~200 kly' }, { k: 'Stars', v: '~3 billion' }, { k: 'Diameter', v: '~19 kly' }],
    tagline: 'A stretched, irregular dwarf galaxy connected to the LMC by a bridge of stars and gas.',
    summary: 'Orbiting closely around the Large Magellanic Cloud, the Small Magellanic Cloud (SMC) has been torn into an elongated wing-and-bar shape by repeated tidal brushes. A faint ribbon of hydrogen and young stars, the Magellanic Bridge, still links the pair across roughly 75,000 light-years.',
    highlight: 'Gaia proper motions reveal stars in the SMC\'s outer eastern Wing actively being stripped away toward the LMC. Its lower metal content makes it a nearby laboratory for studying the early universe.',
    children: [
      { key: 'LMC', label: 'Large Magellanic Cloud', kind: 'planet' },
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' }
    ]
  },
  M31: {
    name: 'Andromeda Galaxy (M31)',
    badge: 'SPIRAL GALAXY · LOCAL GROUP',
    stats: [{ k: 'Distance', v: '~2.54 Mly' }, { k: 'Stars', v: '~1 trillion' }, { k: 'Diameter', v: '~150-220 kly' }],
    tagline: 'The largest spiral galaxy in the Local Group and the farthest object easily seen without a telescope.',
    summary: 'Lying 2.54 million light-years away, Andromeda holds roughly twice as many stars as the Milky Way, encircled by dozens of dwarf companions (including M32 and M110) and hundreds of ancient globular clusters. Its light left before modern humans walked Earth.',
    highlight: 'Approaching the Milky Way at roughly 110 km/s. Combined Hubble and Gaia proper-motion studies point to a slow grazing pass or eventual merger in roughly 4.5 to 5 billion years, with newer simulations putting a direct collision near 50/50.',
    children: [
      { key: 'M33', label: 'Triangulum (M33)', kind: 'planet' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' },
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' }
    ]
  },
  M33: {
    name: 'Triangulum Galaxy (M33)',
    badge: 'SPIRAL GALAXY · LOCAL GROUP',
    stats: [{ k: 'Distance', v: '~2.73 Mly' }, { k: 'Stars', v: '~40 billion' }, { k: 'Diameter', v: '~61 kly' }],
    tagline: 'A crisp, face-on spiral galaxy and the third-largest member of our Local Group.',
    summary: 'Smaller than both the Milky Way and Andromeda, Triangulum lacks a huge central bulge or a bright supermassive black hole at its core, yet forms new stars much faster per unit volume than Andromeda. Its sweeping arms are packed with glowing ionized-hydrogen nurseries such as NGC 604.',
    highlight: 'Gaia measured M33\'s tiny sideways motion across the sky, matching its 3D orbit as a likely first-infall companion of Andromeda rather than a veteran of repeated close collisions.',
    children: [
      { key: 'M31', label: 'Andromeda (M31)', kind: 'planet' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' },
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' }
    ]
  },
  CL_LOCAL_GRP: {
    name: 'Local Group',
    badge: 'GALAXY GROUP · 1:1 INNER SCALE',
    stats: [{ k: 'MW-M31 gap', v: '~2.54 Mly' }, { k: 'Galaxies', v: '80+' }, { k: 'Total mass', v: '~2-3 trillion M☉' }],
    tagline: 'Our gravitationally bound island of galaxies, anchored by the Milky Way and Andromeda.',
    summary: 'Shaped like a loose dumbbell roughly 10 million light-years wide, the Local Group contains more than 80 known galaxies. Almost all of its mass sits in two dark-matter hubs centred on the Milky Way and Andromeda (M31), joined by Triangulum (M33), the Magellanic Clouds, and dozens of faint dwarfs.',
    highlight: 'Inside the Local Group, distances are 1:1 with the Milky Way (M31 sits 50.8 Milky Way radii away). Beyond ~3 Mly, radial distance is logarithmically compressed so Virgo through the CMB remain reachable in one continuous flight.',
    children: [
      { key: 'galaxy', label: 'Milky Way', kind: 'planet' },
      { key: 'M31', label: 'Andromeda (M31)', kind: 'planet' },
      { key: 'M33', label: 'Triangulum (M33)', kind: 'planet' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' }
    ]
  },
  CL_VIRGO: {
    name: 'Virgo Cluster',
    badge: 'MCXC X-RAY CLUSTER · SUPERCLUSTER CORE',
    giantId: 'm87',
    stats: [{ k: 'Distance', v: '~54 Mly' }, { k: 'M500 (MCXC)', v: '1.21e14 M☉' }, { k: 'Galaxies', v: '~1,300-2,000' }],
    tagline: 'The massive heart of our local supercluster, gently braking the Milky Way\'s outward drift.',
    summary: 'Roughly 54 million light-years away toward l = 283.8 deg, b = +74.4 deg, the Virgo Cluster packs over a thousand galaxies into a dense swarm steeped in ten-million-degree X-ray gas. At its core sits giant elliptical M87, whose 6.5-billion-solar-mass black hole was imaged by the Event Horizon Telescope in 2019.',
    highlight: 'Anchored directly to real Cosmicflows-4, 2MRS, and MCXC X-ray measurements (with Virgo infall-cone redshift smear damped). Toggle "Survey Only" to hide the subtle illustrative background web completely.',
    children: [
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' },
      { key: 'CL_FORNAX', label: 'Fornax Cluster', kind: 'mission' },
      { key: 'CL_CENTAURUS', label: 'Centaurus', kind: 'mission' },
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' }
    ]
  },
  CL_FORNAX: {
    name: 'Fornax Cluster',
    badge: 'MCXC X-RAY CLUSTER · SOUTHERN SKY',
    stats: [{ k: 'Distance', v: '~62 Mly' }, { k: 'M500 (MCXC)', v: '1.9e13 M☉' }, { k: 'Bright members', v: '~60+' }],
    tagline: 'The second-richest galaxy cluster within 100 million light-years, shining in the southern sky.',
    summary: 'Only slightly farther than Virgo yet far more compact and quiescent (l = 236.7 deg, b = -53.6 deg), Fornax sits opposite Virgo in the southern constellation Fornax. Its core is anchored by giant elliptical NGC 1399, flanked by barred spiral NGC 1365 and radio galaxy Fornax A (NGC 1316).',
    highlight: 'Positioned at true Galactic coordinates on the compressed logarithmic radial scale (traced by real 2MRS, 6dFGS, CF4, and MCXC data; toggle "Survey Only" for pure catalog points).',
    children: [
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' },
      { key: 'CL_LOCAL_GRP', label: 'Local Group', kind: 'mission' },
      { key: 'CL_HOROLOGIUM', label: 'Horologium', kind: 'mission' }
    ]
  },
  CL_CENTAURUS: {
    name: 'Centaurus Cluster',
    badge: 'MCXC ABELL 3526 · HYDRA-CENTAURUS',
    stats: [{ k: 'Distance', v: '~165 Mly' }, { k: 'Redshift', v: 'z = 0.0114' }, { k: 'M500 (MCXC)', v: '1.62e14 M☉' }],
    tagline: 'A rich southern cluster bridging our Milky Way toward the heart of the Great Attractor.',
    summary: 'Located at l = 302.4 deg, b = +21.6 deg, Abell 3526 contains two colliding galaxy subgroups separated by ~1,500 km/s in radial velocity, dominated by massive elliptical NGC 4696. Together with Hydra, it anchors the Hydra-Centaurus wall inside Laniakea.',
    highlight: 'Traced by real all-sky 2MRS, 6dFGS, and MCXC X-ray catalog positions. Golden dots in 2MRS mark real measured elliptical/S0 galaxies; ice-blue dots mark spirals.',
    children: [
      { key: 'CL_HYDRA', label: 'Hydra Cluster', kind: 'mission' },
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_NORMA', label: 'Norma Cluster', kind: 'mission' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' }
    ]
  },
  CL_HYDRA: {
    name: 'Hydra Cluster',
    badge: 'MCXC ABELL 1060 · HYDRA-CENTAURUS',
    stats: [{ k: 'Distance', v: '~182 Mly' }, { k: 'Redshift', v: 'z = 0.0126' }, { k: 'M500 (MCXC)', v: '9.9e13 M☉' }],
    tagline: 'A remarkably round, spiral-rich cluster sharing the Hydra-Centaurus supercluster with Abell 3526.',
    summary: 'Standing at l = 269.6 deg, b = +26.5 deg, Abell 1060 spans about 10 million light-years and hosts over 150 bright galaxies around its giant ellipticals NGC 3309 and NGC 3311, plus the strikingly flat edge-on barred spiral NGC 3312.',
    highlight: 'Its smooth, relaxed X-ray halo contrasts with merging neighbours like Centaurus and Norma. Toggle "Survey Only" to isolate the pure 2MRS/6dFGS/MCXC points on the compressed outer scale.',
    children: [
      { key: 'CL_CENTAURUS', label: 'Centaurus', kind: 'mission' },
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' }
    ]
  },
  CL_LANIAKEA: {
    name: 'Laniakea Basin',
    badge: 'SUPERCLUSTER WATERSHED · HOME BASIN',
    stats: [{ k: 'Core dist.', v: '~220 Mly' }, { k: 'Span', v: '~520 Mly' }, { k: 'Galaxies', v: '~100,000' }],
    tagline: 'Hawaiian for "immense heaven": the gravitational watershed that includes our Milky Way.',
    summary: 'Defined in 2014 from galaxy-velocity flows (Cosmicflows), Laniakea spans roughly 520 million light-years and gathers around 100,000 galaxies - including the Milky Way, Virgo, Hydra, and Centaurus - all streaming along cosmic rivers toward the Great Attractor near the Norma Cluster.',
    highlight: 'Laniakea is a velocity watershed rather than a single bound cluster; dark energy will slowly stretch its outskirts apart. Its sparse center sits near the Milky Way\'s dusty Zone of Avoidance.',
    children: [
      { key: 'CL_NORMA', label: 'Norma Cluster', kind: 'mission' },
      { key: 'CL_CENTAURUS', label: 'Centaurus', kind: 'mission' },
      { key: 'CL_SHAPLEY', label: 'Shapley', kind: 'mission' },
      { key: 'CL_PERSEUS', label: 'Perseus-Pisces', kind: 'mission' }
    ]
  },
  CL_NORMA: {
    name: 'Norma Cluster',
    badge: 'MCXC ABELL 3627 · GREAT ATTRACTOR CORE',
    stats: [{ k: 'Distance', v: '~227 Mly' }, { k: 'Redshift', v: 'z = 0.0157' }, { k: 'M500 (MCXC)', v: '2.14e14 M☉' }],
    tagline: 'The massive, dust-shrouded galaxy cluster sitting right at the heart of the Great Attractor.',
    summary: 'Hiding just 7.1 degrees below the Milky Way\'s dense galactic plane (l = 325.3 deg, b = -7.1 deg), Abell 3627 was long obscured by interstellar dust in the Zone of Avoidance. Deep infrared and X-ray surveys revealed a rich cluster comparable in mass to a huge chunk of Coma, stripping dramatic gas tails from infalling spirals like ESO 137-001.',
    highlight: 'Notice how few optical/infrared survey galaxies appear right behind it - that gap is real dust extinction from our own Milky Way disc.',
    children: [
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_CENTAURUS', label: 'Centaurus', kind: 'mission' },
      { key: 'CL_SHAPLEY', label: 'Shapley', kind: 'mission' }
    ]
  },
  CL_PERSEUS: {
    name: 'Perseus-Pisces Supercluster',
    badge: 'MCXC ABELL 426 · SUPERCLUSTER WALL',
    stats: [{ k: 'Distance', v: '~259 Mly' }, { k: 'Redshift', v: 'z = 0.0179' }, { k: 'M500 (A426)', v: '6.15e14 M☉' }],
    tagline: 'A sweeping 300-million-light-year chain of dense galaxy clusters anchored by Abell 426.',
    summary: 'Standing on the opposite side of the Milky Way from Laniakea (anchored here at the Perseus Cluster, l = 150.6 deg, b = -13.3 deg), Perseus-Pisces is one of the largest continuous walls in the nearby universe. Abell 426 is the brightest galaxy cluster in the X-ray sky, powered by hot gas and giant radio galaxy NGC 1275.',
    highlight: 'All-sky 2MRS galaxies clearly trace the entire Perseus-Pisces ridge curving away from Abell 426. Toggle "Survey Only" to view the pure measured wall.',
    children: [
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' },
      { key: 'CL_MACS0717', label: 'MACS J0717', kind: 'mission' }
    ]
  },
  CL_LEO: {
    name: 'Leo Cluster',
    badge: 'MCXC ABELL 1367 · COMA SUPERCLUSTER',
    stats: [{ k: 'Distance', v: '~309 Mly' }, { k: 'Redshift', v: 'z = 0.0214' }, { k: 'M500 (MCXC)', v: '2.14e14 M☉' }],
    tagline: 'A young, actively merging galaxy cluster forming the western twin of the Coma Cluster.',
    summary: 'At l = 235.1 deg, b = +73.0 deg, Abell 1367 contains a far higher fraction of blue spiral galaxies than its neighbour Coma, connected by a long bridge of galaxies across the Coma Supercluster and the CfA2 Great Wall (mapped in 1989).',
    highlight: 'Anchored to real MCXC X-ray coordinates and traced by 2MRS + SDSS DR18 spectroscopic galaxies. Fly between Leo and Coma to see the CfA2 Great Wall filament linking them.',
    children: [
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' },
      { key: 'CL_SLOAN', label: 'Sloan Great Wall', kind: 'mission' }
    ]
  },
  CL_COMA: {
    name: 'Coma Cluster',
    badge: 'MCXC ABELL 1656 · CfA2 GREAT WALL',
    stats: [{ k: 'Distance', v: '~333 Mly' }, { k: 'Redshift', v: 'z = 0.0231' }, { k: 'M500 (MCXC)', v: '4.28e14 M☉' }],
    tagline: 'The ultra-dense cluster near the North Galactic Pole where Fritz Zwicky inferred dark matter in 1933.',
    summary: 'Sitting almost directly above the North Galactic Pole (l = 57.2 deg, b = +88.0 deg), Abell 1656 packs well over a thousand galaxies - dominated by golden ellipticals and lenticulars around NGC 4874 and NGC 4889. In 1933, Zwicky found its galaxies moving far too fast for visible stars alone to hold them bound, coining the term "dunkle Materie" (dark matter).',
    highlight: 'One of the sharpest real peaks in the entire 2MRS + SDSS DR18 dataset - toggle "Survey Only" to see its dense measured swarm and the CfA2 Great Wall.',
    children: [
      { key: 'CL_LEO', label: 'Leo Cluster', kind: 'mission' },
      { key: 'CL_HERCULES', label: 'Hercules', kind: 'mission' },
      { key: 'CL_SLOAN', label: 'Sloan Great Wall', kind: 'mission' },
      { key: 'CL_VIRGO', label: 'Virgo Cluster', kind: 'mission' }
    ]
  },
  CL_HERCULES: {
    name: 'Hercules Supercluster',
    badge: 'MCXC ABELL 2151 · SPIRAL-RICH COMPLEX',
    stats: [{ k: 'Distance', v: '~532 Mly' }, { k: 'Redshift', v: 'z = 0.0370' }, { k: 'M500 (A2151a)', v: '1.32e14 M☉' }],
    tagline: 'A lively supercluster forming part of the CfA2 Great Wall, bursting with interacting spiral galaxies.',
    summary: 'Anchored by Abell 2151 (l = 31.5 deg, b = +44.7 deg) alongside Abell 2147 and Abell 2152, Hercules spans over 300 million light-years. Unlike Coma\'s older elliptical core, Abell 2151 is full of gas-rich spirals in the middle of ongoing mergers.',
    highlight: 'Anchored to exact MCXC X-ray coordinates and traced by real 2MRS + SDSS DR18 galaxies on the compressed logarithmic cosmic-web scale.',
    children: [
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' },
      { key: 'CL_CORONA_BOR', label: 'Corona Borealis', kind: 'mission' },
      { key: 'CL_BOOTES_VOID', label: 'Bootes Void', kind: 'mission' }
    ]
  },
  CL_SHAPLEY: {
    name: 'Shapley Supercluster',
    badge: 'MCXC ABELL 3558 · LOCAL MASS GIANT',
    stats: [{ k: 'Distance', v: '~688 Mly' }, { k: 'Redshift', v: 'z = 0.0480' }, { k: 'M500 (A3558)', v: '3.97e14 M☉' }],
    tagline: 'The heaviest known concentration of galaxies within a billion light-years of Earth.',
    summary: 'First noted by Harlow Shapley in 1930 in Centaurus, this supercluster stacks dozens of rich X-ray clusters behind the Great Attractor - anchored by Abell 3558 (l = 312.0 deg, b = +30.7 deg), Abell 3562, and Abell 3571 - totaling over ten quadrillion suns.',
    highlight: 'Real 6dFGS southern galaxies, 2MRS, and multiple glowing MCXC X-ray clusters light up its entire three-dimensional spine here.',
    children: [
      { key: 'CL_NORMA', label: 'Norma Cluster', kind: 'mission' },
      { key: 'CL_LANIAKEA', label: 'Laniakea', kind: 'mission' },
      { key: 'CL_SLOAN', label: 'Sloan Great Wall', kind: 'mission' },
      { key: 'CL_HOROLOGIUM', label: 'Horologium', kind: 'mission' }
    ]
  },
  CL_BOOTES_VOID: {
    name: 'Bootes Void',
    badge: 'COSMIC SUPER-VOID · ~330 MLY CAVITY',
    stats: [{ k: 'Distance', v: '~700 Mly' }, { k: 'Diameter', v: '~330 Mly' }, { k: 'Known galaxies', v: '~60' }],
    tagline: 'Nicknamed the "Great Nothing": a vast, eerily underdense bubble in the cosmic web.',
    summary: 'Identified in 1981 (l = 60 deg, b = +46 deg), the Bootes Void spans roughly 330 million light-years - nearly 0.35% of the observable universe\'s diameter - yet holds only about 60 known galaxies instead of the ~2,000 expected in an average slice of space that size.',
    highlight: 'Shown here as a faint hollow wireframe sphere (not a bright cluster). Toggle "Survey Only" to compare its quiet interior with surrounding 2MRS and SDSS DR18 walls.',
    children: [
      { key: 'CL_CORONA_BOR', label: 'Corona Borealis', kind: 'mission' },
      { key: 'CL_HERCULES', label: 'Hercules', kind: 'mission' },
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' }
    ]
  },
  CL_HOROLOGIUM: {
    name: 'Horologium-Reticulum',
    badge: 'MCXC ABELL 3266 · SOUTHERN GIANT',
    stats: [{ k: 'Distance', v: '~842 Mly' }, { k: 'Redshift', v: 'z = 0.0589' }, { k: 'M500 (A3266)', v: '4.56e14 M☉' }],
    tagline: 'A colossal southern supercluster rivaling Shapley, packed with massive colliding X-ray clusters.',
    summary: 'Anchored here at Abell 3266 (l = 272.1 deg, b = -40.1 deg) beside Abell 3158 and Abell 3112, Horologium-Reticulum stretches roughly 550 million light-years across the deep southern sky and holds around 5,000 galaxy groups and roughly 30,000 giant galaxies.',
    highlight: 'Previously invisible in SDSS-only northern maps; now directly traced by our uniform 6dFGS southern survey and MCXC X-ray cluster catalog.',
    children: [
      { key: 'CL_FORNAX', label: 'Fornax Cluster', kind: 'mission' },
      { key: 'CL_SHAPLEY', label: 'Shapley', kind: 'mission' },
      { key: 'CL_BULLET', label: 'Bullet Cluster', kind: 'mission' }
    ]
  },
  CL_SLOAN: {
    name: 'Sloan Great Wall',
    badge: 'GALAXY FILAMENT · ~1.38 GLY WALL',
    giantId: 'sloan',
    stats: [{ k: 'Distance', v: '~1.0 Gly' }, { k: 'Length', v: '~1.38 Gly' }, { k: 'Mapped', v: 'SDSS · 2003' }],
    tagline: 'A colossal ribbon of galaxies stretching more than a billion light-years across space.',
    summary: 'Mapped in 2003 from the Sloan Digital Sky Survey (centred here on its real SDSS density peak near l = 320 deg, b = +60 deg), the Sloan Great Wall arcs across roughly 1.38 billion light-years - nearly three times longer than the earlier CfA2 Great Wall, led by supercluster SCl 126.',
    highlight: 'Toggle "Survey Only" to see the dense real SDSS DR18 & 2MRS measurements tracing the filamentary wall with the illustrative background hidden.',
    children: [
      { key: 'CL_SHAPLEY', label: 'Shapley', kind: 'mission' },
      { key: 'CL_COMA', label: 'Coma Cluster', kind: 'mission' },
      { key: 'CL_CORONA_BOR', label: 'Corona Borealis', kind: 'mission' },
      { key: 'observable', label: 'Observable Universe', kind: 'planet' }
    ]
  },
  CL_CORONA_BOR: {
    name: 'Corona Borealis',
    badge: 'MCXC ABELL 2065 · NORTHERN SUPERCLUSTER',
    stats: [{ k: 'Distance', v: '~1.03 Gly' }, { k: 'Redshift', v: 'z = 0.0723' }, { k: 'M500 (A2065)', v: '3.51e14 M☉' }],
    tagline: 'The textbook dense northern supercluster - tight enough that its core may actually be collapsing.',
    summary: 'Centred on Abell 2065 (l = 42.8 deg, b = +56.6 deg) alongside Abell 2061, 2067, 2079, and 2089, Corona Borealis packs seven rich Abell clusters into a relatively compact region roughly 330 million light-years wide - right beside the far rim of the Bootes Void.',
    highlight: 'One of the classic dense knots in SDSS DR18 and MCXC X-ray data. Radial distances here use the Planck 2018 compressed logarithmic scale.',
    children: [
      { key: 'CL_BOOTES_VOID', label: 'Bootes Void', kind: 'mission' },
      { key: 'CL_HERCULES', label: 'Hercules', kind: 'mission' },
      { key: 'CL_SLOAN', label: 'Sloan Great Wall', kind: 'mission' }
    ]
  },
  CL_BULLET: {
    name: 'Bullet Cluster',
    badge: 'MCXC 1E 0657-558 · DARK MATTER MERGER',
    stats: [{ k: 'Comoving dist.', v: '~3.99 Gly' }, { k: 'Redshift', v: 'z = 0.2965' }, { k: 'M500 (MCXC)', v: '1.04e15 M☉' }],
    tagline: 'Two galaxy clusters caught smashing through each other at ~4,500 km/s - direct evidence for dark matter.',
    summary: 'At l = 266.0 deg, b = -21.2 deg (lookback time ~3.45 billion years), a smaller "bullet" cluster tore straight through a massive partner. Chandra X-ray images show their hot normal gas slammed together and lagged behind, while gravitational lensing shows most of the mass sailed straight through unimpeded alongside the galaxies.',
    highlight: 'Anchored directly to its MCXC X-ray catalog position (one of the hottest, most massive merging clusters known, >1e15 solar masses).',
    children: [
      { key: 'CL_PANDORA', label: "Pandora's Cluster", kind: 'mission' },
      { key: 'CL_HOROLOGIUM', label: 'Horologium', kind: 'mission' },
      { key: 'CL_MACS0717', label: 'MACS J0717', kind: 'mission' }
    ]
  },
  CL_PANDORA: {
    name: "Pandora's Cluster",
    badge: 'MCXC ABELL 2744 · JWST MEGA-LENS',
    stats: [{ k: 'Comoving dist.', v: '~4.11 Gly' }, { k: 'Redshift', v: 'z = 0.3066' }, { k: 'M500 (MCXC)', v: '7.36e14 M☉' }],
    tagline: 'A chaotic pile-up of at least four galaxy clusters acting as a giant natural telescope for JWST.',
    summary: 'Located near the South Galactic Pole (l = 8.9 deg, b = -81.2 deg), Abell 2744\'s combined gravity bends and magnifies light from background galaxies over 13 billion light-years away - including some of the earliest galaxies ever imaged by the James Webb Space Telescope (UNCOVER survey).',
    highlight: 'Anchored to its exact MCXC X-ray coordinates on the Planck 2018 compressed logarithmic scale (ambient deep-space web around it is illustrative; nearby dots are SDSS quasars and MCXC clusters).',
    children: [
      { key: 'CL_BULLET', label: 'Bullet Cluster', kind: 'mission' },
      { key: 'CL_MACS0717', label: 'MACS J0717', kind: 'mission' },
      { key: 'observable', label: 'Observable Universe', kind: 'planet' }
    ]
  },
  CL_MACS0717: {
    name: 'MACS J0717.5+3745',
    badge: 'MCXC · QUADRUPLE CLUSTER MERGER',
    stats: [{ k: 'Comoving dist.', v: '~6.86 Gly' }, { k: 'Redshift', v: 'z = 0.546' }, { k: 'M500 (MCXC)', v: '1.30e15 M☉' }],
    tagline: 'A titanic four-way collision of galaxy clusters - one of the most massive lenses ever mapped.',
    summary: 'Sitting at l = 180.2 deg, b = +21.0 deg (lookback time ~5.5 billion years), four distinct galaxy clusters are crashing into the same node fed by a 13-million-light-year-long cosmic filament. Its mass exceeds a quadrillion suns and bends background light into sweeping Einstein arcs.',
    highlight: 'Anchored directly to its MCXC X-ray catalog position. At z = 0.546, the surrounding deep background web is illustrative while the outer red/magenta dots mark real SDSS DR18 quasars.',
    children: [
      { key: 'CL_BULLET', label: 'Bullet Cluster', kind: 'mission' },
      { key: 'CL_PANDORA', label: "Pandora's Cluster", kind: 'mission' },
      { key: 'CL_PERSEUS', label: 'Perseus-Pisces', kind: 'mission' },
      { key: 'observable', label: 'Observable Universe', kind: 'planet' }
    ]
  }
};
