// One module worker per preload. The filament field and the painted fallback are CPU-only.
import { createFilamentField } from '/saltkit/engine/filament-field.js';
import { paintGalaxy } from './galaxy-atlas.js';
import { loadNeighbourMap, neighbourAtlas, neighbourStars } from './neighbour-maps.js';

// Each galaxy leaves as soon as its own file is in, and nothing of the full map stays here.
async function deliver({ spec, size, share, map }) {
  const file = await loadNeighbourMap(map).catch(() => null);
  const pixels = file ? neighbourAtlas(file, size) : paintGalaxy(spec, size);
  const catalogue = file ? neighbourStars(file, spec, share) : null;
  self.postMessage({ id: spec.id, pixels, catalogue },
    catalogue ? [pixels.buffer, catalogue.position.buffer, catalogue.light.buffer] : [pixels.buffer]);
}

self.onmessageerror = () => self.close();
self.onmessage = async ({ data: jobs }) => {
  try {
    // Ask for all maps first. They travel while this thread builds the field, which is always the first answer.
    const galaxies = jobs.filter(job => job.spec).map(deliver);
    for (const { filaments } of jobs) {
      if (!filaments) continue;
      const field = createFilamentField(filaments);
      self.postMessage({ field }, [field.position.buffer, field.light.buffer]);
    }
    await Promise.all(galaxies);
  } catch {
    self.postMessage(null);   // The page stops waiting for this worker.
  } finally {
    self.close();
  }
};
