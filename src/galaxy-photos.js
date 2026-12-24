// Photographs of the 2MRS galaxies that a visitor sees at a useful size.
// Every tile is a processed cutout of the DESI Legacy Imaging Surveys at the
// catalogued direction, size and position angle. See GALAXY-PHOTOS.md.
import * as T from 'three';

// The bright middle of a galaxy shines up to 6.5 times as strong as its layer.
export const HEART = 6.5;
export const PHOTO_CREDIT = 'Legacy Surveys / D. Lang (Perimeter Institute)';
export const PHOTO_URL = 'https://www.legacysurvey.org/acknowledgment/';

// Navigation symbols in CSS pixels, shared by the shader and the pointer
// target: base + slope x + curve x x, where x is the apparent size. The square
// lifts the nearest galaxies out of the crowd and gives the map its depth.
// `most` is the largest point in device pixels.
export const PHOTO_SIZE = Object.freeze({ base: 12, slope: 26, curve: 34, cap: 88, most: 168 });

// The picture lies on a thin disc. The shader draws that disc and the pointer
// target follows it, so both take their numbers from here.
//   tilt    the axis ratio of the disc, a little rounder than the bare ellipse
//   stretch the widest the short axis may open, in units of the photograph
//   turn    the range of the viewing cosine over which the two sides blend
//   edge    where the light ends for nine out of ten pictures, 1 is the rim
export const PHOTO_SHAPE = Object.freeze({ gain: 1.2, lift: .06, least: .32, stretch: 2, turn: .16, edge: .7 });
export const photoTilt = q => Math.min(1, Math.max(PHOTO_SHAPE.least, PHOTO_SHAPE.gain * q + PHOTO_SHAPE.lift));
export const photoShortAxis = (axis, tilt) => Math.min(axis, tilt * PHOTO_SHAPE.stretch);
// Beyond edge-on the near side of the disc moves from one half of the picture
// to the other. The view from Earth has a cosine below zero and keeps the
// photograph as it is. Past edge-on the turned picture takes over gradually.
export function photoMirror(cosine) {
  if (cosine < 0) return 0;
  const t = Math.min(1, cosine / PHOTO_SHAPE.turn);
  return 1 - t * t * (3 - 2 * t);
}

// Half the size is enough for a phone and for a small texture limit.
export function photoScale({ width, height }, wanted, limit) {
  for (let scale = wanted; scale >= .5; scale /= 2) if (Math.max(width, height) * scale <= limit) return scale;
  return 0;
}

export function checksum(bytes, sum = 0x811c9dc5) {
  for (let i = 0; i < bytes.length; i++) sum = Math.imul(sum ^ bytes[i], 16777619);
  return sum >>> 0;
}

const header = 28;
// The table names rows of real-galaxies.bin. A checksum of exactly those rows
// keeps a photograph from ever landing on another galaxy. A second one names
// the picture file that these places belong to.
export function readPhotos(buffer, records) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < header) throw Error('Missing photograph table');
  const view = new DataView(buffer), count = view.getUint32(8, true);
  const width = view.getUint16(12, true), height = view.getUint16(14, true), tag = view.getUint32(16, true);
  if (view.getUint32(0, true) !== 0x4f485047 || view.getUint32(4, true) !== 2 || !count || !width || !height ||
    buffer.byteLength !== header + 8 * count) throw Error('Invalid photograph table');
  const table = new Uint8Array(records.length);
  let sum = 0x811c9dc5;
  for (let i = 0, at = header; i < count; i++, at += 8) {
    const row = 4 * view.getUint32(at, true);
    if (!(row < records.length) || (records[row + 3] & 7) !== 1 || table[row + 2]) throw Error('Photograph without a galaxy');
    for (let k = row; k < row + 3; k++) {
      sum = Math.imul(sum ^ (records[k] & 255), 16777619);
      sum = Math.imul(sum ^ ((records[k] >>> 8) & 255), 16777619);
    }
    const x = view.getUint8(at + 4), y = view.getUint8(at + 5), side = view.getUint8(at + 6), reach = view.getUint8(at + 7);
    if (!side || !reach || (x + side) * 32 > width || (y + side) * 32 > height) throw Error('Photograph outside the atlas');
    table.set([x, y, side, reach], row);
  }
  if (sum >>> 0 !== tag) throw Error('Photographs belong to another catalogue');
  return { table, count, width, height, bytes: view.getUint32(20, true), build: view.getUint32(24, true) };
}

