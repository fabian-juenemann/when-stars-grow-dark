// Display colours of real stars, measured from their spectra in Gaia DR3. Source, processing and limits: STELLAR-SURFACES.md.
// Rows hold BP minus RP and the linear red, green and blue of a standard display, brightest channel 1.
// Each row is the median of the stars around that colour. scripts/measure-star-colours.mjs measures them again.
export const STAR_COLOURS = {
  ordinary: [
    [-0.4, 0.361, 0.506, 1], [-0.2, 0.405, 0.542, 1], [0, 0.477, 0.593, 1], [0.2, 0.55, 0.649, 1],
    [0.4, 0.673, 0.734, 1], [0.6, 0.856, 0.852, 1], [0.7, 0.971, 0.92, 1], [0.8, 1, 0.908, 0.915],
    [1, 1, 0.83, 0.727], [1.25, 1, 0.743, 0.54], [1.5, 1, 0.653, 0.372], [1.75, 1, 0.573, 0.256],
    [2, 1, 0.511, 0.182], [2.25, 1, 0.456, 0.129], [2.5, 1, 0.412, 0.093], [2.75, 1, 0.372, 0.065],
    [3, 1, 0.345, 0.047], [3.5, 1, 0.337, 0.039], [4, 1, 0.322, 0.035]
  ],
  // Red dwarfs: their molecules swallow less green than those of giants with the same BP minus RP.
  dwarf: [
    [1.5, 1, 0.575, 0.361], [1.75, 1, 0.527, 0.282], [2, 1, 0.526, 0.249], [2.25, 1, 0.551, 0.244],
    [2.5, 1, 0.581, 0.239], [2.75, 1, 0.601, 0.234], [3, 1, 0.606, 0.217], [3.5, 1, 0.626, 0.182],
    [4, 1, 0.627, 0.15]
  ],
  carbon: [
    [2, 1, 0.499, 0.116], [2.25, 1, 0.408, 0.062], [2.5, 1, 0.374, 0.036], [2.75, 1, 0.326, 0.02],
    [3, 1, 0.268, 0.02]
  ]
};

/** Linear display colour of a star with this BP minus RP. Family: ordinary, dwarf or carbon. */
export function starTint(bpRp, family = 'ordinary') {
  const rows = STAR_COLOURS[family];
  let i = 1;
  while (i < rows.length - 1 && bpRp > rows[i][0]) i++;
  const a = rows[i - 1], b = rows[i], t = Math.min(1, Math.max(0, (bpRp - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t);
}
