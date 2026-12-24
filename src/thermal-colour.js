// The colour of a black body on a standard display. Shared by the star surfaces and the stars around Sgr A*.

// Second radiation constant in nm K, and the wavelengths of the three display colours.
export const C2 = 1.438777e7, BANDS = [611, 549, 464];
/** Linear display colour of a black body, brightest channel 1. CIE 1931 fits by Wyman and others (2013), D65 white. */
export function thermalTint(kelvin) {
  const lobe = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
  let X = 0, Y = 0, Z = 0;
  for (let l = 380; l <= 780; l += 5) {
    const e = (560 / l) ** 5 / (Math.exp(C2 / (l * kelvin)) - 1);
    X += e * (0.362 * lobe(l, 442, 0.0624, 0.0374) + 1.056 * lobe(l, 599.8, 0.0264, 0.0323) - 0.065 * lobe(l, 501.1, 0.0490, 0.0382));
    Y += e * (0.821 * lobe(l, 568.8, 0.0213, 0.0247) + 0.286 * lobe(l, 530.9, 0.0613, 0.0322));
    Z += e * (1.217 * lobe(l, 437, 0.0845, 0.0278) + 0.681 * lobe(l, 459, 0.0385, 0.0725));
  }
  const rgb = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, 1.8758 * Y - 0.9689 * X + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z];
  const top = Math.max(...rgb);
  return rgb.map(v => Math.min(1, Math.max(0.02, v / top)));
}
