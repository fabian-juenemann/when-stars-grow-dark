# DESI bright galaxies

The map adds **300,017 measured galaxy redshifts** from the Dark Energy
Spectroscopic Instrument (DESI) Bright Galaxy Survey. Each position comes
from one target in the public [DR1 large-scale structure catalogues](https://data.desi.lbl.gov/doc/releases/dr1/#large-scale-structure-catalogs).
The survey covers parts of the sky. A gap can reflect the survey footprint,
target selection or incomplete fibre coverage. It is not evidence of a void
by itself.

## What the points represent

The two files below are the observed `BGS_BRIGHT-21.5` clustering tables
from the Iron reduction, version 1.2. The counts come from these specific
files. NGC and SGC denote the north and south Galactic caps.

| Input FITS file | Targets | Bytes |
| --- | ---: | ---: |
| [North Galactic cap](https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.2/BGS_BRIGHT-21.5_NGC_clustering.dat.fits) | 217,600 | 27,210,240 |
| [South Galactic cap](https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.2/BGS_BRIGHT-21.5_SGC_clustering.dat.fits) | 82,417 | 10,313,280 |

DESI selects bright galaxies with corrected absolute magnitude
`M_r < -21.5` and spectroscopic redshifts `0.1 < z < 0.4`. Its BGS
redshift quality cuts require `ZWARN = 0` and `DELTACHI2 > 40`.
These cuts are applied upstream. The [clustering tables](https://desidatamodel.readthedocs.io/en/stable/DESI_ROOT/survey/catalogs/RELEASE/LSS/SPECPROD/LSScats/VERSION/data_clustering.html)
provide the measured Redrock redshift and the ICRS direction. They do
not include the full exposure history or individual fibre flags.
The map uses no random catalogues, reconstructed positions, assigned
neighbour redshifts or copies of galaxies to compensate for missing fibres.
It omits statistical weights, so the apparent density is unsuitable for
quantitative clustering measurements.

The clustering selection and its limitations are described by
[DESI Collaboration, JCAP 07 (2025) 017](https://doi.org/10.1088/1475-7516/2025/07/017)
and [Ross et al., JCAP 01 (2025) 125](https://doi.org/10.1088/1475-7516/2025/01/125).

## Changes for display

The source measurements are right ascension and declination in degrees
and a spectroscopic redshift. Distances are inferred. A galaxy's own
line-of-sight motion also contributes to the measured redshift.

1. Rotate the ICRS direction into Galactic longitude and latitude with
   the matrix in `src/config.js`. Use the same observer-centred axes as
   the existing RGAL survey layer, with components
   `(-cos(b) cos(l), sin(b), cos(b) sin(l))`.
2. Compute the radial comoving distance in a flat Lambda-CDM model with
   `H0 = 67.4 km/s/Mpc`, `Omega_m = 0.315` and `Omega_Lambda = 0.685`.
   Integrate `1 / sqrt(0.315 (1 + z)^3 + 0.685)` from zero to the measured
   redshift, then multiply by `299792.458 / 67.4` and by `3.26156378` for
   millions of light years. This sample spans approximately 1.42 to 5.23
   billion comoving light years.
3. Use the outer branch of the survey map's compressed radius,
   `r = 60 + 500 log(d / 54) / log(46500 / 54)`, with `d` in millions of
   light years. All these points lie beyond the 54 million light year
   transition. Round each component to the nearest multiple of
   `600 / 32767` map units. Angles and distances can only be recovered
   approximately from the display file.
4. Sort each cap by the SHA-256 digest of its eight-byte, big-endian
   `TARGETID`. Interleave the caps so that the first `n` points contain
   the nearest integer to `n * 217600 / 300017` northern targets.
   For example, the first 100,000 points include 72,529 northern and
   27,471 southern targets. This avoids selecting a narrow sky strip
   when drawing fewer points. The ordering changes no coordinates.

The output contains positions only. It drops identifiers, redshifts,
weights and the other source columns after conversion. Point size and
brightness in the viewer are display choices. The colour is measured.

The viewer draws one triangle for each galaxy and leaves out only those
outside the picture. A mark ends where its light has fallen to about a
hundredth of the middle, so 0.16 % of its light is not drawn.

## Measured colours

`assets/cosmos/desi-colour.bin` gives each of the 300,017 galaxies its own
colour, in the row order of the positions. It is a **measured colour with a
redshift correction from measured template spectra**: the colour that the
light of the whole galaxy has at the galaxy itself. Measured galaxies only keeps its
violet marker colour.

**Measurement.** The two DESI tables above also hold the fluxes
`flux_g_dered`, `flux_r_dered` and `flux_z_dered` in nanomaggies, on the AB
system and corrected for dust in the Milky Way. They come from the imaging
surveys that chose the DESI targets: BASS and MzLS in the north (`PHOTSYS`
N, 81,135 galaxies), DECaLS with DECam in the south (S, 218,882 galaxies).
Two colours follow, `g-r = 2.5 log10(r / g)` and `r-z = 2.5 log10(z / r)`.

**Why a correction.** Expansion shifts the light of a distant galaxy to
longer wavelengths. The median observed g-r rises from 0.99 to 1.68 between
the near and the far side of this sample. Shown directly, the outer shell
would look red only because it is far away.

**Correction.** Brown et al. (2014) published spectra of 129 nearby
galaxies of many kinds, from ellipticals to blue compact dwarfs.

1. Shift each of the 129 spectra to the redshift of the DESI galaxy and
   measure its g-r and r-z through the filter curves of the survey that
   observed this galaxy. The curves include the atmosphere.
2. Mix the spectra that come close to the galaxy in both colours. The
   weights add up to 1 and reproduce the two measured colours on average (a
   locally weighted linear regression, Gaussian widths 0.08 mag in g-r and
   0.15 mag in r-z). For 852 galaxies with fewer than three close spectra,
   the plain mean of a wider circle replaces the mix.
3. Turn the mixed spectrum at rest, 380 to 780 nm, into CIE 1931 XYZ and
   linear sRGB with the white point D65. The observer uses the fits of
   [Wyman, Sloan and Shirley (2013)](https://jcgt.org/published/0002/02/01/),
   as the stars do. Against the CIE table, the fits change blue over red by
   less than 3 per cent for all 129 spectra, typically by 0.4 per cent.

| Redshift | Galaxies | Median observed g-r | Median ln(blue / red) at rest |
| --- | ---: | ---: | ---: |
| 0.10 to 0.15 | 12,826 | 0.989 | -0.499 |
| 0.15 to 0.20 | 24,534 | 1.125 | -0.485 |
| 0.20 to 0.25 | 38,439 | 1.282 | -0.477 |
| 0.25 to 0.30 | 55,172 | 1.429 | -0.474 |
| 0.30 to 0.35 | 73,293 | 1.547 | -0.470 |
| 0.35 to 0.40 | 95,753 | 1.680 | -0.462 |

**One byte.** Galaxy colours form a narrow sequence. The byte is the place
on it: `ln(blue / red) = -0.765 + 0.0054 level`, in linear display light.
Level 0 is as red as the reddest of the 129 spectra. A table of 18 colours
holds the median green of the galaxies along the sequence. Leaving out each
galaxy's own distance from this line changes its colour by a CIELAB
difference of 0.4 in the median and 2.4 at the 99th percentile. About 2.3
is just noticeable on large areas.

**Display.** All colours have the luminance of the neutral light that the
points had before. Brightness still says nothing about a galaxy. The
colours are not stretched: this sample holds luminous galaxies, and most of
them are pale orange.

**Error.** DESI's own spectra of 633 of these galaxies, in 16 sky cells
chosen at random among those with at least 30 galaxies, cover the visible light at rest directly. They served
only as a test.

| CIELAB difference to the DESI spectrum | Median | 95th percentile |
| --- | ---: | ---: |
| Correction alone | 1.0 | 3.5 |
| Correction and survey photometry, as stored in the file | 1.5 | 5.1 |
| No correction | 30 | 45 |

The second row includes two real differences: a fibre sees the middle of a
galaxy, the photometry all of it, and the two are calibrated separately.
The median of ln(blue / red) is 0.017 higher than in the spectra, which is
2 per cent. The difference between two galaxies of similar colour is
therefore uncertain, the difference between the red and the blue galaxies
is not (correlation 0.79).

**Limits.** One colour stands for a whole galaxy. Dust inside the galaxy is
part of its colour. The atlas holds nearby galaxies, while the light of this
sample left up to 4.5 billion years ago. Its optical spectra end near 690 nm
and continue as fitted models. The atlas authors fit their spectra to
photometry corrected for Milky Way dust, but do not state the correction of
each published file. The test above found no shift that would suggest a gap.

## Catalogue overlap

All 300,017 DESI target identifiers are distinct. Two DESI targets share
one rounded position, leaving 300,016 different coordinate triples. RGAL
contains 97,319 entries at 95,496 different rounded positions.
The two layers share 118 triples, matching four entries from 6dF and
114 SDSS galaxy entries. Both layers retain their original rows.

Together these files contain 397,336 catalogue entries at 395,394
distinct rounded positions. This excludes the separate X-ray cluster
catalogue. Equal rounded positions do not establish that two records
identify the same galaxy. Conversely, different surveys can measure
slightly different positions for the same object.

## Reproduction

Run `python -B scripts/pack-desi.py` from the application directory with
Python 3.10 or later. The script reads 37,523,520 bytes over HTTPS in
bounded requests and verifies both files against the
[published DESI checksums](https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.2/dr1_survey_catalogs_dr1_LSS_iron_LSScats_v1.2.sha256sum).
It keeps the FITS files in memory. Only the 1,800,118-byte display file
`assets/cosmos/desi-bright.bin` is written. Run
`python -B scripts/pack-desi.py --check` to verify the packed file and
audit its overlap with `assets/cosmos/real-galaxies.bin` offline.

Run `node scripts/pack-desi-colour.mjs` for the colours. It reads 138 files
with 47 MB in total, verifies the size and SHA-256 of each one against
`scripts/desi-colour-sources.txt`, and compares the position of every row
with `desi-bright.bin` before it writes 300,249 bytes. `--check` rebuilds
the file and compares it byte for byte. `--data=DIRECTORY` uses local
copies. The 16-byte header holds ASCII `DSCL` and three little-endian
unsigned 32-bit integers: version 1, the count and an FNV-1a checksum of
the rest. Then follow 18 linear colours of luminance 1 as three 32-bit
floats each, and one byte per galaxy.

The 16-byte header starts with ASCII `DSBG`, followed by three
little-endian unsigned 32-bit integers for version 1, total count and
northern count. The northern count describes the whole file. Each
interleaved point occupies six bytes, with three little-endian signed
16-bit components in x, y, z order.

The packed SHA-256 is `a02c529bd666c1f63c1884f8e808628f57f0eb14fc880611a41994a9026fc579`.
The SHA-256 of the colours is `3a21e14240945a017b4bf5527fb7a1224e2f529873e936731bcdbcb99af26e14`.

## Licence and credit

The DESI Collaboration releases DR1 under
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
The same licence applies to these repacked DESI positions and to the
colours derived from DESI fluxes. The changes
are described above. Keep this notice with redistributed copies.

Please cite DESI Collaboration et al. (2026),
[*Data Release 1 of the Dark Energy Spectroscopic Instrument*](https://doi.org/10.3847/1538-3881/ae4c43),
The Astronomical Journal, 171, 285.

The redshift correction of the colours uses *An Atlas of Galaxy Spectral
Energy Distributions from the Ultraviolet to the Mid-Infrared*,
[Brown et al. (2014)](https://doi.org/10.1088/0067-0049/212/2/18), ApJS 212,
18, from the Mikulski Archive for Space Telescopes (MAST) at STScI,
[GALSEDATLAS version 1](https://archive.stsci.edu/hlsp/galsedatlas),
[doi:10.17909/t9-5bxk-dh29](https://doi.org/10.17909/t9-5bxk-dh29), under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The spectra were
shifted, mixed and reduced to one display colour per galaxy. No spectrum is
part of this application.

The filter curves `decam2014`, `BASS` and `MzLS` come from
[speclite 1.0.0](https://github.com/desihub/speclite/tree/v1.0.0), Copyright
(c) 2015-2025, Speclite Developers, BSD 3-clause licence. They are used in
the calculation only and are not redistributed.

### Official DESI acknowledgements

The following notice is supplied by [DESI](https://data.desi.lbl.gov/doc/acknowledgments/#acknowledgments).

> This research used data obtained with the Dark Energy Spectroscopic
> Instrument (DESI). DESI construction and operations is managed by the
> Lawrence Berkeley National Laboratory. This material is based upon work
> supported by the U.S. Department of Energy, Office of Science, Office of
> High-Energy Physics, under Contract No. DE&#8211;AC02&#8211;05CH11231, and by the
> National Energy Research Scientific Computing Center, a DOE Office of
> Science User Facility under the same contract. Additional support for DESI
> was provided by the U.S. National Science Foundation (NSF), Division of
> Astronomical Sciences under Contract No. AST-0950945 to the NSF&#8217;s National
> Optical-Infrared Astronomy Research Laboratory; the Science and Technology
> Facilities Council of the United Kingdom; the Gordon and Betty Moore
> Foundation; the Heising-Simons Foundation; the French Alternative Energies
> and Atomic Energy Commission (CEA); the National Council of Humanities,
> Science and Technology of Mexico (CONAHCYT); the Ministry of Science and
> Innovation of Spain (MICINN), and by the DESI Member Institutions:
> www.desi.lbl.gov/collaborating-institutions. The DESI collaboration is
> honored to be permitted to conduct scientific research on I&#8217;oligam Du&#8217;ag
> (Kitt Peak), a mountain with particular significance to the Tohono O&#8217;odham
> Nation. Any opinions, findings, and conclusions or recommendations expressed
> in this material are those of the author(s) and do not necessarily reflect
> the views of the U.S. National Science Foundation, the U.S. Department of
> Energy, or any of the listed funding agencies.
