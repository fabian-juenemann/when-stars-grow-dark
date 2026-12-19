#!/usr/bin/env node
// Standalone static exporter for public hosting (GitHub Pages / Cloudflare Pages / Netlify).
// Bundles JS with esbuild (NO keepNames+minify:true!), copies only required space textures,
// Gaia 3D model, data files, audio manifest, and writes THIRD_PARTY_LICENSES.md.
// Runs a public-hygiene leak scan (0 local paths, 0 internal filenames, 0 salt-archiv refs).
//
// Usage: node scripts/build-dist.mjs [--allow-source-ids] [--refresh-app]

import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, '..');
const WORKSPACE = resolve(APP_DIR, '..', '..');
const LOCAL_NM = join(APP_DIR, 'node_modules');
const NODE_MODULES = existsSync(join(LOCAL_NM, 'esbuild/lib/main.js')) ? LOCAL_NM : join(WORKSPACE, 'node_modules');
const SALTKIT_DIR = existsSync(join(LOCAL_NM, 'saltkit-webgl/package.json'))
  ? join(LOCAL_NM, 'saltkit-webgl')
  : join(WORKSPACE, 'node_modules/saltkit-webgl');
const MEDIA_ROOT = existsSync(join(APP_DIR, 'vendor-media')) ? join(APP_DIR, 'vendor-media') : join(WORKSPACE, 'salt-media');
const DIST = join(APP_DIR, 'dist');
const ALLOW_IDS = process.argv.includes('--allow-source-ids');
const REFRESH_APP = process.argv.includes('--refresh-app');
const ENGINE_VERSION = '2.0.1';

const SPACE_FILES = [
  'galaxy-2k.webp',
  'earth-day.webp',
  'earth-day-2k.webp',
  'earth-surface.webp',
  'earth-surface-2k.webp',
  'earth-clouds.webp',
  'earth-night.webp',
  'earth-water.webp',
  'moon.webp',
  'moon-height.webp',
  'jupiter.webp'
];
const MAT_FILES = [
  'acg_granite001a-color.webp',
  'acg_granite001a-normal.jpg',
  'acg_granite001a-arm.webp'
];
// Legacy pre-pk1895 files (contain internal keys) and non-browser exports excluded from dist/data/
const EXCLUDED_DATA_FILES = new Set([
  'cases.json',
  'shortlist311.json',
  'lightcurves.json',
  'walkable_flags_1914.csv',
  'NARRATION_SCRIPT.md'
]);
// Public pk1895 data files intentionally keyed by 64-bit Gaia DR4 source_id strings
const PK1895_PUBLIC_DATA = new Set([
  'walkable_1914_public.json',
  'showcase_50_meta.json',
  'showcase_lightcurves.json',
  'lightcurves_1914.json',
  'ztf_showcase_lc.json'
]);

function copyChecked(src, dst) {
  if (!existsSync(src)) {
    console.warn('WARN missing optional asset:', src);
    return;
  }
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst, { recursive: true });
}

function dirSize(dir) {
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    total += e.isDirectory() ? dirSize(p) : statSync(p).size;
  }
  return total;
}

