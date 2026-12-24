# Alpha Centauri

[The interactive model](src/stage-alpha-cen.js) uses 10 August 2024, the date of the Webb sighting, as its initial epoch. The view looks obliquely across the system. It changes scale between orbits and runs several clocks so that the motion of the stars and the planets can be seen together. Use the numerical distances below for comparisons.

## What the paths mean

The solid stellar paths show A and B orbiting their common centre of mass and Proxima following a much wider orbit around the pair. The long coral line in Whole system is one estimate of that orbit. It fades in a close view or when there is too little space. The solid planetary paths show Proxima b and d. The two dashed paths show possible orbits for the disputed Proxima c and the candidate S1 near Alpha Centauri A. On 19 December 2026 the [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/overview/alpha%20centauri) listed b and d as confirmed, c and the proposed planet around A as candidates and the old Bb claim as refuted. [Rajpaul, Aigrain and Roberts](https://doi.org/10.1093/mnrasl/slv164) explain how the observing pattern could produce the signal near B.

### Alpha Centauri A and B

The binary follows [Akeson et al. (2021), Tables 8 to 10](https://doi.org/10.3847/1538-3881/abfaff). Their orbital parallax of 750.81 milliarcseconds gives 4.34 light years. [NASA's overview of the Sun](https://science.nasa.gov/sun/facts/) quotes the widely used 4.37 light years.

The relative orbit has a period of 79.762 years, eccentricity 0.51947 and semimajor axis 17.493 arcseconds or 23.30 au. Separation varies from 11.20 to 35.40 au. The inclination is 79.243°, the ascending node 205.073° and the argument of periastron 231.519°. The epoch of periastron is 1955.564. The model solves Kepler's equation, then divides the relative position between the two stars about their common centre of mass using 1.0788 and 0.9092 solar masses. The radii retain the ratio 1.2175 to 0.8591.

For a check on the orientation, projecting this orbit onto the sky on 1 January 2024 gives a separation of 8.120 arcseconds and position angle of 6.27° east of north. [Beichman et al. (2025), Table B2](https://doi.org/10.3847/2041-8213/adf53f) give 8.126 arcseconds and 6.16° for the apparent positions from Webb. Their ephemeris incorporates additional ALMA observations and the observer's location. Use the published ephemeris for telescope pointing.

### Proxima Centauri

[Gaia Collaboration (2026), Table 1](https://arxiv.org/pdf/2612.03619v2#page=9) gives 768.063 milliarcseconds for Proxima from Gaia alone, about 4.246 light years. The model uses the Gaia position and proper motion at J2016.0 and the binary barycentre at J2019.5 from Akeson et al. It adopts their radial velocities of −22.204 and −22.3796 km/s for Proxima and the binary respectively.

For the initial direction, propagate both Cartesian positions at constant velocity to Julian date 2460533. Subtract the binary position from Proxima's and project into the binary's local east, north and receding directions. The result is approximately (−5,322, −8,740, −6,383) au, a separation of about 12,060 au. Removing the radial component of the relative velocity gives the local tangent.

The wide ellipse uses the approximate outer orbit from [Akeson et al. (2021)](https://doi.org/10.3847/1538-3881/abfaff) with eccentricity 0.497, semimajor axis about 8,200 au, period about 511,000 years and next periastron in about 278,000 years. Matching the adopted phase and separation at the initial epoch gives the illustrated ellipse a semimajor axis of about 8,100 au. The model omits mutual perturbations.

### Proxima b and d

[Anglada-Escudé et al. (2016)](https://www.eso.org/public/news/eso1629/) reported Proxima b and [Faria et al. (2022)](https://doi.org/10.1051/0004-6361/202142337) reported the signal from d. [Suárez Mascareño et al. (2025), Tables 1 and 3](https://doi.org/10.1051/0004-6361/202553728) combine several radial velocity data sets including [NIRPS at ESO](https://www.eso.org/sci/publications/announcements/sciann17719.html). The animation uses the adopted circular model. The reported inferior conjunction times set the initial phases.

| Planet | Period in days | Semimajor axis in au | Inferior conjunction in BJD | Minimum mass in Earth masses |
| --- | --- | --- | --- | --- |
| Proxima b | 11.18465 | 0.04848 | 2460548.59 ± 0.12 | 1.055 ± 0.055 |
| Proxima d | 5.12338 | 0.02881 | 2460557.55 ± 0.16 | 0.260 ± 0.038 |

The same fit gives a radial velocity amplitude of 39.2 ± 5.7 cm/s for the motion of the star due to d. Relative to the sunlight reaching Earth, b receives 0.641 ± 0.065 times as much starlight and d receives 1.814 ± 0.098 times as much.

The sky orientation remains unknown. The illustration assumes the same inclination as the estimated stellar spin axis, 47°, and chooses a common node of 311° for visibility. It rotates the local Proxima sky frame into the binary frame before applying the viewing angle.

### The three views of Proxima b

Nobody has seen Proxima b and no map exists. The views are hypotheses. Two show the result of a published climate simulation, the third is calculated for a planet without air.

| | Nitrogen air | Carbon dioxide air |
| --- | --- | --- |
| Name in Del Genio et al. (2019) | Control | Pure CO2 |
| File at NASA GISS | `ANN3900-3999.aijProxCenb04bTL.nc` | `ANN3900-3999.aijProxCenb04bCO2TL.nc` |
| Size, SHA-256 | 5,580,636 bytes, `65f6113702eb65b7c0edb57bd922fd2669438a438b9b5b154e0875428b52b0ce` | 6,657,612 bytes, `79dd2eb7b0cf8c7f30fa1759c9bcd75b2912be26de8400334637526bd6cabae2` |
| Air | 0.984 bar nitrogen, 376 ppmv carbon dioxide | 0.984 bar carbon dioxide |
| Open sea | 41.8 per cent | 100 per cent |
| Cloud cover | 96.8 per cent | 85.7 per cent |

- **Source.** Publisher NASA Goddard Institute for Space Studies, model ROCKE-3D. Both files were downloaded on 22 December 2026 from `https://data.giss.nasa.gov/rocke3d/maps/input/datasets/` followed by the file name. The licence is a permission in plain words, quoted in `THIRD_PARTY_LICENSES.md`.
- **Grid and units.** 72 x 46 cells of 5 x 4 degrees, means of 100 model years. Longitude and latitude are planetary, the star stands at 180 degrees east on the equator. Water in kg/m2, shares in per cent.
- **Processing.** `scripts/pack-proxima-climate.mjs INPUT_DIRECTORY` keeps the open water, the brightness of the ice, the cloud cover, the cloud water and the share of high cloud. The ice brightness comes from the visual ground albedo of cells with at most a quarter of open water and is spread from there. The packed file `assets/proxima/climate.bin` has 33,120 bytes and SHA-256 `b9e666094bed95a57c15e314e1d6238374b06d81e35dd81ab574fa91dc5becba`. The same input always gives the same file.
- **From cloud water to brightness.** Opacity is `t / (1 + t)` with `t = k x water`. `k` is 10 and 20, the brightness of thick cloud 0.6 and 0.7. These four numbers are fitted to the visual albedo of the model. They miss it by 5.1 and 9.4 points of albedo per cell (root mean square, weighted by area and starlight).
- **Air.** Rayleigh depth from Hansen and Travis (1974), scaled to 0.984 bar and 10.98 m/s2. Carbon dioxide scatters 1.60 times as much as nitrogen. Path through the air after Rozenberg (1966), reflection on the sea after Cox and Munk (1954) with a wind of 6 m/s.
- **Bare rock.** Even ground with an albedo of 0.1 as in [Kreidberg and Loeb (2016)](https://arxiv.org/abs/1608.07345), no air, no relief of known origin. 70 degrees Celsius under the star follows from this albedo and 0.641 times the starlight of Earth without any transport of heat.
- **Illustration.** Every shape smaller than a cell: the edge of the ice, single clouds, their shadows, the drift of the clouds, gusts on the sea and the grain of the rock. It is soft noise around the published mean of each cell. Broad waves bend the edges between cells by about 1 degree and nowhere by a whole cell. That changes the open share of the sea by less than 0.1 per cent of the planet. The blue of the ice is a choice between bare ice and snow. Bare rock appears 1.9 times as bright as the same exposure would show it, and bright reflections of the star are compressed.
- **Limits.** The model assumes a planet of 7,127 km radius covered by an ocean 900 m deep, without land and with one side always facing the star. Radius, air, water and rotation of the real planet are not measured. The star may have removed air and water long ago.

### Proxima c

[Damasso et al. (2020)](https://doi.org/10.1126/sciadv.aax7467) proposed an outer planet with a period near 1,900 days and semimajor axis near 1.48 au. The NIRPS study did not confirm that signal. [Gaia Collaboration (2026), section 5.2](https://arxiv.org/pdf/2612.03619v2#page=18) reports a tentative wobble consistent with this candidate. Its period of 2,106 ± 730 days and putative mass of 5.2 ± 3.9 Earth masses remain uncertain.

The dashed example uses the circular fit in [Gaia Table A.8](https://arxiv.org/pdf/2612.03619v2#page=35), with a radius of 1.60 ± 0.38 au, inclination 73.1° and one possible node of 358.5°. If a faint planet causes this wobble, it would lie opposite the stellar photocentre. The model therefore adds 180° to the reported mean argument of latitude of 82.1° at J2017.5. Astrometry alone leaves the choice of ascending node ambiguous.

### S1 near Alpha Centauri A

[Wagner et al. (2021)](https://www.nature.com/articles/s41467-021-21176-6) reported C1 with VLT/NEAR. [Beichman et al. (2025), Table 2](https://doi.org/10.3847/2041-8213/adf53f) report S1 with JWST/MIRI at 15.5 µm. Webb did not recover the source in February or April 2025. [Sanghi et al.](https://arxiv.org/abs/2508.03812) describe the image analysis. [ESA/Webb](https://esawebb.org/news/weic2515/) and [NASA](https://science.nasa.gov/missions/webb/nasas-webb-finds-new-evidence-for-planet-around-closest-solar-twin/) explain the uncertainties.

The illustration asks what orbit could link both sightings. Its example uses a semimajor axis of 1.662 au, eccentricity 0.38, inclination 116.5°, node 254°, argument of periastron 309° and initial mean anomaly 4.19 radians. Kepler's law gives a period of about 2.06 years. The geometric fit to the two offsets gives preference to small projected separations during the later observations.

| East and north relative to A in arcseconds | Reported offsets | Example projection |
| --- | --- | --- |
| C1 on 1 June 2019 | (−0.64, −0.56) ± 0.05 | (−0.644, −0.562) |
| S1 on 10 August 2024 | (+1.50, +0.17) ± 0.13 | (+1.497, +0.176) |

Many orbits can meet these constraints. The identity of the two sources and the existence of the planet both remain open.

#### Numerical check of the example

A separate calculation tested this one trajectory under the gravity of A and B for one million years. It used the physical scales above, a massless companion and the prescribed binary orbit. With **R** pointing from A to B and **r** from A to the candidate, the perturbing acceleration is

`4π² M_B ((R − r) / |R − r|³ − R / |R|³)`

in au, years and solar masses. Each step applies half of the velocity change from B, advances the Kepler orbit around A, then applies the other half using the new positions. The calculation ran twice with 32 and 64 steps per year. Both runs reached a maximum eccentricity of about 0.81 and maximum distance from A of about 3.01 au. Neither crossed the screening limits of 0.95 and 5 au used by [Beichman et al.](https://doi.org/10.3847/2041-8213/adf53f).

This limited test omits Proxima, planetary back reaction and measurement uncertainties. It establishes neither a unique orbit nor the presence of a planet. The interactive scene uses a fixed ellipse for this example.

## Reading the illustration

The green bands use the runaway greenhouse and maximum greenhouse limits for a planet with the mass of Earth in the model of [Kopparapu et al. (2014)](https://arxiv.org/abs/1404.5292). The calculation follows [Agnew et al., equations 1 and 2 and Table 2](https://arxiv.org/pdf/1809.03730#page=3). It uses each star in isolation. The bands indicate a range of irradiation under specific atmospheric assumptions. They establish neither liquid water nor orbital stability.

| Star | Adopted temperature in K | Luminosity relative to the Sun | Inner and outer limits in au |
| --- | --- | --- | --- |
| A | 5,790 | 1.5059 | 1.166 to 2.055 |
| B | 5,260 | 0.4981 | 0.691 to 1.238 |
| Proxima | 2,900 | about 0.00151 | 0.04056 to 0.08105 |

The overview enlarges every body. The binary semimajor axis spans 6.2 display units. The initial separation to Proxima spans 12.3 units. One display unit represents about 3.76 au on the binary paths and 981 au on the wide path. The wide ellipse and the star use the same compression in all three directions. The apparent closeness of these paths results from their different scales. One au spans one unit near A and B and 28 units for Proxima b and d. The c example has a separate compressed radius of 3.04 units. Apparent overlaps of discs or paths in the scene cannot predict transits or collisions.

In the planetary views the host star returns to its physical radius on the local orbital scale. The model uses 1.2175 solar radii for A and 0.141 for Proxima, with the [IAU nominal solar radius](https://arxiv.org/abs/1605.09788) of 695,700 km. The planets stay enlarged for inspection.

One binary revolution takes 74 simulation seconds. Both stellar orbits share this clock. A and B complete roughly 6,400 revolutions during one orbit of Proxima. At normal playback the wide orbit would take almost five and a half days, so Proxima appears nearly still. The inner planets share a clock of 3.8 seconds per orbital day. S1 runs at 15 seconds per orbital year and c takes 118 seconds per revolution. The clocks slow to 27 per cent speed on entering a planetary portrait. Pausing the orbits leaves stellar rotation, flares and cloud motion running.

The individual A and B views isolate the selected star. The Proxima view includes its planetary system in visible light. The hydrogen alpha and coronagraph views illustrate stellar activity. Surface patterns, colours, eruptions and the weather of the candidates are artistic choices. Sea, ice and clouds on Proxima b follow the published simulations described above. The possible synchronous rotation of b and d, the climate of b, the impact basins on d and the atmospheres of the candidates remain speculative. [Ribas et al.](https://arxiv.org/abs/1608.06813) and [Turbet et al.](https://arxiv.org/abs/1608.06827) discuss possible rotation states and climates for Proxima b.

## Light and shadow

The three stars emit their own light. Limb darkening and starspots account for darker areas on their discs. At closest approach the flux from A at the surface of B amounts to less than four parts in ten million of B's own surface flux. The model neglects this mutual heating.

Each planet receives light from all three stars, except that the shader of Proxima b uses Proxima alone. There A and B together add less than a thousandth of a per cent. For each source the shader follows the direction from the planet's centre towards the displayed star. This keeps the lit hemisphere aligned with the visible source during a camera turn. The separate display scales can change the apparent bearing of a distant secondary star. The calculation restores the physical positions in au before evaluating the irradiance of each star as `L / r²`, with luminosity in solar units and irradiance relative to Earth. It uses the luminosities above and `10^−2.82` for Proxima.

| World | Quiescent host irradiance relative to Earth | Angular radius of the host |
| --- | --- | --- |
| S1 example | 0.286 to 1.418 | 0.141° to 0.315° |
| Proxima d | 1.824 | 1.304° |
| Proxima b | 0.644 | 0.775° |
| Proxima c example | 0.000591 | 0.023° |

These are calculations from the adopted stellar parameters. The small differences from the published estimates for b and d lie within the reported uncertainties. For S1, even combining the closest stellar separation with the greatest distance from A gives an upper bound of 2.2 per cent for B's contribution relative to A. Near the initial epoch, A and B together supply less than 0.0024 per cent of Proxima's contribution at the orbit of c. Even at Proxima's closest approach to the pair this ratio stays below 0.021 per cent in the model.

The apparent radius `asin(R / r)` controls how far a stellar disc remains visible across the horizon. Relief changes the local slope on d and on the bare rock view of b. A raised slope in full shadow cannot collect direct light from a star below the horizon. The model approximates a uniform stellar disc, ignores atmospheric refraction and uses parallel rays across each planet. It omits mutual eclipse shadows because planetary radii and orbital alignments remain uncertain.

One exposure adjustment per planet preserves the relative contributions of the three stars. The display also adjusts the stellar portraits for legibility. Screen brightness cannot be used to measure luminosity. An illustrative flare on Proxima rotates with its active region and brightens a planet only while that region faces it. The model omits light travel time.

Run `node --test scripts/test-alpha-lighting.mjs` to check the directions, distances, relative fluxes, stellar angular radii and flare visibility through all orbital phases and camera changes. The test samples the actual scene transforms and shader inputs without a GPU.

## Sources and reuse

The stage generates its own surfaces and orbital guides locally. It uses published measurements and original calculations. The one exception is `assets/proxima/climate.bin`, the climate maps of Proxima b described above. The stage includes no copied images, observational files, article text or third party analysis code.

Credit for Gaia astrometry goes to the European Space Agency's Gaia mission and the Gaia Data Processing and Analysis Consortium. The [Gaia manuscript](https://arxiv.org/abs/2612.03619v2) and the [NIRPS paper](https://www.aanda.org/articles/aa/pdf/2025/08/aa53728-25.pdf) state [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [AAS journal policy](https://journals.aas.org/faq-accessible/) covers the 2025 Webb papers under the same licence. The 2021 binary paper predates that policy. No rights to reuse third party illustrations or other linked material are assumed.
