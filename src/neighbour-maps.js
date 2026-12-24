// Measured maps of the four large neighbours: old light, young stars, dust and glow in the plane of each galaxy,
// and the brightest member stars. scripts/pack-neighbours.mjs makes the files. LOCAL-GROUP.md lists the sources.
// The place on the sky is measured. The depth behind it follows from an adopted plane and is a reconstruction.
import { random } from '/saltkit/engine/math.js';

export const NEIGHBOUR_MAPS = Object.freeze({
  LMC: { file: 'galaxies/lmc.bin', bytes: 336180, sha256: '5b3e4558b683faaeadb2a19346063237c91d5ca65b9a8eedc23b449cde092208', stars: 17600, faintest: [14.8, 14.2] },
  SMC: { file: 'galaxies/smc.bin', bytes: 191479, sha256: '323e8e4fae8608922195f4dce0eb624a3d3b83ee01fefca562919fdc7d6eb9c5', stars: 15000, faintest: [15.7, 15.2] },
  M31: { file: 'galaxies/m31.bin', bytes: 507478, sha256: '3955d5a49542ef139467c88de427e5f4bbf4df6a006c8f7b9c0a0dd18ee9a446', stars: 21900, faintest: [21.0, 20.3] },
  M33: { file: 'galaxies/m33.bin', bytes: 366217, sha256: 'f8d16eaa82bad7a32ed79688191ab7645de7e473f1fff8b0762e3ce808e4c552', stars: 16800, faintest: [20.9, 20.1] }
});

/**
 * Fetch and check one file of a neighbour. Works in a worker and on the page.
 * A slow line has all the time it needs. The request ends after `quiet` milliseconds without a single byte.
 */
export async function loadNeighbourMap({ url, bytes, sha256 }, { quiet = 30000 } = {}) {
  const request = new AbortController(), data = new Uint8Array(bytes);
  let timer, n = 0;
  const wait = () => { clearTimeout(timer); timer = setTimeout(() => request.abort(Error('Neighbour map stalled')), quiet); };
  try {
    wait();
    const response = await fetch(url, { signal: request.signal });
    if (!response.ok) throw Error('Neighbour map unavailable');
    const reader = response.body.getReader();
    for (;;) {
      wait();
      const { done, value } = await reader.read();
      if (done) break;
      if (n + value.length > bytes) throw Error('Unexpected size of a neighbour map');
      data.set(value, n); n += value.length;
    }
    if (n !== bytes) throw Error('Unexpected size of a neighbour map');
  } catch (error) {
    request.abort(error);
    throw error;
  } finally { clearTimeout(timer); }
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', data));
    if (Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') !== sha256) throw Error('Unexpected neighbour map');
  }
  return readNeighbourMap(data.buffer);
}
const GENERATED = { LMC: ' The cluster R136 is generated.', SMC: ' The cluster NGC 346 is generated.' };

/**
 * Tell the cards what the points are: how many Gaia stars are drawn and how they were chosen, or that a model stands in.
 * `drawn` counts the stars of the measured galaxies on screen. `waiting` names those whose file is still on its way.
 */
export function describeNeighbours(info, drawn, lean = false, waiting) {
  for (const [id, { faintest }] of Object.entries(NEIGHBOUR_MAPS)) {
    const card = info[id], n = drawn?.get(id);
    if (!card) continue;
    const stat = card.stats.at(-1);
    stat.k = n ? 'Gaia stars' : 'Points';
    stat.v = n ? n.toLocaleString('en-GB') : 'Model';
    card.highlight = n
      ? `The points are its ${stat.v} brightest stars in Gaia DR3, down to magnitude ${faintest[lean ? 1 : 0].toFixed(1)}. Their places on the sky are measured. Their depth is reconstructed.${GENERATED[id] ?? ''}`
      : (waiting?.has(id) ? 'The measured map is still on its way.' : 'The measured map could not be loaded.')
        + ' The shape, the dust and every point in this view are a model.';
  }
}
const MAGIC = 0x31504d4e;   // NMP1
const HEAD = 12;

// The predictor of lossless JPEG: a gradient that stops at edges.
export const median = (left, up, corner) => corner >= Math.max(left, up) ? Math.min(left, up)
  : corner <= Math.min(left, up) ? Math.max(left, up) : left + up - corner;

