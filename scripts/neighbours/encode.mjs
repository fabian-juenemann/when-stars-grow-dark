import { deflateSync } from 'node:zlib';
// The predictor of lossless JPEG, the same as in src/neighbour-maps.js.
const median = (left, up, corner) => corner >= Math.max(left, up) ? Math.min(left, up)
  : corner <= Math.min(left, up) ? Math.max(left, up) : left + up - corner;
/** planes: four Uint8Array(size * size), stars: [{x, y, mag, hot}] in unit disc coordinates, bytes for mag and hot. */
export function encode(size, planes, stars) {
  const area = size * size, body = Buffer.alloc(4 * area + 6 * stars.length);
  planes.forEach((plane, p) => {
    for (let i = 0; i < area; i++) {
      const left = i % size ? plane[i - 1] : 0, up = i >= size ? plane[i - size] : 0;
      body[p * area + i] = plane[i] - median(left, up, i % size && i >= size ? plane[i - size - 1] : 0);
    }
  });
  stars.forEach((s, i) => {
    body.writeInt16LE(Math.round(s.x * 32767), 4 * area + 4 * i); body.writeInt16LE(Math.round(s.y * 32767), 4 * area + 4 * i + 2);
    body[4 * area + 4 * stars.length + 2 * i] = s.mag; body[4 * area + 4 * stars.length + 2 * i + 1] = s.hot;
  });
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x31504d4e, 0); head.writeUInt16LE(size, 4); head.writeUInt32LE(stars.length, 8);
  return Buffer.concat([head, deflateSync(body, { level: 9 })]);
}
