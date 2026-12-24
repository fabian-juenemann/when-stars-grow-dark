// What a camera can see of a scene, for the caption of a saved picture. Every
// credit and every subject passes the same tests here: the frame, the side of the
// camera, the globes in between and the light. All distances are in world space.
import * as T from 'three';

// Light below FAINT changes no step of an 8-bit picture, even on black. A body
// names the picture only if it is brighter than CLEAR.
export const FAINT = .00015, CLEAR = .05;
const SOLID = .99; // A globe that still fades in hides nothing.
const FLAT = .99;  // The triangles of a globe lie a little inside its radius.

const eyeOf = camera => new T.Vector3().setFromMatrixPosition(camera.matrixWorld);
const everywhere = () => new T.Sphere(undefined, Infinity);
// A glow that ignores depth lies above every globe. Three.js calls it depthTest.
const over = object => [object.material].flat().some(material => material?.depthTest === false);

// Whether an object has anything to draw, by the rule of the renderer.
export const drawable = (object, camera) => (object.isMesh || object.isLine || object.isPoints || object.isSprite)
  && object.layers.test(camera.layers) && object.count !== 0 && object.geometry.drawRange.count !== 0
  && [object.material].flat().some(material => material.visible && !(material.transparent && material.opacity <= FAINT));

// The balls that hold what one object draws for a layer. The renderer never leaves
// out an object without frustumCulled. Then the layer says where it stands, in balls
// of its own or around the centre with its radius, or the word still says that the
// geometry tells it, for the whole layer or in userData for one object.
// Without a word it counts as everywhere. The tests allow that only for a few.
export function ballsOf(object, layer) {
  if (layer.balls) return layer.balls;
  if (object.isSprite) return [object.frustumCulled ? new T.Sphere(undefined, Math.SQRT1_2 + Math.hypot(object.center.x - .5, object.center.y - .5)).applyMatrix4(object.matrixWorld) : everywhere()];
  if (!object.frustumCulled && !layer.still && !object.userData.still) return [layer.radius > 0 ? new T.Sphere(layer.centre, 1.25 * layer.radius) : everywhere()];
  const owner = object.boundingSphere === undefined ? object.geometry : object;
  // The positions of an instanced geometry are one copy, often a unit circle. Only who built it knows how far all of them reach.
  if (!owner.boundingSphere && owner.isInstancedBufferGeometry) return [everywhere()];
  if (!owner.boundingSphere) owner.computeBoundingSphere();
  return [owner.boundingSphere.clone().applyMatrix4(object.matrixWorld)];
}

// A view that holds none of many thousand points would cost a look at each of them. So they are
// sorted once into the cells of a grid, and a cell beside the frame is passed over as a whole.
// PART points take a few milliseconds, so that sorting holds no picture back.
const MANY = 4000, PART = 50000, SIDE = 12, CELLS = SIDE ** 3, sorted = new WeakMap();
function cellsOf(points, rest, low, from, to) {
  const { array, stride = points.itemSize, version } = points.data ?? points, first = (points.offset ?? 0) + from * stride, key = [from, to, low].join();
  let known = sorted.get(points);
  if (!known || known.version !== version) sorted.set(points, known = { version, parts: new Map() });
  if (known.parts.has(key)) return known.parts.get(key);
  const n = to - from, cell = new Uint16Array(n), size = new Uint32Array(CELLS), wide = [1, SIDE, SIDE * SIDE];
  const boxes = [0, 1, 2].map(axis => {
    let least = Infinity, most = -Infinity;
    for (let i = 0, k = first + axis; i < n; i++, k += stride) { const v = array[k]; if (v < least) least = v; if (v > most) most = v; }
    const step = SIDE / Math.max(most - least, 1e-30), part = wide[axis];
    for (let i = 0, k = first + axis; i < n; i++, k += stride) cell[i] += part * Math.min(SIDE - 1, (array[k] - least) * step | 0);
    return { low: new Float64Array(CELLS).fill(Infinity), high: new Float64Array(CELLS).fill(-Infinity) };
  });
  for (let i = 0; i < n; i++) size[cell[i]]++;
  boxes.forEach(({ low, high }, axis) => {
    for (let i = 0, k = first + axis; i < n; i++, k += stride) { const c = cell[i], v = array[k]; if (v < low[c]) low[c] = v; if (v > high[c]) high[c] = v; }
  });
  const slack = new Float64Array(CELLS), order = new Uint32Array(n), next = new Uint32Array(CELLS), cells = [], unit = points.normalized ? T.MathUtils.denormalize(1, array) : 1;
  if (rest) for (let i = 0; i < n; i++) slack[cell[i]] = Math.max(slack[cell[i]], Math.abs(rest.getX(from + i)), Math.abs(rest.getY(from + i)), Math.abs(rest.getZ(from + i)));
  // The points of each cell side by side.
  for (let c = 1; c < CELLS; c++) next[c] = next[c - 1] + size[c - 1];
  for (let c = 0; c < CELLS; c++) if (size[c]) cells.push({ list: order.subarray(next[c], next[c] + size[c]), slack: slack[c],
    middle: boxes.map(({ low, high }) => unit * (low[c] + high[c]) / 2), half: boxes.map(({ low, high }) => unit * (high[c] - low[c]) / 2) });
  for (let i = 0; i < n; i++) order[next[cell[i]]++] = from + i;
  known.parts.set(key, cells);
  return cells;
}
/** Sorts the points of a survey part by part while it loads. A look that comes earlier sorts what it needs. */
export async function sortPoints({ geometry: { attributes: { position } } }, from = 0, to = position.count) {
  if (to - from >= MANY) for (let i = from; i < to; i += PART) {
    cellsOf(position, undefined, undefined, i, Math.min(to, i + PART));
    await new Promise(done => setTimeout(done));
  }
}

