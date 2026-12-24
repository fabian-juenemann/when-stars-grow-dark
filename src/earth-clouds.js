// The cloud map shared by the three views of Earth: the reflectance of the
// cloud alone, divided by the albedo below, with the sRGB curve. The GPU undoes
// the curve before it averages texels, so the curve itself takes no light from
// broken cloud in the distance. Its brightness can still change there. The
// average counts texels, not area, and the light a cloud scatters is not linear
// in its reflectance, most of all against the Sun.
// The file name carries the day, so a cached older map is never read this way.
// See PLANET-IMAGERY.md.
import { optionalAsset } from './optional-asset.js';

export const EARTH_CLOUDS = {
  day: '2026-03-20',
  albedo: .92,
  // Kept clear, in degrees of arc around central Europe, while the map of
  // ESA member states is shown there.
  gap: { latitude: 50.5, longitude: 11.5, inner: 17, outer: 34 }
};
// Mean wind over the sea in m/s. It sets how far the reflection of the Sun
// spreads, by the slope variance of waves after Cox and Munk.
export const EARTH_WIND = 4.5;
export const waveVariance = wind => .003 + .00508 * wind;
export const earthClouds = lean => lean
  ? ['space/earth-clouds-20260320-2k.webp', true, 2048]
  : ['space/earth-clouds-20260320.webp', true, 4096];
// The full map gives way to the smaller one. A lean device asks for that one
// from the start, and only once. A scene that has closed asks for nothing more.
const request = (load, lean, options) => {
  const small = () => load(...earthClouds(true), options);
  return lean ? small() : load(...earthClouds(false), options).catch(error => {
    if (options?.signal?.aborted) throw error;
    return small();
  });
};
// Earth is drawn without clouds rather than not at all: null is a clear sky.
export const loadEarthClouds = (load, lean, options) => request(load, lean, options).catch(error => {
  if (!options?.signal?.aborted) console.warn('The clouds of Earth are not available. Trying again.', error?.message ?? error);
  return null;
});
// Seconds before each new request. The last pause repeats.
export const CLOUD_PAUSES = [5, 10, 20, 40, 60];
// A scene that started with a clear sky keeps asking, and hands the map that
// arrives to apply(). The signal ends this together with the scene.
export function retryEarthClouds(load, lean, options, apply) {
  const { signal } = options;
  let turn = 0, timer;
  const wait = () => {
    if (signal.aborted) return;
    timer = setTimeout(async () => {
      const map = await request(load, lean, options).catch(() => null);
      if (!map) wait();
      else if (!signal.aborted) apply(map);
    }, 1000 * CLOUD_PAUSES[Math.min(turn++, CLOUD_PAUSES.length - 1)]);
  };
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  wait();
}
// The clouds of one scene. Its first request starts here. After a failure the
// search above goes on by itself, and a visit asks at once. Both ask through the
// same asset, so they share a request on its way and the first map ends both.
export function cloudsOfEarth(load, lean, options, apply) {
  const search = new AbortController();
  let reported = false;
  const clouds = optionalAsset({
    request: signal => reported ? request(load, lean, { ...options, signal }).catch(() => null) : loadEarthClouds(load, lean, { ...options, signal }),
    use(map) { search.abort(); apply(map); }
  });
  const { forget } = clouds;
  clouds.forget = () => { search.abort(); forget(); };
  void clouds.ask().then(map => {
    if (map) return;
    reported = true;
    // Both sizes are the business of the asset. use() has already shown the map that ends the search.
    retryEarthClouds(() => clouds.ask(), true, { signal: search.signal }, () => {});
  });
  return clouds;
}
// Daylight and clouds for a small Earth, reduced from the 2K maps.
export const EARTH_DOT_MAPS = ['space/earth-day-256.webp', 'space/earth-clouds-20260320-256.webp'];
