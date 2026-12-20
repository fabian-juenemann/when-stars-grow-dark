// One module worker per preload. Both seeded generators are CPU-only.
import { createFilamentField } from '/saltkit/engine/filament-field.js';
import { paintGalaxy } from './galaxy-atlas.js';

self.onmessageerror = () => self.close();
self.onmessage = ({ data: jobs }) => {
  try {
    for (const { spec, size, filaments } of jobs) {
      if (filaments) {
        const field = createFilamentField(filaments);
        self.postMessage({ field }, [field.position.buffer, field.light.buffer]);
        continue;
      }
      const pixels = paintGalaxy(spec, size);
      self.postMessage({ id: spec.id, pixels }, [pixels.buffer]);
    }
  } finally {
    self.close();
  }
};
