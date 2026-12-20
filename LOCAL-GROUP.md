# Local Group reconstructions

The [Local Group scene](src/local-group.js) places four large stellar volumes and seven smaller companions around the Milky Way. Their centres and the directions of four star-forming regions provide reference points when the camera moves. The [atlas generator](src/galaxy-atlas.js) synthesises the light and dust from those constraints. It contains no telescope images. A point of light can represent a group of stars. None of these points belongs to the catalogue of stars studied in the film.

## Geometry

The four centre directions and rounded solar distances come from the app's [sky landmarks](src/esa-context.js). [The coordinate conversion](src/config.js) rotates equatorial directions into Galactic axes and places the Sun 26,500 light years from the Galactic centre in the disc plane, with a small height offset. One scene unit is 50,000 light years. Position angle is measured east from north. Inclination is zero for a face-on disc. The model radius sets the edge of the computational volume, where the atlas fades to zero.

| Galaxy | Distance in light years | Model radius in kpc | Position angle | Inclination | Atlas side in texels, standard / lean |
| --- | ---: | ---: | ---: | ---: | ---: |
| Andromeda, M31 | 2,540,000 | 31 | 37.5° | 77.5° | 896 / 560 |
| Triangulum, M33 | 2,730,000 | 11.3 | 22° | 54° | 704 / 440 |
| Large Magellanic Cloud, LMC | 163,000 | 9 | 122.5° | 34.7° | 512 / 320 |
| Small Magellanic Cloud, SMC | 200,000 | 5.25 | Wing points towards the LMC | No single plane assumed | 384 / 240 |

