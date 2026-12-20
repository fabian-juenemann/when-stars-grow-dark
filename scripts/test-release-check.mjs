import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { checkEngine, compareSite, gitBlob } from './release-check.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const lock = JSON.parse(readFileSync(new URL('../salt-engine.lock.json', import.meta.url), 'utf8'));

test('the sibling engine payload matches the recorded manifest', () => {
  const read = name => readFileSync(new URL('../../salt-engine/' + name, import.meta.url));
  assert.ok(checkEngine(lock, lock.commit, lock.tree, read) > 400);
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
  assert.throws(() => checkEngine(pin,pin.commit,'0'.repeat(40),read),/revision/);
  inputs.set('engine/galaxy-warped.js',Buffer.from('different'));
  assert.throws(() => checkEngine(pin,pin.commit,pin.tree,read),/Different Salt file/);
  inputs.set('manifest.json',Buffer.from('{}'));
  assert.throws(() => checkEngine(pin,pin.commit,pin.tree,read),/manifest/);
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
