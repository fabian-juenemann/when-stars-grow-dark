# When Stars Grow Dark

[![Launch When Stars Grow Dark, an interactive 3D documentary about ESA Gaia DR4. A golden star shines through dust.](assets/og-preview.jpg)](https://fabian-juenemann.github.io/when-stars-grow-dark/)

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
- **3D rendering engine (Apache-2.0):** https://github.com/fabian-juenemann/salt-engine (`saltkit-webgl` v2.2.0 - custom, small, integrated-GPU-first WebGL2 engine with Code-Mode MCP & headless checks for AI agents)

All claims, counts, public Gaia DR4 `source_id` identifiers (strictly text), coordinates, and caveats follow the public Zenodo release package (`v1.0.0-stage1-pk1896c`, `11` public files - 10 data, documentation, and frozen-weight files plus `SHA256SUMS`, `1.04 GiB` total; Zenodo v1.0.1 version DOI `10.5281/zenodo.25384688`, concept DOI `10.5281/zenodo.25324446`, CC BY-NC 4.0; Credit: ESA/Gaia/DPAC, CC BY-NC 3.0 IGO). Every candidate stays a candidate; independent human verification is welcome.

[The three film stars](ODDITIES.md) link the narration to the released measurements and mark the limits of each interpretation.

[ESA describes the complete fourth Gaia release](https://gea.esac.esa.int/archive/documentation/GDR4/) as about **426 TB**. Its [catalogue table](https://gea.esac.esa.int/archive/documentation/GDR4/Catalogue_consolidation/chap_cu9cva/sec_cu9cva_ingestion/ssec_cu9cva_ingestion_counts.html) gives 7.2 TB for the epoch photometry in Parquet format. The [published screening run](https://doi.org/10.5281/zenodo.25384688) reports **7.075 TB** across 33,470 files. Only the first figure refers to the entire release.

> **Post-cutoff literature delta note (2026-12-17; all frozen 2026-12-16 funnel counts remain unchanged):** 49/50 featured stars and 570/570 shortlist dips had 0 new hits (3 Zenodo records timed out and could not be reached). Only featured star #34 (`Gaia DR4 2946383750160742400`, the +76% `NOT_A_DIP` redder-when-brighter outburst) appeared briefly as a Be-star-like example in `github.com/m-kuehne/gaia-dr4-anomaly-search` (`docs/dr4_notes.md`, pushed 2026-12-16, 12:14 UTC). On the known planet-candidate benchmark #39 (`Gaia DR4 6436057941023190784`), 2 additional GitHub references were noted; its status remains known.

## Features

- **Seven acts in about nine minutes.** The narrated Story pairs the [original piano and strings](SCORE.md) with a [journey through the Solar System](Solar-Passage.md) and the search for unusual stellar dimming. Drag the clock or its track to preview a chapter and release to go there. Methods explains the selection, calibration and limits.
- **Observable Universe to Gaia L2 and back:** Real ESA/Planck 2018 CMB horizon shell (`~93 Gly` across at compressed outer scale), real-survey Cosmic Web (**`97,319` real measured galaxies and quasars** from 2MRS, 6dF, Cosmicflows-4, and SDSS DR18 plus **`1,743` MCXC X-ray galaxy clusters** with clickable info cards and a `Survey Only` toggle), an 8K-equivalent NASA SVS #4851 Milky Way cubemap, ESA-Gaia-calibrated warped volumetric Milky Way (4 logarithmic spiral arms, 27° triaxial bar, S-warp, and LMC/SMC disc occlusion), exact 1:1 NASA equatorial planet-to-planet ratios (including NASA/ESA Hubble OPAL 4K Jupiter, 4K MESSENGER Mercury, Saturn, Mars, Venus, Uranus, and Neptune; Sun and orbits disclosed as compressed), all 21 major moons plus 1 Ceres and Pluto (`22` high-res NASA/USGS/Cassini/New Horizons/Dawn WebP maps), animated plumes and planet FX (Io volcanic plumes, Enceladus geysers + E-ring, Europa polar mist, Triton nitrogen geysers, Saturn north-polar hexagon, Jupiter/Saturn aurorae, Titan detached blue haze), locked spherical Orbit-Focus with info cards, `10` lazy-loaded NASA spacecraft/asteroid `.glb` models (including **ESA Rosetta** orbiting dual-tail **Comet 67P**), dual-tail **Comet 1P/Halley** with sunlit jets, an **Alpha Centauri** triple-star showcase (`A`, `B`, `Proxima` plus all confirmed and candidate exoplanets), sunlit Europe ESA tribute (23 member states), sweeping 3-body Earth-Moon-L2 pan to the spinning ESA Gaia spacecraft with `106.5°` twin beams and 3D Lissajous loop, and a `1,788`-region adaptive all-sky HEALPix scan dome.
- **Top 20 Cosmic Giants (1:1 Scale Studio & 3D World Beacons):** Separate context showcase comparing 20 of the largest known objects from Jupiter and HAT-P-67 b through VY Canis Majoris and Stephenson 2-18, live Schwarzschild geodesic-lensed black holes (`Sgr A*`, `M87*`, `TON 618`, `Phoenix A*`), real JWST Tarantula Nebula (`weic2212a`) and NASA/ESO Condor Galaxy (`PIA16613`), `IC 1101`, `Alcyoneus`, `Porphyrion`, `Quipu`, `Sloan Great Wall`, and the debated `Hercules-CrB Wall` inside the `93 Gly` Planck CMB shell - with exact live 1:1 caliper ruler, ratio bars, and all 20 discoverable directly at their real 3D coordinates in the Solar System, Milky Way, LMC, and Observable Universe.
- **1,915 walkable real Gaia DR4 stars and 50 voiced featured stories:** Full lazy-loaded light curves (`198,090` epochs), ZTF DR24 ground-telescope overlay on 8 stars, 14 filter toggles (`Default 426`, `Featured 50`, `Clean 410`, `Shortlist 575`, `All 1,915`, `Artefacts 185`, etc.), a 10-stop Guided Tour, `Story | Data` toggle, repeat-window predictions, raw JSON export (`source_id` only), built-in PNG screenshot capture (`P`), 2-finger pinch-to-zoom, and ESASky / Aladin / SIMBAD / VizieR links.
- **Honest observational stages and "What could this be?":** Default 3D views show only the observed shape (backlit eclipse silhouette with perspective-compensated minimum radius `r = sqrt(depth) * R_star`, plus mechanism-specific artefact diagnosis cards and stages with `All (G)` / `Blue (BP)` / `Red (RP)` proportional bars). A floating **What could this be?** dock lets visitors preview competing illustrative 3D hypotheses (clearly badged `ILLUSTRATIVE HYPOTHESIS · NOT ESTABLISHED`).
- **Unified star physics and continuous scale (`src/star-assets.js`):** Pecaut-Mamajek empirical Gaia DR3 `(BP-RP) -> (Teff, BC_G)` calibration, 9-stop continuous ACES-Filmic HDR blackbody ramp, deterministic luminosity classes, monotonic `log10(R/R_sun)` visual scale, and a top-left proportional Sun-comparison badge (apparent, not dust-corrected).
- **Published ESA / NASA Context Layer (on by default, toggleable via `Landmarks`):** Strictly separate published reference context (not part of this dataset): **Sagittarius A\***, **26** official level-1 solid dormant Gaia DR4 black holes (`Gaia BH1` to `BH26`, `arXiv:2612.04279`) with real-time geodesic lensing, **10** NASA/ESA/Hubble/JWST/Spitzer nebulae anchored at true 3D Galactic coordinates with original-image postcard cards, plus **LMC, SMC, M31, M33**.

## Watching on an iPhone

On a first visit, six stars change brightness before the title. The changes use [measured Gaia fluxes](SCORE.md) from different dates. The display compresses the timing and emphasises the contrast. Skip the opening with **Skip intro** or Escape, pause with Space or switch the sound with M. The opening is also available from **Replay intro**. A direct link, a preference for reduced motion or blocked site storage takes you straight to the menu or your destination.

Where the browser allows it, music starts with the opening and continues on the menu. Otherwise choose **Play with sound** or **Play music**. Choosing **Mute** is remembered when site storage is available.

Tap **Story** with **Sound** on. At normal speed, the narration and score share the same audio context on iPhone and iPad. At higher speeds the browser preserves the pitch of the narration. If the browser blocks playback, choose **Resume narration** to continue the current clip. The start screen holds its opening frame while idle to save power.

## Taking the controls

**First flight** begins when you first reach Explore from the film or the start screen. After the film, the camera stays where the story ended. The central card leads you through six short tasks.

1. Drag the sky to turn.
2. Hold **W** to fly closer, or spread two fingers on a touchscreen.
3. Hold **S** to fly back, or bring two fingers together.
4. Choose the highlighted **Cosmic Web** button.
5. Choose **Milky Way** to return.
6. Select the highlighted gold ring to visit a study star. If there is no visible ring, choose **Stars** to open the catalogue.

You can **Skip step** for any of the three movements. Select **End tutorial** or press **Esc** at any time to take control where you are. Open **Guide** and choose **Practise flying** to repeat the flight. **Where next?** shows the routes to other stars, galaxies, planets and spacecraft.

Each new view offers one short tip. Close it with the cross or press **Esc**. Select **Guide** in Explore, or **Open guide** in Help on the Star Map and at a star. **G** opens the guide in all three views. Use **Skip tips** to stop automatic tips and **Restore tips** to start again. Your choices stay in this browser. If site storage is blocked, they last until you reload.

In **Explore**, choose **Cosmic Web** and click or tap a galaxy to visit it. Point at a light and hold **W** to fly towards it, then use **S** to reverse. A two finger scroll or pinch also works. **Previous view** restores the starting view. Tap the name to see nearby sources and catalogue details, or hold **Shift** while clicking to inspect a point before visiting. Small [galaxy symbols](FLYBY-GALAXIES.md) are enlarged for navigation. **Survey Only** leaves them at the survey scale.

Fullscreen is optional. If the browser cannot show the entire page in fullscreen, **Cinema** hides the controls and keeps captions visible. Tap **Controls** to return. To watch without browser bars on an iPhone, open the page in Safari, choose **Share > Add to Home Screen**, enable **Open as Web App** if offered and launch it from the Home Screen.

The eclipse icon is part of the application artwork. The source PNG is in `assets/app-icon.png` and is covered by the application licence.

## Build Standalone Bundle

Use Node.js 24.19.0 for a release check. The app and engine use Three.js r187. The stellar study remains at Zenodo v1.0.1. The [engine lock](salt-engine.lock.json) records the exact [Salt 2.2.0 source](https://github.com/fabian-juenemann/salt-engine/commit/5d66e66c7d49f4fea7399281558cd825c215ce66), Git tree and package manifest digest.

Clone the matching engine alongside this project. If you already have a Salt working copy, use a separate checkout for the release check to preserve your local work.

```sh
git clone https://github.com/fabian-juenemann/salt-engine.git ../salt-engine
git -C ../salt-engine checkout --detach 5d66e66c7d49f4fea7399281558cd825c215ce66
```

Use `npm run preview` to audit and serve the site at [127.0.0.1:4184](http://127.0.0.1:4184/). It keeps the build in memory and offers a [portable site archive](http://127.0.0.1:4184/When-Stars-Grow-Dark-preview.zip) on request. Restart after changing source files. For a different port use `npm run preview -- --port=4190`. After extracting a portable copy, serve its root over local HTTP.

Run `npm run preview:check` to bundle and audit the complete site in memory. The check does not write output files. The eight revised Story recordings live in `audio/takes/guided/`. The exporter verifies each recording against its approved hash and uses only that take for its cue. To use a separate directory, append `-- --voice-dir=PATH` to either preview command. Supply the files named `s01_01_story.mp3`, `s02_01_story.mp3`, `s02_05_story.mp3`, `s03_01_story.mp3`, `s03_02_story.mp3`, `s06_01_story.mp3`, `s06_02_story.mp3` and `s06_03_story.mp3`. If you provide the two parts of the Earth cue, include `earth_home.mp3` beside `s02_01_story.mp3`. The exporter joins the complete MPEG frames in memory before it verifies the result. Preserve the original material when staging a new take. A clean build excludes the experimental music and its player.

```sh
npm --prefix ../salt-engine install --ignore-scripts --no-audit --no-fund
npm ci
npm test
npm run preview:check
npm run verify:release
npm run preview
```

A fresh checkout already has a committed `dist/`. Run `npm run build` to create a separate `site-build/` beside it. When no `dist/` exists the command creates it. An existing output is preserved. The portable preview archive offers the same content without writing a build directory.

`npm run verify:release` checks the engine commit, Git tree and all files in the pinned package manifest. It rebuilds the site in memory and compares every generated byte with the Git blobs and the local files under `dist/`. Missing, extra or altered files fail the check. The publication workflow runs tests and this comparison before the deployment job can upload the static files. Optional WebP pixel tests require sharp. Local checks and the hosted workflow use the same release inputs.

For local development, `node scripts/build-dist.mjs --allow-source-ids --refresh-app` refreshes all current assets in an existing build. It preserves obsolete files. The release check rejects them. Use a fresh export to stage a release.

With Google Chrome and `playwright-core` installed (`npm install --no-save --package-lock=false playwright-core@1.66.0 sharp@0.34.5` for the optional visual checks), run `node scripts/check-experience.mjs http://127.0.0.1:4184/` against the in-memory preview. Adjust the URL for a subdirectory. The checks cover loading, keyboard navigation, the accessibility tree, fullscreen, cinema view and narration. Append `--resources` to check idle rendering, wake on resize, Star Map filters and labels, decoded audio memory and pixel equality for the camera and texture optimisations. Append `--full --timing` to check all 20 spoken cues against the camera clock, then test direct seeks through the guided flights and the three studied stars. The timing check uses the cue sheet in `scripts/story-timing.mjs`. Add `--loops` to compare boundaries with the original recordings at 44.1 and 48 kHz. The phone test simulates unavailable storage and blocked media playback in Chrome. For a device check on the published site, listen through the second chapter in a private Firefox tab on an iPhone, with the ringer silenced. Check VoiceOver navigation and the return from Cinema separately. Browser simulations cannot verify either device check.

Run `node scripts/check-journeys.mjs opening` and repeat with `--touch` to check the opening, keyboard controls, sound, replay and the handover to Story. Add `?intro=1` to the preview address for a repeatable opening or `?intro=0` for the quiet menu.

Run `node scripts/check-journeys.mjs guide` and repeat with `--touch` to check the handover from Story to Explore. The test seeks to the end and lets the camera finish its journey. It checks cancellation, replay, the direction of each movement and the alignment of the spotlight with real controls. It follows the highlighted ring to its own light curve, then visits Andromeda, Saturn, Titan and the Star Map.

Run `node scripts/check-journeys.mjs web galaxies` and repeat with `--touch` for the portrait profile. The Web journey projects the packed position of 2MASS J12395949-1137230, checks for overlapping controls and enters the galaxy using a click or tap. It verifies a return by mouse, keyboard or a two finger gesture. The other routes are `catalogue`, `controls`, `reading`, `scales` and `stars`.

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
| [salt-engine](https://github.com/fabian-juenemann/salt-engine) | The custom WebGL2 engine (`saltkit-webgl` v2.2.0) powering this documentary - built for integrated GPUs, Code Mode, and headless AI-agent workflows. |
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
