// Run with node --test scripts/test-earth-channels.mjs. No GPU or network is required.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ImageBank, mipBytes } from '../../salt-engine/engine/image-bank.js';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    return { url: new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url).href, shortCircuit: true };
  }
});
const previous = globalThis.window;
globalThis.window ??= {};
const { createEarthGaiaScene } = await import('../src/scene-earth-gaia.js');
hooks.deregister();
if (previous === undefined) delete globalThis.window;

const compact = 'space/earth-surface-2k.webp';
const original = 'space/earth-surface.webp';
const hashes = new Map([
  [compact, 'bf6f07d4958380ff85c15610ceb3fb9d9a3ece453f9992cb3621f69ad57a42ed'],
  [original, 'b61abd0995142643c487383db40b30c9b98dbbfeab8e4d08eee1b324731e35d2']
]);
// Interleaved R and G in upload order on the original 2048 by 1024 grid.
const referenceRG = '0074f879edeeed3974677593c9e91de441baa15532e68314fc16eb8bde206d90';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const source = path => readFile(new URL('../vendor-media/' + path, import.meta.url));

test('only the lean Earth shader uses RG8 on an available WebGL 2 context', async t => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({
    scene: new T.Group().add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()))
  }));
  t.mock.method(globalThis, 'fetch', async path => hashes.has(path)
    ? { ok: true, blob: async () => new Blob([path]) } : { ok: false });
  for (const [lean, mode, missing, expected] of [
    [true, 'supported', false, T.RGFormat],
    [true, 'supported', true, T.RGFormat],
    [true, 'missing format', false, T.RGBAFormat],
    [true, 'lost', false, T.RGBAFormat],
    [true, 'no renderer', false, T.RGBAFormat],
    [false, 'supported', false, T.RGBAFormat]
  ]) {
    const renderer = mode === 'no renderer' ? null : {
      capabilities: { isWebGL2: true }, extensions: { has: () => false },
      getContext: () => ({ RG: 0x8227, RG8: mode === 'missing format' ? undefined : 0x822b,
        isContextLost: () => mode === 'lost' })
    };
    const requests = [];
    const bank = new ImageBank({ decodeImage: async (_, width, height) => ({ width, height, close() {} }) });
    const load = async (path, srgb, width, options) => {
      if (!hashes.has(path)) {
        assert.equal(options.rgOnly, undefined);
        return null;
      }
      requests.push(path);
      if (missing && path === compact) throw Error('missing primary source');
      return bank.acquire(path, { ...options, srgb, width, height: width / 2, wrapX: true }).ready;
    };
    const gaia = await createEarthGaiaScene({ lean, renderer, load });
    try {
      assert.deepEqual(requests, missing ? [compact, original] : [lean ? compact : original]);
      const { material } = gaia.scene.getObjectByName('Globe');
      assert.equal(!!material.defines.GLOBE_LEAN, lean);
      const map = material.uniforms.surfaceMap.value;
      assert.equal(map.format, expected, mode);
      assert.equal(map.colorSpace, T.NoColorSpace);
      assert.equal(map.wrapS, T.RepeatWrapping);
      const width = lean ? 2048 : 4096;
      assert.equal(map.image.width, width);
      assert.equal(bank.report().used, mipBytes(width, width / 2) / (expected === T.RGFormat ? 2 : 1));
      const leanShader = material.fragmentShader.replace(/#ifndef GLOBE_LEAN[\s\S]*?#endif/g, '');
      assert.match(material.fragmentShader, /field\.b\b/);
      assert.doesNotMatch(leanShader, /field\.b\b/);
      assert.match(leanShader, /field\.r\b/);
      assert.match(leanShader, /field\.g\b/);
    } finally {
      gaia.dispose();
      bank.dispose();
    }
    assert.equal(bank.report().used, 0);
  }
});

test('both credited surface rasters retain their source hashes', async () => {
  for (const [path, expected] of hashes) assert.equal(sha(await source(path)), expected);
});

// Compare the values supplied for upload. A browser test must separately
// verify the GPU sampling, mip generation and rendered output.
test('the red and green hashes match the RGBA reference before upload', async t => {
  let sharp;
  try { ({ default: sharp } = await import('sharp')); }
  catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    return t.skip('Optional Sharp decoder is unavailable');
  }
  t.mock.method(globalThis, 'fetch', async path => ({ ok: true, blob: async () => new Blob([await source(path)]) }));
  for (const path of hashes.keys()) {
    const bank = new ImageBank({ decodeImage: async (blob, width, height) => {
      const rgba = await sharp(Buffer.from(await blob.arrayBuffer())).resize(width, height)
        .flip().ensureAlpha().raw().toBuffer();
      return { width, height, rgba, close() { this.rgba = null; } };
    } });
    try {
      const digests = [];
      for (const rgOnly of [false, true]) {
        const lease = bank.acquire(path, { width: 2048, height: 1024, srgb: false, rgOnly });
        const map = await lease.ready;
        assert.equal(map.format, rgOnly ? T.RGFormat : T.RGBAFormat);
        const rgba = map.image.rgba;
        assert.equal(rgba.length, 2048 * 1024 * 4);
        const rg = Buffer.alloc(rgba.length / 2);
        for (let i = 0, j = 0; i < rgba.length; i += 4) {
          rg[j++] = rgba[i];
          rg[j++] = rgba[i + 1];
        }
        digests.push(sha(rg));
        lease.release();
      }
      assert.equal(digests[0], digests[1]);
      // The larger fallback is resized. Different decoders may round its
      // filtered values differently, so compare it to its own RGBA reference.
      if (path === compact) assert.equal(digests[0], referenceRG);
      t.diagnostic(path + ' RG SHA256 ' + digests[0]);
    } finally { bank.dispose(); }
  }
});
