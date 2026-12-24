// Whether a body meets the view of a camera, with the edges and corners of the view.
import { Matrix4 } from 'three';

// The least value of a convex function by golden section, or the first one below 0.
function least(f, low, high) {
  const part = .6180339887498949;
  let a = high - part * (high - low), b = low + part * (high - low), left = f(a), right = f(b);
  for (let i = 0; i < 32 && left >= 0 && right >= 0; i++) {
    if (left < right) { high = b; b = a; right = left; a = high - part * (high - low); left = f(a); }
    else { low = a; a = b; left = right; b = low + part * (high - low); right = f(b); }
  }
  return Math.min(left, right);
}

// A convex body is outside when it lies wholly beyond a plane that leaves the view
// on the other side. These are the sides of the view and, for a body beside an edge
// or a corner, every plane between them. Those pass through the camera, so a camera
// inside the body always sees it. The frame gives the body its place, and the reach
// is how far it extends along a direction of that frame.
const clip = new Matrix4();
export function meetsView(camera, frame, reach) {
  const e = clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(frame).elements;
  let centred = true;
  for (let k = 0; k < 3; k++) for (let s = -1; s < 2; s += 2) {
    const d = e[15] + s * e[12 + k];
    if (d + reach(e[3] + s * e[k], e[7] + s * e[4 + k], e[11] + s * e[8 + k]) < 0) return false;
    if (d < 0) centred = false;
  }
  if (centred) return true;
  return least(u => least(v => e[15] + u * e[12] + v * e[13] +
    reach(e[3] + u * e[0] + v * e[1], e[7] + u * e[4] + v * e[5], e[11] + u * e[8] + v * e[9]),
  Math.abs(u) - 1, 1 - Math.abs(u)), -1, 1) >= 0;
}

const place = new Matrix4();
export function sphereMeetsView(camera, { center, radius }) {
  return meetsView(camera, place.makeTranslation(center), (x, y, z) => radius * Math.hypot(x, y, z));
}
