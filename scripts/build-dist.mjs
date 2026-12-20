#!/usr/bin/env node
// Standalone static exporter for public hosting (GitHub Pages / Cloudflare Pages / Netlify).
// Bundles JS with esbuild (NO keepNames+minify:true!), copies only required space textures,
// Gaia 3D model, data files, audio manifest, and writes THIRD_PARTY_LICENSES.md.
// Runs a public-hygiene leak scan (0 local paths, 0 internal filenames, 0 salt-archiv refs).
//
// Usage: node scripts/build-dist.mjs [--allow-source-ids] [--check | --serve | --export | --verify-release | --refresh-app] [--voice-dir=PATH]

import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { GALAXY_FIELDS } from '../src/galaxy-observation.js';
import { LENS_FIELDS } from '../src/lens-observation.js';
import { TELESCOPE_FIELDS, imageChanges } from '../src/telescope-fields.js';
import { fieldNoteFile, indexFieldNotes } from '../src/field-notes.js';
import { existsSync as onDisk, realpathSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siteFiles } from './site-files.mjs';
import { readStoryTake } from './story-takes.mjs';
import { checkReaderCredits, readingFiles, readerNotes } from './reading-files.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, '..');
const WORKSPACE = resolve(APP_DIR, '..', '..');
const LOCAL_NM = join(APP_DIR, 'node_modules');
const NODE_MODULES = onDisk(join(LOCAL_NM, 'esbuild/lib/main.js')) ? LOCAL_NM : join(WORKSPACE, 'node_modules');
// Resolve the same sibling checkout as the lockfile.
const SALTKIT_DIR = resolve(APP_DIR, '../salt-engine');
const MEDIA_ROOT = onDisk(join(APP_DIR, 'vendor-media')) ? join(APP_DIR, 'vendor-media') : join(WORKSPACE, 'salt-media');
const VERIFY = process.argv.includes('--verify-release');
const EXPORT = process.argv.includes('--export');
const DIST = join(APP_DIR, EXPORT && onDisk(join(APP_DIR, 'dist')) ? 'site-build' : 'dist');
const ALLOW_IDS = process.argv.includes('--allow-source-ids');
const REFRESH_APP = process.argv.includes('--refresh-app');
const SERVE = process.argv.includes('--serve');
const CHECK_ONLY = process.argv.includes('--check') || SERVE || VERIFY;
if (EXPORT && (CHECK_ONLY || REFRESH_APP)) throw Error('Use --export on its own');
if (VERIFY && SERVE) throw Error('Verify a release separately from serving it');
if (SERVE && process.argv.includes('--check')) throw Error('Use --serve on its own');
if (CHECK_ONLY && REFRESH_APP) throw new Error('A read-only check always builds from the source files.');
const output = siteFiles(DIST, CHECK_ONLY);
const { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } = output;
const ENGINE_VERSION = '2.2.0';
const ENGINE_FEATURE = 'export const GALAXY_RENDERER_REVISION = 1;';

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

// The replaced takes have to match the timed script. An older recording
// can have exactly the same file length as the new one.
const voiceRoot = resolve(process.argv.find(arg => arg.startsWith('--voice-dir='))?.slice(12)
  || join(APP_DIR, 'audio', 'takes', 'guided'));
