// Measured maps of the Sun, made by scripts/pack-sun.mjs from SDO/HMI images of April and May 2024.
// Every view of the Sun shares these uniforms, so the same spots appear everywhere in the app.
import * as T from 'three';
import { optionalAsset, twice } from './optional-asset.js';

// Brightness 1.2 times the quiet Sun is stored as 255. A quiet, spotless Sun shows until the maps arrive.
export const SUN_MAP_SCALE = 1.2;
// The close view of active region 13664 in degrees. It starts at the longitude called west and ends at west + span.
export const SUN_CLOSE = { west: 332, north: -10.5, span: 30, height: 15 };
// Carrington longitude and latitude of the largest group, used to turn it towards the visitor.
export const SUN_GROUP = { longitude: 347, latitude: -19 };

function flat(value) {
  const map = new T.DataTexture(new Uint8Array([value]), 1, 1, T.RedFormat);
  map.needsUpdate = true;
  return map;
}

const quiet = { disc: flat(Math.round(255 / SUN_MAP_SCALE)), faculae: flat(0) };
export const sunMaps = {
  uSunMap: { value: quiet.disc },
  uSunFaculae: { value: quiet.faculae },
  uSunClose: { value: quiet.disc },
  uSunMaps: { value: 0 }
};

let load = null, lean = false, root = '', arrived = {};

// Each map has a request of its own, so a missing file never holds back another one.
// The faculae and the close view refine the photosphere and wait for it. Before it
// arrives, the info panels promise a quiet Sun without measured detail.
function show(name, map) {
  arrived[name] = map;
  if (!arrived.photosphere) return;
  sunMaps.uSunMap.value = arrived.photosphere;
  if (arrived.faculae) sunMaps.uSunFaculae.value = arrived.faculae;
  if (arrived.close) {
    sunMaps.uSunClose.value = arrived.close;
    sunMaps.uSunMaps.value = 1;
  }
}
const sunMap = (name, file, width, globe) => optionalAsset({
  request: twice(signal => {
    const across = lean && globe ? width / 2 : width;
    return load(root + file + '.webp', false, across, { height: across / 2, redOnly: true, anisotropy: 8, signal, globe });
  }),
  use: map => show(name, map)
});
const photosphere = sunMap('photosphere', 'photosphere-4k', 4096, true);
const maps = [photosphere, sunMap('faculae', 'faculae-2k', 2048, true), sunMap('close', 'ar13664-1k', 1024, false)];

/** 'ready', 'loading', 'failed' or, past the time limit, 'stalled'. The info panels name the Sun after its photosphere. */
export const sunMapState = () => sunMaps.uSunMaps.value ? 'ready' : photosphere.state;
/** True while any of the maps has failed or stalled. */
export const sunMapsMissed = () => maps.some(map => map.missed);

/** The engine lends its image bank. Without it, for example in tests, the Sun stays quiet and spotless. */
export function setSunMapLoader(loader, options = {}) {
  load = loader;
  lean = !!options.lean;
  root = options.root ?? './assets/sun/';
  arrived = {};
  for (const map of maps) map.forget();
  sunMaps.uSunMap.value = sunMaps.uSunClose.value = quiet.disc;
  sunMaps.uSunFaculae.value = quiet.faculae;
  sunMaps.uSunMaps.value = 0;
}

/** Any drawn Sun requests the maps once. Until they arrive, the quiet Sun stays in place. */
export function wantSunMaps() {
  if (load) for (const map of maps) map.want();
}

/**
 * A visit to the Sun requests missing maps again after a failure or a long silence. Without a network that is one
 * request and a second one after a pause, however many pictures of the Sun are drawn. The answer: is the photosphere there?
 */
export async function ensureSunMaps() {
  return !!load && !!(await Promise.all(maps.map(map => map.ask())))[0];
}

/** Radians per second of display time. The real Sun needs about 25 days for one turn at its equator. */
export const SUN_SPIN = 0.012;

/** Rotation about the axis that brings the largest group to an azimuth, both in radians and measured from +z towards +x. */
export function sunTurnTowards(azimuth) {
  return azimuth - SUN_GROUP.longitude * Math.PI / 180;
}

export const SUN_GLSL = /* glsl */ `
// Brightness of the photosphere and strength of the faculae. Longitude rises in the direction of rotation.
vec2 sunSurface(vec3 n) {
  vec2 at = vec2(atan(n.x, n.z) * 0.15915494, asin(clamp(n.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  vec2 dx = dFdx(at), dy = dFdy(at);
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);
  float level = textureGrad(uSunMap, at, dx, dy).r;
  vec2 zoom = vec2(${(360 / SUN_CLOSE.span).toFixed(4)}, ${(180 / SUN_CLOSE.height).toFixed(4)});
  vec2 close = vec2(fract(at.x - ${(SUN_CLOSE.west / 360).toFixed(8)}), at.y - ${((SUN_CLOSE.north - SUN_CLOSE.height + 90) / 180).toFixed(8)}) * zoom;
  vec2 edge = min(close, 1.0 - close);
  float inside = smoothstep(0.004, 0.06, min(edge.x, edge.y * 0.5)) * uSunMaps;
  if (inside > 0.0) level = mix(level, textureGrad(uSunClose, close, dx * zoom, dy * zoom).r, inside);
  return vec2(level * ${SUN_MAP_SCALE.toFixed(2)}, textureGrad(uSunFaculae, at, dx, dy).r);
}
`;
