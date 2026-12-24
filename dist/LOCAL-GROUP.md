# The Local Group: measured maps and reconstructed depth

The Local Group scene places four large stellar volumes and seven smaller companions around the Milky Way. For the Large and Small Magellanic Clouds, Andromeda and Triangulum, the light, the dust and the individual stars come from measured maps. Every star point of these four is an entry of Gaia DR3, except for two generated clusters named below. What each map cannot show is the depth. It follows from an adopted plane and thickness and is a **reconstruction**. The seven smaller companions are **models** fitted to published sizes.

If a map cannot be loaded, the atlas generator paints a synthetic pattern from the same constraints. The card of that galaxy then says that its shape and points are a model. The caption of a saved picture credits Gaia, WISE and GALEX only for maps that are drawn. None of the points in these galaxies belongs to the catalogue of stars studied in the film.

## Geometry

The four centre directions and rounded solar distances come from the app's sky landmarks. The coordinate conversion rotates equatorial directions into Galactic axes and places the Sun 26,500 light years from the Galactic centre in the disc plane, with a small height offset. One scene unit is 50,000 light years. Position angle is measured east from north. Inclination is zero for a face-on disc. The model radius sets the edge of the computational volume, where the atlas fades to zero.

| Galaxy | Map distance in light years | Model radius in kpc | Position angle | Inclination | Atlas side in texels, standard / lean |
| --- | ---: | ---: | ---: | ---: | ---: |
| Andromeda, M31 | 2,540,000 | 25 | 37.5° | 77.5° | 896 / 560 |
| Triangulum, M33 | 2,730,000 | 9.6 | 22° | 54° | 704 / 440 |
| Large Magellanic Cloud, LMC | 163,000 | 8.2 | 139.1° | 34° | 640 / 400 |
| Small Magellanic Cloud, SMC | 200,000 | 6.4 | 155.3° | 45° | 512 / 320 |

