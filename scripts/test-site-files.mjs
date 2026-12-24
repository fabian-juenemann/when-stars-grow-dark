import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Buffer } from 'node:buffer';
import { siteFiles } from './site-files.mjs';
import { checkLicences, checkReaderCredits, entries, readerNotes, readingFiles } from './reading-files.mjs';

test('a complete output audit uses an isolated tree and references existing assets', () => {
  const target = resolve('audit-memory-only');
  const files = siteFiles(target, true);
  assert.equal(existsSync(target), false);
  files.mkdirSync(target);
  const css = resolve(target, 'assets', 'main.css');
  const bytes = Buffer.from('article {}');
  files.writeFileSync(css, bytes);
  bytes[0] = 0;
  assert.equal(files.readFileSync(css, 'utf8'), 'article {}');
  assert.equal(files.statSync(css).size, 10);
  const manifest = resolve(target, 'pkg.json');
  files.copyFile(resolve('package.json'), manifest);
  assert.equal(files.readFileSync(manifest, 'utf8'), files.readFileSync(resolve('package.json'), 'utf8'));
  assert.ok(files.statSync(manifest).isFile());
  const children = files.readdirSync(target, {withFileTypes: true});
  assert.deepEqual(children.map(e => [e.name, e.isDirectory()]), [['assets', true], ['pkg.json', false]]);
  assert.ok(!existsSync(target));
});

test('preview output cannot escape, consume itself or replace a directory', () => {
  const target = resolve('audit-memory-only');
  const files = siteFiles(target, true);
  files.mkdirSync(target);
  assert.throws(() => files.writeFileSync(target + '-other/app.js', ''), /inside/);
  assert.throws(() => files.writeFileSync(resolve(target, '../app.js'), ''), /inside/);
  assert.throws(() => files.copyFile(resolve(target, 'a.js'), resolve(target, 'b.js')), /outside/);
  assert.throws(() => files.writeFileSync(target, ''), /directory/);
  assert.throws(() => files.readFileSync(resolve(target, 'missing.js')), /Missing/);
  assert.ok(!existsSync(target));
});

test('public notes preserve science links but omit unavailable source and build instructions', () => {
  const text = '# Earth\n\n[Guide](SOLAR-LIGHT.md) · [Code](src/earth.js) · [JPL](https://ssd.jpl.nasa.gov/)\n\n## Checks\n\nLocal instructions';
  assert.equal(readerNotes(text.replace('## Checks', '## Reproduction')), readerNotes(text));
  assert.equal(readerNotes(text), '# Earth\n\n[Guide](SOLAR-LIGHT.md) · Code · [JPL](https://ssd.jpl.nasa.gov/)\n');
});

