// Check a reproducible build against its Git objects without modifying dist.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const sha256 = b => createHash('sha256').update(b).digest('hex');
export const gitBlob = b => createHash('sha1').update('blob ' + b.length + '\0').update(b).digest('hex');
const posix = p => p.split(sep).join('/');
const git = (root, ...args) => execFileSync('git', ['--no-optional-locks', '-C', root, ...args],
  {encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024});

export function checkEngine(lock, commit, tree, read) {
  if (lock.repository !== 'fabian-juenemann/salt-engine' || lock.version !== '2.2.0' ||
      !/^[a-f0-9]{40}$/.test(lock.commit) || !/^[a-f0-9]{40}$/.test(lock.tree) ||
      commit !== lock.commit || tree !== lock.tree) throw Error('Wrong Salt revision');
  const bytes = read('manifest.json');
  if (sha256(bytes) !== lock.manifestSha256) throw Error('Different Salt manifest');
  const {files} = JSON.parse(bytes);
  const seen = new Set();
  for (const {path, bytes: size, sha256: expected} of files) {
    if (!/^[\w./-]+$/.test(path) || path.startsWith('/') || path.split('/').includes('..') ||
        seen.has(path)) throw Error('Invalid Salt member');
    seen.add(path);
    const member = read(path);
    if (member.length !== size || sha256(member) !== expected) throw Error('Different Salt file ' + path);
  }
  for (const k of ['engine/galaxy-warped.js', 'package.json', 'NOTICE.txt']) {
    if (!seen.has(k)) throw Error('Incomplete Salt manifest');
  }
  return seen.size;
}

export function compareSite(expected, generated, read) {
  if (!expected.size || !expected.has('index.html') || !expected.has('app.js')) throw Error('Missing committed site');
  for (const [name, id] of expected) {
    if (!generated.has(name)) throw Error('Stale committed file ' + name);
    const data = generated.get(name);
    if (gitBlob(data) !== id) throw Error('Build differs from Git at ' + name);
    if (!data.equals(read(name))) throw Error('Checkout differs from build at ' + name);
  }
  for (const name of generated.keys()) if (!expected.has(name)) throw Error('Uncommitted output ' + name);
  return expected.size;
}

export function verifyRelease(appDir, engineDir, dist, output) {
  const lock = JSON.parse(readFileSync(resolve(appDir, 'salt-engine.lock.json'), 'utf8'));
  const [commit, tree] = git(engineDir, 'rev-parse', 'HEAD', 'HEAD^{tree}').trim().split(/\s+/);
  const count = checkEngine(lock, commit, tree, name => readFileSync(resolve(engineDir, name)));
  const expected = new Map(), built = new Map();
  for (const row of git(appDir, 'ls-tree', '-r', '-z', 'HEAD', '--', 'dist').split('\0')) {
    if (!row) continue;
    const match = row.match(/^100644 blob ([0-9a-f]{40})\tdist\/(.+)$/);
    if (!match) throw Error('Unexpected Git entry under dist');
    expected.set(match[2], match[1]);
  }
  for (const name of output.files.keys()) built.set(posix(relative(dist, name)), output.readFileSync(name));
  function inspect(dir) {
    if (!lstatSync(dir).isDirectory()) throw Error('Expected a real directory');
    for (const item of readdirSync(dir, {withFileTypes: true})) {
      const file = resolve(dir, item.name);
      if (item.isDirectory()) inspect(file);
      else if (!item.isFile() || !expected.has(posix(relative(dist, file)))) throw Error('Unexpected site entry');
    }
  }
  inspect(dist);
  const files = compareSite(expected, built, name => readFileSync(resolve(dist, name)));
  console.log('Verified Salt ' + commit + ' (' + count + ' payload files) and ' + files +
    ' distribution files at ' + git(appDir, 'rev-parse', 'HEAD').trim());
}
