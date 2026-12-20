# Exploring the Solar System

Open Saturn in Explore and cross the ring plane. The B ring looks bright from the sunlit side and dark from the opposite side. The narrow dark band just outside it is the Cassini Division. The broader dark wedge marks the shadow Saturn casts across its rings. [Cassini saw the dense B ring turn dark in transmitted light](https://www.jpl.nasa.gov/news/saturns-rings-less-than-meets-the-eye/).

These views combine mission mosaics with simulated lighting. The flight compresses sizes and distances, sets the initial longitudes for the camera and speeds up the motion of the moons. The positions are illustrative and have no fixed observation date. Exposure, colour and atmospheric scattering are estimates for the display. The [asset credits](THIRD_PARTY_LICENSES.md) identify the bundled maps and their licences. The links below provide visual comparisons.

## Reading the colours

| World | What to look for |
| --- | --- |
| Mercury | Grey cratered terrain with a faint warm cast. Compare the natural and enhanced panels in the [MESSENGER view](https://science.nasa.gov/photojournal/mercury-in-true-and-enhanced-color/). |
| Venus | Soft ivory clouds largely hide the surface. [Venus Express](https://www.esa.int/Science_Exploration/Space_Science/Venus_Express/The_light_and_dark_of_Venus) explains why the markings are much stronger in ultraviolet. [Mariner 10](https://science.nasa.gov/photojournal/venus-from-mariner-10/) used several filters to bring out structure. |
| Earth | Oceans darken away from the Sun's reflection. A narrow blue limb and a glint restricted to water carry through the cut to Europe. Compare [Galileo over the Pacific](https://science.nasa.gov/photojournal/earth-pacific-ocean/) and the [Blue Marble base map](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/). |
| Mars | Dark plains and pale polar ice stand out against subdued ochre dust, as in [Hubble's visible view](https://science.nasa.gov/asset/hubble/true-color-image-of-mars/). |
| Jupiter | The [Hubble OPAL map from 27 June 2019](https://esahubble.org/images/heic1914b/) places the Great Red Spot south of the equator. Compare its rusty colour and the surrounding cream bands with [JunoCam](https://science.nasa.gov/photojournal/jupiters-great-red-spot-in-true-color/). |
| Saturn | Muted gold bands contrast with the greyer rings. Compare [Cassini's colour composite](https://science.nasa.gov/photojournal/saturn-in-color/). |
| Uranus and Neptune | Both are pale cyan. Neptune is a little bluer. [Irwin and colleagues](https://doi.org/10.1093/mnras/stad3761) revisited the colours in the [Voyager 2 images](https://ras.ac.uk/news-and-press/research-highlights/new-images-reveal-what-neptune-and-uranus-really-look). [Hubble](https://science.nasa.gov/missions/hubble/20-year-hubble-study-of-uranus-yields-new-atmospheric-insights/) shows the seasonal polar brightening of Uranus. The bright streaks on Neptune suggest high methane clouds. [Webb's infrared view](https://science.nasa.gov/asset/webb/neptune-close-up-nircam/) guides their shapes only. |
| Ceres and Pluto | Look for bright deposits in Occator on [Ceres](https://science.nasa.gov/photojournal/high-resolution-ceres-view/) and pale ice beside dark brown terrain on [Pluto](https://science.nasa.gov/resource/true-colors-of-pluto/). |

## Clouds and haze

The animation scales the rotation periods to one turn of Jupiter in 500 seconds. On Venus the map follows the upper clouds, which [Mariner 10 saw travelling westwards](https://science.nasa.gov/resource/newly-processed-views-of-venus-from-mariner-10/) in about four and a half Earth days per circuit. At close range the bands move at different rates, inspired by [Jupiter's alternating winds](https://www.jpl.nasa.gov/images/pia01113-winds-near-jupiters-belt-zone-boundary/) and [Saturn's broad eastward equatorial jet](https://pmc.ncbi.nlm.nih.gov/articles/PMC5105178/). The simulation limits the drift between bands to preserve the shapes of the storms in the mosaics. It cannot predict the weather.

Look back towards the Sun past Pluto. The narrow blue rim gives way to a fainter veil above it, as in the [New Horizons view of Pluto's haze](https://science.nasa.gov/photojournal/plutos-blue-sky/). Its brightness depends on the angle between the Sun and the observer as seen from Pluto.

## Rings and shadows

The [JPL equatorial radii](https://ssd.jpl.nasa.gov/planets/phys_par.html) set the local scale. The distances below start at each planet's centre. The [lighting model](src/solar-light.js) uses the displayed position and size of the Sun. It estimates the visible fraction of the solar disc where another body blocks the light. The compressed distances change how often eclipses occur and how wide the shadows appear. [Solar illumination](SOLAR-LIGHT.md) explains the geometry and its limits.

* [Saturn's ring table](https://pds-rings.seti.org/saturn/saturn_rings_table.html) places the C ring's inner edge at 74,491 km and the A ring's outer edge at 136,770 km. The model uses the listed B ring boundary of 117,570 km and starts the A ring at 122,050 km. A single filtered profile drives the rings and their shadow on Saturn. It includes material inside the Cassini Division, the Encke and Keeler gaps and a thin F ring.
* The faint [E ring](https://science.nasa.gov/photojournal/the-enceladus-ring/) follows the compressed orbit of Enceladus. Its brightest region lies near the moon's path. The model fades the flat representation of this diffuse cloud as the camera enters it.
* [Uranus's ring table](https://pds-rings.seti.org/uranus/uranus_rings_table.html) gives the centres of the bands from diffuse Zeta at 39,600 km to Epsilon at 51,149 km. The narrow bands are widened so they survive filtering on a small screen.

The profiles approximate optical depth and treat the rings as circular. Fine structure, brightness and the penumbra are illustrative. The scene omits the faint ring systems of Jupiter and Neptune and the outer dust rings of Uranus.

## Moons

The [Lunar Reconnaissance Orbiter maps](https://science.nasa.gov/svs/cgi-moon-kit/) supply colour and elevation separately. Three nearby elevation samples give the slope for lighting craters near the terminator. Other moons use the shading in their colour mosaics. Compare [Io's sulphur deposits](https://science.nasa.gov/photojournal/io-jupiters-inner-satellite/), [Europa's fractured ice](https://science.nasa.gov/asset/hubble/europa/) and [Titan's amber haze](https://science.nasa.gov/photojournal/cassinis-view-of-titan-natural-color-composite/).

Plumes illustrate possible activity at a scale chosen for visibility. Their shapes and timing are artistic estimates. Sunlight can reach the top of a plume while its base lies in the moon's own shadow. During an eclipse the spray uses the fraction of sunlight reaching the centre of its host moon.

* **Io** has hot vents that still glow during eclipse. Compare the umbrella of material above [Tvashtar](https://science.nasa.gov/photojournal/a-plumefall-on-io/). The model uses the feature centres listed for [Pele](https://planetarynames.wr.usgs.gov/Feature/4638), [Tvashtar](https://planetarynames.wr.usgs.gov/Feature/14131), [Prometheus](https://planetarynames.wr.usgs.gov/Feature/4836), [Pillan](https://planetarynames.wr.usgs.gov/Feature/4729) and [Loki](https://planetarynames.wr.usgs.gov/Feature/3459) as approximate locations.
* **Enceladus** releases ice from four long fractures near the south pole. The sources follow locations inferred from Cassini images by [Porco and colleagues in Table 2](https://doi.org/10.1088/0004-6256/148/3/45). [Cassini's backlit view](https://science.nasa.gov/photojournal/high-phase-plumes/) shows a fan of fine spray. [Overlapping curtains of ice](https://science.nasa.gov/photojournal/icy-curtain-eruptions-on-enceladus-create-an-illusion-of-discrete-jets-simulation/) can look like separate jets.
* **Europa** has a faint, intermittent plume in this illustration. Evidence for plumes remains tentative. [Webb found none during its observations](https://science.nasa.gov/missions/webb/nasas-webb-finds-carbon-source-on-surface-of-jupiters-moon-europa/).
* **Triton** shows dark material drifting west over bright ice near [Hili](https://planetarynames.wr.usgs.gov/Feature/2504) and [Mahilani](https://planetarynames.wr.usgs.gov/Feature/3590). [Voyager 2](https://science.nasa.gov/photojournal/tritons-volcanic-plumes/) observed plumes about 8 km high. The simulation exaggerates their height and illustrates the historical observations.

The [Voyager 2 mosaic of Triton](https://www.lpi.usra.edu/icy_moons/neptune/triton/) and the [New Horizons mosaics of Pluto and Charon](https://science.nasa.gov/photojournal/global-mosaics-of-pluto-and-charon/) have uneven coverage. New Horizons saw [the side of Pluto facing Charon](https://science.nasa.gov/photojournal/pluto-a-global-perspective/) from much farther away. The app softens some joins between regions. Smooth patches can mark missing data.

## Rendering cost

With the bundled maps available, [the scene](src/scene-solar.js) samples each giant's cloud map once per fragment. Saturn and Uranus also sample their respective ring profiles. The two radial textures together occupy 12,288 bytes at full resolution and 24,568 bytes with their smaller mip levels, excluding driver overhead. If the Saturn map fails to load, the engine supplies procedural bands and the rings retain their profile.

The 31 orbit guides share seven instanced circles. Static spacecraft parts share a draw call when their transforms, materials and vertex formats match. Cassini retains all 9,199 triangles in one mesh.

The [plume effects](src/scene-solar-fx.js) draw the four active vents on Io in four calls altogether. The ice curtains on Enceladus share one call and the fine spray takes a second. Pluto's haze covers only the narrow annulus outside the disc.
