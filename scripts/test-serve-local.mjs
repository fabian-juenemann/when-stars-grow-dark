import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import { siteFiles } from './site-files.mjs';
import { previewServer, downloadName } from './serve-local.mjs';
import { requirePinnedEngine } from './release-check.mjs';

async function fixture(t, options = { portable: true }) {
  const root = resolve('memory');
  const output = siteFiles(root, true);
  output.writeFileSync(resolve(root,'index.html'), 'Preview');
  output.writeFileSync(resolve(root,'audio/speech.mp3'), Buffer.from([8, 3, 5, 0, 7]));
  output.writeFileSync(resolve(root,'.nojekyll'), '');
  const server = previewServer(output, root, options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  assert.equal(server.address().address, '127.0.0.1');
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  return (key, options) => fetch(base + key, options);
}

test('The preview serves only the audited entries without writing the tree', async t => {
  const get = await fixture(t);
  assert.equal(await (await get('')).text(), 'Preview');
  assert.equal((await get('index.html?v=1', { method:'HEAD' })).headers.get('content-length'), '7');
  assert.equal((await get('index.html', { method:'POST' })).status, 405);
  for (const k of ['.env', 'src/main.js', '..%2fpackage.json', 'audio%5cspeech.mp3', 'audio/']) {
    assert.equal((await get(k)).status, 404);
  }
  assert.equal((await get('%zz')).status, 400);
});

test('Audio ranges include the requested end and handle suffix and unsatisfiable reads', async t => {
  const get = await fixture(t);
  const bytes = range => get('audio/speech.mp3', { headers:{ range:'bytes=' + range } });
  for (const range of ['1-4', '-4', '1-', '1-999']) {
    const part = await bytes(range);
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-range'), 'bytes 1-4/5');
    assert.equal(part.headers.get('content-type'), 'audio/mpeg');
    assert.deepEqual([...new Uint8Array(await part.arrayBuffer())], [3,5,0,7]);
  }
  for (const range of ['5-', '4-3', '-0', '1-2,3-4']) {
    assert.equal((await bytes(range)).status, 416);
  }
});

test('The download is reproducible and contains only the finished site', async t => {
  const get = await fixture(t);
  const download = async () => new Uint8Array(await (await get(downloadName)).arrayBuffer());
  const first = await download();
  assert.deepEqual(first, await download());
  const files = unzipSync(first);
  assert.deepEqual(Object.keys(files), ['.nojekyll','audio/speech.mp3','index.html']);
  assert.deepEqual([...files['audio/speech.mp3']], [8,3,5,0,7]);
  assert.equal(files['.nojekyll'].length, 0);
  assert.equal(new TextDecoder().decode(files['index.html']), 'Preview');
});

test('Without the pinned engine the preview runs but offers no portable archive', async t => {
  for (const options of [{}, { portable: false }]) {
    const get = await fixture(t, options);
    assert.equal(await (await get('')).text(), 'Preview');
    for (const method of ['GET', 'HEAD']) {
      const response = await get(downloadName, { method });
      assert.equal(response.status, 404);
      assert.equal(response.headers.get('content-disposition'), null);
      assert.match(response.headers.get('content-type'), /^text\/plain/);
      assert.match(await response.text(), method === 'GET' ? /engine differs from salt-engine\.lock\.json/ : /^$/);
    }
  }
});

test('The preview command offers the archive exactly when the engine is the pinned one', { timeout: 90000 }, async t => {
  const app = fileURLToPath(new URL('../', import.meta.url));
  const pinned = requirePinnedEngine(app, resolve(app, '../salt-engine'), { preview: true, warn: () => {} });
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise(done => probe.close(done));
  const child = spawn(process.execPath, ['scripts/build-dist.mjs', '--allow-source-ids', '--serve', '--port=' + port],
    { cwd: app, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const closed = once(child, 'close');
  t.after(async () => { child.kill(); await closed; });
  let said = '';
  await new Promise((ready, fail) => {
    const listen = data => { said += data; if (said.includes('Local preview at')) ready(); };
    child.stdout.on('data', listen);
    child.stderr.on('data', listen);
    child.once('error', fail);
    child.once('close', code => fail(Error('The preview stopped with ' + code + ': ' + said)));
  });
  const response = await fetch('http://127.0.0.1:' + port + '/' + downloadName, { method: 'HEAD' });
  assert.equal(response.status, pinned ? 200 : 404);
  assert.equal(response.headers.get('content-type'), pinned ? 'application/zip' : 'text/plain; charset=utf-8');
});
