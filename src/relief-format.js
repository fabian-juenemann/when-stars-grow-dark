// The packed height maps of Mars and the Moon. One lossless grey WebP each, 2048 x 1040.
// Rows 0 to 1023, north at the top, hold the detail. Rows 1024 to 1039 hold a coarse 256 x 128 base, eight of its
// rows side by side in each picture row. Height in metres = bilinear base + detail.
//   base   = low + level / 255 * (high - low)
//   detail = sign(t) * |t| ^ (1 / power) * span, with t = (level - 128) / 127
// Longitude grows to the east, the prime meridian is the middle column. Latitude is planetocentric.
// Written by scripts/pack-relief.mjs. Sources and errors are in PLANET-IMAGERY.md.
export const WIDTH = 2048, HEIGHT = 1024, BASE_WIDTH = 256, BASE_HEIGHT = 128, ROWS = HEIGHT + BASE_WIDTH * BASE_HEIGHT / WIDTH;

// radius in kilometres, the other numbers in metres
export const RELIEF = {
  mars: { file: 'mars-relief.webp', sha256: '108256bc4fb17494a913dbe638a143d84b12346c1df5cffac05b5ce9e8c73e3d', radius: 3389.5, low: -7438, high: 20217, span: 6069, power: .65 },
  moon: { file: 'moon-relief.webp', sha256: '14c21a5bce6135a8112aeabec05b50a1cb22368d3c3b8b73e2fe5ec76c2bddf9', radius: 1737.4, low: -7744, high: 8642, span: 5694, power: .94 }
};

// Mean angular radius of the Sun in radians: 695,700 km seen from 1.52371 AU and from 1 AU.
export const SUN_DISC = { mars: 695700 / (1.52371 * 149597870.7), moon: 695700 / 149597870.7 };