function main() {
  // A sibling checkout can change independently of the documentary and its lockfile.
  const kit = JSON.parse(readFileSync(join(SALTKIT_DIR, 'package.json'), 'utf8'));
  if (kit.name !== 'saltkit-webgl' || kit.version !== ENGINE_VERSION) {
    throw new Error('Expected saltkit-webgl ' + ENGINE_VERSION + ', found ' + kit.name + ' ' + kit.version + '. Check the engine checkout before building.');
  }
  if (REFRESH_APP) {
    for (const file of ['app.js', 'index.html', 'style.css', 'audio/manifest.json', 'data/narration.json', 'SALT_NOTICE.txt']) {
      if (!existsSync(join(DIST, file))) throw new Error('App refresh requires an existing build. Missing ' + file);
    }
  } else {
    if (existsSync(DIST)) rmSync(DIST, { recursive: true, force: true });
    mkdirSync(DIST, { recursive: true });
  }

  // 1. Bundle src/main.js -> dist/app.js via esbuild (aliasing /saltkit/, three, three/addons/)
  // Works both inside the studio workspace and in the standalone when-stars-grow-dark repository.
  const aliasPluginScript = `
    import { build } from ${JSON.stringify('file:///' + join(NODE_MODULES, 'esbuild/lib/main.js').replace(/\\/g, '/'))};
    import { resolve, sep } from 'node:path';
    const nm = ${JSON.stringify(NODE_MODULES)};
    const sk = ${JSON.stringify(SALTKIT_DIR)};
    await build({
      entryPoints: [${JSON.stringify(join(APP_DIR, 'src/main.js'))}],
      bundle: true,
      format: 'esm',
      target: ['es2022'],
      minify: true,
      keepNames: false,
      logOverride: { 'ignored-bare-import': 'error' },
      sourcemap: false,
      outfile: ${JSON.stringify(join(DIST, 'app.js'))},
      plugins: [{
        name: 'salt-alias',
        setup(b) {
          b.onResolve({ filter: /^\\/saltkit\\// }, a => ({ path: resolve(sk, a.path.slice(9)) }));
          b.onResolve({ filter: /^\\/three\\// }, a => ({ path: resolve(nm, 'three', a.path.slice(7)) }));
          b.onResolve({ filter: /^three\\/addons\\// }, a => ({ path: resolve(nm, 'three/examples/jsm', a.path.slice(13)) }));
          b.onResolve({ filter: /^three$/ }, () => ({ path: resolve(nm, 'three/build/three.module.js') }));
          // All local imports spell out their file extension. Resolve them directly so a
          // restricted build never needs to enumerate the parent of the workspace.
          b.onResolve({ filter: /.*/ }, a => {
            if (a.kind === 'entry-point') return { path: a.path };
            if (a.path.startsWith('.') && a.path.endsWith('.js')) {
              const path = resolve(a.resolveDir, a.path);
              return path.startsWith(sk + sep) ? { path, sideEffects: false } : { path };
            }
          });
        }
      }]
    });
  `;
  execFileSync(process.execPath, ['--input-type=module', '-e', aliasPluginScript], { stdio: 'inherit' });

  // 2. Copy static HTML (rewritten to load hashed ./app.js & ./style.css & ./media/ directly with zero importmap or stale cache)
  writeFileSync(join(DIST, 'style.css'), readFileSync(join(APP_DIR, 'style.css')));
  writeFileSync(join(DIST, 'app.webmanifest'), readFileSync(join(APP_DIR, 'app.webmanifest')));
  if (REFRESH_APP) writeFileSync(join(DIST, 'assets/app-icon.png'), readFileSync(join(APP_DIR, 'assets/app-icon.png')));
  const jsHash = createHash('sha256').update(readFileSync(join(DIST, 'app.js'))).digest('hex').slice(0, 8);
  const cssHash = createHash('sha256').update(readFileSync(join(DIST, 'style.css'))).digest('hex').slice(0, 8);
  let html = readFileSync(join(APP_DIR, 'index.html'), 'utf8');
  html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\s*/i, '');
  html = html.replace(
    '<link rel="stylesheet" href="./style.css">',
    `<link rel="stylesheet" href="./style.css?v=${cssHash}">`
  );
  html = html.replace(
    '<script type="module" src="./src/main.js"></script>',
    `<script>window.__GAIA_MEDIA_ROOT__="./media/";window.__GAIA_MAT_ROOT__="./media/materials/";window.__GAIA_STANDALONE__=true;</script>\n  <script type="module" src="./app.js?v=${jsHash}"></script>`
  );
  // Hide the "Studio" back-link in standalone export via data attribute
  html = html.replace('<body ', '<body data-standalone="1" ');
  writeFileSync(join(DIST, 'index.html'), html);
  if (!REFRESH_APP) exportAssets();
  auditDist();
}

