// A still picture is the mean of several frames, each moved by a part of a pixel. The
// projection of the camera carries that shift. A shader that fills the screen computes its
// own lines of sight and would stay in place, so its edges would keep their stairs. It adds
// the shift itself.
import { Vector2 } from 'three';

export const pixelShift = { value: new Vector2() };
let lens = null;
// Without a pass nothing is shifted.
export function shiftWith(pass) {
  lens = pass;
  if (!pass) pixelShift.value.set(0, 0);
}

// The shift is known only when the frame begins, after every update of the scene.
export function followShift(mesh) {
  mesh.material.uniforms.uShift = pixelShift;
  mesh.onBeforeRender = () => {
    if (lens) pixelShift.value.set(2 * lens.jitter.x / lens.view.x, 2 * lens.jitter.y / lens.view.y);
  };
}
