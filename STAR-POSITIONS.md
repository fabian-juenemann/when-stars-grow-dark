# Where the stars are

The [study catalogue v1.0.1](https://doi.org/10.5281/zenodo.25384688) supplies 1,914 screened sources and one benchmark. The map places the Sun at (0.53, 0.0013, 0). One unit spans 50,000 light years. From the Sun, Galactic longitude zero points towards negative X, longitude 90° towards positive Z, and north towards positive Y.

The check converts right ascension and declination at [Gaia's J2017.5 reference epoch](https://gea.esac.esa.int/archive/documentation/GDR4/Gaia_archive/chap_datamodel/sec_dm_main_source_catalogue/ssec_dm_gaia_source.html) using [ESA's Galactic pole and node angles](https://gea.esac.esa.int/archive/documentation/GDR4/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html), independently of the app's matrix. All mapped directions agree within rounding. The largest difference, 0.2494 arcseconds, measures internal agreement only.

| Film order | Showcase number | Galactic longitude | Galactic latitude | Estimated distance |
| --- | --- | --- | --- | --- |
| 1 | 5 | 99.8917° | +0.7040° | 23,200 light years |
| 2 | 2 | 58.0383° | +8.9710° | 10,400 light years |
| 3 | 19 | 278.3686° | -11.7463° | 53,600 light years |

## How to read depth

* For 1,690 stars, parallax is at least five times its reported error. Dividing 1,000 by parallax in milliarcseconds estimates distance in parsecs. Rounding accounts for small differences from the supplied distances. Four estimates carry an acceleration or orbital warning.
* For 215 sources with missing, weak or non-positive parallax, a placeholder depth preserves the sightline. The distance remains unknown. These include two [possible active galactic nuclei](STELLAR-SURFACES.md).
* Eight stars towards the [Large Magellanic Cloud](https://doi.org/10.1038/s41586-019-0999-4) and two towards the [Small Magellanic Cloud](https://doi.org/10.3847/1538-4357/abbb2b) use the approximate distance of the respective Cloud. Membership is unconfirmed.

## Background and Field notes

The 46,337 background points represent the run list and overlap the study sample. Each 32-byte record in `data/catalog.bin` contains five little-endian 32-bit floats for Galactic longitude and latitude in degrees, depth in light years, G magnitude and BP minus RP colour. Classification codes, flags and padding follow. There is no source identifier.

Replaying the original sampling within 10° sky cells reproduces all five values for 46,010 records. Of the remaining 327, 326 lie within one arcsecond of a study direction. Proximity alone cannot establish identity. The six class totals agree. Legacy codes for prior identifications differ from the published totals, so use the [public release](https://doi.org/10.5281/zenodo.25384688) for those counts.

Of 300 Field notes, 66 landmarks point to objects and 34 to fields, without assigning distances. The other two collections, *Images* and *Findings and ideas*, supply no coordinates.

Run `node --test scripts/test-positions.mjs` from the app directory with Node.js 24. The checks exercise local data and coordinate functions without rendering the camera view.

Gaia data © ESA/Gaia/DPAC, CC BY-NC 3.0 IGO. Derived catalogue CC BY-NC 4.0.
