// "How do we know?" for the picture on screen. Every layer states its class and its
// source where it is built (proof-sources.js). Nothing here knows a single layer: a new
// one appears in the panel at the edge as soon as it says what it is.
import * as T from 'three';
import { partsIn } from './picture-caption.js';
import { sightOf } from './picture-sight.js';
import { CLASSES } from './proof-sources.js';

const LISTED = 4, NOTES = 2, SOURCES = 4;
// Nobody finds a body less than three pixels wide, so it is not worth a word. Its radius
// against half the height of the picture. A layer with a soft edge asks for more with least.
const DOT = .003;
// A class with a body of at least this share of the largest one in the picture can stand for
// itself, and so can stars that are counted. A sky behind a planet or a few thin lines cannot:
// the picture would be nearly black without the rest. See proof-mode.js.
// Where no body reaches SHAPE, about an eighth of the height of the picture, there is none to keep
// readable, as in a view of the whole Milky Way.
const SHARE = 1 / 4, SHAPE = .05;
const unique = (items, key) => [...new Map(items.map(item => [key(item), item]).reverse()).values()].reverse();
export const and = words => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words.at(-1);

// The largest part of a layer against its distance. What surrounds the camera has no size.
const ball = new T.Sphere(), eye = new T.Vector3();
const spread = objects => Math.max(0, ...objects.map(({ geometry, matrixWorld, frustumCulled }) => {
  // The renderer measures a shape before it draws it for the first time, and this may come earlier.
  if (geometry && !geometry.boundingSphere && frustumCulled) geometry.computeBoundingSphere();
  if (!geometry?.boundingSphere) return 0;
  const { center, radius } = ball.copy(geometry.boundingSphere).applyMatrix4(matrixWorld), away = center.distanceTo(eye);
  return away > radius ? radius / away : 0;
}));

// A part without a radius of its own is as large as its mesh, if the renderer trusts that size too.
const solid = object => object.isMesh && !object.isInstancedMesh && object.frustumCulled;

// A mesh can also draw the points above it as triangles (point-triangles.js of the engine). It is no body then.
const shaped = object => object.isMesh && !object.isInstancedMesh && !object.parent?.isPoints;

// The names of a class: one word for more than two of a kind, and no endless list.
function listOf(proofs) {
  const names = [];
  for (const { what, many } of proofs) {
    const kind = many && new Set(proofs.filter(proof => proof.many === many).map(proof => proof.what)).size;
    names.push(kind > 2 ? `${kind} ${many}` : what);
  }
  const said = [...new Set(names)];
  return said.length > LISTED + 1 ? [...said.slice(0, LISTED), 'more'] : said;
}

// What a visitor should not miss: that the images on the globes are real and where they have gaps, then the notes of the layers.
function notesOf(proofs) {
  const worn = proofs.filter(proof => proof.images), globes = new Set(worn.map(proof => proof.what)), filled = [...new Set(worn.filter(proof => proof.filled && !/filled in/.test(proof.note)).map(proof => proof.filled))];
  const gaps = filled.length ? `, with unseen parts of ${filled.length > 2 ? filled.length + ' bodies' : and(filled)} filled in` : '';
  const real = worn.length && `Real ${and([...new Set(worn.flatMap(proof => proof.images))])} images on ${globes.size > 1 ? 'modelled globes' : 'a modelled globe'} in simulated light${gaps}.`;
  return [...new Set([real, ...proofs.map(proof => proof.note)].filter(Boolean))].slice(0, NOTES);
}

// Which stars these are. Layers of one selection share a line, and the largest number of a kind counts.
export function starsOf(proofs) {
  const stated = proofs.filter(proof => proof.stars), groups = new Map(), also = new Set();
  for (const { stars } of stated) {
    if (stars.also) also.add(stars.also);
    if (!stars.name) continue;
    const group = groups.get(stars.name) ?? groups.set(stars.name, { parts: new Map(), rules: new Set() }).get(stars.name);
    for (const [number, word] of stars.parts ?? []) group.parts.set(word, Math.max(group.parts.get(word) ?? 0, number));
    if (stars.rule) group.rules.add(stars.rule);
  }
  const lines = [...groups].map(([name, { parts, rules }]) => `${name}: ${[...[...parts].sort((a, b) => b[1] - a[1])
    .map(([word, number]) => `${number.toLocaleString('en-GB')} ${word}`), ...rules].join(', ')}.`);
  lines.push(...also);
  if (stated.some(proof => proof.stars.made)) lines.push(lines.length ? 'All other stars here are generated.' : 'The stars here are generated.');
  return lines.join(' ');
}

/**
 * What this camera sees, sorted by how it is known. classes holds only those that are in
 * the picture: { is, name, sentence, notes, from, slight }. stars names the selection of stars.
 * slight is true if a class alone would leave a nearly black picture. Who needs classesOf as
 * well can look at the scene once and hand the parts to both.
 */
export function proofOf(scene, camera, parts = partsIn(scene, camera, true)) {
  const layers = [...parts.keys()], sight = sightOf(layers, camera);
  const sizes = new Map(), tall = camera.projectionMatrix.elements[5];
  const dot = layer => sizes.get(layer) > 0 && sizes.get(layer) * tall < (layer.least ?? DOT) && (layer.radius > 0 || parts.get(layer).every(solid));
  eye.setFromMatrixPosition(camera.matrixWorld);
  for (const [layer, objects] of parts) if (layer.proof) sizes.set(layer, layer.radius > 0 ? sight.size(layer) : spread(objects));
  // An unseen layer is drawn and steps back with its class, but nobody finds it: a galaxy behind the disc of the Milky Way.
  const shown = layers.filter(layer => layer.proof && !layer.unseen && !dot(layer) && sight.adds(layer, parts.get(layer)));
  const proofs = shown.sort((a, b) => !!a.proof.back - !!b.proof.back || sizes.get(b) - sizes.get(a)).map(layer => layer.proof);
  // What surrounds the camera is a place and no body. Nor are points and thin lines, whatever room they span.
  const bodies = shown.filter(layer => sizes.get(layer) < 1 && !layer.thin && (layer.radius > 0 || parts.get(layer).some(shaped)));
  const largest = among => Math.max(0, ...among.map(layer => sizes.get(layer))), all = largest(bodies);
  // The sky behind is never enough, also where the lens of a black hole fills the whole picture and has no size.
  const slight = is => { const front = proofs.filter(proof => !proof.back), mine = front.filter(proof => proof.is === is);
    return mine.length ? all >= SHAPE && !mine.some(({ stars }) => stars?.name) && largest(bodies.filter(({ proof }) => proof.is === is)) < SHARE * all : front.length > 0; };
  return {
    stars: starsOf(proofs),
    classes: Object.entries(CLASSES).map(([is, { name, means }]) => {
      const mine = proofs.filter(proof => proof.is === is);
      return mine.length && { is, name, sentence: `${means}: ${and(listOf(mine))}.`, notes: notesOf(mine),
        from: unique(mine.flatMap(proof => proof.from), source => source.label).slice(0, SOURCES), slight: slight(is) };
    }).filter(Boolean)
  };
}

/** The class of every object that is drawn, for Recede. What makes no statement is left out and keeps its light. */
export function classesOf(scene, camera, parts = partsIn(scene, camera, true)) {
  const classes = new Map();
  for (const [layer, objects] of parts) if (layer.proof) {
    for (const object of objects) if (!classes.has(object)) classes.set(object, layer.proof.is);
  }
  return classes;
}
