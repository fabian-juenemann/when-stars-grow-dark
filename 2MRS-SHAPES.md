# Measured shapes and near-infrared light for the 2MRS galaxies

The files `assets/cosmos/2mrs-shapes.bin` and `assets/cosmos/2mrs-ks.bin` add measurements to the 43,448 rows from the 2MASS Redshift Survey in [the existing galaxy catalogue](CLUSTERS.md). They add no locations. The data describe the appearance of each object from Earth. A size, axis ratio, orientation and broad morphological class cannot recover the detailed arms, colour, dust lanes or three dimensional structure of a particular galaxy.

## From the surveys to the display

The [2MRS catalogue at NASA HEASARC](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html) supplies the angular scale, axial ratio and numerical morphology. It reproduces table 3 from [Huchra et al. (2012)](https://arxiv.org/abs/1108.0669). The angular scale is the semi-major axis of the elliptical aperture at a surface brightness of 20 magnitudes per square arcsecond in the near infrared Ks band. The full angular major diameter is twice that value. Fainter light can extend far beyond that contour.

The minor to major axis ratio comes from a fit to the combined J, H and Ks image at three times the background noise. The position angle comes from the same fit in the [2MASS All-Sky Extended Source Catalog](https://doi.org/10.26131/IRSA97), abbreviated XSC. The ratio and orientation therefore refer to a different measurement from the Ks aperture. See the [XSC field definitions](https://irsa.ipac.caltech.edu/data/2MASS/docs/releases/allsky/doc/sec2_3a.html) for `r_k20fe`, `sup_ba` and `sup_phi`.

| Quantity before packing | Coverage | Range | Median |
| --- | ---: | --- | --- |
| Ks semi-major axis | 43,448 | 5.60 to 423.64 arcsec | 18.28 arcsec |
| Minor to major axis ratio | 43,447 | 0.10 to 1.00 | 0.66 |
| Major axis position angle | 43,346 | Reduced modulo 180 degrees | No preferred direction assumed |

Angles run east from J2000 north. The archive describes quantisation at five degrees for ordinary entries and two degrees for Large Galaxy Atlas entries. A nearly circular galaxy can have a formally measured but poorly constrained orientation. There are 383 ratios of at least 0.98 before packing.

To form a tangent basis at the original RGAL direction `d`, use the north celestial pole `p = (0.4838350155, 0.4559837762, 0.7469822445)` in the display axes. For unit `d`, east is `normalise(p × d)` and north is `d × east`. For position angle `θ` the major axis is `north cos θ + east sin θ`. An angle has no physical significance for an exactly round profile. A missing angle carries no measured orientation.

For an angular semi-major axis `a` in arcseconds, the small angle approximation to the full proper major diameter is `2 a D_A / 206265` with angular diameter distance `D_A`. For the flat cosmology in this project, `D_A = D_C / (1 + z)` with comoving distance `D_C`. The compressed display radius includes a separate Virgo adjustment and is unsuitable for this calculation.

### What the close view shows

The [survey renderer](src/survey-field.js) assigns a model semi-major axis of `a × R / 206264.806` in scene units at compressed catalogue radius `R`. Looking straight at the source from the origin recovers its measured angular scale to the small-angle approximation. No redshift distance is inferred from this display radius. The soft profile normally occupies a square 1.775 times the Ks major diameter, with a pixel floor and a cap to control the cost of large images. This margin beyond the aperture is illustrative. Galaxies with a [photograph](GALAXY-PHOTOS.md) replace this soft profile with their own light in the interactive map.

For a resolved disc, the measured ratio `q` can be matched at the origin by an oblate model of intrinsic ratio `q₀` and inclination `i` using `cos² i = (q² − q₀²) / (1 − q₀²)`. The renderer caps its assumed thickness at `q`. Neither the intrinsic thickness nor the choice of nearer side is measured by 2MRS. A missing angle or ratio gives a circular profile. For an oblique camera the normal to the projected major axis comes from the component of the model normal perpendicular to the viewing ray. This preserves the direction between the projected ends of the major axis. The point profile approximates the resulting image and is unsuitable for precision photometry.

## Catalogue match

1. Read the [HEASARC TDAT archive](https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_twomassrsc.tdat.gz). Select entries with barycentric velocity at least 400 km/s. Project Galactic longitude, latitude and velocity into the packed RGAL frame as in [the cluster reconstruction](CLUSTERS.md). The direct projection recovers 43,260 rows. The remaining 188 use the documented Virgo compression. Require an exact, unique match on all three packed coordinates within the 2MRS subset.
2. Remove only the `2MASS J` prefix from the HEASARC name. Preserve leading zeroes, minus signs and plus signs. All 43,448 designations in the subset are distinct.
3. Run this fixed query at the [NASA/IPAC Infrared Science Archive TAP service](https://irsa.ipac.caltech.edu/docs/program_interface/TAP.html). The wider magnitude window allows for the difference between the observed Ks magnitude and the extinction corrected selection. It limits the transfer and does not change the RGAL sample.

```sql
SELECT designation,sup_phi,sup_ba,r_k20fe,k_m_k20fe
FROM fp_xsc
WHERE k_m_k20fe < 12.5
```

4. Of the 131,706 XSC results, 43,347 match by exact designation. Check `sup_ba` against the 2MRS ratio and `log10(r_k20fe)` against the published logarithm within 0.00051. The match does not use a nearest sky neighbour. Of 101 missing designations in this query, 87 have the Large Galaxy Atlas flag. A further exact match lacks both the ratio and the angle. All 102 keep an unknown angle.
5. Keep the leading signed T code of the [ZCAT classification in table A8 of the preprint](https://arxiv.org/pdf/1108.0669#page=38). The optional bar, luminosity class and peculiarity suffixes are omitted. The original RGAL flag alone cannot classify a galaxy.

| T code | Meaning | Rows |
| --- | --- | ---: |
| −9 | Quasar or active nucleus | 23 |
| −7 to −5 | Elliptical types | 4,433 |
| −4 to −1 | Transitional and lenticular types | 6,234 |
| 0 | S0/a transition | 1,490 |
| 1 to 9 and 20 | Spiral types including unspecified spirals | 13,131 |
| 10, 11, 15 and 16 | Irregular, compact or peculiar | 340 |
| 19 | Visually confirmed without a type | 176 |
| 98 | No visual inspection | 17,607 |
| 99 | Present in the table but undefined in its published code list | 14 |

Codes 19, 98 and 99 provide no evidence for spiral arms. Preserve those values as distinct catalogue states.

## Ks aperture photometry

The [HEASARC column definitions](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html) distinguish `Ks_Mag_0` from the extrapolated total magnitude. This table uses `Ks_Mag_0` and `Ks_Mag_0_Error`, columns 6 and 7 of the TDAT rows. These give the apparent magnitude corrected for foreground Galactic extinction and its reported uncertainty. Both refer to the elliptical Ks aperture used for the size measurement. The correction must not be applied twice. The archive's [2MASS photometric calibration](https://irsa.ipac.caltech.edu/data/2MASS/docs/releases/allsky/doc/sec6_4a.html) places Ks near 2.16 micrometres.

The photometry run repeats steps 1 and 2 of the catalogue match, including the same 188 Virgo corrections. It requires no XSC query. Every matched source has both values. The decimal strings are split at the decimal point and the fractional part is padded on the right to three digits. Missing values and extra decimal places stop the build. This preserves the published precision without rounding. The archive values run up to 11.754 mag despite the survey's nominal limit of 11.75. Applying another cut at 11.750 would drop real entries.

| Quantity | Minimum | Median | Maximum |
| --- | ---: | ---: | ---: |
| Corrected aperture magnitude | 3.948 | 11.228 | 11.754 |
| Reported uncertainty in magnitudes | 0.004 | 0.056 | 0.207 |

Use `10 ^ (0.4 × (11 − Ks))` for the flux relative to a source of magnitude 11 in the same band. A smaller magnitude gives more flux. Linear error propagation gives an approximate fractional flux uncertainty of `0.921 × σ` for an uncertainty `σ` in magnitudes. Catalogue flags, blending and the uncertainty of the extinction correction may matter in addition to this number. Aperture flux alone cannot give intrinsic luminosity, visible colour or the surface brightness at the centre of a galaxy.

For a compact display attribute the integer millimagnitude `m` can be converted to `round((12000 − m) × 0.031)`. This maps the present sample to byte values 8 through 250, leaving 255 available for other surveys. The approximation `exp2(1.328771238 × (code / 31 − 1))` recovers the flux ratio above to within 1.5 per cent for this catalogue. This optional display step is separate from the archived precision of the binary data.

## Binary layout

All multi-byte values use little-endian order. The 16-byte header contains ASCII `M2SH`, unsigned 32-bit version 1, unsigned 32-bit count 43,448 and unsigned 32-bit FNV-1a checksum `0x33078326`. Calculate the checksum over the eight original bytes of each RGAL row whose low three flag bits equal 1, in file order. Start at 2166136261 and multiply by 16777619 after each bytewise exclusive OR, keeping the low 32 bits.

Four bytes follow for each matching row in that same order. No positional sorting or coordinate deduplication across surveys is applied.

| Offset | Type | Stored value | Missing |
| ---: | --- | --- | ---: |
| 0 | Uint8 | Nearest integer to 64 × log₁₀ of the semi-major axis in arcseconds | 255 |
| 1 | Uint8 | Nearest integer to 254 × b/a | 255 |
| 2 | Uint8 | Nearest integer to 254 × (position angle in degrees modulo 180) / 180 | 255 |
| 3 | Int8 | Signed T code | 127 |

The shape file is 173,808 bytes. Packing adds at most about 1.82 per cent in radius, 0.002 in ratio and 0.355 degrees in angle. These bounds describe the encoding alone. They do not measure observational uncertainty.

The 130,360-byte photometry file uses the same header layout with ASCII `M2KS` and the same version, row count and RGAL checksum. The body contains three bytes for each row in the same order. Starting at `16 + 3 × i` for zero-based 2MRS index `i`, read an unsigned 16-bit little-endian aperture magnitude followed by an unsigned 8-bit uncertainty. Divide both by 1,000 to obtain magnitudes. There are no missing entries or reserved values in this file. For example, the first row holds 11,028 and 80, corresponding to 11.028 ± 0.080 mag.

## Reproduction

Run these commands from the application directory. These checks work offline.

```sh
node scripts/build-2mrs-shapes.mjs
node scripts/build-2mrs-shapes.mjs --ks
node --test scripts/test-giants-clusters.mjs
```

The offline tests check the packed bytes and both 2MRS blocks through the application loader. They also cover invalid headers, reordered sources, the complete distribution of T codes and the recovered angular scale. Six J2000 positions check the sign and orientation of the axes. A separate numerical test projects both ends of a disc at 4,320 inclinations, position angles and camera offsets in combination. The opening flight checks the changing survey origin during the Virgo passage. A photometry test checks every display conversion and includes the brightest source and the largest reported uncertainty.

For a source comparison use `node scripts/build-2mrs-shapes.mjs --check-source` for the shape file or `node scripts/build-2mrs-shapes.mjs --ks --check-source` for the photometry file. Each compares every generated byte with the packaged version. Replacing `--check-source` with `--write` regenerates only the selected file after all source checks pass. Neither command uploads a catalogue or retains a copy of the input tables.

## Credits and terms

These derived tables use the High Energy Astrophysics Science Archive Research Center at NASA Goddard and the NASA/IPAC Infrared Science Archive at Caltech. The Two Micron All Sky Survey was a collaboration between the University of Massachusetts and Caltech's Infrared Processing and Analysis Center, funded by NASA and the National Science Foundation. See the [2MASS acknowledgement and survey reference](https://irsa.ipac.caltech.edu/Missions/2mass.html), the [IRSA acknowledgement](https://irsa.ipac.caltech.edu/ack.html) and the [XSC data citation](https://www.ipac.caltech.edu/doi/10.26131/IRSA97).

[HEASARC permits free use and requests acknowledgement](https://heasarc.gsfc.nasa.gov/docs/heasarc/data_policy.html). [IRSA describes most public data as CC0](https://irsa.ipac.caltech.edu/data_use_terms.html) and does not list 2MASS among its copyright exceptions. The archive policies and survey credits apply separately. No independent Creative Commons licence is asserted for the original Huchra et al. table.
