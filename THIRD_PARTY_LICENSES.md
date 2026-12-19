# Third-Party Licences & Data Credits

## Application Code vs. Data Licensing
- **Application source code:** Copyright 2026 Fabian Juenemann. Licensed under the Apache License, Version 2.0 (see `LICENSE` and `NOTICE`). Redistribution or derivative works must retain attribution to Fabian Juenemann (Apache-2.0 Section 4(c) and 4(d)).
- **Embedded Gaia DR4 data files (`data/*.json`, `data/*.csv`, `data/*.bin`):** Licensed separately under CC BY-NC 4.0 (derived from ESA Gaia DR4, CC BY-NC 3.0 IGO; not legally reviewed).

## Catalogue & Astronomy Data
- Gaia DR4 dip candidate catalogue (v1.0.0, stage 1, build v1.0.0-stage1-pk1896c; Zenodo v1.0.1 version DOI 10.5281/zenodo.25384688, https://doi.org/10.5281/zenodo.25384688; concept DOI 10.5281/zenodo.25324446, https://doi.org/10.5281/zenodo.25324446; SHA256SUMS 8020266ed44f7e7d4351b364447f22358b0ad9dc868e9dd9dbd4143d7a323561), by Fabian Juenemann: data and documentation CC BY-NC 4.0 (not legally reviewed). Companion pipeline repo (Apache-2.0): https://github.com/fabian-juenemann/gaia-dr4-dip-candidates.
- Gaia DR4 content: Credit ESA/Gaia/DPAC (CC BY-NC 3.0 IGO).
- ZTF DR24 (doi:10.26131/IRSA598): Zwicky Transient Facility DR24 binned pilot light-curve overlays (catflags == 0).
- gaiadr4.bh_two_body_orbit (arXiv:2612.04279): Gaia Collaboration et al. (2026), 26 level-1 solid dormant Gaia DR4 black holes (Gaia BH1 to BH26) shown in the separate ESA Context layer (not part of the dip-candidate dataset).
- Real 3D galaxy surveys & X-ray clusters (`assets/cosmos/real-galaxies.bin`, 97,319 objects; `assets/cosmos/real-clusters.bin`, 1,743 clusters; flat Lambda-CDM Planck 2018 comoving distances on compressed logarithmic outer scale): 2MASS Redshift Survey 2MRS (43,448 all-sky galaxies with de Vaucouleurs morphologies; Huchra et al. 2012, ApJS 199, 26, via NASA HEASARC), 6dF Galaxy Survey (24,000 uniform southern galaxies; Jones et al. 2009, MNRAS 399, 683, via NASA HEASARC), Cosmicflows-4 nearby distances (871 galaxies; Tully et al. 2023, ApJ 944, 94), SDSS DR18 spectroscopic galaxies and quasars (29,000 objects; Almeida et al. 2023 / SDSS-IV & SDSS-V Collaborations), and MCXC Meta-Catalogue of X-Ray Detected Clusters of Galaxies (1,743 clusters with M500/R500; Piffaretti et al. 2011, A&A 534, A109, via NASA HEASARC).
- External catalogues & tools: ESA SPICE (gaia_flp, DE440s), MPCORB (200-asteroid JPL Horizons control), AAVSO VSX, SIMBAD (Harvard CfA mirror), ATLAS forced photometry, Kepler (Villanova), TESS, ZTF Chen et al. (2020, CC BY 4.0).
- European country borders (`data/esa-borders.json`): simplified from Natural Earth 50m Admin 0 Countries (`ne_50m_admin_0_countries`, public domain, https://www.naturalearthdata.com/).

## All-Sky Milky Way Cubemap & Observable-Universe Horizon
- All-sky Milky Way backdrop (`assets/sky/{px,nx,py,ny,pz,nz}.webp`, 2048x2048x6 cubemap): derived from NASA Goddard Scientific Visualization Studio #4851, Deep Star Maps 2020 (`starmap_2020_8k_gal.exr`, Ernie Wright, USRA, https://svs.gsfc.nasa.gov/4851). Visualization released into the public domain by NASA/GSFC; underlying star catalogues include ESA Hipparcos-2, Tycho-2, and Gaia DR2 (ESA/Gaia/DPAC).
- Observable-universe Cosmic Microwave Background shell (`assets/cosmos/planck-cmb.webp`): Planck 2018 all-sky CMB map, credit ESA / Planck Collaboration (https://www.esa.int/ESA_Multimedia/Images/2018/07/Planck_s_new_view_of_the_cosmic_microwave_background; ESA Standard Licence, non-commercial educational and scientific use; displayed at compressed logarithmic outer scale).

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

High-resolution equirectangular planetary textures (`assets/planets/`): `jupiter-4k.webp` derived from NASA/ESA Hubble Space Telescope OPAL 2019 global cylindrical map (`heic1914b`, credit NASA, ESA, A. Simon / GSFC, M. H. Wong / UC Berkeley, CC BY 4.0, https://esahubble.org/images/heic1914b/), polar caps (>78 deg) seamlessly feathered from Solar System Scope / Cassini. `mars-4k.webp`, `saturn-4k.webp`, `venus-4k.webp`, `mercury-4k.webp` (downsampled from 8K MESSENGER), `uranus-2k.webp` (enhanced with subtle Hubble OPAL-faithful northern polar hood & bands), and `neptune-2k.webp` (enhanced with subtle cirrus streaks): derived from Solar System Scope (https://www.solarsystemscope.com/textures/), based on NASA elevation and imagery data, licensed under Creative Commons Attribution 4.0 International (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). Color-graded, resized, and converted to WebP for web delivery.

Major moon & dwarf-planet textures (`assets/planets/moons/*.webp`, 21 bodies including Ceres & Pluto plus Earth's Moon in `media/space/`) and lazy-loaded 3D spacecraft/asteroid models (`assets/spacecraft/*.glb`): derived from public-domain / CC0 NASA, JPL-Caltech, USGS, LPI, and ESA/DLR mission archives (no copyright): Io, Ganymede, and Callisto global mosaics from USGS Astrogeology Science Center (Voyager/Galileo SSI); Europa global color mosaic (Wikimedia Commons `File:Moon Europa color map.jpg`, CC0, derived from NASA/USGS Voyager/Galileo); Mimas, Enceladus, Tethys, Dione, Rhea, and Iapetus Cassini enhanced-color global mosaics (NASA/JPL-Caltech/SSI/LPI, P. Schenk, PIA18434-PIA18439, color-balanced for natural rendering); Titan global ISS surface mosaic (NASA/JPL-Caltech/SSI, veiled beneath stylized golden haze); Triton Voyager 2 global mosaic (NASA/JPL/USGS/LPI, P. Schenk); Pluto and Charon New Horizons global mosaics (NASA/JHUAPL/SwRI/LPI); Phobos Viking global mosaic (NASA/JPL/DLR); 1 Ceres Dawn HAMO global mosaic (NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, PIA20354, converted to natural grayscale); Deimos and Uranus's five major moons (Miranda, Ariel, Umbriel, Titania, Oberon) plus the 10 spacecraft/asteroid GLBs (including ESA Rosetta) from NASA 3D Resources (`github.com/nasa/NASA-3D-Resources`, public domain; Rosetta fallback PNG copies stripped while preserving embedded WebP textures and Draco geometry). Comets 67P/Churyumov-Gerasimenko and 1P/Halley and the Alpha Centauri triple-star & exoplanet showcase (context only, referencing published NASA/JWST/ESO/Gaia figures including Beichman & Sanghi 2025 for candidate S1) are rendered procedurally. Unimaged polar winter caps on Pluto, Charon, Triton, and Uranus's moons are softly feathered with low-detail fill solely to avoid hard mosaic borders. Textures resized, seam-wrapped, and converted to WebP for web delivery.

Lazy-loaded deep-sky nebula reference images (`assets/nebulae/*.webp`, context only, not part of the Gaia DR4 dip candidate catalogue): public-domain NASA/ESA/CSA/STScI/JPL-Caltech/NOAO telescope imagery via NASA Image and Video Library (`PIA03606` M1 Crab Nebula / Hubble; `PIA18164` NGC 7293 Helix Nebula / Hubble-NOAO; `GSFC_20171208_Archive_e001464` M57 Ring Nebula / Hubble; `GSFC_20171208_Archive_e000637` M2-9 Twin Jet Nebula / Hubble; `PIA08653` M42 Orion Nebula / Spitzer; `carina_nebula` NGC 3324 Cosmic Cliffs / JWST NIRCam; `GSFC_20171208_Archive_e002155` NGC 6543 Cat's Eye Nebula / Hubble; `PIA14442` MyCn18 Hourglass Nebula / Hubble; `GSFC_20171208_Archive_e000383` NGC 7635 Bubble Nebula / Hubble; `GSFC_20171208_Archive_e000842` M16 Pillars of Creation / Hubble IR). Radially feathered and converted to 640x640 WebP for web delivery.

Top 20 Cosmic Giants reference images (`assets/giants/`, context only, not part of the Gaia DR4 dip candidate catalogue): `tarantula.webp` (30 Doradus / Tarantula Nebula, `weic2212a`, credit ESA/Webb, NASA, CSA, STScI, CC BY 4.0, https://esawebb.org/images/weic2212a/); `condor.webp` (NGC 6872 Condor Galaxy & IC 4970, `PIA16613`, credit NASA's Goddard Space Flight Center / ESO / JPL-Caltech / DSS, public domain). Radially feathered and converted to WebP for web delivery.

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
- Salt Engine / `saltkit-webgl` v2.0.1 (Apache-2.0, Copyright 2026 Fabian Juenemann, https://github.com/fabian-juenemann/salt-engine). Full upstream third-party notices for bundled engine modules are shipped in `SALT_NOTICE.txt`.
- Three.js 0.187.0 (MIT License)
- meshoptimizer / MeshoptDecoder (MIT License)
- Google Draco WASM decoder (`assets/draco/`, Apache-2.0 License, bundled with Three.js)

## Narration, Score & Sound Design (`audio/`)
- 106 MP3 files (English documentary narration, ambient score stems, and transition sound effects) generated via ElevenLabs (elevenlabs.io). Attribution: elevenlabs.io. Non-commercial educational presentation; redistribution terms are subject to the creator's ElevenLabs plan and Terms of Service (https://elevenlabs.io/terms-of-use).
