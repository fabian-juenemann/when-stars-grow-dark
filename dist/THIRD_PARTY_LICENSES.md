# Third-Party Licences & Data Credits

## Application Code vs. Data Licensing
- **Application source code:** Copyright 2026 Fabian Juenemann. Licensed under the Apache License, Version 2.0 (see `LICENSE` and `NOTICE`). Redistribution or derivative works must retain attribution to Fabian Juenemann (Apache-2.0 Section 4(c) and 4(d)).
- **Embedded Gaia DR4 data files (`data/*.json`, `data/*.csv`, `data/*.bin`):** Licensed separately under CC BY-NC 4.0 (derived from ESA Gaia DR4, CC BY-NC 3.0 IGO; not legally reviewed).

## Catalogue & Astronomy Data
- Gaia DR4 dip candidate catalogue (v1.0.0, stage 1, build v1.0.0-stage1-pk1896c; Zenodo v1.0.1 version DOI 10.5281/zenodo.25384688, https://doi.org/10.5281/zenodo.25384688; concept DOI 10.5281/zenodo.25324446, https://doi.org/10.5281/zenodo.25324446; SHA256SUMS 8020266ed44f7e7d4351b364447f22358b0ad9dc868e9dd9dbd4143d7a323561), by Fabian Juenemann: data and documentation CC BY-NC 4.0 (not legally reviewed). Companion pipeline repo (Apache-2.0): https://github.com/fabian-juenemann/gaia-dr4-dip-candidates.
- Gaia DR4 content: Credit ESA/Gaia/DPAC (CC BY-NC 3.0 IGO).
- ZTF DR24 (doi:10.26131/IRSA598): Zwicky Transient Facility DR24 binned pilot light-curve overlays (catflags == 0).
- gaiadr4.bh_two_body_orbit (arXiv:2612.04279): Gaia Collaboration et al. (2026), 26 level-1 solid dormant Gaia DR4 black holes (Gaia BH1 to BH26) shown in the separate ESA Context layer (not part of the dip-candidate dataset).
- The radial map compresses distance using the Planck 2018 cosmology. Its 97,319 survey rows represent 95,496 different packed positions. Overlap and peculiar velocities prevent these counts from identifying the number of individual galaxies. Symbols, brightness and colours are models.
- 2MASS Redshift Survey ([Huchra et al. 2012](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html), via NASA HEASARC), 43,448 rows. Isophotal shapes in 2mrs-shapes.bin use the 2MASS Extended Source Catalog from [IPAC IRSA](https://irsa.ipac.caltech.edu/Missions/2mass.html).
- [Cosmicflows-4](https://arxiv.org/abs/2209.11238), Tully et al. (2023), 871 measurements. [6dF Galaxy Survey](https://heasarc.gsfc.nasa.gov/w3browse/all/sixdfgs.html), Jones et al. (2004, MNRAS 355, 747 and 2009, MNRAS 399, 683), 24,000 entries. [SDSS DR18](https://www.sdss.org/dr18/data_access/), Almeida et al. (2023), 29,000 spectroscopic galaxy and quasar records.
- [MCXC](https://heasarc.gsfc.nasa.gov/W3Browse/rosat/mcxc.html), Piffaretti et al. (2011), 1,743 X-ray cluster positions. Four Virgo profiles from the [ATLAS3D project](https://groups.physics.ox.ac.uk/atlas3d/tables.html), with a model of the [M87 jet](https://arxiv.org/abs/1308.4633).
- [Quipu and Sloan tracers](./GIANTS.md) include adapted Quipu positions (Böhringer et al. 2025, CC BY 4.0), 2MASS measurements and a separate DESI DR1 selection.
- [DESI DR1](https://data.desi.lbl.gov/doc/releases/dr1/), 300,017 Bright Galaxy Survey redshifts. Reprojected, quantised and reordered, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Selection, changes and full acknowledgements](./DESI.md).

- External catalogues & tools: ESA SPICE (gaia_flp, DE440s), MPCORB (200-asteroid JPL Horizons control), AAVSO VSX, SIMBAD (Harvard CfA mirror), ATLAS forced photometry, Kepler (Villanova), TESS, ZTF Chen et al. (2020, CC BY 4.0).
- European country borders (`data/esa-borders.json`): simplified from Natural Earth 50m Admin 0 Countries (`ne_50m_admin_0_countries`, public domain, https://www.naturalearthdata.com/).

## All-Sky Milky Way Cubemap & Observable-Universe Horizon
- All-sky Milky Way backdrop (`assets/sky/{px,nx,py,ny,pz,nz}.webp`, 2048x2048x6 cubemap): derived from NASA Goddard Scientific Visualization Studio #4851, Deep Star Maps 2020 (`starmap_2020_8k_gal.exr`, Ernie Wright, USRA, https://svs.gsfc.nasa.gov/4851). Visualization released into the public domain by NASA/GSFC; underlying star catalogues include ESA Hipparcos-2, Tycho-2, and Gaia DR2 (ESA/Gaia/DPAC).
- [Planck 2018 all-sky map](https://www.esa.int/media/planck-s-view-of-the-cosmic-microwave-background). Credit ESA/Planck Collaboration. The published Mollweide image was reprojected in Galactic coordinates, filtered at the joining meridian and encoded using 64 source colours. The film uses its own false-colour palette and transparent view. [ESA Standard Licence](https://www.esa.int/terms-and-conditions/terms-and-conditions-for-images-and-videos).
- [Native Planck SMICA temperature field](https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/previews/COM_CMB_IQU-smica_2048_R3.00_full/index.html). ESA, Planck Collaboration. 16,384 samples extracted, reordered and displayed in false colour. [CC BY-NC 3.0 IGO](https://creativecommons.org/licenses/by-nc/3.0/igo/) and [ESA archive terms](https://www.cosmos.esa.int/web/esdc/terms-and-conditions).

## ESA Gaia 3D Spacecraft Model (`assets/gaia.glb`)
Source: Sara-Managed-Projects/space-radar

MIT License

Copyright (c) 2026 Space Radar contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Space & Planetary Textures (`media/space/`, `assets/planets/`)

High-resolution equirectangular planetary textures (`assets/planets/`): `jupiter-4k.webp` and the 2K fallback `media/space/jupiter.webp` derived from NASA/ESA Hubble Space Telescope OPAL 2019 global cylindrical map (`heic1914b`, credit NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley), CC BY 4.0, https://esahubble.org/images/heic1914b/), polar caps (>78 deg) seamlessly feathered from Solar System Scope / Cassini. `mars-4k.webp`, `saturn-4k.webp`, `venus-4k.webp`, `mercury-4k.webp` (downsampled from 8K MESSENGER), `uranus-2k.webp` (enhanced with subtle Hubble OPAL-faithful northern polar hood & bands), and `neptune-2k.webp` (enhanced with subtle cirrus streaks): derived from Solar System Scope (https://www.solarsystemscope.com/textures/), based on NASA elevation and imagery data, licensed under Creative Commons Attribution 4.0 International (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). Color-graded, resized, and converted to WebP for web delivery.

Major moon & dwarf-planet textures (`assets/planets/moons/*.webp`, 21 bodies including Ceres & Pluto plus Earth's Moon in `media/space/`) and lazy-loaded 3D spacecraft/asteroid models (`assets/spacecraft/*.glb`): derived from public-domain / CC0 NASA, JPL-Caltech, USGS, LPI, and ESA/DLR mission archives (no copyright): Io, Ganymede, and Callisto global mosaics from USGS Astrogeology Science Center (Voyager/Galileo SSI); Europa global color mosaic (Wikimedia Commons `File:Moon Europa color map.jpg`, CC0, derived from NASA/USGS Voyager/Galileo); Mimas, Enceladus, Tethys, Dione, Rhea, and Iapetus Cassini enhanced-color global mosaics (NASA/JPL-Caltech/SSI/LPI, P. Schenk, PIA18434-PIA18439, color-balanced for natural rendering); Titan global ISS surface mosaic (NASA/JPL-Caltech/SSI, veiled beneath stylized golden haze); Triton Voyager 2 global mosaic (NASA/JPL/USGS/LPI, P. Schenk); Pluto and Charon New Horizons global mosaics (NASA/JHUAPL/SwRI/LPI); Phobos Viking global mosaic (NASA/JPL/DLR); 1 Ceres Dawn HAMO global mosaic (NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, PIA20354, converted to natural grayscale); Deimos and Uranus's five major moons (Miranda, Ariel, Umbriel, Titania, Oberon) plus the 10 spacecraft/asteroid GLBs (including ESA Rosetta) from NASA 3D Resources (`github.com/nasa/NASA-3D-Resources`, public domain; Rosetta fallback PNG copies stripped while preserving embedded WebP textures and Draco geometry). Comets 67P/Churyumov-Gerasimenko and 1P/Halley and the Alpha Centauri triple-star & exoplanet showcase (context only, referencing published NASA/JWST/ESO/Gaia figures including Beichman & Sanghi 2025 for candidate S1) are rendered procedurally. Unimaged polar winter caps on Pluto, Charon, Triton, and Uranus's moons are softly feathered with low-detail fill solely to avoid hard mosaic borders. Textures resized, seam-wrapped, and converted to WebP for web delivery.

## Cover artwork

The cover image (`assets/og-preview.jpg`) is an illustration of starlight passing through dust, created with OpenAI image generation. Gaia measured changes in brightness. Those measurements alone cannot identify what caused a star to fade.

## Telescope images

Resized, cropped where needed and compressed as a square WebP image. The viewer rotates the image, adjusts brightness and softens the edges. Story and Star Map add a faint second layer.

- [Crab Nebula (M1)](https://esahubble.org/images/heic0515a/). NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA/Hubble). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). [Filter information](https://science.nasa.gov/asset/hubble/crab-nebula-3/).
- [Helix Nebula (NGC 7293)](https://esahubble.org/images/heic0307a/). NASA, NOAO, ESA, the Hubble Helix Nebula Team, M. Meixner (STScI), and T.A. Rector (NRAO). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). [Filter information](https://esahubble.org/images/heic0307a/).
- [Ring Nebula (M57)](https://esahubble.org/images/heic1310b/). Credit for Hubble data: NASA, ESA, C. Robert O’Dell (Vanderbilt University), and David Thompson (LBTO). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). [Filter information](https://science.nasa.gov/asset/hubble/hubble-reveals-the-ring-nebulas-true-shape/).
- [Twin Jet Nebula (M2-9)](https://esahubble.org/images/heic1518a/). ESA/Hubble & NASA. Acknowledgement: Judy Schmidt. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). [Filter information](https://esahubble.org/images/heic1518a/).
- [Orion Nebula (M42)](https://www.spitzer.caltech.edu/image/ssc2006-16a1-orion-in-the-infrared). NASA/JPL-Caltech/T. Megeath (University of Toledo, Ohio). [Spitzer Image Use Policy](https://www.spitzer.caltech.edu/page/image-use-policy). [Image policy](https://www.spitzer.caltech.edu/page/image-use-policy). [Filter information](https://www.spitzer.caltech.edu/image/ssc2006-16a1-orion-in-the-infrared).
- [Cosmic Cliffs in Carina (NGC 3324)](https://esawebb.org/images/weic2205a/). NASA, ESA, CSA, and STScI. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esawebb.org/copyright/). [Filter information](https://esawebb.org/images/weic2205a/).
- [Cat's Eye Nebula (NGC 6543)](https://esahubble.org/images/heic0414a/). ESA, NASA, HEIC and The Hubble Heritage Team (STScI/AURA). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). [Filter information](https://science.nasa.gov/asset/hubble/cats-eye-nebula/).
- [Hourglass Nebula (MyCn 18)](https://esahubble.org/images/opo9607a/). Raghvendra Sahai and John Trauger (JPL), the WFPC2 science team, and NASA/ESA. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). [Filter information](https://esahubble.org/images/opo9607a/).
- [Bubble Nebula (NGC 7635)](https://esahubble.org/images/heic1608a/). NASA, ESA, Hubble Heritage Team. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). [Filter information](https://science.nasa.gov/asset/hubble/bubble-nebula-ngc-7635/).
- [Pillars of Creation (M16)](https://esahubble.org/images/heic1501b/). NASA, ESA/Hubble and the Hubble Heritage Team. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). [Filter information](https://science.nasa.gov/asset/webb/pillars-of-creation-in-visible-and-near-infrared-hubble/).

## Nearby galaxies and the microwave sky

- [Andromeda · M31](https://esahubble.org/images/heic1502b/). NASA, ESA, Digitized Sky Survey 2 (Acknowledgement: Davide De Martin). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). The viewer crops the original photograph. Optional circles mark M32 and M110.
- [Triangulum · M33](https://esahubble.org/images/heic1901f/). ESO/Digitized Sky Survey 2. Acknowledgement: Davide De Martin. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esahubble.org/copyright/). The viewer crops the original tiles and turns the picture 90° clockwise. An optional circle marks NGC 604.
- [Planck temperature field](PLANCK-FIELD.md) and [galaxy image calibration](GALAXY-OBSERVATION.md).
- [2MRS shapes](2MRS-SHAPES.md), [DESI survey selection](DESI.md) and [light travel time](LIGHT-TRAVEL.md).

## Gravitational lenses

- [Pandora’s Cluster](https://esawebb.org/images/weic2305a/). NASA, ESA, CSA, I. Labbe (Swinburne University of Technology), R. Bezanson (University of Pittsburgh), A. Pagan (STScI). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esawebb.org/copyright/). The viewer crops the original Webb archive tiles. Optional markers and a scale bar appear on separate layers. [Bergamini et al. (2023), Table A.1](https://doi.org/10.1051/0004-6361/202244575).
- [Bullet Cluster](https://esawebb.org/images/bullet-cluster/). NASA, ESA, CSA, STScI, J. Jee (Yonsei University, UC Davis), S. Cha (Yonsei University), K. Finner (Caltech/IPAC). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Image policy](https://esawebb.org/copyright/). The viewer crops the original Webb archive tiles. Optional markers and a scale bar appear on separate layers. [Rihtaršič et al. (2026), Appendix A](https://doi.org/10.1051/0004-6361/202659214).
- [NGC 6505](https://www.esa.int/media/close-up-of-the-einstein-ring-around-galaxy-ngc-6505). ESA/Euclid/Euclid Consortium/NASA, image processing by J.-C. Cuillandre, G. Anselmi, T. Li. [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/). [Image policy](https://www.esa.int/Services/Creative_Commons_Attribution-ShareAlike_3.0_IGO_CC_BY-SA_3.0_IGO_Licence). The viewer displays the original Euclid JPEG unchanged. Optional markers and a scale bar appear on separate layers. [Euclid Collaboration (2025), Tables 2 and 3](https://doi.org/10.1051/0004-6361/202453014).

Top 20 Cosmic Giants reference images (`assets/giants/`, context only, not part of the Gaia DR4 dip candidate catalogue): `tarantula.webp` (30 Doradus / Tarantula Nebula, `weic2212a`, credit NASA, ESA, CSA, and STScI, CC BY 4.0, https://esawebb.org/images/weic2212a/); `condor.webp` (NGC 6872 Condor Galaxy & IC 4970, `PIA16613`, credit NASA's Goddard Space Flight Center / ESO / JPL-Caltech / DSS, public domain). Radially feathered and converted to WebP for web delivery.

Voyage space textures

Source attribution and transformations
All files are WebP derivatives for visualization. Layers span different years.
Packed maps combine the night, water and elevation layers in RGB order.
Mobile derivatives average 2x2 texels, with colour averaged in linear light.
See space.json for exact input and output hashes and channel conventions.

earth-day.webp, earth-day-2k.webp
NASA Earth Observatory. Blue Marble Next Generation, August 2004. Reto Stöckli, NASA Goddard Space Flight Center. Terra MODIS base mosaic, resized without relief or added colour grading.
https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/
https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/august/world.200408.3x5400x2700.jpg

earth-night.webp, earth-surface.webp, earth-surface-2k.webp
NASA Earth Observatory. Black Marble 2016, grayscale. Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA GSFC. Downsampled. Values below two counts were set to zero.
https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/
https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_3km_gray.jpg

earth-clouds.webp
NASA Earth Observatory. The Blue Marble (2002). Cloud layer by Reto Stöckli, enhancements by Robert Simmon. Visible and thermal infrared composite. Converted to a scalar opacity proxy.
https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/
https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/cloud_combined_2048.jpg

earth-water.webp, earth-surface.webp, earth-surface-2k.webp
Made with Natural Earth. 1:10m physical land polygons. Four by four coverage samples per texel.
https://www.naturalearthdata.com/downloads/10m-physical-vectors/
https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip

earth-water.webp, earth-surface.webp, earth-surface-2k.webp
Made with Natural Earth. 1:10m physical lake polygons added to ocean coverage.
https://www.naturalearthdata.com/downloads/10m-physical-vectors/
https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_lakes.zip

earth-height.webp, earth-surface.webp, earth-surface-2k.webp
NOAA National Centers for Environmental Information (NCEI), National Geophysical Data Center. ETOPO1 ice surface via NOAA CoastWatch ERDDAP etopo180. Sampled at four arc minutes, rescaled to positive 8-bit elevation. Do not use for navigation.
https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.html
https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.dods?altitude%5B2:4:10798%5D%5B2:4:21598%5D

moon.webp
NASA Goddard Scientific Visualization Studio, CGI Moon Kit #4720. Ernie Wright (USRA). Lunar Reconnaissance Orbiter, LROC WAC colour mosaic, NASA and Arizona State University. Includes colour reconstruction and polar fill. Converted losslessly from the decoded 2K image.
https://science.nasa.gov/svs/cgi-moon-kit/
https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/lroc_color_2k.jpg

moon-height.webp
NASA Goddard Scientific Visualization Studio, CGI Moon Kit #4720. Ernie Wright (USRA). Lunar Reconnaissance Orbiter, LOLA team, NASA GSFC. Resampled DEM converted from unsigned half-metre values to 8 bits.
https://science.nasa.gov/svs/cgi-moon-kit/
https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/ldem_16_uint.tif

sun.webp
NASA Goddard Scientific Visualization Studio #3851. Tom Bridgman (Global Science and Technology, Inc.). STEREO A and B SECCHI EUVI, SDO AIA, frame 0200. False-colour extreme ultraviolet composite with polar gaps filled from the preceding time step, downsampled.
https://science.nasa.gov/svs/stereosdo-around-the-sun-for-81-days/
https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a003800/a003851/solarSphere304A-0200.jpg

galaxy.webp, galaxy-2k.webp
NASA Goddard Scientific Visualization Studio, Deep Star Maps 2020 #4851. Ernie Wright (USRA). Galactic projection updated in January 2021. NASA rendering using Hipparcos-2, Tycho-2, Gaia DR2 (Gaia team/ESA and DPAC), Yale Bright Star Catalog, UCAC3 and XHIP. The linear OpenEXR was converted to sRGB with a soft highlight rolloff above 0.38, preserving bright stars.
https://science.nasa.gov/svs/deep-star-maps-2020/
https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/starmap_2020_4k_gal.exr

Source terms

NASA Earth Science permits reuse including commercial republication except where a copyright is indicated. None was identified on these Earth layers.
https://science.nasa.gov/earth/faq/
NASA SVS identifies its visualizations as public domain unless otherwise indicated. These selections contain no audio or separate ESA artwork.
https://science.nasa.gov/svs/svs-faq/
Credit NASA as source. No agency endorsement is expressed or implied. NASA marks, logos and individual likenesses are outside this use.
https://www.nasa.gov/nasa-brand-center/images-and-media/
Natural Earth distributes its map data in the public domain.
https://www.naturalearthdata.com/about/terms-of-use/
NCEI identifies ETOPO1 as public domain. No navigation use. No warranty.
https://www.ngdc.noaa.gov/mgg/global/dem_faq.html

## Asteroid PBR Surface (`media/materials/acg_granite001a*`)
ambientCG (CC0 1.0 Universal).

## Software Libraries
- Salt Engine / `saltkit-webgl` v2.2.0 (Apache-2.0, Copyright 2026 Fabian Juenemann, https://github.com/fabian-juenemann/salt-engine). Full upstream third-party notices for bundled engine modules are shipped in `SALT_NOTICE.txt`.
- Three.js 0.187.0 (MIT License)
- meshoptimizer / MeshoptDecoder (MIT License)
- Google Draco WASM decoder (`assets/draco/`, Apache-2.0 License, bundled with Three.js)

## Narration, Score & Sound Design (`audio/`)
- [The film music](SCORE.md) uses the three original piano and string recordings from v1.0.6.
- The opening uses an original cue generated with Eleven Music. See [the music terms](https://elevenlabs.io/music-terms) and [the cue notes](SCORE.md).
- 110 MP3 files (English documentary narration, ambient score stems, and transition sound effects) generated via ElevenLabs (elevenlabs.io). Attribution: elevenlabs.io. Non-commercial educational presentation; redistribution terms are subject to the creator's ElevenLabs plan and Terms of Service (https://elevenlabs.io/terms-of-use).
