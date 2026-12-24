// Colour maths for the DESI galaxies: spectra to survey colours and to the colour on a display. See DESI.md.

// CIE 1931 standard observer after Wyman, Sloan and Shirley (2013), equation 4. Wavelengths in nanometres.
const lobe = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
export const observer = nm => [
  0.362 * lobe(nm, 442, 0.0624, 0.0374) + 1.056 * lobe(nm, 599.8, 0.0264, 0.0323) - 0.065 * lobe(nm, 501.1, 0.0490, 0.0382),
  0.821 * lobe(nm, 568.8, 0.0213, 0.0247) + 0.286 * lobe(nm, 530.9, 0.0613, 0.0322),
  1.217 * lobe(nm, 437, 0.0845, 0.0278) + 0.681 * lobe(nm, 459, 0.0385, 0.0725)];

/** Linear sRGB (white point D65) from CIE XYZ. Colours outside the range of the display stay negative here. */
export const displayColour = ([X, Y, Z]) => [
  3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z];
export const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Trapezium weights of an ascending wavelength grid. */
export const steps = wave => wave.map((w, i) => (wave[Math.min(i + 1, wave.length - 1)] - wave[Math.max(i - 1, 0)]) / 2);

/** CIE XYZ of a spectrum per unit wavelength, with Y = 1. Wavelengths in nanometres. */
export function spectrumXYZ(nm, flux, see = observer) {
  const sum = [0, 0, 0], width = steps(nm);
  for (let i = 0; i < nm.length; i++) if (nm[i] >= 380 && nm[i] <= 780) see(nm[i]).forEach((o, k) => { sum[k] += o * flux[i] * width[i]; });
  return sum.map(v => v / sum[1]);
}

/** A filter curve on a regular grid of 1 nm: { from, response } with the AB zero point of a photon counting detector. */
export function filterCurve(rows) {
  rows = rows.filter(([, t]) => t > 0).sort((a, b) => a[0] - b[0]);
  const from = Math.floor(rows[0][0]) - 1, to = Math.ceil(rows.at(-1)[0]) + 1, response = [];
  for (let nm = from, i = 0; nm <= to; nm++) {
    while (i < rows.length - 2 && rows[i + 1][0] < nm) i++;
    const [a, p] = rows[i], [b, q] = rows[i + 1];
    response.push(nm < a || nm > b ? 0 : p + (q - p) * (nm - a) / (b - a));
  }
  return { from, response, zero: response.reduce((s, t, i) => s + t / (from + i), 0) };
}
/** Flux in proportion to AB flux density, of a rest frame spectrum seen at this redshift. Only ratios between filters have a meaning. */
export function bandFlux(nm, flux, width, { from, response, zero }, redshift) {
  let sum = 0;
  for (let i = 0; i < nm.length; i++) {
    const at = nm[i] * (1 + redshift) - from, k = Math.floor(at);
    if (k < 0 || k >= response.length - 1) continue;
    sum += flux[i] * (response[k] + (response[k + 1] - response[k]) * (at - k)) * nm[i] * width[i];
  }
  return sum / zero;
}

/** The rest frame colour of one galaxy, CIE XYZ at Y = 1. templates: g-r and r-z of every measured spectrum at its
 * redshift, one after the other. colours: their [X, Z] at rest. A locally weighted linear regression: the mix of spectra
 * whose weights add up to 1 and whose mean g-r and r-z are those of the galaxy. Spectra of similar colour count most.
 * A galaxy with fewer than three spectra around it gets their plain mean in a wider circle, so nothing is extrapolated. */
export function restColour(templates, colours, gr, rz) {
  for (let wide = 1; ; wide *= 1.5) {
    let n = 0, p1 = 0, q1 = 0, pp = 0, pq = 0, qq = 0, x = 0, xp = 0, xq = 0, z = 0, zp = 0, zq = 0;
    for (let k = 0; k < colours.length; k++) {
      const p = (templates[2 * k] - gr) / (0.08 * wide), q = (templates[2 * k + 1] - rz) / (0.15 * wide), d = p * p + q * q;
      if (d > 40) continue;
      const e = Math.exp(-0.5 * d), [X, Z] = colours[k];
      n += e; p1 += e * p; q1 += e * q; pp += e * p * p; pq += e * p * q; qq += e * q * q;
      x += e * X; xp += e * p * X; xq += e * q * X; z += e * Z; zp += e * p * Z; zq += e * q * Z;
    }
    if (n < 3 && wide < 100) continue;
    if (wide > 1) return { xyz: [x / n, 1, z / n], near: n, wide };
    // A ridge of 0.001 keeps the plane quiet where all neighbours lie on one line.
    pp += 0.001 * n; qq += 0.001 * n;
    const a = pp * qq - pq * pq, b = pq * q1 - p1 * qq, c = p1 * pq - pp * q1, all = n * a + p1 * b + q1 * c;
    return { xyz: [(x * a + xp * b + xq * c) / all, 1, (z * a + zp * b + zq * c) / all], near: n, wide };
  }
}
