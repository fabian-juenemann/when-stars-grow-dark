#!/usr/bin/env node
// Update the Zenodo DOI and release build tag across all public metadata and text files
// without touching legacy audio filenames (*_pk1895.mp3) or module imports (pk1895-data.js).
//
// Usage:
//   node scripts/set-release.mjs --doi 10.5281/zenodo.XXXXXXX --tag v1.0.0-stage1-pk1896
//   node scripts/set-release.mjs   (re-applies current values from release.json)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const relPath = path.join(APP_DIR, 'release.json');
const state = JSON.parse(fs.readFileSync(relPath, 'utf8'));

const args = process.argv.slice(2);
const readFlag = flag => {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1].trim() : null;
};
const oldDoi = state.zenodoDoi;
const oldTag = state.buildTag;
const newDoi = readFlag('--doi') || oldDoi;
const newTag = readFlag('--tag') || oldTag;
const newUrl = newDoi && newDoi !== 'pending_zenodo_upload' ? `https://doi.org/${newDoi}` : '';

const targets = [
  'src/config.js',
  'src/hud.js',
  'src/infographics.js',
  'data/manifest.json',
  'data/methods.json',
  'index.html',
  'README.md',
  'scripts/build-dist.mjs'
];

let changedFiles = 0;
for (const rel of targets) {
  const p = path.join(APP_DIR, rel);
  if (!fs.existsSync(p)) continue;
  let txt = fs.readFileSync(p, 'utf8');
  const before = txt;
  if (oldDoi !== newDoi) {
    txt = txt.split(oldDoi).join(newDoi);
  }
  if (oldTag !== newTag) {
    txt = txt.split(oldTag).join(newTag);
  }
  // Keep SITE.doi populated in src/config.js once a real DOI is assigned
  if (rel === 'src/config.js') {
    const doiLit = newDoi === 'pending_zenodo_upload' ? 'null' : JSON.stringify(newDoi);
    txt = txt.replace(/^(\s*doi:\s*)(null|'[^']*'|"[^"]*"),$/m, `$1${doiLit},`);
  }
  if (txt !== before) {
    fs.writeFileSync(p, txt);
    changedFiles++;
    console.log(`Updated ${rel}`);
  }
}

// Also update top-level package tag in data/manifest.json & release.json
state.buildTag = newTag;
state.zenodoDoi = newDoi;
state.zenodoUrl = newUrl;
fs.writeFileSync(relPath, JSON.stringify(state, null, 2) + '\n');
console.log(`Release metadata synced: tag=${newTag}, doi=${newDoi} (${changedFiles} files updated).`);
console.log('Next: run "npm run build" (or "node scripts/build-dist.mjs --allow-source-ids").');
