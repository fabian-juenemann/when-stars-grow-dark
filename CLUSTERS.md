# Cluster positions and the two distance scales

The 19 targets in `src/cluster-positions.js` include 16 X-ray catalogue positions, the midpoint between two galaxies, a historical flow model and a fitted void centre. A marker on a member cluster identifies a place to visit within a larger structure. Its position alone cannot determine the extent, shape, orientation or mass of that structure. The surrounding decorative light and groups of points are illustrations.

## Reproduce the checks

Run these commands from the application directory with Node.js 22.12 or later. Each command includes the checks above it.

```sh
node scripts/test-clusters.mjs
node scripts/test-clusters.mjs --mcxc
node scripts/test-clusters.mjs --catalogues
```

The first command works offline. It checks all targets, the sky directions and redshifts of the named clusters, the fingerprint of all projected MCXC coordinates and the RGAL counts. The second downloads [NASA HEASARC's MCXC table](https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_mcxc.tdat.gz). The last also reads the public Cosmicflows-4, 2MRS and 6dFGS tables. These optional tests issue fixed GET requests, keep the data in memory and send no local files or coordinates. The application uses the existing local binaries.

## Coordinates and depth

The centre of the Milky Way is the origin of the **linear local map**. One unit represents 50,000 light-years. The displayed Sun is offset from the origin. The local marker for Andromeda uses the galaxy's direction from the Sun and the adopted 2.54 million light-years.

The **survey map** instead places the observer at the origin. Adding the local solar offset here would move the markers away from their catalogue points. Longitudes and latitudes below are Galactic degrees. The trigonometric functions take radians. For direction `u`, increasing longitude from 0 to 90 degrees turns from negative X towards positive Z. Positive Y points north.

```text
u = (-cos(l) cos(b), sin(b), sin(l) cos(b))
D = (299792.458 / 67.4) * 3.26156378 * integral from 0 to z of
    1 / sqrt(0.315 * (1 + t)^3 + 0.685) dt

r = 60 * (D / 54)^0.55                         for D below 54
r = 60 + 500 * ln(D / 54) / ln(46500 / 54)    otherwise
packed = round(u * r * 32767 / 600)
scene = packed * 600 / 32767
```

Here D is the radial comoving distance in millions of light-years (Mly) inferred from redshift z. The simplified flat model uses [Planck 2018 parameters](https://arxiv.org/abs/1807.06209) and [Hogg's line-of-sight integral](https://arxiv.org/abs/astro-ph/9905116). A gigalight-year (Gly) is 1,000 Mly. Comoving distance and light travel time are different quantities. Local motions can strongly affect distances inferred from small redshifts. The factor 46,500 sets the outer display scale. The integral above omits radiation and is unsuitable for calculating the distance to the last scattering surface.

This reconstruction reproduces the stored positions without the original generator. Both binary files have a 16-byte header. The first three words per record are signed 16-bit integers in little-endian order. RCLU version 1 has six words per record and RGAL version 2 has four. The renderer multiplies the normalised coordinates by 600. Compression changes relative depths and apparent shapes. Neither a ruler across both maps nor a volume density inferred from screen space has physical meaning.

## MCXC-I

The reference is [Piffaretti et al. 2011](https://arxiv.org/abs/1007.1916), [CDS J/A+A/534/A109](https://doi.org/10.26093/cds/vizier.35340109), supplied by [HEASARC](https://heasarc.gsfc.nasa.gov/W3Browse/rosat/mcxc.html) on 18 September 2023 with the six corrected declination signs from 12 November 2011. The input combines surveys with different selection effects and sky coverage. The later [MCXC-II revision](https://arxiv.org/abs/2402.01538) has different entries and measurements.

All 1,743 rows from z = 0.0031 to 1.261 match one-to-one when keyed by projected position. All 5,229 signed coordinate words agree. Forty row indices differ, so a positional match is essential. The Galactic directions also agree with the independent conversion from J2000 right ascension and declination to within 0.000003 degrees. The largest radial rounding difference is 0.01380 scene units. The last word's high byte is set for 264 entries, matching the subset with catalogue mass M500 above 400 trillion solar masses. The test establishes agreement on this snapshot. It cannot establish the exact original selection code.

Each row below links to evidence for the selected object or its association with a larger structure. The final column gives the model distance used for projection, rounded for inspection. Masses and redshifts quoted as MCXC values refer to this historical catalogue.

| Target | MCXC-I anchor | l in degrees | b in degrees | z | D in Mly |
|---|---|---|---|---|---|
| [Virgo A](https://arxiv.org/abs/astro-ph/0702510) | J1230.7+1220 | 283.807 | +74.437 | 0.0036 | 52.2 |
| [Fornax](https://arxiv.org/abs/0901.1138) | J0338.4-3526 | 236.712 | -53.640 | 0.0051 | 73.9 |
| [Centaurus, A3526](https://www.nature.com/articles/nature13674) | J1248.7-4118 | 302.399 | +21.561 | 0.0114 | 164.9 |
| [Hydra, A1060](https://www.nature.com/articles/nature13674) | J1036.6-2731 | 269.596 | +26.488 | 0.0126 | 182.2 |
| [Norma, A3627](https://arxiv.org/abs/astro-ph/0006126) | J1614.3-6052 | 325.255 | -7.128 | 0.0157 | 226.9 |
| [Perseus-Pisces at A426](https://doi.org/10.3847/1538-3881/aaf890) | J0319.7+4130 | 150.572 | -13.262 | 0.0179 | 258.6 |
| [Leo, A1367](https://arxiv.org/abs/0711.0684) | J1144.6+1945 | 235.084 | +73.015 | 0.0214 | 308.9 |
| [Coma, A1656](https://arxiv.org/abs/1401.7328) | J1259.7+2756 | 57.227 | +87.993 | 0.0231 | 333.3 |
| [Hercules at A2151a](https://arxiv.org/abs/2111.03053) | J1604.5+1743 | 31.478 | +44.659 | 0.0370 | 532.0 |
| [Shapley at A3558](https://arxiv.org/abs/1407.4628) | J1327.9-3130 | 311.987 | +30.726 | 0.0480 | 688.4 |
| [Horologium-Reticulum at A3266](https://arxiv.org/abs/1703.02616) | J0431.4-6126 | 272.127 | -40.135 | 0.0589 | 842.5 |
| [Corona Borealis at A2065](https://arxiv.org/abs/2103.02326) | J1522.4+2742 | 42.837 | +56.618 | 0.0723 | 1,030.7 |
| [Sloan Great Wall at A1750](https://doi.org/10.1088/0004-637X/736/1/51) | J1330.8-0152 | 322.607 | +59.486 | 0.0852 | 1,210.8 |
| [Bullet Cluster](https://arxiv.org/abs/astro-ph/0608407) | J0658.5-5556 | 266.025 | -21.248 | 0.2965 | 3,989.4 |
| [Pandora's Cluster, A2744](https://doi.org/10.3847/1538-4365/aaacce) | J0014.3-3023 | 8.937 | -81.240 | 0.3066 | 4,114.2 |
| [MACS J0717.5+3745](https://doi.org/10.3847/1538-4365/aaacce) | J0717.5+3745 | 180.244 | +21.048 | 0.5460 | 6,862.3 |

Two nearby captions use independent Hubble Space Telescope measurements of surface brightness fluctuations. [Mei et al.](https://arxiv.org/abs/astro-ph/0702510) give 16.5 Mpc for Virgo, about 54 Mly, with random and systematic uncertainties of 0.1 and 1.1 Mpc. [Blakeslee et al.](https://arxiv.org/abs/0901.1138) give 20.0 Mpc for Fornax, about 65 Mly, with corresponding uncertainties of 0.3 and 1.4 Mpc. Their physical distances differ from the redshift model above. Both markers follow the packed X-ray catalogue. The [EHT radio position of M87](https://doi.org/10.3847/2041-8213/ab0c57) lies 3.29 arcminutes from the Virgo X-ray position.

## Three other targets

- **Local Group** marks the geometric midpoint of the Galactic centre and the displayed M31 centre. [The M31 reference position and distance](https://arxiv.org/abs/1211.2638) are 00h 42m 44.3s, +41 deg 16 min 09 s and about 779 kpc. The true centre of mass depends on uncertain masses.
- **Laniakea** uses the historical Great Attractor estimate from [Lynden-Bell et al. 1988](https://www.adsabs.harvard.edu/pdf/1988ApJ...326...19L). The fit placed the flow towards l = 307 degrees and b = +9 degrees at a Hubble velocity of 4,350 +/- 350 km/s. Dividing by 67.4 gives about 64.5 Mpc or 210 Mly, with at least 17 Mly uncertainty. This marks a region within a flow reconstruction. [Tully et al. 2014](https://www.nature.com/articles/nature13674) described a basin whose inferred boundary depends on the data. [Later work with Cosmicflows-4](https://arxiv.org/abs/2409.17261) allows a larger basin extending to Shapley.
- **Bootes Void** uses the approximate spherical centre from [Kirshner et al. 1987](https://articles.adsabs.harvard.edu/pdf/1987ApJ...314..493K). Their B1950 position of 14h 50m, +46 degrees corresponds to 14h 51m 47.0s, +45 deg 47 min 44 s at J2000. [SIMBAD](https://simbad.harvard.edu/simbad/sim-id?Ident=NAME+Bootes+Void&Name=NAME+Bootes+Void&Radius=submit%3Dsubmit) lists l = 79.0083 degrees and b = +59.7450 degrees. Converting the rounded J2000 position in the offline test agrees to within one arcsecond. The reported cz of 15,500 km/s yields about 741 Mly with the display model. The printed precision supports reproducible conversion only. The void's boundary is diffuse and galaxies can exist inside it.

## Galaxy surveys

The file contains 97,319 survey rows with 95,496 different packed position triples. There are 1,769 common triples between 2MRS and 6dFGS, 53 between 2MRS and SDSS galaxies and one between 6dFGS and SDSS galaxies. Rounding can combine nearby positions. Different redshifts or distance indicators can also split one object into multiple points. No count of distinct galaxies follows from these totals.

| Comparison with public tables | Rows | Median angular error | 95th percentile | Maximum |
|---|---|---|---|---|
| MCXC-I | 1,743 | 0.001266 deg | 0.002412 deg | 0.012744 deg |
| Cosmicflows-4 | 871 | 0.005153 deg | 0.015727 deg | 0.065539 deg |
| 2MRS | 43,448 | 0.001958 deg | 0.004033 deg | 0.018255 deg |
| 6dFGS Final Release | 24,000 | 0.001534 deg | 0.002694 deg | 0.004009 deg |

These are angular differences between the catalogue directions and the quantised map as seen from its origin. They measure packing precision. Uncertainties in the underlying observations and in the inferred distances are separate.

- **Cosmicflows-4** matches all 871 positions using [Tully et al. 2023](https://doi.org/10.3847/1538-4357/ac94d8), [table 2 in VizieR](https://doi.org/10.26093/cds/vizier.19440094). The audit retrieves individual galaxies with distance modulus DM below 33 mag and compares GLON, GLAT and `D = 3.26156378 * 10^((DM - 25) / 5)`. This query bounds the audit and does not recover the original sampling rule. The selected moduli range from 24.030 to 32.616 mag. M31, PGC 2557, has DM = 24.366 +/- 0.045 mag, about 2.44 Mly, at survey radius 10.91. Its separate local model uses 2.54 Mly and a distance of 50.8 units from the Sun. These two depictions must be interpreted on their own scales.
- **2MRS** matches all [Huchra et al. 2012 table 3 entries at HEASARC](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html) with barycentric velocity at least 400 km/s. Of these, 43,260 reproduce exactly using z = v/c. For 188 within 10 degrees of Virgo and below 2,000 km/s, replacing D with `54 + 0.28 * (D - 54)` reproduces the remaining coordinates. This empirical compression reduces the apparent spread along the line of sight. The bounds describe these 188 rows without specifying which objects belong to Virgo. The 11,761 morphology bits match negative codes or the exact string 0. These include 23 entries coded -9 for quasars or active nuclei. The unflagged sample includes 17,607 entries coded 98 for galaxies without visual inspection. A colour cannot reliably distinguish ellipticals from spirals.
- **6dFGS** uses the [Final Release](https://heasarc.gsfc.nasa.gov/W3Browse/all/sixdfgs.html), [Jones et al. 2004](https://arxiv.org/abs/astro-ph/0403501) and [Jones et al. 2009](https://arxiv.org/abs/0903.5451). The 24,000 matching entries span 6,501 to 89,775 km/s. The test checks velocities between 6,500 and 90,000 km/s using z = v/c. Of 72,000 coordinate words, 71,999 agree exactly. For 6dFGS gJ194835.5-363100 the X value differs by one integer step. It falls within 0.00004 of a half-integer boundary. The original sampling and numerical precision are unknown.
- **SDSS** is attributed to [DR18](https://sdss.org/dr18) in the existing metadata. The file contains flags for 21,000 galaxy and 8,000 quasar rows. The packed file lacks source identifiers, the original query and quality fields. Their individual sky positions, release assignment and reported `zWarning = 0` filter have not been independently verified.

## Light on the way from the edge to the Sun

Between the Observable Universe and the Sun the survey galaxies are never switched off. In Explore they follow one rule, written in [src/journey-light.js](src/journey-light.js):

`light = E × flux^(1/5) × (r / d)^(2/5)`

`r` is the distance of a galaxy from home on the map and `d` its distance from the camera. Light thins out with the square of the distance, and the fifth root brings faint and bright galaxies into one picture. `E` is the exposure, one number for a view: long in the open map, shorter between the galaxies of the Local Group and shortest near the Sun.

- **Measured:** the flux of the 43,448 galaxies of 2MRS, from their [Ks magnitudes](2MRS-SHAPES.md#ks-aperture-photometry).
- **Assumed:** the other files hold positions without a flux. Every row of a survey gets the light of the faintest galaxy which that survey set out to measure: Ks 12.65 for 6dFGS, r 17.77 for the SDSS galaxies, i 19.1 for the quasars. Cosmicflows-4 is a collection without such a limit and takes the limit of 2MRS, Ks 11.75.
- **Display choice:** the fifth root, the exposure, and limits of 0.35 and 2.2 for `(r / d)^(2/5)`. `r` and `d` are lengths on the compressed map, so the light of a place away from home is not a prediction for an observer there. The DESI galaxies share one light, about 0.6 of what their limit r 19.5 would give. Closer to the camera than 155 units they grow to about three times that light, so that single ones stand out. From far outside, each point gives less light because many share a pixel, and the half of the DESI sphere in front of the others keeps down to 0.3 of its light, so that it does not cover them. Only the quasars, which stand apart, keep more of it.

The map is compressed and the neighbourhood is linear. Two groups therefore wait while the models of the Milky Way and its neighbours stand: the members of the Local Group, which already stand there as models, and the few galaxies whose place on the map is nearer than the camera. On the map the measured galaxies are drawn enlarged, with their photographs. Between 81 and 52 units from home they shrink to points, because beside the Local Group only true sizes belong. On an upright screen the view of the Local Group starts 63 units from home. There they keep a third of their extra size, and the caption says so. The measured profiles in Virgo and the jet of M87 have their true size at every distance and keep their light. Near the Sun the measured sky outshines the DESI galaxies. Where the disc of the Milky Way is less than six pixels across, it starts to fade into one point of light, and below three pixels only that point is left.

`node scripts/distance-table.mjs` prints 24 distances with the number of galaxies of each survey inside the picture and their light. `scripts/test-journey-light.mjs` checks that none of them ends on the way.

## Credits and reuse

The tests use public data supplied by the High Energy Astrophysics Science Archive Research Center at NASA Goddard and by the CDS VizieR and SIMBAD services. [HEASARC's data policy](https://heasarc.gsfc.nasa.gov/docs/heasarc/data_policy.html) permits free use and requests acknowledgement. The original survey references apply separately. No new survey table or image is distributed. The app licence covers its code. An independent redistribution licence for each contributing catalogue has not been established by these checks.
