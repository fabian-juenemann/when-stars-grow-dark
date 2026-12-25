# When Stars Grow Dark

[![Launch When Stars Grow Dark, an interactive 3D documentary about ESA Gaia DR4. A golden star shines through dust.](assets/og-preview.jpg)](https://fabian-juenemann.github.io/when-stars-grow-dark/)

**[Launch live 3D documentary](https://fabian-juenemann.github.io/when-stars-grow-dark/)** · **[Narrated video (YouTube, no WebGL2 needed)](https://www.youtube.com/watch?v=ux_3wsRlPhg)** · **[Star catalogue on Zenodo (DOI)](https://doi.org/10.5281/zenodo.25637048)** · **[Pipeline repo](https://github.com/fabian-juenemann/gaia-dr4-dip-candidates)**

An interactive 3D documentary about stars that suddenly get darker. Fly from the edge of the observable universe into the Milky Way and visit **1,806 real stars** of the **[Gaia DR4 dip candidate catalogue, release 2.1](https://doi.org/10.5281/zenodo.25637048)**. Each star has a short text in plain words, its measured light curve and a picture of its most likely cause.

| How the numbers fit together | Stars |
| --- | ---: |
| Programs searched the light of | 67.5 million |
| Their light changed suddenly, published in version 1.0 | 46,337 |
| Chosen from them, with data from more telescopes added | 18,585 |
| Examined in depth, one by one | 2,649 |
| Best supported: all three checks passed, and in no checked list or report of others | 541 |
| Told as short stories: a preselection by this project, not by astronomers | 53 |

The app shows 1,806 of the 2,649 examined stars. Left out are 842 with a finding that a star list or another team already has, and one quasar, the bright centre of a far galaxy. It tells the 53 stories and three more that are marked as less certain, 56 in all. Many more interesting stars stand in the full list.

The film names two more numbers. "More than four thousand" examined stars counts both versions of the catalogue: 1,914 in version 1.0 and 2,649 in release 2.1, with 459 in both. "More than eight hundred stars" are the 873 that the catalogue recommends to anyone who wants to begin: a clear signal, and no earlier report found.

- **Star catalogue, release 2.1:**
  - DOI of this version: `10.5281/zenodo.25637048` (https://doi.org/10.5281/zenodo.25637048)
  - DOI that always leads to the newest version: `10.5281/zenodo.25324446` (https://doi.org/10.5281/zenodo.25324446)
  - SHA-256 of its list of checksums: `7342fa05819019b94d45a2ebb102df9242ba8321243f13f7a1e8f9edb028d3af`
  - Texts and programs on GitHub: https://github.com/fabian-juenemann/gaia-dr4-dip-candidates/releases/tag/v2.1.0
- **Live demo:** https://fabian-juenemann.github.io/when-stars-grow-dark/
- **Narrated video (1080p, no WebGL2 needed):** https://www.youtube.com/watch?v=ux_3wsRlPhg. The video on YouTube is an older recording of about 7 minutes with an earlier script. Today's Story is new and lasts seven.
- **Method and programs of the catalogue (Apache-2.0):** https://github.com/fabian-juenemann/gaia-dr4-dip-candidates
- **3D rendering engine (Apache-2.0):** https://github.com/fabian-juenemann/salt-engine (`saltkit-webgl` v2.3.0 - custom, small, integrated-GPU-first WebGL2 engine with Code-Mode MCP & headless checks for AI agents)

Every number and every statement about a star follows release 2.1 of the catalogue (CC BY-NC 4.0; Credit: ESA/Gaia/DPAC, CC BY-NC 3.0 IGO). AI models examined the stars and programs recalculated the results. No astronomer has checked them yet, so every star stays a candidate. Where others had named a star before, its panel says so under **Reported before?**, and two rows under **What was found** show what was known before and what is new from this study. For this, programs opened 4,912 public works of other people on Zenodo, GitHub and arXiv. No person has read them all. One sentence is corrected here: Gaia DR4 4319638829412887680 grew 79 percent brighter in the broad white light of Gaia, not in red light. "No earlier report found" does not mean new, because nobody can read everything.

[The four stars of the film](ODDITIES.md) links the narration to the published reports and names the strongest doubt about each star.

[ESA describes the complete fourth Gaia release](https://gea.esac.esa.int/archive/documentation/GDR4/) as about **426 TB**. Its [catalogue table](https://gea.esac.esa.int/archive/documentation/GDR4/Catalogue_consolidation/chap_cu9cva/sec_cu9cva_ingestion/ssec_cu9cva_ingestion_counts.html) gives 7.2 TB for the epoch photometry in Parquet format. The first search of this study [counted](https://doi.org/10.5281/zenodo.25384688) **7.075 TB** in 33,470 files. Only the first figure refers to the entire release.

## Features

- **Seven chapters in seven minutes.** The narrated Story pairs the [original piano and strings](SCORE.md) with a journey from one fading star to the edge of the observable universe, back to the Earth and through the search. Four stars show what such a search can find. It ends without a cut in Explore. Drag the clock or its track to preview a chapter and release to go there. Methods explains the selection, calibration and limits.
- **The stars of this study in the Milky Way.** The Milky Way view shows only the 46,337 checked stars, 41,275 of them at measured distances. The panel says how small a part of the Milky Way they are, and a switch narrows the picture to the stars that were looked at closely. See [Star positions](STAR-POSITIONS.md).
- **A free picture, with the answers beside it.** In Explore the picture carries no explanations. They stand in a panel at the right edge. It is open from the start on a wide screen and folds away at its edge. On a phone the round **i** opens it. The panel gives the name of the view and one short sentence, then rows for what is measured, reconstructed, still a guess or drawn, what is not to scale, and the sources. Everything outside an opened class steps back in place. A click into the picture closes the panel.
- **Close approach to stellar surfaces.** You can zoom down to 1.28 radii from the centre of the Sun, the individual stars of Alpha Centauri, the stars in Cosmic Giants and every study star with a surface (not while the coronagraph filter is active), revealing finer convection detail as foreground shells, dust or companions fade near the camera ([STELLAR-SURFACES.md](STELLAR-SURFACES.md)).
- **The Gaia spacecraft drawn in code.** The spacecraft at Sun-Earth L2 is built as an illustration from ESA documents, published dimensions and flight-model photographs, with creased foil, solar panels, shadows at the 45° solar aspect angle, its two lines of sight 106.5° apart and a weak added light on the shaded side as an aid to the eye ([GAIA-SPACECRAFT.md](GAIA-SPACECRAFT.md)).
- **One connected journey from the cosmic web into the Milky Way.** A single distance-based light law carries Explore continuously from the Observable Universe and Cosmic Web (including 300,017 DESI DR1 galaxies with measured rest-frame colours and 2,547 Legacy Surveys galaxy photographs) through the Local Group's measured Gaia DR3, WISE and GALEX maps of Andromeda, Triangulum and both Magellanic Clouds into the Milky Way and to the Sun ([CLUSTERS.md](CLUSTERS.md), [LOCAL-GROUP.md](LOCAL-GROUP.md), [DESI.md](DESI.md), [GALAXY-PHOTOS.md](GALAXY-PHOTOS.md)).
- **Measured maps for Venus, Uranus and Neptune.** Uranus and Neptune use Hubble OPAL maps (with unobserved polar caps filled from adjacent measured latitudes), while Venus offers Akatsuki ultraviolet cloud reconstructions alongside the Magellan radar surface in simulated colour and even light ([PLANETS.md](PLANETS.md), [PLANET-IMAGERY.md](PLANET-IMAGERY.md)).
- **Observable Universe to Gaia L2 and back:** Real ESA/Planck 2018 CMB horizon shell (`~93 Gly` across at compressed outer scale), real-survey Cosmic Web (**`97,319` measured galaxies and quasars** from 2MRS, 6dF, Cosmicflows-4, and SDSS DR18 alongside the DESI DR1 sample and **`1,743` MCXC X-ray galaxy clusters** with clickable info cards and a `Measured galaxies only` toggle), an 8K-equivalent NASA SVS #4851 Milky Way cubemap, ESA-Gaia-calibrated warped volumetric Milky Way (4 logarithmic spiral arms, 27° triaxial bar, S-warp, and LMC/SMC disc occlusion), exact 1:1 NASA equatorial planet-to-planet ratios (including NASA/ESA Hubble OPAL Jupiter with a Cassini and Juno view, 4K MESSENGER Mercury, Saturn with Cassini and Voyager measured ring profiles, Mars with MOLA relief, Earth with NOAA-20 clouds, and the measured maps of Venus, Uranus and Neptune; Sun and orbits disclosed as compressed), all 21 major moons plus 1 Ceres and Pluto (with LOLA relief on the Moon and plain tone for unimaged parts of seven moons), animated plumes and planet FX (Io volcanic plumes, Enceladus geysers + E-ring, Europa polar mist, Triton nitrogen geysers, Saturn north-polar hexagon, Jupiter/Saturn aurorae, Titan detached blue haze), locked spherical Orbit-Focus with info cards, `10` lazy-loaded spacecraft/asteroid `.glb` models (including **ESA Rosetta** orbiting dual-tail **Comet 67P**), dual-tail **Comet 1P/Halley** with sunlit jets, an **Alpha Centauri** triple-star showcase (`A`, `B`, `Proxima` with three hypothesis views of Proxima b, [ALPHA-CENTAURI.md](ALPHA-CENTAURI.md)), sunlit Europe ESA tribute (23 member states), sweeping 3-body Earth-Moon-L2 pan to the ESA Gaia spacecraft, and a `1,788`-region adaptive all-sky HEALPix scan dome.
- **Cosmic Giants (1:1 Scale Studio & 3D World Beacons):** Separate context showcase comparing 20 objects across cosmic scales from Jupiter and HAT-P-67 b through VY Canis Majoris and Stephenson 2-18, live Schwarzschild geodesic-lensed black holes (`Sgr A*` with measured orbits of 25 stars in [BLACK-HOLES.md](BLACK-HOLES.md), `M87*`, `TON 618`, `Phoenix A*`), real JWST Tarantula Nebula (`weic2212a`) and NASA/ESO Condor Galaxy (`PIA16613`), `IC 1101`, `Alcyoneus`, `Porphyrion`, `Quipu`, `Sloan Great Wall`, and the debated `Hercules-CrB Wall` inside the `93 Gly` Planck CMB shell - with live 1:1 caliper ruler, ratio bars, and all 20 reachable at their 3D coordinates in the Solar System, Milky Way, LMC, and Observable Universe ([GIANTS.md](GIANTS.md)).
- **1,806 real stars to visit, 56 of them told as stories:** Every star carries plain words about what was seen and what probably causes it, who reported it before, what speaks against the idea, and the date of the next dimming if one can be predicted. With **Sound** on, these 56 also tell their story aloud, one second after you open them, with the words below the picture. **Listen** plays it again and switches the sound on if it has to. In the free flight these stars shine gold, and a few of them carry their title. **Star stories** leads through all of them, one after the other, and goes on where you stopped. At a star, **Next star** names the one that follows, and **Play all** flies on by itself after each story. **Data** holds the full light curve (178,248 Gaia measurements in all), the technical words of the report, the raw numbers and links to ESASky, Aladin, SIMBAD and VizieR. **Stars** in Explore lists them all, with a search and their most likely cause, from **Suns in front of suns** to **Dust** and **Still open**. Pictures can be saved with `P`.
- **"What could this be?", always marked as an idea:** A star with a report opens on a drawing of its most likely cause. The panel marks it as a hypothesis. **What could this be?** offers the other causes that the report names, and **Observed**, which shows the star without a cause. A star with an open or a rare cause, or a fault of the measurement, gets no drawn cause at all.
- **Unified star physics and continuous scale (`src/star-assets.js`):** Measured spring 2024 NASA/SDO sunspots and 8 April 2024 eclipse corona on the Sun, Gaia DR3 measured star colours with Pecaut-Mamajek `(BP-RP) -> (Teff, BC_G)` calibration, deterministic luminosity classes, monotonic `log10(R/R_sun)` visual scale, and a top-left proportional Sun-comparison badge (apparent, not dust-corrected).
- **Published places of ESA and NASA beside the stars of the study:** Strictly separate published reference context (not part of this dataset). Those near the Sun carry a mark in Explore, and **All places** leads to each of them: **Sagittarius A\***, **26** official level-1 solid dormant Gaia DR4 black holes (`Gaia BH1` to `BH26`, `arXiv:2612.04279`) with real-time geodesic lensing, **10** NASA/ESA/Hubble/JWST/Spitzer nebulae anchored at true 3D Galactic coordinates with original-image postcard cards, plus **LMC, SMC, M31, M33**.

## Watching on an iPhone

With every load of the page, many stars change brightness before the title, some brighter, most of them fainter. The changes use [amounts measured by Gaia](SCORE.md) at different dates. The display compresses the timing and emphasises the contrast. Skip the opening with **Skip intro** or Escape, pause with Space or switch the sound with M. The opening is also available from **Replay intro**. A direct link or a preference for reduced motion takes you straight to the menu or your destination.

Where the browser allows it, music starts with the opening and continues on the menu. Otherwise choose **Play with sound** or **Play music**. Choosing **Mute** is remembered when site storage is available.

Tap **Story** with **Sound** on. At normal speed, the narration and score share the same audio context on iPhone and iPad. At higher speeds the browser preserves the pitch of the narration. If the browser blocks playback, choose **Resume narration** to continue the current clip. The start screen holds its opening frame while idle to save power. A view that nobody touches slows down after ten seconds and stands still after 45, or after 12 with **Save energy**. A voice is never cut short, and a light curve first runs through once. The first touch brings the full pace back. The Milky Way, the Local Group and the wider cosmos rest as soon as you stop flying. A view that comes to rest draws 13 frames in total, one in place and twelve shifted by a fraction of a pixel, shows their mean and then stops as well. Saved pictures get the same smooth edges where the browser supports it.

## Taking the controls

In **Explore** the picture belongs to the sky. After the film, the camera stays where the story ended. There, and also when you go straight to Explore, a first flight of about two minutes shows you how to go on: look around, fly closer, fly back, visit a star and leave it, fly to the edge of the observable universe and home again. Each movement stands there as a drawing until you have made it, with the keys and the mouse wheel side by side. It offers itself once with every load of the page, you can decline or end it at any time, and **How to fly** under **More** brings it back. If a link has taken you straight to a place, three short lines say instead, one after the other, how to look, how to fly and where the stories are. Each leaves as soon as you have done it. When nothing moves for a while, the controls leave the picture too.

1. Drag to look around.
2. Scroll forwards to fly where you are looking and back to fly away. On a touchscreen, spread two fingers or pinch. **W** and **S** work as well.
3. The **row of round pictures** at the bottom shows where you can go from here. A place with more inside, such as **Nebulae** or a planet with its moons, opens in the same row.
4. The **line at the left** leads through six levels, from the observable universe down to Earth.
5. The **gold stars** tell their story. Choose one, or let **Star stories** at the top left lead you through all 56. **Stars** beside it (**B**) opens the list of all 1,806, with a search and the likely causes. Choose **Dust**, and every other star leaves the picture until you choose **Show all**. The list also holds the views from above and from the edge, distance rings, the bend of the disc and the chart of colour and brightness.
6. **All places** opens the search. **More** finds a star of the study and holds the names in the picture, the survey view, sound, subtitles, **Save energy**, **How to fly**, the story and the sources.

**Photo mode** (**H**) and the whole screen (**F**, or the sign with four corners) are in reach in every view: in the film, in the free flight, at a star, at a planet and during the first flight. In the photo mode nothing but the picture is left, with three buttons that save it, fill the screen and bring the controls back. They leave when nothing moves.

The panel about a place stands at the right. The round button at its edge folds it away, and it stays folded until you open it again. On a phone it starts folded.

Choose the cosmic web and click or tap a galaxy to visit it. **Previous view** restores the starting view. Tap the name to see nearby sources and catalogue details, or hold **Shift** while clicking to inspect a point before visiting. Small [galaxy symbols](FLYBY-GALAXIES.md) are enlarged for navigation. **Measured galaxies only** leaves them at the survey scale.

**G** opens a guide in Explore and at a star. **Where next?** shows the routes to other stars, galaxies, planets and spacecraft.

**Save energy** draws 30 pictures a second instead of 60, keeps 60 for a flight if the device draws them evenly, stands still sooner and uses a softer picture in motion. The app switches it on by itself unless it recognises a strong graphics card. The browser remembers your own choice.

A start fills the screen and plays with sound. Both can be left out on the first screen, and **Sound** and **Fullscreen** on the menu change them one by one. F switches fullscreen at any time and Escape leaves it. If the browser cannot show the entire page in fullscreen, **Cinema** hides the controls and keeps captions visible. Tap **Controls** to return. To watch without browser bars on an iPhone, open the page in Safari, choose **Share > Add to Home Screen**, enable **Open as Web App** if offered and launch it from the Home Screen.

The eclipse icon is part of the application artwork. The source PNG is in `assets/app-icon.png` and is covered by the application licence.

## Build Standalone Bundle

Use Node.js 24.19.0 for a release check. The app and engine use Three.js r187. The stars come from release 2.1 of the catalogue on Zenodo. The [engine lock](salt-engine.lock.json) records the exact [Salt 2.3.0 source](https://github.com/fabian-juenemann/salt-engine/commit/1f1664cfa97a5658a4c2e4bf3fa9e955a6e41164), Git tree and package manifest digest.

Clone the matching engine alongside this project. If you already have a Salt working copy, use a separate checkout for the release check to preserve your local work.

```sh
git clone https://github.com/fabian-juenemann/salt-engine.git ../salt-engine
git -C ../salt-engine checkout --detach 1f1664cfa97a5658a4c2e4bf3fa9e955a6e41164
```

Use `npm run preview` to audit and serve the site at [127.0.0.1:4184](http://127.0.0.1:4184/). It keeps the build in memory and offers a [portable site archive](http://127.0.0.1:4184/When-Stars-Grow-Dark-preview.zip) on request, as long as the engine beside it is the one that `salt-engine.lock.json` names. With another compatible checkout of Salt 2.3.0 the preview still runs, prints a warning and leaves the archive out. It stops at any other engine. Restart after changing source files. For a different port use `npm run preview -- --port=4190`. After extracting a portable copy, serve its root over local HTTP.

Run `npm run preview:check` to bundle and audit the complete site in memory. The check does not write output files. The eight recordings of the earlier Story live in `audio/takes/guided/`. The exporter verifies each recording against its approved hash and uses only that take for its cue. To use a separate directory, append `-- --voice-dir=PATH` to either preview command. Supply the files named `s01_01_story.mp3`, `s02_01_story.mp3`, `s02_05_story.mp3`, `s03_01_story.mp3`, `s03_02_story.mp3`, `s06_01_story.mp3`, `s06_02_story.mp3` and `s06_03_story.mp3`. If you provide the two parts of the Earth cue, include `earth_home.mp3` beside `s02_01_story.mp3`. The exporter joins the complete MPEG frames in memory before it verifies the result. Preserve the original material when staging a new take. A clean build excludes the experimental music and its player.

```sh
npm --prefix ../salt-engine install --ignore-scripts --no-audit --no-fund
npm ci
npm test
npm run preview:check
npm run verify:release
npm run preview
```

A fresh checkout already has a committed `dist/`. Run `npm run build` to create a separate `site-build/` beside it. When no `dist/` exists the command creates it. An existing output is preserved. With the pinned engine the portable preview archive offers the same content without writing a build directory.

`npm run verify:release` checks the engine commit, Git tree and all files in the pinned package manifest. It rebuilds the site in memory and compares every generated byte with the Git blobs and the local files under `dist/`. Missing, extra or altered files fail the check. The publication workflow runs tests and this comparison before the deployment job can upload the static files. Tests that read pixels of an image use sharp, which `npm ci` installs. Local checks and the hosted workflow use the same release inputs.

For local development, `node scripts/build-dist.mjs --allow-source-ids --refresh-app` refreshes all current assets in an existing build. It preserves obsolete files. The release check rejects them. Use a fresh export to stage a release.

With Google Chrome and `playwright-core` installed (`npm install --no-save --package-lock=false playwright-core@1.66.0` for the optional visual checks), run `node scripts/check-experience.mjs http://127.0.0.1:4184/` against the in-memory preview. Adjust the URL for a subdirectory. The checks cover loading, keyboard navigation, the accessibility tree, fullscreen, cinema view and narration. Append `--resources` to check idle rendering, wake on resize, the kinds of star in the list and their names, decoded audio memory and pixel equality for the camera and texture optimisations. Append `--full` to play the whole film and check all 62 spoken sentences and the changes of the music, or `--seeks` for a short probe of direct jumps. Add `--loops` to compare boundaries with the original recordings at 44.1 and 48 kHz. The phone test simulates unavailable storage and blocked media playback in Chrome. For a device check on the published site, listen through the second chapter in a private Firefox tab on an iPhone, with the ringer silenced. Check VoiceOver navigation and the return from Cinema separately. Browser simulations cannot verify either device check.

Run `node scripts/check-journeys.mjs opening` and repeat with `--touch` to check the opening, keyboard controls, sound, replay and the handover to Story. Add `?intro=1` to the preview address for a repeatable opening or `?intro=0` for the quiet menu.

Run `node scripts/check-journeys.mjs guide` and repeat with `--touch` to check the handover from Story to Explore. The test seeks to the end and lets the camera finish its journey. It follows both lessons with a real drag and a real scroll or pinch, checks that nothing else explains itself unasked, opens the guide on request, then visits Andromeda, Saturn and the list of stars.

Run `node scripts/check-journeys.mjs web galaxies` and repeat with `--touch` for the portrait profile. The Web journey projects the packed position of 2MASS J12395949-1137230, checks for overlapping controls and enters the galaxy using a click or tap. It verifies a return by mouse, keyboard or a two finger gesture. The other routes are `catalogue`, `controls`, `reading`, `scales` and `stars`.

Run `node scripts/check-live.mjs path/to/when-stars-grow-dark <tag>` with the local release checkout and a published tag. This uses curl to compare the published page and the JavaScript file it references against the files in that tag. It leaves the checkout untouched.

## Updating the Zenodo DOI / Release Tag

```sh
node scripts/set-release.mjs --doi 10.5281/zenodo.XXXXXXX --tag v2.0.0
npm run build
```

## More Projects

Other open-source projects by **Fabian Juenemann** ([github.com/fabian-juenemann](https://github.com/fabian-juenemann)):

| Repository | Why it is worth a look |
| --- | --- |
| [salt-engine](https://github.com/fabian-juenemann/salt-engine) | The custom WebGL2 engine (`saltkit-webgl` v2.3.0) powering this documentary - built for integrated GPUs, Code Mode, and headless AI-agent workflows. |
| [gaia-dr4-dip-candidates](https://github.com/fabian-juenemann/gaia-dr4-dip-candidates) | Method, programs and texts behind the star catalogue, now release 2.1. |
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
