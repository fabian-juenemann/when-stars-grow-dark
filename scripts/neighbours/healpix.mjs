// HEALPix, nested numbering: the part this pack needs (Gorski et al. 2005, sections 4 and 5).
const { PI, floor, sqrt, abs, sin, cos, asin, atan2, min, max } = Math;
const JR = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4], JP = [1, 3, 5, 7, 0, 2, 4, 6, 1, 3, 5, 7];
const gather = v => { let r = 0; for (let b = 0; b < 26; b += 2) if (floor(v / 2 ** b) % 2) r += 2 ** (b / 2); return r; };
const spread = v => { let r = 0; for (let b = 0; b < 13; b++) if (v >> b & 1) r += 4 ** b; return r; };

/** Centre of a nested pixel (or the point u, v within it, 0 to 1) as right ascension and declination in degrees. */
export function centre(order, pix, u = .5, v = .5) {
  const side = 2 ** order, face = floor(pix / side / side), inner = pix - face * side * side;
  const x = (gather(inner) + u) / side, y = (gather(floor(inner / 2)) + v) / side;
  const ring = JR[face] - x - y;                       // 0 at the north pole, 4 at the south pole
  let z, shrink = 1;
  if (ring < 1) { shrink = ring; z = 1 - ring * ring / 3; }
  else if (ring > 3) { shrink = 4 - ring; z = shrink * shrink / 3 - 1; }
  else z = (2 - ring) * 2 / 3;
  let phi = JP[face] * PI / 4 + (shrink > 1e-12 ? (x - y) / shrink * PI / 4 : 0);
  phi = (phi % (2 * PI) + 2 * PI) % (2 * PI);
  return [phi * 180 / PI, asin(max(-1, min(1, z))) * 180 / PI];
}
/** Nested pixel that holds a direction. */
export function pixel(order, ra, dec) {
  const side = 2 ** order, z = sin(dec * PI / 180), za = abs(z), tt = ((ra / 90) % 4 + 4) % 4;
  let face, ix, iy;
  if (za <= 2 / 3) {
    const a = side * (.5 + tt), b = side * z * .75, jp = floor(a - b), jm = floor(a + b);
    const fp = floor(jp / side), fm = floor(jm / side);
    face = fp === fm ? fp % 4 + 4 : fp < fm ? fp % 4 : fm % 4 + 8;
    ix = jm % side; iy = side - jp % side - 1;
  } else {
    const nt = min(3, floor(tt)), tp = tt - nt, t = side * sqrt(3 * (1 - za));
    const jp = min(side - 1, floor(tp * t)), jm = min(side - 1, floor((1 - tp) * t));
    if (z >= 0) { face = nt; ix = side - jm - 1; iy = side - jp - 1; } else { face = nt + 8; ix = jp; iy = jm; }
  }
  return face * side * side + spread(ix) + 2 * spread(iy);
}
export function separation(ra1, dec1, ra2, dec2) {
  const d = PI / 180, h = sin((dec2 - dec1) * d / 2) ** 2 + cos(dec1 * d) * cos(dec2 * d) * sin((ra2 - ra1) * d / 2) ** 2;
  return 2 * asin(sqrt(min(1, h))) / d;
}
/**
 * Pixels of an order that reach into a circle, tested at nine points of each pixel. A circle that only grazes an edge between two
 * of them could lose a sliver. The four circles of this pack lose nothing, see scripts/test-neighbour-maps.mjs.
 */
export function cone(order, ra, dec, radius) {
  const found = [];
  for (let p = 0; p < 12 * 4 ** order; p++) {
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5], [.5, 0], [0, .5], [1, .5], [.5, 1]].map(([u, v]) => centre(order, p, u, v));
    if (corners.some(c => separation(ra, dec, ...c) < radius)) found.push(p);
  }
  return found;
}
