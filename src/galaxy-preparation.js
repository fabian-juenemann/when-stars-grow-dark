import {
  createGalaxyFieldBuilder, galaxyParameters, isGalaxyField
} from '/saltkit/engine/galaxy-field.js';

function localWorker() {
  if (typeof Worker !== 'function') return null;
  const file = typeof __GALAXY_WORKER_FILE__ === 'undefined' ? './galaxy-worker.js' : __GALAXY_WORKER_FILE__;
  if (!file) return null;
  const url = new URL(file, import.meta.url);
  if (!/^https?:$/.test(url.protocol) || url.origin !== globalThis.location?.origin) return null;
  return new Worker(url, { type: 'module', name: 'Selected galaxy' });
}

// One in-flight build and at most one waiting selection. A superseded
// request settles to null immediately. Its worker can finish without ever
// replacing the new selection or forcing a second worker to start.
export function createGalaxyPreparation({
  lean = false, count = lean ? 9600 : 24000, workerFactory = localWorker, timeoutMs = 3200
} = {}) {
  if (typeof lean !== 'boolean' || !Number.isInteger(count) || count < 0 || count > 250000)
    throw new RangeError('Invalid galaxy point budget');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new RangeError('Invalid worker timeout');
  const options = { lean, count };
  let worker = null, waiting = null, running = null, fallback, timer;
  let closed = false, disabled = false, serial = 0;
  let retryAfterRelease = false, retried = false;

  function finish(job, value = null, error) {
    if (!job || job.done) return;
    job.done = true;
    job.signal?.removeEventListener('abort', job.abort);
    if (error) job.reject(error);
    else job.resolve(value);
  }
  function stopWorker() {
    clearTimeout(timer);
    if (!worker) return;
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    worker = null;
  }
  function failed() {
    stopWorker();
    disabled = true;
    if (running && !running.done) waiting = running;
    running = null;
    // Coalesce a last change of selection before a synchronous fallback.
    queueMicrotask(pump);
  }
  // A busy tab can delay one worker beyond the deadline. Resolve that
  // selection locally and allow one fresh start on a later visit only.
  function timedOut() {
    retryAfterRelease = !retried;
    failed();
  }
  function startWorker() {
    try {
      const current = workerFactory?.();
      if (!current) return false;
      worker = current;
      current.onerror = event => {
        event.preventDefault?.();
        if (worker === current) failed();
      };
      current.onmessageerror = () => { if (worker === current) failed(); };
      current.onmessage = ({ data }) => {
        if (worker !== current || !running || closed) return;
        if (!Number.isSafeInteger(data?.id)) { failed(); return; }
        if (data.id !== running.id) return;
        if (!running.done && !isGalaxyField(running.record, data.field, options)) {
          failed();
          return;
        }
        clearTimeout(timer);
        finish(running, data.field);
        running = null;
        pump();
      };
      return true;
    } catch {
      stopWorker();
      return false;
    }
  }
  function pump() {
    if (closed || running || !waiting) return;
    const job = waiting;
    waiting = null;
    if (job.done) return;
    if (!worker && !disabled) disabled = !startWorker();
    if (!worker) {
      try {
        fallback ??= createGalaxyFieldBuilder();
        finish(job, fallback(job.record, options));
      } catch (error) { finish(job, null, error); }
      return;
    }
    running = job;
    timer = setTimeout(timedOut, timeoutMs);
    try {
      worker.postMessage({ id: job.id, record: job.record, options });
    } catch { failed(); }
  }
  function cancel() {
    finish(waiting);
    waiting = null;
    finish(running);
  }
  function prepare(record, { signal } = {}) {
    if (closed || signal?.aborted) return Promise.resolve(null);
    // Copy only the five primitive inputs. Never transfer an application
    // object, its catalogue, accessors or any camera transforms.
    const { seed, type = null, early = null, thickness = null, family = null } = record;
    const copy = { seed, type, early, thickness, family };
    galaxyParameters(copy);
    cancel();
    return new Promise((resolve, reject) => {
      const job = { id: ++serial, record: copy, signal, resolve, reject, done: false };
      job.abort = () => {
        if (waiting === job) waiting = null;
        finish(job);
      };
      signal?.addEventListener('abort', job.abort, { once: true });
      waiting = job;
      queueMicrotask(pump);
    });
  }
  function release() {
    cancel();
    stopWorker();
    running = fallback = null;
    if (!closed && retryAfterRelease) {
      retried = true;
      retryAfterRelease = disabled = false;
    }
  }
  function dispose() {
    if (closed) return;
    closed = true;
    release();
  }
  return {
    prepare, cancel, release, dispose,
    get pending() { return !!waiting || !!running && !running.done; }
  };
}
