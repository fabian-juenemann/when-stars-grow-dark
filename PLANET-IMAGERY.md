# Planet and moon imagery

This is the technical companion to [Exploring the Solar System](PLANETS.md). It records the local WebP maps, their limits and how to keep landmarks in place. The [credits](THIRD_PARTY_LICENSES.md) and [space layer notes](vendor-media/space/CREDITS.txt) describe the source families. Some archives contain several versions of a mosaic. The links identify matching products or mission references. Only a recorded conversion or matching input hash establishes the exact source file.

## Three priorities for close views

1. **Keep the terrain fixed under the action.** Anchor vents to mapped sites, preserve the facing hemispheres of locked pairs and give irregular moons one complete surface. A camera approaching from a different side should find the same features. Check Io against Jupiter and the shadows along the south pole of Enceladus.
2. **Hide joins without adding terrain.** Triton has a sharp coverage boundary. It can cross the centre of the disc as the viewpoint turns. Check the boundary again during a full orbit. Feather the loss of detail locally. Check Mimas and Deimos at the longitude wrap before softening any other area.
3. **Keep the weather recognisable as it moves.** Give the cloud belts slight relative motion, preserve Jupiter's oval and avoid a second bright cap on Uranus. On Neptune, break up the conspicuously straight white streaks with small changes in length, opacity and spacing. Use the existing sample and the planet's latitude where possible.

A fair comparison repeats the same camera pose, simulation time, exposure, field of view, viewport and device pixel ratio.

## Map inventory

`P` means `assets/planets`, `M` means `assets/planets/moons` and `S` means `vendor-media/space`. Dimensions refer to the files before any device limits. The legacy Jupiter alternative appears in this inventory for traceability. The release uses OPAL at both resolutions. This inventory excludes stellar maps and procedurally generated effects.

