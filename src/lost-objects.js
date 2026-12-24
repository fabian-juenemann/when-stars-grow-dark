// A browser may take the graphics context away and give it back empty. three.js then builds everything again, but a picture that it had made
// before still asks the new context to delete what went with the old one. The browser answers each such call with an error.
const KINDS = ['Texture', 'Framebuffer', 'Renderbuffer', 'Buffer', 'VertexArray'];

/** From the first restored context on, gl deletes only what belongs to it. */
export function forgetLostObjects(canvas, gl) {
  canvas.addEventListener('webglcontextrestored', () => {
    for (const kind of KINDS) {
      const remove = gl['delete' + kind];
      gl['delete' + kind] = object => { if (gl['is' + kind](object)) remove.call(gl, object); };
    }
  }, { once: true });
}
