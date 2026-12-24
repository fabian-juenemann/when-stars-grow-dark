import { OUTWARD_PEAKS, OUTWARD_SECONDS } from './solar-clock.js';

// Use Jupiter's existing 500 second turn as the clock for the visible maps.
// Sidereal periods in days and equatorial radii in km come from JPL.
// https://ssd.jpl.nasa.gov/planets/phys_par.html
const DAYS_PER_SECOND = .41354 / 500;
const TIME_SCALE = 86400 * DAYS_PER_SECOND;

// Keep the sphere, normals, lighting and ring shadows fixed. Move only the
// longitude sampled from the repeating map. The regular latitude rows on
// both Giant meshes interpolate a broad jet without another texture lookup.
const cloudVertex = `
  varying vec3 vLocal;
  varying vec2 vUV;
  uniform float uWindTurns;

  float jet(float latitude, float centre, float radius) {
    float x = (latitude - centre) / radius;
    float w = max(0., 1. - x * x);
    return w * w;
  }

  void main() {
    vLocal = position;
    // Latitude on the map, independent of the flattening of the shell.
    float lat = (uv.y - .5) * 180.;
    float a = abs(lat);
    // Illustrative zonal winds in m/s, positive eastward. The broad jet on
    // Saturn follows Cassini. The poles and the hexagon turn with the globe.
    #ifdef HAS_RING
      float wind = 400. * (1. - smoothstep(3., 35., a));
    #else
      // Round the observed jet latitudes to broad bands on this mesh.
      // Keep 13 to 32 degrees south quiet around the Great Red Spot.
      // A single OPAL mosaic cannot resolve motion inside the vortex.
      float wind = 76. * (1. - smoothstep(6., 12., a))
                 + 42. * jet(a, 7., 5.)
                 - 42. * jet(lat, 16., 4.)
                 + 112. * jet(lat, 23., 5.)
                 + 42. * jet(lat, -37., 4.);
    #endif
    // Divide by the local radius. Outside the jets the wind is already zero.
    float invRadius = inversesqrt(max(.5, dot(position.xz, position.xz)));
    vUV = uv - vec2(wind * invRadius * uWindTurns, 0.);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

// Days of one turn, second of the fly-by, former rate, radius in km and seconds
// until the winds stop shearing the map. Positive longitude on SphereGeometry
// rotates about local +Y. Moving a feature east therefore requires a decreasing
// offset in the texture read. Local +Y is the IAU north pole of each body.
// Uranus turns clockwise about it, and so do the retrograde cloud tops of Venus.
// Their period is the mean motion in the ten ultraviolet images behind the map,
// 72.9 degrees a day.
const CLOUDS = {
  jupiter: [.41354, 37.312, .002, 71492, 85],
  saturn: [.44401, 36.080, .002, 60268, 50],
  uranus: [-.71833, 34.752, .0008],
  neptune: [.67125, 33.440, .0012],
  venus: [-4.94, 40.800, .00016],
  mars: [1.02595676, 39.648, .0003],
  mercury: [58.6462, 40.800, .00008]
};

// Wind references
// https://www.jpl.nasa.gov/images/pia01113-winds-near-jupiters-belt-zone-boundary/
// https://doi.org/10.1016/j.icarus.2010.11.018
// https://www.nature.com/articles/ncomms13262
// https://doi.org/10.17597/isas.darts/vco-00016
export function makeCloudMotion(planets, spotU = .207) {
  const maps = [];
  let explorePhase = null;
  function add(key) {
    // Leave Salt's procedural fallback and the distant point meshes alone.
    const body = planets[key], [days, cue, previousRate, radiusKm = 0, limit = 0] = CLOUDS[key];
    if (!body?.uniforms?.globe?.value) return;
    const rate = DAYS_PER_SECOND / days;
    // Preserve the staged meridian at the original fly-by time in a normal
    // play-through. No changes to the timeline, camera or satellite frame.
    const phase = cue * (previousRate + rate);
    let turns = null, spot = null;
    if (radiusKm) {
      const material = body.shell.material;
      turns = material.uniforms.uWindTurns = { value: 0 };
      material.vertexShader = cloudVertex;
      if (key === 'jupiter' && material.uniforms.uStart) {
        // At the Jupiter cue the camera lies at [-25.032, -6.328,
        // -51.936] in the radial frame. Place the storm one third
        // of the way from the facing meridian towards the subsolar
        // meridian. Only the texture moves. The OPAL mosaic shows
        // illustrative weather and is independent of the orbit date.
        spot = 1 + spotU - material.uniforms.uStart.value - .43;
      }
    }
    maps.push({
      root: body.root, drift: body.uniforms.drift, phase, rate, turns,
      scale: radiusKm ? TIME_SCALE / (2 * Math.PI * radiusKm * 1000) : 0,
      limit, entered: null, spot
    });
  }

  for (const key of Object.keys(CLOUDS)) add(key);

  return updateCloudMotion;
  function updateCloudMotion(time, camera, outwardU = null, free = false) {
    const seconds = Number.isFinite(outwardU) ? OUTWARD_SECONDS * Math.max(0, Math.min(1, outwardU)) : null;
    if (seconds === null && !free) explorePhase = null;
    for (let i = 0; i < maps.length; ++i) {
      const m = maps[i];
      if (!m.root.visible) {
        m.entered = null;
        continue;
      }
      const staged = m.spot !== null && seconds !== null;
      if (staged) {
        // Seek directly to the shot, then let Explore continue from that
        // meridian and wind age. Playback speed never changes the cue.
        m.drift.value = m.spot + (OUTWARD_PEAKS[2] - seconds) * m.rate;
        explorePhase = m.drift.value + time * m.rate;
        m.entered = time - seconds;
      } else {
        const phase = m.spot !== null && explorePhase !== null ? explorePhase : m.phase;
        m.drift.value = (phase - time * m.rate) % 1;
      }
      if (!m.turns) continue;
      const r = m.root.scale.x;
      const d2 = camera.position.distanceToSquared(m.root.position) / (r * r);
      if (d2 >= 48 * 48) {
        m.entered = null;
        m.turns.value = 0;
        continue;
      }
      if (m.entered === null || time < m.entered) m.entered = time;
      // A single map would eventually shear beyond recognition. Let the
      // relative shift approach a small limit without looping or reversing.
      // Fade to rigid rotation between 18 and 48 radii on the way out.
      const age = staged ? seconds : time - m.entered;
      const t = age / m.limit;
      const far = Math.max(0, (d2 - 18 * 18) / (48 * 48 - 18 * 18));
      m.turns.value = m.scale * age / Math.sqrt(1 + t * t)
        * (1 - far * far * (3 - 2 * far));
    }
  };
}
