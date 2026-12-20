// The RCLU layer stores signed coordinates on a compressed radial scale.
// Reuse the packed positions so markers agree with the points even before
// the survey loads. CLUSTERS.md records the MCXC identifiers and distances.
function mcxc(x, y, z, sub) {
  const scale = 600 / 32767;
  return { x: x * scale, y: y * scale, z: z * scale, sub };
}

// NGC 6505 is a single galaxy. Use the existing 2MRS centre in RGAL
// row 41321, not a second point derived from Euclid's newer redshift.
export const NGC6505 = Object.freeze({
  x:1022*600/32767, y:6694*600/32767, z:11216*600/32767,
  sub:'~614 Mly · Einstein ring'
});

export const CLUSTER_POSITIONS = {
  // Halfway from the Galactic centre to M31 on the linear local map.
  LOCAL_GRP: {
    x: 12.49209745, y: -9.33853888, z: 20.20984015,
    sub: 'Milky Way to M31 · midpoint'
  },
  VIRGO:      mcxc( -206,   3098,   -838, '~54 Mly · Virgo A near M87'),
  FORNAX:     mcxc( 1479,  -3659,  -2252, '~65 Mly · near NGC 1399'),
  CENTAURUS:  mcxc(-3881,   2862,  -6116, '~165 Mly · Abell 3526'),
  HYDRA:      mcxc(   52,   3653,  -7331, '~182 Mly · Abell 1060'),
  // The historical Great Attractor flow model provides a direction and depth.
  LANIAKEA: {
    x: -95.49472171, y: 25.13210450, z: -126.72577593,
    sub: '~210 Mly · Great Attractor model'
  },
  NORMA:      mcxc(-7401,  -1126,  -5133, '~227 Mly · Abell 3627'),
  PERSEUS:    mcxc( 8142,  -2203,   4593, '~259 Mly · at Abell 426'),
  LEO:        mcxc( 1726,   9873,  -2473, '~309 Mly · Abell 1367'),
  COMA:       mcxc( -201,  10624,    313, '~333 Mly · Abell 1656'),
  HERCULES:   mcxc(-7595,   8800,   4650, '~532 Mly · at Abell 2151a'),
  SHAPLEY:    mcxc(-7798,   6929,  -8665, '~688 Mly · at Abell 3558'),
  // Centre of the approximate sphere fitted by Kirshner et al. (1987).
  BOOTES_VOID: {
    x: -24.37677502, y: 219.18429045, z: 125.50469975,
    sub: '~740 Mly · estimated centre'
  },
  HOROLOGIUM: mcxc( -408,  -9267, -10984, '~842 Mly · at Abell 3266'),
  SLOAN:      mcxc(-6391,  13648,  -4885, '~1.21 Gly · at Abell 1750'),
  CORONA_BOR: mcxc(-6130,  12686,   5683, '~1.03 Gly · at Abell 2065'),
  BULLET:     mcxc( 1335,  -7487, -19209, '~3.99 Gly · 1E 0657-558'),
  PANDORA:    mcxc(-3127, -20542,    492, '~4.11 Gly · Abell 2744'),
  MACS0717:   mcxc(21327,   8207,    -91, '~6.86 Gly · merging clusters')
};
