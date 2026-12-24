# Where the stars are

The 2,648 stars that you can visit come from [release 2.0 of the star catalogue](https://doi.org/10.5281/zenodo.25581101). The map places the Sun at (0.53, 0.0013, 0). One unit spans 50,000 light years. From the Sun, Galactic longitude zero points towards negative X, longitude 90° towards positive Z, and north towards positive Y.

The check converts right ascension and declination at [Gaia's J2017.5 reference epoch](https://gea.esac.esa.int/archive/documentation/GDR4/Gaia_archive/chap_datamodel/sec_dm_main_source_catalogue/ssec_dm_gaia_source.html) using [ESA's Galactic pole and node angles](https://gea.esac.esa.int/archive/documentation/GDR4/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html), independently of the app's matrix. All mapped directions agree within rounding. The largest difference, 0.2494 arcseconds, measures internal agreement only.

| Film order | Find | Galactic longitude | Galactic latitude | Distance |
| --- | --- | --- | --- | --- |
| 1 | 10 | 117.7269° | -5.2064° | about 4,500 light years |
| 2 | 4 | 70.3795° | -9.3979° | about 2,000 light years |
| 3 | 53 | 83.1006° | -4.9835° | about 4,200 light years |
| 4 | 5 | 275.7514° | -31.3958° | uncertain, about 100,000 light years |

## How to read depth

* The distances of these stars are the ones of the catalogue. They come from a Gaia model of the light of each star, which allows for dust.
* For 2,378 stars the parallax is at least five times its error. The app shows their distance as "about", from 120 to 27,000 light years.
* For the other 270 stars Gaia could not measure the distance well. They stand at the place that the model gives, and the app says that the distance is uncertain. For 12 of them the model names more than 160,000 light years, which the catalogue itself calls doubtful.

## All 46,337 checked stars

`data/study-stars.bin` holds the measured place of every star on the run list. The values come from the main source table of Gaia DR4, asked for with the 46,337 public numbers of the study on 22 December 2026. All were found. Every position lies in the sky pixel that its number encodes. The marks of the 2,648 stars to visit come from release 2.0.

One rule places all stars of this cloud, the rule of version 1.0 of the study: the published parallax must be at least five times its error. The distance in parsecs is 1,000 divided by the parallax in milliarcseconds.

| Group | Stars |
| --- | ---: |
| Distance known to 10 per cent | 36,085 |
| Distance known to 20 per cent | 5,190 |
| **On the map** | **41,275** |
| Parallax too weak for a distance | 2,714 |
| No parallax published | 2,348 |
| **Direction only, on no map** | **5,062** |

From outside the Milky Way only the 41,275 stars with a measured distance are drawn. The other 5,062 have a measured direction and no known depth. They appear only on the sky seen from the Sun and fade out 50 to 600 light years away from it.

**Known limits**

* Gaia's parallaxes are a little too small. ESA publishes a correction for each star, calls it tentative, and asks for it to be subtracted. The map does not use it, so that the points agree with the published distances of the study. With it, stars would stand nearer: by 10.6 per cent in the median, by 24.5 per cent or more for one star in twenty, and by 60.5 per cent at most. Measured on the 38,295 placed stars that have a correction. For 2,980 placed stars the archive gives none.
* The sign of the correction can be checked with two galaxies of known distance. Stars of the run list towards the Large Magellanic Cloud have a mean parallax of -0.038 milliarcseconds as published and +0.025 with the correction. Its distance of 49.6 kiloparsecs asks for 0.020. Towards the Small Magellanic Cloud the values are -0.049 and +0.015, and 0.016 is expected.
* Star clusters say the same for brighter stars. The Gaia stars below were compared with 1,332 open clusters within 9,800 light years ([Hunt & Reffert 2023](https://doi.org/10.1051/0004-6361/202346285)) and with 21 globular clusters ([Baumgardt & Vasiliev 2021](https://people.smp.uq.edu.au/HolgerBaumgardt/globular/)). By the published parallax they would stand 4 to 16 per cent beyond the open clusters and 47 per cent beyond the globular ones. With the correction the difference is below 1 per cent and 3 per cent. The distances of the open clusters contain a similar correction of an earlier release, those of the globular clusters rest mostly on motions and star models.
* The cloud shows where Gaia can measure stars of this brightness, and which stars the study checked. It does not show the shape of the Galaxy. Streaks that point at the Sun are errors in distance.
* Brightness is the measured G. On the screen its range is pressed together: a star 100 times brighter gets about 4 times the light. In the film, stars nearer than 15,000 light years to the Sun are drawn fainter, down to a tenth, because their light would add up to a white patch. Marked stars keep their light. Colours are BP minus RP as Gaia received them, reddened by dust. Two stars have no colour and are white.
* The mark of the stars that were looked at closely follows release 2.0. The file still holds older classes of version 1.0, which the page does not name.

The older file `data/catalog.bin` is no longer drawn or published. 46,010 of its 46,337 points were generated inside sky fields. `scripts/test-positions.mjs` still proves it.

## How small a part this is

The Milky Way view shows the stars of this study and no others. The panel says so and names the share. ESA gives [about 100 thousand million stars](https://www.esa.int/Science_Exploration/Space_Science/Herschel/How_many_stars_are_there_in_the_Universe) for the Milky Way, and up to ten times as many. The panel takes the lowest number, so 46,337 stars are at most 0.00005 per cent, or about 1 star in 2 million. Both figures are rounded so that they never claim too much. A switch narrows the picture to the stars that were looked at closely. The number comes from the loaded data.

The light of the Milky Way behind the stars is a model. Its generated points are off while real stars are on screen.

## The most luminous Gaia stars

The film alone shows this set of 302,156 real stars. They are not part of the study. Gaia DR4 lists 2,000,033,276 sources, and these are the ones that pass every step:

| Step | Stars left |
| --- | ---: |
| Downloaded: corrected parallax above 10 times its error, G below 17.5, luminous or hot, with corrected values for hot stars | 1,750,277 |
| At least 300 times the light of the Sun after dust | 1,285,826 |
| Distance uncertain by at most 100 parsecs, or 330 light years | 329,441 |
| RUWE below 1.4: the star moves like a single point of light | 302,175 |
| Astrometry not flagged as unreliable | 302,160 |
| Colour and reddening published | 302,156 |

**Distance.** Here ESA's tentative correction is subtracted, as the documentation of the archive asks, because no published distance of the study is involved and luminosity depends on it. About 0.4 per cent of the luminous stars have no correction in the table (51 of 12,183 in three sample areas) and are missing. Two limits hold together. The published error must be less than a tenth of the corrected parallax, and the error of the distance that follows from it at most 100 parsecs, or 330 light years. The second limit decides beyond 1,000 parsecs. Half of the stars lie within 8,149 light years, nine in ten within 11,349, the farthest at 15,763. The stars of the study on top keep the study's distances, so they stand about 10 per cent farther out than they would by this rule.

**Check.** 577 of the downloaded stars belong to Omega Centauri. Their median distance is 5,390 parsecs, 5,430 are published.

**Luminosity.** Absolute magnitude in the G band, from G, the distance and the published extinction `ag`. The Sun has 4.67 ([Casagrande & VandenBerg 2018](https://arxiv.org/abs/1806.01953)), so 300 times its light in this band means minus 1.52 or brighter.

**Colour.** BP minus RP with the published reddening taken off, through the measured table of `src/star-colours.js`. This is the colour of the star itself. The colour Gaia received is redder. It belongs to the view from the Sun and would be wrong from any other place. The file holds both numbers.

**File.** 32 bytes of header, then 9 bytes for each star in columns: Galactic longitude, latitude and logarithm of distance (16 bits each), absolute magnitude, BP minus RP, reddening (8 bits each). Rounding moves a star by at most 0.003 degrees and 0.007 per cent of its distance. The most luminous star comes first, so the first part of the file is a valid smaller set.

**What the picture cannot show, and shapes that are not real**

* The cloud has an edge because distances become uncertain there. The Galaxy goes on.
* Dark wedges that start at the Sun are dust. Stars behind it are too faint, or their distance is too uncertain.
* Groups of young stars look drawn out towards the Sun, by some hundred light years. That is the error in distance that is left. A first version allowed 10 per cent at any distance, which is 2,000 light years at 20,000. The groups then became long streaks around the Sun, like an explosion. No star was moved to repair this. Stars with a larger error were left out. Across the line of sight the places are exact.
* The cloud looks round from above because the same error is reached at about the same distance in every direction. The Galaxy has no such disc around the Sun.
* The layer is exposed like a photograph. Among the stars the exposure is 8 times shorter than far outside, and at the Sun 20 times, so that the band of the Milky Way keeps its colours and its dark clouds. Far outside it is short enough for the arms of the model to shine through. At every place the stars keep their true ratios to each other. In the film the exposure grows with the distance, up to 2.7 times at 181,000 light years from the Sun. Two views from different places cannot be compared in brightness.
* Seen from the Sun, the glow behind the stars is not made of them. It is NASA's map of the sky (Deep Star Maps 2020), drawn from star catalogues that include Gaia. Some stars are therefore in both, at the same place on the sky.
* Near stars pass the limit on the distance more easily than far ones. The cloud therefore thins out faster than the Galaxy does.
* An error of 0.01 milliarcseconds in the tentative correction would shift a star at 10,000 light years by 3 per cent and one at 25,000 light years by 8 per cent.
* About 3 million double stars have no parallax in this table and are missing ([known issues](https://www.cosmos.esa.int/web/gaia/dr4-known-issues)). So are some of the brightest stars in the sky, which are too bright for Gaia.
* Stars without a published extinction cannot be judged and are missing. In the same three areas none of them is luminous enough before dust is taken off.
* The download also asked for a published parallax above five times its error. In the three areas this left out 422 luminous stars. None of them could have met the limit of 100 parsecs.
* The extinction comes from a fit to each star's own light. For 71,213 hot stars in the whole table the wrong set of parameters was copied in. The right values were fetched as ESA describes, and 4,079 stars of the set carry them. With the wrong values the set would have had 302,331 stars.

**How the two files are made.** `scripts/pack-gaia-stars.mjs` and `scripts/pack-study-stars.mjs` hold every query to ESA's Gaia archive, every rule and the format. The archive was asked on 22 December 2026, without a login. With the rows of that day both scripts give the two files in `data/` again, byte for byte. The downloads themselves are not part of the repository.

## Field notes

Of 300 Field notes, 66 landmarks point to objects and 34 to fields, without assigning distances. The other two collections, *Images* and *Findings and ideas*, supply no coordinates.

Run `node --test scripts/test-positions.mjs` from the app directory with Node.js 24. The checks exercise local data and coordinate functions without rendering the camera view.

Gaia data © ESA/Gaia/DPAC, CC BY-NC 3.0 IGO. Derived catalogue CC BY-NC 4.0.
