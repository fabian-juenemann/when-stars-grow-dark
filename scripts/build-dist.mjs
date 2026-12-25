#!/usr/bin/env node
// Standalone static exporter for public hosting (GitHub Pages / Cloudflare Pages / Netlify).
// Bundles JS with esbuild (NO keepNames+minify:true!), copies only required space textures,
// Gaia 3D model, data files, audio manifest, and writes THIRD_PARTY_LICENSES.md.
// Runs a public-hygiene leak scan (0 local paths, 0 internal filenames, 0 salt-archiv refs).
//
// Usage: node scripts/build-dist.mjs [--allow-source-ids] [--check | --serve | --export | --verify-release | --refresh-app] [--voice-dir=PATH]

import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { fieldNoteFile, indexFieldNotes } from '../src/field-notes.js';
import { curvePackets, packetFile } from '../src/curve-packets.js';
import { existsSync as onDisk, realpathSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siteFiles } from './site-files.mjs';
import { requirePinnedEngine } from './release-check.mjs';
import { readStoryTake } from './story-takes.mjs';
import { checkLicences, checkReaderCredits, readingFiles, readerNotes } from './reading-files.mjs';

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
const ENGINE_VERSION = '2.3.0';
// Earlier checkouts carry the same version. The scenes call these on their first frame.
const ENGINE_FEATURES = {
  'engine/galaxy-warped.js': ['export const GALAXY_RENDERER_REVISION = 1;', 'function cut()', 'get refining()'],
  'engine/globe.js': ['cloudAlbedo=0', 'set cloudGapAmount('],
  // Without it the four neighbour galaxies would show invented points under the name of Gaia.
  'engine/galaxy-volume.js': ['function validCatalogue('],
  // An older image bank lacks the option and the module behind it.
  'engine/image-bank.js': ['blocks=null'],
  'engine/block-textures.js': ['export class BlockEncoder'],
  'engine/point-triangles.js': ['export function attachPointTriangles(', 'get waiting()'],
  'engine/star-field.js': ['export class StarField'],
  'engine/steady-marks.js': ['export const settling=', 'export function steadyPoints(', 'export function evenPoints(', 'export function steadyLine('],
  'engine/foil.js': ['export const FOIL_GLSL =', 'export function* foilMapSteps(', 'export function releaseFoilMap('],
  'engine/smooth-edges.js': ['export class SmoothEdges'],
  'engine/surface-approach.js': ['export function createSurfaceApproach(', 'export function fadeNearCamera('],
  'engine/recede.js': ['export class Recede'],
  'engine/still-image.js': ['export class StillImage'],
  'engine/tone.js': ['export class ToneCurve'],
  'engine/stellar-pose.js': ['export function faceEye(', 'export function coverStar(', 'export function starEye(', 'export function starOutline(', 'export function starPixels(']
};