export async function loadPhotos(url, records, signal) {
  const get = async (name, cache) => {
    const answer = await fetch(url + name, { signal, cache });
    if (!answer.ok) throw Error('Photographs unavailable');
    return answer.arrayBuffer();
  };
  // Check the small table first and ask the server whether it is current. The
  // pictures follow only for a valid one, under an address with their checksum.
  // An older picture from a cache would show galaxies in the wrong places.
  const photos = readPhotos(await get('galaxy-photos.bin', 'no-cache'), records);
  const file = await get('galaxy-photos.webp?v=' + photos.build.toString(16).padStart(8, '0'), 'default');
  if (file.byteLength !== photos.bytes || checksum(new Uint8Array(file)) !== photos.build)
    throw Error('Photographs belong to another table');
  photos.blob = new Blob([file], { type: 'image/webp' });
  return photos;
}

// Red and blue are measured bands in square root encoding. Green follows from
// their geometric mean, so two bytes per pixel hold the picture. The compressed
// file stays in memory for a restored graphics context. The decoded picture
// goes to the graphics card in strips, one per frame, and is then released.
const strip = 512;
export function createPhotoAtlas({ blob, width, height }, { scale = 1, changed = null } = {}) {
  const w = width * scale, h = height * scale;
  const map = new T.DataTexture(null, w, h, T.RGFormat);
  map.name = 'Galaxy photographs';
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.mipmapsAutoUpdate = false;
  map.source.dataReady = false;
  map.needsUpdate = true;
  const box = new T.Box2();
  let picture = null, decoding = false, closed = false, failed = false, waiting = false, owner = null, row = 0;
  function decode() {
    decoding = true;
    const options = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
    if (scale !== 1) Object.assign(options, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' });
    createImageBitmap(blob, options).then(image => {
      if (waiting) return image.close();
      if (closed || image.width !== w || image.height !== h) {
        image.close();
        throw Error('Unexpected picture');
      }
      picture = new T.Texture(image);
    }).catch(() => { failed = true; }).finally(() => {
      decoding = false;
      if (!closed && !waiting) changed?.();
    });
  }
  const drop = () => { picture?.image.close(); picture = null; };
  return {
    map, width, height, scale,
    get bytes() { return Math.round(w * h * 8 / 3); },
    get failed() { return failed; },
    get ready() { return owner !== null && row === h; },
    // Returns true once every strip is on the graphics card.
    upload(renderer) {
      if (closed || failed) return false;
      waiting = false;
      if (owner !== renderer.properties) {
        owner = renderer.properties;
        row = 0;
      }
      if (row === h) return true;
      if (!picture) {
        if (!decoding) decode();
        return false;
      }
      const gl = renderer.getContext(), first = row === 0, next = Math.min(h, row + strip);
      // An older error belongs to something else.
      if (first) gl.getError();
      box.min.set(0, row);
      box.max.set(w, next);
      map.mipmapsAutoUpdate = next === h;
      renderer.copyTextureToTexture(picture, map, box, box.min);
      map.mipmapsAutoUpdate = false;
      // A full graphics card reports an error only when asked, and the copy
      // seems to succeed. The first strip reserves the memory. The last one
      // answers for all strips before it. A lost context starts again anyway.
      if ((first || next === h) && gl.getError() && !gl.isContextLost()) {
        failed = true;
        drop();
        changed?.();
        return false;
      }
      row = next;
      if (row < h) return false;
      drop();
      return true;
    },
    // The decoded picture takes 56 MB. Give it back when nobody sees the map.
    // Finished strips stay, and the next upload decodes again for the others.
    pause() {
      waiting = true;
      drop();
    },
    // The texture takes another 37 MB on the graphics card. Give that back too
    // when the map closes. The small file stays, and the next upload starts at
    // the first strip again.
    free() {
      this.pause();
      if (owner === null) return;
      owner = null;
      row = 0;
      map.dispose();
    },
    dispose() {
      if (closed) return;
      closed = true;
      drop();
      map.dispose();
    }
  };
}
