// The measured colour of every DESI galaxy, in its own rest frame. DESI.md describes the source, the redshift
// correction and its error. One byte per galaxy is a place on the sequence from red to blue, in the row order of
// desi-bright.bin. A small table in the same file turns it into linear display light.

export const COUNT = 300017, TONES = 18, HEADER = 16, FILE_BYTES = HEADER + TONES * 12 + COUNT;
const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
// The points keep the luminance of the neutral light they have without this file. Only the hue follows the measurement.
export const NEUTRAL = [0.82, 0.86, 1], BRIGHTNESS = luminance(...NEUTRAL);

/** FNV-1a over everything after the header. A damaged download must not look like a measurement. */
export function checksum(bytes) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i], 0x01000193);
  return hash >>> 0;
}

/** Bytes of desi-colour.bin to { levels, tones }: one level per galaxy, and TONES linear colours of luminance 1. Throws for any other file. */
export function readDesiColour(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength !== FILE_BYTES) throw Error('Missing DESI colours');
  const view = new DataView(buffer), body = new Uint8Array(buffer, HEADER);
  if (view.getUint32(0, false) !== 0x4453434c || view.getUint32(4, true) !== 1 || view.getUint32(8, true) !== COUNT ||
    view.getUint32(12, true) !== checksum(body)) throw Error('Damaged DESI colours');
  const tones = Float32Array.from({ length: TONES * 3 }, (_, i) => view.getFloat32(HEADER + 4 * i, true));
  // The slice releases the download. Only the levels stay in memory.
  return { levels: new Uint8Array(buffer.slice(FILE_BYTES - COUNT)), tones };
}

/** Linear colour of one level, luminance 1. The shader below does the same. */
export function toneOf(tones, level) {
  const at = level / 255 * (TONES - 1), k = Math.min(TONES - 2, Math.floor(at)), t = at - k;
  return [0, 1, 2].map(c => tones[3 * k + c] * (1 - t) + tones[3 * k + 3 + c] * t);
}

// For the vertex shader of desiPoints. Without the file uMeasured stays 0 and the result is exactly the neutral light.
export const desiToneShader = `
      attribute float aTone;
      uniform vec3 uTones[${TONES}];
      uniform float uMeasured;
      vec3 measuredLight(vec3 neutral){
        float at=aTone*${TONES - 1}.;
        int k=int(min(at,${TONES - 2}.));
        return mix(neutral,mix(uTones[k],uTones[k+1],at-float(k)),uMeasured);
      }`;
export const desiToneUniforms = () => ({ uMeasured: { value: 0 }, uTones: { value: new Float32Array(TONES * 3) } });

/** Hand the table to the shader. The levels go in as attribute aTone: same draw call, one more byte per vertex. */
export function showTones({ uTones, uMeasured }, tones) {
  uTones.value = tones.map(v => v * BRIGHTNESS);
  uMeasured.value = 1;
}
