# A small field of the oldest light

The [packaged field](assets/cosmos/planck-smica-240.bin) contains 16,384 temperature differences from the [Planck 2018 full mission SMICA map](https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/previews/COM_CMB_IQU-smica_2048_R3.00_full/index.html). It covers 13.43 square degrees of sky around Galactic longitude 45° and latitude +69.4225465°. SMICA combines measurements at several microwave frequencies to separate the cosmic microwave background from foreground emission. Each value is an estimate from that processing.

The [reader](src/planck-field.js) converts thermodynamic temperature differences from `K_CMB` to microkelvin by multiplying by one million. A positive value means a warmer direction. Zero denotes zero fluctuation in the published map. The field retains its original mean. Its values range from −199.03 to +440.19 µK.

The display uses a custom false colour scale from −450 to +450 µK. Blue indicates cooler regions, ivory marks zero and orange through red indicates warmer regions. The reader interpolates between nine sRGB colours at equal temperature intervals. The colours describe microwave temperature variations. They do not represent visible light. The separate [ESA whole sky illustration](https://www.esa.int/media/planck-s-view-of-the-cosmic-microwave-background) supplies no numerical values to this field.

## What the resolution means

The [HEALPix grid](https://healpix.sourceforge.io/doc/html/intro_Geometric_Algebraic_Propert.htm) at `NSIDE = 2048` contains 50,331,648 equal area cells. The square root of one cell's solid angle is 1.718 arcmin. The beam has a nominal full width at half maximum of 5 arcmin. Nearby cells therefore carry correlated information. Enlarging the raster reveals the sampling grid without resolving finer structures.

The selection uses the `I_STOKES` column. The packer checks `TMASK` and `TMASKINP` in the same file and the two separate Planck temperature masks below. All four values are one at every selected position. Any excluded position stops the extraction. The local file needs no mask plane because the entire field passes all four checks.

The common confidence mask accepts about 78 per cent of the sky for temperature analysis. A different mask selects about 2 per cent of the sky for filling in the presentation product. The Wiener filtered `I_STOKES_INP` column can differ even outside those areas and is excluded here. Passing the masks cannot remove all foreground residuals or instrument noise. See [Planck 2018 results IV, sections 4.2 and 4.3](https://doi.org/10.1051/0004-6361/201833881).

## Native raster and sky directions

The field is the complete set of descendants of Galactic HEALPix NESTED pixel 240 at `NSIDE = 16`. The original zero based addresses run from 3,932,160 to 3,948,543 inclusive. The asset stores 128 rows of 128 little-endian float32 values, without a header. The packer reverses the byte order of each original four byte FITS value and permutes the cells. It does no smoothing, interpolation or numerical conversion.

Rows start at the top and columns start on the left. The polar corner is at the top right. Galactic longitude increases towards the top left. The square represents a native HEALPix face patch with curved boundaries on the sky. Distances on the square have no single angular scale. The centre lies between four samples.

| Raster corner | Cell (x, y) | Galactic longitude | Galactic latitude | NESTED pixel |
| --- | --- | --- | --- | --- |
| Top left | 0, 0 | 51.37835° | +69.42255° | 3,937,621 |
| Top right | 127, 0 | 45.00000° | +72.36445° | 3,948,543 |
| Bottom left | 0, 127 | 45.00000° | +66.46687° | 3,932,160 |
| Bottom right | 127, 127 | 38.62165° | +69.42255° | 3,943,082 |

For column `x` and row `y`, the face coordinates of the cell centre are `u = 1663.5 − y` and `v = 1536.5 + x`. The polar ring number is `r = 4096 − u − v`. The longitude in degrees is `45 × (1 + (u − v) / r)` and the sine of the latitude is `1 − r² / (3 × 2048²)`. This formula applies to this northern face. The inverse assigns exact boundaries to the cell with the corresponding lower face coordinate. A direction outside the field returns `null`.

The scene uses the unit direction `[−cos(b) cos(l), sin(b), cos(b) sin(l)]`. The centre therefore points along `[−0.248529134, 0.936197917, 0.248529134]`. This describes a direction on the sky. The field has no measured radial coordinate.

## Provenance and reproduction

[NASA/IPAC IRSA](https://irsa.ipac.caltech.edu/data/Planck/release_3/docs/README.html) hosts the Planck public release 3 FITS files. The links below open the product descriptions. The [packer](scripts/pack-planck-field.py) contains the direct archive URLs and the expected SHA-256 digests of the ranges. Byte positions are zero based and inclusive.

| FITS product | Start of table | Bytes per pixel | Selected bytes |
| --- | --- | --- | --- |
| [Full mission SMICA](https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/previews/COM_CMB_IQU-smica_2048_R3.00_full/index.html) | 8640 | 40 | 157295040 to 157950399 |
| [Common temperature mask](https://irsa.ipac.caltech.edu/data/Planck/release_3/ancillary-data/previews/COM_Mask_CMB-common-Mask-Int_2048_R3.00/index.html) | 5760 | 4 | 15734400 to 15799935 |
| [Temperature inpainting mask](https://irsa.ipac.caltech.edu/data/Planck/release_3/ancillary-data/previews/COM_Mask_CMB-Inpainting-Mask-Int_2048_R3.00/index.html) | 5760 | 4 | 15734400 to 15799935 |

From the application directory, use Python 3.10 or later and its standard library. The first command rebuilds the binary. The second independently repeats the extraction and compares it with the local bytes. Each requires six HTTP range responses totalling 806,592 payload bytes. The browser reads only the local 65,536 byte file.

```sh
python -B scripts/pack-planck-field.py
python -B scripts/pack-planck-field.py --check
node --test scripts/test-planck-field.mjs
```

The [offline tests](scripts/test-planck-field.mjs) check every address and sky direction, fixed FITS bit patterns, the packaged digest, colour limits, cancellation and damaged responses. As an additional orientation check, every sample was compared bit for bit with columns 0 to 127 and stored rows 128 to 255 of [CDS HiPS order 3 tile 60](https://alasky.cds.unistra.fr/PLANCK/R3/CMB-smica-R3/properties). The packer takes its input exclusively from IRSA.

The packaged SHA-256 digest is `1225cafc030cc6c86bc42d596bde47855d3e1582aa7e76160f576ca0ca45a844`. The reader verifies it where Web Crypto is available. It always checks the size and the numerical validity of the samples.

## Credit and rights

**ESA, Planck Collaboration**. Planck 2018 PR3 SMICA full mission temperature data and masks, retrieved through NASA/IPAC IRSA. The field was selected, reordered and displayed in a new false colour palette. These data are subject to the [ESA Space Science Archives terms](https://www.cosmos.esa.int/web/esdc/terms-and-conditions) and [CC BY-NC 3.0 IGO](https://creativecommons.org/licenses/by-nc/3.0/igo/). ESA requires prior authorisation for commercial use. The project code licence does not cover these data. No endorsement by ESA is implied.
