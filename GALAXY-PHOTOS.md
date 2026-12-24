# Photographs of galaxies in the Cosmic Web

2,547 galaxies of the interactive Cosmic Web map are drawn from real photographs. Each photograph sits at the map position of the galaxy it shows. That position is derived from a catalogue: the direction is measured, and the distance follows from the redshift. For 147 photographed galaxies in the direction of Virgo the map distance was adjusted, as explained below. The adjustment does not show that a galaxy belongs to the Virgo Cluster. The other galaxies keep the modelled light described in [Measured galaxy shapes](2MRS-SHAPES.md).

## What is measured and what is not

- **Measured.** The light in each picture, taken in three colours by telescopes in Arizona and Chile, apart from the changes listed under Processed. The direction, the angular size, the axis ratio and the position angle come from the 2MASS catalogues.
- **Derived.** The distance. It is an estimate from the redshift in an expanding Universe, so the motion of a galaxy inside its group shifts it. Towards Virgo such motions would stretch the map along the line of sight. For 188 galaxies within 10 degrees of Virgo and below 2,000 km/s the map uses `54 + 0.28 × (D - 54)` million light-years instead of `D`. The rule looks only at direction and velocity. It is an adjustment for display, no measurement of depth and no proof that a galaxy is a member of the cluster.
- **Enlarged.** Galaxies in the map are drawn far larger than their true size compared with the distances between them. The interface says "enlarged galaxies". Photographed galaxies are enlarged most.
- **Reconstructed.** A telescope on Earth sees a galaxy from one side only. For any other direction the picture is laid on a thin disc with the measured angle, and that disc is tilted. The true three-dimensional shape is unknown. The sign of the tilt is unknown as well. The disc is a little rounder than the measured ellipse: its axis ratio is 1.2 times the measured one plus 0.06, at least 0.32 and at most 1. The processed photograph on this disc can open to at most 2 times that adjusted ratio. A galaxy with a measured ratio of 0.1 is drawn with 0.32 and opens to at most 0.64, more than six times its measured width. It never becomes a round face. When the view crosses the edge of the disc, the two sides blend over about 9 degrees.
- **Processed.** A heuristic clean-up replaces peaks that look like stars of the Milky Way in front of a galaxy, or like neighbours. It does not know what they are. It can leave such a star, and it can replace a real star cluster of the galaxy. The light of the sky is subtracted as an estimate, and gaps of the detectors are filled with estimated light. In 555 pictures the red light is an estimate from the other two colours. The brightness is compressed and the colours are strengthened. Pictures of different galaxies are matched in brightness, so the brightness on screen is not a measurement.

The film keeps the modelled light. **Measured galaxies only** shows points without any galaxy pictures.

## Source

