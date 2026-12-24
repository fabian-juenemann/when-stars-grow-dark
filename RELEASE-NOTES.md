# When Stars Grow Dark 2.0.0

When Stars Grow Dark is an interactive 3D documentary about stars that suddenly get darker, seen by Europe's space telescope Gaia. Version 2.0.0 brings the stars of [release 2.0 of the star catalogue](https://doi.org/10.5281/zenodo.25581101), a new film and a free flight with a quiet picture. It follows version 1.1.2. A version 1.2.0 was prepared and never published, and its changes are part of this one.

## New

- **2,648 stars to visit, each in plain words:** Every star of release 2.0 that was examined one by one has a short text about what was seen, its most likely cause with a matching picture, what speaks against it, and who reported it first. 159 of them are told as finds. 1,275 have a date for their next dimming. The technical words of the reports stand under **Data**. [The four stars of the film](ODDITIES.md)
- **A new film:** The Story starts at one fading star, flies out to the edge of the observable universe and back to the Earth, and visits four finds. It lasts a little over six minutes and leads straight into the free flight.
- **A free flight with a quiet picture:** The controls stand at the edges and leave when nothing moves. A row of round pictures shows where you can go from here, a line at the left leads through six levels from the universe to the Earth, and a short lesson of four steps teaches how to fly.
- **The whole screen, at any time:** A start fills the screen unless you switch that off. A sign in the free flight, the top bar and the key F bring it back whenever you have left it.
- **A Star Map by cause:** The map sorts the stars by their most likely cause, from pairs of stars and dust to the cases that are still open.
- **The stars of this study in the Milky Way:** The Milky Way view shows only the 46,337 checked stars of this study: 41,275 at measured distances, and the other 5,062 in their measured direction, seen from the Sun. The panel says how small a part of the Milky Way they are, at most 0.00005 per cent, and a switch narrows the picture to the stars that were looked at closely. [Where the stars are](STAR-POSITIONS.md)
- **A free picture:** Explanations no longer stand in the view. The round **i** at the right edge opens a small panel that tells which parts on screen are measured, reconstructed, a hypothesis or an illustration, what is not to scale, and where it all comes from. Selecting one class fades everything else back in place.
- **Close views of stellar surfaces:** You can zoom down to 1.28 radii from the centre of the Sun, the individual stars of Alpha Centauri, the stars in Cosmic Giants and every study star with a surface, except while the coronagraph filter is active. Finer surface cells fade in as foreground dust, shells or companions clear near the camera. [Stellar surfaces](STELLAR-SURFACES.md)
- **The Sun and measured star colours:** The Sun now shows sunspots measured by NASA's Solar Dynamics Observatory in April and May 2024 and an eclipse photograph of the corona from 8 April 2024. Star colours follow Gaia DR3 measurements. [Stellar surfaces](STELLAR-SURFACES.md)
- **Gaia spacecraft:** The spacecraft at Sun-Earth L2 is built from ESA dimensions and flight-model photographs, showing creased foil, solar panels, shadows at its 45° tilt to the Sun and its two viewing directions 106.5° apart. [The Gaia spacecraft](GAIA-SPACECRAFT.md)
- **One journey from the cosmic web to the Milky Way:** A single light law links the cosmic web (now with 300,017 DESI DR1 galaxies in measured colours and 2,547 galaxy photographs) through the Local Group's measured maps of Andromeda, Triangulum and both Magellanic Clouds into the Milky Way. [Local Group](LOCAL-GROUP.md)
- **Measured maps in the Solar System:** Uranus and Neptune use Hubble maps, Venus offers Akatsuki ultraviolet clouds and Magellan radar terrain, and Jupiter adds a Cassini and Juno view. Saturn uses measured ring profiles, Mars and the Moon cast terrain shadows from measured heights, and Earth carries NOAA-20 clouds. [Exploring the Solar System](PLANETS.md)
- **Galactic centre orbits:** Sagittarius A* now shows the measured orbits of 25 nearby stars. [Black hole close views](BLACK-HOLES.md)
- **Three views of Proxima b:** Proxima b now offers two climate-simulation views and a bare-rock hypothesis view. [Alpha Centauri](ALPHA-CENTAURI.md)

## Better

- **Sharper resting views and lighter graphics:** Resting views settle into the mean of 13 slightly shifted frames with steadier points and lines. Optional texture compression, faster survey points and lighter Milky Way rendering in motion reduce graphics load where supported.
- **Milky Way and Magellanic Clouds:** The Milky Way has a revised outer shape and a thinner dust layer. The Magellanic Clouds use lighter stepping while the camera moves and full detail at rest. [Local Group](LOCAL-GROUP.md)
- **Fallback states and saved pictures:** Optional maps share consistent timeouts, stand-in notes and retry buttons. Saved PNG screenshots carry credits matching what is drawn on screen. [Planet and moon imagery](PLANET-IMAGERY.md)

## Fixed

- **Measured study-star cloud:** The earlier generated background cloud (where 46,010 of 46,337 points were generated) is no longer drawn or shipped. Measured Gaia DR4 positions now take its place. [Where the stars are](STAR-POSITIONS.md)
- **Edge-on Milky Way:** Seen edge-on from afar, the Milky Way now stays one closed band instead of breaking into dashes.
- **Star glare and coronagraph disc:** Glare and the occulting disc now face the viewer, follow non-spherical star shapes and hide the corona when the camera moves too close.
- **Unimaged moon regions:** Parts of seven moons that no camera has photographed now show a plain tone instead of invented detail, and two straight brightness steps on Deimos have been smoothed out. [Planet and moon imagery](PLANET-IMAGERY.md)
- **Earth clouds, haze and saved captions:** Earth clouds fade smoothly between 30 and 10 km altitude, and sky haze scattering is corrected. Saved PNG pictures keep full credits, enlarging small captures when needed or declining if a caption cannot fit.

## Known limits

- **Missing distances:** Of the 46,337 checked stars, 5,062 have no reliable distance and appear only in their direction from the Sun. Among the 2,648 stars to visit, 270 have an uncertain distance, and the app says so. [Where the stars are](STAR-POSITIONS.md)
- **Candidate status:** All stars are candidates. AI models examined them and programs recalculated the results. No astronomer has checked them yet. The pictures of the causes are drawn after the words of the reports and are not photographs.
- **Device testing:** This release was tested in Chrome on one Windows laptop with integrated graphics. Phones were checked only in browser emulation, so physical phone audio, ringer, VoiceOver and graphics behaviour remain unverified here.
- **Illustrative star surfaces:** Close-up stellar surfaces are illustrations, apart from the Sun's spring 2024 sunspots and 8 April 2024 eclipse corona. [Stellar surfaces](STELLAR-SURFACES.md)