/** Inflate and undo the row prediction. Returns four byte planes and the stars, brightest first. */
export async function readNeighbourMap(buffer) {
  const view = new DataView(buffer);
  if (buffer.byteLength < HEAD || view.getUint32(0, true) !== MAGIC) throw Error('Not a neighbour map');
  const size = view.getUint16(4, true), stars = view.getUint32(8, true), area = size * size;
  const stream = new Blob([new Uint8Array(buffer, HEAD)]).stream().pipeThrough(new DecompressionStream('deflate'));
  const data = new Uint8Array(await new Response(stream).arrayBuffer());
  if (size < 4 || data.length !== 4 * area + 6 * stars) throw Error('Unexpected length of a neighbour map');
  for (let p = 0; p < 4; p++) {
    const plane = data.subarray(p * area, (p + 1) * area);
    for (let i = 0; i < area; i++) {
      const left = i % size ? plane[i - 1] : 0, up = i >= size ? plane[i - size] : 0;
      plane[i] += median(left, up, i % size && i >= size ? plane[i - size - 1] : 0);
    }
  }
  const xy = new Int16Array(2 * stars), light = data.slice(4 * area + 4 * stars), raw = new DataView(data.buffer, 4 * area, 4 * stars);
  for (let i = 0; i < 2 * stars; i++) xy[i] = raw.getInt16(2 * i, true);
  return { size, planes: data.subarray(0, 4 * area), xy, light };
}

/** RGBA8 atlas for the stellar disc, reduced by area averages where a smaller side is wanted. */
export function neighbourAtlas({ size, planes }, side) {
  const out = new Uint8Array(4 * side * side), area = size * size;
  if (side === size) {
    for (let p = 0; p < 4; p++) for (let i = 0; i < area; i++) out[4 * i + p] = planes[p * area + i];
    return out;
  }
  const step = size / side;
  for (let p = 0; p < 4; p++) for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    let sum = 0, weight = 0;
    for (let j = Math.floor(y * step); j < Math.min(size, (y + 1) * step); j++) {
      const h = Math.min(j + 1, (y + 1) * step) - Math.max(j, y * step);
      for (let i = Math.floor(x * step); i < Math.min(size, (x + 1) * step); i++) {
        const w = h * (Math.min(i + 1, (x + 1) * step) - Math.max(i, x * step)), v = planes[p * area + j * size + i];
        // Old and young light are stored as square roots.
        sum += w * (p < 2 ? v * v : v); weight += w;
      }
    }
    out[4 * (y * side + x) + p] = Math.round(p < 2 ? Math.sqrt(sum / weight) : sum / weight);
  }
  return out;
}

/** Members seen by Gaia. A height above the plane is drawn by lot and moves each star along its measured sightline. */
export function neighbourStars({ xy, light }, { seed, height, bend, stars, inc, distLy, radiusKpc }, share = 1) {
  const n = Math.min(Math.round(stars * share), light.length / 2), next = random(seed ^ 0x2f6e2b1), position = new Int16Array(3 * n);
  // In M31 and M33 Gaia reaches only supergiants and compact clusters. Red or blue, they share one layer, assumed to be 60 parsecs
  // deep (standard deviation). M31 is so inclined that a thicker one would smear its rings in every view but the one from Earth.
  const layer = distLy > 1e6 && .06 * Math.sqrt(3) / radiusKpc;
  const young = layer || .57 * height / Math.min(2.1, 1 + 9 * height), old = layer || 1.55 * height, away = distLy / 3261.563777 / radiusKpc;
  // The Sun in the frame of the disc: X along the line of nodes, Y towards the near side.
  const sunY = away * Math.sin(inc * Math.PI / 180), sunZ = -away * Math.cos(inc * Math.PI / 180), pack = v => Math.round(32767 * Math.max(-1, Math.min(1, v)));
  for (let i = 0; i < n; i++) {
    const x = xy[2 * i] / 32767, y = xy[2 * i + 1] / 32767;
    const spread = light[2 * i + 1] > 127 ? young : old;
    const z = bend * (x * x + y * y - .18) * (.74 * x - .67 * y), lot = spread * (next() + next() + next() + next() - 2);
    // A star that would leave the volume goes to the other side of the plane.
    const far = lot / (z - sunZ), lift = Math.max(Math.abs(x + far * x), Math.abs(y + far * (y - sunY))) > .999 ? -lot : lot, t = lift / (z - sunZ);
    position[3 * i] = pack(x + t * x); position[3 * i + 1] = pack(y + t * (y - sunY)); position[3 * i + 2] = pack(z + lift);
  }
  return { position, light: light.slice(0, 2 * n) };
}
