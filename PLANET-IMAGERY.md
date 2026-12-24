# Planet and moon imagery

This is the technical companion to [Exploring the Solar System](PLANETS.md). It records the local WebP maps, their limits and how to keep landmarks in place. The [credits](THIRD_PARTY_LICENSES.md) and [space layer notes](vendor-media/space/CREDITS.txt) describe the source families. Some archives contain several versions of a mosaic. The links identify matching products or mission references. Only a recorded conversion or matching input hash establishes the exact source file.

## Three priorities for close views

1. **Keep the terrain fixed under the action.** Anchor vents to mapped sites, preserve the facing hemispheres of locked pairs and give irregular moons one complete surface. A camera approaching from a different side should find the same features. Check Io against Jupiter and the shadows along the south pole of Enceladus.
2. **Hide joins without adding terrain.** Seven moons have parts that no camera has seen. Their boundary can cross the centre of the disc as the viewpoint turns. These parts show [one plain tone](#ground-that-no-camera-has-seen) and the picture fades in over 6 degrees. Check Mimas and Deimos at the longitude wrap before softening any other area.
3. **Keep the weather recognisable as it moves.** Give the cloud belts slight relative motion and preserve Jupiter's oval. The hood on Uranus and the spots and clouds on Neptune are measured. Never draw others over them.

A fair comparison repeats the same camera pose, simulation time, exposure, field of view, viewport and device pixel ratio.

## Map inventory

`P` means `assets/planets`, `M` means `assets/planets/moons` and `S` means `vendor-media/space`. Dimensions refer to the files before any device limits. The legacy Jupiter alternative appears in this inventory for traceability. The release uses OPAL at both resolutions. This inventory excludes stellar maps and procedurally generated effects.

The [IAU Gazetteer](https://planetarynames.wr.usgs.gov/TargetCoordinates) specifies which way longitudes increase. In the table, E and W denote positive east and west. The number gives the fraction of the image width at longitude zero. A question mark flags a weaker registration or uncertain projection. Clouds have no fixed surface landmarks.

To reproduce the edge test, decode each image to RGB with Pillow and convert to eight bit `L`. Exclude `floor(height / 12)` rows from each pole. Average the absolute difference between the first and last column over the remaining rows. Compare it with the average over all adjacent horizontal pairs inside the same strip. Differences are in encoded levels out of 255. A smooth area can give a large ratio even when the absolute change is invisible. Packed channels carry unrelated quantities.

| Local file | Pixels | Edge / interior | Meridian | Origin and interpretation |
| --- | ---: | ---: | --- | --- |
| `P/mercury-4k.webp` | 4096 × 2048 | 18.52 / 16.87 | W .5 | [Solar System Scope](https://www.solarsystemscope.com/textures/), MESSENGER, reduced from 8K |
| `P/venus-uvi-1k.webp` | 1024 × 512 | 0.11 / 0.12 | Clouds | [Akatsuki UVI](#maps-of-venus), ten ultraviolet images from 19 to 23 February 2018, joined |
| `P/venus-magellan-4k.webp` | 4096 × 2048 | 11.42 / 10.04 | E .5 | [Magellan radar](#maps-of-venus) with simulated colour, loaded on request |
| `P/mars-4k.webp` | 4096 × 2048 | 3.04 / 2.32 | E .5 | Solar System Scope, Viking colour reference, fixed polar ice |
| `P/jupiter-4k.webp` | 4096 × 2048 | 6.22 / 1.96 | Weather | [Hubble OPAL 2019](https://esahubble.org/images/heic1914b/) with polar fill based on Cassini |
| `P/jupiter-cassini-4k.webp` | 4096 × 2048 | 2.93 / 1.84 | W 0 | [Cassini and Juno, processed by Björn Jónsson](https://www.planetary.org/space-images/merged-cassini-and-juno), second view of Jupiter, planetographic latitudes |
| `P/jupiter-cassini-2k.webp` | 2048 × 1024 | 3.39 / 2.14 | W 0 | Same source, for low-power devices |
| `P/mars-relief.webp` | 2048 × 1040 | packed | E .5 | [MOLA MEGDR 2.0](https://pds-geosciences.wustl.edu/missions/mgs/megdr.html), height above the areoid |
| `P/moon-relief.webp` | 2048 × 1040 | packed | E .5 | [LOLA in the CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/), height above 1,737.4 km |
| `P/saturn-4k.webp` | 4096 × 2048 | 0.82 / 0.14 | Weather | Solar System Scope, Cassini colour reference |
| `P/saturn-rings.bin` | 4096 steps | none | Radius | [Cassini UVIS and Voyager](#rings-of-saturn), measured opacity and brightness from 74,000 to 140,700 km |
| `P/uranus-opal-1k.webp` | 1024 × 512 | 0.05 / 0.04 | Weather | [Hubble OPAL](https://archive.stsci.edu/hlsp/opal), October 2026, measured north of about 11° N, [filled further south](#hubble-maps-of-uranus-and-neptune) |
| `P/neptune-opal-1k.webp` | 1024 × 512 | 0.08 / 0.07 | Weather | [Hubble OPAL](#hubble-maps-of-uranus-and-neptune), 28 September 2019 |
| `S/earth-day.webp` | 4096 × 2048 | 0.62 / 1.83 | E .5 | [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/), Terra MODIS, August 2004 |
| `S/earth-day-2k.webp` | 2048 × 1024 | 0.68 / 2.24 | E .5 | Reduced daylight mosaic, colours averaged in linear light |
| `S/earth-clouds-20260320.webp` | 4096 × 2048 | 13.28 / 8.84 | E .5 | [VIIRS cloud optical thickness](https://doi.org/10.5067/VIIRS/CLDPROP_L2_VIIRS_NOAA20.011), NOAA-20, mainly 20 March 2026, as cloud reflectance. See [Earth clouds](#earth-clouds) |
| `S/earth-clouds-20260320-2k.webp` | 2048 × 1024 | 17.63 / 13.53 | E .5 | The same map at half size for the lean profile and the size comparison |
| `S/earth-day-256.webp`, `S/earth-clouds-20260320-256.webp` | 256 × 128 | 2.23 / 4.98, 24.31 / 21.27 | E .5 | Both 2K maps reduced for a small Earth in the size comparisons |
| `S/earth-night.webp` | 4096 × 2048 | 0.03 / 0.97 | E .5 | [Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), Suomi NPP VIIRS, 2016, greyscale |
| `S/earth-water.webp` | 4096 × 2048 | 0.52 / 1.66 | E .5 | [Natural Earth](https://www.naturalearthdata.com/downloads/10m-physical-vectors/), land and lakes, 16 samples per texel |
| `S/earth-surface.webp` | 4096 × 2048 | packed | E .5 | Night lights, water and [ETOPO1](https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.html) ice surface elevation |
| `S/earth-surface-2k.webp` | 2048 × 1024 | packed | E .5 | Reduced packed map for the Earth sequence |
| `S/moon.webp` | 2048 × 1024 | 6.26 / 5.37 | E .5 | [LRO CGI Moon Kit 4720](https://science.nasa.gov/svs/cgi-moon-kit/), LROC WAC colour, reconstructed polar areas |
| `S/moon-height.webp` | 2048 × 1024 | 2.96 / 2.34 | E .5 | Same kit, LOLA laser altimetry converted to eight bits |
| `S/jupiter-opal-2k.webp` | 2048 × 1024 | 4.79 / 2.12 | Weather | Local downsample of the credited 4K map, same orientation |
| `media/space/jupiter.webp` | 2048 × 1024 | 4.79 / 2.12 | Weather | Public alias of `S/jupiter-opal-2k.webp`. The uncredited earlier alternative is excluded. |
| `M/phobos.webp` | 1536 × 768 | 11.79 / 9.75 | W .5 | [Phil Stooke, PDS and USGS](https://astrogeology.usgs.gov/search/map/phobos_viking_global_mosaic_5m), Viking composite |
| `M/deimos.webp` | 1024 × 512 | 5.71 / 1.97 | W .5? | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Mars%20-%20Deimos), two named craters, a gap in the north in one plain tone |
| `M/ceres.webp` | 1024 × 512 | 19.57 / 18.61 | E .5? | [Dawn PIA20354](https://science.nasa.gov/photojournal/colorized-map-of-ceres-mercator-projection/), converted to greyscale |
| `M/io.webp` | 2048 × 1024 | 5.66 / 2.49 | W .5 | [USGS Voyager and Galileo](https://astrogeology.usgs.gov/search/map/io_voyager_galileo_ssi_global_mosaic_1km), colour mosaic |
| `M/europa.webp` | 2048 × 1024 | 7.86 / 7.45 | W 0 | [Seek9750, Wikimedia Commons](https://commons.wikimedia.org/wiki/File%3AMoon_Europa_color_map.jpg), contributor declares CC0 |
| `M/ganymede.webp` | 2048 × 1024 | 12.69 / 6.05 | W 0 | [USGS Voyager and Galileo SSI](https://astrogeology.usgs.gov/search/map/ganymede_voyager_galileo_ssi_color_global_mosaic_1_4km), uneven resolution |
| `M/callisto.webp` | 2048 × 1024 | 13.49 / 6.64 | W 0 | [USGS Galileo and Voyager](https://astrogeology.usgs.gov/search/map/callisto_galileo_voyager_global_mosaic_1km), global mosaic |
| `M/mimas.webp` | 2048 × 1024 | 47.67 / 11.20 | W 0 | [Cassini PIA18437](https://science.nasa.gov/photojournal/color-maps-of-mimas-2014/), enhanced colour |
| `M/enceladus.webp` | 2048 × 1024 | 46.40 / 36.66 | W 0 | [Cassini PIA18435](https://science.nasa.gov/photojournal/color-maps-of-enceladus-2014/), enhanced colour |
| `M/tethys.webp` | 2048 × 1024 | 24.31 / 28.39 | W 0 | [Cassini PIA18439](https://science.nasa.gov/photojournal/color-maps-of-tethys-2014/), enhanced colour |
| `M/dione.webp` | 2048 × 1024 | 14.50 / 18.69 | W 0 | [Cassini PIA18434](https://science.nasa.gov/photojournal/color-maps-of-dione-2014/), enhanced colour |
| `M/rhea.webp` | 2048 × 1024 | 35.43 / 28.27 | W 0? | [Cassini PIA18438](https://science.nasa.gov/photojournal/color-maps-of-rhea-2014/), enhanced colour |
| `M/titan.webp` | 2048 × 1024 | 0.93 / 0.08 | W 0 | [Cassini PIA19658](https://science.nasa.gov/photojournal/titan-global-map-june-2015/), ISS near infrared surface beneath simulated haze |
| `M/iapetus.webp` | 2048 × 1024 | 10.34 / 10.68 | W 0 | [Cassini PIA18436](https://science.nasa.gov/photojournal/color-maps-of-iapetus-2014/), enhanced colour |
| `M/miranda.webp` | 1024 × 512 | 3.43 / 1.56 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Miranda), unseen north in one plain tone |
| `M/ariel.webp` | 1024 × 512 | 0.63 / 0.67 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Ariel), unseen north in one plain tone |
| `M/umbriel.webp` | 1024 × 512 | 2.53 / 0.28 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Umbriel), unseen north in one plain tone |
| `M/titania.webp` | 1024 × 512 | 2.33 / 0.99 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Titania), unseen north in one plain tone |
| `M/oberon.webp` | 1024 × 512 | 2.49 / 1.09 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Oberon), unseen north in one plain tone |
| `M/triton.webp` | 2048 × 1024 | 7.77 / 2.54 | E .5 | [Voyager 2 PIA18668](https://science.nasa.gov/photojournal/map-of-triton/), 1989 encounter mosaic, unseen north in one plain tone |
| `M/pluto.webp` | 2048 × 1024 | 6.58 / 5.34 | E 0 | [New Horizons colour mosaic](https://science.nasa.gov/resource/pluto-global-color-map/), MVIC |
| `M/charon.webp` | 2048 × 1024 | 1.89 / 1.31 | E .5 | [New Horizons cylindrical mosaic](https://science.nasa.gov/photojournal/global-map-of-plutos-moon-charon/), most detail facing Pluto |

## Register a landmark

Treat the north edge of the decoded image as zero. For a simple cylindrical grid, use `u = fract(u0 + east / 360)` or `u = fract(u0 - west / 360)`, then `vImg = 0.5 - latitude / 180`. On the scene's sphere, `uv.y = 1 - vImg`. For example, Pillan is 12.34° south and 243.25° west on a map with a central zero meridian. The centre falls near `(0.82431, 0.56856)` in image coordinates. The former `(0.755, 0.768)` would place it 48.24° south.

These are checks on image registration. Planetographic and planetocentric latitudes differ on flattened bodies. Use the source convention when transferring a measured point. A spherical approximation and a deformed mesh cannot locate a landing site precisely.

### Independent checks

For bodies with named craters, take up to the 100 largest entries in the Gazetteer, using [JPL satellite radii](https://ssd.jpl.nasa.gov/sats/phys_par/) and [planet radii](https://ssd.jpl.nasa.gov/planets/phys_par.html). Estimate a rim radius in pixels as `diameter × imageHeight / (2 × π × bodyRadius)`. Discard radii below 1.6 pixels and sites where twice the radius reaches 87° latitude. Compare the brightness changes near the rim with those further out on 24 radial lines, dividing horizontal offsets by `max(0.13, cos(latitude))`. Test both longitude directions at 30° intervals. Relief, illumination and the choice of craters affect this test. It gives a coarse orientation check.

To repeat the ranking, take eight bit greyscale samples A to E at 0.48, 0.80, 1.05, 1.38 and 1.72 times the rim radius. Truncate pixel positions to integers and wrap longitude. Average each expression below across the 24 directions. For each crater, subtract the median score across the 24 candidate orientations, then divide by the larger of 0.3 and the population standard deviation of those scores. Rank orientations by the mean across craters.

```text
rim   = mean(0.6 × abs(A − C) + abs(B − C) + 0.4 × abs(A − B))
outer = mean(0.4 × abs(C − D) + 0.9 × abs(D − E) + 0.7 × abs(C − E))
score = ln(1 + rim) − 0.36 × ln(1 + outer)
```

* A central zero meridian gave the strongest response for Mars (100 craters), Mercury (99), the Moon (99), Phobos (14), Ariel (17), Miranda (7), Oberon (9), Titania (15), Umbriel (13) and Charon (7). Deimos has just two usable craters. Map it once around the mesh without tiling or clamping either pole into a broad band.
* A zero meridian at the edge gave the strongest response for Europa (10), Ganymede (98), Callisto (98), Dione (72), Rhea (81, weak) and Pluto (17). Check [Herschel on Mimas](https://planetarynames.wr.usgs.gov/Feature/2478), [Odysseus on Tethys](https://planetarynames.wr.usgs.gov/Feature/4406) and [Engelier on Iapetus](https://planetarynames.wr.usgs.gov/Feature/14463) near columns 1412, 1315 and 542 respectively. Rhea is also brighter near 90° west than at 270° west, consistent with the leading hemisphere described by the Cassini team. The Titan map places 180° west in the middle.
* On Ceres, 97 craters favour a central zero meridian. [Occator](https://planetarynames.wr.usgs.gov/Feature/15341) projects near pixel (169, 200), close to bright deposits at (177, 201). NASA labels PIA20354 as Mercator. For 45 craters outside the inner 25° of latitude, simple cylindrical sampling scored higher than Mercator grids cut at 70° through 88° in steps of 2°. The reprojection history remains uncertain, particularly near the poles.
* The [Lunar and Planetary Institute](https://www.lpi.usra.edu/icy_moons/neptune/triton/) specifies 180° west on the left of the Triton map and 180° east on the right. This places all 12 named craters checked in the sharper Voyager coverage. Only one met the rim size and latitude criteria. [Mahilani](https://planetarynames.wr.usgs.gov/Feature/3590) and [Hili](https://planetarynames.wr.usgs.gov/Feature/2504) fall near (0.49861, 0.78056) and (0.59722, 0.81667). The [Voyager plumes](https://science.nasa.gov/photojournal/tritons-volcanic-plumes/) document past activity. Keep the chosen camera hemisphere separate from the moon's orbital phase.

### Surface activity

Use named feature centres for Io. An active vent may be displaced from the centre of a named depression. [Galileo observed changes near Pillan](https://science.nasa.gov/photojournal/changes-at-pillan-patera/). The brightness and timing of eruptions are illustrative.

| Feature | Latitude | West longitude | u | vImg |
| --- | ---: | ---: | ---: | ---: |
| [Pele](https://planetarynames.wr.usgs.gov/Feature/4638) | 18.71° S | 255.28° | 0.79089 | 0.60394 |
| [Pillan Patera](https://planetarynames.wr.usgs.gov/Feature/4729) | 12.34° S | 243.25° | 0.82431 | 0.56856 |
| [Prometheus](https://planetarynames.wr.usgs.gov/Feature/4836) | 1.52° S | 153.94° | 0.07239 | 0.50844 |
| [Tvashtar Paterae](https://planetarynames.wr.usgs.gov/Feature/14131) | 62.76° N | 123.53° | 0.15686 | 0.15133 |
| [Loki Patera](https://planetarynames.wr.usgs.gov/Feature/3459) | 12.97° N | 308.80° | 0.64222 | 0.42794 |

For Enceladus, [Porco, DiNino and Nimmo, Table 2](https://doi.org/10.1088/0004-6256/148/3/45) locates sources along the [four south polar fractures](https://science.nasa.gov/photojournal/enceladus-jet-sources/). The paper uses planetocentric latitudes and west longitudes in the Voyager frame, which differs by 3.5° from the 2011 IAU system. Keep the frame with the coordinates. The small scene sample covers Alexandria (90), Cairo (21, 02), Baghdad (34, 49) and Damascus (74).

As a registration check, average `(G + B) / 2 - R` in a 5 × 5 neighbourhood at each of the 93 source locations triangulated from multiple sequences. Round both scaled image coordinates down to locate the centre pixel. The mean is 18.32 levels with west longitude and zero at the map edge, 13.52 when shifted by half a turn, 14.34 when mirrored, and 13.84 with both changes. Shifts of 3.5° in either direction score 17.64 and 16.82. This favours the broad association with the blue fractures. It cannot resolve the datum or the position of an individual opening.

Keep Europa separate. [Hubble reported possible plumes](https://science.nasa.gov/missions/hubble/hubble-spots-possible-water-plumes-erupting-on-jupiters-moon-europa/). [Webb detected none during its visit](https://science.nasa.gov/missions/webb/nasas-webb-finds-carbon-source-on-surface-of-jupiters-moon-europa/). Any intermittent activity in this scene is conjectural.

## Hubble maps of Uranus and Neptune

[The conversion script](scripts/pack-ice-giants.mjs) builds both maps from the measured reflectance and checks the hash of every input. No spot, streak, band or cap is drawn by hand.

| | Uranus | Neptune |
| --- | --- | --- |
| Observed | 19 October 2026, 00:50 to 15:33 UT, first rotation of the 2026 campaign | 28 September 2019, 07:33 to 22:14 UT, first rotation of the 2019 campaign |
| Input, [OPAL](https://archive.stsci.edu/hlsp/opal) v1, WFC3/UVIS | `hlsp_opal_hst_wfc3-uvis_uranus-2026a_{f657n,f547m,f467m}_v1_globalmap.fits` | `hlsp_opal_hst_wfc3-uvis_neptune-2019a_{f657n,f547m,f467m}_v1_globalmap.fits` |
| Scale to I/F | 0.00437, 0.00280, 0.00315 | 0.00414, 0.00256, 0.00490 |
| Input SHA256 | `17ef070fe2844f3d798a4a415dd5c7ba8139f86d5343ee850bcc4c27259c244f`, `93559b39bd23aa3cd83b3e44a598920fbc92ed45182097cdf6c5ba10889524e4`, `bb7116fe19d16e9fd7d05a7a3268022d99a9bade4afc462f2181d217065ae381` | `693076b3ad871c843e66bc9522de628285d95861a90c29eb9bf2f2c7dcb81881`, `9637b70b1860c24728f48298108fe6cdf9297eb82dd8c463ccbc7adfb2587870`, `f5f6d55971b074e5490af9321e5b2cb814971dffb2b61c742ae7f79dde366245` |
| Output | `uranus-opal-1k.webp`, 1024 × 512, 50,154 bytes, lossless | `neptune-opal-1k.webp`, 1024 × 512, 85,296 bytes, lossless |
| Output SHA256 | `e9d9f71cf663af83a9d846617923d7cc39f809a1f9cb2c23ef9b68fa8748a546` | `a86c5355fa46cad71f62c37e63f28c6c2006a1cba46b14171a46242ce59540da` |
| Latitude below Hubble, fitted from the outline | 74° N | 23° S |
| Measured share of the surface | 43 per cent | 81 per cent |
| Measured and reconstructed | Measured north of about 11° N, fading out by 2° N. Reconstructed further south | Measured south of about 32° to 40° N, depending on longitude. Reconstructed further north |
| Mean RGB at 60° to 80° N, near the equator, at 60° to 80° S | (193, 218, 224), (152, 206, 223), (152, 206, 223) | (138, 188, 212), (139, 196, 225), (151, 199, 224) |

* **Grid.** Simple cylindrical, two pixels per degree, planetographic latitude from 90° N in the first row, longitude over the full circle. The readme says that this oversamples the data. The map in the app follows the reduced latitude of the flattened sphere in the scene. The largest difference is below 0.7°.
* **Direction of longitude.** The 2026 readme for Uranus places 0° at the right edge with longitude increasing to the left. The maps themselves disagree. Between the two rotations the outline of the data moves 32° to the right. The time between them and a rotation period of 17.24 hours predict 32.6° in the direction of increasing east longitude. East therefore runs to the right, as the 2014 readme says, and the map is not mirrored. The same test on Neptune gives 165° against a predicted 164.9°. The zero meridian itself has not been tested. It has no effect in the scene, where the starting longitude is staged.
* **Colour.** Three filters at 657, 545 and 468 nm stand in for a full spectrum. Following [Irwin and colleagues](https://doi.org/10.1093/mnras/stad3761), a reference spectrum is multiplied by the ratio measured at each filter, with a straight line between the filters and constant values beyond them. The reference here is the published full disc albedo of the planet by [Karkoschka](https://doi.org/10.17189/2bp8-k793), one column per planet for 1995 from 380 to 780 nm. The [CIE 1931 observer](https://doi.org/10.25039/CIE.DS.xvudnb9b) and [daylight D65](https://doi.org/10.25039/CIE.DS.hjfjmt59) then give linear sRGB with the primaries of the [W3C description](https://www.w3.org/Graphics/Color/sRGB). D65 is a choice. It makes a white reflector in sunlight appear white. Filter positions and widths come from the [WFC3 handbook](https://hst-docs.stsci.edu/wfc3ihb/chapter-6-uvis-imaging-with-wfc3/6-5-uvis-spectral-elements), Table 6.2. The whole step is one 3 × 3 matrix. Contrast and saturation are left alone.
* **Edges of the exposures.** The maps join four exposures. The source divides out the limb darkening with a Minnaert law, exponents 0.57, 0.80 and 0.85 from red to blue for Uranus, 0.50, 0.80 and 0.88 for Neptune. A small error remains near the edge of each exposure. The script measures it by emission angle and latitude and divides it out. It keeps the values up to 63° from the point below Hubble and lets them fade out by 72°.
* **Reconstruction.** In partly seen rows the gap takes the zonal value of that row without its bright clouds. Beyond the last such row the map repeats the mean of the nearest six degrees of latitude. It is a neutral filling and no claim about the hidden hemisphere.
* **Contrast.** The pattern of the map is measured, its strength on screen is a choice for the display. [The scene](src/scene-solar.js) keeps the mean colour and multiplies every departure from it by one factor, 1.5 for Uranus and 2 for Neptune, in linear light and equally for red, green and blue. Positions and shapes stay as measured. The files hold the measured values without this factor. The panels and the captions of saved pictures name it.
* **Exposure.** The tone curve of the film bleaches bright colours. One constant gain per colour makes up for it, (0.846, 0.972, 1.055) for Uranus and (0.928, 0.982, 1.085) for Neptune. They were chosen so that the mean colour at about 60 per cent of full light reaches the screen with the hue of the file. Brighter parts come out slightly paler, darker parts slightly more saturated.
* **Light.** The scene puts the Minnaert law of the source back once, in place of its general limb darkening. That law was measured near full phase, and the script trusts it up to 63° from the point below Hubble. The scene holds its limb term at that value further out. Towards the terminator the colour difference fades. In light from the side the measured exponents below one would brighten the sunlit limb and bleach it. Between phase angles of about 14° and 44° the scene therefore changes to an exponent of 1.1 for all three colours, which darkens the limb softly. The phase angle is taken once at the centre of the planet, so the whole disc follows one law even from close by. No measurement of the ice giants at such angles stands behind this value.
* **Weather on Neptune.** The dark spot near 19° N, its bright companion clouds and the clouds further south are the ones Hubble saw on that day. The two OPAL maps of 2026 no longer show that spot, and their clouds lie elsewhere. The map is a dated record and not the view of today.
* **Season.** Local north points 82.2° away from the pole of the ecliptic, and the planet, its rings and its moons turn clockwise about it. This equals the listed tilt of 97.8°. The direction of the axis around the ecliptic is staged. It puts the Sun 58° north of the equator, so the mapped hemisphere faces the light. In October 2026 the Sun stood close to the 74° measured for Hubble in these maps, since the Sun and Earth are never more than about 3° apart as seen from Uranus. The smaller angle keeps all five large moons in view on the flyby. Their positions along their orbits are staged as well.
* **Moons of Uranus.** Voyager 2 mapped the southern halves in 1986, when the Sun stood over them. In this scene it stands over the north. Each moon therefore opens from the noon meridian, 8° south of its equator, at a phase angle of 65° to 71°. The centre of the disc is lit. How much of the real terrain is in sunlight depends on the place of the moon in its orbit: between none and a third of the disc, about a fifth on average. No other view of the lit side shows much more. The rest is the smooth filling, and the cards say so.
* **Tilt of Neptune.** The axis leans 28.3° from the pole of the ecliptic, as in the [NASA fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/neptunefact.html). Its direction around the ecliptic and the starting longitude of the clouds are staged.

## Maps of Venus

[The conversion script](scripts/pack-venus.mjs) builds both maps, checks the hash of every input and reads the source format with [a small HDF5 reader](scripts/hdf5.mjs). No cloud is drawn by hand.

| | Clouds | Surface |
| --- | --- | --- |
| Observed | 19 February 2018, 10:04 UT, to 23 February 2018, 18:04 UT, by the ultraviolet imager UVI on Akatsuki at 365 nm | By the radar of Magellan, 1990 to 1992 |
| Input | [Longitude and latitude maps v1.1](https://doi.org/10.17597/isas.darts/vco-00016), volume `vcouvi_7008`, orbit 74, ten files. The script lists their names, address and SHA256 | [C3-MDIR synthetic colour mosaic, 4641 m](https://astrogeology.usgs.gov/search/map/venus_magellan_global_c3_mdir_synthetic_color_mosaic_4641m), SHA256 `6bfcd1ccaa79bad8b6d6943a86b6c77b65c7cf48a6ecbf900e429e334f584f43` |
| Grid | 2880 × 1440, 0.125° per pixel, clouds assumed at 70 km | 8192 × 4096, planetocentric, 180° W to 180° E |
| Output | `venus-uvi-1k.webp`, 1024 × 512, 43,954 bytes, lossless | `venus-magellan-4k.webp`, 4096 × 2048, 2,119,992 bytes, quality 80 |
| Output SHA256 | `a85f695143bdf0a6f0ec2900bf4f59defb63ed98353ca5c5d6eb9cb93c9abcb5` | `6a8012642603f39be0331762e3f88635d593f2fc8fc4c885da4a52fe3d183873` |
| Class | Reconstruction from measured images | Measurement in simulated colour |
| Limits | Rows are complete from 65.6° N to 54.8° S. Measured share 87.5 per cent of the surface | About 2.9 per cent of the surface has no radar data and is filled in the source, mostly near the south pole |

* **Light over the disc.** The flattening is purely empirical. One least squares fit to the ten images splits the logarithm of the radiance into a level for each image, a curve over the angle of the Sun, a curve over the viewing angle and a mean profile over latitude. The first three are divided out. The profile stays, so the bright collars near the poles remain. The curve for the Sun falls to 0.76 at 50° and 0.43 at 70°. The curve for the view rises to 1.16 near 50°. No published phase law is used. The phase angle fell from 52° to 27° during the sequence.
* **Moving clouds.** Each image is shifted westwards against the one before. The shift is the one with the best correlation between 40° N and 40° S. It came to between 70 and 77 degrees a day, 72.9 on average, which is one turn in 4.94 days. The correlations lie between 0.25 and 0.57, since the clouds also change. The whole planet moves as one here. Winds at higher latitudes differ.
* **Joins.** Broad brightness fades slowly from one image to the next, fine structure changes over quickly. Two images from 22 February miss part of the south. Their weight falls to zero towards that edge. The result shows real clouds, but no single moment, because neighbouring regions were seen up to 4.3 days apart.
* **Poles.** Trust in the data ends between 62° and 72° N and between 52° and 62° S. Beyond that the map repeats the mean of the nearest five degrees of latitude. The filling hides the real polar vortices and makes no claim about them.
* **Detail.** The disc measured 158 camera pixels across in the first image and 312 in the last. One pixel at the centre of the disc therefore covered between 0.73° and 0.37°.
* **Two cloud views from one file.** The map holds ratios to the mean in grey, 0.45 at the mean in linear light. The ultraviolet view shows these ratios around a brightness of 0.348, the geometric albedo near 360 nm listed by [Mallama and colleagues](https://arxiv.org/abs/1609.05048), Table 7. It raises the contrast 1.7 times, since the tone curve of the film would otherwise flatten the pattern. The panel says so. Ultraviolet has no visible colour, so this view is grey.
* **Natural colour.** The albedos of the same table from 360 to 748 nm, joined by straight lines, give linear sRGB (0.701, 0.690, 0.649) at full phase with daylight D65 as white. Venus reddens away from full phase. The phase curves in Tables A-2.2 and A-2.3 of the paper change this to (0.687, 0.682, 0.588) at 42°, the phase angle of the opening view, a pale cream of about (216, 215, 202) in eight bits. The green stays at its value for full phase. Their value for the I band is left out, since the paper calls it rather uncertain. Constant gains of (1.465, 1.461, 1.396) set the exposure and make up for the tone curve of the film.
* **Natural contrast.** The real clouds are nearly featureless in visible light. The view shows more than the eye would see. In the scene the clouds keep 0.50, 0.54 and 0.90 of their ultraviolet contrast in red, green and blue. The tone curve flattens bright tones, so about a third arrives on screen (0.33, 0.36 and 0.68, or 0.37 in luminance, calculated over the lit disc of the opening view). These shares are a choice for the display and no measurement. The larger share in blue follows the unknown absorber, whose band runs from the ultraviolet to about 0.5 µm according to [Pérez-Hoyos and colleagues](https://arxiv.org/abs/1801.03820). It makes darker clouds slightly yellower.
* **Limb of the natural view.** The same paper fitted a Minnaert law to spectra from the second flyby of MESSENGER, seen at a phase angle close to 90°. Its exponent lies between 1.35 and 1.40 above 0.5 µm and falls to 1.05 where the absorber dominates. The scene uses 1.36 for all three colours. The true value for blue probably lies lower, but the text gives none, and an estimate would tint the limb without a source. The authors limit the law to the geometry of that flyby. The thin bright haze along the limb, which reaches about 8° past the terminator, comes from the common atmosphere of the scene. It is an illustration of the extended cusps of Venus and follows no measurement.
* **Radar.** The surface view shows how strongly the ground returned the radar signal. The source page says that its colour simulates the surface of Venus. Radar brings its own light. The scene therefore draws the map evenly lit, without a night side, haze or shadows. Towards the limb the brightness falls to 62 per cent. This soft edge only makes the disc read as a globe and follows no measurement. Bright rectangular patches and strips north of about 60° N, a few dark blocks in the south and an even area near the south pole belong to the source. The starting longitude is staged, and the ground stands still because it turns once in 243 days.
* **Gaps of the radar map.** The coloured mosaic has no empty pixel, and its page does not say how its gaps were filled. The [grey C3-MDIR mosaic at 2025 m](https://planetarymaps.usgs.gov/mosaic/Venus_Magellan_C3-MDIR_Global_Mosaic_2025m.tif) from the same radar images keeps them as pixels of value 0. Weighted by area they cover 2.86 per cent of the surface. South of 80° S they take 69.6 per cent of the ground, north of 80° N 21.0 per cent and between 70° and 80° N 7.6 per cent. Elsewhere they are narrow strips of 1 to 5 per cent. A very dark measured pixel could also hold the value 0. In blocks of 8 × 8 pixels, about 16 km wide, that are empty throughout, the share is 2.02 per cent. The file of 176,335,453 bytes, SHA256 `833d5368564b626a787b6d0a2b2432a0afaa89f72d4b46e5221a19b3a01ec380`, served this count only and is not part of the project.

## Rings of Saturn

`assets/planets/saturn-rings.bin` holds two measurements for each of 4,096 steps in radius. A step is 16.3 km wide. The rings are a **measurement** for the light they hold back and for their brightness at the angles of the two Voyager profiles. [A light law](src/saturn-rings.js) continues the brightness to every other angle.

| Use | File of the [PDS Ring-Moon Systems Node](https://pds-rings.seti.org/) | SHA-256 |
| --- | --- | --- |
| Opacity | [`UVIS_HSP_2008_343_BETCEN_I_TAU10KM.TAB`](https://pds-rings.seti.org/holdings/volumes/COUVIS_8xxx/COUVIS_8001/data/), data set CO-SR-UVIS-HSP-2/4-OCC-V3.0 | `916727a7fd8b50702fd95df7ec62f116e68ff5ac8c5cb7c4248bab2ae991500c` |
| Brightness, lit side | [`IS2_P0001_V01_KM010.TAB`](https://pds-rings.seti.org/holdings/volumes/VG_28xx/VG_2810/DATA/), data set VG2-SR-ISS-4-PROFILES-V1.0 | `d274257639f52eb7f37ac457096263e25c1a8f04b6334513a4ae49fa77242e03` |
| Brightness, unlit side | `IS1_P0001_V01_KM010.TAB` in the same folder, data set VG1-SR-ISS-4-PROFILES-V1.0 | `d0d16ef9851dffc861de0b0d6f57b6c558e2917cac2fe9493c9bc9c4e3b06d1d` |

* **Opacity.** The ultraviolet spectrograph of Cassini watched the star Beta Centauri pass behind the rings on day 343 of 2008. The table gives the optical depth at normal incidence every 10 km between 110 and 190 nm. The star stood 66.7° above the ring plane. [Colwell and colleagues](https://doi.org/10.1088/0004-6256/140/6/1569) describe the method.
* **Brightness.** The cameras of Voyager 1 and 2 measured the reflected light (I/F) through a clear filter near 460 nm. The lit side has incidence 81.95°, emission 66.7° and phase 47.0°. The unlit side was seen on 12 November 1980 at 86.13°, 101.9° and 46.6°. The true resolution is about 5 km and the calibration is good to about 5 per cent. Cite Showalter, M.R., and M.K. Gordon, VG_2810, NASA PDS, 2004.
* **Licence.** [NASA](https://science.data.nasa.gov/about/license) places data of its missions under CC0 unless a file is marked otherwise. No mark was found in the labels. Credit: NASA/JPL-Caltech, Cassini UVIS and Voyager ISS teams, PDS Ring-Moon Systems Node.
* **Coordinates and units.** Distance from the centre of Saturn in the ring plane, in kilometres. The equatorial radius of 60,268 km sets the scale of the scene. Rings are drawn as circles.
* **Processing.** [The packer](scripts/pack-saturn-rings.mjs) checks the three hashes and averages the light that passes, never the optical depth. It stores three unsigned 16 bit numbers per step: the light held back, the strength of single scattering that reproduces the lit profile, and the light that several scatterings bring through to the unlit side. The file has 24,576 bytes and the SHA-256 `3225a804a45a2876f24dbfef4b09271948a32067c64cb6d8e6f456f458185ab8`.
* **Light law.** Single scattering gives the lit side and the light that passes. The strength falls with the phase angle as (π − phase) to the power 3.301, measured for the A ring by Dones and colleagues in 1993 and quoted in [arXiv 1310.2966](https://arxiv.org/abs/1310.2966). The rings send light back towards the Sun, so they darken when the Sun stands behind them. The former glow in that direction was wrong and is gone.
* **Scale on screen.** [Mallama and colleagues](https://arxiv.org/abs/1609.05048) give the globe of Saturn without its rings a geometric albedo of 0.499 in visible light, uncertain by a tenth or more. The disc of this scene reaches a mean of 0.4295 at full phase. Rings with an I/F of one are therefore drawn at 0.861, and globe and rings keep their true ratio within that uncertainty.
* **Colour.** The profiles hold one colour, which sets the blue light. Green and red follow from the mean slope of the spectrum between 0.35 and 0.55 µm. The VIMS instrument of Cassini measured 2.8 to 3.8 per µm in the A and B rings, higher in B, and 2.0 to 3.2 in the Cassini Division, at a phase angle near 30° ([Filacchione and colleagues 2012](https://arxiv.org/abs/1203.6230), section 4). The scene uses 3.1 for A, 3.5 for B and 2.6 for the Division, and gives the C ring the value of the Division. From 549 to 464 nm, the peaks of green and blue in sRGB, the light falls to 0.74, 0.70 and 0.78. The reflectance falls steeply below 0.6 µm ([Nicholson and colleagues 2008](https://doi.org/10.1016/j.icarus.2007.08.036), abstract), while the slope from 0.55 to 0.95 µm is close to zero in the A and B rings. Red therefore takes the same slope up to 0.6 µm, 1.16, 1.18 and 1.13 times the green. Carrying a mean slope to single colours is an approximation.
* **Limits.** The colour is one value for each region and does not change with the angle. Light that Saturn throws on its rings, the brightening at exactly full phase, spokes, the elliptical ringlets and the D ring are missing. Beyond the end of the Voyager 2 profile, the F ring has an assumed low brightness. Wide structure survives at every distance. Steps narrower than a pixel blend by their mean.

Until the table arrives the rings show the medians of eleven regions. That is an illustration, and the caption of a saved picture says so. The table is requested when Saturn first comes into the scene, has 20 seconds to arrive and is asked for again on the next visit to Saturn.

## Jupiter in two views

The film, the icon and the first view of the panel show Jupiter on 27 June 2019, seen by Hubble with strengthened colour and sharpness. The panel offers a second view with finer structure. Cassini took its images in late December 2000, close to its nearest point, at about 65 km per pixel. The poles come from later passes of Juno, partly from the infrared data of JIRAM. The mosaic joins different dates, and its author computed the green and red channels from fewer filters. It is a reconstruction. The Great Red Spot was pale in 2000. The visitor sees the note, the caption and the credit of the view on screen.

* **Coordinates.** Simple cylindrical, planetographic latitude, System III longitude 0 at both edges, east to the right. West longitudes therefore fall from 360° at the left to 0° at the right.
* **Scale.** 14,400 × 7,200 pixels at the source, reduced to 4,096 × 2,048. One pixel spans 110 km at the equator.
* **Processing.** [One script](scripts/pack-jupiter-map.mjs) reduces the map with a Lanczos filter that continues past both edges, then encodes WebP. No sharpening and no change of colour in the file. The shader raises the contrast 1.5 times around the mean colour (0.5057, 0.4506, 0.3633 in linear light). That takes 0.5 per cent of the area below zero in one channel, so the shader stops at zero.
* **Place of the storm.** The Great Red Spot stands at `u = 0.8505`, 22.4° south. Both views turn it to the same place on the globe, so it stays where it is while the view changes.
* **Loading.** The map loads when the visitor selects the view, 2,048 pixels wide on low-power devices. It leaves the memory 20 seconds after the visitor does. If it cannot be loaded, the Hubble view stays and the button tries again.

| File | Bytes | SHA256 |
| --- | ---: | --- |
| Source, [`jupiter_map_css_plus_juno_bj.png`](https://planetary.s3.amazonaws.com/assets/images/5-jupiter/2018/jupiter_map_css_plus_juno_bj.png) | 99,552,458 | `76908726a37d46db5bcc7620b2fef688f44b6e15784773215d4e72cee37c2dc6` |
| `assets/planets/jupiter-cassini-4k.webp` | 1,214,342 | `6b3fa9883315e76223c980c6880f5d47dfb791ad64766dac6be1b8d19b06b159` |
| `assets/planets/jupiter-cassini-2k.webp` | 289,906 | `87bcd626151f1ff8ca41e48a8c48e90a96935fe26cf607beee2a482dd0759a6e` |

## Heights and long shadows on Mars and the Moon

One lossless picture for each body holds a coarse base of 256 × 128 and a detail layer of 2,048 × 1,024, both with 8 bits. [The format](src/relief-format.js) states the formula. The vertical scale is 1, without exaggeration.

| | Mars | Moon |
| --- | --- | --- |
| Source grid | [MEGT90N000EB](https://pds-geosciences.wustl.edu/mgs/urn-nasa-pds-mgs_mola_topography_derived/meg016/megt90n000eb.img), version 2.0, 5,760 × 2,880, 16 pixels per degree, metres | [ldem_16_uint](https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/ldem_16_uint.tif), 5,760 × 2,880, 16 pixels per degree, half metres |
| Source SHA256 | `d18d9b9ab8c5516d02e157dd2cde0f1d0d160c21940e953ba22391269a545e7b` | `45a2b32d56e81ed30db07fead8abc842b249b6511219d9ca2c53f81bc2dc5d62` |
| Zero height | MOLA areoid | sphere of 1,737.4 km |
| Coordinates | planetocentric, east positive | planetocentric, east positive |
| Spacing after reduction | 10.4 km at the equator | 5.3 km at the equator |
| Error of the packing | 5.3 m rms, 34 m at most | 11.4 m rms, 23 m at most |
| File, bytes | `assets/planets/mars-relief.webp`, 975,758 | `assets/planets/moon-relief.webp`, 994,450 |
| File, SHA256 | `108256bc4fb17494a913dbe638a143d84b12346c1df5cffac05b5ce9e8c73e3d` | `14c21a5bce6135a8112aeabec05b50a1cb22368d3c3b8b73e2fe5ec76c2bddf9` |

A point on the ground has one place on its horizon where the Sun rises and one where it sets. Both follow from the latitude of the Sun on that body, 9.0° south on Mars and 6.4° south on the Moon in this scene. The scene keeps this latitude while the body turns. So the graphics card works out the heights of both horizons once per visit, spread over 35 frames, and stores them with the slopes. Each later frame reads one texture sample. On this relief the Sun has its true angular size (0.27° in radius at the Moon, 0.17° at Mars). An extra 0.34° of softness hides the steps of the grid.

[A copy of the shader in JavaScript](scripts/relief-cpu.mjs) was compared with a dense march towards the Sun at 9,000 points near the line between day and night. Below 60 degrees of latitude 98.2 per cent of them agree on the Moon and 99.5 per cent on Mars, between 75 and 82 degrees 95 and 98.6 per cent. The horizon is off by 0.10° rms on the Moon and 0.03° on Mars, by 0.91° and 0.49° at most.

* **Limits.** Craters below about 15 km blur. Shadows near the poles are less certain. On Mars the heights count from the areoid while the globe is a plain ellipsoid. The colour maps already hold some shading of their own, and shadows on Mars get only a small amount of light from the sky.
* **Loading.** The heights load in free flight when the visitor selects the destination or stays within 40 radii for a second. A flight to another planet only passes and loads nothing. The relief fades in over 1.2 seconds. Without the file, or on a device that cannot draw to half floats, both bodies keep the look without it, and the caption leaves the heights out. On Mars they also wait for the photographic map, because they would not fit the invented one that stands in for it. The film never asks for them and never shows them, not even after a visit in free flight. The Moon beside Earth in the film has its own lighting and does not use them.

## Ground that no camera has seen

Voyager 2 photographed the southern hemispheres of the moons of Uranus in 1986. The northern hemispheres [were largely unobservable and were not imaged](https://arxiv.org/abs/2105.01164). On Triton [most of the northern hemisphere was in darkness](https://www.jpl.nasa.gov/news/voyager-map-details-neptunes-strange-moon-triton/) in 1989. The source maps fill these parts with a soft tone and a dark rim, which looks like terrain. [One script](scripts/pack-moon-coverage.mjs) replaces both by one plain tone, the mean colour of the photographed ground between 6 and 20 degrees of arc from the unseen part, weighted by area in linear light. The picture fades in over the first 6 degrees inside the photographed part. Everything beyond keeps its pixels, apart from a new WebP encoding.

The Deimos map is a shaded drawing based on Viking images. One area in its north holds no detail. The publisher gives no reason, so the text only states the gap. The two straight steps in brightness near 50 degrees north and south were evened out. The first and last columns still differ, so the app softens a strip of about 1.4 degrees on both sides of that join.

| File in `assets/planets/moons` | Photographed share of the surface | Plain tone, sRGB | Bytes | SHA256 |
| --- | ---: | --- | ---: | --- |
| `triton.webp` | 66 % | 121, 122, 113 | 169,952 | `beb3dd085356350cebe559f7555e5ebf0d7c71c99ecc742634ba6ae5c63ede6c` |
| `miranda.webp` | 37 % | 136, 138, 143 | 25,678 | `e0865f829909dcceda4848bd90d05b30f674e8248c60545661424f797cb56461` |
| `ariel.webp` | 32 % | 134, 136, 138 | 15,860 | `8ed15a32dbd52d4a120d1af49cd0afad20bbacc2035064684f87afa41554002c` |
| `umbriel.webp` | 35 % | 131, 135, 140 | 9,292 | `90b5efc4019aa9860a50537cfdfc4c0e2428a56bf1c4968fc6fa8c064ea1c060` |
| `titania.webp` | 31 % | 160, 157, 153 | 20,186 | `c2bffb0e84d5bfb89e905a57db2116fcab4cbefb1462de876fec8e948b515385` |
| `oberon.webp` | 32 % | 134, 126, 120 | 17,274 | `50d686ba6f48a55dc71c39f788a1c014cabe75249595a95a4c1e11788056686f` |
| `deimos.webp` | 87 % | 134, 124, 113 | 31,310 | `79e583766d3004905d1091990c67dc8437a98cd4fef783d0e457435691136dc6` |

## Reproduction of these maps

The conversion scripts need the package Sharp 0.34.5, which brings libvips 8.17.3 and libwebp 1.6.0. The app itself does not use it, so an ordinary install of the project may leave it out. The scripts then stop and name the package. Each script reads and checks all its inputs before it writes the first map, so a missing table leaves the existing files as they are. Another version can encode the same pixels to different bytes, and `--check` reports that as a difference.

* **Uranus and Neptune.** Place the FITS files in one folder and `1995low.tab`, `CIE_xyz_1931_2deg.csv` and `CIE_std_illum_D65.csv` in another. Run `node scripts/pack-ice-giants.mjs uranus --opal=DIR --colour=DIR --check`, and the same with `neptune`.
* **Venus.** Place the ten NetCDF files in one folder, the two CIE tables in another and the mosaic in a third. Run `node scripts/pack-venus.mjs clouds --frames=DIR --colour=DIR --check` and `node scripts/pack-venus.mjs radar --radar=DIR --check`.
* **Jupiter by Cassini and Juno.** Run `node scripts/pack-jupiter-map.mjs --check PNG` with the source file. Without a file, `--check` verifies the size, credit and hash of both maps.
* **Heights.** Place both height grids in one folder and run `node scripts/pack-relief.mjs --check DIR`. Without a folder it verifies the two bundled files.
* **Seven moons.** Place the maps of version 1.1.2 in one folder, for example with `git show 6ff3ce4:assets/planets/moons/triton.webp > DIR/triton.webp`, and run `node scripts/pack-moon-coverage.mjs --check DIR`.

## Rotation, seams and colour

### Geometry

* Keep longitude on repeat and clamp each pole separately. Allow continuous UVs through the wrap so that the texture sampler sees the right derivatives. On a sphere sampled at `u + drift`, a positive offset moves a feature towards smaller local `u`. Reverse this offset for ordinary prograde rotation. Local +Y is the IAU north pole of each body. Uranus turns clockwise about it, so its offset and the orbits of its moons run the other way. Venus follows the westward upper clouds.
* In the orbital plane used by [the solar scene](src/scene-solar.js), a moon at `(cos(a), 0, sin(a))` follows a rotation about negative local Y. The simple locked sphere uses `rotation.y = -a + 2π × u0` for a subplanet longitude of zero. Check the near side again at a quarter and half turn. Keep a single time reference for [Pluto and Charon](https://science.nasa.gov/dwarf-planets/pluto/moons/charon/). The [Pluto mosaic](https://science.nasa.gov/photojournal/global-map-of-pluto/) places the hemisphere facing Charon across the wrap. Charon faces Pluto at the centre of its map. Poses are staged for viewing and the timing is compressed.
* The unchanged source columns at `width - 2, width - 1, 0, 1, 2` average about 146, 146, 100, 160, 146 on Mimas. Check these outlying columns at more than one mip level. The 4K Jupiter wrap also exceeds the strongest interior column transition (6.23 against 3.19). Periodic sampling alone cannot remove mismatched values already in the image.
* Internal boundaries need different treatment. The transition around `u = 0.303` and `0.735` on Triton is a coverage change. Preserve low contrast in unobserved areas, including the winter hemispheres of the [Uranian moons](https://science.nasa.gov/photojournal/south-polar-view-of-miranda/) and the southern gaps on [Pluto and Charon](https://science.nasa.gov/photojournal/global-mosaics-of-pluto-and-charon/). Some shadows are baked into the mosaics. Only apply terrain normals where a separate relief layer supports them.

### New Horizons coverage

Pluto and Charon show joins inside the maps. Rotating the view can move them away from the centre but leaves them visible in free flight. These coordinates estimate the limits in the local files, with image rows counted downwards.

* Pluto's southern fill begins near `vImg = 0.665`. Between `u = 0.29` and `0.57`, measured terrain extends as far as `vImg = 0.81`. A thin dark cut crosses the extension near `vImg = 0.71` from `u = 0.31` to `0.41`. Evaluate the coverage in the rotating map frame.
* Charon has a change in resolution as well as a southern gap. The upper join passes through roughly (0, 0.16), (0.16, 0.26), (0.24, 0.43), (0.32, 0.59), (0.45, 0.70), (0.70, 0.42), (0.84, 0.19) and (1, 0.16). The lower gap begins around `vImg = 0.64` to `0.70`. Apply separate transitions to preserve detail between them.

### Colour and atmospheric motion

| Body | Visual check against observations |
| --- | --- |
| Mercury, Venus, Mars | Compare the grey terrain in [MESSENGER's natural colour panel](https://science.nasa.gov/photojournal/mercury-in-true-and-enhanced-color/), the pale, nearly blank clouds of Venus with [Venus Express](https://www.esa.int/Science_Exploration/Space_Science/Venus_Express/The_light_and_dark_of_Venus) and ochre plains in [Hubble's view of Mars](https://science.nasa.gov/asset/hubble/true-color-image-of-mars/). Keep ultraviolet contrasts subdued in visible light. The map of Mars represents one ice distribution. |
| Earth | Check against [Galileo over the Pacific](https://science.nasa.gov/photojournal/earth-pacific-ocean/). Keep the solar reflection tied to water and the moving cloud layer separate. Daylight, lights and clouds come from different years. The clouds are a composite of NOAA-20 data, mainly of 20 March 2026, and do not change. |
| Moon | Darker than Earth, as [Galileo photographed the pair](https://science.nasa.gov/photojournal/earth-moon-conjunction/). See [Moon and Earth in one light](#moon-and-earth-in-one-light). |
| Jupiter | The red oval in the 27 June 2019 map peaks near `u = 0.207`, 22.6° south by the strongest 32 × 32 patch of red minus green. Leave room around its core, about 13° to 32° south, when shearing neighbouring bands. [JunoCam](https://science.nasa.gov/photojournal/jupiters-great-red-spot-in-true-color/) shows fine wakes and a muted red. [OPAL](https://science.nasa.gov/missions/hubble/nasas-hubble-celebrates-decade-of-tracking-outer-planets/) shows the changes over time. |
| Saturn | Compare the [Cassini colour view](https://science.nasa.gov/photojournal/saturn-in-color/) with its [northern hexagon](https://science.nasa.gov/photojournal/saturns-hexagon-as-summer-solstice-approaches/). Keep the polygon close to the pole and the ring shadow aligned with the light source. |
| Uranus | The bright northern hood belongs to the measured map. Its mean RGB value is about (193, 218, 224) against (152, 206, 223) near the equator. The scene raises this difference 1.5 times. Compare the [Hubble record](https://science.nasa.gov/missions/hubble/20-year-hubble-study-of-uranus-yields-new-atmospheric-insights/). The colour pictures published with the maps have slightly raised contrast. |
| Neptune | Measured mean colour, about (142, 194, 221) over the globe, with departures from it doubled on screen. The earlier artistic map averaged (34, 100, 188). The small difference from Uranus agrees with [Irwin and colleagues](https://doi.org/10.1093/mnras/stad3761). [VLT MUSE](https://www.eso.org/public/images/eso2314a/) and [Keck](https://keckobservatory.org/clouds-on-neptune-perform-a-surprise-disappearing-act/) constrain spots and how sparse the clouds can be. Use [Webb near infrared](https://science.nasa.gov/asset/webb/neptune-nircam/) for their shapes only. |
| Titan | Cassini ISS used a narrow window around 938 nm to see through the haze. Keep the surface faint beneath the [visible amber atmosphere](https://science.nasa.gov/photojournal/cassinis-view-of-titan-natural-color-composite/). |

RGB values above are eight bit measurements of the local files, before lighting and display transforms. They describe the artwork. The simulated weather has no forecast date.

### Earth clouds

Class: measurement, a composite of many passes of NOAA-20, a satellite in a polar orbit, mainly of 20 March 2026. Two strips come from 19 March and both polar caps are filled. [The pack script](scripts/pack-earth-clouds.mjs) turns the inputs below into both files without network access. `--raw=DIR --check` rebuilds and compares them, `--check` alone verifies the shipped files, `--small --check` rebuilds the two copies of 256 pixels from them.

* **Product.** VIIRS/NOAA20 Cloud Properties 6-min L2 Swath 750 m, version 1.1, by the NASA VIIRS Atmosphere SIPS, distributed by LAADS DAAC, [DOI 10.5067/VIIRS/CLDPROP_L2_VIIRS_NOAA20.011](https://doi.org/10.5067/VIIRS/CLDPROP_L2_VIIRS_NOAA20.011). Read as the daily GIBS image `VIIRS_NOAA20_Cloud_Optical_Thickness` in EPSG:4326, north up, longitude -180° to 180°, 8192 × 4096 pixels of .044°, about 4.9 km at the equator. Optical thickness has no unit.
* **Licence.** The [LAADS DAAC data use policy](https://modaps.modaps.eosdis.nasa.gov/services/faq/LAADS_Data-Use_Citation_Policies.pdf) of 27 February 2025 states that its products have "no restrictions on subsequent use or redistribution" and are "not copyrighted". It asks for an acknowledgment and a citation, which the [credits](THIRD_PARTY_LICENSES.md) carry.
* **Requests.** Both days come from the [GIBS map service](https://nasa-gibs.github.io/gibs-api-docs/access-basics/) with the request below, `TIME=2026-03-20` and `TIME=2026-03-19`. [The colour table](https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_VIIRS_Cloud_Optical_Thickness.xml) is version 1.3. All three returned the same bytes again on 22 December 2026. The cloud mask comes from the same request with `LAYERS=VIIRS_NOAA20_Clear_Sky_Confidence_Day`, and has [its own colour table](https://gibs.earthdata.nasa.gov/colormaps/v1.3/VIIRS_Clear_Sky_Confidence.xml).

  ```
  https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:4326&STYLES=&LAYERS=VIIRS_NOAA20_Cloud_Optical_Thickness&TIME=2026-03-20&BBOX=-90,-180,90,180&WIDTH=8192&HEIGHT=4096&FORMAT=image/png&TRANSPARENT=TRUE
  ```

* **Inputs, SHA-256.** 20 March `58d58bc5659064571d2fc941f04eeda9ed53203691e49a2070985e43a0ae323b`, 19 March `6e0067a6485bf32b5c45b14a79d3ade3a1f5d76c359097e3b964adb91f8e06c0`, official colour table `f7e4bf3e5829cc0bfa3368fbf30f7e7372346f4ff0b2e034d4190f7841c4fa70`. Cloud mask of 20 March `11fe43eec8f610e012962254d7be87b67b4ceb2570b13e623ac3b9ce522b4a7f`, of 19 March `e450f373ee8fd7d5224688f80a05979e026da4873c6e6fa6afcbfa29c9ca3482`, its colour table `eddb84f04f53a3eaefd2dafd8735128a2b220a2f6bf83c68fa37f097011e0ea8`.
* **Outputs, SHA-256.** `earth-clouds-20260320.webp`, 833,940 bytes, `0f51cf8639aae20f1088435b5cdaadd36c83abc9cc086c7c783831162df0b24a`. `earth-clouds-20260320-2k.webp`, 326,368 bytes, `5bfbdf0a94a98965fb952583aee0cad7a704dd6c939ab014ed4f7b7816a8a6b5`. Both 256 pixel copies are averages of the 2K maps in linear light: `earth-clouds-20260320-256.webp`, 13,216 bytes, `854475d186dbeed66921989ccb61096800d56e75fedcd2ddc1b6c8411ae3389e`, and `earth-day-256.webp`, 4,380 bytes, `ea24ca7c5ba653e886901bf8090946233130bcd98fa904347eb613bc1897df07`. Give the files a new name whenever the encoding changes, because browsers may keep the old ones.
* **Conversion.** The official colour table gives the optical thickness `t` of each pixel. The share of light that the cloud alone reflects is `R = (1 - g) t / (2 + (1 - g) t)` with `g = .85`, equation 15.20a in the [Colorado State University notes](https://reef.atmos.colostate.edu/~odell/at622/stephens_notes/AT622_section15.pdf) and equation 11 in [Atmospheric Measurement Techniques 13, 3909 (2020)](https://amt.copernicus.org/preprints/amt-2020-149/amt-2020-149-manuscript-version2.pdf). It assumes water droplets, no absorption and light from above. The byte holds `R / .92` with the sRGB curve, which keeps fine steps in thin cloud. The textures are declared as sRGB, so the GPU decodes each texel before it averages them. The curve then takes no light from broken cloud in the distance. Its brightness can still change with distance, because the average counts the texels of the map alike and not their area on the globe, and because the lighting is not linear in the reflectance.
* **What is filled.** Optical thickness needs daylight, so the data end at 79.7° north and 79.9° south. Beyond that, clouds of 19 March from next to the cap are copied in, 1.04 % and 1.01 % of the globe. Clouds of the same day would appear twice, side by side. They show no real weather at the poles. A strip at the western edge comes from 19 March, 2.3 % of the globe, because the map starts and ends 24 hours apart at the date line. Another .3 % south of India come from 19 March too, where the retrieval mistook the reflection of the Sun for cloud. That was recognised by eye, not by a test, in the true-colour daily mosaic of the same satellite and day. The mosaic shows a smooth grey streak from the strait between India and Sri Lanka to 8° south, and the thickness map has a strip along the same path, from which the replaced area was outlined by hand. The single granule was not identified. The picture came from the request below, 283,519 bytes on 22 December 2026, SHA-256 `1c1ce55fd9db38f34dcdb964720a63ee914c962ec7521ac84c6d2deb905f2747`. Small gaps inside clouds, an estimated 1.5 % of the globe, take the mean of their neighbours. Such a pixel has no thickness, at least six of its eight neighbours have one, and the cloud mask described next is less than 66 % sure of a clear sky there. Where the mask is sure or silent, nothing is filled.
  ```
  https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:4326&STYLES=&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&TIME=2026-03-20&BBOX=-20,60,20,100&WIDTH=1000&HEIGHT=1000&FORMAT=image/jpeg
  ```

* **What is missing.** The map leaves out cloud whose thickness was not retrieved. How much that is, is not known. The [mask of the same satellite](https://gibs.earthdata.nasa.gov/layer-metadata/v1.0/VIIRS_NOAA20_Clear_Sky_Confidence_Day.json), product `CLDMSK_L2_VIIRS_NOAA20`, version 1, states how confident it is of a clear sky. This inventory counts the pixels that have no thickness and a confidence below 66 %. They cover an estimated 17.9 % of the globe. This is what remains after the small gaps above were filled, and those come on top. A confidence below 66 % does not confirm cloud, so this is the share where cloud may be missing, not the share of missing cloud. It is counted in the source pixels of the composite, before they are averaged to the size of the map and lightly blurred. No value is made up for these pixels and they add no reflectance. A finished pixel can still show some cloud there, from its neighbours. On 20 March, up to 79 degrees latitude, the finished 4096 pixel map reflects 5 % of the light at these places on average, and less than 2 % over about half of their area. 85 % of them lay within four pixels of a cloud with a thickness. Their brightness was compared in one region only, the Indian Ocean from 20° south to 4° north and 62° to 94° east, in the true-colour picture above. In linear red light they average .11 there, pixels with a confidence of at least 95 % and no thickness .01, and cloud with a thickness below 2 .24. That fits faint or broken cloud in this region and says nothing about the rest of the globe. The mask decides which gaps are filled and is not in the shipped files. The pack script follows both shares, filled and remaining, through every step and stops if one changes.
* **What is softened.** Neighbouring orbits pass 101 minutes apart and see the same cloud from different sides. The step at each border is eased by thinning the brighter side over 60 pixels, 5.3 degrees of longitude. The taper is one smooth curve of the distance to the border, without noise or any other pattern. It only takes cloud away, 4.6 % of the light that the clouds of 20 March reflect. A blur of .66 pixels removes single pixel grain.
* **What the scenes add.** No view adds detail. The map ends at 10 km per pixel, so clouds turn soft in a close view. The three views of Earth differ.
  * **Gaia scene**, `Globe` of the engine. All clouds float 6 km up and cast their shadows from there. Thick cloud is taken to rise higher, which shades its flanks. Just outside the ground edge a strip of the near side of the layer shows, which thins out upwards. The layer is drawn from above only and fades out between 30 and 10 km of altitude, lower than the cameras go. While the map of ESA member states is shown, the clouds over Europe are left out.
  * **Solar System**, the distant Earth. The height of 6 km, the shadows and the shaded flanks are the same. The layer is read only inside the ground edge, so no cloud stands out beyond the limb. Where the film passes on to the Gaia scene, the clouds over Europe clear here too.
  * **Size comparison.** Clouds lie on the ground. They have no height, no shaded flanks and no cloud beyond the limb, and they dim only the ground right below them.
  * On a lean device no view shades the flanks.
  * The sea is roughened by a steady wind of 4.5 m/s in the Solar System and the Gaia scene. The Gaia scene varies it in patches, which are an illustration. The size comparison has no glint on the sea.

### Moon and Earth in one light

The [NASA Moon fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html), updated on 11 January 2024, gives a geometric albedo of 0.12 for the Moon and 0.434 for Earth. The Moon reflects 0.28 times as much.

* **Sunlight.** Earth is lit with a strength of 2.1. The colour map of the Moon shows contrast, not reflectance: its mean over the globe is 0.48 in linear light. The strength of 0.51 brings that mean to about 0.12. The exact ratio, 2.1 × 0.12 / 0.48, would be 0.525. The Solar System and the Gaia scene share both numbers, so the Moon keeps its brightness from one to the other. They stand in [solar-light.js](src/solar-light.js).
* **Limits.** The mean of the map stands for the geometric albedo, which is a simplification. Real lunar soil brightens more towards the full phase and darkens more towards the crescent than the scenes do.
* **Close to the Moon.** A picture exposed for Earth leaves the Moon dull. In the Solar System the Moon therefore brightens on the way in, by a factor of 1.96 within four lunar radii of its centre, as a camera set for the Moon would show it. From seven radii on, the exposure is that of Earth. Only the Moon follows this exposure. Earth, the stars and the spacecraft in the same picture keep theirs.
* **Relief.** The height map spans 22.0 km from black to white. The Solar System shades slopes at their true steepness. The size of the drawn Sun softens the line between day and night.
* **Night side.** Earthshine is an illustration. It follows how much of the sunlit Earth the Moon sees, and shows as a trace of blue close to the Moon at most. In nature it would be fainter still, and black beside the sunlit side.

### Memory and sampling

Choose the smaller Earth pair together. The packed map stores night lights in red, water coverage in green and rescaled positive elevation in blue. Treat this map, water coverage and lunar elevation as linear data. The cloud map is data too, with an sRGB curve that only the GPU may undo. WebGL 2 has no sRGB format with one channel, so the clouds take four bytes per texel, 32 MiB more than one channel would at full width and 8 MiB more at half width. The separate Earth elevation file mentioned in historical credits is absent from this inventory. Keep the colour layers in their declared colour space. A size comparison starts Earth with the two maps of 256 pixels and takes the pair with 2048 pixels once its disc is 80 pixels wide. It shows daylight with a clear sky until the clouds of the same pair arrive, and asks for a missing map again every five seconds. A complete pair on screen stays until the pair that fits the view is complete. If the larger pair is late or fails, the small one is shown in its place and the larger one is asked for again. The comparison borrows the larger pair from the image bank of the engine. It gives the pair back when it closes, or after 20 seconds in comparisons without Earth. On a lean device the Solar System scene holds the same two maps, so they stay in memory once. If a cloud map does not load, the Solar System and the Gaia scene take the one with 2048 pixels, and without that they show Earth with a clear sky. They ask again after 5, 10, 20 and 40 seconds and then once a minute, and the map that arrives goes onto the Earth on screen. A map with 2048 pixels that stands in for the larger one stays until the next start.

These are the width limits requested by the scenes at the time of the texture audit. A smaller source, the engine or the device can impose a lower limit. Compare the same scene and camera before changing a limit.

| Layer | Standard width | Lean width |
| --- | ---: | ---: |
| Mercury, Mars, Jupiter and Saturn | 4096 | 1024 |
| Venus surface by radar, on request | 4096 | 1024 |
| Jupiter by Cassini and Juno, on request | 4096 | 2048 |
| Slopes and horizons of Mars and the Moon, worked out on a visit. Touch devices and computers with few processor threads or little graphics memory also use the lean width | 2048 | 1024 |
| Jupiter fallback | 2048 | 1024 |
| Jupiter in the size comparison | 4096 | 2048 |
| Pluto | 2048 | 512 |
| Venus clouds, Uranus and Neptune | 1024 | 512 |
| Earth daylight and the packed map in the Earth sequence | 4096 | 2048 |
| Earth clouds | 4096 | 2048 |
| Earth daylight and clouds in the size comparisons, until its disc is 80 pixels wide | 256 | 256 |
| Separate night lights, lunar colour and lunar height | 2048 | 1024 |
| Separate water coverage and Ceres | 1024 | 512 |
| Io, Europa, Ganymede, Callisto, Enceladus, Mimas, Iapetus and Triton | 2048 | 512 |
| Other moons in the planetary approach apart from Earth's Moon | 1024 | 256 |

A 4096 × 2048 RGBA8 upload needs about 42.7 MiB with all mip levels. At 2048 × 1024 it needs about 10.7 MiB. A map shows at once. On a card that reads the formats, the app then turns it into blocks. A colour map becomes BC7 and needs a quarter of that. A map with one or two channels becomes BC4 or BC5 and needs half of what it took. The app measures every map while it does so. A map below 44 dB, or with more than one block in a thousand off by over 8 steps of 255, keeps its texture. The radar map of Venus and the Planck map are grainy down to the last pixel, so the app does not try them, nor the panorama that the first frame waits for. The number of pixels never changes. Phones without these formats load the maps as before. The engine describes the rule in `docs/block-textures.md`. These estimates exclude decoding, staging, driver padding and copies. Inspect which maps are resident before summing costs. The radar map of Venus leaves memory 20 seconds after the visitor leaves the radar view. Switching between the other two views does not extend this time. The second map of Jupiter follows the same rule. The slopes and horizons are stored as half floats, about 21 MiB per body at the standard width and 5 MiB at the lean one. They leave with the other maps of free flight. The file size and the capped texture width do not predict peak decode memory. Check [the Earth scene](src/scene-earth-gaia.js) as well as the planetary approach. The texture checks here include no GPU timing or physical device measurements.

## Missing maps and saved pictures

A stand-in measures nothing. If a map does not load, the panel says Illustration beside the name of the body, also while the panel is folded up on a phone, and explains what is on screen. The label in the scene says the same, in [the size comparison](GIANTS.md) as well. The covered Sun counts as an illustration until [the photograph of the eclipse](STELLAR-SURFACES.md#the-corona-of-the-sun) has arrived. A simple shape takes the place of a spacecraft without its model. A download that stalls counts as missing too, after 20 seconds, and its picture or model still takes its place if it arrives later. A failed request gets a second try after 2.5 seconds. A flight waits for its first maps for at most four seconds and never for a second try. Each new visit asks again for what is missing.

The rest of the documentary follows the same rule. Everything that it can do without has a time limit, a stand-in or a plain gap, words that say so, and a new try at the next visit.

| Download | Counts as missing after | Until then on screen | Asks again |
|---|---|---|---|
| Any map through the shared image store | 20 s without data | see the rows below | with its scene or body |
| Maps of the Sun | 20 s | a quiet Sun without spots, "Illustration" | every visit to the Sun |
| Table of Saturn's rings | 20 s | the medians of eleven regions, the caption says "Illustrated", the card promises no measured lines | Saturn, its moons and Cassini |
| Heights of Mars and the Moon | 45 s | the globe without relief, the caption leaves the heights out, the card promises no shadows | Mars, its two moons and the Moon |
| Second map of Jupiter | 20 s | the Hubble view, the words below the buttons say so | the button of the view |
| Photograph of the corona | 20 s | a smooth corona, "Illustration" | the Corona filter, the Sun in the size comparison |
| Clouds of Earth, both sizes | 20 s without data | a clear sky | after 5, 10, 20 and 40 s, then every minute |
| Planck map, both sizes | 30 s each | no sphere, the note says so | Oldest Light, Observable Universe |
| Nebula images | 30 s in space, 20 s on the card | an empty place, the card says so | the nebula, the Star Map, Explore |
| Galaxy surveys | 18 s | the space without its galaxies, "Survey unavailable" | every stop of the survey |
| Star catalogue | 30 s | the computed galaxy without checked stars, the panel says so, "STARS NOT LOADED" on the map | Star Map, Milky Way and Clouds, Film stars, "Try again" at the choice of stars |
| Gaia stars of the film | 60 s | their place stays empty | never during the film |
| Full light curves | 120 s | a sketch from the model, "Sketch only." in the caption | every star |
| ZTF curves | 30 s | the Gaia curve alone, the caption says so | every star with ZTF data |
| Climate maps of Proxima b | 20 s | a plain sphere, the card says so | Proxima and its planets |
| Borders of the ESA states | 20 s, a flight waits 4 s | beacons and arcs | Europe |
| Images in [the size comparison](GIANTS.md) | 20 s | a drawn globe or an empty place, labelled | every choice of an object, Earth every five seconds |
| Pictures in the Planck, galaxy and lens windows, field notes | 30 s | a message | the button in the window |
| A whole scene | 20 s without data for each map | in Explore the present view stays and a note says so, the film goes on after three tries | every choice of a place in it and every jump in the film |

The 8K sky is an exception, because the panorama behind it comes from the same source and measures the same stars. Program modules cannot be stopped in the browser once they are requested.

The caption of a saved picture follows the finished frame and never the next destination. [The rules](src/picture-caption.js) are short.

* **Credit.** Every map, model and catalogue in the scene says for itself whether it is loaded and who made it. The caption lists each one that can add light to this picture, after the words "Data in this scene". [One set of tests](src/picture-sight.js) decides it for all of them. A layer is left out if it lies behind the camera or outside the frame, if it has faded to nothing, or if one nearer globe hides it as a whole, such as Titan behind Saturn. Flattened planets hide as much as their flattened outline does. Rings, spacecraft and moons without a round shape hide nothing. In doubt the layer is listed, so the list may name something at the very edge. A map that did not load is not listed. The two comets are listed only if the head spans a hundredth of the height of the picture.
* **Notes.** Drawn parts follow as "Illustrated", such as the rings of Uranus or the thin haze that the scene adds at the limb of most planets. Polar regions without a measurement follow as "Unmapped parts filled in", and views built from many images as "Reconstructed".
* **Subject.** The title and the file name take the body on the open card if it is in the picture. Otherwise they take the largest body that spans at least a twentieth of the height of the picture. The body itself has to be visible there. Its rings, its glow or a part behind a nearer globe do not count. Without such a body the picture carries the name of the place, such as "Oldest light" while the map of Planck surrounds the camera, and in the film the file takes the name of the act.
* **Space.** The credit is never left out, not even on an upright phone. If a window is too small for the words, no picture is saved and a note asks for a larger window.

## Credits and reuse

The following distinctions apply to the existing artwork. Comparison images above are links only. In particular, some of Björn Jónsson's JunoCam processing carries a noncommercial share alike credit. Do not copy it into the texture collection under a general NASA credit. His merged Cassini and Juno map is a separate work under CC BY 3.0.

* **Solar System Scope and Hubble.** [Solar System Scope](https://www.solarsystemscope.com/textures/) notes added saturation and invented terrain where coverage is missing. The planet maps have been graded, resized and converted to WebP. Preserve the source link, describe modifications, retain [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and follow the [ESA/Hubble terms](https://esahubble.org/copyright/). Credit for heic1914b is NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley). The OPAL product lacks coverage beyond 80° latitude. The project blends the poles from Solar System Scope using Cassini imagery from about 78°.
* **Jupiter fallback.** [The conversion script](scripts/pack-jupiter.mjs) checks the source hash, wraps longitude before Lanczos resampling and retains the credit in XMP. Run `node scripts/pack-jupiter.mjs --check` to verify the 223,388 byte derivative without writing a file. Its SHA256 is `b37e0e0bd47f0899cf01d93cdea089dc635eea672932b33c2a54af50ffb2a710`. [The build](scripts/build-dist.mjs) copies this derivative to `media/space/jupiter.webp`. The earlier map used a different registration and lacked a matching credit. It is excluded from the release.
* **Jupiter by Cassini and Juno.** Preserve NASA/JPL-Caltech/SSI/SwRI/MSSS/ASI/INAF/JIRAM/Björn Jónsson, the link to [The Planetary Society](https://www.planetary.org/space-images/merged-cassini-and-juno), which states [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), and the list of changes. The caption of a saved picture repeats the licence.
* **Heights of Mars.** Credit NASA/JPL/GSFC and the MOLA Science Team. [The Geosciences Node](https://pds-geosciences.wustl.edu/faq.html) states that data sets archived in the PDS are in the public domain. The heights of the Moon share the terms of the Moon Kit below.
* **Earth and Moon.** Credit NASA Earth Observatory and Reto Stöckli for the daylight map, the NASA VIIRS Atmosphere SIPS, LAADS DAAC and GIBS for the clouds, Joshua Stevens and Miguel Román for the night lights, and NASA Goddard Scientific Visualization Studio, Ernie Wright (USRA), NASA, Arizona State University and the LOLA team for the Moon. [NASA Earth Science](https://science.nasa.gov/earth/faq/) allows reuse unless a separate copyright applies. [NASA SVS](https://science.nasa.gov/svs/svs-faq/) treats its content as public domain subject to individual exceptions. [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) and [NOAA ETOPO1](https://www.ngdc.noaa.gov/mgg/global/dem_faq.html) are public domain. The rescaled relief is unsuitable for navigation.
* **Mission mosaics.** Preserve NASA/JPL-Caltech/Space Science Institute/Lunar and Planetary Institute and Paul Schenk for the six enhanced Cassini mosaics. The project rebalanced their colours. Retain NASA/JPL-Caltech/Space Science Institute for Titan, NASA/JPL-Caltech/Lunar & Planetary Institute and Paul Schenk for Triton, NASA/JPL-Caltech/UCLA/MPS/DLR/IDA for Ceres and NASA/Johns Hopkins University Applied Physics Laboratory/Southwest Research Institute for New Horizons. Follow the [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) and [JPL image policy](https://www.jpl.nasa.gov/jpl-image-use-policy/). Check individual notices for partner rights and avoid implying endorsement.
* **Archive products.** Credit the USGS Astrogeology Science Center and the mission teams for the Jovian mosaics. The Phobos reference credits Phil Stooke and the Planetary Data System. [USGS guidance](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) distinguishes federal work from third party contributions. [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) makes its models and textures freely available subject to NASA usage guidance. The repository alone cannot establish an observing date or a uniform spatial resolution.
* **Europa.** Seek9750 identifies the Commons upload as their own work under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The local credits relate the map to Voyager, Galileo and USGS. The upload record alone does not establish that full processing history. Preserve the contributor and source link and check the underlying inputs before attributing specific pixels to a mission.