The [IAU Gazetteer](https://planetarynames.wr.usgs.gov/TargetCoordinates) specifies which way longitudes increase. In the table, E and W denote positive east and west. The number gives the fraction of the image width at longitude zero. A question mark flags a weaker registration or uncertain projection. Clouds have no fixed surface landmarks.

To reproduce the edge test, decode each image to RGB with Pillow and convert to eight bit `L`. Exclude `floor(height / 12)` rows from each pole. Average the absolute difference between the first and last column over the remaining rows. Compare it with the average over all adjacent horizontal pairs inside the same strip. Differences are in encoded levels out of 255. A smooth area can give a large ratio even when the absolute change is invisible. Packed channels carry unrelated quantities.

| Local file | Pixels | Edge / interior | Meridian | Origin and interpretation |
| --- | ---: | ---: | --- | --- |
| `P/mercury-4k.webp` | 4096 × 2048 | 18.52 / 16.87 | W .5 | [Solar System Scope](https://www.solarsystemscope.com/textures/), MESSENGER, reduced from 8K |
| `P/venus-4k.webp` | 4096 × 2048 | 1.21 / 0.44 | Clouds | Solar System Scope, stylised cloud top colour |
| `P/mars-4k.webp` | 4096 × 2048 | 3.04 / 2.32 | E .5 | Solar System Scope, Viking colour reference, fixed polar ice |
| `P/jupiter-4k.webp` | 4096 × 2048 | 6.22 / 1.96 | Weather | [Hubble OPAL 2019](https://esahubble.org/images/heic1914b/) with polar fill based on Cassini |
| `P/saturn-4k.webp` | 4096 × 2048 | 0.82 / 0.14 | Weather | Solar System Scope, Cassini colour reference |
| `P/uranus-2k.webp` | 2048 × 1024 | 0.18 / 0.02 | Weather | Solar System Scope, locally added northern hood and bands |
| `P/neptune-2k.webp` | 2048 × 1024 | 0.77 / 0.18 | Weather | Solar System Scope, locally added high cloud streaks |
| `S/earth-day.webp` | 4096 × 2048 | 0.62 / 1.83 | E .5 | [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/), Terra MODIS, August 2004 |
| `S/earth-day-2k.webp` | 2048 × 1024 | 0.68 / 2.24 | E .5 | Reduced daylight mosaic, colours averaged in linear light |
| `S/earth-clouds.webp` | 2048 × 1024 | 15.99 / 10.80 | E .5 | [Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/), 2002, visible and thermal infrared opacity proxy |
| `S/earth-night.webp` | 4096 × 2048 | 0.03 / 0.97 | E .5 | [Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), Suomi NPP VIIRS, 2016, greyscale |
| `S/earth-water.webp` | 4096 × 2048 | 0.52 / 1.66 | E .5 | [Natural Earth](https://www.naturalearthdata.com/downloads/10m-physical-vectors/), land and lakes, 16 samples per texel |
| `S/earth-surface.webp` | 4096 × 2048 | packed | E .5 | Night lights, water and [ETOPO1](https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.html) ice surface elevation |
| `S/earth-surface-2k.webp` | 2048 × 1024 | packed | E .5 | Reduced packed map for the Earth sequence |
| `S/moon.webp` | 2048 × 1024 | 6.26 / 5.37 | E .5 | [LRO CGI Moon Kit 4720](https://science.nasa.gov/svs/cgi-moon-kit/), LROC WAC colour, reconstructed polar areas |
| `S/moon-height.webp` | 2048 × 1024 | 2.96 / 2.34 | E .5 | Same kit, LOLA laser altimetry converted to eight bits |
| `S/jupiter-opal-2k.webp` | 2048 × 1024 | 4.79 / 2.12 | Weather | Local downsample of the credited 4K map, same orientation |
| `media/space/jupiter.webp` | 2048 × 1024 | 4.79 / 2.12 | Weather | Public alias of `S/jupiter-opal-2k.webp`. The uncredited earlier alternative is excluded. |
| `M/phobos.webp` | 1536 × 768 | 11.79 / 9.75 | W .5 | [Phil Stooke, PDS and USGS](https://astrogeology.usgs.gov/search/map/phobos_viking_global_mosaic_5m), Viking composite |
| `M/deimos.webp` | 1024 × 512 | 18.41 / 2.14 | W .5? | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Mars%20-%20Deimos), two named craters |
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
| `M/miranda.webp` | 1024 × 512 | 4.35 / 1.73 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Miranda), incomplete northern coverage |
| `M/ariel.webp` | 1024 × 512 | 1.26 / 0.87 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Ariel), incomplete northern coverage |
| `M/umbriel.webp` | 1024 × 512 | 3.41 / 0.44 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Umbriel), incomplete northern coverage |
| `M/titania.webp` | 1024 × 512 | 3.25 / 1.17 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Titania), incomplete northern coverage |
| `M/oberon.webp` | 1024 × 512 | 3.59 / 1.23 | E .5 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/master/Images%20and%20Textures/Uranus%20-%20Oberon), incomplete northern coverage |
| `M/triton.webp` | 2048 × 1024 | 8.04 / 2.63 | E .5 | [Voyager 2 PIA18668](https://science.nasa.gov/photojournal/map-of-triton/), 1989 encounter mosaic |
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

## Rotation, seams and colour

### Geometry

* Keep longitude on repeat and clamp each pole separately. Allow continuous UVs through the wrap so that the texture sampler sees the right derivatives. On a sphere sampled at `u + drift`, a positive offset moves a feature towards smaller local `u`. Reverse this offset for ordinary prograde rotation. With Uranus tilted by about 98°, another sign reversal would undo the apparent retrograde motion. Venus follows the westward upper clouds.
* In the orbital plane used by [the solar scene](src/scene-solar.js), a moon at `(cos(a), 0, sin(a))` follows a rotation about negative local Y. The simple locked sphere uses `rotation.y = -a + 2π × u0` for a subplanet longitude of zero. Check the near side again at a quarter and half turn. Keep a single time reference for [Pluto and Charon](https://science.nasa.gov/dwarf-planets/pluto/moons/charon/). The [Pluto mosaic](https://science.nasa.gov/photojournal/global-map-of-pluto/) places the hemisphere facing Charon across the wrap. Charon faces Pluto at the centre of its map. Poses are staged for viewing and the timing is compressed.
* The unchanged source columns at `width - 2, width - 1, 0, 1, 2` average about 146, 146, 100, 160, 146 on Mimas and 170, 151, 169, 168, 168 on Deimos. Check these outlying columns at more than one mip level. The 4K Jupiter wrap also exceeds the strongest interior column transition (6.23 against 3.19). Periodic sampling alone cannot remove mismatched values already in the image.
* Internal boundaries need different treatment. The transition around `u = 0.303` and `0.735` on Triton is a coverage change. Preserve low contrast in unobserved areas, including the winter hemispheres of the [Uranian moons](https://science.nasa.gov/photojournal/south-polar-view-of-miranda/) and the southern gaps on [Pluto and Charon](https://science.nasa.gov/photojournal/global-mosaics-of-pluto-and-charon/). Some shadows are baked into the mosaics. Only apply terrain normals where a separate relief layer supports them.

### New Horizons coverage

Pluto and Charon show joins inside the maps. Rotating the view can move them away from the centre but leaves them visible in free flight. These coordinates estimate the limits in the local files, with image rows counted downwards.

* Pluto's southern fill begins near `vImg = 0.665`. Between `u = 0.29` and `0.57`, measured terrain extends as far as `vImg = 0.81`. A thin dark cut crosses the extension near `vImg = 0.71` from `u = 0.31` to `0.41`. Evaluate the coverage in the rotating map frame.
* Charon has a change in resolution as well as a southern gap. The upper join passes through roughly (0, 0.16), (0.16, 0.26), (0.24, 0.43), (0.32, 0.59), (0.45, 0.70), (0.70, 0.42), (0.84, 0.19) and (1, 0.16). The lower gap begins around `vImg = 0.64` to `0.70`. Apply separate transitions to preserve detail between them.

### Colour and atmospheric motion

| Body | Visual check against observations |
| --- | --- |
| Mercury, Venus, Mars | Compare the grey terrain in [MESSENGER's natural colour panel](https://science.nasa.gov/photojournal/mercury-in-true-and-enhanced-color/), ivory cloud cover in [Venus Express](https://www.esa.int/Science_Exploration/Space_Science/Venus_Express/The_light_and_dark_of_Venus) and ochre plains in [Hubble's view of Mars](https://science.nasa.gov/asset/hubble/true-color-image-of-mars/). Keep ultraviolet contrasts subdued in visible light. The map of Mars represents one ice distribution. |
| Earth | Check against [Galileo over the Pacific](https://science.nasa.gov/photojournal/earth-pacific-ocean/). Keep the solar reflection tied to water and the moving cloud layer separate. Daylight, lights and clouds come from different years. |
| Jupiter | The red oval in the 27 June 2019 map peaks near `u = 0.207`, 22.6° south by the strongest 32 × 32 patch of red minus green. Leave room around its core, about 13° to 32° south, when shearing neighbouring bands. [JunoCam](https://science.nasa.gov/photojournal/jupiters-great-red-spot-in-true-color/) shows fine wakes and a muted red. [OPAL](https://science.nasa.gov/missions/hubble/nasas-hubble-celebrates-decade-of-tracking-outer-planets/) shows the changes over time. |
| Saturn | Compare the [Cassini colour view](https://science.nasa.gov/photojournal/saturn-in-color/) with its [northern hexagon](https://science.nasa.gov/photojournal/saturns-hexagon-as-summer-solstice-approaches/). Keep the polygon close to the pole and the ring shadow aligned with the light source. |
| Uranus | The source already has a bright northern hood. At 80° north and south its mean RGB values are about (135, 209, 219) and (75, 144, 158). A second hood driven by instantaneous sunlight could brighten both poles. Retain one season consistent with the [Hubble record](https://science.nasa.gov/missions/hubble/20-year-hubble-study-of-uranus-yields-new-atmospheric-insights/). |
| Neptune | The source averages about (34, 100, 188). Use the subtler difference from Uranus reported by [Irwin and colleagues](https://doi.org/10.1093/mnras/stad3761). [VLT MUSE](https://www.eso.org/public/images/eso2314a/) and [Keck](https://keckobservatory.org/clouds-on-neptune-perform-a-surprise-disappearing-act/) constrain spots and how sparse the clouds can be. Use [Webb near infrared](https://science.nasa.gov/asset/webb/neptune-nircam/) for their shapes only. |
| Titan | Cassini ISS used a narrow window around 938 nm to see through the haze. Keep the surface faint beneath the [visible amber atmosphere](https://science.nasa.gov/photojournal/cassinis-view-of-titan-natural-color-composite/). |

RGB values above are eight bit measurements of the local files, before lighting and display transforms. They describe the artwork. The simulated weather has no forecast date.

### Memory and sampling

Choose the smaller Earth pair together. The packed map stores night lights in red, water coverage in green and rescaled positive elevation in blue. Treat this map, cloud opacity, water coverage and lunar elevation as data. The separate Earth elevation file mentioned in historical credits is absent from this inventory. Keep the colour layers in their declared colour space.

These are the width limits requested by the scenes at the time of the texture audit. A smaller source, the engine or the device can impose a lower limit. Compare the same scene and camera before changing a limit.

| Layer | Standard width | Lean width |
| --- | ---: | ---: |
| Mercury, Venus, Mars, Jupiter and Saturn | 4096 | 1024 |
| Jupiter fallback | 2048 | 1024 |
| Uranus, Neptune and Pluto | 2048 | 512 |
| Earth daylight and the packed map in the Earth sequence | 4096 | 2048 |
| Earth clouds, separate night lights, lunar colour and lunar height | 2048 | 1024 |
| Separate water coverage and Ceres | 1024 | 512 |
| Io, Europa, Ganymede, Callisto, Enceladus, Mimas, Iapetus and Triton | 2048 | 512 |
| Other moons in the planetary approach apart from Earth's Moon | 1024 | 256 |

A 4096 × 2048 RGBA8 upload needs about 42.7 MiB with all mip levels. At 2048 × 1024 it needs about 10.7 MiB. These estimates exclude decoding, staging, driver padding and copies. Inspect which maps are resident before summing costs. The file size and the capped texture width do not predict peak decode memory. Check [the Earth scene](src/scene-earth-gaia.js) as well as the planetary approach. The texture checks here include no GPU timing or physical device measurements.

## Credits and reuse

The following distinctions apply to the existing artwork. Comparison images above are links only. In particular, Björn Jónsson's JunoCam processing carries a separate noncommercial share alike credit. Do not copy it into the texture collection under a general NASA credit.

* **Solar System Scope and Hubble.** [Solar System Scope](https://www.solarsystemscope.com/textures/) notes added saturation and invented terrain where coverage is missing. The planet maps have been graded, resized and converted to WebP. Preserve the source link, describe modifications, retain [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and follow the [ESA/Hubble terms](https://esahubble.org/copyright/). Credit for heic1914b is NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley). The OPAL product lacks coverage beyond 80° latitude. The project blends the poles from Solar System Scope using Cassini imagery from about 78°.
* **Jupiter fallback.** [The conversion script](scripts/pack-jupiter.mjs) checks the source hash, wraps longitude before Lanczos resampling and retains the credit in XMP. Run `node scripts/pack-jupiter.mjs --check` to verify the 223,388 byte derivative without writing a file. Its SHA256 is `b37e0e0bd47f0899cf01d93cdea089dc635eea672932b33c2a54af50ffb2a710`. [The build](scripts/build-dist.mjs) copies this derivative to `media/space/jupiter.webp`. The earlier map used a different registration and lacked a matching credit. It is excluded from the release.
* **Earth and Moon.** Credit NASA Earth Observatory, Reto Stöckli and Robert Simmon for the Earth layers, Joshua Stevens and Miguel Román for the night lights, and NASA Goddard Scientific Visualization Studio, Ernie Wright (USRA), NASA, Arizona State University and the LOLA team for the Moon. [NASA Earth Science](https://science.nasa.gov/earth/faq/) allows reuse unless a separate copyright applies. [NASA SVS](https://science.nasa.gov/svs/svs-faq/) treats its content as public domain subject to individual exceptions. [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) and [NOAA ETOPO1](https://www.ngdc.noaa.gov/mgg/global/dem_faq.html) are public domain. The rescaled relief is unsuitable for navigation.
* **Mission mosaics.** Preserve NASA/JPL-Caltech/Space Science Institute/Lunar and Planetary Institute and Paul Schenk for the six enhanced Cassini mosaics. The project rebalanced their colours. Retain NASA/JPL-Caltech/Space Science Institute for Titan, NASA/JPL-Caltech/Lunar & Planetary Institute and Paul Schenk for Triton, NASA/JPL-Caltech/UCLA/MPS/DLR/IDA for Ceres and NASA/Johns Hopkins University Applied Physics Laboratory/Southwest Research Institute for New Horizons. Follow the [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) and [JPL image policy](https://www.jpl.nasa.gov/jpl-image-use-policy/). Check individual notices for partner rights and avoid implying endorsement.
* **Archive products.** Credit the USGS Astrogeology Science Center and the mission teams for the Jovian mosaics. The Phobos reference credits Phil Stooke and the Planetary Data System. [USGS guidance](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) distinguishes federal work from third party contributions. [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) makes its models and textures freely available subject to NASA usage guidance. The repository alone cannot establish an observing date or a uniform spatial resolution.
* **Europa.** Seek9750 identifies the Commons upload as their own work under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The local credits relate the map to Voyager, Galileo and USGS. The upload record alone does not establish that full processing history. Preserve the contributor and source link and check the underlying inputs before attributing specific pixels to a mission.