const recorded = {
  's01_01_story.mp3': '49ca0ffede8bbfbf1b246dc8414fe80f861b761f1be646f3fbd47990353054f7',
  's02_01_story.mp3': '6c9466a572424e801303f2b8b3a64fcadc2deeb9a859af69bb78d918284a4bdf',
  's02_05_story.mp3': 'f4908982b0e79214f81ee833ccf6cbcd2131090748116826a577d7f4438a667b',
  's03_01_story.mp3': '55290636516b71da483e840f498da4eec3a7885a8d7466de374778d5000229dd',
  's03_02_story.mp3': 'e85cc8766a9dcf8643f54ca5ee083313b5697fd585c9854a97366f7cab7857b3',
  's06_01_story.mp3': 'fe29c7d57e6e16fb34520476fb50962dda7078c944f204d98781d090e9324069',
  's06_02_story.mp3': '8be1255976c04999f3cb9232206017acae4a665ad7c041e5b51068a6123cb17b',
  's06_03_story.mp3': '8f0093ff359afd52270d2a1549715cc82e2f9e745284d63549d2b53ba674bebd'
};
const takes = new Map();
function readVoiceTakes() {
  for (const [file, hash] of Object.entries(recorded)) {
    const bytes = readStoryTake(voiceRoot, file);
    if (!bytes || createHash('sha256').update(bytes).digest('hex') !== hash) {
      throw new Error('Missing or outdated Story take ' + file + '. Supply the approved recordings with --voice-dir=PATH.');
    }
    takes.set(file, bytes);
  }
}

function copyChecked(src, dst) {
  // Both active Planck maps and the SMICA field have independent credits.
  if (src === join(APP_DIR, 'assets', 'cosmos', 'planck-cmb.webp')) return;
  if (!existsSync(src)) {
    console.warn('WARN missing optional asset:', src);
    return;
  }
  mkdirSync(dirname(dst), { recursive: true });
  if (existsSync(dst) && statSync(src).isFile() && readFileSync(src).equals(readFileSync(dst))) return;
  if (statSync(src).isDirectory()) {
    for (const file of readdirSync(src)) copyChecked(join(src,file),join(dst,file));
    return;
  }
  output.copyFile(src, dst);
}

function dirSize(dir) {
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    total += e.isDirectory() ? dirSize(p) : statSync(p).size;
  }
  return total;
}