function exportAssets() {
  writeFileSync(join(DIST, '.nojekyll'), '');

  // 3. Copy assets (excluding legacy T-keyed fig PNGs), filtered data, and filtered audio (never deleting source files)
  mkdirSync(join(DIST, 'assets'), { recursive: true });
  for (const e of readdirSync(join(APP_DIR, 'assets'), { withFileTypes: true })) {
    if (e.name === 'fig') continue;
    copyChecked(join(APP_DIR, 'assets', e.name), join(DIST, 'assets', e.name));
  }
  mkdirSync(join(DIST, 'data'), { recursive: true });
  for (const e of readdirSync(join(APP_DIR, 'data'), { withFileTypes: true })) {
    if (EXCLUDED_DATA_FILES.has(e.name)) continue;
    if (e.name === 'catalog-meta.json') {
      // Emit sanitized catalog-meta.json (keep count/mode for catalog.bin 46k backdrop, strip legacy T-keyed highlights)
      const cm = JSON.parse(readFileSync(join(APP_DIR, 'data', 'catalog-meta.json'), 'utf8'));
      const cleanCm = { ...cm, package: 'GaiaDR4Zenodo-v1.0.0-stage1-pk1896c', highlights: [], shortlistIndices: [], featuredCount: 50, showcaseCount: 50, shortlistCount: 575, withheldCount: 0 };
      writeFileSync(join(DIST, 'data', 'catalog-meta.json'), JSON.stringify(cleanCm));
      continue;
    }
    if (e.name === 'narration.json') {
      // Keep only public 64-bit source_id-keyed caseCues (strip any legacy T-keyed entries)
      const nar = JSON.parse(readFileSync(join(APP_DIR, 'data', 'narration.json'), 'utf8'));
      const cleanCases = {};
      for (const [k, v] of Object.entries(nar.caseCues || {})) {
        if (/^\d{15,20}$/.test(k)) cleanCases[k] = v;
      }
      const cleanNar = { ...nar, caseCues: cleanCases };
      writeFileSync(join(DIST, 'data', 'narration.json'), JSON.stringify(cleanNar, null, 2));
      continue;
    }
    copyChecked(join(APP_DIR, 'data', e.name), join(DIST, 'data', e.name));
  }
  const SUPERSEDED_FILM_MP3 = new Set([
    'c02_04.mp3', 'c03_02.mp3', 'c03_04.mp3',
    'c05_01.mp3', 'c05_02.mp3', 'c05_03.mp3',
    'c06_01.mp3', 'c06_02.mp3', 'c06_03.mp3', 'c06_04.mp3',
    'c07_01.mp3'
  ]);
  mkdirSync(join(DIST, 'audio'), { recursive: true });
  for (const e of readdirSync(join(APP_DIR, 'audio'), { withFileTypes: true })) {
    if (e.name === 'README.md' || SUPERSEDED_FILM_MP3.has(e.name) || /^case_T\d{5}\.mp3$/i.test(e.name)) continue;
    if (e.name === 'manifest.json') {
      // Emit sanitized audio/manifest.json (no persona name, no legacy T-keyed case MP3s) so audio.js never 404s
      const am = JSON.parse(readFileSync(join(APP_DIR, 'audio', 'manifest.json'), 'utf8'));
      const cleanAm = { ...am, voice: 'UK Documentary' };
      if (Array.isArray(cleanAm.files)) {
        cleanAm.files = cleanAm.files.filter(f => !/^case_T\d{5}\.mp3$/i.test(String(f)));
      }
      if (cleanAm.durations && typeof cleanAm.durations === 'object') {
        cleanAm.durations = Object.fromEntries(
          Object.entries(cleanAm.durations).filter(([k]) => !/^case_T\d{5}\.mp3$/i.test(k))
        );
      }
      writeFileSync(join(DIST, 'audio', 'manifest.json'), JSON.stringify(cleanAm, null, 2));
      continue;
    }
    copyChecked(join(APP_DIR, 'audio', e.name), join(DIST, 'audio', e.name));
  }

  // 4. Copy required space textures + granite asteroid PBR maps
  const spaceSrc = existsSync(join(MEDIA_ROOT, 'scenes/cosmos/space'))
    ? join(MEDIA_ROOT, 'scenes/cosmos/space')
    : join(MEDIA_ROOT, 'space');
  const matSrc = join(MEDIA_ROOT, 'materials');
  for (const f of SPACE_FILES) {
    copyChecked(join(spaceSrc, f), join(DIST, 'media/space', f));
  }
  for (const f of MAT_FILES) {
    copyChecked(join(matSrc, f), join(DIST, 'media/materials', f));
  }

  // 5. Copy Salt Engine NOTICE.txt & app LICENSE/NOTICE, then write consolidated THIRD_PARTY_LICENSES.md
  copyChecked(join(SALTKIT_DIR, 'NOTICE.txt'), join(DIST, 'SALT_NOTICE.txt'));
  if (existsSync(join(APP_DIR, 'LICENSE'))) copyChecked(join(APP_DIR, 'LICENSE'), join(DIST, 'LICENSE'));
  if (existsSync(join(APP_DIR, 'NOTICE'))) copyChecked(join(APP_DIR, 'NOTICE'), join(DIST, 'NOTICE'));
  const shippedMp3Count = readdirSync(join(DIST, 'audio')).filter(f => f.endsWith('.mp3')).length;
  const spaceCredits = existsSync(join(spaceSrc, 'CREDITS.txt'))
    ? readFileSync(join(spaceSrc, 'CREDITS.txt'), 'utf8')
    : '';
  const gaiaLic = existsSync(join(APP_DIR, 'assets/GAIA_MODEL_LICENSE.txt'))
    ? readFileSync(join(APP_DIR, 'assets/GAIA_MODEL_LICENSE.txt'), 'utf8')
    : '';
  const licDoc = [
    '# Third-Party Licences & Data Credits',
    '',
    '## Application Code vs. Data Licensing',
    '- **Application source code:** Copyright 2026 Fabian Juenemann. Licensed under the Apache License, Version 2.0 (see `LICENSE` and `NOTICE`). Redistribution or derivative works must retain attribution to Fabian Juenemann (Apache-2.0 Section 4(c) and 4(d)).',
    '- **Embedded Gaia DR4 data files (`data/*.json`, `data/*.csv`, `data/*.bin`):** Licensed separately under CC BY-NC 4.0 (derived from ESA Gaia DR4, CC BY-NC 3.0 IGO; not legally reviewed).',
    '',
    '## Catalogue & Astronomy Data',
    '- Gaia DR4 dip candidate catalogue (v1.0.0, stage 1, build v1.0.0-stage1-pk1896c; Zenodo v1.0.1 version DOI 10.5281/zenodo.25384688, https://doi.org/10.5281/zenodo.25384688; concept DOI 10.5281/zenodo.25324446, https://doi.org/10.5281/zenodo.25324446; SHA256SUMS 8020266ed44f7e7d4351b364447f22358b0ad9dc868e9dd9dbd4143d7a323561), by Fabian Juenemann: data and documentation CC BY-NC 4.0 (not legally reviewed). Companion pipeline repo (Apache-2.0): https://github.com/fabian-juenemann/gaia-dr4-dip-candidates.',
    '- Gaia DR4 content: Credit ESA/Gaia/DPAC (CC BY-NC 3.0 IGO).',
    '- ZTF DR24 (doi:10.26131/IRSA598): Zwicky Transient Facility DR24 binned pilot light-curve overlays (catflags == 0).',
    '- gaiadr4.bh_two_body_orbit (arXiv:2612.04279): Gaia Collaboration et al. (2026), 26 level-1 solid dormant Gaia DR4 black holes (Gaia BH1 to BH26) shown in the separate ESA Context layer (not part of the dip-candidate dataset).',
    '- Real 3D galaxy surveys & X-ray clusters (`assets/cosmos/real-galaxies.bin`, 97,319 objects; `assets/cosmos/real-clusters.bin`, 1,743 clusters; flat Lambda-CDM Planck 2018 comoving distances on compressed logarithmic outer scale): 2MASS Redshift Survey 2MRS (43,448 all-sky galaxies with de Vaucouleurs morphologies; Huchra et al. 2012, ApJS 199, 26, via NASA HEASARC), 6dF Galaxy Survey (24,000 uniform southern galaxies; Jones et al. 2009, MNRAS 399, 683, via NASA HEASARC), Cosmicflows-4 nearby distances (871 galaxies; Tully et al. 2023, ApJ 944, 94), SDSS DR18 spectroscopic galaxies and quasars (29,000 objects; Almeida et al. 2023 / SDSS-IV & SDSS-V Collaborations), and MCXC Meta-Catalogue of X-Ray Detected Clusters of Galaxies (1,743 clusters with M500/R500; Piffaretti et al. 2011, A&A 534, A109, via NASA HEASARC).',
    '- External catalogues & tools: ESA SPICE (gaia_flp, DE440s), MPCORB (200-asteroid JPL Horizons control), AAVSO VSX, SIMBAD (Harvard CfA mirror), ATLAS forced photometry, Kepler (Villanova), TESS, ZTF Chen et al. (2020, CC BY 4.0).',
    '- European country borders (`data/esa-borders.json`): simplified from Natural Earth 50m Admin 0 Countries (`ne_50m_admin_0_countries`, public domain, https://www.naturalearthdata.com/).',
    '',
    '## All-Sky Milky Way Cubemap & Observable-Universe Horizon',
    '- All-sky Milky Way backdrop (`assets/sky/{px,nx,py,ny,pz,nz}.webp`, 2048x2048x6 cubemap): derived from NASA Goddard Scientific Visualization Studio #4851, Deep Star Maps 2020 (`starmap_2020_8k_gal.exr`, Ernie Wright, USRA, https://svs.gsfc.nasa.gov/4851). Visualization released into the public domain by NASA/GSFC; underlying star catalogues include ESA Hipparcos-2, Tycho-2, and Gaia DR2 (ESA/Gaia/DPAC).',
    '- Observable-universe Cosmic Microwave Background shell (`assets/cosmos/planck-cmb.webp`): Planck 2018 all-sky CMB map, credit ESA / Planck Collaboration (https://www.esa.int/ESA_Multimedia/Images/2018/07/Planck_s_new_view_of_the_cosmic_microwave_background; ESA Standard Licence, non-commercial educational and scientific use; displayed at compressed logarithmic outer scale).',
    '',
    '## ESA Gaia 3D Spacecraft Model (`assets/gaia.glb`)',
    'Source: Sara-Managed-Projects/space-radar',
    '',
    gaiaLic.trim(),
    '',
    '## Space & Planetary Textures (`media/space/`, `assets/planets/`)',
    '',
    'High-resolution equirectangular planetary textures (`assets/planets/`): `jupiter-4k.webp` derived from NASA/ESA Hubble Space Telescope OPAL 2019 global cylindrical map (`heic1914b`, credit NASA, ESA, A. Simon / GSFC, M. H. Wong / UC Berkeley, CC BY 4.0, https://esahubble.org/images/heic1914b/), polar caps (>78 deg) seamlessly feathered from Solar System Scope / Cassini. `mars-4k.webp`, `saturn-4k.webp`, `venus-4k.webp`, `mercury-4k.webp` (downsampled from 8K MESSENGER), `uranus-2k.webp` (enhanced with subtle Hubble OPAL-faithful northern polar hood & bands), and `neptune-2k.webp` (enhanced with subtle cirrus streaks): derived from Solar System Scope (https://www.solarsystemscope.com/textures/), based on NASA elevation and imagery data, licensed under Creative Commons Attribution 4.0 International (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). Color-graded, resized, and converted to WebP for web delivery.',
    '',
    'Major moon & dwarf-planet textures (`assets/planets/moons/*.webp`, 21 bodies including Ceres & Pluto plus Earth\'s Moon in `media/space/`) and lazy-loaded 3D spacecraft/asteroid models (`assets/spacecraft/*.glb`): derived from public-domain / CC0 NASA, JPL-Caltech, USGS, LPI, and ESA/DLR mission archives (no copyright): Io, Ganymede, and Callisto global mosaics from USGS Astrogeology Science Center (Voyager/Galileo SSI); Europa global color mosaic (Wikimedia Commons `File:Moon Europa color map.jpg`, CC0, derived from NASA/USGS Voyager/Galileo); Mimas, Enceladus, Tethys, Dione, Rhea, and Iapetus Cassini enhanced-color global mosaics (NASA/JPL-Caltech/SSI/LPI, P. Schenk, PIA18434-PIA18439, color-balanced for natural rendering); Titan global ISS surface mosaic (NASA/JPL-Caltech/SSI, veiled beneath stylized golden haze); Triton Voyager 2 global mosaic (NASA/JPL/USGS/LPI, P. Schenk); Pluto and Charon New Horizons global mosaics (NASA/JHUAPL/SwRI/LPI); Phobos Viking global mosaic (NASA/JPL/DLR); 1 Ceres Dawn HAMO global mosaic (NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, PIA20354, converted to natural grayscale); Deimos and Uranus\'s five major moons (Miranda, Ariel, Umbriel, Titania, Oberon) plus the 10 spacecraft/asteroid GLBs (including ESA Rosetta) from NASA 3D Resources (`github.com/nasa/NASA-3D-Resources`, public domain; Rosetta fallback PNG copies stripped while preserving embedded WebP textures and Draco geometry). Comets 67P/Churyumov-Gerasimenko and 1P/Halley and the Alpha Centauri triple-star & exoplanet showcase (context only, referencing published NASA/JWST/ESO/Gaia figures including Beichman & Sanghi 2025 for candidate S1) are rendered procedurally. Unimaged polar winter caps on Pluto, Charon, Triton, and Uranus\'s moons are softly feathered with low-detail fill solely to avoid hard mosaic borders. Textures resized, seam-wrapped, and converted to WebP for web delivery.',
    '',
    'Lazy-loaded deep-sky nebula reference images (`assets/nebulae/*.webp`, context only, not part of the Gaia DR4 dip candidate catalogue): public-domain NASA/ESA/CSA/STScI/JPL-Caltech/NOAO telescope imagery via NASA Image and Video Library (`PIA03606` M1 Crab Nebula / Hubble; `PIA18164` NGC 7293 Helix Nebula / Hubble-NOAO; `GSFC_20171208_Archive_e001464` M57 Ring Nebula / Hubble; `GSFC_20171208_Archive_e000637` M2-9 Twin Jet Nebula / Hubble; `PIA08653` M42 Orion Nebula / Spitzer; `carina_nebula` NGC 3324 Cosmic Cliffs / JWST NIRCam; `GSFC_20171208_Archive_e002155` NGC 6543 Cat\'s Eye Nebula / Hubble; `PIA14442` MyCn18 Hourglass Nebula / Hubble; `GSFC_20171208_Archive_e000383` NGC 7635 Bubble Nebula / Hubble; `GSFC_20171208_Archive_e000842` M16 Pillars of Creation / Hubble IR). Radially feathered and converted to 640x640 WebP for web delivery.',
    '',
    'Top 20 Cosmic Giants reference images (`assets/giants/`, context only, not part of the Gaia DR4 dip candidate catalogue): `tarantula.webp` (30 Doradus / Tarantula Nebula, `weic2212a`, credit ESA/Webb, NASA, CSA, STScI, CC BY 4.0, https://esawebb.org/images/weic2212a/); `condor.webp` (NGC 6872 Condor Galaxy & IC 4970, `PIA16613`, credit NASA\'s Goddard Space Flight Center / ESO / JPL-Caltech / DSS, public domain). Radially feathered and converted to WebP for web delivery.',
    '',
    spaceCredits.trim(),
    '',
    '## Asteroid PBR Surface (`media/materials/acg_granite001a*`)',
    'ambientCG (CC0 1.0 Universal).',
    '',
    '## Software Libraries',
    '- Salt Engine / `saltkit-webgl` v2.0.1 (Apache-2.0, Copyright 2026 Fabian Juenemann, https://github.com/fabian-juenemann/salt-engine). Full upstream third-party notices for bundled engine modules are shipped in `SALT_NOTICE.txt`.',
    '- Three.js 0.187.0 (MIT License)',
    '- meshoptimizer / MeshoptDecoder (MIT License)',
    '- Google Draco WASM decoder (`assets/draco/`, Apache-2.0 License, bundled with Three.js)',
    '',
    '## Narration, Score & Sound Design (`audio/`)',
    `- ${shippedMp3Count} MP3 files (English documentary narration, ambient score stems, and transition sound effects) generated via ElevenLabs (elevenlabs.io). Attribution: elevenlabs.io. Non-commercial educational presentation; redistribution terms are subject to the creator's ElevenLabs plan and Terms of Service (https://elevenlabs.io/terms-of-use).`,
    ''
  ].join('\n');
  writeFileSync(join(DIST, 'THIRD_PARTY_LICENSES.md'), licDoc);

}

