// Where the camera stands for the whole Milky Way and for its sky from the Sun. Six numbers: place, then the point it looks at.
import { SOLAR_X, SOLAR_Y, SOLAR_Z } from './config.js';

export function starSetView(view) {
  if (view === 'galaxy') return [.62, 1.18, 1.48, 0, 0, 0];
  // From the Sun, towards the southern Milky Way: Galactic longitude 297, latitude 16 south.
  const l = 297 * Math.PI / 180, b = -16 * Math.PI / 180;
  return [SOLAR_X, SOLAR_Y, SOLAR_Z, SOLAR_X - Math.cos(b) * Math.cos(l), SOLAR_Y + Math.sin(b), SOLAR_Z + Math.cos(b) * Math.sin(l)];
}