test('every note that a reader can open leads only to notes of the site', () => {
  const note = file => readerNotes(readFileSync(new URL('../' + file, import.meta.url), 'utf8'));
  const shipped = new Set([...readingFiles, 'THIRD_PARTY_LICENSES.md']);
  const lost = list => list.flatMap(file => [...note(file).matchAll(/\]\((?:\.\/)?([^)\s#:]+\.md)(?:#[^)]*)?\)/g)]
    .filter(([, target]) => !shipped.has(target)).map(([, target]) => file + ' to ' + target));
  assert.deepEqual(lost([...readingFiles, 'THIRD_PARTY_LICENSES.md']), []);
  // Both guides need the companion on imagery, and a missing one is noticed.
  shipped.delete('PLANET-IMAGERY.md');
  assert.deepEqual([...new Set(lost(readingFiles))].sort(), ['GIANTS.md to PLANET-IMAGERY.md', 'PLANETS.md to PLANET-IMAGERY.md']);
  const imagery = note('PLANET-IMAGERY.md');
  assert.ok(imagery.includes('## Maps of Venus') && imagery.includes('## Credits and reuse'));
  assert.doesNotMatch(imagery, /node scripts\/pack-(?:venus|ice)/);
});

test('reader sections resume after build notes and ignore apparent headings inside code', () => {
  const text = ['# Sky', '## Verification', 'Skip me', '### Local', '~~~', '## Example', '~~~',
    '## Reproduction', '### More', '## Credits', 'Thank you', '## Checks', 'Hidden', '# Appendix', 'Orbit'];
  assert.equal(readerNotes(text.join('\r\n')), '# Sky\n## Credits\nThank you\n# Appendix\nOrbit\n');
  assert.equal(readerNotes('# Field\n```md\n## Checks\n```\n## Data'), '# Field\n```md\n## Checks\n```\n## Data\n');
});

test('the site ships the list of licences itself, with every image that the code credits', () => {
  const licences = readFileSync(new URL('../THIRD_PARTY_LICENSES.md', import.meta.url), 'utf8').replace(/\r/g, '');
  const build = readFileSync(new URL('build-dist.mjs', import.meta.url), 'utf8');
  assert.match(build, /const licDoc = readFileSync\(join\(APP_DIR, 'THIRD_PARTY_LICENSES\.md'\)[^\n]*\n\s*checkLicences\(licDoc, /);
  assert.match(build, /writeFileSync\(join\(DIST, 'THIRD_PARTY_LICENSES\.md'\), licDoc\)/);
  checkLicences(licences);
  // One lost or changed line is noticed, and so is the notice of a file that is not there.
  const images = licences.split('\n').filter(line => line.includes('[Image policy]('));
  assert.ok(images.length > 5, images.length + ' images');
  for (const line of images) assert.throws(() => checkLicences(licences.replace(line, line.slice(0, -9))), /lacks - \[/, line.slice(0, 60));
  assert.throws(() => checkLicences(licences, ['']), /lacks a notice/);
  // So is a lost entry of any other file or catalogue. Windows line ends change nothing.
  for (const entry of entries) assert.throws(() => checkLicences(licences.replaceAll(entry, '')), /lacks /, entry);
  assert.throws(() => checkLicences(licences.replaceAll('Schenk', '')), /lacks P\. Schenk/);
  // The build counts the recordings that it ships and asks for the same number here.
  checkLicences(licences.replaceAll('\n', '\r\n'), [licences.match(/^- [1-9]\d* MP3 files \(/m)[0]]);
  assert.throws(() => checkLicences(licences, ['- 0 MP3 files (']), /lacks - 0 MP3/);
  const orbits = licences.split(/\n(?=## )/).find(part => part.startsWith('## Stellar orbits around Sagittarius A*'));
  for (const part of ['2409.12261', '2607.12664', '2205.07595', 'creativecommons.org/licenses/by/4.0/']) assert.ok(orbits.includes(part), part);
});

test('the site ships no file that nothing uses, and credits only what it ships', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8'), build = read('scripts/build-dist.mjs'), licences = read('THIRD_PARTY_LICENSES.md');
  const code = [read('index.html'), ...readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter(f => /\.(?:m?js|css)$/.test(f)).map(f => read('src/' + f.replaceAll('\\', '/')))].join('\n');
  const kept = new Set(build.match(/const UNUSED_ASSETS = new Set\(\[([^\]]*)\]\)/)[1].match(/[^',\s]+/g));
  assert.match(build, /if \(UNUSED_ASSETS\.has\(e\.name\)\) continue;/);
  for (const { name } of readdirSync(new URL('../assets/', import.meta.url), { withFileTypes: true })) {
    assert.equal(code.includes(name), !kept.has(name), `assets/${name}`);
  }
  for (const name of kept) assert.ok(!licences.includes(name), `credit for ${name}`);
  // Loaders for packed models are credited while the code or a model needs them.
  assert.equal(/draco/i.test(licences), /DRACOLoader/.test(code), 'Draco');
  assert.equal(/meshopt/i.test(licences), /MeshoptDecoder/.test(code), 'Meshopt');
});

test('all three survey notices survive in the standalone site, including every acknowledgement', () => {
  const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r/g, '');
  const target = resolve('audit-memory-only');
  const files = siteFiles(target, true);
  const read = name => files.readFileSync(resolve(target, name), 'utf8');
  for (const note of readingFiles) files.writeFileSync(resolve(target, note), readerNotes(source(note)));
  checkReaderCredits(source, read);
  for (const [file, title] of [['DESI.md', '## Licence and credit'], ['2MRS-SHAPES.md', '## Credits and terms'], ['GALAXY-PHOTOS.md', '## Credit and licence']]) {
    const full = source(file);
    assert.ok(full.indexOf(title) > full.indexOf('## Reproduction'));
    const notice = full.slice(full.indexOf(title)).trimEnd();
    assert.ok(read(file).includes(notice));
    assert.doesNotMatch(read(file), /^## Reproduction/m);
    for (const broken of [read(file).split(title)[0], read(file).slice(0, -40), read(file).replace(notice.slice(60, 110), '')]) {
      const corrupt = key => key === file ? broken : read(key);
      assert.throws(() => checkReaderCredits(source, corrupt), /Incomplete acknowledgement/);
    }
    assert.throws(() => checkReaderCredits(name => name === file ? '' : source(name), read), /Incomplete/);
  }
});
