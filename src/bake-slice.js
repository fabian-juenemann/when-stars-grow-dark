// Cooperative CPU baking for procedural textures.
// A baker is a generator function that fills a typed array and yields every few rows. The
// background path (prebake) runs it across macrotasks with a small time budget per slice, so
// generating e.g. a 512x512 galaxy texture never blocks a film frame. The synchronous path
// (takeBaked without a prebaked result) drains the same generator in one go, so the pixels are
// bit-identical either way.

const baked = new Map();
const pending = new Map();

const nextTask = () => new Promise(resolve => setTimeout(resolve, 0));

export function drainBake(gen) {
  let r = gen.next();
  while (!r.done) r = gen.next();
  return r.value;
}

/** Run a baker with a pause for the page after every `budgetMs`. Resolves with its result. */
export async function bakeInSlices(gen, budgetMs = 5) {
  let sliceStart = performance.now();
  let r = gen.next();
  while (!r.done) {
    if (performance.now() - sliceStart > budgetMs) {
      await nextTask();
      sliceStart = performance.now();
    }
    r = gen.next();
  }
  return r.value;
}

/**
 * Bake `key` in the background in slices of about `budgetMs`. Resolves when the result is cached.
 * Safe to call repeatedly; a second call for the same key joins the running bake.
 */
export function prebake(key, makeGen, budgetMs = 5) {
  if (baked.has(key)) return Promise.resolve();
  if (pending.has(key)) return pending.get(key);
  const job = (async () => {
    baked.set(key, await bakeInSlices(makeGen(), budgetMs));
  })().finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

/** Return the prebaked result for `key` (and release it), or bake it synchronously right now. */
export function takeBaked(key, makeGen) {
  if (baked.has(key)) {
    const value = baked.get(key);
    baked.delete(key);
    return value;
  }
  return drainBake(makeGen());
}