M31 has its near side to the north-west and M33 to the west. See [van der Marel et al., table 1](https://arxiv.org/pdf/1205.6865#page=37) for those directions and the M31 orientation. The [M33 disc convention](https://arxiv.org/pdf/2507.01158#page=2) differs slightly from the deprojection used in the PHATTER study. The LMC uses the [near-infrared disc fit of van der Marel and Cioni](https://arxiv.org/abs/astro-ph/0105339). The SMC uses a thick, distorted volume with a reference plane perpendicular to the line of sight. A close approach changes perspective even when the camera follows the direction from the Sun.

## What shapes each galaxy

* **M31** has two offset rings, a bright central bulge, dust lanes and weaker spiral segments. The [HELGA VI preprint](https://arxiv.org/abs/1306.2913) gives 10.5 and 15.5 kpc. The [published analysis, section 5.2](https://users.ugent.be/~mbaes/MyPapers/Kirk%20et%20al.%202015.pdf#page=13) gives 10.3 and 15.5 kpc at 77° and a spiral pitch of 8.9°. The model retains 10.5 and 15.5 kpc at its adopted 77.5°. This is a choice of scale, without a new fit. [Hubble PHAT](https://arxiv.org/abs/1204.0010) finds an excess of older stars in the main ring too. The southern split near M32, ring widths and exact offsets are illustrative.
* **M33** shows a weak central bar and two unequal arms in the older population. The young population forms shorter branches. [PHATTER V, figures 6 and 7](https://arxiv.org/pdf/2308.11618#page=10) gives an inner logarithmic slope of 2.27 and a separation of roughly 155 to 160 degrees between the two stellar peaks. This guides the inner arms. Their outer continuation and individual knots are modelled.
* **The LMC** has a displaced bar, an extended older population and an asymmetric arc of young stars. [Gaia DR3 red clump counts](https://arxiv.org/abs/2410.18182) guide the relative dimensions and displacement. The brightness pattern is illustrative.
* **The SMC** has a rounder [older population](https://arxiv.org/abs/astro-ph/0003155) beneath the broken young bar, with a wing in the direction of the LMC. [Ultraviolet observations](https://arxiv.org/abs/2409.13605) guide the clumps and the wing.

## Four regions in the atlas

The app intersects each chosen ICRS direction with its host's reference plane. The angles below reproduce that placement in degrees. Each region is extended and different wavelengths can give different centres. For example, the NGC 604 target lies about 15 arcseconds from the [mid-infrared position in SIMBAD](https://simbad.cds.unistra.fr/simbad/sim-id?Ident=NGC+604). The modelled warp can shift the apparent centre further. The boundary, depth, gas distribution and colours are model choices.

| Target | Right ascension | Declination | Feature represented |
| --- | ---: | ---: | --- |
| NGC 206 in M31 | 10.140833 | +40.739444 | [An elongated OB association with a clearing in the dust](https://arxiv.org/pdf/1002.4555#page=3) |
| NGC 604 in M33 | 23.638333 | +30.784722 | [Several cavities near hot stars](https://esawebb.org/images/weic2407a/) |
| R136 in 30 Doradus, LMC | 84.676667 | -69.100833 | [A compact group beside an open cavity](https://esawebb.org/images/weic2212a/) |
| NGC 346 in the SMC | 14.771250 | -72.175833 | [Curved ridges and a fan of gas](https://esawebb.org/images/weic2324a/) |

The [PHANGS Webb views of other spiral galaxies](https://esawebb.org/news/weic2403/) also illustrate how bright cavities meet denser dust. The synthetic ridges use the local distribution of young stars. Even in the standard profile a texel spans about 27 to 69 parsecs across these four atlases. Individual filaments remain unresolved.

### Resolving the two Magellanic regions

The atlas centres above remain fixed. For the stellar detail, each published direction from the Sun intersects the modelled warp. The resulting depths and the scatter within each group are illustrative. The points sample light and do not identify individual catalogued stars.

* **R136 and 30 Doradus.** [Doran et al. (2013), section 2 and table 9](https://arxiv.org/pdf/1308.3412#page=3) centre their census on R136a1 at 05h 38m 42.39s, −69° 06′ 02.91″. Their apertures guide the broader distribution out to 150 pc. The model puts the most concentrated group inside 2 pc. [Sabbi et al. (2012), figures 2 to 5](https://arxiv.org/pdf/1208.3103#page=4) identify a second, more diffuse concentration to the north-east within about 5.4 pc in projection. A short extension along the local north-east tangent represents that structure. Its precise shape is a model choice.
* **NGC 346.** The 15 young groups follow the J2000 centres and adopted radii of Sc 1 to 15 in [Sabbi et al. (2007), table 3](https://arxiv.org/pdf/astro-ph/0609330#page=38). Their positions trace the north-west to south-east chain and the north-eastern branch. Sc 16 belongs to an older population and is omitted from this sample. The [Hubble photometric centre](https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2022/09/STScI-01GCERWCK95A9PNBVXZY3AR4C2.pdf#page=9) used for a close camera check is at 14.7706984°, −72.1775412°.

The projected bearing from Sc 6 to Sc 12 is 129.6° east of north. The bearing from Sc 1 to Sc 15 is 36.6°. Both follow from the tabulated positions. These describe the layout of the young groups.

The kinematic measurements constrain projected rotation. For R136, [Hénault-Brunet et al. (2012), section 3](https://pure.uva.nl/ws/files/1563352/131311_VLT_FLAMES_VI.pdf#page=3) find axis position angles of 57° ± 15°, 44° ± 18° and 36° ± 14° for three different rotation models. For NGC 346, [Zeidler et al. (2022), section 4](https://arxiv.org/pdf/2209.03237#page=6) find 151° ± 23° in a single-component fit and 134° ± 10° for the more clearly rotating velocity group. Neither study fixes a unique three-dimensional inclination. The scene uses the observed locations of the stars and groups to orient the light. It assigns no disc tilt or rotation to either cluster.

### Roman reference field

[NASA's Roman WFI programme 1006 image](https://science.nasa.gov/asset/roman/large-magellanic-cloud/), released on 7 December 2026, shows the LMC bar at 05h 26m 41.19s, −69° 11′ 09.15″. R136a1 is 1.073° from that centre, beyond half the diagonal of the 1.6° by 1.0° image. The Roman field samples a dense, older stellar background in this model. The [variable-star observations](https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-captures-oddball-stars-blinking-in-large-magellanic-cloud/) provide context for that field. The reconstruction contains no Roman pixels or light curves.

NASA assigned display colours to the filters, from F062 in blue to F213 in red. In the reconstruction, warm and cool tones distinguish older and younger populations. Neither the colours nor the brightness reproduce calibrated photometry.

The [Gaia DR3 red clump analysis, section 5.1](https://arxiv.org/pdf/2410.18182#page=9) gives a projected bar angle of 121.26° ± 0.21° east of north. The model's undisturbed bar follows local X with a Y slope of 0.026. Projecting it at the adopted inclination gives 122.5° − arctan(0.026 × cos(34.7°)), about 121.27°. The older light also includes the outer disc, warp and irregularities. Its apparent axis depends on the aperture. The Gaia paper discusses a different estimate for the disc's line of nodes, which is sensitive to the stellar sample and fitting method.

## The Magellanic Bridge

[OGLE-IV observations](https://arxiv.org/abs/1405.7364) locate young stars near right ascension 30°, declination -74°, and in the OGLE island near 43.5°, -73.5°. A sparse population continues towards the LMC. [Gaia EDR3](https://arxiv.org/abs/2012.01771) resolves a displacement between young and evolved stars. The model places a fainter, broader component slightly south of the young concentrations. The depths interpolate between the Clouds with additional scatter. Those depths, the relative brightness and the 136 overlapping patches are illustrative. Both quality settings use the same positions and brightnesses.

## Smaller companions

[McConnachie 2012, tables 1 to 3](https://arxiv.org/pdf/1204.1562#page=89) supplies the adopted centres, distances, projected half-light radii, ellipticities and position angles. The table gives the inputs used by the app. Some radii are approximate, particularly those of NGC 147 and NGC 185.

| Companion | Distance in kpc | Half-light radius in pc | Ellipticity | Position angle |
| --- | ---: | ---: | ---: | ---: |
| M32 | 805 ± 78 | 110 | 0.25 | 159° |
| M110, NGC 205 | 824 ± 27 | 590 | 0.43 | 28° |
| NGC 147 | 676 ± 28 | 623 | 0.41 | 25° |
| NGC 185 | 617 ± 26 | 458 | 0.15 | 35° |
| Sagittarius Dwarf, Sgr dSph | 26 ± 2 | 2,587 | 0.64 | 102° |
| Fornax Dwarf | 147 ± 12 | 710 | 0.30 | 41° |
| Sculptor Dwarf | 86 ± 6 | 283 | 0.32 | 99° |

Each companion has a projected Plummer profile with an assumed depth. The synthetic stars share its axes and have a broader outer component. The model omits tidal streams. Sagittarius Dwarf is a disrupting satellite with a [central V-band surface brightness of about 25.2 magnitudes per square arcsecond](https://arxiv.org/pdf/1204.1562#page=101). The scene retains its large angular extent, limits the apparent size of individual giants and raises the diffuse light on approach according to distance in half-light radii. Display brightness is uncalibrated. Sagittarius A* is the separate black hole at the Milky Way's centre.

## Volume rendering and checks

`paintGalaxy(spec, size)` returns one RGBA8 array. Red and green store the square roots of old and young light. Blue stores extinction and alpha stores emission. The synchronous generator and the optional worker share the same seeds, nominal lattice and coordinates. Lower resolution changes the sampling. The worker transfers each finished buffer into the scene.

Salt Engine's `engine/galaxy-volume.js` integrates the light through a warped disc. Repeating the finest texture through the full depth projected a small patch as a long radial or diagonal streak. The shader now widens the mipmap filter with distance from the warped plane. In that plane the pixel footprint and the projected integration interval set the resolution. More steps fall near the plane, within the same limit of 38 steps in the standard profile and 26 in the lean profile. Each contributing step uses one atlas lookup.

The young component and gas have a narrower vertical profile when enough steps are available. The amplitude grows by the same factor, preserving the continuous integral for a uniform face-on patch. Finite sampling, mipmap averaging and foreground absorption still change the displayed brightness. A camera inside a volume sees a reconstruction of its depth. The model cannot recover structures hidden from the original observations.

The engine samples synthetic stars from the same atlas. A bright young association can draw one or two nearby points in three dimensions when the neighbouring texels also contain young light. These points come from the existing allocation. After 64 unsuccessful trials the engine skips the point, so a dark region cannot acquire a star from the last rejected position. The draw count can therefore be smaller than the allocated point count.

The optional `clusters` input reassigns nearby faint samples after this step. Both profiles use 90 points around R136 and 54 in NGC 346. A separate seed sequence preserves the rest of the field. The count, point buffers and draw calls stay the same. In the packed colour byte, the interval from 0.4 to 0.6 marks the new groups between the ordinary cool and hot populations. As the first populated core grows in angular size, the renderer reduces the contribution of the unresolved stellar field and raises the contrast of these points. The continuous weights are display choices. They leave the gas emission and dust extinction intact and do not attempt to conserve a measured luminosity.

The following byte counts come from array lengths. They exclude mipmaps, temporary working space, driver allocations and the smaller companions.

| Profile | Four base atlases in bytes | Allocated star points | Packed point attributes in bytes |
| --- | ---: | ---: | ---: |
| Standard | 6,832,128 | 94,300 | 754,400 |
| Lean | 2,668,800 | 43,378 | 347,024 |

From the application checkout with Salt beside it, run the focused checks with

```sh
node --test ../salt-engine/tests/galaxy-volume.test.mjs
npm --prefix ../salt-engine run test:types
node --test scripts/test-local-group.mjs scripts/test-atlas.mjs
```

The engine test checks the filter, integrates a uniform central sightline on the CPU and tests both empty and partially lit atlases. The scene tests check the directions, compact regions, Bridge, Sagittarius and worker parity. The separate [sky axes test](scripts/test-sky-axes.mjs) compares the warped regions and all eleven galaxy frames with catalogue directions. For visual checks, inspect the front and edge views, the four named regions and the Clouds together at both quality settings.

### Checking for directional streaks

Compare the same camera pose at 1,280 × 720 with a vertical field of view of 52°. The vanishing point of the local Z axis lies at (640, 360) in the `smcNear` test view and about (1114, 169) in `lmcNear`. A streak along that axis causes a greater brightness change across it than along it.

1. Sample a five-pixel grid starting 18 pixels from the top and left. Exclude an 18-pixel border and the inner 84 pixels around the vanishing point.
2. Estimate brightness from `(R + 2G + B) / 4` at nine positions on a three by three grid spaced two pixels apart. Drop the lowest and two highest values before averaging to reduce the influence of individual stars. Keep the same sites in both images, selecting reference brightnesses from 12 to 230 on an eight-bit scale.
3. Use an eight-pixel vector pointing towards the vanishing point and its perpendicular, rounding components to the nearest pixel. For each direction take the absolute difference between twice the centre brightness and the sum at the two opposite offsets. Cap this value at 12.
4. Divide the mean across the projected axis by the mean along it. A ratio near one indicates similar directional contrast at that scale. Real dust lanes and spiral arms can also introduce a preferred direction. Use the ratio alongside visual inspection.