// Whether one of the points that an object draws is in the frame. A layer of many points
// asks this, since the ball around all of them says nothing about the gaps between them.
// The graphics card drops a point before the near or behind the far plane, and a shader
// what is closer than nearest.
// edge leaves room for the size of a point, low names the second half of a position in
// double precision, and drawn(i, at) leaves out what the shader does not draw. wanted(i)
// asks first, before the place of a point is worked out.
export function pointInFrame(camera, { geometry: { attributes, drawRange }, matrixWorld }, { from = 0, to = Infinity, scale = 1, edge = 1.06, nearest = 0, low, drawn, wanted } = {}) {
  const points = attributes.position, rest = attributes[low], at = new T.Vector3();
  const e = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(matrixWorld).elements;
  const last = Math.min(to, points.count), start = Math.max(from, drawRange.start), end = Math.min(last, drawRange.start + drawRange.count);
  const meets = i => {
    if (wanted && !wanted(i)) return false;
    at.fromBufferAttribute(points, i).multiplyScalar(scale);
    if (rest) { at.x += rest.getX(i); at.y += rest.getY(i); at.z += rest.getZ(i); }
    const { x, y, z } = at, away = e[3] * x + e[7] * y + e[11] * z + e[15], w = edge * away;
    return away > nearest && Math.abs(e[2] * x + e[6] * y + e[10] * z + e[14]) <= away && Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) <= w && Math.abs(e[1] * x + e[5] * y + e[9] * z + e[13]) <= w && (!drawn || drawn(i, at));
  };
  if (end - start < MANY) { for (let i = start; i < end; i++) if (meets(i)) return true; return false; }
  // The sides of what the camera sees, with the near and the far plane. A point is inside where all of them are above zero.
  const sides = [[edge, 1, 0, 0], [edge, -1, 0, 0], [edge, 0, 1, 0], [edge, 0, -1, 0], [1, 0, 0, 1], [1, 0, 0, -1], [1, 0, 0, 0]]
    .map(([away, x, y, z], i) => [0, 4, 8, 12].map(k => away * e[k + 3] - x * e[k] - y * e[k + 1] - z * e[k + 2] - (i === 6 && k === 12 ? nearest : 0))), all = !drawn && !wanted && start === from && end === last;
  const holds = ({ list, slack, middle, half }) => {
    let whole = all;
    for (const [a, b, c, d] of sides) {
      const mean = scale * (a * middle[0] + b * middle[1] + c * middle[2]) + d;
      const room = Math.abs(a) * (scale * half[0] + slack) + Math.abs(b) * (scale * half[1] + slack) + Math.abs(c) * (scale * half[2] + slack);
      if (mean + room < 0) return false;
      whole &&= mean >= room;
    }
    return whole || list.some(i => i >= start && i < end && meets(i));
  };
  for (let i = from; i < last; i += PART) if (cellsOf(points, rest, low, i, Math.min(last, i + PART)).some(holds)) return true;
  return false;
}

// A globe seen from the eye. Space is stretched along the axis until a flattened
// planet is a ball. Straight lines stay straight, so what is hidden stays hidden.
function globeAt({ centre, axis, radius, flatten = 1 }, eye, size = 1) {
  const long = 1 / flatten, stretch = v => v.addScaledVector(axis, (long - 1) * v.dot(axis));
  const to = stretch(centre.clone().sub(eye)), R = radius * size;
  return { to, R, long, stretch, away: to.length(), gap: to.lengthSq() - R * R };
}
const globesIn = (layers, eye, size) => layers.filter(layer => layer.radius > 0 && !layer.open && layer.light > SOLID)
  .map(layer => Object.assign(globeAt(layer, eye, size), { layer }));

