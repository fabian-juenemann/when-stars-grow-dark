// Read-only comparison against an existing local release tag. The development
// build may already contain changes, so it is never used as the reference.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const [repository, tag] = process.argv.slice(2);
if (!repository || !/^v\d+\.\d+\.\d+$/.test(tag || '')) {
  console.error('Usage: node scripts/check-live.mjs <release-repository> <tag>');
  process.exit(2);
}

const maxBuffer = 8 * 1024 * 1024;
const hash = data => createHash('sha256').update(data).digest('hex');
const readTag = name => execFileSync('git', [
  '--no-optional-locks', '-C', repository, 'cat-file', 'blob', 'refs/tags/' + tag + ':' + name
], { maxBuffer });

// Take the homepage from the same release as the files under test. Allow only
// the GitHub Pages site belonging to that release's public application repository.
const metadata = JSON.parse(readTag('package.json').toString('utf8'));
const owner = metadata.repository?.url?.match(/^https:\/\/github\.com\/([a-z0-9-]+)\/when-stars-grow-dark\.git$/i)?.[1];
const site = metadata.homepage;
if (!owner || site !== 'https://' + owner.toLowerCase() + '.github.io/when-stars-grow-dark/') {
  throw new Error('Invalid release homepage');
}

function get(path, expected) {
  const request = spawnSync(process.platform === 'win32' ? 'curl.exe' : 'curl', [
    '-q', '--silent', '--connect-timeout', '5', '--max-time', '30',
    '--write-out', '%{http_code}', site + path
  ], { maxBuffer });
  const result = request.stdout || Buffer.alloc(0);
  const status = result.subarray(-3).toString();
  const label = path ? 'app.js' : 'Page';
  if (request.status !== 0 || !/^2\d\d$/.test(status)) {
    const reason = request.error?.code || (request.status ? 'curl exit ' + request.status : 'HTTP ' + status);
    console.error(label + ' could not be verified (' + reason + ')');
    process.exitCode = 1;
    return null;
  }
  const bytes = result.subarray(0, -3);
  const same = hash(bytes) === hash(expected);
  console.log(label + ' HTTP ' + status + (same ? ' matches ' : ' differs from ') + tag);
  if (!same) process.exitCode = 1;
  return bytes;
}

// Accept only the application's own relative bundle link. Never pass an
// arbitrary URL or script name from the downloaded document to curl.
function bundlePath(html) {
  return html?.toString().match(/<script\b[^>]*\bsrc=["'](?:\.\/)?(app\.js(?:\?v=[a-f0-9]{8})?)["']/i)?.[1];
}

const expectedPage = readTag('dist/index.html');
const expectedScript = readTag('dist/app.js');
const link = bundlePath(expectedPage);
if (link !== 'app.js?v=' + hash(expectedScript).slice(0, 8)) throw new Error('Invalid script reference in the local tag');
const page = get('', expectedPage);
const actualLink = bundlePath(page);
if (page && !actualLink) {
  console.error('No recognised local script reference in the returned page');
  process.exitCode = 1;
} else {
  get(actualLink || link, expectedScript);
}
