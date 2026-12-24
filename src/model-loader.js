// Fetch 3D models with a cancel signal. The file loader of three.js joins a
// second request for the same file to the first one, even if that one is silent.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { disposeTree } from '/saltkit/engine/lifetime.js';
import { IMAGE_LIMIT } from './evidence-class.js';
import { optionalAsset, within } from './optional-asset.js';

/**
 * Let the host upload a hidden model and link its programs before its first
 * visible frame, but never wait for that longer than the time limit. The
 * result is a function: it runs some work as soon as the host is done.
 */
export async function readyToShow(prepare) {
  let busy = true;
  const done = (async () => {
    try { await prepare(); } catch { /* The first visible frame does the work instead. */ }
    busy = false;
  })();
  await within(done, IMAGE_LIMIT);
  return work => { if (busy) void done.then(work); else work(); };
}

/** `draco` is the folder of the Draco decoder. Without it, a model has to be uncompressed. */
export function createModelLoader({ draco = null } = {}) {
  let active = 0, closing = false;
  const decoder = optionalAsset({
    async request(signal) {
      const manager = new T.LoadingManager();
      signal.addEventListener('abort', () => manager.abort(), { once: true });
      // three.js forgets a cancelled request for the same files only after a moment.
      await new Promise(resolve => setTimeout(resolve));
      signal.throwIfAborted();
      const loader = new DRACOLoader(manager).setDecoderPath(draco);
      loader.preload();
      await loader.decoderPending;
      return loader;
    },
    discard(loader) { loader.dispose(); }
  });
  function close() {
    closing = false;
    decoder.forget();
  }
  return {
    async load(url, signal) {
      closing = false;
      active++;
      let stop;
      const cancelled = new Promise((_, reject) => {
        stop = () => reject(signal.reason);
        signal.addEventListener('abort', stop, { once: true });
      });
      cancelled.catch(() => {});
      try {
        signal.throwIfAborted();
        const file = (async () => {
          const response = await fetch(url, { signal });
          if (!response.ok) throw Error('Model fetch ' + response.status + ' for ' + url);
          return response.arrayBuffer();
        })();
        const [data, dracoLoader] = await Promise.race([cancelled, Promise.all([
          file, draco ? decoder.ask() : null
        ])]);
        if (draco && !dracoLoader) throw Error('The model decoder did not load');
        const loader = new GLTFLoader();
        if (draco) loader.setDRACOLoader(dracoLoader);
        const gltf = await loader.parseAsync(data, T.LoaderUtils.extractUrlBase(url));
        if (signal.aborted) disposeTree(gltf.scene, { closeImages: true });
        signal.throwIfAborted();
        return gltf;
      } finally {
        signal.removeEventListener('abort', stop);
        active--;
        if (closing && !active) close();
      }
    },
    /** Stop the decoder and its workers as soon as no model needs them. */
    release() {
      if (active) closing = true;
      else close();
    }
  };
}