// The planes through the eye that touch the globe leave a cone behind it. A ball
// is hidden if it lies inside all of them and further away than the globe.
const TURNS = Array.from({ length: 96 }, (_, k) => [Math.cos(k * Math.PI / 48), Math.sin(k * Math.PI / 48)]);
function hides({ to, R, long, stretch, away, gap }, { center, radius }, eye) {
  if (!(gap > 0)) return false;
  const c = stretch(center.clone().sub(eye)), n = new T.Vector3();
  if (!(c.length() - radius * Math.max(1, long) >= Math.sqrt(gap))) return false;
  const ahead = to.clone().divideScalar(away), sin = R / away, cos = Math.sqrt(gap) / away;
  const u = new T.Vector3(Math.abs(ahead.x) < .7 ? 1 : 0, Math.abs(ahead.x) < .7 ? 0 : 1, 0).cross(ahead).normalize(), w = ahead.clone().cross(u);
  return TURNS.every(([x, y]) => {
    n.copy(ahead).multiplyScalar(-sin).addScaledVector(u, cos * x).addScaledVector(w, cos * y);
    return n.dot(c) + radius * stretch(n).length() <= 0;
  });
}

// How far a line of sight runs until it meets the globe. From inside it meets nothing.
const ray = new T.Vector3();
function reach({ to, stretch, gap }, sight) {
  if (!(gap > 0)) return Infinity;
  const a = stretch(ray.copy(sight)).lengthSq(), b = ray.dot(to), d = b * b - a * gap;
  return b > 0 && d >= 0 ? (b - Math.sqrt(d)) / a : Infinity;
}
const inFrame = p => Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const GRID = Array.from({ length: 41 * 25 }, (_, k) => [(k % 41) / 20 - 1, Math.floor(k / 41) / 12 - 1]);
const DOTS = Array.from({ length: 480 }, (_, k) => {
  const y = 1 - (2 * k + 1) / 480, r = Math.sqrt(1 - y * y), turn = k * Math.PI * (3 - Math.sqrt(5));
  return new T.Vector3(r * Math.cos(turn), y, r * Math.sin(turn));
});
// The line of sight through one point of the picture.
const sightAt = ([x, y], camera, eye) => new T.Vector3(x, y, .5).unproject(camera).sub(eye);

// What one camera sees of these layers.
export function sightOf(layers, camera) {
  const eye = eyeOf(camera), globes = globesIn(layers, eye, FLAT), full = globesIn(layers, eye);
  const view = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  return {
    // Whether one of these objects can add light to the picture. If in doubt, yes.
    // What is far, like the sky, goes only behind a globe that fills the whole frame.
    adds: (layer, objects) => layer.light > FAINT && !(layer.far && globes.some(globe => CORNERS.every(corner => reach(globe, sightAt(corner, camera, eye)) < Infinity)))
      && objects.some(object => ballsOf(object, layer).some(ball => view.intersectsSphere(ball)
        && (over(object) || !globes.some(globe => globe.layer !== layer && hides(globe, ball, eye))))),
    // Whether the body itself is in the picture and no globe stands before it. Lines
    // of sight to points all over it find a small body, those through the whole
    // picture find a large one. If in doubt, no. An open body without a shape of its
    // own, such as a spacecraft, counts with its inner half.
    shows(layer) {
      if (!(layer.light > CLEAR && globeAt(layer, eye).gap > 0)) return false;
      const body = globeAt(layer, eye, layer.open && !layer.flatten ? .5 : 1), others = full.filter(globe => globe.layer !== layer), p = new T.Vector3();
      const met = sight => { const far = reach(body, sight); return far < Infinity && !others.some(globe => reach(globe, sight) < far); };
      return GRID.some(at => met(sightAt(at, camera, eye))) || DOTS.some(dot => {
        p.copy(dot).multiplyScalar(body.R).addScaledVector(layer.axis, body.R * dot.dot(layer.axis) * (1 / body.long - 1)).add(layer.centre);
        const sight = p.clone().sub(eye);
        return p.applyMatrix4(camera.matrixWorldInverse).z < 0 && inFrame(p.applyMatrix4(camera.projectionMatrix)) && met(sight);
      });
    },
    // The camera is inside the body.
    inside: layer => globeAt(layer, eye).gap <= 0,
    // The size of a body against its distance.
    size: layer => layer.radius / layer.centre.distanceTo(eye)
  };
}
