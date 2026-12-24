// Serve only entries that passed the standalone audit. The build remains
// in memory and unmodified assets are opened only when they are requested.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { extname, relative, sep } from 'node:path';
import { Zip, ZipDeflate, ZipPassThrough } from 'three/addons/libs/fflate.module.js';

const types = {
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.md':'text/plain',
  '.txt':'text/plain', '.csv':'text/csv', '.webmanifest':'application/manifest+json',
  '.json':'application/json', '.webp':'image/webp', '.svg':'image/svg+xml',
  '.jpg':'image/jpeg', '.png':'image/png', '.mp3':'audio/mpeg', '.wav':'audio/wav',
  '.glb':'model/gltf-binary', '.wasm':'application/wasm', '.webm':'video/webm'
};
export const downloadName = 'When-Stars-Grow-Dark-preview.zip';

function entries(output, root) {
  const entries = new Map();
  for (const path of output.files.keys()) {
    const name = relative(root, path).split(sep).join('/');
    if (!name || name.split('/').some(s => !s || s === '..' || s === '.') ||
        name.includes('\\') || name.includes(':') || entries.has(name)) throw Error('Unexpected site entry');
    entries.set(name, path);
  }
  return entries;
}

// Stream the ZIP one file at a time. Avoid holding a second copy of the
// site or a large archive between requests. A fixed date makes builds comparable.
function* archive(output, index) {
  const pending = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    pending.push(chunk);
  });
  for (const [name, path] of [...index].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) {
    const file = /\.(webp|mp3|jpg|png|webm)$/i.test(name)
      ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 6 });
    file.mtime = new Date(2026, 11, 19);
    zip.add(file);
    file.push(output.readFileSync(path), true);
    yield* pending;
    pending.length = 0;
  }
  zip.end();
  yield* pending;
}

function readRange(range, size) {
  const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!parts || !(parts[1] || parts[2]) || size === 0) return null;
  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
  const end = parts[1] && parts[2] ? Math.min(size - 1, Number(parts[2])) : size - 1;
  return start <= end ? [start, end] : null;
}

// The portable archive is offered only when the caller vouches for the build.
export function previewServer(output, root, { portable = false } = {}) {
  const index = entries(output, root);
  let busy = false;
  const server = createServer((req, res) => {
    const end = status => { res.writeHead(status); res.end(); };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const port = server.address().port;
    if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) return end(403);
    if (!['GET','HEAD'].includes(req.method)) return end(405);
    let name;
    try {
      const url = new URL(req.url, 'http://' + req.headers.host);
      if (url.host !== req.headers.host) return end(403);
      name = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
    } catch { return end(400); }
    if (name === downloadName) {
      if (!portable) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.writeHead(404);
        return res.end(req.method === 'HEAD' ? undefined : 'No portable archive: the engine differs from salt-engine.lock.json.\n');
      }
      if (busy) return end(503);
      res.setHeader('Content-Type','application/zip');
      res.setHeader('Content-Disposition','attachment; filename="' + downloadName + '"');
      if (req.method === 'HEAD') return end(200);
      busy = true;
      const stream = Readable.from(archive(output, index), { objectMode: false });
      res.once('close', () => { busy = false; stream.destroy(); });
      stream.once('error', () => res.destroy()).pipe(res);
      return;
    }
    const path = index.get(name);
    if (!path) return end(404);
    try {
      const type = types[extname(name)] || 'application/octet-stream';
      const size = output.statSync(path).size;
      res.setHeader('Content-Type', type.startsWith('text/') ? type + '; charset=utf-8' : type);
      res.setHeader('Accept-Ranges', 'bytes');
      const partial = req.headers.range;
      const span = partial ? readRange(partial, size) : [0, size - 1];
      if (!span) {
        res.setHeader('Content-Range', 'bytes */' + size);
        return end(416);
      }
      const [first, last] = span;
      if (partial) res.setHeader('Content-Range', 'bytes ' + first + '-' + last + '/' + size);
      const data = req.method === 'HEAD' ? null : output.readFileSync(path).subarray(first, last + 1);
      res.setHeader('Content-Length', last - first + 1);
      res.writeHead(partial ? 206 : 200);
      res.end(data);
    } catch { end(500); }
  });
  return server;
}

export function serveLocal(output, root, port = 4184, options) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Choose a local port between 1024 and 65535');
  const server = previewServer(output, root, options);
  return server.listen(port, '127.0.0.1', () => {
    console.log('Local preview at http://127.0.0.1:' + port + '/');
    if (!options?.portable) console.log('No portable archive: the engine differs from salt-engine.lock.json');
  });
}