| Item | Value |
| --- | --- |
| Images | DESI Legacy Imaging Surveys, Data Release 11, layer `ls-dr11`, bands g, r and z |
| Publisher | Legacy Surveys team (DECaLS, BASS and MzLS), images served by D. Lang, Perimeter Institute |
| Cutouts | `https://www.legacysurvey.org/viewer/fits-cutout`, described in the [DR11 documentation](https://www.legacysurvey.org/dr11/description/) |
| Licence | [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/), stated on the [image use page](https://www.legacysurvey.org/acknowledgment/), read on 22 December 2026 |
| Required credit | Legacy Surveys / D. Lang (Perimeter Institute) |
| Coordinates | Right ascension and declination, J2000, from the 2MASS Redshift Survey table. Tangent projection, north up, east left |
| Units | Nanomaggies per pixel, linear |
| Scale | 0.593 to 12.3 arcseconds per pixel, chosen for each galaxy. The native scale of the survey is 0.262 |
| Requests | 3,706 requests for cutouts of 96 to 384 pixels on 22 December 2026, one or two at a time with pauses. 3,133 answers stay on file, one for each galaxy |
| Coverage | Public folders of the survey with one entry for each brick of a quarter of a degree, described on the [DR11 files page](https://www.legacysurvey.org/dr11/files/), 277 of them read on 22 December 2026 |
| Catalogue | [2MASS Redshift Survey](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html), file `heasarc_twomassrsc.tdat.gz`, SHA-256 `7ae5f2560b4abc4d6857a665139ffcd77f870a4be90a5501c46e9d7c702e75e7`. Shapes from [2MRS-SHAPES.md](2MRS-SHAPES.md) |

SDSS and Pan-STARRS1 were not needed. Galaxies outside the Legacy Surveys keep the modelled light. No second image source is mixed in.

## Selection

The size formula for galaxies without a photograph was evaluated on the processor for 133 camera positions: the overview, a slow turn around it, Virgo, the Local Group, the named clusters and points on the flights to all of them. The galaxies were ranked by the area they cover there. The overview and Virgo count most. Of the 7,597 galaxies in the third row, 338 pass this limit in the overview itself.

| Step | Galaxies |
| --- | ---: |
| Rows of the 2MASS Redshift Survey in the map | 43,448 |
| Measured shape and a usable type | 25,199 |
| Drawn at least 16 pixels wide in one or more views | 7,597 |
| More than 12 degrees from the plane of the Milky Way | 7,157 |
| Chosen, most visible first | 3,600 |
| Outside the images: no brick of the survey at this place, or a blank picture | 477 |
| No light in 2 per cent of the frame or more in at least one band | 230 |
| Large repaired area | 197 |
| Crowded field | 4 |
| Large neighbour on one side | 81 |
| Too faint against the sky | 0 |
| Broken colour | 30 |
| Rejected by eye | 34 |
| **Used** | **2,547** |

The images do not cover the whole sky. The survey divides the sky into bricks of a quarter of a degree, and a place without a brick has no image. That holds for 468 of the chosen galaxies. At 9 more the service returned a blank picture although a brick exists there. In 230 pictures, most of them at the edge of the survey, a part of the frame or a whole band is missing.

The service answered 128 requests with a general server error, all of them for places without a brick. An error alone shows nothing, though: it also came for a test picture of M61, which the images do contain. For that reason the script asks again after an error, but not where the survey has no brick. In later, slower runs on the same day all 96 galaxies with a brick and without a picture answered. Each of these pictures has a gap or is blank, so no photograph was gained.

The Perseus Cluster lies outside the images. Of the chosen galaxies, 108 stand within 2.5 degrees of NGC 1275 in the sky, and none of these places has a brick. The images from the southern telescope end near declination 23 degrees in this part of the sky, while the cluster stands at 41.5 degrees, and the northern telescopes covered only the other side of the Milky Way. Its galaxies keep the modelled light.

A pixel counts as empty when its working copy holds exactly zero, which means less than one millionth of a nanomaggy. The service leaves such tiny remains in places where it has no data.

The choice depends on size on screen, so the photographed galaxies are nearer and brighter than the average. They are not a sample for statistics.

## Processing

`scripts/build-galaxy-photos.mjs` performs these steps for each galaxy.

1. **Centre.** Move the optical nucleus to the centre of the picture, by at most 0.11 semi-major axes.
2. **Sky.** Take the clipped median of the outer frame as sky and subtract it in each band.
3. **Bands.** z, r and g become red, green and blue, multiplied by 2.1, 3.35 and 6.4. In 555 pictures the red channel is a reconstruction by a rule of thumb and not the measured z band, see below.
4. **Gaps.** Fill a pixel without data in one band from the other bands, with the mean colour at that distance from the centre.
5. **Stars and neighbours.** Search for narrow peaks and replace them. This is a heuristic. It identifies neither stars nor star clusters, so a star in front of the galaxy can stay, blue ones most easily, and a real star cluster can be replaced.
   - A peak counts only where it stands on one side: it must be at least 1.18 times as bright as the same place in the picture turned by 180 degrees, plus three times the noise. The innermost 0.14 elliptical radii are left alone. An elliptical radius is measured along an ellipse close to that of the catalogue, in semi-major axes.
   - It must also exceed the light around it by a factor, plus four times the noise. The light around it is the second brightest of twelve points on a small circle.
   - In an elliptical or lenticular galaxy, of type 0 or below, with an axis ratio above 0.5 this factor is 1.04, and colour does not count.
   - In every other galaxy the factor is 1.9 for a blue peak and 1.14 for any other. A peak is blue only if it lies inside 1.7 elliptical radii and its ratio of red to blue light is below 94 per cent of the mean ratio on that circle. This higher limit is meant to preserve possible young star clusters. A blue peak farther out is treated like any other.
   - Towards the centre, inside 0.4 semi-major axes, the factor rises by up to 0.1 in the first group and up to 0.6 in the second.
   - The replaced area grows outwards until its light joins that of the galaxy. It takes the light from the other side, or a smooth surface through its edge.
6. **Turn and scale.** Rotate the long axis to the horizontal and scale the picture to the measured ellipse, with 1.4 to 2.15 semi-major axes from the centre to the edge.
7. **Edge.** Subtract the light left at the rim and fade to black along the ellipse.
8. **Brightness and colour.** Set the exposure from the mean light inside the measured ellipse. Compress the brightness with an inverse hyperbolic sine. Compare each pixel with the light around it in the same picture and raise that contrast by a factor between 0.56 and 1.55, less where the sky noise takes over. Arms, bars and dust lanes stand out more than in the raw image. This step adds nothing that the picture did not contain after step 7. Multiply small differences from grey by 2.3 and strong ones by less. The same constants apply to every galaxy.

### Reconstructed red

In many pictures from the northern telescopes the z band looks too faint for a galaxy, as if the subtraction of the sky had taken some of its light. The pages of the survey for Data Release 11 do not describe such an effect, so this reading rests on the pictures alone. The script looks for it with one comparison: the total light in r, weighted as above, exceeds 1.016 times the geometric mean of z and g. It then replaces the z band with r times the local ratio of r to g, times 1.08, a relation found in the pictures without such a sign.

This is a heuristic colour reconstruction, not a measurement. No case was confirmed with a second image, and a galaxy can meet the rule by its own colour. Three numbers show how far to trust it:

- Among the pictures used, 76 per cent of the northern ones meet the rule (334 of 438), but only 10 per cent of the southern ones (221 of 2,109). Different filters may cause a part of this gap.
- The r band stands above both other bands in 32 per cent of the northern pictures and in 3 per cent of the southern ones. In 189 of the 555 replaced pictures it does. In the other 366 it lies between z and g, as it does in most galaxies, so there the sign is weak.
- If the southern share is what galaxies reach without any lost light, about 267 of the 555 replacements were not needed: all 221 in the south and about 46 in the north. This is an estimate under that assumption, and the true number is unknown.

The replacement raises the total red light above the measured value, by about 18 per cent in the middle case and by more than 59 per cent in one of twenty. The golden tone of these pictures is partly the work of the rule.

### Storage

Red and blue are stored as square roots in the two channels of the graphics texture. Green follows from `1.005 × √(red × blue)`. Across all pictures this changes a colour value by 2.0 of 255 steps on average. The WebP file adds 2.5 steps.

The shader finally multiplies the light by `0.5 + 2 × √(red × blue)`, which gives the bright centre back that the compression had flattened. It fades the outer rim to a circle.

## Limits

- Bands g, r and z reach from blue-green light to the near infrared. The colours are not what an eye would see. Old stars look golden and young stars look blue, as they do in the measured bands. But the colours are strengthened, and in 555 pictures the red light is reconstructed. Small differences in colour between two galaxies are therefore no measurement.
- The survey blurs detail below about one arcsecond. Distant galaxies in the map show less structure than near ones.
- A galaxy whose catalogue ellipse is wrong is cut or rotated wrongly too.
- The front and the back of a galaxy look the same in the map. In reality dust lanes would differ.
- The largest pictures are 256 pixels wide. When the camera arrives at a galaxy the close view with its modelled light takes over.

## Files

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `assets/cosmos/galaxy-photos.webp`, 4096 x 3584 pixels | 682,664 | `021e744f4403e48c86405af39493787bdca25f0852a3105e87981f435b4012ae` |
| `assets/cosmos/galaxy-photos.bin` | 20,404 | `054d1a8df77acc3e2164e096748cf6c63fdfd481938f6819982cdff4bad76f58` |

The picture holds 21 pictures of 256 by 256 pixels, 332 pictures of 128 by 128 pixels, 1,828 pictures of 64 by 64 pixels and 366 pictures of 32 by 32 pixels. On the graphics card it needs 37.3 MB with all smaller copies, a quarter of that on telephones and on devices with a texture limit below 4,096 pixels. Leaving the map gives this memory back, and so does a stay of more than six seconds in a part of the open map that shows no photographs, such as the Milky Way or a direction without one of them. Only the small file stays, and on return the modelled light shows until the photographs are complete again. Both files load when a visitor opens the interactive map for the first time. The start screen and the film do not request them. Without them the modelled light stays.

The table starts with a 28-byte header: ASCII `GPHO`, version 2, the number of pictures, width and height in pixels, an FNV-1a checksum of the catalogue rows, and the length and FNV-1a checksum of the picture file. Each picture follows with eight bytes: the row in `real-galaxies.bin` as an unsigned 32-bit number, its left and upper edge and its side in units of 32 pixels, and 100 times the distance from the centre to the edge in semi-major axes. All numbers are little-endian. The first checksum covers the packed positions of exactly these rows, so a picture cannot land on another galaxy after a change of the catalogue. The second one is part of the address of the picture and is compared with the downloaded file. A picture from an older cache is refused, and the modelled light stays.

## Reproduction

The raw folder must lie outside the repository. It needs the 2MASS Redshift Survey table named above and takes about 300 MB.

```sh
node scripts/build-galaxy-photos.mjs select RAW
node scripts/build-galaxy-photos.mjs bricks RAW
node scripts/build-galaxy-photos.mjs fetch RAW    # again until it reports 0 places open
node scripts/build-galaxy-photos.mjs tiles RAW
node scripts/build-galaxy-photos.mjs atlas RAW --quality=88
node scripts/build-galaxy-photos.mjs proof RAW sheet.jpg
```

`scripts/galaxy-photo-sources.csv` lists the request, its time and the SHA-256 of the answer for every picture used. It stays in the repository and is not part of the site. `atlas` writes it.

`select` notes the SHA-256 of the three catalogue tables in `selection.json`: positions, shapes and Ks brightness. Every later stage that reads the selection compares them first and stops after any change, because a row number can then mean another galaxy. A new `select` gives each row its own coordinates again, and with them its own address in the survey.

Only `bricks` and `fetch` contact the survey, with one request at a time and a pause of at least a second. They stop at the first sign of a limit, after 20 errors in a row, or before they pass the budget given with `--mb`, which is 400 MB for one run. They then print `Stopped` with the reason and end with exit code 2. The next run continues where the last one ended. `bricks` reads the folders of the survey for the galaxies that have no picture yet, and `fetch` leaves out the places without a brick.

**One run of `fetch` is not enough for a clean build.** The 3,133 answers on file hold 539 MB, and all 3,706 requests together transferred 602 MB. After `Stopped`, or while `fetch` ends with a number of open places above 0, repeat it. A place is open while the galaxy has neither a valid picture nor a recorded place without a brick. An error leaves it open. After a sign of a limit wait some hours first. If `bricks` stopped, repeat it before `fetch`. `tiles` names the number of open places as well. `atlas` refuses to run while one is left, lists the rows, and writes no file, so an unfinished download never replaces the shipped pictures.

`fetch` writes one entry for every request to `requests.jsonl`: the address, the time, the status, the SHA-256 of the FITS file and of the smaller working copy that stays on the disk, and the number of empty pixels in each band. One rule decides in all stages whether an entry counts for a galaxy: its address is the one that follows from the catalogue today, and the working copy on the disk has the SHA-256 of the entry. Where no entry counts, `fetch` asks again. `tiles` and `atlas` stop at a working copy or a tile that does not belong to its entry, and `atlas` checks every chosen galaxy before it writes the first file: each one is used or has a reason in the table under Selection. It notes the path and the SHA-256 of its picture in `atlas.json`. `proof` cuts its sheet from exactly this file and stops when the file is missing or has changed.

The first download did not note the time of day. For its pictures the list of sources gives only the day, 22 December 2026, as the dates of the files show. Their second checksum and their numbers of empty pixels were added afterwards from the files on the disk. The server can improve its images between two runs, so a new download need not match the old one byte for byte. `scripts/test-galaxy-photos.mjs` checks the shipped files offline.

## Credit and licence

Images: [Legacy Surveys / D. Lang (Perimeter Institute)](https://www.legacysurvey.org/acknowledgment/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: cut out, turned, scaled, foreground stars replaced by a heuristic that can leave a star or replace a real star cluster, brightness and colour adjusted, combined into one picture, encoded in two channels.

The survey states: "Images are licensed under a Creative Commons Attribution 4.0 International License, and hence may on a non-exclusive basis be reproduced without fee provided the credit is clear and visible. The credit must be presented in a clear and legible manner to all users, with the wording unaltered". The map shows this credit with an active link whenever photographs are visible. A picture saved from the map carries it too, complete and in its caption, with the licence CC BY 4.0, its address and the words "Changed for this view", because a saved picture can travel without the app. `src/galaxy-photos.js` holds the credit. `src/picture-caption.js` builds the caption from what the picture shows and leaves nothing out that is in it. `captureCanvasPng` of Salt Engine writes that caption and enlarges a picture below 320 x 180 pixels to that size. If the text still finds no room, no picture is saved.

### Official Legacy Surveys acknowledgement

The Legacy Surveys consist of three individual and complementary projects: the Dark Energy Camera Legacy Survey (DECaLS; Proposal ID #2014B-0404; PIs: David Schlegel and Arjun Dey), the Beijing-Arizona Sky Survey (BASS; NOAO Prop. ID #2015A-0801; PIs: Zhou Xu and Xiaohui Fan), and the Mayall z-band Legacy Survey (MzLS; Prop. ID #2016A-0453; PI: Arjun Dey). DECaLS, BASS and MzLS together include data obtained, respectively, at the Blanco telescope, Cerro Tololo Inter-American Observatory, NSF’s NOIRLab; the Bok telescope, Steward Observatory, University of Arizona; and the Mayall telescope, Kitt Peak National Observatory, NOIRLab. Pipeline processing and analyses of the data were supported by NOIRLab and the Lawrence Berkeley National Laboratory (LBNL). The Legacy Surveys project is honored to be permitted to conduct astronomical research on I’oligam Du’ag (Kitt Peak), a mountain with particular significance to the Tohono O’odham Nation.

NOIRLab is operated by the Association of Universities for Research in Astronomy (AURA) under a cooperative agreement with the National Science Foundation. LBNL is managed by the Regents of the University of California under contract to the U.S. Department of Energy.

This project used data obtained with the Dark Energy Camera (DECam), which was constructed by the Dark Energy Survey (DES) collaboration. Funding for the DES Projects has been provided by the U.S. Department of Energy, the U.S. National Science Foundation, the Ministry of Science and Education of Spain, the Science and Technology Facilities Council of the United Kingdom, the Higher Education Funding Council for England, the National Center for Supercomputing Applications at the University of Illinois at Urbana-Champaign, the Kavli Institute of Cosmological Physics at the University of Chicago, Center for Cosmology and Astro-Particle Physics at the Ohio State University, the Mitchell Institute for Fundamental Physics and Astronomy at Texas A&M University, Financiadora de Estudos e Projetos, Fundacao Carlos Chagas Filho de Amparo, Financiadora de Estudos e Projetos, Fundacao Carlos Chagas Filho de Amparo a Pesquisa do Estado do Rio de Janeiro, Conselho Nacional de Desenvolvimento Cientifico e Tecnologico and the Ministerio da Ciencia, Tecnologia e Inovacao, the Deutsche Forschungsgemeinschaft and the Collaborating Institutions in the Dark Energy Survey. The Collaborating Institutions are Argonne National Laboratory, the University of California at Santa Cruz, the University of Cambridge, Centro de Investigaciones Energeticas, Medioambientales y Tecnologicas-Madrid, the University of Chicago, University College London, the DES-Brazil Consortium, the University of Edinburgh, the Eidgenossische Technische Hochschule (ETH) Zurich, Fermi National Accelerator Laboratory, the University of Illinois at Urbana-Champaign, the Institut de Ciencies de l’Espai (IEEC/CSIC), the Institut de Fisica d’Altes Energies, Lawrence Berkeley National Laboratory, the Ludwig Maximilians Universitat Munchen and the associated Excellence Cluster Universe, the University of Michigan, NSF’s NOIRLab, the University of Nottingham, the Ohio State University, the University of Pennsylvania, the University of Portsmouth, SLAC National Accelerator Laboratory, Stanford University, the University of Sussex, and Texas A&M University.

BASS is a key project of the Telescope Access Program (TAP), which has been funded by the National Astronomical Observatories of China, the Chinese Academy of Sciences (the Strategic Priority Research Program “The Emergence of Cosmological Structures” Grant # XDB09000000), and the Special Fund for Astronomy from the Ministry of Finance. The BASS is also supported by the External Cooperation Program of Chinese Academy of Sciences (Grant # 114A11KYSB20160057), and Chinese National Natural Science Foundation (Grant # 12120101003, # 11433005).

The Legacy Survey team makes use of data products from the Near-Earth Object Wide-field Infrared Survey Explorer (NEOWISE), which is a project of the Jet Propulsion Laboratory/California Institute of Technology. NEOWISE is funded by the National Aeronautics and Space Administration.

The Legacy Surveys imaging of the DESI footprint is supported by the Director, Office of Science, Office of High Energy Physics of the U.S. Department of Energy under Contract No. DE-AC02-05CH11231, by the National Energy Research Scientific Computing Center, a DOE Office of Science User Facility under the same contract; and by the U.S. National Science Foundation, Division of Astronomical Sciences under Contract No. AST-0950945 to NOAO.
