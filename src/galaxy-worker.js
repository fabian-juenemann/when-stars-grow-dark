import { createGalaxyFieldBuilder } from '/saltkit/engine/galaxy-field.js';

const build = createGalaxyFieldBuilder();
self.onmessage = ({ data: { id, record, options } }) => {
  const field = build(record, options);
  self.postMessage({ id, field }, [field.pixels.buffer, field.position.buffer, field.light.buffer]);
};