function auditDist() {
  // 6. Public-hygiene leak scan on text files inside dist/
  // Build wording-rule regexes dynamically so this script itself stays free of banned literals.
  const forbiddenAlways = [
    { re: /C:\\Users\\/i, label: 'Windows user path' },
    { re: /\/salt-archiv\//i, label: 'salt-archiv reference' },
    { re: /related_counts\.json/i, label: 'internal related_counts.json reference' },
    { re: /gaia-dr4-v5-workspace/i, label: 'local workspace folder name' },
    { re: /gaia-dr4-dipper-fj26/i, label: 'private GCS bucket name' },
    { re: /neon_scratch/i, label: 'local scratch folder name' },
    { re: /\b127\.0\.0\.1\b/, label: 'loopback IP address' },
    { re: new RegExp('(?<![A-Za-z0-9])T\\d{5}(?!\\d)'), label: 'internal T-key token' },
    { re: new RegExp('FOLLOW' + '_UP\\.html', 'i'), label: 'dropped follow-up HTML reference' },
    { re: new RegExp('00_shortlist_' + '311_v1\\.csv', 'i'), label: 'legacy 311 CSV reference' },
    { re: new RegExp('12_ai_' + 'review_v1\\.csv', 'i'), label: 'legacy table 12 CSV reference' },
    { re: new RegExp('5 legacy ' + 'prompts', 'i'), label: 'legacy prompts reference' }
  ];
  const forbiddenCopy = [
    { re: new RegExp('no human ' + 'reviewed', 'i'), label: 'banned wording (human review)' },
    { re: new RegExp('un' + 'checked', 'i'), label: 'banned wording (un-checked)' },
    { re: new RegExp('\\bdiscov' + 'er(?:y|ed|ies)\\b', 'i'), label: 'banned wording (claim)' },
    { re: new RegExp('\\bcerti' + 'fied\\b', 'i'), label: 'banned wording (cert)' },
    { re: new RegExp('37 un' + 'explained', 'i'), label: 'banned wording (37 count)' },
    { re: new RegExp('2\\.8 ' + 'billion', 'i'), label: 'stale 2.8B source count' },
    { re: new RegExp('400 ' + 'TB', 'i'), label: 'stale 400TB figure' },
    { re: new RegExp('30 ' + 'VMs', 'i'), label: 'stale 30VM figure' },
    { re: new RegExp('\\bOliv' + 'ia\\b', 'i'), label: 'voice persona name' }
  ];
  const internalSKey = { re: new RegExp('(?<![A-Za-z0-9])S\\d{3}(?!\\d)'), label: 'internal S-key token' };
  const sourceIdRule = { re: /(?<![\d.])[1-9]\d{17,18}(?!\d)/, label: 'possible 19-digit Gaia source_id (pass --allow-source-ids after release approval)' };

  const leaks = [];
  function scan(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { scan(p); continue; }
      if (!/\.(html|css|js|json|webmanifest|md|txt)$/i.test(e.name)) continue;
      const rel = p.slice(DIST.length + 1).replace(/\\/g, '/');
      const txt = readFileSync(p, 'utf8');
      for (const f of forbiddenAlways) {
        if (f.re.test(txt)) leaks.push(`${f.label} in ${rel}`);
      }
      const isThirdPartyLic = rel === 'THIRD_PARTY_LICENSES.md' || rel.startsWith('assets/');
      if (!isThirdPartyLic) {
        for (const f of forbiddenCopy) {
          if (f.re.test(txt)) leaks.push(`${f.label} in ${rel}`);
        }
      }
      if (rel.startsWith('data/') && internalSKey.re.test(txt)) {
        leaks.push(`${internalSKey.label} in ${rel}`);
      }
      const isPublicPk1895 = rel.startsWith('data/') && PK1895_PUBLIC_DATA.has(e.name);
      if (!ALLOW_IDS && !isPublicPk1895 && sourceIdRule.re.test(txt)) {
        leaks.push(`${sourceIdRule.label} in ${rel}`);
      }
    }
  }
  scan(DIST);
  if (leaks.length) {
    console.error('LEAK SCAN FAILED:\n - ' + leaks.join('\n - '));
    process.exit(1);
  }

  const mb = (dirSize(DIST) / (1024 * 1024)).toFixed(2);
  console.log(`Built standalone dist/ (${mb} MB) with 0 hygiene issues -> ${DIST}`);

  // 7. Salt delivery & VRAM budget audit (gzip estimates, uncompressed-asset check, WebP/GLB hygiene)
  const kb = (n) => (n / 1024).toFixed(1) + ' KB';
  const jsBuf = readFileSync(join(DIST, 'app.js'));
  const cssBuf = readFileSync(join(DIST, 'style.css'));
  let dataRaw = 0, dataGz = 0;
  const auditWarns = [];
  function walkAudit(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { walkAudit(p); continue; }
      const rel = p.slice(DIST.length + 1).replace(/\\/g, '/');
      const sz = statSync(p).size;
      if (/\.(json|csv|bin)$/i.test(e.name)) {
        dataRaw += sz;
        dataGz += gzipSync(readFileSync(p), { level: 6 }).length;
      }
      if (/\.(wav|bmp|tiff?)$/i.test(e.name) && sz > 16384) auditWarns.push(`uncompressed media: ${rel} (${kb(sz)})`);
      if (/\.png$/i.test(e.name) && sz > 65536 && !rel.includes('og-preview')) auditWarns.push(`large PNG (prefer WebP): ${rel} (${kb(sz)})`);
      if (/\.glb$/i.test(e.name) && sz > 524288) {
        const head = readFileSync(p).subarray(0, 65536).toString('latin1');
        if (!head.includes('KHR_draco_mesh_compression') && !head.includes('EXT_meshopt_compression')) {
          auditWarns.push(`large uncompressed GLB: ${rel} (${kb(sz)})`);
        }
      }
    }
  }
  walkAudit(DIST);
  const vram = (w, h) => (w * h * 4 * 1.333) / (1024 * 1024); // RGBA8 + mipmaps (MiB)
  const solarVramDesktop = 2 * vram(4096, 2048) + 3 * vram(2048, 1024) + 2 * vram(1024, 512)
    + vram(4096, 2048) + 4 * vram(2048, 1024) + vram(1024, 512)
    + 9 * vram(2048, 1024) + 13 * vram(1024, 512);
  console.log(`[salt-audit] app.js ${kb(jsBuf.length)} (gzip ${kb(gzipSync(jsBuf, { level: 6 }).length)}) | style.css ${kb(cssBuf.length)} (gzip ${kb(gzipSync(cssBuf, { level: 6 }).length)})`);
  console.log(`[salt-audit] data/*.json|csv|bin ${ (dataRaw/1048576).toFixed(2) } MB (gzip ${ (dataGz/1048576).toFixed(2) } MB)`);
  console.log(`[salt-audit] est. Solar VRAM (desktop): ~${solarVramDesktop.toFixed(0)} MiB (ImageBank cap 540 MiB incl. skybox)`);
  if (auditWarns.length) console.log('[salt-audit] WARN:\n - ' + auditWarns.join('\n - '));
  else console.log('[salt-audit] 0 uncompressed-asset warnings');
}

main();