These rounded map distances position the projected galaxy volumes. For the [light travel clock](LIGHT-TRAVEL.md), the app uses cited stellar distances of about 2.7 million light years for M33 ([Breuval et al. 2023](https://arxiv.org/abs/2304.00037)), 162,000 light years for the LMC ([Pietrzyński et al. 2019](https://arxiv.org/abs/1903.08096)) and 204,000 light years for the SMC ([Graczyk et al. 2020](https://arxiv.org/abs/2010.08754)).

M31 has its near side to the north-west and M33 to the west. See [van der Marel et al., table 1](https://arxiv.org/pdf/1205.6865#page=37) for those directions and the M31 orientation. The [M33 disc convention](https://arxiv.org/pdf/2507.01158#page=2) differs slightly from the deprojection used in the PHATTER study.

The LMC uses the solution of [van der Marel and Kallivayalil (2014)](https://arxiv.org/abs/1305.4641) that joins proper motions with the velocities of old stars: a line of nodes at 139.1° ± 4.1° and an inclination of 34.0° ± 7.0°. Published values spread from about 120° to 155° and from 25° to 40°, depending on the stars used. [Cepheids](https://arxiv.org/abs/1602.09141) give 151.4° and 24.2°. All of them put the north-eastern side nearer to us.

The SMC has no single plane. Its [Cepheids](https://arxiv.org/abs/1410.7588) follow a disc with a line of nodes at 155.3° ± 6.3° and an inclination of 64.4° ± 0.7°. Its older stars form a rounder body. [Eclipsing binaries](https://arxiv.org/abs/2010.08754) spread over about 10 kpc from the nearest to the farthest. The model keeps the measured line of nodes and near side, tilts the plane by 45° and uses a thick layer. The 45° are a compromise between the two populations, chosen for this scene.

## The measured maps

The pack script makes one file for each galaxy in `assets/galaxies/`. A file holds four planes seen from the pole of the adopted plane: old light, young stars, dust and the glow of star formation. A list of the brightest member stars follows. For every texel the script computes where that place in the warped plane appears on the sky and reads the measurement there. Seen from the Sun, the volume therefore repeats the sky map, whatever angles are adopted. The map test checks this from the right ascension and declination of 48 outer member stars. They stand within 0.06 arcminutes of their catalogue places in the LMC, 0.01 in the SMC and 0.005 in M31 and M33. Most of the difference in the LMC comes from rounding in the adopted centre.

| Plane | Clouds | Andromeda and Triangulum |
| --- | --- | --- |
| Old light | Gaia DR3 counts of red giants and red clump stars | WISE at 3.4 micrometres, foreground stars removed |
| Young stars | Gaia DR3 counts of three young groups | GALEX far ultraviolet, foreground stars removed |
| Dust | Mean colour of the red clump in Gaia DR3 | WISE at 12 micrometres, less a share of starlight |
| Glow | WISE at 22 micrometres: warm dust where stars form | Warm knots at 12 micrometres beside young stars |
| Points | Brightest members in Gaia DR3 | Brightest members in Gaia DR3 |

### Gaia

The lists come from `gaiadr3.gaia_source_lite` in the [ESA Gaia archive](https://gea.esac.esa.int/archive/). For the Clouds the selection follows [Luri et al. (2021), sections 2.1 to 2.3](https://arxiv.org/abs/2012.01771) in a simplified form: a circle on the sky, a parallax below five times its error, G brighter than 20.5 and a proper motion inside the ellipse around the median of the galaxy. The counts are summed in HEALPix cells of order 11, 1.7 arcminutes wide. The star list uses a narrower ellipse and ends at G = 16 for the LMC and 16.5 for the SMC. The drawn stars are the brightest of it. For M31 and M33 a member has a parallax below four times its error, and a proper motion whose two parts, each divided by its error, have squares that add up to less than 11.8. For normal errors that is a limit of three sigma. Foreground stars that pass this test are counted outside the disc and removed at random in the same proportion of colour and place.

Limits:

* Gaia misses faint stars in crowded fields. [Rathore et al. (2024)](https://arxiv.org/abs/2410.18182) show this for the bar of the LMC. The map weights bright giants more strongly there, without a full correction.
* The colour of red clump stars traces about half of the dust, since clump stars lie in front of it and behind it. Only the pattern is used. Its strength is a display choice. One value is subtracted for the whole galaxy, so patches of Milky Way dust in front of a Cloud can remain.
* In M31 and M33 Gaia resolves only the brightest supergiants and compact clusters. A few of the remaining points belong to the Milky Way.
* Selections by colour and magnitude overlap. A map of young stars contains some older ones.

### Infrared and ultraviolet

WISE and GALEX pictures come from [NASA SkyView](https://skyview.gsfc.nasa.gov/), averaged over pixels of 15 arcseconds for M31, 7.2 for M33 and 45 for the Clouds. The Clouds use the 22 micrometre band only, five joined tiles for the LMC and one for the SMC. The level of the sky is subtracted, and light far from young stars is left out, since it often belongs to single dusty stars. The brightness spans a factor of a thousand, so the glow follows its power of 0.6. Five empty pixels in the saturated centre of 30 Doradus take the brightest value beside them. Its red is the colour of glowing hydrogen, not of the infrared light. Compact ultraviolet sources are treated as foreground stars if they are redder than 0.9 or bluer than minus 0.8 magnitudes in FUV minus NUV, or if they are single points brighter than any group at that distance. Their place is filled from the surroundings. The script compares that brightness with a limit of 14.3, on a scale that holds for the original pixels of 1.5 arcseconds. In the averaged pixels the limit stands for a magnitude of about 9.3 in M31 and 10.9 in M33. The colour does not depend on the size of the pixels. Two bright compact sources in M31 and M33 were removed by the second rule. Their nature was inferred from brightness and shape only. A third one, near the south-western rim of M31 at right ascension 9.360° and declination +40.331°, has a wide halo in the far ultraviolet picture and is treated as a star for that shape. A circle of 0.125° radius around it is set to zero, so the map takes no young light from there.

A round star cluster would become a long streak if its picture were stretched onto a plane inclined by 77.5°. The script therefore takes compact groups out of the ultraviolet picture and puts them back as round spots with the same brightness and area. In the inner 5 kpc of M31 the thickness of the disc hides the plane. There the old light follows its mean radial profile, and the dust is averaged. M32 and M110 are separate bodies in the scene, so their infrared light is replaced with the opposite side of the disc. In the ultraviolet picture both places are filled smoothly from their edges. The bright bulge of M31 is a separate component of the model, guided by [Courteau et al. (2011)](https://arxiv.org/abs/1106.3564).

### Display levels

The planes are not a photograph. Each one is scaled so that its brightest per cent reaches a chosen level. In the Clouds an exponent of 1.1 to 1.6 raises the contrast of old and young light, so that bar and young groups stand out and the faint outer disc steps back. The glow approaches its full level gradually, so the brightest regions stay distinct. The magnitudes of the single stars are compressed: a star one magnitude fainter is drawn about a third less bright instead of 60 per cent. The order from dark to bright never changes. Distances, outlines and places on the sky are not affected. The levels are in `LEVEL` and `POINT` in the pack script.

### What to look for

* **M31** shows its ring of young stars and dust near 10 kpc, the split in the south near M32, an inner arm and fragments near 15 kpc. The [HELGA VI preprint](https://arxiv.org/abs/1306.2913) gives 10.5 and 15.5 kpc for the two rings.
* **M33** has no grand design. Many short, open arms cross the disc. The older light is smoother. [PHATTER V](https://arxiv.org/pdf/2308.11618#page=10) describes a weak bar and two arms in the older stars.
* **The LMC** has a displaced bar inside a large disc and one strong arm in the north. Its young stars lie in separate groups. Dust and crowding hide many stars of 30 Doradus from Gaia, so that region stands out by its warm dust instead.
* **The SMC** runs from north-east to south-west. Its young stars continue into the Wing, towards the LMC. The older stars form a rounder body.

The balance between the planes, the colours and the brightness of single points are display choices.

## Four regions in the atlas

The app intersects each chosen ICRS direction with its host's reference plane. The angles below reproduce that placement in degrees. Each region is extended and different wavelengths can give different centres. For example, the NGC 604 target lies about 15 arcseconds from the [mid-infrared position in SIMBAD](https://simbad.cds.unistra.fr/simbad/sim-id?Ident=NGC+604). The modelled warp can shift the apparent centre further. The boundary, depth and colours are model choices.

| Target | Right ascension | Declination | Feature represented |
| --- | ---: | ---: | --- |
| NGC 206 in M31 | 10.140833 | +40.739444 | [An elongated OB association with a clearing in the dust](https://arxiv.org/pdf/1002.4555#page=3) |
| NGC 604 in M33 | 23.638333 | +30.784722 | [Several cavities near hot stars](https://esawebb.org/images/weic2407a/) |
| R136 in 30 Doradus, LMC | 84.676667 | -69.100833 | [A compact group beside an open cavity](https://esawebb.org/images/weic2212a/) |
| NGC 346 in the SMC | 14.771250 | -72.175833 | [Curved ridges and a fan of gas](https://esawebb.org/images/weic2324a/) |

The [PHANGS Webb views of other spiral galaxies](https://esawebb.org/news/weic2403/) also illustrate how bright cavities meet denser dust. In the standard profile a texel spans about 25 to 56 parsecs across these four atlases. The pixels of the measurements span 25 to 57 parsecs, and sparse areas are averaged over more. Individual filaments remain unresolved.

### Resolving the two Magellanic regions

The atlas centres above remain fixed. For the stellar detail, each published direction from the Sun intersects the modelled warp. The resulting depths and the scatter within each group are illustrative. The points of these two groups are generated. They sample light and do not identify individual catalogued stars. Gaia cannot separate the stars at the centre of either cluster.

* **R136 and 30 Doradus.** [Doran et al. (2013), section 2 and table 9](https://arxiv.org/pdf/1308.3412#page=3) centre their census on R136a1 at 05h 38m 42.39s, −69° 06′ 02.91″. Their apertures guide the broader distribution out to 150 pc. The model puts the most concentrated group inside 2 pc. [Sabbi et al. (2012), figures 2 to 5](https://arxiv.org/pdf/1208.3103#page=4) identify a second, more diffuse concentration to the north-east within about 5.4 pc in projection. A short extension along the local north-east tangent represents that structure. Its precise shape is a model choice.
* **NGC 346.** The 15 young groups follow the J2000 centres and adopted radii of Sc 1 to 15 in [Sabbi et al. (2007), table 3](https://arxiv.org/pdf/astro-ph/0609330#page=38). Their positions trace the north-west to south-east chain and the north-eastern branch. Sc 16 belongs to an older population and is omitted from this sample. The [Hubble photometric centre](https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2022/09/STScI-01GCERWCK95A9PNBVXZY3AR4C2.pdf#page=9) used for a close camera check is at 14.7706984°, −72.1775412°.

The projected bearing from Sc 6 to Sc 12 is 129.6° east of north. The bearing from Sc 1 to Sc 15 is 36.6°. Both follow from the tabulated positions. These describe the layout of the young groups.

The kinematic measurements constrain projected rotation. For R136, [Hénault-Brunet et al. (2012), section 3](https://pure.uva.nl/ws/files/1563352/131311_VLT_FLAMES_VI.pdf#page=3) find axis position angles of 57° ± 15°, 44° ± 18° and 36° ± 14° for three different rotation models. For NGC 346, [Zeidler et al. (2022), section 4](https://arxiv.org/pdf/2209.03237#page=6) find 151° ± 23° in a single-component fit and 134° ± 10° for the more clearly rotating velocity group. Neither study fixes a unique three-dimensional inclination. The scene uses the observed locations of the stars and groups to orient the light. It assigns no disc tilt or rotation to either cluster.

### Roman reference field

[NASA's Roman WFI programme 1006 image](https://science.nasa.gov/asset/roman/large-magellanic-cloud/), released on 7 December 2026, shows the LMC bar at 05h 26m 41.19s, −69° 11′ 09.15″. R136a1 is 1.073° from that centre, beyond half the diagonal of the 1.6° by 1.0° image. The [variable-star observations](https://science.nasa.gov/missions/roman-space-telescope/nasas-roman-captures-oddball-stars-blinking-in-large-magellanic-cloud/) provide context for that field. The reconstruction contains no Roman pixels or light curves.

NASA assigned display colours to the filters, from F062 in blue to F213 in red. In the scene, warm and cool tones distinguish older and younger populations. Neither the colours nor the brightness reproduce calibrated photometry.

The [Gaia DR3 red clump analysis, section 5.1](https://arxiv.org/pdf/2410.18182#page=9) gives a projected bar angle of 121.26° ± 0.21° east of north and an axis ratio of 0.54. The packed map is independent of that fit. The map test checks that its bar has the same direction within 12°. The apparent axis depends on the level and the aperture.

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

Each companion has a projected Plummer profile with an assumed depth. The synthetic stars share its axes and have a broader outer component. The model omits tidal streams. Sagittarius Dwarf is a disrupting satellite with a [central V-band surface brightness of about 25.2 magnitudes per square arcsecond](https://arxiv.org/pdf/1204.1562#page=101). The Milky Way's disc at the Sun, seen face on, has [about 23.5 magnitudes](https://arxiv.org/abs/astro-ph/0608193). The dwarf therefore has about one fifth of the disc's V-band flux per square arcsecond. The scene retains its large angular extent and limits the apparent size of individual giants. Beside the disc the diffuse light stays faint. It is exposed for longer only in a close view whose centre ray crosses its projected half-light ellipse, according to the distance in half-light radii. Display brightness is uncalibrated. Sagittarius A* is the separate black hole at the Milky Way's centre.
