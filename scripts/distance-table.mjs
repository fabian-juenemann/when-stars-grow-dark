// The way from the edge of the map down to the Sun, on the processor: for 24 distances,
// how many real objects of each layer stand inside the picture and how bright they are.
// It reads the shipped files and uses the formulas and flights of the app. Nothing is drawn.
//   node scripts/distance-table.mjs [width height]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Euler, PerspectiveCamera, Vector3 } from 'three';
import { fitVerticalFov } from '../../salt-engine/engine/viewport.js';
import { planFlight, sampleFlight } from '../src/cosmic-flight.js';
import { LAST_SCATTER_RADIUS, scaleState } from '../src/cosmic-scale.js';
import { crowdLight, journeyLight, rowLight, rowShown, WEB_VIEW } from '../src/journey-light.js';
import { decodeSurvey } from '../src/survey-catalogue.js';
import { matchKs, readDesi } from '../src/survey-detail.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const file = name => { const b = readFileSync(new URL(`../assets/cosmos/${name}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
export const SUN = [.53, .0013, 0], LAYERS = ['Cosmicflows-4', '2MRS', '6dFGS', 'SDSS', 'quasars', 'DESI'];
// The arrival views of the way in engine.js, eye and aim.
export const views = aspect => [
  ['observable', [910, 485, 1265, 0, 0, 0].map(v => v * Math.max(1, .449 / aspect))], ['web', WEB_VIEW],
  ['local_group', aspect < 1.17 ? [28, 40, 40, 14, -10, 20] : [12, 35.8, 62.2, 24.6, -14.4, 23.7]], ['galaxy', [.62, 1.18, 1.48, 0, 0, 0]], ['solar_sky', [...SUN, 0, 0, 0]]];

export function readRows() {
  const { data, count } = decodeSurvey(file('real-galaxies'), 'RGAL'), { levels } = matchKs(file('2mrs-ks'), data), desi = readDesi(file('desi-bright'));
  const rows = [], scale = 600 / 32767;
  for (let i = 0; i < count; i++) {
    const kind = data[i * 4 + 3] & 7;
    rows.push([kind, kind === 1 && levels[i] < 255 ? Math.min(2.4, 2 ** (.265754248 * (levels[i] / 31 - 1))) : 1, data[i * 4] * scale, data[i * 4 + 1] * scale, data[i * 4 + 2] * scale]);
  }
  for (let i = 0; i < desi.length; i += 3) rows.push([5, 1, desi[i] * scale, desi[i + 1] * scale, desi[i + 2] * scale]);
  return rows;
}

// The flights between the arrival views in one list of camera poses.
export function way(aspect, steps = 240) {
  const list = [], stops = views(aspect), v = new Vector3(), camera = new PerspectiveCamera(fitVerticalFov(52, aspect), aspect, .0001, 6000);
  const angles = p => { camera.position.set(...p.slice(0, 3)); camera.lookAt(...p.slice(3)); return new Euler().setFromQuaternion(camera.quaternion, 'YXZ'); };
  for (let k = 1; k < stops.length; k++) {
    const [from, to] = [stops[k - 1][1], stops[k][1]], flight = planFlight(v.set(...from.slice(0, 3)), angles(from), new Vector3(...to.slice(0, 3)), new Vector3(...to.slice(3)));
    for (let i = k > 1 ? 1 : 0; i <= steps; i++) {
      const position = new Vector3(), turn = new Euler(0, 0, 0, 'YXZ');
      sampleFlight(flight, i / steps, position, turn);
      const pose = camera.clone();
      pose.position.copy(position); pose.quaternion.setFromEuler(turn); pose.updateMatrixWorld();
      list.push({ camera: pose, stop: stops[k][0], c: position.length(), seconds: flight.duration / steps });
    }
  }
  return list;
}

export function lightAt({ camera, stop, c }, height) {
  const { x, y, z } = camera.position, focal = .5 * height * camera.projectionMatrix.elements[5];
  return { focal, ...journeyLight({ c, sun: Math.hypot(x - SUN[0], y - SUN[1], z - SUN[2]), compression: scaleState(x, y, z, stop, false, false).compressed ? 1 : 0, focal, height }) };
}

// The light of one DESI galaxy before exposure and shell, as in the vertex shader of desiPoints().
export function desiLight(x, y, z, depth, eye, far) {
  const side = (x * eye.x + y * eye.y + z * eye.z) / Math.max(1e-9, Math.hypot(x, y, z) * eye.length());
  return (.19 + .37 * (1 - smooth(4, 155, depth))) * smooth(.04, 1.3, depth) * (1 - .7 * far * smooth(-.35, .35, side));
}

// Counts the rows inside one picture, with the light at the middle of each point.
export function layersAt(rows, pose, height, state = lightAt(pose, height)) {
  const { camera, c } = pose, m = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements, far = smooth(LAST_SCATTER_RADIUS + 4, LAST_SCATTER_RADIUS + 790, c);
  const found = LAYERS.map(name => ({ name, inside: 0, lit: 0, waits: 0, total: 0, light: 0, most: 0 }));
  for (const [kind, photo, x, y, z] of rows) {
    const layer = found[kind], w = m[3] * x + m[7] * y + m[11] * z + m[15];
    layer.total++;
    if (!(w > .03) || Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > w || Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > w) continue;
    const r = Math.hypot(x, y, z);
    // The light of a DESI galaxy grows near the camera, and from outside the half in front gives less, see survey-detail.js.
    const shown = kind === 5 ? 1 : rowShown(r, state.near, state.local, state.members);
    let light = kind === 5 ? desiLight(x, y, z, w, camera.position, far) * state.shell : rowLight(kind, photo, r, w) * shown;
    // The overview from outside has its own crowded form, see the end of galaxyVertex in survey-field.js.
    if (kind < 5 && far > 0) light += (crowdLight(kind, photo, state.focal / w) - light) * far;
    light *= state.exposure;
    layer.inside++; layer.light += light;
    if (light > DARK) layer.lit++;
    else if (shown < .1) layer.waits++;
    if (light > layer.most) layer.most = light;
  }
  for (const layer of found) layer.light /= Math.max(1, layer.inside);
  return { ...state, layers: found };
}
// Three of the 255 steps of a screen. Light below this is not in the picture.
export const DARK = .0009 / 1.6;

export function journeyTable(width = 1920, height = 1080, steps = 24) {
  const rows = readRows(), path = way(width / height), top = path[0].c, end = path.at(-1).c;
  return Array.from({ length: steps }, (_, i) => {
    const c = top * (end / top) ** (i / (steps - 1)), pose = path.reduce((a, b) => Math.abs(Math.log(b.c / c)) < Math.abs(Math.log(a.c / c)) ? b : a);
    return { c: pose.c, stop: pose.stop, pose, ...layersAt(rows, pose, height) };
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const table = journeyTable(+(process.argv[2] ?? 1920), +(process.argv[3] ?? 1080));
  console.log('Rows inside the picture, and the mean light at the middle of a point\n' + 'distance  towards      exposure ' + LAYERS.map(name => name.padStart(18)).join('') + '   disc of the Milky Way, point at home');
  for (const { c, stop, exposure, disc, home, layers } of table) console.log(c.toFixed(c < 10 ? 2 : 0).padStart(8) + '  ' + stop.padEnd(12) + exposure.toFixed(3).padStart(8) + ' ' +
    layers.map(({ inside, light }) => `${String(inside).padStart(10)} ${inside ? light.toFixed(4) : '     -'}`.padStart(18)).join('') + `   ${disc.toFixed(2)}  ${home.toFixed(3)}`);
}
