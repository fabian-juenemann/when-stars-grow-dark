# Stellar surfaces

Gaia records the combined light reaching the telescope. The close views illustrate ways a stellar surface could produce that light. No individual spot, convection cell, rotation speed or magnetic field has been mapped for these targets. The generator leaves the film, light curves and event timings untouched.

## Reading the surface

* **Granulation.** Watch a bright patch spread, cool and split. Plasma rises through the bright centre and sinks along darker lanes. [The Inouye Solar Telescope](https://nso.edu/telescopes/dkist/first-light-full-field-movie/) shows this process on the Sun. On the real Sun, granules evolve over minutes while groups of cooler magnetic spots can survive for days. Bright regions called faculae stand out near the edge. [NASA describes these features and timescales](https://solarscience.msfc.nasa.gov/feature1.shtml).
* **Size and temperature.** A cool, extended star can show much broader convection. [ALMA tracked changing cells on R Doradus](https://www.eso.org/public/news/eso2412/) over a month. [Three-dimensional atmosphere models](https://arxiv.org/abs/1405.7628) relate granulation to temperature and surface gravity. Here estimated radius guides cell size because gravity is unavailable. Hot and compact stars receive quieter textures. Cell sizes and time are compressed for viewing.
* **The edge.** [At the limb, light escapes from higher, cooler layers](https://solar-center.stanford.edu/art/explainlyle.html). The model uses a [quadratic limb-darkening law](https://www.aanda.org/articles/aa/pdf/2013/01/aa19888-12.pdf#page=9) with illustrative, wavelength-dependent coefficients. Hydrogen alpha and coronagraph views illustrate other layers. Their contrast is enhanced.
* **Rings.** A hypothetical ringed companion receives light from the finite disc of its host. The body and rings cast soft shadows on one another. The gap pattern, orbit and opacity are illustrative.

## Evidence and limits

The [v1.0.1 study catalogue](https://doi.org/10.5281/zenodo.25384688) supplies BP minus RP colour for 1,915 sources. Two have [active galactic nucleus flags](https://gea.esac.esa.int/archive/documentation/GDR4/Data_analysis/chap_cu7var/sec_cu7var_agn/) and appear as unresolved light points. The other 1,913 receive colour-based temperature estimates. The app uses approximate colour anchors informed by the [Pecaut and Mamajek dwarf sequence](https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt). Dust, blended sources and departures from that sequence can bias these estimates.

For 1,686 sources the absolute G magnitude also supports a rough radius estimate. Distance warnings, including acceleration solutions and Magellanic Cloud fields, suppress it. No numerical ages are available. The [rotation modulation table](https://gea.esac.esa.int/archive/documentation/GDR4/Data_analysis/chap_cu7var/sec_cu7var_rotmod/ssec_cu7var_rotmod_intro.html) contains 304 of the sources. Six have [young stellar object flags](https://gea.esac.esa.int/archive/documentation/GDR4/Data_analysis/chap_cu7var/sec_cu7var_yso/). These flags can favour more prominent active regions on cool stars. Artefact flags suppress the extra activity. Neither event periods nor scan counts set the spin.

## Integration

`src/stellar-surface.js` has no renderer or browser dependency. Keep source identifiers as strings. A seed selects a repeatable pattern and must never serve as an identifier.

| Call | Purpose |
| --- | --- |
| `writeStellarPoint(record, rgb, offset)` | Write three colour components into an existing float buffer, without allocating a surface. |
| `generateStellarSurface(record, options)` | Return `observed` catalogue inputs, `estimated` properties and `model` choices. A scene can supply colour and magnitude overrides for an illustrative companion. |
| `isActiveNucleus(record)` | Check the catalogue flag before showing a stellar interpretation. |
| `describeStellarSurface(record)` | Read a short explanation for the selected source. An empty string means there is no suitable explanation. |
| `stellarSurfaceSource(record)` | Return the corresponding public source as `{label, url}`, or `null`. |
| `star.applyCase(record)` | Update the existing close view. The returned profile exposes `surface` and `isActiveNucleus`. |
| `ringed.setLight(star.body)` | Refresh world position and radius after moving the host. |

The scene controls body rotation. The surface evolves in local coordinates from absolute animation time. A shared, repeating 3D field stores three turbulence channels and a cell boundary channel. Each quality setting shares one volume, 48³ or 64³ voxels at four bytes per voxel, plus mipmaps. Detail fades with projected size. Changing catalogue entries reuses geometry, textures and materials.

The filmic display compresses bright regions. The shader compensates for this at the edges of hot stars and scales very bright RGB values together to preserve their hue. In the visible light view, pixels on the edge of a resolved disc receive a mix of photospheric light and the adjacent optical glow. The proportion depends on how much of the pixel the star covers. This leaves the model radius, depth and photometry unchanged.

Run `node --test scripts/test-stellar-surfaces.mjs` from the app directory. These CPU checks cover data, reproducibility, shader bindings, filter changes and lighting transforms. Browser compilation and visual review remain separate.

Gaia data © ESA/Gaia/DPAC, CC BY-NC 3.0 IGO. Derived catalogue CC BY-NC 4.0.