async function main() {
  readVoiceTakes();
  // A sibling checkout can change independently of the documentary and its lockfile.
  const kit = JSON.parse(readFileSync(join(SALTKIT_DIR, 'package.json'), 'utf8'));
  if (kit.name !== 'saltkit-webgl' || kit.version !== ENGINE_VERSION) {
    throw new Error('Expected saltkit-webgl ' + ENGINE_VERSION + ', found ' + kit.name + ' ' + kit.version + '. Check the engine checkout before building.');
  }
  const lock = JSON.parse(readFileSync(join(APP_DIR, 'package-lock.json'), 'utf8')).packages;
  if (lock['../salt-engine']?.version !== ENGINE_VERSION ||
      !lock['node_modules/saltkit-webgl']?.link ||
      lock['node_modules/saltkit-webgl'].resolved !== '../salt-engine' ||
      !readFileSync(join(SALTKIT_DIR, 'engine/galaxy-warped.js'), 'utf8').includes(ENGINE_FEATURE) ||
      !existsSync(join(SALTKIT_DIR, 'engine/galactic-structure.js'))) {
    throw new Error('Expected the matching Salt 2.2.0 renderer and lockfile.');
  }
  for (const dep of ['three','esbuild']) {
    const found = JSON.parse(readFileSync(join(NODE_MODULES, dep, 'package.json'), 'utf8')).version;
    if (found !== lock['node_modules/' + dep].version) throw Error('Wrong dependency version for ' + dep);
  }
  if (existsSync(DIST) && realpathSync(DIST) !== DIST) throw Error('Refusing a redirected output directory.');
  if (REFRESH_APP) {
    for (const file of ['app.js', 'index.html', 'style.css', 'audio/manifest.json', 'data/narration.json', 'SALT_NOTICE.txt']) {
      if (!existsSync(join(DIST, file))) throw new Error('App refresh requires an existing build. Missing ' + file);
    }
  } else {
    if (existsSync(DIST)) throw Error('Output already exists. Use a fresh export directory or an in-memory preview.');
    mkdirSync(DIST, { recursive: true });
  }

  // Bundle in memory for both the read-only audit and the standalone build.
  const { build } = await import(pathToFileURL(join(NODE_MODULES, 'esbuild/lib/main.js')).href);
  const common = {
    write: false, bundle: true, format: 'esm', target: ['es2022'],
    minify: true, keepNames: false, sourcemap: false,
    logOverride: { 'ignored-bare-import': 'error' },
    plugins: [{
      name: 'salt-alias',
      setup(b) {
        b.onResolve({ filter: /^\/saltkit\// }, a => ({ path: resolve(SALTKIT_DIR, a.path.slice(9)) }));
        b.onResolve({ filter: /^\/three\// }, a => ({ path: resolve(NODE_MODULES, 'three', a.path.slice(7)) }));
        b.onResolve({ filter: /^three\/addons\// }, a => ({ path: resolve(NODE_MODULES, 'three/examples/jsm', a.path.slice(13)) }));
        b.onResolve({ filter: /^three$/ }, () => ({ path: resolve(NODE_MODULES, 'three/build/three.module.js') }));
        b.onResolve({ filter: /.*/ }, a => {
          if (a.kind === 'entry-point') return { path: a.path };
          if (a.path.startsWith('.') && a.path.endsWith('.js')) {
            const path = resolve(a.resolveDir, a.path);
            return path.startsWith(SALTKIT_DIR + sep) ? { path, sideEffects: false } : { path };
          }
        });
      }
    }]
  };
  async function bundle(entry, output, define = {}) {
    const result = await build({ ...common, entryPoints: [join(APP_DIR, 'src', entry)], define });
    if (result.outputFiles.length !== 1) throw new Error('Unexpected extra output for ' + entry);
    const data = result.outputFiles[0].contents;
    writeFileSync(join(DIST, output), data);
    return createHash('sha256').update(data).digest('hex').slice(0, 12);
  }
  const revision = await bundle('atlas-worker.js', 'atlas-worker.js');
  const galaxyRevision = await bundle('galaxy-worker.js', 'galaxy-worker.js');
  await bundle('main.js', 'app.js', {
    __FIELD_IDEAS_FILE__: JSON.stringify('research-ideas.json'),
    __ATLAS_WORKER_FILE__: JSON.stringify('./atlas-worker.js?v=' + revision),
    __GALAXY_WORKER_FILE__: JSON.stringify('./galaxy-worker.js?v=' + galaxyRevision)
  });

  // 2. Copy static HTML (rewritten to load hashed ./app.js & ./style.css & ./media/ directly with zero importmap or stale cache)
  const styles = ['style.css', 'controls.css', 'stars.css', 'star-view.css', 'star-map.css', 'map-labels.css', 'field-notes.css', 'reading.css', 'planck-window.css', 'lens-observation.css', 'study.css', 'faintest.css', 'chart-controls.css', 'galaxy-observation.css', 'prologue.css'];
  writeFileSync(join(DIST, 'style.css'), styles.map(file=>readFileSync(join(APP_DIR,file),'utf8')).join('\n'));
  writeFileSync(join(DIST, 'app.webmanifest'), readFileSync(join(APP_DIR, 'app.webmanifest')));
  if (REFRESH_APP) writeFileSync(join(DIST, 'assets/app-icon.png'), readFileSync(join(APP_DIR, 'assets/app-icon.png')));
  const jsHash = createHash('sha256').update(readFileSync(join(DIST, 'app.js'))).digest('hex').slice(0, 8);
  const cssHash = createHash('sha256').update(readFileSync(join(DIST, 'style.css'))).digest('hex').slice(0, 8);
  let html = readFileSync(join(APP_DIR, 'index.html'), 'utf8');
  for (const file of styles.slice(1)) html = html.replace('  <link rel="stylesheet" href="./' + file + '">', '');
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
  html = html.replace('</head>', '  <meta name="cosmos-build" content="When Stars Grow Dark 1.1.1, Salt 2.2.0">\n</head>');
  html = html.replace('<body ', '<body data-standalone="1" ');
  writeFileSync(join(DIST, 'index.html'), html);
  for (const key of ['landmarks', 'images', 'ideas']) {
    const rows = JSON.parse(readFileSync(join(APP_DIR, fieldNoteFile(key)), 'utf8'));
    indexFieldNotes(key, rows);
    writeFileSync(join(DIST, 'research-' + key + '.json'), JSON.stringify(rows));
  }
  exportAssets();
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
    if (!e.isFile() || takes.has(e.name) || e.name === 'README.md' ||
        e.name === 'score-mystery.mp3' || e.name === 'score-cosmos-pulse.mp3' ||
        SUPERSEDED_FILM_MP3.has(e.name) || /^case_T\d{5}\.mp3$/i.test(e.name)) continue;
    if (e.name === 'manifest.json') {
      // Emit sanitized audio/manifest.json (no persona name, no legacy T-keyed case MP3s) so audio.js never 404s
      const am = JSON.parse(readFileSync(join(APP_DIR, 'audio', 'manifest.json'), 'utf8'));
      const cleanAm = { ...am, voice: 'UK Documentary' };
      cleanAm.stems = ['score-wonder.mp3', 'score-precision.mp3', 'score-stellar-awe.mp3'];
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

  for (const [name, data] of takes) writeFileSync(join(DIST, 'audio', name), data);

  // 4. Copy required space textures + granite asteroid PBR maps
  const spaceSrc = existsSync(join(MEDIA_ROOT, 'scenes/cosmos/space'))
    ? join(MEDIA_ROOT, 'scenes/cosmos/space')
    : join(MEDIA_ROOT, 'space');
  const matSrc = join(MEDIA_ROOT, 'materials');
  for (const f of SPACE_FILES) {
    // The historical low-resolution Jupiter file has no reproducible credit.
    // Keep the stable media URL but ship only our documented OPAL derivative.
    const src = f === 'jupiter.webp' ? 'jupiter-opal-2k.webp' : f;
    if (f === 'jupiter.webp' && createHash('sha256').update(readFileSync(join(spaceSrc, src))).digest('hex')
        !== 'b37e0e0bd47f0899cf01d93cdea089dc635eea672932b33c2a54af50ffb2a710') {
      throw Error('Check the credited Jupiter map with node scripts/pack-jupiter.mjs --check');
    }
    copyChecked(join(spaceSrc, src), join(DIST, 'media/space', f));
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
  for (const file of readingFiles) {
    const notes = readerNotes(readFileSync(join(APP_DIR, file), 'utf8'));
    writeFileSync(join(DIST, file), notes);
  }
  checkReaderCredits(
    name => readFileSync(join(APP_DIR, name), 'utf8'),
    name => readFileSync(join(DIST, name), 'utf8')
  );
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
    '- The radial map compresses distance using the Planck 2018 cosmology. Its 97,319 survey rows represent 95,496 different packed positions. Overlap and peculiar velocities prevent these counts from identifying the number of individual galaxies. Symbols, brightness and colours are models.',
    '- 2MASS Redshift Survey ([Huchra et al. 2012](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/twomassrsc.html), via NASA HEASARC), 43,448 rows. Isophotal shapes in 2mrs-shapes.bin use the 2MASS Extended Source Catalog from [IPAC IRSA](https://irsa.ipac.caltech.edu/Missions/2mass.html).',
    '- [Cosmicflows-4](https://arxiv.org/abs/2209.11238), Tully et al. (2023), 871 measurements. [6dF Galaxy Survey](https://heasarc.gsfc.nasa.gov/w3browse/all/sixdfgs.html), Jones et al. (2004, MNRAS 355, 747 and 2009, MNRAS 399, 683), 24,000 entries. [SDSS DR18](https://www.sdss.org/dr18/data_access/), Almeida et al. (2023), 29,000 spectroscopic galaxy and quasar records.',
    '- [MCXC](https://heasarc.gsfc.nasa.gov/W3Browse/rosat/mcxc.html), Piffaretti et al. (2011), 1,743 X-ray cluster positions. Four Virgo profiles from the [ATLAS3D project](https://groups.physics.ox.ac.uk/atlas3d/tables.html), with a model of the [M87 jet](https://arxiv.org/abs/1308.4633).',
    '- [Quipu and Sloan tracers](./GIANTS.md) include adapted Quipu positions (Böhringer et al. 2025, CC BY 4.0), 2MASS measurements and a separate DESI DR1 selection.',
    '- [DESI DR1](https://data.desi.lbl.gov/doc/releases/dr1/), 300,017 Bright Galaxy Survey redshifts. Reprojected, quantised and reordered, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Selection, changes and full acknowledgements](./DESI.md).',
    '',
    "- External catalogues & tools: ESA SPICE (gaia_flp, DE440s), MPCORB (200-asteroid JPL Horizons control), AAVSO VSX, SIMBAD (Harvard CfA mirror), ATLAS forced photometry, Kepler (Villanova), TESS, ZTF Chen et al. (2020, CC BY 4.0).",
    "- European country borders (`data/esa-borders.json`): simplified from Natural Earth 50m Admin 0 Countries (`ne_50m_admin_0_countries`, public domain, https://www.naturalearthdata.com/).",
    "",
    "## All-Sky Milky Way Cubemap & Observable-Universe Horizon",
    '- All-sky Milky Way backdrop (`assets/sky/{px,nx,py,ny,pz,nz}.webp`, 2048x2048x6 cubemap): derived from NASA Goddard Scientific Visualization Studio #4851, Deep Star Maps 2020 (`starmap_2020_8k_gal.exr`, Ernie Wright, USRA, https://svs.gsfc.nasa.gov/4851). Visualization released into the public domain by NASA/GSFC; underlying star catalogues include ESA Hipparcos-2, Tycho-2, and Gaia DR2 (ESA/Gaia/DPAC).',
    '- [Planck 2018 all-sky map](https://www.esa.int/media/planck-s-view-of-the-cosmic-microwave-background). Credit ESA/Planck Collaboration. The published Mollweide image was reprojected in Galactic coordinates, filtered at the joining meridian and encoded using 64 source colours. The film uses its own false-colour palette and transparent view. [ESA Standard Licence](https://www.esa.int/terms-and-conditions/terms-and-conditions-for-images-and-videos).',
    '- [Native Planck SMICA temperature field](https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/previews/COM_CMB_IQU-smica_2048_R3.00_full/index.html). ESA, Planck Collaboration. 16,384 samples extracted, reordered and displayed in false colour. [CC BY-NC 3.0 IGO](https://creativecommons.org/licenses/by-nc/3.0/igo/) and [ESA archive terms](https://www.cosmos.esa.int/web/esdc/terms-and-conditions).',
    '',
    '## ESA Gaia 3D Spacecraft Model (`assets/gaia.glb`)',
    'Source: Sara-Managed-Projects/space-radar',
    '',
    gaiaLic.trim(),
    '',
    '## Space & Planetary Textures (`media/space/`, `assets/planets/`)',
    '',
    'High-resolution equirectangular planetary textures (`assets/planets/`): `jupiter-4k.webp` and the 2K fallback `media/space/jupiter.webp` derived from NASA/ESA Hubble Space Telescope OPAL 2019 global cylindrical map (`heic1914b`, credit NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley), CC BY 4.0, https://esahubble.org/images/heic1914b/), polar caps (>78 deg) seamlessly feathered from Solar System Scope / Cassini. `mars-4k.webp`, `saturn-4k.webp`, `venus-4k.webp`, `mercury-4k.webp` (downsampled from 8K MESSENGER), `uranus-2k.webp` (enhanced with subtle Hubble OPAL-faithful northern polar hood & bands), and `neptune-2k.webp` (enhanced with subtle cirrus streaks): derived from Solar System Scope (https://www.solarsystemscope.com/textures/), based on NASA elevation and imagery data, licensed under Creative Commons Attribution 4.0 International (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). Color-graded, resized, and converted to WebP for web delivery.',
    '',
    'Major moon & dwarf-planet textures (`assets/planets/moons/*.webp`, 21 bodies including Ceres & Pluto plus Earth\'s Moon in `media/space/`) and lazy-loaded 3D spacecraft/asteroid models (`assets/spacecraft/*.glb`): derived from public-domain / CC0 NASA, JPL-Caltech, USGS, LPI, and ESA/DLR mission archives (no copyright): Io, Ganymede, and Callisto global mosaics from USGS Astrogeology Science Center (Voyager/Galileo SSI); Europa global color mosaic (Wikimedia Commons `File:Moon Europa color map.jpg`, CC0, derived from NASA/USGS Voyager/Galileo); Mimas, Enceladus, Tethys, Dione, Rhea, and Iapetus Cassini enhanced-color global mosaics (NASA/JPL-Caltech/SSI/LPI, P. Schenk, PIA18434-PIA18439, color-balanced for natural rendering); Titan global ISS surface mosaic (NASA/JPL-Caltech/SSI, veiled beneath stylized golden haze); Triton Voyager 2 global mosaic (NASA/JPL/USGS/LPI, P. Schenk); Pluto and Charon New Horizons global mosaics (NASA/JHUAPL/SwRI/LPI); Phobos Viking global mosaic (NASA/JPL/DLR); 1 Ceres Dawn HAMO global mosaic (NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, PIA20354, converted to natural grayscale); Deimos and Uranus\'s five major moons (Miranda, Ariel, Umbriel, Titania, Oberon) plus the 10 spacecraft/asteroid GLBs (including ESA Rosetta) from NASA 3D Resources (`github.com/nasa/NASA-3D-Resources`, public domain; Rosetta fallback PNG copies stripped while preserving embedded WebP textures and Draco geometry). Comets 67P/Churyumov-Gerasimenko and 1P/Halley and the Alpha Centauri triple-star & exoplanet showcase (context only, referencing published NASA/JWST/ESO/Gaia figures including Beichman & Sanghi 2025 for candidate S1) are rendered procedurally. Unimaged polar winter caps on Pluto, Charon, Triton, and Uranus\'s moons are softly feathered with low-detail fill solely to avoid hard mosaic borders. Textures resized, seam-wrapped, and converted to WebP for web delivery.',
    '',
    '## Cover artwork',
    '',
    'The cover image (`assets/og-preview.jpg`) is an illustration of starlight passing through dust, created with OpenAI image generation. Gaia measured changes in brightness. Those measurements alone cannot identify what caused a star to fade.',
    '',
    '## Telescope images',
    '',
    imageChanges,
    '',
    ...TELESCOPE_FIELDS.map(x => '- [' + x.publicId + '](' + x.source + '). ' + x.credit.replace(/\.$/, '') + '. [' + x.licence + '](' + x.licenceUrl + '). [Image policy](' + x.rightsUrl + '). [Filter information](' + (x.bandSource || x.source) + ').'),
    '',
    '## Nearby galaxies and the microwave sky',
    '',
    ...GALAXY_FIELDS.map(x => '- [' + x.publicId + '](' + x.source + '). ' + x.credit.replace(/\.$/, '') + '. [' + x.licence + '](' + x.licenceUrl + '). [Image policy](' + x.rightsUrl + '). ' + x.changes),
    '- [Planck temperature field](PLANCK-FIELD.md) and [galaxy image calibration](GALAXY-OBSERVATION.md).',
    '- [2MRS shapes](2MRS-SHAPES.md), [DESI survey selection](DESI.md) and [light travel time](LIGHT-TRAVEL.md).',
    '',
    '## Gravitational lenses',
    '',
    ...LENS_FIELDS.map(x => '- [' + x.publicId + '](' + x.source + '). ' + x.credit.replace(/\.$/, '') + '. [' + x.licence + '](' + x.licenceUrl + '). [Image policy](' + x.rightsUrl + '). ' + x.changes + ' [' + x.study + '](' + x.studyUrl + ').'),
    '',
    'Top 20 Cosmic Giants reference images (`assets/giants/`, context only, not part of the Gaia DR4 dip candidate catalogue): `tarantula.webp` (30 Doradus / Tarantula Nebula, `weic2212a`, credit NASA, ESA, CSA, and STScI, CC BY 4.0, https://esawebb.org/images/weic2212a/); `condor.webp` (NGC 6872 Condor Galaxy & IC 4970, `PIA16613`, credit NASA\'s Goddard Space Flight Center / ESO / JPL-Caltech / DSS, public domain). Radially feathered and converted to WebP for web delivery.',
    '',
    spaceCredits.trim(),
    '',
    '## Asteroid PBR Surface (`media/materials/acg_granite001a*`)',
    'ambientCG (CC0 1.0 Universal).',
    '',
    '## Software Libraries',
    '- Salt Engine / `saltkit-webgl` v2.2.0 (Apache-2.0, Copyright 2026 Fabian Juenemann, https://github.com/fabian-juenemann/salt-engine). Full upstream third-party notices for bundled engine modules are shipped in `SALT_NOTICE.txt`.',
    '- Three.js 0.187.0 (MIT License)',
    '- meshoptimizer / MeshoptDecoder (MIT License)',
    '- Google Draco WASM decoder (`assets/draco/`, Apache-2.0 License, bundled with Three.js)',
    '',
    '## Narration, Score & Sound Design (`audio/`)',
    '- [The film music](SCORE.md) uses the three original piano and string recordings from v1.0.6.',
    '- The opening uses an original cue generated with Eleven Music. See [the music terms](https://elevenlabs.io/music-terms) and [the cue notes](SCORE.md).',
    `- ${shippedMp3Count} MP3 files (English documentary narration, ambient score stems, and transition sound effects) generated via ElevenLabs (elevenlabs.io). Attribution: elevenlabs.io. Non-commercial educational presentation; redistribution terms are subject to the creator's ElevenLabs plan and Terms of Service (https://elevenlabs.io/terms-of-use).`,
    ''
  ].join('\n');
  writeFileSync(join(DIST, 'THIRD_PARTY_LICENSES.md'), licDoc);

}

function auditDist() {
  // 6. Public-hygiene leak scan on text files inside dist/
  // Build wording-rule regexes dynamically so this script itself stays free of banned literals.
  const forbiddenAlways = [
    { re: /\b[a-z]:(?:\\+|\/)U[s]ers(?:\\+|\/)|\/(?:U[s]ers|h[o]me)\/[\w.-]+\//i, label: 'local path' },
    { re: /\/salt-archiv\//i, label: 'salt-archiv reference' },
    { re: /related_counts\.json/i, label: 'internal related_counts.json reference' },
    { re: /gaia-dr\d+-v\d+-workspace/i, label: 'local workspace folder name' },
    { re: /gaia-dr\d+-[a-z]+-[a-z]{2}\d{2}\b/i, label: 'private storage identifier' },
    { re: /[a-z]+_s[c]ratch/i, label: 'local scratch folder name' },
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
  console.log(CHECK_ONLY ? `Checked the site in memory (${mb} MiB) with 0 hygiene issues` : `Built standalone dist/ (${mb} MB) with 0 hygiene issues -> ${DIST}`);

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

// Parallel parsing can change esbuild's short names and therefore the
// application URL even with identical inputs. Use one Go scheduler thread
// for the build service only. Browser workers and runtime settings are separate.
const priorParallelism = process.env.GOMAXPROCS;
try {
  process.env.GOMAXPROCS = '1';
  await main();
} finally {
  if (priorParallelism === undefined) delete process.env.GOMAXPROCS;
  else process.env.GOMAXPROCS = priorParallelism;
}
if (VERIFY) {
  const { verifyRelease } = await import('./release-check.mjs');
  verifyRelease(APP_DIR, SALTKIT_DIR, DIST, output);
}
if (SERVE) {
  const { serveLocal } = await import('./serve-local.mjs');
  const port = process.argv.find(arg => arg.startsWith('--port='));
  serveLocal(output, DIST, port ? Number(port.slice(7)) : undefined);
}
