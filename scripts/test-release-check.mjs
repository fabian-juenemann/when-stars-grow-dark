import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { checkEngine, compareSite, gitBlob, requirePinnedEngine } from './release-check.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const lock = JSON.parse(readFileSync(new URL('../salt-engine.lock.json', import.meta.url), 'utf8'));

test('the sibling engine payload matches the recorded manifest', () => {
  const read = name => readFileSync(new URL('../../salt-engine/' + name, import.meta.url));
  assert.ok(checkEngine(lock, lock.commit, lock.tree, read) > 400);
});

test('the README leads to the engine revision of the lock', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const named = [...readme.matchAll(/(?:salt-engine\/commit\/|salt-engine checkout --detach )([0-9a-f]{40})/g)].map(m => m[1]);
  assert.deepEqual(named, [lock.commit, lock.commit]);
  assert.ok(readme.includes('Salt ' + lock.version + ' source'));
});

test('release verification rejects a different engine or a changed file behind the same version', () => {
  const inputs = new Map(['package.json','NOTICE.txt','engine/galaxy-warped.js'].map(k => [k, Buffer.from(k)]));
  const files = [...inputs].map(([path,data]) => ({path, bytes: data.length, sha256: digest(data)}));
  const manifest = Buffer.from(JSON.stringify({files}));
  const pin = {...lock, manifestSha256: digest(manifest)};
  inputs.set('manifest.json',manifest);
  const read = k => inputs.get(k);
  assert.equal(checkEngine(pin,pin.commit,pin.tree,read),3);
  assert.throws(() => checkEngine(pin,'0'.repeat(40),pin.tree,read),/revision/);
  assert.throws(() => checkEngine(pin,pin.commit,'0'.repeat(40),read),/Wrong tree 0{40} /);
  assert.throws(() => checkEngine({...pin,version:'2.1.0'},pin.commit,pin.tree,read),/does not name a revision/);
  inputs.set('engine/galaxy-warped.js',Buffer.from('different'));
  assert.throws(() => checkEngine(pin,pin.commit,pin.tree,read),/Different Salt file/);
  inputs.set('manifest.json',Buffer.from('{}'));
  assert.throws(() => checkEngine(pin,pin.commit,pin.tree,read),/manifest/);
});

test('a build for others stops at an engine that is not pinned, a local preview only warns', () => {
  const said = [], warn = text => said.push(text);
  const check = () => { throw Error('Wrong Salt revision abc, the lockfile names def'); };
  assert.throws(() => requirePinnedEngine('app', 'engine', { check, warn }), /lockfile names def.*pinned revision/);
  assert.equal(said.length, 0);
  assert.equal(requirePinnedEngine('app', 'engine', { check, warn, preview: true }), false);
  assert.match(said[0], /^Warning: .*lockfile names def.*as they are/);
  const noGit = () => { throw Object.assign(Error('Command failed: git rev-parse HEAD\nfatal: not a git repository'), { stderr: 'fatal: not a git repository\n' }); };
  assert.throws(() => requirePinnedEngine('app', 'engine', { check: noGit, warn }), /lock\.json: fatal: not a git repository\. Check out/);
  assert.equal(requirePinnedEngine('app', 'engine', { check: () => {}, warn }), true);
  assert.equal(said.length, 1);
  // The real check reads the lockfile first and reports a missing one as well.
  assert.throws(() => requirePinnedEngine('no-app-here', 'no-engine-here'), /differs from salt-engine.lock.json/);
  const source = readFileSync(new URL('./build-dist.mjs', import.meta.url), 'utf8');
  assert.ok(source.indexOf('requirePinnedEngine(APP_DIR') < source.indexOf("await import(pathToFileURL(join(NODE_MODULES, 'esbuild"));
  assert.match(source, /const pinned = requirePinnedEngine\(APP_DIR, SALTKIT_DIR, \{ preview: CHECK_ONLY && !VERIFY \}\)/);
});

test('a release must match Git and the checkout, including workers, audio, data and notices', () => {
  const keys=['index.html','app.js','style.css','galaxy-worker.js','atlas-worker.js',
    'data/narration.json','audio/manifest.json','media/space/jupiter.webp','SALT_NOTICE.txt','.nojekyll'];
  const built=new Map(keys.map(k=>[k,Buffer.from(k)]));
  const expected=new Map([...built].map(([k,b])=>[k,gitBlob(b)]));
  const read=k=>built.get(k);
  assert.equal(gitBlob(Buffer.alloc(0)),'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
  assert.equal(compareSite(expected,built,read),keys.length);
  for(const name of keys){
    const changed=new Map(built).set(name,Buffer.from('stale'));
    assert.throws(()=>compareSite(expected,changed,read),/differs from Git/);
    assert.throws(()=>compareSite(expected,built,k=>changed.get(k)),/Checkout differs/);
    changed.delete(name);
    assert.throws(()=>compareSite(expected,changed,read),/Stale committed/);
  }
  assert.throws(()=>compareSite(expected,new Map(built).set('extra',Buffer.alloc(0)),read),/Uncommitted/);
});
