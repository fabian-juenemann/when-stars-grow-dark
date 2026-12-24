import { SITE } from './config.js';
import { LOCAL_GROUP_SPECS, localAtlasSize, localStarShare } from './local-group.js';
import { NEIGHBOUR_MAPS } from './neighbour-maps.js';

// Shared by the optional first job and the scene's synchronous fallback.
export function filamentOptions(lean = false) {
  return { count: lean ? 151000 : 432000, junctions: 2380, innerRadius: 560 / 5700, seed: 20261219 };
}

function completeBuffer(array, Type, length) {
  return array instanceof Type && array.length === length && array.buffer instanceof ArrayBuffer &&
    array.byteOffset === 0 && array.byteLength === array.buffer.byteLength;
}

const validCatalogue = stars => stars === null || stars?.position instanceof Int16Array && stars.light instanceof Uint8Array &&
  stars.light.length > 0 && 3 * stars.light.length === 2 * stars.position.length;

// Start alongside the sky and shader warmup. Take the optional field once.
// collect() hands over the galaxies that are ready and passes each later one
// to its caller. Nothing waits for them: a file may take as long as it needs.
// The stage can also own this handle and dispose it on an early exit.
export function startAtlasPreload({ lean = false, filaments = false } = {}) {
  let ready = new Map(), worker = null, field = null, later = null;
  let first = filaments ? filamentOptions(lean) : null, taken = false, waiters;
  const missing = new Set();
  function notify() {
    if (waiters) for (const done of waiters) done();
  }
  // An optional budget in milliseconds. Returns readiness without taking
  // ownership. No timer is created for a completed or unavailable job.
  function waitForField(ms = 0) {
    if (!worker || !first || taken || !Number.isFinite(ms) || ms <= 0) return Promise.resolve(!!field);
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        waiters.delete(done);
        resolve(!!field);
      };
      const timer = setTimeout(done, Math.min(ms, 0x7fffffff));
      (waiters ??= new Set()).add(done);
    });
  }
  function stop() {
    if (!worker) return;
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    worker = null;
    notify();
    // Whoever still waits for a galaxy learns that it will not come.
    const tell = later;
    later = null;
    if (tell) for (const id of missing) tell(id, null);
  }
  function takeField() {
    // A synchronous fallback consumes the slot too. Drop any late field
    // while still accepting the atlases from the same worker.
    const result = field;
    field = null;
    taken = true;
    notify();
    return result;
  }
  // Once. Returns the galaxies that are ready. While the worker is still at it, each later one goes to
  // receive(id, { pixels, catalogue }), or receive(id, null) after a failure of the worker itself.
  function collect(receive) {
    const result = ready;
    ready = null;
    if (result && worker && receive) later = receive;
    else if (!later) dispose();
    return result;
  }
  function dispose() {
    later = null;
    stop();
    first = field = ready = null;
  }
  const handle = {
    get pending() { return worker !== null; },
    waitForField,
    takeField,
    collect,
    dispose
  };
  if (typeof Worker !== 'function') return handle;
  try {
    // The source tree uses a sibling module. A bundle can provide a hashed
    // path, or explicitly disable the worker in a single-file diagnostic.
    const file = typeof __ATLAS_WORKER_FILE__ === 'undefined' ? './atlas-worker.js' : __ATLAS_WORKER_FILE__;
    if (!file) return handle;
    const url = new URL(file, import.meta.url);
    if (!/^https?:$/.test(url.protocol) || url.origin !== globalThis.location?.origin) return handle;

    // Keep the nominal spec.size for the noise lattice at both resolutions.
    // Send only the generator inputs. Each host has an independent seed.
    const share = localStarShare(lean);
    const jobs = LOCAL_GROUP_SPECS.map(({ id, seed, size, radiusKpc, distLy, inc, complex, turn, height, bend, stars }) => {
      const spec = { id, seed, size, radiusKpc, distLy, inc, complex, turn, height, bend, stars };
      const { file, bytes, sha256 } = NEIGHBOUR_MAPS[id];
      const map = { url: new URL(SITE.assetRoot + file, globalThis.document?.baseURI ?? globalThis.location.href).href, bytes, sha256 };
      return { spec, size: localAtlasSize(spec, lean), share, map };
    }).sort((a, b) => a.size - b.size);
    for (const { spec } of jobs) missing.add(spec.id);
    worker = new Worker(url, { type: 'module', name: 'Local Group atlases' });
    worker.onerror = event => { event.preventDefault(); stop(); };
    worker.onmessageerror = stop;
    worker.onmessage = ({ data }) => {
      if (!worker) return;
      if (first) {
        const { position, light } = data?.field ?? {};
        if (!completeBuffer(position, Int16Array, 3 * first.count) ||
            !completeBuffer(light, Uint8Array, 4 * first.count)) {
          stop();
          return;
        }
        if (!taken) field = data.field;
        first = null;
        notify();
        return;
      }
      const job = jobs.find(({ spec }) => spec.id === data?.id);
      if (!job || !missing.has(data.id) || !(data.pixels instanceof Uint8Array) ||
          data.pixels.byteLength !== 4 * job.size * job.size || !validCatalogue(data.catalogue)) {
        stop();
        return;
      }
      missing.delete(data.id);
      const atlas = { pixels: data.pixels, catalogue: data.catalogue }, tell = later;
      if (!missing.size) stop();
      if (tell) tell(data.id, atlas); else ready.set(data.id, atlas);
    };
    worker.postMessage(first ? [{ filaments: first }, ...jobs] : jobs);
  } catch {
    // Worker creation or message delivery can be blocked by browser policy.
    stop();
  }
  return handle;
}
