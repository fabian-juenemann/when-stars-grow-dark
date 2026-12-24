// One rule for every download that the page can do without. Each request has a
// cancel signal of its own, so asking again never waits for a silent one.
//
// optionalAsset() is for an image or a model. The view opens with a stand-in, no
// arrival waits for the asset longer than a short time, and it takes its place
// whenever it comes. A failed request gets one more chance after a short pause.
// After that only a visitor asks again.
//
// attempt() is one bounded try at data that a scene or a dialog waits for. After
// the deadline something else stands in or a button offers the next try.
import * as T from 'three';
import { IMAGE_LIMIT } from './evidence-class.js';

// Milliseconds that an arrival waits for the images of its destination.
export const ARRIVAL_LIMIT = 4000;
const RETRY_PAUSE = 2500;

/** Wait for some work, but never longer than the given time. */
export function within(work, ms) {
  let timer;
  return Promise.race([work, new Promise(resolve => { timer = setTimeout(resolve, ms); })])
    .finally(() => clearTimeout(timer));
}

/**
 * One try at a download. It ends with the answer, or it fails with the request,
 * with the scene that closes, or after `ms`. A try that is given up aborts its
 * request, and an answer that still arrives goes to `drop`. The next try is new.
 */
export function attempt(ask, { ms = IMAGE_LIMIT, closing, drop } = {}) {
  const request = new AbortController();
  return new Promise((resolve, reject) => {
    let open = true;
    const end = (settle, value) => {
      if (!open) return;
      open = false;
      clearTimeout(timer);
      closing?.removeEventListener('abort', close);
      settle(value);
    };
    const giveUp = reason => { end(reject, reason); request.abort(reason); };
    const close = () => giveUp(closing.reason);
    const timer = setTimeout(giveUp, ms, Error(`No answer within ${ms / 1000} s`));
    if (closing?.aborted) return close();
    closing?.addEventListener('abort', close, { once: true });
    new Promise(answer => answer(ask(request.signal)))
      .then(value => { if (open) end(resolve, value); else drop?.(value); }, error => end(reject, error));
  });
}

/** Request a second source when the first one fails, but not after a cancel. */
export const either = (first, second) => async signal => {
  try { return await first(signal); }
  catch (error) { if (signal.aborted) throw error; }
  return second(signal);
};

/** Give a failed request one more chance after a short pause, but not after a cancel. */
export const twice = request => async signal => {
  try { return await request(signal); }
  catch (error) { if (signal.aborted) throw error; }
  let wake;
  await within(new Promise(resolve => { wake = resolve; signal.addEventListener('abort', wake, { once: true }); }), RETRY_PAUSE);
  signal.removeEventListener('abort', wake);
  signal.throwIfAborted();
  return request(signal);
};

/** Fetch an image file for a texture. The loader of three.js has no way to cancel a request. */
export async function loadTexture(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error('Image fetch ' + response.status + ' for ' + url);
  const local = URL.createObjectURL(await response.blob());
  try { return await new T.TextureLoader().loadAsync(local); }
  finally { URL.revokeObjectURL(local); }
}

/** One texel in a plain colour, the stand-in for an image. The list `owned` disposes it later. */
export function plainMap(hex, owned) {
  const c = new T.Color(hex);
  const pixels = Uint8Array.of(Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255);
  const map = new T.DataTexture(pixels, 1, 1);
  map.needsUpdate = true;
  owned.push(map);
  return map;
}

/**
 * `request(signal)` fetches the asset. `use(value)` puts it in the place of the
 * stand-in. `discard(value)` gives back a value that nobody uses any more.
 */
export function optionalAsset({ request, use = () => {}, discard = () => {} }) {
  let state = 'idle', value = null, due = 0, attempt = null, waiting = null, missed = false;

  function settle(next, result) {
    state = next;
    value = result;
    missed = next === 'failed';
    attempt = null;
    const { resolve } = waiting;
    waiting = null;
    resolve(result);
  }
  async function run(mine) {
    let result = null;
    try {
      result = await request(mine.signal) ?? null;
      if (attempt !== mine) { if (result) discard(result); return; }
      if (result) use(result);
    } catch (error) {
      // It arrived, but its place refused it.
      if (result) discard(result);
      if (attempt !== mine) return;
      console.warn('An image or model did not load.', error?.message ?? error);
      result = null;
    }
    settle(result ? 'ready' : 'failed', result);
  }
  function start() {
    if (attempt) missed = true;
    attempt?.abort();
    attempt = new AbortController();
    state = 'loading';
    due = performance.now() + IMAGE_LIMIT;
    if (!waiting) {
      waiting = {};
      waiting.promise = new Promise(resolve => { waiting.resolve = resolve; });
    }
    // A request that fails at once settles the asset before run() returns.
    const { promise } = waiting;
    void run(attempt);
    return promise;
  }

  const asset = {
    /** 'ready', 'loading', 'failed' or, past the time limit, 'stalled'. */
    get state() {
      if (state === 'idle') return 'loading';
      return state === 'loading' && performance.now() >= due ? 'stalled' : state;
    },
    get asked() { return state !== 'idle'; },
    /** A request has failed or stalled, and nothing has come since. */
    get missed() { return missed || asset.state === 'stalled'; },
    get value() { return value; },
    /** Request it once, for example on every frame near an object. */
    want() { if (state === 'idle') start(); },
    /** Request it for a visitor. After a failure or a long silence this starts anew. */
    ask() {
      if (state === 'ready') return Promise.resolve(value);
      return state === 'loading' && asset.state !== 'stalled' ? waiting.promise : start();
    },
    /** Cancel the request or give the asset back. It can be requested again. */
    forget() {
      const silent = attempt, unused = value;
      attempt = value = null;
      state = 'idle';
      missed = false;
      waiting?.resolve(null);
      waiting = null;
      silent?.abort();
      if (unused) discard(unused);
    }
  };
  return asset;
}

/**
 * Ask on the way to an object. The arrival waits for the first request only. An
 * asset that has failed or stalled before comes behind the flight, if it comes.
 */
export function askForArrival(asset) {
  const again = asset.missed, work = asset.ask();
  return again ? null : work;
}
