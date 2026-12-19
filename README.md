# When Stars Grow Dark

[![When Stars Grow Dark - interactive 3D ESA Gaia DR4 documentary](assets/og-preview.jpg)](https://fabian-juenemann.github.io/when-stars-grow-dark/)

**[Launch live 3D documentary](https://fabian-juenemann.github.io/when-stars-grow-dark/)** · **[7-min video (YouTube, no WebGL2 needed)](https://www.youtube.com/watch?v=ux_3wsRlPhg)** · **[Zenodo dataset (DOI)](https://doi.org/10.5281/zenodo.25384688)** · **[Pipeline repo](https://github.com/fabian-juenemann/gaia-dr4-dip-candidates)**

An interactive, English-language 3D science documentary visualizing the **Gaia DR4 dip candidate catalogue (`v1.0.0-stage1-pk1896c`, Zenodo v1.0.1 DOI: `10.5281/zenodo.25384688`)** and its two-model visual screening (`2,000,033,276` GaiaSource rows, `33,470` epoch-photometry Parquet files / `7.075 TB`, `1,788` adaptive all-sky HEALPix sky regions, `46,337` curated run-list stars, `10,059` campaign stars excluded outside the run list without a detector hit, `278,022` artefact-test rows, `714` Tier A stars, `1,914` AI-screened stars plus `1` known eclipsing-binary benchmark = `1,915` walkable stars, `575`-star exploratory shortlist, `410` default cleaner two-model picks / `426` union with the `50` featured stories, and `217` direct pixel-audited curves).

- **Zenodo dataset (v1.0.0-stage1-pk1896c):**
  - Version DOI (Zenodo v1.0.1): `10.5281/zenodo.25384688` (https://doi.org/10.5281/zenodo.25384688)
  - Concept DOI (all versions): `10.5281/zenodo.25324446` (https://doi.org/10.5281/zenodo.25324446)
  - `SHA256SUMS`: `8020266ed44f7e7d4351b364447f22358b0ad9dc868e9dd9dbd4143d7a323561`
  - Byte-identical GitHub Release mirror (all 11 files, `1,113,408,909` bytes; Zenodo DOI remains primary source): https://github.com/fabian-juenemann/gaia-dr4-dip-candidates/releases/tag/v1.0.0
- **Live demo:** https://fabian-juenemann.github.io/when-stars-grow-dark/
- **7-minute narrated video (1080p, no WebGL2 needed):** https://www.youtube.com/watch?v=ux_3wsRlPhg
- **Companion pipeline & catalogue repository (Apache-2.0):** https://github.com/fabian-juenemann/gaia-dr4-dip-candidates
- **3D rendering engine (Apache-2.0):** https://github.com/fabian-juenemann/salt-engine (`saltkit-webgl` v2.0.1 - custom, small, integrated-GPU-first WebGL2 engine with Code-Mode MCP & headless checks for AI agents)

All claims, counts, public Gaia DR4 `source_id` identifiers (strictly text), coordinates, and caveats follow the public Zenodo release package (`v1.0.0-stage1-pk1896c`, `11` public files - 10 data, documentation, and frozen-weight files plus `SHA256SUMS`, `1.04 GiB` total; Zenodo v1.0.1 version DOI `10.5281/zenodo.25384688`, concept DOI `10.5281/zenodo.25324446`, CC BY-NC 4.0; Credit: ESA/Gaia/DPAC, CC BY-NC 3.0 IGO). Every candidate stays a candidate; independent human verification is welcome.

> **Post-cutoff literature delta note (2026-12-17; all frozen 2026-12-16 funnel counts remain unchanged):** 49/50 featured stars and 570/570 shortlist dips had 0 new hits (3 Zenodo records timed out and could not be reached). Only featured star #34 (`Gaia DR4 2946383750160742400`, the +76% `NOT_A_DIP` redder-when-brighter outburst) appeared briefly as a Be-star-like example in `github.com/m-kuehne/gaia-dr4-anomaly-search` (`docs/dr4_notes.md`, pushed 2026-12-16, 12:14 UTC). On the known planet-candidate benchmark #39 (`Gaia DR4 6436057941023190784`), 2 additional GitHub references were noted; its status remains known.

## Features

- **Seven-act guided 3D documentary (~8 min Story):** Full narration, 3 cohesive instrumental piano-and-string stems (only 2 dip-crossfaded transitions, no intrusive chapter SFX), animated infographics, and a *Methods, Limits & Caveats* dialog (`Three-Rule`, `Controls`, `Bin-3 Calibration`, and `Colour` charts plus personal note).
- **Observable Universe to Gaia L2 and back:** Real ESA/Planck 2018 CMB horizon shell (`~93 Gly` across at compressed outer scale), real-survey Cosmic Web (**`97,319` real measured galaxies and quasars** from 2MRS, 6dF, Cosmicflows-4, and SDSS DR18 plus **`1,743` MCXC X-ray galaxy clusters** with clickable info cards and a `Survey Only` toggle), an 8K-equivalent NASA SVS #4851 Milky Way cubemap, ESA-Gaia-calibrated warped volumetric Milky Way (4 logarithmic spiral arms, 27° triaxial bar, S-warp, and LMC/SMC disc occlusion), exact 1:1 NASA equatorial planet-to-planet ratios (including NASA/ESA Hubble OPAL 4K Jupiter, 4K MESSENGER Mercury, Saturn, Mars, Venus, Uranus, and Neptune; Sun and orbits disclosed as compressed), all 21 major moons plus 1 Ceres and Pluto (`22` high-res NASA/USGS/Cassini/New Horizons/Dawn WebP maps), animated plumes and planet FX (Io volcanic plumes, Enceladus geysers + E-ring, Europa polar mist, Triton nitrogen geysers, Saturn north-polar hexagon, Jupiter/Saturn aurorae, Titan detached blue haze), locked spherical Orbit-Focus with info cards, `10` lazy-loaded NASA spacecraft/asteroid `.glb` models (including **ESA Rosetta** orbiting dual-tail **Comet 67P**), dual-tail **Comet 1P/Halley** with sunlit jets, an **Alpha Centauri** triple-star showcase (`A`, `B`, `Proxima` plus all confirmed and candidate exoplanets), sunlit Europe ESA tribute (23 member states), sweeping 3-body Earth-Moon-L2 pan to the spinning ESA Gaia spacecraft with `106.5°` twin beams and 3D Lissajous loop, and a `1,788`-region adaptive all-sky HEALPix scan dome.
- **Top 20 Cosmic Giants (1:1 Scale Studio & 3D World Beacons):** Separate context showcase comparing 20 of the largest known objects from Jupiter and HAT-P-67 b through VY Canis Majoris and Stephenson 2-18, live Schwarzschild geodesic-lensed black holes (`Sgr A*`, `M87*`, `TON 618`, `Phoenix A*`), real JWST Tarantula Nebula (`weic2212a`) and NASA/ESO Condor Galaxy (`PIA16613`), `IC 1101`, `Alcyoneus`, `Porphyrion`, `Quipu`, `Sloan Great Wall`, and the debated `Hercules-CrB Wall` inside the `93 Gly` Planck CMB shell - with exact live 1:1 caliper ruler, ratio bars, and all 20 discoverable directly at their real 3D coordinates in the Solar System, Milky Way, LMC, and Observable Universe.
- **1,915 walkable real Gaia DR4 stars and 50 voiced featured stories:** Full lazy-loaded light curves (`198,090` epochs), ZTF DR24 ground-telescope overlay on 8 stars, 14 filter toggles (`Default 426`, `Featured 50`, `Clean 410`, `Shortlist 575`, `All 1,915`, `Artefacts 185`, etc.), a 10-stop Guided Tour, `Story | Data` toggle, repeat-window predictions, raw JSON export (`source_id` only), built-in PNG screenshot capture (`P`), 2-finger pinch-to-zoom, and ESASky / Aladin / SIMBAD / VizieR links.
- **Honest observational stages and "What could this be?":** Default 3D views show only the observed shape (backlit eclipse silhouette with perspective-compensated minimum radius `r = sqrt(depth) * R_star`, plus mechanism-specific artefact diagnosis cards and stages with `All (G)` / `Blue (BP)` / `Red (RP)` proportional bars). A floating **What could this be?** dock lets visitors preview competing illustrative 3D hypotheses (clearly badged `ILLUSTRATIVE HYPOTHESIS · NOT ESTABLISHED`).
- **Unified star physics and continuous scale (`src/star-assets.js`):** Pecaut-Mamajek empirical Gaia DR3 `(BP-RP) -> (Teff, BC_G)` calibration, 9-stop continuous ACES-Filmic HDR blackbody ramp, deterministic luminosity classes, monotonic `log10(R/R_sun)` visual scale, and a top-left proportional Sun-comparison badge (apparent, not dust-corrected).
- **Published ESA / NASA Context Layer (on by default, toggleable via `Landmarks`):** Strictly separate published reference context (not part of this dataset): **Sagittarius A\***, **26** official level-1 solid dormant Gaia DR4 black holes (`Gaia BH1` to `BH26`, `arXiv:2612.04279`) with real-time geodesic lensing, **10** NASA/ESA/Hubble/JWST/Spitzer nebulae anchored at true 3D Galactic coordinates with original-image postcard cards, plus **LMC, SMC, M31, M33**.

## Watching on an iPhone

Tap **Story** with **Sound** on. At normal speed, the narration and score share the same audio context on iPhone and iPad. At higher speeds the browser preserves the pitch of the narration. If the browser blocks playback, choose **Resume narration** to continue the current clip. The start screen holds its opening frame while idle to save power.

Fullscreen is optional. If the browser cannot show the entire page in fullscreen, **Cinema** hides the controls and keeps captions visible. Tap **Controls** to return. To watch without browser bars on an iPhone, open the page in Safari, choose **Share > Add to Home Screen**, enable **Open as Web App** if offered and launch it from the Home Screen.

The eclipse icon is part of the application artwork. The source PNG is in `assets/app-icon.png` and is covered by the application licence.

## Build Standalone Bundle

Use Node.js `22.12+` and a sibling checkout of [`salt-engine` at tag `v2.0.1`](https://github.com/fabian-juenemann/salt-engine/tree/v2.0.1) at `../salt-engine`. The build checks the installed engine version before writing to `dist/`.

```sh
npm install
node --test scripts/test-narration.mjs
npm run build
```

This runs `node scripts/build-dist.mjs --allow-source-ids` and produces a self-contained static `dist/` folder (~84 MB, `.nojekyll`, `SALT_NOTICE.txt`, `THIRD_PARTY_LICENSES.md`, `100%` relative `./` paths, `0` hygiene issues, `0` internal `T#####`/`S###` keys). Serve `dist/` over any static HTTP server (enable Gzip/Brotli in production; GitHub Pages, Cloudflare Pages, and Netlify do this automatically).

For local checks after changes to the interface or JavaScript, `node scripts/build-dist.mjs --allow-source-ids --refresh-app` updates the entry page, manifest, app icon, stylesheet and bundle in an existing build. It leaves the audio, catalogue and textures in place. Use a full build for a release.

With Chrome and `playwright-core` installed, run `node scripts/check-experience.mjs http://127.0.0.1:4180/` if the server serves `dist/` at its root. Adjust the URL for a subdirectory. The checks cover loading, keyboard navigation, the accessibility tree, fullscreen, cinema view and narration. Append `--resources` to check idle rendering, wake on resize, Star Map filters and labels, decoded audio memory and pixel equality for the camera and texture optimisations. Append `--full` to play the entire film and check every narration clip separately from the score. The phone test simulates unavailable storage and blocked media playback in Chrome. For a device check on the published site, listen through the second chapter in a private Firefox tab on an iPhone, with the ringer silenced. Check VoiceOver navigation and the return from Cinema separately. Browser simulations cannot verify either device check.

Run `node scripts/check-live.mjs path/to/when-stars-grow-dark <tag>` with the local release checkout and a published tag. This uses curl to compare the published page and the JavaScript file it references against the files in that tag. It leaves the checkout untouched.

## Updating the Zenodo DOI / Release Tag

```sh
node scripts/set-release.mjs --doi 10.5281/zenodo.XXXXXXX --tag v1.0.0-stage1-pk1896c
npm run build
```

## More Projects

Other open-source projects by **Fabian Juenemann** ([github.com/fabian-juenemann](https://github.com/fabian-juenemann)):

| Repository | Why it is worth a look |
| --- | --- |
| [salt-engine](https://github.com/fabian-juenemann/salt-engine) | The custom WebGL2 engine (`saltkit-webgl` v2.0.1, `62.8 KB` gzipped core) powering this documentary - built for integrated GPUs, Code Mode, and headless AI-agent workflows. |
| [gaia-dr4-dip-candidates](https://github.com/fabian-juenemann/gaia-dr4-dip-candidates) | Reproducible pipeline, Detector v2.1 inference (boosted decision trees + 1D waveform neural network), 6 artefact tests, and 1-command verifier (`verify_release.py`) behind the Zenodo `v1.0.0` dataset. |
| [scaled-thinking-plugin](https://github.com/fabian-juenemann/scaled-thinking-plugin) | Free, local-first AI toolkit (6 bilingual skills, 16 packs) that leaves you more capable, not more dependent. |
| [open-research-loops](https://github.com/fabian-juenemann/open-research-loops) | Parallel, vendor-agnostic research loops for open science, autonomous or coached, keeping negative results on record. |
| [present-together](https://github.com/fabian-juenemann/present-together) | Co-design interactive presentations and lectures with AI, from core message to tested live audience activities. |

## Licences & Attribution

Code and astronomy data are licensed separately:

- **Application source code (`src/`, `scripts/`, `index.html`, `style.css`):** Copyright 2026 **Fabian Juenemann**. Licensed under the **Apache License, Version 2.0** (see [LICENSE](LICENSE) and [NOTICE](NOTICE)). Under Apache-2.0 Section 4(c) and 4(d), any reuse, redistribution, or derivative work must credit **Fabian Juenemann** and keep the copyright notice and `NOTICE` file.
- **Embedded Gaia DR4 data files and documentation (`data/*.json`, `data/*.csv`, `data/*.bin`):** Licensed separately under **CC BY-NC 4.0** (derived from ESA Gaia DR4, **CC BY-NC 3.0 IGO**, Credit: **ESA/Gaia/DPAC**; attribution required, not legally reviewed).
- **Third-party assets, libraries, and audio:** See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) and `SALT_NOTICE.txt`.

---

Created & architected by Fabian Juenemann · 2026.
