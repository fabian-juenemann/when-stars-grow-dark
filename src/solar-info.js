// Curated Solar System reference cards for interactive Free Flight orbit-focus.
// Figures from NASA NSSDCA / JPL Planetary Fact Sheets & mission archives (context only,
// not part of the ESA Gaia DR4 dip-candidate catalogue).

export const SOLAR_PLANET_ORDER = [
  'sun', 'mercury', 'venus', 'earth_solar', 'mars', 'ceres',
  'jupiter', 'comet67p', 'saturn', 'uranus', 'neptune', 'pluto'
];

export const SOLAR_INFO = {
  sun: {
    name: 'The Sun',
    badge: 'STAR · G2V YELLOW DWARF',
    stats: [
      { k: 'Radius', v: '696,340 km' },
      { k: 'Surface', v: '5,772 K' },
      { k: 'Mass share', v: '99.86%' }
    ],
    tagline: 'Rendered in true white light, shifting to a solar-filter view up close.',
    summary: 'Our home star holds nearly all the mass of the Solar System. Its steady convection cells and brief dark sunspots provide the baseline we compare against every Gaia DR4 dip candidate.',
    highlight: 'Zoom close to reveal granulation cells and dark umbra-penumbra sunspots beneath the Eddington-darkened limb.',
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
    stats: [
      { k: 'Radius', v: '69,911 km' },
      { k: 'Day', v: '9.9 h' },
      { k: 'Major moons', v: '4 Galilean' }
    ],
    tagline: 'More than twice as massive as every other planet in the Solar System combined.',
    summary: 'Rapid 10-hour rotation stretches Jupiter visibly flat at the poles and drives counter-flowing ammonia cloud belts plus the centuries-old Great Red Spot.',
    highlight: 'Look near the poles for shimmering aurora ovals and around Io\'s orbit for the faint ionized sulfur plasma torus.',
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
    highlight: 'Pluto and Charon are so closely matched in mass that both keep the same face locked toward each other.',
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
    summary: 'Almost free of impact craters, Europa\'s bright surface is crisscrossed by reddish-brown lineae where warm ice wells up and freezes. Its buried ocean rests directly on rocky seafloor, heated by Jupiter\'s tides.',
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
    summary: 'Sharing the Sun-Earth L2 gravitational neighbourhood with ESA\'s Gaia, Webb\'s tennis-court-sized sunshield keeps its infrared instruments cold enough to peer straight through cosmic dust.'
  },
  roman: {
    name: 'Nancy Grace Roman',
    badge: 'SPACE TELESCOPE · NASA',
    parent: 'earth_solar', parentLabel: 'Earth',
    stats: [{ k: 'Mirror', v: '2.4 m' }, { k: 'Station', v: 'Sun-Earth L2' }, { k: 'Field', v: '100x Hubble' }],
    tagline: 'Wide-field infrared observatory slated for Sun-Earth L2 to map dark energy and exoplanets.',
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
    badge: 'ORBITER · NASA · 2016-PRESENT',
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
    stats: [{ k: 'Distance', v: '>165 AU' }, { k: 'Light time', v: '>23 hours' }, { k: 'Launch', v: 'Sep 1977' }],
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
    badge: 'MISSION HOME · 22+ MEMBER STATES',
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
    badge: 'SPACE OBSERVATORY · SUN-EARTH L2',
    stats: [{ k: 'Station', v: '1.5M km · L2' }, { k: 'Sunshield', v: '10 m wide' }, { k: 'DR4 span', v: '66 months' }],
    tagline: 'Europe\'s billion-star surveyor behind every light curve in this documentary.',
    summary: 'Stationed at the Sun-Earth L2 Lagrange point behind Earth, Gaia spun steadily for over a decade with twin silicon-carbide telescopes and a gigapixel camera, measuring positions, motions, and repeated G/BP/RP brightness of roughly two billion objects.',
    highlight: 'Kept shielded from the Sun and Earth\'s glare by a 10-metre deployable sunshield to stay thermally stable near -110 C.',
    children: [
      { key: 'earth', label: 'ESA Europe', kind: 'planet' },
      { key: 'jwst', label: 'JWST (L2)', kind: 'mission' },
      { key: 'roman', label: 'Roman (L2)', kind: 'mission' },
      { key: 'earth_solar', label: 'Earth (Solar)', kind: 'planet' }
    ]
  }
};