const SPACE_FILES = [
  'galaxy-2k.webp',
  'earth-day.webp',
  'earth-day-2k.webp',
  'earth-day-256.webp',
  'earth-surface.webp',
  'earth-surface-2k.webp',
  'earth-clouds-20260320.webp',
  'earth-clouds-20260320-2k.webp',
  'earth-clouds-20260320-256.webp',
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
// Files that stay in the repository and are neither shipped nor credited, because the application does not use them.
const UNUSED_ASSETS = new Set(['gaia.glb', 'GAIA_MODEL_LICENSE.txt']);
// Legacy pre-pk1895 files (contain internal keys) and non-browser exports excluded from dist/data/
const EXCLUDED_DATA_FILES = new Set([
  'cases.json',
  'catalog.bin', // 46,010 of its 46,337 points were generated. study-stars.bin has the measured places.
  'catalog-meta.json',
  'shortlist311.json',
  'lightcurves.json',
  'walkable_flags_1914.csv',
  'NARRATION_SCRIPT.md',
  // Both belong to stars of the first catalogue. The stars of release 2.1 have reports of their own.
  'ztf_showcase_lc.json',
  'judge-for-yourself.json'
]);
// Public pk1895 data files intentionally keyed by 64-bit Gaia DR4 source_id strings
const PK1895_PUBLIC_DATA = new Set([
  'walkable_1914_public.json',
  'showcase_50_meta.json',
  'showcase_lightcurves.json',
  'manifest.json'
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
      !Object.entries(ENGINE_FEATURES).every(([file, features]) => {
        const path = join(SALTKIT_DIR, file), source = existsSync(path) ? readFileSync(path, 'utf8') : '';
        return features.every(feature => source.includes(feature));
      }) ||
      !existsSync(join(SALTKIT_DIR, 'engine/galactic-structure.js'))) {
    throw new Error('Expected the matching Salt 2.3.0 renderer and lockfile.');
  }
  const pinned = requirePinnedEngine(APP_DIR, SALTKIT_DIR, { preview: CHECK_ONLY && !VERIFY });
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
        // An engine file gets the same answer from every import. With two answers the one that comes first counts,
        // and that changes from run to run, also between Windows and Linux.
        b.onResolve({ filter: /^\/saltkit\// }, a => ({ path: resolve(SALTKIT_DIR, a.path.slice(9)), sideEffects: false }));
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
  const styles = ['style.css', 'controls.css', 'stars.css', 'star-view.css', 'star-list.css', 'field-notes.css', 'reading.css', 'planck-window.css', 'lens-observation.css', 'study.css', 'faintest.css', 'chart-controls.css', 'galaxy-observation.css', 'prologue.css', 'centre-view.css', 'proof.css', 'judge.css', 'free-flight.css', 'stories.css', 'panels.css'];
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
  html = html.replace('</head>', '  <meta name="cosmos-build" content="When Stars Grow Dark 2.1.1, Salt 2.3.0">\n</head>');
  html = html.replace('<body ', '<body data-standalone="1" ');
  writeFileSync(join(DIST, 'index.html'), html);
  for (const key of ['landmarks', 'images', 'ideas']) {
    const rows = JSON.parse(readFileSync(join(APP_DIR, fieldNoteFile(key)), 'utf8'));
    indexFieldNotes(key, rows);
    writeFileSync(join(DIST, 'research-' + key + '.json'), JSON.stringify(rows));
  }
  exportAssets();
  auditDist();
  return pinned;
}

function exportAssets() {
  writeFileSync(join(DIST, '.nojekyll'), '');

  // 3. Copy assets (excluding legacy T-keyed fig PNGs), filtered data, and filtered audio (never deleting source files)
  mkdirSync(join(DIST, 'assets'), { recursive: true });
  for (const e of readdirSync(join(APP_DIR, 'assets'), { withFileTypes: true })) {
    if (e.name === 'fig') continue;
    if (UNUSED_ASSETS.has(e.name)) continue;
    copyChecked(join(APP_DIR, 'assets', e.name), join(DIST, 'assets', e.name));
  }
  mkdirSync(join(DIST, 'data'), { recursive: true });
  const spoken = new Set(JSON.parse(readFileSync(join(APP_DIR, 'data', 'walkable_1914_public.json'), 'utf8')).stars.filter(s => !s.plain_en).map(s => String(s.source_id)));
  const oldStory = name => /^case_/i.test(name) && !spoken.has(name.replace(/^case_|\.mp3$/gi, ''));
  for (const e of readdirSync(join(APP_DIR, 'data'), { withFileTypes: true })) {
    if (EXCLUDED_DATA_FILES.has(e.name)) continue;
    if (e.name === 'narration.json') {
      // Keep only stories of stars without a report. The recordings of the first catalogue say things that the reports corrected.
      const nar = JSON.parse(readFileSync(join(APP_DIR, 'data', 'narration.json'), 'utf8'));
      const cleanCases = {};
      for (const [k, v] of Object.entries(nar.caseCues || {})) {
        if (spoken.has(k)) cleanCases[k] = v;
      }
      const cleanNar = { ...nar, caseCues: cleanCases };
      writeFileSync(join(DIST, 'data', 'narration.json'), JSON.stringify(cleanNar, null, 2));
      continue;
    }
    if (e.name === 'lightcurves_1914.json') {
      // One visit to a star asks for one packet. The whole table stays in the source.
      mkdirSync(join(DIST, 'data', 'curves'), { recursive: true });
      const { stars } = JSON.parse(readFileSync(join(APP_DIR, 'data', e.name), 'utf8'));
      curvePackets(stars).forEach((packet, n) => writeFileSync(join(DIST, 'data', packetFile(n)), JSON.stringify(packet)));
      continue;
    }
    copyChecked(join(APP_DIR, 'data', e.name), join(DIST, 'data', e.name));
  }
  const SUPERSEDED_FILM_MP3 = new Set([
    'c02_04.mp3', 'c03_02.mp3', 'c03_04.mp3',
    'c05_01.mp3', 'c05_02.mp3', 'c05_03.mp3',
    'c06_01.mp3', 'c06_02.mp3', 'c06_03.mp3', 'c06_04.mp3',
    'c07_01.mp3',
    'f12_8.mp3'
  ]);
  mkdirSync(join(DIST, 'audio'), { recursive: true });
  for (const e of readdirSync(join(APP_DIR, 'audio'), { withFileTypes: true })) {
    if (!e.isFile() || takes.has(e.name) || e.name === 'README.md' ||
        e.name === 'score-mystery.mp3' || e.name === 'score-cosmos-pulse.mp3' ||
        SUPERSEDED_FILM_MP3.has(e.name) || oldStory(e.name)) continue;
    if (e.name === 'manifest.json') {
      // Emit sanitized audio/manifest.json (no persona name, no legacy T-keyed case MP3s) so audio.js never 404s
      const am = JSON.parse(readFileSync(join(APP_DIR, 'audio', 'manifest.json'), 'utf8'));
      const cleanAm = { ...am, voice: 'UK Documentary' };
      cleanAm.stems = ['score-wonder.mp3', 'score-precision.mp3', 'score-stellar-awe.mp3'];
      if (Array.isArray(cleanAm.files)) {
        cleanAm.files = cleanAm.files.filter(f => !oldStory(String(f)));
      }
      if (cleanAm.durations && typeof cleanAm.durations === 'object') {
        cleanAm.durations = Object.fromEntries(
          Object.entries(cleanAm.durations).filter(([k]) => !oldStory(k))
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

  // 5. Copy Salt Engine NOTICE.txt, the app's LICENSE and NOTICE and the list of third-party licences
  copyChecked(join(SALTKIT_DIR, 'NOTICE.txt'), join(DIST, 'SALT_NOTICE.txt'));
  if (existsSync(join(APP_DIR, 'LICENSE'))) copyChecked(join(APP_DIR, 'LICENSE'), join(DIST, 'LICENSE'));
  if (existsSync(join(APP_DIR, 'NOTICE'))) copyChecked(join(APP_DIR, 'NOTICE'), join(DIST, 'NOTICE'));
  const shippedMp3Count = readdirSync(join(DIST, 'audio')).filter(f => f.endsWith('.mp3')).length;
  const spaceCredits = existsSync(join(spaceSrc, 'CREDITS.txt'))
    ? readFileSync(join(spaceSrc, 'CREDITS.txt'), 'utf8')
    : '';
  for (const file of readingFiles) {
    const notes = readerNotes(readFileSync(join(APP_DIR, file), 'utf8'));
    writeFileSync(join(DIST, file), notes);
  }
  checkReaderCredits(
    name => readFileSync(join(APP_DIR, name), 'utf8'),
    name => readFileSync(join(DIST, name), 'utf8')
  );
  // The site ships the list of the repository itself.
  const licDoc = readFileSync(join(APP_DIR, 'THIRD_PARTY_LICENSES.md'), 'utf8').replace(/\r/g, '');
  checkLicences(licDoc, [spaceCredits, `- ${shippedMp3Count} MP3 files (`]);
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
      // The published reports of the study are quoted as they are. They name projects of others by their own names, and what was not checked.
      const quoted = rel === 'data/walkable_1914_public.json' ? ['banned wording (un-checked)', 'banned wording (claim)'] : [];
      if (!isThirdPartyLic) {
        for (const f of forbiddenCopy) {
          if (!quoted.includes(f.label) && f.re.test(txt)) leaks.push(`${f.label} in ${rel}`);
        }
      }
      if (rel.startsWith('data/') && internalSKey.re.test(txt)) {
        leaks.push(`${internalSKey.label} in ${rel}`);
      }
      const isPublicPk1895 = rel.startsWith('data/') && (PK1895_PUBLIC_DATA.has(e.name) || rel.startsWith('data/curves/'));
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
      if (/\.(json|csv|bin|head|\d+)$/i.test(e.name)) {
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
let pinned = false;
try {
  process.env.GOMAXPROCS = '1';
  pinned = await main();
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
  // The archive is made to be passed on, so it needs the engine that the lockfile names.
  serveLocal(output, DIST, port ? Number(port.slice(7)) : undefined, { portable: pinned });
}
