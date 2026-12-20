import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Buffer } from 'node:buffer';
import { siteFiles } from './site-files.mjs';
import { checkReaderCredits, readerNotes, readingFiles } from './reading-files.mjs';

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

test('reader sections resume after build notes and ignore apparent headings inside code', () => {
  const text = ['# Sky', '## Verification', 'Skip me', '### Local', '~~~', '## Example', '~~~',
    '## Reproduction', '### More', '## Credits', 'Thank you', '## Checks', 'Hidden', '# Appendix', 'Orbit'];
  assert.equal(readerNotes(text.join('\r\n')), '# Sky\n## Credits\nThank you\n# Appendix\nOrbit\n');
  assert.equal(readerNotes('# Field\n```md\n## Checks\n```\n## Data'), '# Field\n```md\n## Checks\n```\n## Data\n');
});

test('both survey notices survive in the standalone site, including every acknowledgement', () => {
  const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r/g, '');
  const target = resolve('audit-memory-only');
  const files = siteFiles(target, true);
  const read = name => files.readFileSync(resolve(target, name), 'utf8');
  for (const note of readingFiles) files.writeFileSync(resolve(target, note), readerNotes(source(note)));
  checkReaderCredits(source, read);
  for (const [file, title] of [['DESI.md', '## Licence and credit'], ['2MRS-SHAPES.md', '## Credits and terms']]) {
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
